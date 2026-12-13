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
import type { FormatterService } from "../services/formatter.service";
import type { ConversationHistorySource } from "./conversation-history-source";
import { SourceChoices } from "./source-choices";
import { SourceColumns } from "./source-columns";
import { SourceMember } from "./source-member";
import { SourcePlace } from "./source-place";
import { SourceRun } from "./source-run";
import type { WakeReceived } from "./wake-received";

export class SourceRows {
  private readonly members: WeakMap<Message, SourceMember> = new WeakMap();
  private readonly texts: WeakMap<Message, string | null> = new WeakMap();
  private readonly held: Signal<ReadonlyMap<string, Message>> = computed(() => {
    this.source.revision();
    return new Map(this.source.held.map(t => [t.id, t]));
  });

  public readonly columns: SourceColumns = new SourceColumns();

  public constructor(public readonly source: ConversationHistorySource, private readonly choices: SourceChoices, private readonly store: ChatStoreService,
    private readonly formatter: FormatterService, private readonly isTurnHidden: (message: Message) => boolean,
    private readonly receivedOf: (message: Message) => WakeReceived | null) {
  }

  public runOf(message: Message): SourceRun | null {
    const run = ChatDetails.groupsOtherChats() ? this.consecutiveOf(message) : null;
    return Object.isNull(run) || run.count < Resources.minimumGroupedMessages ? null : run;
  }

  public placeOf(message: Message): SourcePlace {
    this.source.revision();
    const before = this.neighbourOf(message, -1);
    const run = Object.isNull(before) ? null : this.consecutiveOf(before);
    return Object.isNull(run) ? new SourcePlace(0, before) : new SourcePlace(run.count, this.neighbourOf(run.first.message, -1));
  }

  public isOpen(run: SourceRun): boolean {
    const choices = this.choices.runs();
    const choice = run.members.map(t => choices.get(t.message.id)).find(t => !Object.isUndefined(t));
    return Object.isUndefined(choice) ? ChatDetails.otherChatsOpen() || run.members.some(t => t.message.id !== run.answeredId && this.isRead(t)) : choice;
  }

  public toggleRun(run: SourceRun): void {
    const open = !this.isOpen(run);
    this.setOpen(run, open);
    if (open)
      this.choices.members.update(t => new Map([...t, ...run.members.flatMap(u => u.received.replies.map((_, index): [string, boolean] =>
        [SourceChoices.lineKeyOf(u.message.id, index), true]))]));
  }

  public showsLine(message: Message, index: number): boolean {
    const run = this.runOf(message);
    return Object.isNull(run) || this.isOpen(run)
      || run.members.some(t => t.message.id === run.answeredId && t.message.id === message.id && index === t.lineCount - 1);
  }

  public isLineOpen(message: Message, index: number): boolean {
    const key = SourceChoices.lineKeyOf(message.id, index);
    const own = this.choices.lines().get(key);
    const run = this.runOf(message);
    if (!Object.isNull(run) && !this.isOpen(run))
      return own === true;
    const member = Object.isNull(run) ? undefined : this.choices.members().get(key);
    return [member, own].find(t => !Object.isUndefined(t)) ?? ChatDetails.otherChatsOpen();
  }

  public toggleLine(message: Message, index: number): void {
    const open = !this.isLineOpen(message, index);
    const run = this.runOf(message);
    const isGrouped = !Object.isNull(run) && this.isOpen(run);
    if (isGrouped)
      this.setOpen(run, true);
    (isGrouped ? this.choices.members : this.choices.lines).update(t => new Map(t).set(SourceChoices.lineKeyOf(message.id, index), open));
  }

  public isTight(message: Message, index: number): boolean {
    const run = this.runOf(message);
    if (Object.isNull(run) || this.isLineOpen(message, index))
      return false;
    if (!this.isOpen(run))
      return true;
    if (index > 0)
      return !this.isLineOpen(message, index - 1);
    const before = run.members[run.members.findIndex(t => t.message.id === message.id) - 1];
    return Object.isUndefined(before) || !this.isLineOpen(before.message, before.lineCount - 1) && !this.areRepliesOpen(before.message);
  }

  public emptyRepliesTo(message: Message): readonly Message[] {
    return [...this.held().values()].filter(t => t.inReplyTo === message.id && this.isEmptyReply(t));
  }

  public areRepliesOpen(message: Message): boolean {
    return this.emptyRepliesTo(message).some(t => this.choices.replies().has(t.id));
  }

