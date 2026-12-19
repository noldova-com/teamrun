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
import { UsageFormatterService } from "../services/usage-formatter.service";
import type { ReplyPart } from "./reply-part";
import type { ReplyStats } from "./reply-stats";
import type { SourceRows } from "./source-rows";
import { TimeSpan } from "./time-span";

export class ReplyTools {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly tasks: BackgroundTaskStoreService = inject(BackgroundTaskStoreService);
  private readonly clipped: ClippedContentService = inject(ClippedContentService);
  private readonly isActive: Signal<boolean> = computed(() => this.part().members.some(t => this.formatter.isActive(t)));
  private readonly members: Signal<readonly Message[]> = computed(() => this.part().members.map(t => this.clipped.withLoaded(t)));

  public readonly readableBefore: Signal<number | null> = computed(() => {
    const { last, unreadBefore } = this.part();
    return !Object.isNull(unreadBefore) && last.sequence - unreadBefore < Resources.joinedRepliesReach ? unreadBefore : null;
  });
  public readonly stats: Signal<ReplyStats | null> = computed(() => {
    const { first, unreadBefore, workers } = this.part();
    if (first.author === MessageAuthor.User || this.isActive())
      return null;
    const unreadNote = Object.isNull(unreadBefore) ? null : Object.isNull(this.readableBefore()) ? Resources.tooManyRepliesNote : Resources.unreadRepliesNote;
    const backgroundWork = this.backgroundWorkOf(workers);
    return workers.length > 1 || !Object.isNull(unreadNote) ? this.usage.groupStatsOf(workers, workers.map(t => this.modelOf(t)), new Set(), unreadNote, backgroundWork)
      : this.usage.statsOf(first, this.modelOf(first), backgroundWork);
  });
  public readonly copyText: Signal<string | null> = computed(() => this.isActive() ? null : this.textsOf(this.members()));
  public readonly copySource: Signal<(() => Promise<string | null>) | null> = computed(() =>
    this.isActive() || Object.isNull(this.readableBefore()) && !this.members().some(t => this.partialsOf(t).length > 0) ? null : () => this.wholeTextAsync());
  public readonly isCopyable: Signal<boolean> = computed(() => !this.isActive() && (!String.isNullOrWhitespace(this.copyText()) || !Object.isNull(this.copySource())));

  public constructor(private readonly part: Signal<ReplyPart>, private readonly rows: Signal<SourceRows | null>) {
  }

  public answersOf(message: Message): readonly MessageDetail[] {
    if (message.author === MessageAuthor.User)
      return message.details.filter(t => t.kind === DetailKind.Text);
    const emptyText = this.unshownTextOf(message);
    return this.formatter.answers(message).filter(t => t.sequence !== emptyText);
  }

  public textOf(message: Message): string {
    return ReplyTools.joined(this.answersOf(message).map(t => t.text));
  }

  public unshownTextOf(message: Message): number | null {
    return this.rows()?.isEmptyReply(message) === true || this.store.pendingApprovalsOf(message.id).length > 0 ? null : this.emptyTextIn(message);
  }

  public emptyTextIn(message: Message): number | null {
    return this.rows()?.leavesTextOut(message) === true ? this.formatter.emptyTextOf(message)?.sequence ?? null : null;
  }

  public async readEarlierAsync(before: number | null, left: AbortSignal): Promise<void> {
    const rows = this.rows();
    if (Object.isNull(before) || Object.isNull(rows))
      return;
    const start = Math.max(0, before - ProtocolResources.maximumPageSize, this.part().last.sequence - Resources.joinedRepliesReach);
    await rows.source.readEarlierAsync(start, before, left).catch(() => undefined);
  }

  private async wholeTextAsync(): Promise<string | null> {
    const kept = new AbortController().signal;
    for (let before = this.readableBefore(), last = Infinity; !Object.isNull(before) && before < last; last = before, before = this.readableBefore())
      await this.readEarlierAsync(before, kept);
    const messages = this.members();
    await Promise.all(messages.filter(t => this.partialsOf(t).length > 0).map(t => this.clipped.loadAsync(t, this.partialsOf(t))));
    const loaded = messages.map(t => this.clipped.withLoaded(t));
    return loaded.some(t => this.partialsOf(t).length > 0) || !Object.isNull(this.readableBefore()) ? null : this.textsOf(loaded);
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
      const tasks = this.tasks.commandsOf(message.chatId).filter(t => t.messageId === message.id);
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
