/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ServiceException } from "@noldova/teamrun.services";
import { AbilityAnswer, type ConversationMember, DetailKind, ErrorCode, Event, EventName, Message, MessageAuthor, MessageDetail, MessageStatus, type Provider,
  ProviderAbility, Resources as ProtocolResources, type RequestedSettings } from "@noldova/teamrun.protocol";

import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { Guid } from "../../models/guid.js";
import { SessionCompaction } from "../../models/session-compaction.js";
import { Resources } from "../../resources.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { HandoverSummaries } from "../sustain/handover-summaries.js";
import type { ParticipantContext } from "./participant-context.js";

export class OwnCompactions {
  private readonly messages: IMessagesService;
  private readonly registry: ProviderKindRegistry;
  private readonly summaries: HandoverSummaries;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly pending: Map<string, Promise<void>> = new Map<string, Promise<void>>();

  public constructor(messages: IMessagesService, registry: ProviderKindRegistry, summaries: HandoverSummaries, events: IEventSink, log: ILog | null) {
    this.messages = messages;
    this.registry = registry;
    this.summaries = summaries;
    this.events = events;
    this.log = log;
  }

  public static thresholdOf(windowTokens: number): number {
    return Math.min(Math.floor(windowTokens * Resources.ownCompactionShare), windowTokens - Resources.ownCompactionReserve);
  }

  public static keptTokensOf(windowTokens: number): number {
    return Math.min(Resources.ownCompactionKeptTokens, Math.floor(windowTokens / Resources.ownCompactionKeptDivisor));
  }

  public static estimateOf(text: string): number {
    return Math.ceil(text.length / Resources.charactersPerToken);
  }

  public compactsItself(kind: string): boolean {
    if (!this.registry.has(kind))
      return false;
    const adapter = this.registry.get(kind);
    return !Object.isNullOrUndefined(adapter.compactSessionAsync) && !Object.isNullOrUndefined(adapter.askIsolated)
      && adapter.descriptor.abilities?.cellOf(ProviderAbility.AutoCompact).answer === AbilityAnswer.Cannot;
  }

  public async settledAsync(chatId: string, teammateId: string | null): Promise<void> {
    if (Object.isNull(teammateId))
      return;
    await this.pending.get(OwnCompactions.keyOf(chatId, teammateId));
  }

  public async afterTurnAsync(reply: Message, member: ConversationMember | null, provider: Provider | null, requested: RequestedSettings, folder: string,
    context: ParticipantContext): Promise<void> {
    if (Object.isNull(member) || Object.isNull(provider) || Object.isNull(reply.teammateId) || !this.compactsItself(requested.kind))
      return;
    const done = await this.messages.findAsync(reply.id);
    const session = done?.provenance?.nativeSessionId ?? null;
    if (Object.isNullOrUndefined(done) || done.status !== MessageStatus.Completed || Object.isNull(session))
      return;
    const usage = done.provenance?.usage?.context ?? null;
    const window = usage?.windowTokens ?? requested.contextWindow;
    if (Object.isNull(window))
      return;
    const used = usage?.usedTokens ?? OwnCompactions.estimateOf(await context.transcriptSinceCompactionAsync(done));
    if (used < OwnCompactions.thresholdOf(window))
      return;
    const key = OwnCompactions.keyOf(reply.conversationId, reply.teammateId);
    if (this.pending.has(key))
      return;
    const work = this.compactAsync(done, member, provider, requested, folder, session, window, context).then(() => undefined, () => undefined)
      .finally(() => this.pending.delete(key));
    this.pending.set(key, work);
  }

  public async compactAsync(reply: Message, member: ConversationMember, provider: Provider, requested: RequestedSettings, folder: string, session: string,
    windowTokens: number | null, context: ParticipantContext): Promise<string> {
    const teammateId = member.teammateId;
    const name = reply.teammateName;
    try {
      const prompt = await context.createCompactionPromptAsync(reply, windowTokens);
      if (Object.isNull(prompt))
        return await this.postAsync(reply, teammateId, name, null, null, Resources.nothingToCompact);
      const summary = await this.summaries.askAsync(provider, requested, prompt.text, AbortSignal.timeout(Resources.ownSummaryTimeout));
      if (Object.isNull(summary))
        return await this.postAsync(reply, teammateId, name, null, null, Resources.formatOwnCompactionFailed(name, Resources.ownCompactionUnanswered));
      const kept = OwnCompactions.keptTokensOf(windowTokens ?? Resources.handoverDefaultWindowTokens);
      await this.compactorOf(requested.kind)(new SessionCompaction(provider, session, folder, Resources.formatOwnCompactionSummary(summary), kept),
        AbortSignal.timeout(Resources.ownSummaryTimeout));
      return await this.postAsync(reply, teammateId, name, prompt.through, summary, Resources.formatOwnCompaction(name));
    }
    catch (error) {
      this.log?.write(Resources.formatOwnSummaryFailed(provider.id, Resources.formatFailureKind(error)));
      return await this.postAsync(reply, teammateId, name, null, null, Resources.formatOwnCompactionFailed(name, Resources.formatFailureKind(error)));
    }
  }

  private async postAsync(reply: Message, teammateId: string, name: string | null, through: number | null, summary: string | null, text: string): Promise<string> {
    const now = new Date().toISOString();
    const compacted = !Object.isNull(summary);
    const payload = {
      [ProtocolResources.sourceField]: ProtocolResources.sessionCompactedSource,
      [ProtocolResources.teammateIdField]: teammateId,
      [ProtocolResources.teammateNameField]: name,
      [ProtocolResources.throughSequenceField]: through,
      [ProtocolResources.summaryField]: summary,
      [Resources.compactionField]: compacted
    };
    const sequence = await this.messages.nextSequenceAsync(reply.conversationId);
    const divider = new Message(Guid.createVersion7().toString(), reply.conversationId, sequence, MessageAuthor.TeamRun, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, text, payload, now)], null, now, null, now);
    await this.messages.insertAsync(divider);
    if (compacted)
      await this.summaries.keepAsync(reply.conversationId, teammateId, sequence - 1, summary, reply.provenance?.requested.kind ?? String.empty);
    this.events.publish(new Event(EventName.MessageCreated, divider.toJson()));
    return text;
  }

  private compactorOf(kind: string): (compaction: SessionCompaction, signal: AbortSignal) => Promise<void> {
    const adapter = this.registry.get(kind);
    const compact = adapter.compactSessionAsync;
    if (Object.isUndefined(compact))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatOwnCompactionUnsupported(adapter.descriptor.displayName), [kind]);
    return compact.bind(adapter);
  }

  private static keyOf(chatId: string, teammateId: string): string {
    return `${chatId}${Resources.lineSeparator}${teammateId}`;
  }
}
