/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import { ChatMemberParams, Message, MessageAuthor, MessageStatus, ObservedSettings, Provenance, type Provider, ReplyStartReader,
  RequestedSettings, type Teammate } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import { Guid } from "../../models/guid.js";
import { ReplyWork } from "../../models/reply-work.js";
import { Resources } from "../../resources.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { EngineServices } from "./engine-services.js";

export class TeammateReplies {
  private static readonly starts: ReplyStartReader = new ReplyStartReader();
  private readonly providers: IProvidersService;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly registry: ProviderKindRegistry;
  private readonly canReply: IEngineCallbacks["canReply"];
  private readonly answersOutsideAsync: IEngineCallbacks["answersOutsideAsync"];
  private readonly resolveProviderAsync: IEngineCallbacks["resolveProviderAsync"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private readonly chatModeOfAsync: IEngineCallbacks["chatModeOfAsync"];

  public constructor(services: EngineServices, callbacks: IEngineCallbacks) {
    this.providers = services.providers;
    this.chats = services.chats;
    this.messages = services.messages;
    this.registry = services.registry;
    this.canReply = callbacks.canReply;
    this.answersOutsideAsync = callbacks.answersOutsideAsync;
    this.resolveProviderAsync = callbacks.resolveProviderAsync;
    this.plansFirstAsync = callbacks.plansFirstAsync;
    this.chatModeOfAsync = callbacks.chatModeOfAsync;
  }

  public async prepareTeammateReplyAsync(called: Teammate, trigger: Message, sequence: number, createdAt: string, hop: number, turns: number, chain: string | null,
    continued: Message | null, transaction?: SqlTransaction, mayAnswer: boolean = false): Promise<ReplyWork | null> {
    const teammate = await this.chats.teammateInAsync(called, trigger.chatId, transaction);
    const provider = await this.providers.findAsync(teammate.providerId, transaction);
    if (Object.isNull(provider) || !(this.canReply(provider) || (mayAnswer && provider.enabled && this.registry.has(provider.kind))))
      return null;
    const chosen = await this.teammateSettingsOfAsync(teammate, provider.kind, trigger.chatId, await this.answersOutsideAsync(trigger, transaction), transaction);
    return this.replyOfAsync(teammate, provider, chosen, trigger, sequence, createdAt, hop, turns, chain, continued, transaction);
  }

  public async refusalOfAsync(teammate: Teammate, chatId: string, transaction?: SqlTransaction): Promise<string> {
    const { providerId } = await this.chats.teammateInAsync(teammate, chatId, transaction);
    const provider = await this.providers.findAsync(providerId, transaction);
    if (Object.isNull(provider))
      return Resources.providerWasDeleted;
    if (!this.registry.has(provider.kind))
      return Resources.sustainKindMissing;
    return provider.enabled ? Resources.sustainSignedOut : Resources.sustainTurnedOff;
  }

  public async prepareDefaultReplyAsync(settings: RequestedSettings, providerId: string | null, trigger: Message, sequence: number, createdAt: string, hop: number,
    turns: number, transaction?: SqlTransaction): Promise<ReplyWork> {
    const provider = await this.resolveProviderAsync(settings, providerId, transaction);
    return this.replyOfAsync(null, provider, settings, trigger, sequence, createdAt, hop, turns, null, null, transaction);
  }

  private async replyOfAsync(teammate: Teammate | null, provider: Provider | null, chosen: RequestedSettings, trigger: Message, sequence: number, createdAt: string,
    hop: number, turns: number, chain: string | null, continued: Message | null, transaction?: SqlTransaction): Promise<ReplyWork> {
    const requested = chosen.withPlanFirst(await this.plansFirstAsync(trigger.chatId, chosen.kind, teammate?.id ?? null, transaction));
    this.registry.get(requested.kind);
    const provenance = new Provenance(provider?.id ?? null, requested, new ObservedSettings(null, null, null, null), null, false);
    const reply = new Message(Guid.createVersion7().toString(), trigger.chatId, sequence, MessageAuthor.Provider, trigger.id,
      MessageStatus.Pending, [], provenance, createdAt, null, null, [], teammate?.id ?? null, teammate?.name ?? null, [], null, false, null, false,
      await this.isChatStartedAsync(trigger, transaction));
    return new ReplyWork(reply, provider, teammate?.role ?? null, trigger, hop, null, chain, continued, turns);
  }

  private async isChatStartedAsync(trigger: Message, transaction?: SqlTransaction): Promise<boolean> {
    if (trigger.author !== MessageAuthor.User)
      return false;
    const source = TeammateReplies.starts.sourceIdOf(trigger);
    return TeammateReplies.starts.isFromAnotherChat(trigger)
      || !Object.isNull(source) && (await this.messages.findAsync(source, transaction))?.isChatStarted === true;
  }

  public async teammateSettingsOfAsync(teammate: Teammate, kind: string, chatId: string, outside: boolean,
    transaction?: SqlTransaction): Promise<RequestedSettings> {
    const own = (await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammate.id), transaction))?.settings ?? null;
    const mode = await this.chatModeOfAsync(teammate, kind, chatId, outside, transaction);
    const here = teammate.inChat(own);
    const { model, effort, speed } = here.settingsWith(own);
    return new RequestedSettings(kind, model, effort, speed, mode, false, model === here.model ? here.contextWindow : null);
  }
}
