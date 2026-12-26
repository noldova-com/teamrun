/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal } from "@angular/core";
import "@noldova/context.core";
import { type BackgroundTask, DetailKind, type Message, MessageAuthor, MessageStatus, PlainReplyReader } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ChatDetails } from "../services/chat-details";
import type { ChatStoreService } from "../services/chat-store.service";
import { FormatterService } from "../services/formatter.service";
import { ArrangedRows } from "./arranged-rows";
import type { ConversationHistorySource } from "./conversation-history-source";
import type { HeldStretch } from "./held-stretch";
import { KeyedSignals } from "./keyed-signals";
import { NoteRows } from "./note-rows";
import { ReplyReasons } from "./reply-reasons";
import { SourceArrangement } from "./source-arrangement";
import { SourceChoices } from "./source-choices";
import type { SourceLabels } from "./source-labels";
import { SourceMember } from "./source-member";
import { SourceRow } from "./source-row";
import type { WakeReceived } from "./wake-received";
import { WorkLines } from "./work-lines";
import type { WorkRun } from "./work-run";

export class SourceRows {
  private readonly members: WeakMap<Message, SourceMember> = new WeakMap();

  public readonly reasons: ReplyReasons;
  public readonly work: WorkLines;
  private readonly reader: PlainReplyReader = new PlainReplyReader();

  private readonly arranged: KeyedSignals<HeldStretch, ArrangedRows> = new KeyedSignals((stretch: HeldStretch): ArrangedRows => {
    const sources = new Map<string, Message>();
    const rows: SourceRow[] = [];
    const answered = new Map<string, Message>();
    let shown: Message | null = null;
    for (const message of stretch.messages()) {
      const member = this.memberOf(message);
      if (!Object.isNull(member))
        sources.set(message.id, message);
      const last = shown;
      const answers = this.answeredBy(message, sources, () => last ?? this.shownAhead(stretch));
      const isQuiet = answers === message && Object.isNull(FormatterService.wakeReceivedOf(message));
      const row = new SourceRow(message, member, isQuiet || this.isTurnHidden(message), answers);
      rows.push(row);
      if (!Object.isNull(answers))
        answered.set(message.id, answers);
      if (!row.isPassed && (shown?.author !== MessageAuthor.Provider || !NoteRows.isLine(message)))
        shown = message;
    }
    return new ArrangedRows(rows, shown, answered);
  }, new WeakMap());

  public readonly arrangement: Signal<SourceArrangement> = computed(() =>
    new SourceArrangement(this.source.stretches().flatMap(t => this.arranged.of(t).rows)));
  public readonly shape: Signal<string> = computed(() => `${this.arrangement().shape}${Resources.lineSeparator}${this.work.shape()}`);

  public constructor(public readonly source: ConversationHistorySource, private readonly choices: SourceChoices, private readonly store: ChatStoreService,
    private readonly formatter: FormatterService, public readonly labels: SourceLabels, private readonly isTurnHidden: (message: Message) => boolean,
    private readonly receivedOf: (message: Message) => WakeReceived | null,
    runningOf: (chatId: string) => readonly BackgroundTask[], canJoin: (message: Message) => boolean, isRowOpen: (reply: Message) => boolean) {
    this.reasons = new ReplyReasons(store, formatter);
    this.work = new WorkLines(source, this.choices, store, formatter, this.reasons, isTurnHidden, receivedOf, runningOf, canJoin, t => this.emptyRepliesOn(t),
      isRowOpen);
  }

  public leavesLine(message: Message): boolean {
    const origin = FormatterService.wakeOriginOf(message, t => this.source.rowOf(t));
    const started = Object.isNull(origin) ? null : this.source.rowOf(origin);
    return !Object.isNull(started) && this.isWork(started);
  }

  public shownBefore(message: Message): Message | null {
    let before = this.source.rowAt(message.sequence - 1);
    while (!Object.isNull(before) && (this.isTurnHidden(before) || this.isWork(before) || this.hides(before)))
      before = this.source.rowAt(before.sequence - 1);
    return before;
  }

