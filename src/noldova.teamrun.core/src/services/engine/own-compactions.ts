/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject } from "@noldova/context.json";
import { AbilityAnswer, ChatMemberParams, DetailKind, Event, EventName, Message, MessageAuthor, MessageDetail, MessageStatus, type Provider,
  ProviderAbility, Resources as ProtocolResources, type RequestedSettings } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { Guid } from "../../models/guid.js";
import { SessionCompaction } from "../../models/session-compaction.js";
import { SummaryPrompt } from "../../models/summary-prompt.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { HandoverSummaries } from "../sustain/handover-summaries.js";
import type { ParticipantContext } from "./participant-context.js";
import { PendingCompaction } from "./pending-compaction.js";

export class OwnCompactions {
  private readonly context: DatabaseContext;
  private readonly messages: IMessagesService;
  private readonly chats: IChatsService;
  private readonly registry: ProviderKindRegistry;
  private readonly summaries: HandoverSummaries;
  private readonly events: IEventSink;
  private readonly timer: ITimer;
  private readonly log: ILog | null;
  private readonly pending: Map<string, PendingCompaction> = new Map<string, PendingCompaction>();

  public constructor(context: DatabaseContext, messages: IMessagesService, chats: IChatsService, registry: ProviderKindRegistry, summaries: HandoverSummaries,
    events: IEventSink, timer: ITimer, log: ILog | null) {
    this.context = context;
    this.messages = messages;
    this.chats = chats;
    this.registry = registry;
    this.summaries = summaries;
    this.events = events;
    this.timer = timer;
    this.log = log;
  }

  public static thresholdOf(windowTokens: number): number {
    return windowTokens - Math.max(Math.floor(windowTokens * Resources.ownCompactionHeadroomShare),
      Math.min(Resources.ownCompactionReserve, Math.floor(windowTokens / Resources.ownCompactionKeptDivisor)));
  }

  public static keptTokensOf(windowTokens: number): number {
    return Math.min(Resources.ownCompactionKeptTokens, Math.floor(windowTokens / Resources.ownCompactionKeptDivisor));
  }

  public static estimateOf(text: string): number {
    return Math.ceil(text.length / Resources.charactersPerToken);
  }

  public compactsItself(kind: string, windowTokens: number | null): boolean {
    if (!this.registry.has(kind))
      return false;
    const adapter = this.registry.get(kind);
    if (Object.isNullOrUndefined(adapter.askIsolated))
      return false;
    if (adapter.descriptor.abilities?.cellOf(ProviderAbility.AutoCompact).answer === AbilityAnswer.Cannot)
      return true;
    return !Object.isNull(windowTokens) && !Object.isNullOrUndefined(adapter.compactsOwnSessionAt) && !adapter.compactsOwnSessionAt(windowTokens);
  }

  public mayCompact(kind: string): boolean {
    return this.compactsItself(kind, null) || this.leavesWindowsToTeamRun(kind);
  }

  public async settledAsync(chatId: string, teammateId: string | null, signal: AbortSignal): Promise<void> {
    const pending = this.pending.get(OwnCompactions.keyOf(chatId, teammateId));
    if (Object.isUndefined(pending))
      return;
    const waited = new AbortController();
    const limit = this.timer.delayAsync(Resources.ownCompactionWaitLimit, AbortSignal.any([signal, waited.signal])).then(() => undefined, () => undefined);
    try {
      await Promise.race([pending.work, limit]);
    }
    finally {
      waited.abort();
    }
  }

  public afterTurn(reply: Message, provider: Provider | null, requested: RequestedSettings, folder: string, context: ParticipantContext): void {
    const key = OwnCompactions.keyOf(reply.chatId, reply.teammateId);
    if (Object.isNull(provider) || !this.mayCompact(requested.kind) || this.pending.has(key))
      return;
    const pending = new PendingCompaction(reply.chatId);
    this.pending.set(key, pending);
    pending.work = this.compactAfterAsync(reply, provider, requested, folder, context, pending.stop.signal)
      .then(() => undefined, (error: unknown) => this.log?.write(Resources.formatOwnCompactionUnposted(reply.chatId, Resources.formatFailureKind(error))))
      .finally(() => {
        if (this.pending.get(key) === pending)
          this.pending.delete(key);
      });
  }

  public async compactAsync(reply: Message, triggerId: string | null, provider: Provider, requested: RequestedSettings, folder: string, session: string,
    windowTokens: number | null, context: ParticipantContext, signal: AbortSignal,
    answerAsync: (text: string, payload: JsonObject, keepAsync: (transaction?: SqlTransaction) => Promise<void>) => Promise<void>): Promise<boolean> {
    const askedAt = new Date().toISOString();
    const compacted = await this.compactSessionAsync(reply, triggerId, provider, requested, folder, session, windowTokens, context, signal);
    if (signal.aborted)
      return false;
    if (Object.isString(compacted)) {
      await answerAsync(compacted, OwnCompactions.payloadOf(reply, null, null, false, null), () => Promise.resolve());
      return true;
    }
    const teammateId = reply.teammateId;
    const replaces = !this.editsInPlace(requested.kind);
    await answerAsync(replaces ? Resources.formatOwnCompactionReplaced(reply.teammateName) : Resources.formatOwnCompaction(reply.teammateName),
      OwnCompactions.payloadOf(reply, compacted.through, compacted.text, replaces, askedAt), async transaction => {
        if (!Object.isNull(teammateId))
          await this.summaries.keepAsync(reply.chatId, teammateId, compacted.through, compacted.text, requested.kind, transaction);
        if (replaces)
          await this.replaceSessionAsync(reply.chatId, teammateId, transaction);
      });
    return true;
  }

