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
  RequestedSettings, type Teammate
} from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { ModeLevels } from "../../models/mode-levels.js";
import { SessionChangedLine } from "../../models/session-changed-line.js";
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
  private readonly log: ILog | null;
  private readonly insertLineAsync: (chatId: string, line: SessionChangedLine, transaction: SqlTransaction) => Promise<() => void>;
  private readonly used: UsedTeammates;
  private readonly searches: Map<string, Promise<Chat | null>> = new Map();

  public constructor(context: DatabaseContext, chats: IChatsService, messages: IMessagesService, providers: IProvidersService, teammates: ITeammatesService,
    registry: ProviderKindRegistry, log: ILog | null,
    insertLineAsync: (chatId: string, line: SessionChangedLine, transaction: SqlTransaction) => Promise<() => void>) {
    this.context = context;
    this.chats = chats;
    this.messages = messages;
    this.providers = providers;
    this.teammates = teammates;
    this.registry = registry;
    this.log = log;
    this.insertLineAsync = insertLineAsync;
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

  public async chooseAsync(chatId: string, teammateId: string): Promise<Chat | null> {
    return await this.settleAsync(chatId, async (chat, left, tells, transaction) => {
      const heir = await this.teammates.findAsync(teammateId, transaction);
      return Object.isNull(heir) ? chat : await this.takeOverAsync(chat, left, heir, true, null, tells, transaction);
    });
  }

  public async chooseModeAsync(params: ChatMemberModeParams): Promise<Chat | null> {
    return await this.settleAsync(params.chatId, async (chat, left, tells, transaction) => {
      const heir = chat.asksModeOf(params.teammateId) ? await this.teammates.findAsync(params.teammateId, transaction) : null;
      return Object.isNull(heir) ? chat : await this.takeOverAsync(chat, left, heir, false, params.mode, tells, transaction);
    });
  }

  private async giveAsync(chat: Chat, chosenId: string | null): Promise<Chat | null> {
    const mentioned = await this.lastMentionedAsync(chat.id);
    return await this.settleAsync(chat.id, async (current, left, tells, transaction) => {
      const heir = await this.askedAsync(chat.id, left.heirId, transaction) ?? await this.heirOfAsync(chat.id, mentioned, transaction)
        ?? await this.teammates.findAsync(chosenId, transaction);
      return Object.isNull(heir) ? current : await this.takeOverAsync(current, left, heir, false, null, tells, transaction);
    });
  }

  private async settleAsync(chatId: string,
    giveAsync: (chat: Chat, left: ChatInheritance, tells: (() => void)[], transaction: SqlTransaction) => Promise<Chat>): Promise<Chat | null> {
    const tells: (() => void)[] = [];
    const given = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const chat = await this.chats.findAsync(chatId, transaction);
      return Object.isNull(chat) || Object.isNull(chat.inheritance) ? chat : await giveAsync(chat, chat.inheritance, tells, transaction);
    });
    for (const tell of tells)
      tell();
    return given;
  }

  private async askedAsync(chatId: string, heirId: string | null, transaction: SqlTransaction): Promise<Teammate | null> {
    return Object.isNull(heirId) || Object.isNull(await this.chats.findMemberAsync(new ChatMemberParams(chatId, heirId), transaction)) ? null
      : this.teammates.findAsync(heirId, transaction);
  }

  private async lastMentionedAsync(chatId: string): Promise<string | null> {
    if ((await this.chats.listMembersAsync(new ChatIdParams(chatId))).length === 0)
      return null;
    return this.messages.findLastMentionedAsync(chatId);
  }

  private async heirOfAsync(chatId: string, mentioned: string | null, transaction: SqlTransaction): Promise<Teammate | null> {
    if (!Object.isNull(mentioned) && !Object.isNull(await this.chats.findMemberAsync(new ChatMemberParams(chatId, mentioned), transaction)))
      return this.teammates.findAsync(mentioned, transaction);
    const removed = new Set((await transaction.queryAsync(new SqlQuery(Resources.selectRemovedMemberIds, [chatId, chatId])))
      .map(t => t.readString(Resources.idColumn)));
    const last = (await this.used.listAsync(transaction)).find(t => !removed.has(t));
    return Object.isUndefined(last) ? null : this.teammates.findAsync(last, transaction);
  }

  private async takeOverAsync(chat: Chat, left: ChatInheritance, heir: Teammate, replaces: boolean, picked: string | null, tells: (() => void)[],
    transaction: SqlTransaction): Promise<Chat> {
    const chatId = chat.id;
    const params = new ChatMemberParams(chatId, heir.id);
    const provenance = await this.messages.findLastDefaultProvenanceAsync(chatId, transaction);
    const requested = left.requested ?? provenance?.requested ?? null;
    const provider = await this.providerOfAsync(Object.isNull(left.requested) ? provenance?.providerId ?? null : left.providerId, transaction);
    const isThere = !Object.isNull(provider) && provider.kind === requested?.kind && this.registry.has(provider.kind);
    if (!Object.isNull(requested) && !isThere && !replaces)
      return chat;
    const before = await this.chats.findMemberAsync(params, transaction);
    let kept: RequestedSettings | null = null;
    if (!Object.isNull(requested) && isThere) {
      const adapter = this.registry.get(provider.kind);
      kept = await this.withinBothAsync(heir, await this.chats.findMemberAsync(params, transaction), requested, adapter, picked, transaction);
      if (Object.isNull(kept) && adapter.modes.length > 0) {
        await this.chats.addMemberAsync(params, transaction);
        return left.heirId === heir.id ? chat : await this.chats.askModeAsync(chatId, left.withHeir(heir.id, requested, provider.id), transaction);
      }
      if (Object.isNull(kept) && !replaces)
        return chat;
    }
    await this.chats.addMemberAsync(params, transaction);
    if (!Object.isNull(kept) && !Object.isNull(provider)) {
      await this.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chatId, heir.id, ChatHeirs.settingsOf(heir, kept, provider)), transaction);
      await this.chats.setMemberModeAsync(new ChatMemberModeParams(chatId, heir.id, kept.mode), transaction);
      const fork = left.forkedSession;
      if (!Object.isNull(fork) && !left.sessionReset && fork.matches(provider.kind, provider.id))
        await this.chats.takeMemberBackAsync(params,
          fork.withOrigin((await this.messages.findLastProvenanceAsync(chatId, null, transaction))?.nativeSessionId ?? null), new Set(), transaction);
      else {
        const session = left.sessionReset ? null : await this.messages.findResumableSessionAsync(chatId, provider.kind, provider.id, transaction);
        if (!Object.isNull(session))
          await this.chats.setMemberSessionAsync(params, session, true, provider.id, transaction);
        else if (!Object.isNullOrUndefined(before?.sessionProviderId) && before.sessionProviderId !== provider.id) {
          const there = before.keptSessionOn(provider.id);
          await this.chats.setMemberSessionAsync(params, there, !Object.isNull(there), provider.id, transaction);
        }
      }
      const own = before?.nativeSessionId;
      const after = await this.chats.findMemberAsync(params, transaction);
      if (!Object.isNullOrUndefined(own) && after?.nativeSessionId !== own) {
        if (after?.keptSessions.some(t => t.nativeSessionId === own) !== true)
          this.log?.write(Resources.formatSessionEnded(chatId, heir.id, own, Resources.sessionInheritedReason));
        tells.push(await this.insertLineAsync(chatId, SessionChangedLine.ofTakeOver(heir, !Object.isNullOrUndefined(after?.nativeSessionId)), transaction));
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
    const { model, effort, speed } = requested;
    const isElsewhere = provider.id !== heir.providerId;
    const keepsDefaults = !isElsewhere && !Object.isNull(model);
    return new ChatMemberSettings(model, effort, speed, isElsewhere ? provider.id : null, keepsDefaults && Object.isNull(effort) && !Object.isNull(heir.effort),
      keepsDefaults && Object.isNull(speed) && !Object.isNull(heir.speed));
  }

  private async withinBothAsync(heir: Teammate, member: ChatMember | null, requested: RequestedSettings, adapter: IProviderAdapter, picked: string | null,
    transaction: SqlTransaction): Promise<RequestedSettings | null> {
    const mode = Object.isNull(picked) ? requested.mode ?? adapter.defaultMode : picked;
    const isListed = adapter.modes.some(t => t.id === mode);
    if (!Object.isNull(picked))
      return isListed ? ChatHeirs.inMode(requested, mode) : null;
    const own = await this.ownAdapterAsync(heir, member, transaction);
    const chosen = member?.mode ?? heir.mode;
    const limit = Object.isNull(own) ? Resources.handOffReadOnlyLevel : ModeLevels.levelOf(own, chosen);
    const isSame = own === adapter && (chosen ?? adapter.defaultMode) === mode;
    if ((isListed || adapter.modes.length === 0) && (isSame || ModeLevels.mostOf(adapter, mode) <= limit))
      return ChatHeirs.inMode(requested, mode);
    const highest = ModeLevels.translate(adapter, Math.min(ModeLevels.levelOf(adapter, mode), limit));
    return Object.isNull(highest) ? null : ChatHeirs.inMode(requested, highest);
  }

  private async ownAdapterAsync(heir: Teammate, member: ChatMember | null, transaction: SqlTransaction): Promise<IProviderAdapter | null> {
    const provider = await this.providers.findAsync(Object.isNull(member) || Object.isNull(member.mode) ? heir.providerId : heir.inChat(member.settings).providerId, transaction);
    return Object.isNull(provider) || !this.registry.has(provider.kind) ? null : this.registry.get(provider.kind);
  }

  private static inMode(requested: RequestedSettings, mode: string | null): RequestedSettings {
    return new RequestedSettings(requested.kind, requested.model, requested.effort, requested.speed, mode, requested.planFirst, requested.contextWindow);
  }
}
