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
import type { AnswerLimit } from "../../models/answer-limit.js";
import { Guid } from "../../models/guid.js";
import { ReplyWork } from "../../models/reply-work.js";
import { Resources } from "../../resources.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { EngineServices } from "./engine-services.js";
import type { ReplyAccounts } from "./reply-accounts.js";

export class TeammateReplies {
  private static readonly starts: ReplyStartReader = new ReplyStartReader();
  private readonly providers: IProvidersService;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly registry: ProviderKindRegistry;
  private readonly accounts: ReplyAccounts;
  private readonly answerLimitAsync: IEngineCallbacks["answerLimitAsync"];
  private readonly limitRefusalAsync: IEngineCallbacks["limitRefusalAsync"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private readonly chatModeOfAsync: IEngineCallbacks["chatModeOfAsync"];

  public constructor(services: EngineServices, accounts: ReplyAccounts, callbacks: IEngineCallbacks) {
    this.providers = services.providers;
    this.chats = services.chats;
    this.messages = services.messages;
    this.registry = services.registry;
    this.accounts = accounts;
    this.answerLimitAsync = callbacks.answerLimitAsync;
    this.limitRefusalAsync = callbacks.limitRefusalAsync;
    this.plansFirstAsync = callbacks.plansFirstAsync;
    this.chatModeOfAsync = callbacks.chatModeOfAsync;
  }

  public async prepareTeammateReplyAsync(called: Teammate, trigger: Message, sequence: number, createdAt: string, hop: number, turns: number, chain: string | null,
    continued: Message | null, transaction?: SqlTransaction, mayAnswer: boolean = false): Promise<ReplyWork | null> {
    const teammate = await this.chats.teammateInAsync(called, trigger.chatId, transaction);
    const provider = await this.providers.findAsync(teammate.providerId, transaction);
    const limit = await this.answerLimitAsync(trigger, transaction);
    const { canReply } = await this.accounts.nextInAsync(called, trigger.chatId, limit, transaction);
    if (Object.isNull(provider) || !(canReply || (mayAnswer && provider.enabled && this.registry.has(provider.kind)))
      || await this.waitsForModeAsync(called, trigger.chatId, transaction)
      || !Object.isNull(await this.limitRefusalAsync(called, trigger.chatId, limit, transaction)))
      return null;
    const chosen = await this.teammateSettingsOfAsync(teammate, provider.kind, trigger.chatId, limit, transaction);
    return this.replyOfAsync(teammate, provider, chosen, trigger, sequence, createdAt, hop, turns, chain, continued, transaction);
  }

  private async waitsForModeAsync(teammate: Teammate, chatId: string, transaction?: SqlTransaction): Promise<boolean> {
    return (await this.chats.findAsync(chatId, transaction))?.asksModeOf(teammate.id) === true;
  }

  public async refusalOfAsync(teammate: Teammate, trigger: Message, transaction?: SqlTransaction): Promise<string> {
    const { chatId } = trigger;
    if (await this.waitsForModeAsync(teammate, chatId, transaction))
      return Resources.modeNotChosen;
    const { providerId } = await this.chats.teammateInAsync(teammate, chatId, transaction);
    const provider = await this.providers.findAsync(providerId, transaction);
    if (Object.isNull(provider))
      return Resources.providerWasDeleted;
    if (!this.registry.has(provider.kind))
      return Resources.sustainKindMissing;
    return await this.limitRefusalAsync(teammate, chatId, await this.answerLimitAsync(trigger, transaction), transaction)
      ?? (provider.enabled ? Resources.sustainSignedOut : Resources.sustainTurnedOff);
  }

  private async replyOfAsync(teammate: Teammate, provider: Provider, chosen: RequestedSettings, trigger: Message, sequence: number, createdAt: string,
    hop: number, turns: number, chain: string | null, continued: Message | null, transaction?: SqlTransaction): Promise<ReplyWork> {
    const requested = chosen.withPlanFirst(await this.plansFirstAsync(trigger.chatId, chosen.kind, teammate.id, transaction));
    this.registry.get(requested.kind);
    const provenance = new Provenance(provider.id, requested, new ObservedSettings(null, null, null, null), null, false).withAccountAwaited(true);
    const reply = new Message(Guid.createVersion7().toString(), trigger.chatId, sequence, MessageAuthor.Provider, trigger.id,
      MessageStatus.Pending, [], provenance, createdAt, null, null, [], teammate.id, teammate.name, [], null, false, null, false,
      await this.isChatStartedAsync(trigger, transaction));
    return new ReplyWork(reply, provider, teammate.role, trigger, hop, null, chain, continued, turns,
      await this.isChosenHereAsync(trigger.chatId, teammate.id, transaction));
  }

  public async isChosenHereAsync(chatId: string, teammateId: string, transaction?: SqlTransaction): Promise<boolean> {
    return !Object.isNullOrUndefined((await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammateId), transaction))?.settings);
  }

  private async isChatStartedAsync(trigger: Message, transaction?: SqlTransaction): Promise<boolean> {
    if (trigger.author !== MessageAuthor.User)
      return false;
    const source = TeammateReplies.starts.sourceIdOf(trigger);
    return TeammateReplies.starts.isFromAnotherChat(trigger)
      || !Object.isNull(source) && (await this.messages.findAsync(source, transaction))?.isChatStarted === true;
  }

  public async teammateSettingsOfAsync(teammate: Teammate, kind: string, chatId: string, limit: AnswerLimit,
    transaction?: SqlTransaction): Promise<RequestedSettings> {
    const own = (await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammate.id), transaction))?.settings ?? null;
    const mode = await this.chatModeOfAsync(teammate, kind, chatId, limit, transaction);
    const here = teammate.inChat(own);
    const { model, effort, speed } = here.settingsWith(own);
    return new RequestedSettings(kind, model, effort, speed, mode, false, model === here.model ? here.contextWindow : null);
  }
}
