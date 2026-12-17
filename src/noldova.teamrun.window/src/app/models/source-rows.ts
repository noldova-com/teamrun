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
import type { ConversationHistorySource } from "./conversation-history-source";
import { NoteRows } from "./note-rows";
import { ReplyReasons } from "./reply-reasons";
import { SourceArrangement } from "./source-arrangement";
import { SourceChoices } from "./source-choices";
import { SourceLabel } from "./source-label";
import type { SourceLabels } from "./source-labels";
import { SourceMember } from "./source-member";
import { SourceRow } from "./source-row";
import type { WakeReceived } from "./wake-received";
import { WorkLines } from "./work-lines";
import type { WorkRun } from "./work-run";

export class SourceRows {
  private readonly members: WeakMap<Message, SourceMember> = new WeakMap();

  private readonly reasons: ReplyReasons;
  public readonly work: WorkLines;
  private readonly reader: PlainReplyReader = new PlainReplyReader();

  public readonly arrangement: Signal<SourceArrangement> = computed(() => {
    this.source.revision();
    const { held } = this.source;
    const sources = new Map<string, Message>();
    const rows: SourceRow[] = [];
    let shown: Message | null = null;
    for (const message of held) {
      const member = this.memberOf(message);
      if (!Object.isNull(member))
        sources.set(message.id, message);
      const answers = this.answeredBy(message, sources, shown);
      const isQuiet = answers === message && Object.isNull(FormatterService.wakeReceivedOf(message));
      const row = new SourceRow(message, member, isQuiet || this.isTurnHidden(message), answers);
      rows.push(row);
      if (!row.isPassed && (shown?.author !== MessageAuthor.Provider || !NoteRows.isLine(message)))
        shown = message;
    }
    return new SourceArrangement(rows);
  });
  public readonly lastShownId: Signal<string | undefined> = computed(() => this.lastShownWhere(() => false));
  public readonly shape: Signal<string> = computed(() => `${this.arrangement().shape}${Resources.lineSeparator}${this.work.shape()}`);
  public readonly sourceLabels: Signal<readonly SourceLabel[]> = computed(() => {
    const labels = new Map<string, SourceLabel>();
    for (const { received } of this.arrangement().members)
      for (const { name } of received.replies) {
        const key = [received.chatId, name].join(Resources.lineSeparator);
        if (!labels.has(key))
          labels.set(key, new SourceLabel(Resources.formatReplyFrom(name), this.labels.chatLabelOf(name, received.chatId)));
      }
    return [...labels.values()].filter((t, index, all) => all.findIndex(u => u.equals(t)) === index);
  }, { equal: (a, b) => a.length === b.length && a.every((t, index) => b[index]?.equals(t) === true) });

  public constructor(public readonly source: ConversationHistorySource, private readonly choices: SourceChoices, private readonly store: ChatStoreService,
    private readonly formatter: FormatterService, public readonly labels: SourceLabels, private readonly isTurnHidden: (message: Message) => boolean,
    private readonly receivedOf: (message: Message) => WakeReceived | null,
    runningOf: (chatId: string) => readonly BackgroundTask[], hasTimeRow: (message: Message) => boolean) {
    this.reasons = new ReplyReasons(store, formatter);
    this.work = new WorkLines(source, store, formatter, this.reasons, isTurnHidden, receivedOf, runningOf, hasTimeRow);
  }

  public leavesLine(message: Message): boolean {
    const origin = FormatterService.wakeOriginOf(message, t => this.source.find(t));
    const started = Object.isNull(origin) ? null : this.source.find(origin);
    return !Object.isNull(started) && this.isWork(started);
  }

  public shownBefore(message: Message): Message | null {
    this.source.revision();
    let before = this.source.heldAt(message.sequence - 1);
    while (!Object.isNull(before) && (this.isTurnHidden(before) || this.isWork(before) || this.hides(before)))
      before = this.source.heldAt(before.sequence - 1);
    return before;
  }

  public isLineOpen(message: Message, index: number): boolean {
    return this.choices.lines().get(SourceChoices.lineKeyOf(message.id, index)) ?? ChatDetails.otherChatsOpen();
  }

  public toggleLine(message: Message, index: number): void {
    const key = SourceChoices.lineKeyOf(message.id, index);
    const open = !this.isLineOpen(message, index);
    this.choices.lines.update(t => new Map(t).set(key, open));
  }

  public isSource(message: Message): boolean {
    return !Object.isNull(this.memberOf(message));
  }

  public emptyRepliesTo(message: Message): readonly Message[] {
    return this.arrangement().emptyRepliesTo(message.id);
  }

  public areRepliesOpen(message: Message): boolean {
    return this.emptyRepliesTo(message).some(t => this.isReplyOpen(t));
  }

  public toggleReplies(message: Message): void {
    const ids = this.emptyRepliesTo(message).map(t => t.id);
    const isOpen = this.areRepliesOpen(message);
    this.choices.replies.update(t => new Set(isOpen ? [...t].filter(u => !ids.includes(u)) : [...t, ...ids]));
  }