  public isLineOpen(message: Message, index: number): boolean {
    return this.choices.lines().get(SourceChoices.lineKeyOf(message.id, index)) ?? ChatDetails.otherChatsOpen();
  }

  public toggleLine(message: Message, index: number): void {
    this.setLineOpen(message, index, !this.isLineOpen(message, index));
  }

  public isSource(message: Message): boolean {
    return !Object.isNull(this.memberOf(message));
  }

  public emptyRepliesTo(message: Message): readonly Message[] {
    return [message, ...this.source.answersTo(message.id)].filter(t => this.answeredOf(t)?.id === message.id);
  }

  public emptyRepliesOn(messages: readonly Message[]): readonly Message[] {
    const own = messages.filter(t => SourceRows.endsEmpty(t) && !this.isAnsweredOutside(t, messages));
    return [...new Set([...messages.flatMap(t => this.emptyRepliesTo(t)), ...own])].filter(t => t.status === MessageStatus.Completed);
  }

  public isEmptyReply(message: Message): boolean {
    return !Object.isNull(this.answeredOf(message));
  }

  public leavesTextOut(message: Message): boolean {
    const asked = Object.isNull(message.inReplyTo) ? null : this.source.rowOf(message.inReplyTo);
    return this.isSessionWake(message) || !Object.isNull(FormatterService.wakeReceivedOf(message))
      || !Object.isNull(asked) && !Object.isNull(this.memberOf(asked));
  }

  public isWork(message: Message): boolean {
    return !Object.isNull(this.work.runOf(message));
  }

  public lastShownWhere(isBlank: (id: string) => boolean, length: number = this.source.length()): string | undefined {
    let sequence = length - 1;
    let message = this.source.rowAt(sequence);
    while (!Object.isNull(message) && (this.isTurnHidden(message) || this.hides(message) || isBlank(message.id)))
      message = this.source.rowAt(--sequence);
    return message?.id;
  }

  public endsInWaiting(lastId: string | undefined): boolean {
    const last = Object.isUndefined(lastId) ? null : this.source.find(lastId);
    const run = Object.isNull(last) ? null : this.workLineOf(last);
    return !Object.isNull(run) && this.work.isWaitingShown(run);
  }

  public workLineOf(message: Message): WorkRun | null {
    return this.isShownEmptyReply(message) ? null : this.work.lineOf(message);
  }

  public hides(message: Message): boolean {
    return !Object.isNull(this.work.holderOf(message)) || this.isWork(message) && this.work.hides(message) && !this.isShownEmptyReply(message);
  }

  public isFolded(message: Message): boolean {
    const work = this.work.runOf(message);
    return !Object.isNull(work) && (!this.work.isOpen(work) || this.isHiddenEmptyReply(message));
  }

  public show(message: Message): void {
    const source = this.answeredOf(message);
    const run = Object.isNull(source) ? null : this.work.runOf(source);
    this.work.show(message);
    if (!Object.isNull(run))
      this.work.setOpen(run, true);
    const asked = this.askedOutside(message);
    if (!Object.isNull(asked))
      this.setLineOpen(asked.message, SourceRows.lastLineOf(asked), true);
  }

  private setLineOpen(message: Message, index: number, isOpen: boolean): void {
    this.choices.lines.update(t => new Map(t).set(SourceChoices.lineKeyOf(message.id, index), isOpen));
  }

  private static lastLineOf(asked: SourceMember): number {
    return asked.received.replies.length - 1;
  }

  private isAnsweredOutside(reply: Message, messages: readonly Message[]): boolean {
    const source = this.answeredOf(reply);
    return !Object.isNull(source) && !messages.includes(source);
  }

  private static endsEmpty(reply: Message): boolean {
    const last = reply.details.findLast(t => t.kind === DetailKind.Text && !t.isNested);
    return reply.author === MessageAuthor.Provider && (Object.isUndefined(last) ? !reply.hasEarlierDetails : ChatDetails.isEmptyText(last.text.trim()));
  }

