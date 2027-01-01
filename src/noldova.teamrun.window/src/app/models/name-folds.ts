/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal } from "@angular/core";
import "@noldova/context.core";
import { type Message, MessageAuthor, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { WorkEntryKind } from "../enums/work-entry-kind";
import { ChatDetails } from "../services/chat-details";
import { FormatterService } from "../services/formatter.service";
import type { HeaderGroups } from "./header-groups";
import type { HeldStretch } from "./held-stretch";
import { KeyedSignals } from "./keyed-signals";
import { MessageHeaders } from "./message-headers";
import { NoteRows } from "./note-rows";
import type { RequestEntry } from "./request-entry";
import type { ReplyPart } from "./reply-part";
import { ReplySection } from "./reply-section";
import type { SourceChoices } from "./source-choices";
import type { SourceRows } from "./source-rows";
import type { WorkRun } from "./work-run";

export class NameFolds {
  private readonly keptOf: KeyedSignals<HeldStretch, ReadonlySet<string>> = new KeyedSignals((stretch: HeldStretch): ReadonlySet<string> =>
    new Set(this.groups.partsIn(stretch).filter(t => t.first.author === MessageAuthor.Provider).flatMap(t => this.keptIn(t))), new WeakMap());
  private readonly keysFrom: KeyedSignals<string, readonly string[]> = new KeyedSignals((firstId: string): readonly string[] => {
    const first = this.rows.source.rowOf(firstId);
    if (Object.isNull(first))
      return [firstId];
    const part = this.groups.partOf(first);
    return part.members.map(t => this.groups.partOf(t) === part ? this.keyOf(t) : t.id);
  }, new Map());
  private readonly openFrom: KeyedSignals<string, boolean> = new KeyedSignals((firstId: string): boolean => {
    const names = this.choices.names();
    return this.keysFrom.of(firstId).some(t => names.has(t));
  }, new Map());
  private readonly shownAway: Signal<Set<string> | null> = computed(() => this.isReaderAtEnd() ? null : new Set<string>());

  public constructor(private readonly rows: SourceRows, private readonly groups: HeaderGroups, private readonly formatter: FormatterService,
    private readonly choices: SourceChoices, private readonly isReaderAtEnd: Signal<boolean>) {
  }

  public isOpen(message: Message): boolean {
    return this.openFrom.of(this.groups.partOf(message).first.id);
  }

  public isRowOpen(reply: Message): boolean {
    const isWhole = ChatDetails.lastTextOnly();
    const before = this.groups.earlierOf(reply);
    if (!isWhole && this.rows.work.isUnderLine(reply))
      return !Object.isNull(before) && this.rows.work.isLineOpenOver(reply);
    return isWhole && this.isSectionOpen(this.keyOf(reply)) || !Object.isNull(before) && this.isRowOpen(before);
  }

  public setOpen(message: Message, isOpen: boolean): void {
    this.chooseSections(this.keysFrom.of(this.groups.partOf(message).first.id), isOpen);
  }

  public isSectionOpen(key: string): boolean {
    return this.choices.names().has(key);
  }

  public chooseSections(ids: readonly string[], isOpen: boolean): void {
    this.choices.names.update(t => isOpen && ids.every(u => t.has(u)) ? t : new Set(isOpen ? [...t, ...ids] : [...t].filter(u => !ids.includes(u))));
  }

  public openSteer(reply: Message, steerId: string | null): void {
    const steers = this.rows.reasons.steersOf(reply);
    const steer = steers.find(t => t.id === steerId);
    if (Object.isUndefined(steer) || FormatterService.isPersonsSteer(steer) || !ChatDetails.lastTextOnly())
      return;
    const at = FormatterService.steeredAtOf(steer);
    const key = steers.findLast(t => MessageHeaders.isOwnWords(t) && FormatterService.steeredAtOf(t) < at)?.id ?? reply.id;
    if (key === this.keyOf(reply))
      this.setOpen(reply, true);
    else
      this.chooseSections([key], true);
  }

  public isClosed(message: Message): boolean {
    return NameFolds.hasName(message) && !this.isOpen(message);
  }

  public leavesOut(message: Message): boolean {
    return this.foldsWhole(message) && !this.isOpen(message);
  }

  public foldsWhole(message: Message): boolean {
    return NameFolds.hasName(message) && !this.isKept(message) && !this.rows.isEmptyReply(message);
  }

  public hides(message: Message): boolean {
    const run = this.rows.work.runOf(message);
    if (!Object.isNull(run))
      return this.hidesLine(run);
    return this.leavesOut(message) && this.groups.partOf(message).first.id !== message.id;
  }

  public closedNameOver(message: Message): Message | null {
    const run = this.rows.work.runOf(message);
    if (!Object.isNull(run))
      return this.closedNameOverLine(run);
    return this.leavesOut(message) ? message : null;
  }

  public hidesLine(run: WorkRun): boolean {
    return !Object.isNull(this.closedNameOverLine(run));
  }

  public repliesFoldedWith(message: Message): readonly Message[] {
    return this.groups.partOf(message).lines.filter(t => this.hidesLine(t)).flatMap(t => t.replies);
  }

  public holdsMore(message: Message): boolean {
    const part = this.groups.partOf(message);
    return this.countsIn(part, message).length > 0 || this.requestsIn(part).length > 0 || part.members.some(t => !this.isKept(t) || this.rows.work.requestsIn(t).length > 0 || this.foldsText(t.id === message.id ? message : t));
  }

  public countsOf(message: Message, part: ReplyPart = this.groups.partOf(message)): readonly string[] {
    return this.countsIn(part, message);
  }

  public requestsIn(part: ReplyPart): readonly RequestEntry[] {
    return part.lines.filter(t => !this.staysInView(t)).flatMap(t => t.requests);
  }

  public repliesInView(message: Message): readonly Message[] {
    return this.groups.partOf(message).lines.filter(t => this.staysInView(t)).flatMap(t => t.replies);
  }

  private isKept(reply: Message): boolean {
    const shown = this.shownAway();
    if (!this.isKeptNow(reply.id))
      return shown?.has(reply.id) === true;
    shown?.add(reply.id);
    return true;
  }

  private isKeptNow(id: string): boolean {
    const reply = this.rows.source.rowOf(id);
    const stretch = Object.isNull(reply) ? null : this.rows.source.stretchAt(reply.sequence);
    return !Object.isNull(stretch) && this.keptOf.of(stretch).has(id);
  }

  private keyOf(message: Message): string {
    return this.rows.reasons.steersOf(message).findLast(MessageHeaders.isOwnWords)?.id ?? message.id;
  }

  private closedNameOverLine(run: WorkRun): Message | null {
    const part = this.groups.partHolding(run);
    return !Object.isNull(part) && this.isClosed(part.first) && this.foldsLine(run) ? part.first : null;
  }

  private foldsLine(run: WorkRun): boolean {
    const { work } = this.rows;
    return work.workingIn(run).length === 0 && work.waitingIn(run).length === 0 && !work.isWaitingShown(run);
  }

  private staysInView(run: WorkRun): boolean {
    const { work } = this.rows;
    return !this.foldsLine(run) && work.drawsLine(run.first) && !work.isOnReplyAbove(run.first);
  }

  private foldsText(message: Message): boolean {
    if (this.formatter.isActive(message))
      return false;
    const unshown = this.rows.leavesTextOut(message) ? this.formatter.emptyTextOf(message)?.sequence ?? null : null;
    return this.formatter.foldOf(message, this.formatter.segments(message).filter(t => t.key !== unshown), this.rows.reasons.steersOf(message)).foldedKeys.size > 0;
  }

  private countsIn(part: ReplyPart, message: Message): readonly string[] {
    const lines = part.lines.filter(t => !this.staysInView(t));
    const members = part.members.map(t => t.id === message.id ? message : t);
    const messages = [...members, ...lines.flatMap(t => t.messages)];
    const tasks = messages.flatMap(t => FormatterService.wakeReceivedOf(t)?.tasks ?? [this.formatter.endedTaskOf(t)].filter(task => !Object.isNull(task)));
    const agents = tasks.filter(t => t.kind === ProtocolResources.wakeSubAgentTask).length;
    const reminders = tasks.filter(t => t.kind === ProtocolResources.wakeReminderTask).length;
    const unreached = tasks.filter(t => t.kind === ProtocolResources.wakeUnreachedTask).length;
    const failed = tasks.filter(t => t.hasFailed).length;
    const ended = tasks.length;
    const steered = members.flatMap(t => ReplySection.receivedIn(t, this.rows.reasons.steersOf(t))).flatMap(t => this.rows.work.receivedEntriesOf(t));
    const received = [...lines.flatMap(t => t.entries).filter(t => t.kind === WorkEntryKind.From), ...steered].sort((a, b) => a.message.sequence - b.message.sequence);
    const names = [...new Set(received.flatMap(t => t.names))];
    const finished = ended === 0 ? String.empty : Resources.formatTasksWakeLabel(ended, failed, agents, reminders, unreached);
    const work = finished.length === 0 ? [] : [finished];
    if (received.length === 0)
      return work;
    const count = `${Resources.formatGroupedCount(received.length)}${Resources.groupedFrom}`;
    return Resources.cutNamesOf(names).map(t => [`${count}${t}`, ...work].join(Resources.workSeparator));
  }

  private keptIn(part: ReplyPart): readonly string[] {
    const { reasons } = this.rows;
    const ended = part.members.filter(t => !this.formatter.isActive(t));
    const fallback = ended.some(t => reasons.hasResult(t)) ? null : ended.at(-1);
    return part.members.filter(t => t === fallback || this.formatter.isActive(t) || this.answersPerson(t) || reasons.hasResult(t) || reasons.needsPerson(t))
      .map(t => t.id);
  }

  private static hasName(message: Message): boolean {
    return ChatDetails.lastTextOnly() && message.author === MessageAuthor.Provider && !NoteRows.marksPlace(message);
  }

  private answersPerson(reply: Message): boolean {
    const asked = this.rows.source.rowOf(reply.inReplyTo);
    return !Object.isNull(asked) && MessageHeaders.isOwnWords(asked) && Object.isNull(FormatterService.wakeReceivedOf(asked));
  }
}