  public isEmptyReply(message: Message): boolean {
    return !Object.isNull(this.arrangement().answeredBy(message.id));
  }

  public leavesTextOut(message: Message): boolean {
    const asked = Object.isNull(message.inReplyTo) ? null : this.source.find(message.inReplyTo);
    return this.isSessionWake(message) || !Object.isNull(FormatterService.wakeReceivedOf(message))
      || !Object.isNull(asked) && !Object.isNull(this.memberOf(asked));
  }

  public isEmptyWake(message: Message): boolean {
    return this.arrangement().answeredBy(message.id)?.id === message.id;
  }

  public isQuietWake(message: Message): boolean {
    return this.isEmptyWake(message) && Object.isNull(this.emptyWakeOf(message));
  }

  public emptyWakeOf(message: Message): WakeReceived | null {
    return this.isEmptyWake(message) ? FormatterService.wakeReceivedOf(message) : null;
  }

  public isWork(message: Message): boolean {
    return !Object.isNull(this.work.runOf(message));
  }

  public lastShownWhere(isBlank: (id: string) => boolean): string | undefined {
    this.source.revision();
    let sequence = this.source.length() - 1;
    let message = this.source.heldAt(sequence);
    while (!Object.isNull(message) && (this.isTurnHidden(message) || this.hides(message) || isBlank(message.id)))
      message = this.source.heldAt(--sequence);
    return message?.id;
  }

  public workLineOf(message: Message): WorkRun | null {
    return this.isShownEmptyReply(message) ? null : this.work.lineOf(message);
  }

  public hides(message: Message): boolean {
    if (this.isWork(message))
      return this.work.hides(message) && !this.isShownEmptyReply(message);
    const source = this.arrangement().answeredBy(message.id);
    if (Object.isNull(source))
      return false;
    if (source.id === message.id)
      return this.isQuietWake(message) && !this.isReplyOpen(message);
    return !this.isReplyOpen(message);
  }

  public isFolded(message: Message): boolean {
    const work = this.work.runOf(message);
    if (!Object.isNull(work))
      return !this.work.isOpen(work) || this.isHiddenEmptyReply(message);
    return this.hides(message) || this.isEmptyReply(message) && !this.isReplyOpen(message);
  }

  public show(message: Message): void {
    const source = this.arrangement().answeredBy(message.id);
    if (this.isWork(message)) {
      this.work.show(message);
      if (!Object.isNull(source) && source.id !== message.id)
        this.showReply(message);
      return;
    }
    if (!Object.isNull(source))
      this.showReply(message);
  }

  private showReply(reply: Message): void {
    this.choices.replies.update(t => new Set([...t, reply.id]));
  }

  private isHiddenEmptyReply(message: Message): boolean {
    const source = this.arrangement().answeredBy(message.id);
    return !Object.isNull(source) && source.id !== message.id && !this.isReplyOpen(message);
  }

  private isShownEmptyReply(message: Message): boolean {
    const source = this.arrangement().answeredBy(message.id);
    return !Object.isNull(source) && source.id !== message.id && this.isReplyOpen(message);
  }

  private isReplyOpen(reply: Message): boolean {
    return this.choices.replies().has(reply.id);
  }

  private answeredBy(reply: Message, sources: ReadonlyMap<string, Message>, shown: Message | null): Message | null {
    const hasMore = this.store.hasAsked(reply) || this.store.steersOf(reply.id).length > 0;
    const isStarting = !hasMore && this.startsQuiet(reply, shown);
    if (!isStarting && !this.reader.saysNothing(reply, ChatDetails.emptyReplies(), hasMore))
      return null;
    const source = Object.isNull(reply.inReplyTo) ? undefined : sources.get(reply.inReplyTo);
    if (!Object.isUndefined(source))
      return source;
    const isQuiet = isStarting || this.reader.isQuietWake(reply, ChatDetails.emptyReplies(), hasMore);
    return isQuiet || FormatterService.wakeReceivedOf(reply)?.isChatReply() === false ? reply : null;
  }

  private startsQuiet(reply: Message, shown: Message | null): boolean {
    return !Object.isNull(shown) && shown.author === MessageAuthor.Provider && this.formatter.isActive(reply) && this.isSessionWake(reply)
      && this.isQuietSoFar(reply) && (shown.status === MessageStatus.Completed || this.formatter.isActive(shown))
      && this.sessionStartOf(reply) === this.sessionStartOf(shown);
  }

  private isQuietSoFar(reply: Message): boolean {
    const emptyText = this.formatter.emptyTextOf(reply);
    return reply.details.every(t => this.formatter.isWakeNote(t) || t === emptyText || t.kind === DetailKind.Reasoning && !t.isNested);
  }

  private sessionStartOf(reply: Message): string {
    let start = reply;
    while (this.isSessionWake(start) && !Object.isNull(start.inReplyTo)) {
      const origin: Message | null = this.source.find(start.inReplyTo);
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
