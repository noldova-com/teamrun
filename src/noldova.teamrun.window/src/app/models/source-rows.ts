/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal } from "@angular/core";
import "@noldova/context.core";
import { DetailKind, FileChangeReader, type Message, MessageAuthor, type MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ChatDetails } from "../services/chat-details";
import type { ChatStoreService } from "../services/chat-store.service";
import { FormatterService } from "../services/formatter.service";
import type { ConversationHistorySource } from "./conversation-history-source";
import { LineClaim } from "./line-claim";
import { NoteRows } from "./note-rows";
import { ReplyReasons } from "./reply-reasons";
import { SendingReplies } from "./sending-replies";
import { SourceArrangement } from "./source-arrangement";
import { SourceChoices } from "./source-choices";
import { SourceLabel } from "./source-label";
import type { SourceLabels } from "./source-labels";
import { SourceMember } from "./source-member";
import { SourcePlace } from "./source-place";
import { SourceRow } from "./source-row";
import type { SourceRun } from "./source-run";
import type { WakeReceived } from "./wake-received";

export class SourceRows {
  private readonly members: WeakMap<Message, SourceMember> = new WeakMap();
  private readonly sending: SendingReplies;
  private readonly reasons: ReplyReasons;
  private readonly texts: WeakMap<Message, string | null> = new WeakMap();
  private readonly openRuns: Signal<ReadonlySet<string>> = computed(() =>
    new Set(this.arrangement().runs.filter(t => this.opens(t)).map(t => t.id)));

