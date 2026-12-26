/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import {
  type Chat, ChatIdParams, type ChatInheritance, ChatMemberModeParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, type ChatMember, type Provider,
  type RequestedSettings, type Teammate
} from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { ModeLevels } from "../../models/mode-levels.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { UsedTeammates } from "../teammates/used-teammates.js";

export class ChatHeirs {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly providers: IProvidersService;
  private readonly teammates: ITeammatesService;
  private readonly registry: ProviderKindRegistry;
  private readonly used: UsedTeammates;
  private readonly searches: Map<string, Promise<Chat | null>> = new Map();

  public constructor(context: DatabaseContext, chats: IChatsService, messages: IMessagesService, providers: IProvidersService, teammates: ITeammatesService,
    registry: ProviderKindRegistry) {
    this.context = context;
    this.chats = chats;
    this.messages = messages;
    this.providers = providers;
    this.teammates = teammates;
    this.registry = registry;
    this.used = new UsedTeammates(context);
  }

  public async goOnAsync(chatId: string, chosenId: string | null = null): Promise<Chat | null> {
    const chat = await this.chats.findAsync(chatId);
    if (Object.isNull(chat) || Object.isNull(chat.inheritance))
      return chat;
    const running = this.searches.get(chatId);
    if (!Object.isUndefined(running))
      return running;
    const search = this.giveAsync(chat, chosenId).finally(() => this.searches.delete(chatId));
    this.searches.set(chatId, search);
    return search;
  }

  private async giveAsync(chat: Chat, chosenId: string | null): Promise<Chat | null> {
    const mentioned = await this.lastMentionedAsync(chat.id);
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.chats.findAsync(chat.id, transaction);
      if (Object.isNull(current) || Object.isNull(current.inheritance))
        return current;
      const heir = await this.heirOfAsync(chat.id, mentioned, transaction)
        ?? (Object.isNull(chosenId) ? null : await this.teammates.findAsync(chosenId, transaction));
      return Object.isNull(heir) ? current : await this.takeOverAsync(chat.id, current.inheritance, heir, transaction);
    });
  }

  private async lastMentionedAsync(chatId: string): Promise<string | null> {
    if ((await this.chats.listMembersAsync(new ChatIdParams(chatId))).length === 0)
      return null;
    for (let before = await this.messages.nextSequenceAsync(chatId); before > 0; before -= Resources.mentionsSearched) {
      const [found] = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectLastMentioned,
        [chatId, before, before - Resources.mentionsSearched]));
      if (!Object.isUndefined(found))
        return found.readString(Resources.idColumn);
    }
    return null;
  }

  private async heirOfAsync(chatId: string, mentioned: string | null, transaction: SqlTransaction): Promise<Teammate | null> {
    if (!Object.isNull(mentioned) && !Object.isNull(await this.chats.findMemberAsync(new ChatMemberParams(chatId, mentioned), transaction)))
      return this.teammates.findAsync(mentioned, transaction);
    const removed = new Set((await transaction.queryAsync(new SqlQuery(Resources.selectRemovedMemberIds, [chatId, chatId])))
      .map(t => t.readString(Resources.idColumn)));
    const last = (await this.used.listAsync(transaction)).find(t => !removed.has(t));
    return Object.isUndefined(last) ? null : this.teammates.findAsync(last, transaction);
  }

  private async takeOverAsync(chatId: string, left: ChatInheritance, heir: Teammate, transaction: SqlTransaction): Promise<Chat> {
    const params = new ChatMemberParams(chatId, heir.id);
    const member = await this.chats.addMemberAsync(params, transaction);
    const provenance = await this.messages.findLastProvenanceAsync(chatId, null, transaction);
    const requested = left.requested ?? provenance?.requested ?? null;
    const provider = await this.providerOfAsync(Object.isNull(left.requested) ? provenance?.providerId ?? null : left.providerId, transaction);
    if (!Object.isNull(requested) && !Object.isNull(provider) && provider.kind === requested.kind && this.registry.has(provider.kind)) {
      const mode = await this.narrowerModeAsync(heir, member, requested, this.registry.get(provider.kind), transaction);
      await this.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chatId, heir.id, ChatHeirs.settingsOf(heir, requested, provider)), transaction);
      await this.chats.setMemberModeAsync(new ChatMemberModeParams(chatId, heir.id, mode), transaction);
      const fork = left.forkedSession;
      if (!Object.isNull(fork) && !left.sessionReset && fork.matches(provider.kind, provider.id))
        await this.chats.setMemberForkAsync(params, fork.withOrigin(provenance?.nativeSessionId ?? null), transaction);
      else {
        const session = left.sessionReset ? null : await this.messages.findResumableSessionAsync(chatId, provider.kind, provider.id, transaction);
        await this.chats.setMemberSessionAsync(params, session, !Object.isNull(session), Object.isNull(session) ? null : provider.id, transaction);
      }
    }
    await transaction.executeAsync(new SqlQuery(Resources.giveChatFlagsToHeir, [heir.id, chatId]));
    await transaction.executeAsync(new SqlQuery(Resources.giveChatRemindersToHeir, [heir.id, heir.id, chatId]));
    return await this.chats.setHeirAsync(chatId, heir.id, transaction);
  }

  private async providerOfAsync(providerId: string | null, transaction: SqlTransaction): Promise<Provider | null> {
    return Object.isNull(providerId) ? null : this.providers.findAsync(providerId, transaction);
  }

  private static settingsOf(heir: Teammate, requested: RequestedSettings, provider: Provider): ChatMemberSettings {
    return new ChatMemberSettings(requested.model, requested.effort, requested.speed, provider.id === heir.providerId ? null : provider.id);
  }

  private async narrowerModeAsync(heir: Teammate, member: ChatMember, requested: RequestedSettings, adapter: IProviderAdapter,
    transaction: SqlTransaction): Promise<string | null> {
    const mode = requested.mode ?? adapter.defaultMode;
    const ceiling = await this.ceilingOfAsync(heir, member, transaction);
    return Object.isNull(ceiling) || ModeLevels.levelOf(adapter, mode) <= ceiling ? mode
      : ModeLevels.translate(adapter, ceiling) ?? ModeLevels.lowestOf(adapter);
  }

  private async ceilingOfAsync(heir: Teammate, member: ChatMember, transaction: SqlTransaction): Promise<number | null> {
    const chosen = member.mode ?? heir.mode;
    if (Object.isNull(chosen))
      return null;
    const providerId = Object.isNull(member.mode) ? heir.providerId : heir.inChat(member.settings).providerId;
    const provider = await this.providers.findAsync(providerId, transaction);
    return Object.isNull(provider) || !this.registry.has(provider.kind) ? Resources.handOffReadOnlyLevel
      : ModeLevels.levelOf(this.registry.get(provider.kind), chosen);
  }
}
