/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import { ConversationMemberParams, Message, MessageAuthor, MessageStatus, ObservedSettings, Provenance, type Provider, RequestedSettings,
  type Teammate } from "@noldova/teamrun.protocol";

import type { IConversationsService } from "../../interfaces/i-conversations.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import { Guid } from "../../models/guid.js";
import { ReplyWork } from "../../models/reply-work.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { EngineServices } from "./engine-services.js";

export class TeammateReplies {
  private readonly providers: IProvidersService;
  private readonly conversations: IConversationsService;
  private readonly registry: ProviderKindRegistry;
  private readonly canReply: IEngineCallbacks["canReply"];
  private readonly answersOutsideAsync: IEngineCallbacks["answersOutsideAsync"];
  private readonly resolveProviderAsync: IEngineCallbacks["resolveProviderAsync"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];
  private readonly chatModeOfAsync: IEngineCallbacks["chatModeOfAsync"];

  public constructor(services: EngineServices, callbacks: IEngineCallbacks) {
    this.providers = services.providers;
    this.conversations = services.conversations;
    this.registry = services.registry;
    this.canReply = callbacks.canReply;
    this.answersOutsideAsync = callbacks.answersOutsideAsync;
    this.resolveProviderAsync = callbacks.resolveProviderAsync;
    this.plansFirstAsync = callbacks.plansFirstAsync;
    this.chatModeOfAsync = callbacks.chatModeOfAsync;
  }

  public async prepareTeammateReplyAsync(teammate: Teammate, trigger: Message, sequence: number, createdAt: string, hop: number, turns: number, chain: string | null,
    continued: Message | null, transaction?: SqlTransaction): Promise<ReplyWork | null> {
    const provider = await this.providers.findAsync(teammate.providerId, transaction);
    if (Object.isNull(provider) || !this.canReply(provider))
      return null;
    const chosen = await this.teammateSettingsOfAsync(teammate, provider.kind, trigger.conversationId, await this.answersOutsideAsync(trigger, transaction), transaction);
    return this.replyOfAsync(teammate, provider, chosen, trigger, sequence, createdAt, hop, turns, chain, continued, transaction);
  }

  public async prepareDefaultReplyAsync(settings: RequestedSettings, providerId: string | null, trigger: Message, sequence: number, createdAt: string, hop: number,
    turns: number, transaction?: SqlTransaction): Promise<ReplyWork> {
    const provider = await this.resolveProviderAsync(settings, providerId, transaction);
    return this.replyOfAsync(null, provider, settings, trigger, sequence, createdAt, hop, turns, null, null, transaction);
  }

  private async replyOfAsync(teammate: Teammate | null, provider: Provider | null, chosen: RequestedSettings, trigger: Message, sequence: number, createdAt: string,
    hop: number, turns: number, chain: string | null, continued: Message | null, transaction?: SqlTransaction): Promise<ReplyWork> {
    const requested = chosen.withPlanFirst(await this.plansFirstAsync(trigger.conversationId, chosen.kind, teammate?.id ?? null, transaction));
    this.registry.get(requested.kind);
    const provenance = new Provenance(provider?.id ?? null, requested, new ObservedSettings(null, null, null, null), null, false);
    const reply = new Message(Guid.createVersion7().toString(), trigger.conversationId, sequence, MessageAuthor.Provider, trigger.id,
      MessageStatus.Pending, [], provenance, createdAt, null, null, [], teammate?.id ?? null, teammate?.name ?? null);
    return new ReplyWork(reply, provider, teammate?.role ?? null, trigger, hop, null, chain, continued, turns);
  }

  private async teammateSettingsOfAsync(teammate: Teammate, kind: string, conversationId: string, outside: boolean,
    transaction?: SqlTransaction): Promise<RequestedSettings> {
    const own = (await this.conversations.findMemberAsync(new ConversationMemberParams(conversationId, teammate.id), transaction))?.settings ?? null;
    const mode = await this.chatModeOfAsync(teammate, kind, conversationId, outside, transaction);
    if (Object.isNull(own))
      return new RequestedSettings(kind, teammate.model, teammate.effort, teammate.speed, mode, false, teammate.contextWindow);
    const model = own.model ?? teammate.model;
    const contextWindow = model === teammate.model ? teammate.contextWindow : null;
    return new RequestedSettings(kind, model, own.effort ?? teammate.effort, own.speed ?? teammate.speed, mode, false, contextWindow);
  }
}