  public readonly arrangement: Signal<SourceArrangement> = computed(() => {
    this.source.revision();
    const { held } = this.source;
    const sources = new Map<string, Message>();
    const passed = new Set<string>();
    const rows: SourceRow[] = [];
    let shown: Message | null = null;
    for (const message of held) {
      const member = this.memberOf(message);
      if (!Object.isNull(member))
        sources.set(message.id, message);
      const answers = this.answeredBy(message, sources, shown);
      const isQuiet = answers === message && Object.isNull(FormatterService.wakeReceivedOf(message));
      const claim = this.claimOf(message, sources, passed);
      const row = new SourceRow(message, member, isQuiet || this.isTurnHidden(message), answers,
        Object.isNull(claim) ? 0 : this.sending.sentCountOf(message), claim);
      rows.push(row);
      passed.add(message.id);
      if (!row.isPassed && (shown?.author !== MessageAuthor.Provider || !NoteRows.isLine(message)))
        shown = message;
    }
    return new SourceArrangement(rows);
  });
  public readonly lastShownId: Signal<string | undefined> = computed(() => {
    this.source.revision();
    let sequence = this.source.length() - 1;
    let message = this.source.heldAt(sequence);
    while (!Object.isNull(message) && (this.isTurnHidden(message) || this.hides(message)))
      message = this.source.heldAt(--sequence);
    return message?.id;
  });
  public readonly shape: Signal<string> = computed(() => this.arrangement().shape);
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
    private readonly hasTask: (message: Message) => boolean) {
    this.sending = new SendingReplies(formatter);
    this.reasons = new ReplyReasons(store, formatter);
  }

  public runOf(message: Message): SourceRun | null {
    return ChatDetails.groupsOtherChats() ? this.arrangement().runOf(message.id) : null;
  }

  public lineOf(message: Message): SourceRun | null {
    return ChatDetails.groupsOtherChats() ? this.arrangement().lineOf(message.id) : null;
  }

  public workingIn(line: SourceRun): readonly Message[] {
    return line.workers.filter(t => this.formatter.canStop(t) || this.hasTask(t));
  }

  public leavesLine(message: Message): boolean {
    const origin = this.originOf(message);
    return ChatDetails.groupsOtherChats() && !Object.isNull(origin) && !Object.isNull(this.arrangement().lineOf(origin))
      && Object.isNull(this.arrangement().lineOf(message.id));
  }

  public placeOf(message: Message): SourcePlace {
    const place = this.arrangement().placeOf(message.id);
    const run = ChatDetails.groupsOtherChats() ? this.arrangement().lineBefore(message.id) : null;
    return Object.isNull(run) || run.replies.length === 0 || this.showsReplies(run) ? place : new SourcePlace(run.lineCount, null);
  }

  public isOpen(run: SourceRun): boolean {
    return this.openRuns().has(run.id);
  }

  public toggleRun(run: SourceRun): void {
    if (!this.isOpen(run)) {
      this.unfold(run);
      return;
    }
    const keys = run.members.flatMap(t => SourceRows.keysOf(t));
    const inside = [...run.members.flatMap(t => this.foldedIn(run, t)), ...run.replies.filter(t => this.isOpenedReply(t)).map(t => t.id)];
    this.setOpen(run, false);
    this.choices.closed.update(t => new Set([...t, ...inside]));
    this.choices.shown.update(t => new Set([...t].filter(key => !keys.includes(key))));
  }

  public showsLine(message: Message, index: number): boolean {
    const run = this.runOf(message);
    return Object.isNull(run) || this.isOpen(run) || run.isAnsweredLine(message.id, index);
  }

  public isFirstShown(message: Message, index: number): boolean {
    return index === 0 || !this.showsLine(message, index - 1);
  }

  public isUnderGroup(message: Message, index: number): boolean {
    const run = this.runOf(message);
    return !Object.isNull(run) && (!this.isOpen(run) || index === 0 && run.id === message.id);
  }

  public isLineOpen(message: Message, index: number): boolean {
    const key = SourceChoices.lineKeyOf(message.id, index);
    const run = this.runOf(message);
    if (!Object.isNull(run) && !this.isOpen(run))
      return this.isRead(key);
    if (!Object.isNull(run) && this.choices.closed().has(key))
      return false;
    const choices = [Object.isNull(run) ? undefined : this.choices.members().get(key), this.choices.lines().get(key)];
    return choices.find(t => !Object.isUndefined(t)) ?? ChatDetails.otherChatsOpen();
  }

  public toggleLine(message: Message, index: number): void {
    const key = SourceChoices.lineKeyOf(message.id, index);
    const open = !this.isLineOpen(message, index);
    const run = this.runOf(message);
    this.leaveClosed([key]);
    if (!Object.isNull(run) && this.isOpen(run)) {
      this.setOpen(run, true);
      this.choices.members.update(t => new Map(t).set(key, open));
      return;
    }
    this.choices.members.update(t => new Map([...t].filter(([chosen]) => chosen !== key)));
    this.choices.lines.update(t => new Map(t).set(key, open));
  }

  public keepShown(message: Message, index: number, isOpen: boolean): void {
    const key = SourceChoices.lineKeyOf(message.id, index);
    if (this.choices.shown().has(key) !== isOpen)
      this.choices.shown.update(t => new Set(isOpen ? [...t, key] : [...t].filter(u => u !== key)));
  }

  public isTight(message: Message, index: number): boolean {
    const run = this.runOf(message);
    if (Object.isNull(run) || !this.isOpen(run) || this.isLineOpen(message, index))
      return false;
    if (index > 0)
      return !this.isLineOpen(message, index - 1);
    const before = run.memberBefore(message.id);
    return !Object.isUndefined(before) && !run.followsReply(message.id) && !this.isLineOpen(before.message, before.lineCount - 1) && !this.areRepliesOpen(before.message);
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
    const run = this.runOf(message);
    if (!Object.isNull(run) && this.isOpen(run))
      this.setOpen(run, true);
    this.leaveClosed(ids);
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

  public hides(message: Message): boolean {
    const run = this.runOf(message);
    if (!Object.isNull(run))
      return run.id !== message.id && this.isFoldedAway(run, message);
    const line = this.lineOf(message);
    if (line?.replies.includes(message) === true)
      return !this.showsReplies(line);
    const source = this.arrangement().answeredBy(message.id);
    if (Object.isNull(source))
      return false;
    if (source.id === message.id)
      return this.isQuietWake(message) && !this.isReplyOpen(message);
    const sourceRun = this.runOf(source);
    return !this.isReplyOpen(message) || !Object.isNull(sourceRun) && this.isFoldedAway(sourceRun, source);
  }

  public isFolded(message: Message): boolean {
    const run = this.runOf(message);
    return Object.isNull(run) ? this.hides(message) || this.isEmptyReply(message) && !this.isReplyOpen(message)
      : !this.isOpen(run) && !run.isAnsweredLine(message.id, 0);
  }

  public show(message: Message): void {
    const source = this.arrangement().answeredBy(message.id);
    const line = Object.isNull(source) ? message : source;
    const run = this.runOf(line);
    if (!Object.isNull(run) && this.isFolded(line))
      this.unfold(run);
    const single = this.lineOf(message);
    if (Object.isNull(run) && single?.replies.includes(message) === true)
      this.openSingle(single);
    if (Object.isNull(source))
      return;
    this.leaveClosed([message.id]);
    this.choices.replies.update(t => new Set([...t, message.id]));
  }

  private showsReplies(line: SourceRun): boolean {
    return line.isGroup ? this.isOpen(line) : line.members.some(t => this.isLineOpen(t.message, 0));
  }

  private openSingle(line: SourceRun): void {
    const keys = line.members.map(t => SourceChoices.lineKeyOf(t.message.id, 0));
    this.leaveClosed(keys);
    this.choices.lines.update(t => new Map([...t, ...keys.map((key): [string, boolean] => [key, true])]));
  }

  private isFoldedAway(run: SourceRun, message: Message): boolean {
    return run.answeredId !== message.id && !this.isOpen(run);
  }

  private setOpen(run: SourceRun, open: boolean): void {
    const ids = new Set(run.members.map(t => t.message.id));
    this.choices.runs.update(t => new Map([...[...t].filter(([id]) => !ids.has(id)), [run.id, open]]));
  }

  private unfold(run: SourceRun): void {
    this.setOpen(run, true);
    this.leaveClosed([...run.members.flatMap(t => [...SourceRows.keysOf(t), ...this.emptyRepliesTo(t.message).map(u => u.id)]),
      ...run.replies.map(t => t.id)]);
  }

  private isReplyOpen(reply: Message): boolean {
    return this.choices.replies().has(reply.id) && !this.choices.closed().has(reply.id);
  }

  private leaveClosed(keys: readonly string[]): void {
    this.choices.closed.update(t => new Set([...t].filter(key => !keys.includes(key))));
  }

  private foldedIn(run: SourceRun, member: SourceMember): readonly string[] {
    const replies = member.message.id === run.answeredId ? [] : this.emptyRepliesTo(member.message).map(t => t.id);
    return [...SourceRows.foldedKeysOf(run, member), ...replies];
  }

  private opens(run: SourceRun): boolean {
    const choices = this.choices.runs();
    const chosen = run.members.map(t => choices.get(t.message.id)).filter(t => !Object.isUndefined(t));
    return chosen.includes(true) || chosen.length === 0 && ChatDetails.otherChatsOpen()
      || run.members.some(t => this.foldedIn(run, t).some(key => this.isRead(key)))
      || run.replies.some(t => this.isOpenedReply(t) && !this.choices.closed().has(t.id));
  }

  private isOpenedReply(reply: Message): boolean {
    return this.store.messageControlsOf(reply.chatId, reply.id)?.isOpened === true;
  }

  private claimOf(reply: Message, sources: ReadonlyMap<string, Message>, passed: ReadonlySet<string>): LineClaim | null {
    if (reply.author !== MessageAuthor.Provider || Object.isNull(reply.inReplyTo))
      return null;
    const origin = this.originOf(reply);
    const isStartHeld = passed.has(origin ?? reply.inReplyTo);
    const isStartedElsewhere = isStartHeld ? !Object.isNull(origin) || sources.has(reply.inReplyTo) : this.store.isChatStarted(reply.id);
    return isStartedElsewhere && !this.reasons.leaves(reply) ? new LineClaim(origin, isStartHeld) : null;
  }

  private originOf(reply: Message): string | null {
    return FormatterService.wakeOriginOf(reply, t => this.source.find(t));
  }

  private isRead(key: string): boolean {
    const isChosen = this.choices.lines().get(key) === true || this.choices.replies().has(key);
    return isChosen && !this.choices.closed().has(key) || this.choices.shown().has(key) && ChatDetails.otherChatsOpen();
  }

  private answeredBy(reply: Message, sources: ReadonlyMap<string, Message>, shown: Message | null): Message | null {
    const text = this.startsQuiet(reply, shown) ? String.empty : this.plainTextOf(reply);
    if (Object.isNull(text) || !ChatDetails.isEmptyText(text) || this.store.approvalsOf(reply.id).length > 0
      || this.store.steersOf(reply.id).length > 0)
      return null;
    const source = Object.isNull(reply.inReplyTo) ? undefined : sources.get(reply.inReplyTo);
    if (!Object.isUndefined(source))
      return source;
    return this.isSessionWake(reply) && !ChatDetails.wakeReason() || FormatterService.wakeReceivedOf(reply)?.isChatReply() === false ? reply : null;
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

  private plainTextOf(message: Message): string | null {
    const known = this.texts.get(message);
    if (!Object.isUndefined(known))
      return known;
    const isPlain = message.author === MessageAuthor.Provider && message.status === MessageStatus.Completed && !message.hasEarlierDetails
      && message.attachments.length === 0 && message.details.every(t => this.isPlain(t)) && new FileChangeReader().editedFilesOf(message).length === 0
      && this.formatter.changesNotesOf(message).length === 0 && !this.formatter.showsTooLargeNote(message);
    const text = isPlain ? this.formatter.answers(message).map(t => t.text).join(Resources.paragraphSeparator).trim() : null;
    this.texts.set(message, text);
    return text;
  }

  private isPlain(detail: MessageDetail): boolean {
    return (detail.kind === DetailKind.Text && !detail.isPartial || detail.kind === DetailKind.Reasoning) && !detail.isNested
      || this.formatter.isUnseenNote(detail);
  }

  private static keysOf(member: SourceMember): readonly string[] {
    return member.received.replies.map((_, index) => SourceChoices.lineKeyOf(member.message.id, index));
  }

  private static foldedKeysOf(run: SourceRun, member: SourceMember): readonly string[] {
    return SourceRows.keysOf(member).filter((_, index) => !run.isAnsweredLine(member.message.id, index));
  }
}
