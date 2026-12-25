/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DestroyRef, Injectable, inject, type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import {
  ChatIdParams,
  ChatRewoundPayload,
  DetailEventPayload,
  DetailKind,
  EventName,
  Message,
  MessageAuthor,
  type MessageDetail,
  MessageDetailsAfterParams,
  MessageDetailsPageParams,
  MessageIdParams,
  MessagePageParams,
  MessageStatus,
  MethodName,
  PlansClearedPayload,
  ReplyPage,
  ReplyPanel,
  ReplyPlan,
  ReplySummary
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ReplyExpansion } from "../models/reply-expansion";
import { ReplyHistorySource } from "../models/reply-history-source";
import { ChatStoreService } from "./chat-store.service";
import { ClockService } from "./clock.service";

@Injectable()
export class ReplyHistoryService {
  private static readonly OPEN_STATUSES: readonly MessageStatus[] = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval];

  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly sourceSignal: WritableSignal<ReplyHistorySource | null> = signal(null);
  private readonly loadingSignal: WritableSignal<boolean> = signal(false);
  private readonly errorSignal: WritableSignal<string | null> = signal(null);
  private readonly ranCommandsSignal: WritableSignal<boolean> = signal(false);
  private readonly hasUnreadableSignal: WritableSignal<boolean> = signal(false);
  private readonly hasMoreSignal: WritableSignal<boolean> = signal(false);
  private readonly clearingSignal: WritableSignal<boolean> = signal(false);
  private readonly clearErrorSignal: WritableSignal<string | null> = signal(null);
  private readonly replies: Set<string> = new Set();
  private readonly dirty: Set<string> = new Set();
  private readonly revisions: Map<string, number> = new Map();
  private readonly changed: Map<string, Set<number>> = new Map();
  private readonly expansions: Map<string, ReplyExpansion> = new Map();
  private readonly shownDetails: Map<string, Message> = new Map();
  private readonly copiedDetails: Map<string, Message> = new Map();
  private readonly copyReads: Map<string, Promise<void>> = new Map();
  private readonly subscriptions: readonly (() => void)[];
  private panel: ReplyPanel = ReplyPanel.Activity;
  private conversationId: string | null = null;
  private generation: number = 0;
  private cancelRefresh: (() => void) | null = null;

  public readonly source: Signal<ReplyHistorySource | null> = this.sourceSignal.asReadonly();
  public readonly loading: Signal<boolean> = this.loadingSignal.asReadonly();
  public readonly error: Signal<string | null> = this.errorSignal.asReadonly();
  public readonly ranCommands: Signal<boolean> = this.ranCommandsSignal.asReadonly();
  public readonly hasUnreadable: Signal<boolean> = this.hasUnreadableSignal.asReadonly();
  public readonly hasMore: Signal<boolean> = this.hasMoreSignal.asReadonly();
  public readonly clearing: Signal<boolean> = this.clearingSignal.asReadonly();
  public readonly clearError: Signal<string | null> = this.clearErrorSignal.asReadonly();

  public constructor() {
    const names = [EventName.MessageCreated, EventName.MessageUpdated, EventName.DetailAppended, EventName.DetailUpdated, EventName.ChatRewound,
      EventName.PlansCleared];
    this.subscriptions = names.map(t => this.context.onEvent(Resources.formatQualifiedName(t), u => this.apply(t, u)));
    inject(DestroyRef).onDestroy(() => {
      this.reset();
      for (const unsubscribe of this.subscriptions)
        unsubscribe();
    });
  }

  public select(conversationId: string | null, panel: ReplyPanel): void {
    if (conversationId !== this.conversationId || panel !== this.panel)
      this.expansions.clear();
    this.reset();
    this.conversationId = conversationId;
    this.panel = panel;
    this.sourceSignal.set(null);
    if (!Object.isNull(conversationId))
      void this.loadNewest(conversationId);
  }

  public retry(): void {
    this.select(this.conversationId, this.panel);
  }

  public isFinishedPlan(summary: ReplySummary): boolean {
    return ReplyPlan.ofDetails(summary.preview.details)?.approved === true
      || (!ReplyHistoryService.OPEN_STATUSES.includes(summary.preview.status) && !this.store.awaitsPlanApproval(summary.preview));
  }

  public async clearFinishedPlans(): Promise<void> {
    const conversationId = this.conversationId;
    if (Object.isNull(conversationId) || this.clearingSignal())
      return;
    const generation = this.generation;
    this.clearingSignal.set(true);
    this.clearErrorSignal.set(null);
    try {
      const cleared = PlansClearedPayload.fromJson(await this.request(MethodName.PlanClearFinished, new ChatIdParams(conversationId).toJson()));
      if (generation === this.generation)
        this.removeCleared(cleared);
    }
    catch (error) {
      if (generation === this.generation)
        this.clearErrorSignal.set(error instanceof Error ? error.message : String(error));
    }
    finally {
      if (generation === this.generation)
        this.clearingSignal.set(false);
    }
  }

  public async loadOlder(): Promise<void> {
    const source = this.sourceSignal();
    const oldest = source?.oldest;
    if (Object.isNull(source) || Object.isNullOrUndefined(oldest) || !this.hasMoreSignal() || this.loadingSignal())
      return;
    const page = await this.readPage(oldest.preview.chatId, oldest.preview.sequence);
    if (Object.isNull(page))
      return;
    this.hasMoreSignal.set(page.hasEarlier);
    if (page.hasUnreadable)
      this.hasUnreadableSignal.set(true);
    source.addOlder(page.replies);
    this.refreshDirty();
  }

  public async loadAll(): Promise<void> {
    const source = this.sourceSignal();
    while (!Object.isNull(source) && source === this.sourceSignal() && this.hasMoreSignal() && !this.loadingSignal()) {
      const length = source.length();
      await this.loadOlder();
      if (source.length() === length)
        return;
    }
  }

  public async indexOf(messageId: string): Promise<number | null> {
    const source = this.sourceSignal();
    if (Object.isNull(source))
      return null;
    for (;;) {
      const index = source.items.findIndex(t => t.preview.id === messageId);
      if (index >= 0 && (index >= Resources.replyEdgeRows || !this.hasMoreSignal()))
        return index;
      const length = source.length();
      await this.loadOlder();
      if (source !== this.sourceSignal() || source.length() === length)
        return null;
    }
  }

  public async readDetails(messageId: string): Promise<Message | null> {
    const value = await this.request(MethodName.MessageDetails, new MessageIdParams(messageId).toJson());
    return Object.isNull(value) ? null : this.readOnAsync(Message.fromJson(value), -1, new Set());
  }

  public async readDetailsAfter(messageId: string, afterSequence: number, sequences: readonly number[]): Promise<Message | null> {
    const value = await this.request(MethodName.MessageDetailsAfter, new MessageDetailsAfterParams(messageId, afterSequence, sequences).toJson());
    return Object.isNull(value) ? null : this.readOnAsync(Message.fromJson(value), afterSequence, new Set(sequences));
  }

  private async readOnAsync(message: Message, afterSequence: number, changed: ReadonlySet<number>): Promise<Message | null> {
    const lowest = Math.min(afterSequence, ...[...changed].map(t => t - 1));
    let details = message.details;
    for (let read = message, first = details.at(0); ReplyHistoryService.readsBack(read, first, lowest); first = read.details.at(0)) {
      const value = await this.request(MethodName.MessageDetailsPage,
        new MessageDetailsPageParams(message.id, Object.isUndefined(first) ? null : first.sequence).toJson());
      if (Object.isNull(value))
        return null;
      read = Message.fromJson(value);
      details = [...read.details.filter(t => t.kind !== DetailKind.Text && (t.sequence > afterSequence || changed.has(t.sequence))), ...details];
    }
    return message.hasEarlierDetails ? message.withDetails(details) : message;
  }

  public takeChanged(messageId: string): ReadonlySet<number> {
    const changed = this.changed.get(messageId) ?? new Set<number>();
    this.changed.delete(messageId);
    return changed;
  }

  public restoreChanged(messageId: string, sequences: ReadonlySet<number>): void {
    const changed = this.changed.get(messageId) ?? new Set<number>();
    for (const sequence of sequences)
      changed.add(sequence);
    this.changed.set(messageId, changed);
  }

  public forgetShownPlans(): void {
    for (const expansion of this.expansions.values())
      expansion.planFinished.set(null);
  }

  public shownDetailsOf(messageId: string): Message | null {
    return this.shownDetails.get(messageId) ?? this.copiedDetails.get(messageId) ?? null;
  }

  public keepShownDetails(details: Message): void {
    this.shownDetails.set(details.id, details);
    this.copiedDetails.delete(details.id);
  }

  public readOpened(messageId: string): void {
    if (this.copyReads.has(messageId))
      return;
    const read = this.readForCopyAsync(messageId);
    this.copyReads.set(messageId, read);
    void read.then(() => this.endCopyRead(messageId, read), () => this.endCopyRead(messageId, read));
  }

  public dropShownDetails(details: Message | null): void {
    if (!Object.isNull(details) && this.shownDetails.get(details.id) === details)
      this.shownDetails.delete(details.id);
  }

  public expansionOf(messageId: string): ReplyExpansion {
    const found = this.expansions.get(messageId);
    if (!Object.isUndefined(found))
      return found;
    const expansion = new ReplyExpansion();
    this.expansions.set(messageId, expansion);
    return expansion;
  }

  private static readsBack(read: Message, first: MessageDetail | undefined, lowest: number): boolean {
    return read.hasEarlierDetails && (Object.isUndefined(first) || first.sequence > lowest + 1);
  }

  private static removeSuperseded(source: ReplyHistorySource, newer: ReplySummary): void {
    const superseded = source.items.filter(t => t.preview.sequence < newer.preview.sequence && t.preview.teammateId === newer.preview.teammateId
      && (!Object.isNull(t.preview.teammateId) || t.preview.provenance?.providerId === newer.preview.provenance?.providerId)
      && ReplyPlan.ofDetails(t.preview.details)?.isUnfinished === true);
    for (const reply of superseded)
      source.remove(reply.preview.id);
  }

  private async loadNewest(conversationId: string): Promise<void> {
    const generation = this.generation;
    this.loadingSignal.set(true);
    await this.store.historyReadAsync(conversationId);
    if (generation !== this.generation)
      return;
    const page = await this.readPage(conversationId, null);
    if (Object.isNull(page) || generation !== this.generation)
      return;
    this.hasMoreSignal.set(page.hasEarlier);
    this.ranCommandsSignal.set(page.ranCommands);
    this.hasUnreadableSignal.set(page.hasUnreadable);
    this.sourceSignal.set(new ReplyHistorySource(page.replies, t => this.copyReads.get(t) ?? null));
    this.refreshDirty();
  }

  private async readPage(conversationId: string, before: number | null): Promise<ReplyPage | null> {
    const generation = this.generation;
    const method = Resources.replyPanelPages[this.panel];
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    try {
      const page = ReplyPage.fromJson(await this.request(method, new MessagePageParams(conversationId, before, null, Resources.replyPageSize).toJson()));
      return generation === this.generation ? page : null;
    }
    catch (error) {
      if (generation === this.generation)
        this.errorSignal.set(error instanceof Error ? error.message : String(error));
      return null;
    }
    finally {
      if (generation === this.generation)
        this.loadingSignal.set(false);
    }
  }

  private apply(name: EventName, payload: JsonValue): void {
    if (Object.isNull(this.conversationId))
      return;
    switch (name) {
      case EventName.MessageCreated:
      case EventName.MessageUpdated: {
        const message = Message.fromJson(payload);
        if (message.chatId === this.conversationId && message.author === MessageAuthor.Provider) {
          this.replies.add(message.id);
          this.touch(message.id);
        }
        break;
      }
      case EventName.DetailAppended:
      case EventName.DetailUpdated: {
        const detail = DetailEventPayload.fromJson(payload);
        const messageId = detail.messageId;
        if (this.replies.has(messageId) || this.sourceSignal()?.has(messageId) === true || this.store.runningReplyOf(this.conversationId)?.id === messageId) {
          if (name === EventName.DetailUpdated)
            this.restoreChanged(messageId, new Set([detail.detail.sequence]));
          this.touch(messageId);
        }
        break;
      }
      case EventName.ChatRewound: {
        const rewind = ChatRewoundPayload.fromJson(payload);
        if (rewind.chatId === this.conversationId)
          this.retry();
        break;
      }
      case EventName.PlansCleared:
        this.removeCleared(PlansClearedPayload.fromJson(payload));
        break;
    }
  }

  private removeCleared(cleared: PlansClearedPayload): void {
    const source = this.sourceSignal();
    if (cleared.chatId !== this.conversationId || this.panel !== ReplyPanel.Plan || Object.isNull(source))
      return;
    for (const id of cleared.messageIds)
      source.remove(id);
    if (source.items.length === 0 && this.hasMoreSignal() && !this.loadingSignal())
      void this.loadNewest(cleared.chatId);
  }

  private touch(messageId: string): void {
    this.revisions.set(messageId, (this.revisions.get(messageId) ?? 0) + 1);
    this.dirty.add(messageId);
    this.copiedDetails.delete(messageId);
    if (Object.isNull(this.cancelRefresh))
      this.cancelRefresh = this.clock.after(Resources.replyRefreshDelay, () => {
        this.cancelRefresh = null;
        this.refreshDirty();
      });
  }

  private refreshDirty(): void {
    if (Object.isNull(this.sourceSignal()) || this.loadingSignal())
      return;
    for (const id of [...this.dirty]) {
      this.dirty.delete(id);
      void this.refresh(id);
    }
  }

  private endCopyRead(messageId: string, read: Promise<void>): void {
    if (this.copyReads.get(messageId) === read)
      this.copyReads.delete(messageId);
  }

  private async readForCopyAsync(messageId: string): Promise<void> {
    const generation = this.generation;
    const revision = this.revisions.get(messageId);
    const details = await this.readDetails(messageId);
    if (!Object.isNull(details) && generation === this.generation && revision === this.revisions.get(messageId))
      this.copiedDetails.set(messageId, details);
  }

  private async refresh(messageId: string): Promise<void> {
    const generation = this.generation;
    const revision = this.revisions.get(messageId);
    try {
      const value = await this.request(MethodName.MessageSummary, new MessageIdParams(messageId).toJson());
      const source = this.sourceSignal();
      if (generation !== this.generation || Object.isNull(source) || revision !== this.revisions.get(messageId))
        return;
      const summary = Object.isNull(value) ? null : ReplySummary.fromJson(value);
      const oldest = source.oldest?.preview.sequence ?? Number.NEGATIVE_INFINITY;
      if (!Object.isNull(summary) && !Object.isNull(summary.preview.endedAt) && summary.preview.details.some(t => t.kind === DetailKind.Command))
        this.ranCommandsSignal.set(true);
      if (Object.isNull(summary) || !summary.matches(this.panel))
        source.remove(messageId);
      else if (!this.hasMoreSignal() || summary.preview.sequence > oldest) {
        source.put(summary);
        if (this.panel === ReplyPanel.Plan)
          ReplyHistoryService.removeSuperseded(source, summary);
      }
    }
    catch (error) {
      if (generation === this.generation)
        this.errorSignal.set(error instanceof Error ? error.message : String(error));
    }
  }

  private reset(): void {
    this.generation += 1;
    this.cancelRefresh?.();
    this.cancelRefresh = null;
    this.replies.clear();
    this.dirty.clear();
    this.revisions.clear();
    this.changed.clear();
    this.copiedDetails.clear();
    this.copyReads.clear();
    this.hasMoreSignal.set(false);
    this.clearingSignal.set(false);
    this.clearErrorSignal.set(null);
    this.ranCommandsSignal.set(false);
    this.hasUnreadableSignal.set(false);
    this.loadingSignal.set(false);
    this.errorSignal.set(null);
  }

  private request(method: MethodName, parameters: JsonValue): Promise<JsonValue> {
    return this.context.requestAsync(Resources.formatQualifiedName(method), parameters);
  }
}