  public toggleReplies(message: Message): void {
    const ids = this.emptyRepliesTo(message).map(t => t.id);
    const isOpen = this.areRepliesOpen(message);
    const run = this.runOf(message);
    if (!Object.isNull(run) && this.isOpen(run))
      this.setOpen(run, true);
    this.choices.replies.update(t => new Set(isOpen ? [...t].filter(u => !ids.includes(u)) : [...t, ...ids]));
  }

  public isEmptyReply(message: Message): boolean {
    const text = this.plainTextOf(message);
    return !Object.isNull(text) && (text.length === 0 || ChatDetails.emptyReplies().has(text)) && !Object.isNull(this.sourceOf(message))
      && this.store.approvalsOf(message.id).length === 0 && this.store.steersOf(message.id).length === 0;
  }

  public hides(message: Message): boolean {
    const run = this.runOf(message);
    if (!Object.isNull(run))
      return run.id !== message.id && run.answeredId !== message.id && !this.isOpen(run);
    const source = this.isEmptyReply(message) ? this.sourceOf(message) : null;
    return !Object.isNull(source) && (!this.choices.replies().has(message.id) || this.isFolded(source));
  }

  public isFolded(message: Message): boolean {
    const run = this.runOf(message);
    return Object.isNull(run) ? this.hides(message)
      : !this.isOpen(run) && !run.members.some(t => t.message.id === run.answeredId && t.message.id === message.id && t.lineCount === 1);
  }

  public show(message: Message): void {
    const isEmpty = this.isEmptyReply(message);
    for (const row of isEmpty ? this.source.held.filter(t => t.id === message.inReplyTo) : [message]) {
      const run = this.runOf(row);
      if (!Object.isNull(run) && this.isFolded(row))
        this.setOpen(run, true);
    }
    if (isEmpty)
      this.choices.replies.update(t => new Set([...t, message.id]));
  }

  private setOpen(run: SourceRun, open: boolean): void {
    const ids = new Set(run.members.map(t => t.message.id));
    this.choices.runs.update(t => new Map([...[...t].filter(([id]) => !ids.has(id)), [run.id, open]]));
  }

  private isRead(member: SourceMember): boolean {
    return member.received.replies.some((_, index) => this.choices.lines().get(SourceChoices.lineKeyOf(member.message.id, index)) === true)
      || this.areRepliesOpen(member.message);
  }

  private consecutiveOf(message: Message): SourceRun | null {
    this.source.revision();
    const own = this.memberOf(message);
    if (Object.isNull(own))
      return null;
    const isAlone = SourceRows.hasNote(message);
    const before = isAlone ? [] : this.membersFrom(message, -1).toReversed();
    const after = isAlone ? [] : this.membersFrom(message, 1);
    const members = [...before, own, ...after];
    const last = after.at(-1) ?? own;
    const answer = this.neighbourOf(last.message, 1);
    const answeredId = members.find(t => t.message.id === answer?.inReplyTo)?.message.id;
    return new SourceRun(before.at(0) ?? own, last, members, Object.isUndefined(answeredId) ? null : answeredId);
  }

  private membersFrom(message: Message, step: number): readonly SourceMember[] {
    const members: SourceMember[] = [];
    for (let row = this.neighbourOf(message, step); !Object.isNull(row); row = this.neighbourOf(row, step)) {
      const member = this.memberOf(row);
      if (Object.isNull(member) || SourceRows.hasNote(row))
        break;
      members.push(member);
    }
    return members;
  }

  private neighbourOf(message: Message, step: number): Message | null {
    let row = this.source.heldAt(message.sequence + step);
    while (!Object.isNull(row) && (this.isTurnHidden(row) || this.isEmptyReply(row)))
      row = this.source.heldAt(row.sequence + step);
    return row;
  }

  private sourceOf(reply: Message): Message | null {
    const source = Object.isNull(reply.inReplyTo) ? undefined : this.held().get(reply.inReplyTo);
    return Object.isUndefined(source) || Object.isNull(this.memberOf(source)) ? null : source;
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

  private static hasNote(message: Message): boolean {
    return message.details.some(t => t.kind === DetailKind.Note);
  }

  private isPlain(detail: MessageDetail): boolean {
    return detail.kind === DetailKind.Text && !detail.isNested && !detail.isPartial || this.formatter.isWakeReceivedNote(detail)
      || this.formatter.isWorkingTreeEvidence(detail);
  }
}