  public forget(chatId: string): void {
    for (const [key, pending] of this.pending)
      if (pending.chatId === chatId) {
        pending.stop.abort();
        this.pending.delete(key);
      }
  }

  public async stopAllAsync(): Promise<void> {
    const all = [...this.pending.values()];
    this.pending.clear();
    for (const pending of all)
      pending.stop.abort();
    await Promise.all(all.map(t => t.work));
  }

  public async idleAsync(): Promise<void> {
    while (this.pending.size > 0)
      await Promise.all([...this.pending.values()].map(t => t.work));
  }

  private leavesWindowsToTeamRun(kind: string): boolean {
    return this.registry.has(kind) && !Object.isNullOrUndefined(this.registry.get(kind).askIsolated)
      && !Object.isNullOrUndefined(this.registry.get(kind).compactsOwnSessionAt);
  }

  private async compactAfterAsync(reply: Message, provider: Provider, requested: RequestedSettings, folder: string, context: ParticipantContext,
    signal: AbortSignal): Promise<void> {
    const done = await this.messages.findAsync(reply.id);
    const session = done?.provenance?.nativeSessionId;
    if (Object.isNullOrUndefined(done) || done.status !== MessageStatus.Completed || Object.isNullOrUndefined(session))
      return;
    const usage = done.provenance?.usage?.context;
    const window = usage?.windowTokens ?? requested.contextWindow;
    if (Object.isNull(window) || !this.compactsItself(requested.kind, window))
      return;
    const used = usage?.usedTokens ?? OwnCompactions.estimateOf(await context.transcriptSinceCompactionAsync(done));
    if (used < OwnCompactions.thresholdOf(window))
      return;
    await this.compactAsync(done, null, provider, requested, folder, session, window, context, signal,
      (text, payload, keepAsync) => this.postAsync(done, text, payload, keepAsync, signal));
  }

  private async compactSessionAsync(reply: Message, triggerId: string | null, provider: Provider, requested: RequestedSettings, folder: string,
    session: string, windowTokens: number | null, context: ParticipantContext, signal: AbortSignal): Promise<SummaryPrompt | string> {
    const name = reply.teammateName;
    try {
      const window = windowTokens ?? Resources.handoverDefaultWindowTokens;
      const prompt = await context.createCompactionPromptAsync(reply, triggerId, window);
      if (Object.isNull(prompt))
        return Resources.formatOwnCompactionFailed(name, Resources.ownCompactionNoRoom);
      const limited = AbortSignal.any([signal, AbortSignal.timeout(Resources.ownSummaryTimeout)]);
      const summary = await this.summaries.askAsync(provider, requested, prompt.text, limited);
      signal.throwIfAborted();
      if (Object.isNull(summary))
        return Resources.formatOwnCompactionFailed(name, Resources.ownCompactionUnanswered);
      const adapter = this.registry.get(requested.kind);
      if (!Object.isUndefined(adapter.compactSessionAsync)) {
        const edits = await this.context.instructionEdits.readTextsAsync();
        await adapter.compactSessionAsync(new SessionCompaction(provider, session, folder, Resources.formatOwnCompactionSummary(summary, edits),
          OwnCompactions.keptTokensOf(window), edits), limited);
      }
      return new SummaryPrompt(prompt.through, summary);
    }
    catch (error) {
      if (!signal.aborted)
        this.log?.write(Resources.formatOwnSummaryFailed(provider.id, Resources.formatFailureKind(error)));
      return Resources.formatOwnCompactionFailed(name, Resources.formatFailureKind(error));
    }
  }

  private async postAsync(reply: Message, text: string, payload: JsonObject, keepAsync: (transaction: SqlTransaction) => Promise<void>,
    signal: AbortSignal): Promise<void> {
    const divider = await this.context.database.connection.runInTransactionAsync(async transaction => {
      signal.throwIfAborted();
      const now = new Date().toISOString();
      const sequence = await this.messages.nextSequenceAsync(reply.chatId, transaction);
      const posted = new Message(Guid.createVersion7().toString(), reply.chatId, sequence, MessageAuthor.TeamRun, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Note, text, payload, now)], null, now, null, now);
      await this.messages.insertAsync(posted, transaction);
      await keepAsync(transaction);
      return posted;
    });
    this.events.publish(new Event(EventName.MessageCreated, divider.toJson()));
  }

  private editsInPlace(kind: string): boolean {
    return !Object.isUndefined(this.registry.get(kind).compactSessionAsync);
  }

  private async replaceSessionAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<void> {
    if (Object.isNull(teammateId)) {
      await this.chats.setSessionResetAsync(chatId, true, transaction);
      return;
    }
    const member = new ChatMemberParams(chatId, teammateId);
    if (!Object.isNull(await this.chats.findMemberAsync(member, transaction)))
      await this.chats.setMemberSessionAsync(member, null, false, null, transaction);
  }

  private static payloadOf(reply: Message, through: number | null, summary: string | null, newSession: boolean, askedAt: string | null): JsonObject {
    return {
      [ProtocolResources.sourceField]: ProtocolResources.sessionCompactedSource,
      [ProtocolResources.teammateIdField]: reply.teammateId,
      [ProtocolResources.teammateNameField]: reply.teammateName,
      [ProtocolResources.throughSequenceField]: through,
      [ProtocolResources.throughAtField]: Object.isNull(through) ? null : reply.createdAt,
      [ProtocolResources.summaryField]: summary,
      [ProtocolResources.newSessionField]: newSession,
      [Resources.compactionField]: !Object.isNull(summary),
      [Resources.summaryAskedAtField]: askedAt
    };
  }

  private static keyOf(chatId: string, teammateId: string | null): string {
    return `${chatId}${Resources.lineSeparator}${teammateId ?? String.empty}`;
  }
}