  private askedOutside(reply: Message): SourceMember | null {
    const source = this.answeredOf(reply);
    return Object.isNull(source) || source.id === reply.id || this.isWork(source) ? null : this.memberOf(source);
  }

  private answeredOf(message: Message): Message | null {
    const stretch = this.source.stretchOf(message);
    return Object.isNull(stretch) ? null : this.arranged.of(stretch).answered.get(message.id) ?? null;
  }

  private shownAhead(stretch: HeldStretch): Message | null {
    const before = this.source.stretches().findLast(t => t.start < stretch.start);
    return Object.isUndefined(before) ? null : this.arranged.of(before).lastShown ?? this.shownAhead(before);
  }

  private sourceOf(reply: Message, sources: ReadonlyMap<string, Message>): Message | null {
    if (Object.isNull(reply.inReplyTo))
      return null;
    const asked = sources.get(reply.inReplyTo) ?? this.source.rowOf(reply.inReplyTo);
    return Object.isNull(asked) || asked.sequence >= reply.sequence || Object.isNull(this.memberOf(asked)) ? null : asked;
  }

  private isHiddenEmptyReply(message: Message): boolean {
    return this.isLineOpenFor(message) === false;
  }

  private isShownEmptyReply(message: Message): boolean {
    return this.isLineOpenFor(message) === true;
  }

  private isLineOpenFor(reply: Message): boolean | null {
    const asked = this.askedOutside(reply);
    return Object.isNull(asked) ? null : this.isLineOpen(asked.message, SourceRows.lastLineOf(asked));
  }

  private answeredBy(reply: Message, sources: ReadonlyMap<string, Message>, shown: () => Message | null): Message | null {
    const hasMore = this.store.hasAsked(reply) || this.store.steersOf(reply.id).length > 0;
    const isStarting = !hasMore && this.startsQuiet(reply, shown);
    if (!isStarting && !this.reader.saysNothing(reply, ChatDetails.emptyReplies(), hasMore))
      return null;
    const source = this.sourceOf(reply, sources);
    if (!Object.isNull(source))
      return source;
    const isQuiet = isStarting || this.reader.isQuietWake(reply, ChatDetails.emptyReplies(), hasMore);
    return isQuiet || FormatterService.wakeReceivedOf(reply)?.isChatReply() === false ? reply : null;
  }

  private startsQuiet(reply: Message, shownBefore: () => Message | null): boolean {
    if (reply.attachments.length > 0 || !this.formatter.isActive(reply) || !this.isSessionWake(reply) || !this.isQuietSoFar(reply))
      return false;
    const shown = shownBefore();
    return !Object.isNull(shown) && shown.author === MessageAuthor.Provider && (shown.status === MessageStatus.Completed || this.formatter.isActive(shown))
      && this.sessionStartOf(reply) === this.sessionStartOf(shown);
  }

  private isQuietSoFar(reply: Message): boolean {
    const emptyText = this.formatter.emptyTextOf(reply);
    return reply.details.every(t => this.formatter.isWakeNote(t) || t === emptyText || t.kind === DetailKind.Reasoning && !t.isNested);
  }

  private sessionStartOf(reply: Message): string {
    let start = reply;
    while (this.isSessionWake(start) && !Object.isNull(start.inReplyTo)) {
      const origin: Message | null = this.source.rowOf(start.inReplyTo);
      if (Object.isNull(origin))
        return start.inReplyTo;
      start = origin;
    }
    return start.id;
  }

  private isSessionWake(reply: Message): boolean {
    return reply.details.some(t => this.formatter.isWakeNote(t));
  }

  private memberOf(message: Message): SourceMember | null {
    const known = this.members.get(message);
    if (!Object.isUndefined(known))
      return known;
    const received = message.author !== MessageAuthor.User || this.isTurnHidden(message) ? null : this.receivedOf(message);
    if (Object.isNull(received))
      return null;
    const member = new SourceMember(message, received);
    this.members.set(message, member);
    return member;
  }
}
