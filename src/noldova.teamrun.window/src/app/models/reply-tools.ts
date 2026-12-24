/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, inject, type Signal } from "@angular/core";
import "@noldova/context.core";
import { DetailKind, type Message, MessageAuthor, type MessageDetail, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { BackgroundTaskStoreService } from "../services/background-task-store.service";
import { ChatDetails } from "../services/chat-details";
import { ChatStoreService } from "../services/chat-store.service";
import { ClippedContentService } from "../services/clipped-content.service";
import { FormatterService } from "../services/formatter.service";
import { TimeFormatService } from "../services/time-format.service";
import { UsageFormatterService } from "../services/usage-formatter.service";
import type { ReplyPart } from "./reply-part";
import type { ReplyStats } from "./reply-stats";
import type { SourceRows } from "./source-rows";
import { TimeSpan } from "./time-span";

export class ReplyTools {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly tasks: BackgroundTaskStoreService = inject(BackgroundTaskStoreService);
  private readonly clipped: ClippedContentService = inject(ClippedContentService);
  public readonly messages: Signal<readonly Message[]> = computed(() => this.part()?.members ?? []);
  private readonly isActive: Signal<boolean> = computed(() => this.messages().some(t => this.formatter.isActive(t)));
  private readonly members: Signal<readonly Message[]> = computed(() => (this.copyMembers?.() ?? this.messages()).map(t => this.clipped.withLoaded(t)));

  public readonly readableBefore: Signal<number | null> = computed(() => this.readable(t => t.unreadBefore, t => t.last));
  public readonly readableAfter: Signal<number | null> = computed(() => this.readable(t => t.unreadAfter, t => t.first));
  private readonly isReadable: Signal<boolean> = computed(() => !Object.isNull(this.readableBefore()) || !Object.isNull(this.readableAfter()));
  private readonly unreadNote: Signal<string | null> = computed(() => {
    const part = this.part();
    if (Object.isNull(part) || Object.isNull(part.unreadBefore) && Object.isNull(part.unreadAfter))
      return null;
    if (!this.isReadable())
      return Resources.tooManyRepliesNote;
    if (Object.isNull(part.unreadAfter))
      return Resources.unreadRepliesNote;
    return Object.isNull(part.unreadBefore) ? Resources.unreadLaterRepliesNote : Resources.unreadRepliesAroundNote;
  });
  public readonly stats: Signal<ReplyStats | null> = computed(() => {
    const part = this.part();
    if (Object.isNull(part) || part.first.author === MessageAuthor.User || this.isActive())
      return null;
    const { first } = part;
    const workers = part.workers.filter(t => t !== part.joinedStart?.reply);
    const unreadNote = this.unreadNote();
    const backgroundWork = this.backgroundWorkOf(workers);
    return workers.length > 1 || !Object.isNull(unreadNote) ? this.usage.groupStatsOf(workers, workers.map(t => this.modelOf(t)), new Set(), unreadNote, backgroundWork)
      : this.usage.statsOf(first, this.modelOf(first), backgroundWork);
  });
  public readonly copyText: Signal<string | null> = computed(() => this.isActive() ? null : this.textsOf(this.members()));
  public readonly copySource: Signal<(() => Promise<string | null>) | null> = computed(() =>
    this.isActive() || !this.isReadable() && !this.members().some(t => this.partialsOf(t).length > 0) ? null : () => this.wholeTextAsync());
  public readonly isCopyable: Signal<boolean> = computed(() => !this.isActive() && (!String.isNullOrWhitespace(this.copyText()) || !Object.isNull(this.copySource())));

  public constructor(private readonly part: Signal<ReplyPart | null>, private readonly rows: Signal<SourceRows | null>,
    private readonly copyMembers?: Signal<readonly Message[]>) {
  }

  public letGoOfEarlierReplies(): void {
    this.members();
  }

  public answersOf(message: Message): readonly MessageDetail[] {
    if (message.author === MessageAuthor.User)
      return message.details.filter(t => t.kind === DetailKind.Text);
    const emptyText = this.unshownTextOf(message);
    return this.formatter.answers(message).filter(t => t.sequence !== emptyText);
  }

  public textOf(message: Message): string {
    return ReplyTools.joined(this.answersOf(message).map(t => this.times.writtenText(t.text, t.payload, t.createdAt)));
  }

  public unshownTextOf(message: Message): number | null {
    return this.rows()?.isEmptyReply(message) === true || this.store.pendingApprovalsOf(message.id).length > 0 ? null : this.emptyTextIn(message);
  }

  public emptyTextIn(message: Message): number | null {
    return this.rows()?.leavesTextOut(message) === true ? this.formatter.emptyTextOf(message)?.sequence ?? null : null;
  }

  public async readEarlierAsync(left: AbortSignal): Promise<void> {
    const part = this.part();
    const before = this.readableBefore();
    const rows = this.rows();
    if (Object.isNull(part) || Object.isNull(before) || Object.isNull(rows))
      return;
    const start = Math.max(0, before - ProtocolResources.maximumPageSize, part.last.sequence - Resources.joinedRepliesReach);
    await rows.source.readEarlierAsync(start, before, left).catch(() => undefined);
  }

  public async readLaterAsync(left: AbortSignal): Promise<void> {
    const part = this.part();
    const after = this.readableAfter();
    const rows = this.rows();
    if (Object.isNull(part) || Object.isNull(after) || Object.isNull(rows))
      return;
    const end = Math.min(after + ProtocolResources.maximumPageSize, part.first.sequence + Resources.joinedRepliesReach);
    await rows.source.readLaterAsync(after, end, left).catch(() => undefined);
  }

  private readable(unreadOf: (part: ReplyPart) => number | null, farthestOf: (part: ReplyPart) => Message): number | null {
    const part = this.part();
    const unread = Object.isNull(part) ? null : unreadOf(part);
    return Object.isNull(part) || Object.isNull(unread) || Math.abs(farthestOf(part).sequence - unread) >= Resources.joinedRepliesReach ? null : unread;
  }

  private async wholeTextAsync(): Promise<string | null> {
    await this.readWholeAsync();
    await Promise.all(this.members().filter(t => this.partialsOf(t).length > 0).map(t => this.clipped.loadAsync(t, this.partialsOf(t))));
    const isWhole = !Object.isNull(this.part()) && !this.isActive() && !this.isReadable() && this.members().every(t => this.partialsOf(t).length === 0);
    return isWhole ? this.textsOf(this.members()) : null;
  }

  private async readWholeAsync(): Promise<void> {
    const kept = new AbortController().signal;
    const unread = (): string => `${this.readableBefore()}:${this.readableAfter()}`;
    for (let last = String.empty; this.isReadable() && last !== unread();) {
      last = unread();
      await this.readEarlierAsync(kept);
      await this.readLaterAsync(kept);
    }
  }

  private textsOf(messages: readonly Message[]): string {
    return ReplyTools.joined(messages.map(t => this.textOf(t)));
  }

  private partialsOf(message: Message): readonly number[] {
    return this.answersOf(message).filter(t => t.isPartial).map(t => t.sequence);
  }

  private modelOf(message: Message): string | null {
    return this.formatter.modelLine(message, this.store.kinds(), this.store.loadedCatalogOf(message));
  }

  private backgroundWorkOf(messages: readonly Message[]): string | null {
    const spans: TimeSpan[] = [];
    for (const message of messages) {
      const tasks = this.tasks.replyTasksOf(message.chatId).filter(t => t.messageId === message.id);
      const ends = tasks.flatMap(t => Object.isNull(t.endedAt) ? [] : [Date.parse(t.endedAt)]);
      if (ends.length < tasks.length || this.formatter.backgroundAgentsOf(message).some(t => t.isRunning))
        return null;
      const last = Math.max(0, ...ends, this.formatter.backgroundEndOf(message) ?? 0);
      spans.push(...[message.endedAt].filter(t => !Object.isNull(t)).map(t => new TimeSpan(Date.parse(t), last)));
    }
    const total = TimeSpan.coveredBy(spans);
    return total >= Resources.backgroundEndedMinimum ? Resources.formatDuration(total) : null;
  }

  public static labelOf(stats: ReplyStats | null): string | null {
    return Object.isNull(stats) || !Object.isNull(stats.unreadNote) || !ChatDetails.tokenCounts() && Object.isNull(stats.note) ? null : stats.label;
  }

  private static joined(texts: readonly string[]): string {
    return texts.filter(t => !String.isNullOrWhitespace(t)).join(Resources.paragraphSeparator);
  }
}
