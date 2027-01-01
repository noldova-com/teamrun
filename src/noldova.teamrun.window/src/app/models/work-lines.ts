/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, linkedSignal, type Signal, untracked, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import {
  type Approval, ApprovalStatus, type BackgroundTask, DetailKind, type FileEdit, type Message, MessageAuthor, type MessageDetail, MessageStatus, Resources as ProtocolResources
} from "@noldova/teamrun.protocol";
import { type ToolCall, ToolCallStatus } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { RunChoice } from "../enums/run-choice";
import { WorkEntryKind } from "../enums/work-entry-kind";
import { ChatDetails } from "../services/chat-details";
import type { ChatStoreService } from "../services/chat-store.service";
import { FormatterService } from "../services/formatter.service";
import { TimeFormatService } from "../services/time-format.service";
import type { ActivityEntry } from "./activity-entry";
import type { ConversationHistorySource } from "./conversation-history-source";
import { FoundRuns } from "./found-runs";
import type { HeldStretch } from "./held-stretch";
import { KeyedSignals } from "./keyed-signals";
import { LiveReplies } from "./live-replies";
import { MessageControlState } from "./message-control-state";
import { NoteRows } from "./note-rows";
import type { ReplyExpansion } from "./reply-expansion";
import type { ReplyReasons } from "./reply-reasons";
import type { ReplySection } from "./reply-section";
import { RequestEntry } from "./request-entry";
import { RunningRequests } from "./running-requests";
import { SentMessage } from "./sent-message";
import type { SourceChoices } from "./source-choices";
import { WaitingEntry } from "./waiting-entry";
import { WaitingNote } from "./waiting-note";
import type { WakeReceived } from "./wake-received";
import type { WakeTask } from "./wake-task";
import { WorkEntry } from "./work-entry";
import { WorkRun } from "./work-run";

export class WorkLines {
  private static readonly times: TimeFormatService = new TimeFormatService();
  private readonly entriesHeld: Signal<WeakMap<Message, readonly WorkEntry[]>> = computed(() => {
    ChatDetails.emptyReplies();
    TimeFormatService.formats();
    return new WeakMap();
  });
  private readonly requests: WeakMap<Approval, Signal<RequestEntry>> = new WeakMap();
  private readonly heads: Set<string> = new Set();
  private readonly found: KeyedSignals<HeldStretch, FoundRuns> = new KeyedSignals((stretch: HeldStretch): FoundRuns => {
    const elsewhere = new Map<string, boolean>();
    const groups: Message[][] = [];
    const followed = new Map<Message[], Message>();
    const running = new RunningRequests();
    let group: Message[] = [];
    for (const message of stretch.messages()) {
      const isElsewhere = this.isElsewhere(message, elsewhere);
      elsewhere.set(message.id, isElsewhere);
      if (this.isTurnHidden(message))
        continue;
      const isFrom = isElsewhere && message.author === MessageAuthor.User;
      const asked = this.requestsOf(message);
      if (running.take(message, asked, t => this.isAskedAfterPersonWrote(message, t)))
        continue;
      const requests = asked.filter(t => !running.holds(t));
      const keepsPlace = NoteRows.marksPlace(message);
      if (!keepsPlace && (WorkLines.isNote(message) || requests.length > 0 && !this.isAskedAfterPersonWrote(message, requests)
        || isFrom && !WorkLines.hasNote(message) || isElsewhere && message.author !== MessageAuthor.User && !this.reasons.leaves(message))) {
        group.push(message);
        continue;
      }
      if (message.author === MessageAuthor.Provider && !keepsPlace) {
        followed.set(group, message);
        running.add(message);
      }
      groups.push(group);
      group = [];
    }
    groups.push(group);
    const runs = new Map<string, WorkRun>();
    const followers = new Map<WorkRun, Message>();
    const linesOver = new Map<string, WorkRun>();
    const builds = new Map<string, () => readonly WorkEntry[]>();
    for (const messages of groups) {
      const first = messages[0];
      if (Object.isUndefined(first) || messages.every(t => WorkLines.isNote(t)))
        continue;
      const pending = messages.filter(t => t.author === MessageAuthor.Provider && this.formatter.isWaitingForTurn(t));
      const host = messages.find(t => this.heads.has(t.id)) ?? first;
      const own = messages.filter(t => !pending.includes(t) && !WorkLines.isOnlyAwaited(t, messages, pending));
      const run = new WorkRun(first, messages, this.hasEntriesOf(own, running), WorkLines.readerOf(this.built, first.id),
        pending.map(t => this.waitingEntry(t)), null, host);
      builds.set(first.id, () => this.entriesOf(own, running));
      for (const { id } of messages)
        runs.set(id, run);
      this.heads.add(host.id);
      const follower = followed.get(messages);
      if (Object.isUndefined(follower))
        continue;
      followers.set(run, follower);
      if (WorkLines.drawsHead(run))
        linesOver.set(follower.id, run);
    }
    return new FoundRuns(runs, followers, linesOver, running.held, running.holders, builds);
  }, new WeakMap());
  private readonly runs: Signal<ReadonlyMap<string, WorkRun>> = computed(() =>
    new Map(this.source.stretches().flatMap(t => [...this.found.of(t).runs])));
  private readonly followers: Signal<ReadonlyMap<WorkRun, Message>> = computed(() =>
    new Map(this.source.stretches().flatMap(t => [...this.found.of(t).followers])));
  private readonly joined: Signal<ReadonlyMap<string, WorkRun>> = computed(() => {
    const joined = new Map<string, WorkRun>();
    this.followers().forEach((follower, run) => {
      if (!WorkLines.drawsHead(run) || !this.canJoin(follower))
        return;
      const line = new WorkRun(run.first, run.messages, run.hasEntries, WorkLines.readerOf(this.builtJoined, run.id), run.waiting, follower, run.host);
      joined.set(run.id, line).set(follower.id, line);
    });
    return joined;
  });
  private readonly builds: Signal<ReadonlyMap<string, () => readonly WorkEntry[]>> = computed(() =>
    new Map(this.source.stretches().flatMap(t => [...this.found.of(t).builds])));
  private readonly built: KeyedSignals<string, readonly WorkEntry[]> = new KeyedSignals((id: string) => this.builds().get(id)?.() ?? [], new Map());
  private readonly builtJoined: KeyedSignals<string, readonly WorkEntry[]> = new KeyedSignals((id: string) => {
    const follower = this.joined().get(id)?.follower;
    return Object.isNullOrUndefined(follower) ? []
      : WorkLines.sorted([...this.built.of(id), ...this.entriesOfFollower(follower), ...this.requestsIn(follower)]);
  }, new Map());

  private readonly directIn: KeyedSignals<HeldStretch, string | null> = new KeyedSignals((stretch: HeldStretch): string | null =>
    stretch.messages().findLast(t => t.author === MessageAuthor.Provider && this.formatter.isActive(t) && !this.formatter.isWaitingForTurn(t)
      && Object.isNull(this.runOf(t)))?.id ?? null, new WeakMap());
  private readonly isWaitingIn: KeyedSignals<HeldStretch, boolean> = new KeyedSignals((stretch: HeldStretch): boolean =>
    stretch.messages().some(t => t.author === MessageAuthor.Provider && this.formatter.isWaitingForTurn(t) && Object.isNull(this.runOf(t))), new WeakMap());
  private readonly directId: Signal<string | null> = computed(() =>
    this.source.stretches().map(t => this.directIn.of(t)).findLast(t => !Object.isNull(t)) ?? null);
  private readonly lastDirectId: Signal<string | null> = linkedSignal<string | null, string | null>({
    source: () => this.directId(),
    computation: (direct, previous) => direct ?? previous?.value ?? null
  });
  private readonly isDirectOpen: Signal<boolean> = computed(() => {
    const direct = this.lastDirect();
    return !Object.isNull(direct) && this.isRowOpen(direct);
  });
  private readonly isHeldByDirect: Signal<boolean> = computed(() => {
    const direct = this.lastDirect();
    return this.isDirectOpen() && (!Object.isNull(this.direct()) || ![...this.runs().values()].some(t => WorkLines.drawsHead(t) && WorkLines.isAfter(t, direct)));
  });
  private readonly hasDirectWaiting: Signal<boolean> = computed(() => this.source.stretches().some(t => this.isWaitingIn.of(t)));
  private readonly runsAbove: Signal<ReadonlyMap<number, WorkRun>> = computed(() =>
    new Map([...new Set(this.runs().values())].filter(t => !this.isAway(t)).map(t => [this.shownFrom(WorkLines.lastOf(t) + 1, 1), t])));
  private readonly runsBelow: Signal<ReadonlyMap<number, WorkRun>> = computed(() => {
    const below = new Map<number, WorkRun>();
    for (const run of new Set(this.runs().values()))
      if (!this.isAway(run) && !this.startsOnReplyAbove(run))
        below.set(this.shownFrom(Math.min(...run.messages.map(t => t.sequence)) - 1, -1), run);
    return below;
  });
  private readonly waitingRuns: Signal<readonly WorkRun[]> = computed(() => [...new Set(this.runs().values())].filter(t => t.waiting.length > 0));
  private readonly waitingAfter: Signal<readonly WaitingEntry[]> = computed(() => this.waitingRuns().filter(t => this.isAfterDirect(t)).flatMap(t => t.waiting));
  private readonly openWaiting: WritableSignal<ReadonlySet<string>> = linkedSignal<readonly (readonly WaitingEntry[])[], ReadonlySet<string>>({
    source: () => [this.waitingAfter(), ...this.waitingRuns().filter(t => !this.isAfterDirect(t)).map(t => t.waiting)],
    computation: (groups, previous) => {
      const open = new Set([...previous?.value ?? [], ...untracked(() => this.choices.waiting())]);
      return new Set(groups.filter(t => t.some(u => open.has(u.reply.id))).flat().map(t => t.reply.id));
    },
    equal: (a, b) => a.size === b.size && [...a].every(t => b.has(t))
  });

  private readonly live: LiveReplies;
  public readonly shape: Signal<string> = computed(() =>
    [...new Set(this.runs().values())].map(t => `${t.id}:${t.messages.length}:${this.isAway(t)}:${this.joined().get(t.id)?.follower?.id ?? String.empty}`)
      .concat(this.source.stretches().flatMap(t => [...this.found.of(t).requests]).map(([id, requests]) => `${id}:${requests.length}`)).join());

  public constructor(private readonly source: ConversationHistorySource, public readonly choices: SourceChoices, private readonly store: ChatStoreService,
    private readonly formatter: FormatterService, private readonly reasons: ReplyReasons, private readonly isTurnHidden: (message: Message) => boolean,
    private readonly receivedOf: (message: Message) => WakeReceived | null, private readonly runningOf: (chatId: string) => readonly BackgroundTask[],
    private readonly canJoin: (message: Message) => boolean, private readonly emptyRepliesOn: (messages: readonly Message[]) => readonly Message[],
    private readonly isRowOpen: (reply: Message) => boolean) {
    this.live = new LiveReplies(formatter, runningOf);
  }

  public runOf(message: Message): WorkRun | null {
    const stretch = this.source.stretchOf(message);
    return Object.isNull(stretch) ? null : this.found.of(stretch).runs.get(message.id) ?? null;
  }

  public requestsIn(reply: Message): readonly RequestEntry[] {
    const stretch = this.source.stretchOf(reply);
    return Object.isNull(stretch) ? [] : this.found.of(stretch).requests.get(reply.id) ?? [];
  }

  public holderOf(note: Message): Message | null {
    const stretch = this.source.stretchOf(note);
    return Object.isNull(stretch) ? null : this.found.of(stretch).holders.get(note.id) ?? null;
  }

  public unreadAround(run: WorkRun): string {
    const before = this.unreadBefore(run);
    const after = this.unreadAfter(run);
    return Object.isNull(before) && Object.isNull(after) ? String.empty : `${before ?? String.empty}:${after ?? String.empty}`;
  }

  public async readAroundAsync(run: WorkRun, left: AbortSignal): Promise<void> {
    const before = this.unreadBefore(run);
    const after = this.unreadAfter(run);
    const last = WorkLines.lastOf(run);
    await Promise.all([
      Object.isNull(before) ? Promise.resolve() : this.source.readEarlierAsync(Math.max(0, before - Resources.messagePageSize, last - Resources.joinedRepliesReach), before, left),
      Object.isNull(after) ? Promise.resolve() : this.source.readLaterAsync(after, Math.min(after + Resources.messagePageSize, run.first.sequence + Resources.joinedRepliesReach), left)
    ]);
  }

  public lineOf(message: Message): WorkRun | null {
    const run = this.runOf(message);
    return Object.isNull(run) ? null : this.joined().get(run.id) ?? run;
  }

  public hostOf(run: WorkRun): Message {
    return run.host;
  }

  public lineWith(message: Message): WorkRun | null {
    const line = this.joined().get(message.id);
    return line?.follower?.id === message.id ? line : null;
  }

  public hides(message: Message): boolean {
    const run = this.runOf(message);
    return !Object.isNull(run) && (this.hostOf(run).id !== message.id || this.isAway(run) || this.startsOnReplyAbove(run));
  }

  public isOnReplyAbove(message: Message): boolean {
    const run = this.runOf(message);
    return !Object.isNull(run) && this.startsOnReplyAbove(run);
  }

  public isAfterRun(message: Message): boolean {
    return !Object.isNull(this.runBefore(message));
  }

  public isUnderLine(message: Message): boolean {
    return !Object.isNull(this.lineOver(message));
  }

  public drawsLine(message: Message): boolean {
    const run = this.runOf(message);
    return !Object.isNull(run) && WorkLines.drawsHead(run);
  }

  public receivedEntriesOf(message: Message): readonly WorkEntry[] {
    return this.fromEntries(message);
  }

  public editsOf(message: Message): readonly FileEdit[] {
    return this.reasons.editsOf(message);
  }

  public runBefore(message: Message): WorkRun | null {
    return this.runsAbove().get(message.sequence) ?? null;
  }

  public runAfter(message: Message): WorkRun | null {
    return this.runsBelow().get(message.sequence) ?? null;
  }

  public waitingOn(workers: readonly Message[]): readonly WaitingEntry[] {
    return workers.some(t => t.id === this.direct()?.id) && !this.isDirectOpen() ? this.waitingAfter() : [];
  }

  public waitingIn(run: WorkRun, workers: readonly Message[] = []): readonly WaitingEntry[] {
    if (this.isAfterDirect(run) || Object.isNull(this.direct()) && this.hasDirectWaiting())
      return [];
    return [...this.isWaitingRevealed(run) ? [] : run.waiting, ...this.waitingOn(workers)];
  }

  public isWaitingShown(run: WorkRun): boolean {
    return this.isWaitingOpen(run.waiting) || this.isWaitingRevealed(run);
  }

  public showsOnlyWaiting(run: WorkRun): boolean {
    return this.isQuiet(run) && this.isWaitingShown(run);
  }

  public isLineOpenOver(reply: Message): boolean {
    const line = this.lineOver(reply);
    return !Object.isNull(line) && this.isOpen(line);
  }

  public isWaitingOpen(waiting: readonly WaitingEntry[]): boolean {
    return waiting.some(t => this.openWaiting().has(t.reply.id));
  }

  public toggleWaiting(waiting: readonly WaitingEntry[]): void {
    const ids = waiting.map(t => t.reply.id);
    const isOpen = this.isWaitingOpen(waiting);
    for (const open of [this.choices.waiting, this.openWaiting])
      open.update(t => new Set([...[...t].filter(u => !ids.includes(u)), ...isOpen ? [] : ids]));
  }

  public workedIn(run: WorkRun, workers: readonly Message[]): number | null {
    return this.isBusy(run, workers) ? null : this.workedOf([...run.messages, ...workers]);
  }

  public isBusy(run: WorkRun, workers: readonly Message[]): boolean {
    return this.answersIn(run, workers).some(t => this.formatter.isActive(t));
  }

  public startedIn(run: WorkRun, workers: readonly Message[]): number | null {
    return this.formatter.startedIn(this.answersIn(run, workers));
  }

  public endedIn(run: WorkRun, workers: readonly Message[]): readonly string[] {
    return [...run.replies, ...workers].filter(t => this.hasSteps(t) || this.hasThought(t)).map(t => t.endedAt).filter(t => !Object.isNull(t));
  }

  public workingIn(run: WorkRun, workers: readonly Message[] = [], joinedStart?: ReplySection): readonly Message[] {
    return this.live.workingIn([...run.replies, ...workers], joinedStart);
  }

  public isOpen(run: WorkRun): boolean {
    const choices = this.choices.runs();
    return run.messages.flatMap(t => choices.get(t.id) ?? (this.heads.has(t.id) ? ChatDetails.otherChatsOpen() : [])).includes(true);
  }

  public toggle(run: WorkRun): void {
    this.setOpen(run, !this.isOpen(run));
  }

  public setOpen(run: WorkRun, isOpen: boolean): void {
    this.choices.runs.update(t => new Map([...t, ...run.messages.map((u): [string, boolean] => [u.id, isOpen])]));
  }

  public isEntryOpen(entry: WorkEntry): boolean {
    return this.choices.entries().has(entry.key);
  }

  public toggleEntry(entry: WorkEntry, entries: readonly WorkEntry[]): void {
    this.choices.entries.update(t => t.has(entry.key) ? new Set([...t].filter(u => u !== entry.key)) : new Set([...t, entry.key]));
    this.keepChoice(entry, entries);
  }

  public expansionOf(entry: WorkEntry): ReplyExpansion | null {
    return Object.isNull(entry.step) ? null : this.store.messageControlsOf(entry.message.chatId, entry.message.id)?.expansion ?? null;
  }

  public show(message: Message): void {
    const run = this.runOf(message);
    if (Object.isNull(run))
      return;
    this.setOpen(run, true);
    const entries = run.entries.filter(t => t.message.id === message.id);
    this.choices.entries.update(t => new Set([...t, ...entries.map(u => u.key)]));
    entries.forEach(t => this.keepChoice(t, entries));
  }

  private keepChoice(entry: WorkEntry, entries: readonly WorkEntry[]): void {
    const { message, step } = entry;
    const segment = this.formatter.segments(message).find(t => t.entries.some(u => u.detail.sequence === step));
    if (Object.isNull(step) || Object.isUndefined(segment))
      return;
    const steps = new Set(segment.entries.map(t => t.detail.sequence));
    const isRunOpen = entries.some(t => t.message.id === message.id && !Object.isNull(t.step) && steps.has(t.step) && this.isEntryOpen(t));
    const controls = this.store.messageControlsOf(message.chatId, message.id) ?? new MessageControlState();
    controls.chooseRun(segment.key, isRunOpen ? RunChoice.Opened : RunChoice.Closed);
    if (entry.steps.length < 2)
      controls.chooseStep(step, this.isEntryOpen(entry));
    this.store.rememberMessageControls(message.id, controls, message.chatId);
  }

  private direct(): Message | null {
    return this.heldBy(this.directId());
  }

  private lastDirect(): Message | null {
    return this.heldBy(this.lastDirectId());
  }

  private heldBy(id: string | null): Message | null {
    return this.source.rowOf(id);
  }

  private startsOnReplyAbove(run: WorkRun): boolean {
    const replies = run.messages.filter(t => !WorkLines.isNote(t));
    const active = replies.filter(t => this.formatter.isActive(t));
    const above = this.rowAbove(run.first.sequence - 1);
    return !run.hasEntries && run.waiting.length === 0 && active.length > 0 && !Object.isNull(above) && Object.isNull(this.runOf(above))
      && active.every(t => t.inReplyTo === above.id)
      && [above, ...replies].every(t => t.author === MessageAuthor.Provider && t.teammateId === above.teammateId);
  }

  private shownFrom(sequence: number, step: number): number {
    let shown = sequence;
    for (let row = this.source.rowAt(shown); !Object.isNull(row) && (this.isTurnHidden(row) || !Object.isNull(this.holderOf(row))); row = this.source.rowAt(shown))
      shown += step;
    return shown;
  }

  private rowAbove(sequence: number): Message | null {
    const row = this.source.rowAt(sequence);
    return row?.author === MessageAuthor.TeamRun && !NoteRows.marksPlace(row) ? this.rowAbove(sequence - 1) : row;
  }

  private isWaitingRevealed(run: WorkRun): boolean {
    return run.waiting.length > 0 && (!this.isAfterDirect(run) && WorkLines.drawsHead(run) && this.isOpen(run)
      || WorkLines.isAfter(run, this.lastDirect()) && this.isHeldByDirect());
  }

  private isAfterDirect(run: WorkRun): boolean {
    return WorkLines.isAfter(run, this.direct());
  }

  private isAway(run: WorkRun): boolean {
    return this.isQuiet(run) && !this.isWaitingShown(run);
  }

  private isQuiet(run: WorkRun): boolean {
    return !run.hasEntries && this.workingIn(run).length === 0 && this.waitingIn(run).length === 0;
  }

  private answersIn(run: WorkRun, workers: readonly Message[]): readonly Message[] {
    const asked = run.messages.flatMap(t => this.answersTo(t)).toSorted((a, b) => a.sequence - b.sequence);
    return [...new Set([...run.replies, ...workers, ...asked])];
  }

  private answersTo(message: Message): readonly Message[] {
    return this.source.answersTo(message.id).filter(t => t.author === MessageAuthor.Provider);
  }

  private workedOf(messages: readonly Message[]): number | null {
    const ended = messages.filter(t => t.author === MessageAuthor.Provider && !Object.isNull(t.startedAt) && !Object.isNull(t.endedAt));
    return ended.some(t => this.hasSteps(t)) ? ended.reduce((sum, t) => sum + FormatterService.workedOf(t, 0), 0) : null;
  }

  private hasSteps(reply: Message): boolean {
    return !Object.isNull(SentMessage.returnedBy(reply)) || this.formatter.activity(reply).some(t => t.detail.kind !== DetailKind.Reasoning
      && t.detail.kind !== DetailKind.Text && !this.formatter.isLineNote(t.detail));
  }

  private hasThought(reply: Message): boolean {
    return this.formatter.activity(reply).some(t => t.detail.kind === DetailKind.Reasoning);
  }

  private waitingEntry(reply: Message): WaitingEntry {
    const asked = this.source.rowOf(reply.inReplyTo);
    const [entry, ...others] = (Object.isNull(asked) ? [] : this.fromEntries(asked, [reply]))
      .map((t, index) => WorkLines.waitingOf(t, index === 0 ? `${reply.id}:waiting` : `${reply.id}:waiting:${index}`));
    return Object.isUndefined(entry)
      ? new WaitingEntry(new WorkEntry(`${reply.id}:waiting`, WorkEntryKind.Note, reply, reply.createdAt, Resources.waitingForTurnLabel, String.empty), reply)
      : new WaitingEntry(entry, reply, others);
  }

  private static readerOf(entries: KeyedSignals<string, readonly WorkEntry[]>, id: string): () => readonly WorkEntry[] {
    return () => entries.of(id);
  }

  private static waitingOf(entry: WorkEntry, key: string): WorkEntry {
    return new WorkEntry(key, entry.kind, entry.message, entry.time, entry.lead, entry.rest, entry.text, entry.output, entry.steps, entry.names, false, entry.isWhole,
      entry.files, entry.runningCall, entry.sourceKey, null, null, entry.wakeKind, entry.isFailedTask);
  }

  private lineOver(reply: Message): WorkRun | null {
    const stretch = this.source.stretchOf(reply);
    return Object.isNull(stretch) ? null : this.found.of(stretch).linesOver.get(reply.id) ?? null;
  }

  private unreadBefore(run: WorkRun): number | null {
    const first = run.first.sequence;
    return first > 0 && WorkLines.lastOf(run) - first < Resources.joinedRepliesReach && Object.isNull(this.source.rowAt(first - 1)) ? first : null;
  }

  private unreadAfter(run: WorkRun): number | null {
    const after = WorkLines.lastOf(run) + 1;
    return this.source.isInside(after) && after - run.first.sequence < Resources.joinedRepliesReach && Object.isNull(this.source.rowAt(after)) ? after : null;
  }

  private static drawsHead(run: WorkRun): boolean {
    return run.hasEntries;
  }

  private static isAfter(run: WorkRun, reply: Message | null): boolean {
    return !Object.isNull(reply) && run.first.sequence > reply.sequence;
  }

  private static lastOf(run: WorkRun): number {
    return Math.max(...run.messages.map(t => t.sequence));
  }

  private isElsewhere(message: Message, known: ReadonlyMap<string, boolean>): boolean {
    if (message.author === MessageAuthor.User)
      return !this.isPersons(message);
    if (message.author !== MessageAuthor.Provider || !Object.isNull(FormatterService.usageHandOffOf(message)))
      return false;
    if (!Object.isNull(FormatterService.wakeReceivedOf(message)) || message.details.some(t => this.formatter.isWakeNote(t)))
      return true;
    return !Object.isNull(message.inReplyTo) && (known.get(message.inReplyTo) ?? this.isFromElsewhere(message, message.inReplyTo));
  }

  private isFromElsewhere(reply: Message, askedId: string): boolean {
    const asked = this.source.rowOf(askedId);
    return Object.isNull(asked) || asked.sequence >= reply.sequence ? reply.isChatStarted : this.isElsewhere(asked, new Map());
  }

  private isPersons(message: Message): boolean {
    return message.author === MessageAuthor.User && Object.isNull(this.receivedOf(message)) && Object.isNull(FormatterService.wakeReceivedOf(message));
  }

  private isAskedAfterPersonWrote(note: Message, requests: readonly RequestEntry[]): boolean {
    const isWritten = (message: Message): boolean => message.sequence > note.sequence && this.isPersons(message) && !this.isTurnHidden(message);
    const written = this.source.stretchOf(note)?.messages().find(isWritten) ?? this.source.stretches().flatMap(t => t.messages()).find(isWritten);
    return !Object.isUndefined(written) && requests.some(t => Date.parse(t.time) > Date.parse(written.createdAt));
  }

  private entriesOf(messages: readonly Message[], inReplies: RunningRequests): readonly WorkEntry[] {
    const running = this.runningIn(messages).flatMap(t => messages.filter(u => u.id === t.messageId).map(started => new WorkEntry(`${t.messageId}:task:${t.id}`,
      WorkEntryKind.Command, started, t.startedAt, t.description ?? t.command, String.empty, null, t.output, [], [], true, false, [], null, undefined, null, null,
      ProtocolResources.wakeCommandTask)));
    const requests = new Map(messages.flatMap(t => this.requestsOf(t)).filter(t => !inReplies.holds(t)).map((t): [string, RequestEntry] => [t.row.approval.id, t]));
    const entries = [...messages.filter(t => Object.isNull(WaitingNote.of(t))).flatMap(t => this.entriesIn(t)), ...requests.values(), ...running];
    const empty = entries.length === 0 ? [] : this.emptyRepliesOn(messages).flatMap(t => [t.endedAt].filter(u => !Object.isNull(u))
      .map(u => new WorkEntry(`${t.id}:empty`, WorkEntryKind.Empty, t, u, this.nameOf(t), Resources.workEmptyReply)));
    return WorkLines.sorted([...entries, ...empty]);
  }

  private hasEntriesOf(messages: readonly Message[], inReplies: RunningRequests): boolean {
    return messages.some(t => Object.isNull(WaitingNote.of(t)) && this.entriesIn(t).length > 0)
      || messages.some(t => this.requestsOf(t).some(u => !inReplies.holds(u))) || this.runningIn(messages).length > 0;
  }

  private runningIn(messages: readonly Message[]): readonly BackgroundTask[] {
    const chatId = messages[0]?.chatId ?? String.empty;
    return this.runningOf(chatId).filter(t => messages.some(u => u.id === t.messageId));
  }

  private requestsOf(message: Message): readonly RequestEntry[] {
    const note = WaitingNote.of(message);
    const approvals = Object.isNull(note) || Object.isNull(note.messageId) ? [] : this.store.approvalsOf(note.messageId);
    if (Object.isNull(note) || approvals.length === 0 || approvals.some(t => t.status === ApprovalStatus.Pending || this.store.isAnswerRefused(t.id)))
      return [];
    return approvals.map(t => this.requestOf(message, note, t)());
  }

  private requestOf(message: Message, note: WaitingNote, approval: Approval): Signal<RequestEntry> {
    const known = this.requests.get(approval);
    if (!Object.isUndefined(known))
      return known;
    const request = computed(() => new RequestEntry(message, note, approval, this.store));
    this.requests.set(approval, request);
    return request;
  }

  private entriesOfFollower(reply: Message): readonly WorkEntry[] {
    return this.replyEntries(reply).filter(t => t.key === `${reply.id}:ended` || t.key.startsWith(`${reply.id}:wake`));
  }

  public loadedOf(entry: WorkEntry, loaded: Message): WorkEntry {
    return loaded === entry.message ? entry : this.ownEntriesOf(loaded)
      .reduce((known, t) => t.key === entry.key || known === entry && t.key === entry.sourceKey ? t : known, entry);
  }

  private entriesIn(message: Message): readonly WorkEntry[] {
    return [...this.ownEntriesOf(message), ...this.store.steersOf(message.id).flatMap(t => this.fromEntries(t))];
  }

  private ownEntriesOf(message: Message): readonly WorkEntry[] {
    const held = this.entriesHeld();
    const known = held.get(message);
    if (!Object.isUndefined(known))
      return known;
    const entries = message.author === MessageAuthor.User ? this.fromEntries(message) : message.author === MessageAuthor.Provider ? this.replyEntries(message)
      : [NoteRows.noteOf(message)].filter(t => !Object.isNull(t)).map(t => this.noteEntry(message, t.text, message.createdAt, "note"));
    if (!this.formatter.isActive(message))
      held.set(message, entries);
    return entries;
  }

  private fromEntries(message: Message, answers: readonly Message[] = this.answersTo(message)): readonly WorkEntry[] {
    const wake = message.author === MessageAuthor.User ? FormatterService.wakeReceivedOf(message) : null;
    const isReplies = !Object.isNull(wake) && wake.replies.length > 0 && Object.isNull(wake.end) && wake.tasks.length === 0;
    const received = Object.isNull(wake) || wake.isChatReply() ? this.receivedOf(message) : isReplies ? wake : null;
    if (Object.isNull(received))
      return Object.isNull(wake) ? [] : this.wakeEntries(message, wake);
    return received.replies.map((t, index) => {
      const done = t.status === MessageStatus.Completed ? t.text : null;
      const isUnfinished = t.status !== MessageStatus.Completed || !Object.isNull(t.ending);
      return new WorkEntry(`${message.id}:from:${index}`, WorkEntryKind.From, message, message.createdAt, isUnfinished ? t.name : this.leadFrom(message, t.name, answers),
        isUnfinished ? t.outcome : Object.isNull(done) ? Resources.formatWakeReplyHeading(t.name, t.status, t.text) : WorkLines.firstWords(done), t.words, null, [], t.name.split(Resources.wakeNamesSeparator), false,
        Object.isNull(done) ? Object.isNull(t.words) || t.words === t.outcome : WorkLines.isWhole(done));
    });
  }

  private wakeEntries(message: Message, wake: WakeReceived): readonly WorkEntry[] {
    const { chatId, chats, end, tasks } = wake;
    if (tasks.length > 0)
      return tasks.map((t, index) => WorkLines.taskEntry(message, t, end, tasks.length === 1 ? "wake" : `wake:${index}`));
    if (message.author === MessageAuthor.Provider)
      return [];
    if (chats.length > 0)
      return [new WorkEntry(`${message.id}:wake`, WorkEntryKind.Notice, message, message.createdAt, Resources.formatNoReplyChats(chats.length), String.empty)];
    if (Object.isNull(chatId))
      return [new WorkEntry(`${message.id}:wake`, WorkEntryKind.Notice, message, message.createdAt, Resources.wakeOldTaskLabel, String.empty)];
    const ended = end === ProtocolResources.wakeChatDeletedEnd ? Resources.wakeChatDeletedText : end === ProtocolResources.wakeLostEnd ? Resources.wakeLostText : String.empty;
    const name = message.sender?.name ?? Resources.wakeTeammateName;
    return [new WorkEntry(`${message.id}:wake`, WorkEntryKind.From, message, message.createdAt, Resources.formatReplyFrom(name), ended, null, null, [], [name])];
  }

  private static taskEntry(message: Message, task: WakeTask, end: string | null, key: string): WorkEntry {
    if (task.kind === ProtocolResources.wakeReminderTask || task.kind === ProtocolResources.wakeUnreachedTask)
      return new WorkEntry(`${message.id}:${key}`, WorkEntryKind.Notice, message, message.createdAt,
        Resources.formatTaskWakeLabel(task.kind, WorkLines.times.wakeTaskName(task, message.createdAt), task.ending, task.teammateName), String.empty, task.text,
        null, [], [], false, false, [], null, undefined, null, null, task.kind);
    const isCommand = task.kind === ProtocolResources.wakeCommandTask;
    const lost = end !== ProtocolResources.wakeLostEnd ? null : isCommand ? Resources.wakeCommandLostText : Resources.wakeTaskLostText;
    const id = `${message.id}:${key}`;
    return new WorkEntry(id, WorkEntryKind.Command, message, message.createdAt,
      task.name ?? (isCommand ? Resources.workBackgroundCommand : Resources.workSubAgent), Resources.formatWorkEnding(task.ending),
      isCommand ? Object.isNull(task.text) ? lost : null : task.text ?? lost, isCommand ? task.text : null,
      [], [], false, false, [], null, id, null, null, task.kind, task.hasFailed);
  }

  private replyEntries(reply: Message): readonly WorkEntry[] {
    const entries: WorkEntry[] = [];
    const wake = FormatterService.wakeReceivedOf(reply);
    if (!Object.isNull(wake))
      entries.push(...this.wakeEntries(reply, wake));
    const ended = Object.isNull(wake) ? this.formatter.endedTaskOf(reply) : null;
    if (!Object.isNull(ended))
      entries.push(WorkLines.taskEntry(reply, ended, null, "ended"));
    const returned = SentMessage.returnedBy(reply);
    entries.push(...this.rowsInOrder(reply, returned));
    if (!Object.isNull(returned) && !Object.isNull(reply.endedAt))
      entries.push(this.toEntry(reply, returned, reply.endedAt));
    const files = this.formatter.isActive(reply) ? [] : this.reasons.changedFilesOf(reply);
    if (files.length > 0 && !Object.isNull(reply.endedAt))
      entries.push(new WorkEntry(`${reply.id}:files`, WorkEntryKind.Command, reply, reply.endedAt,
        Resources.formatActivitySummary(this.formatter.fileChangeParts(files.map(t => t.kind))), String.empty, null, null, [], [], false, false, files));
    return entries;
  }

  private rowsInOrder(reply: Message, returned: SentMessage | null): readonly WorkEntry[] {
    const activity = this.formatter.activity(reply);
    const sent = this.formatter.sentOf(reply, activity);
    const said = new Map<number, WorkEntry>();
    for (const { detail } of activity)
      for (const message of sent.filter(t => t.sequence === detail.sequence))
        said.set(detail.sequence, this.toEntry(reply, message, detail.createdAt));
    const steps = activity.filter(t => t.detail.kind !== DetailKind.Text && !this.formatter.isLineNote(t.detail) && !said.has(t.detail.sequence));
    const texts = reply.details.filter(t => t.kind === DetailKind.Text && Object.isNull(t.parentSequence) && t.sequence !== returned?.sequence);
    const last = Math.max(...[...texts, ...activity.map(t => t.detail)].map(t => t.sequence));
    for (const remark of texts.filter(t => !this.isEmptyAt(reply, t, last)))
      said.set(remark.sequence, this.noteEntry(reply, remark.text, remark.createdAt, `text:${remark.sequence}`, WorkEntryKind.Note));
    for (const note of reply.details.filter(t => this.formatter.isLineNote(t) && !this.formatter.isFolderNotice(t)))
      said.set(note.sequence, this.noteEntry(reply, note.text, note.createdAt, `note:${note.sequence}`));
    const calls = this.formatter.callsOf(reply, steps.filter(t => t.detail.kind !== DetailKind.Reasoning), this.store.folderOf(reply.chatId));
    const rows: WorkEntry[] = [];
    let taken = 0;
    let called = 0;
    for (const sequence of [...[...said.keys()].sort((a, b) => a - b), Number.POSITIVE_INFINITY]) {
      const isFirst = taken === 0;
      const group: ActivityEntry[] = [];
      for (let step = steps[taken]; !Object.isUndefined(step) && step.detail.sequence < sequence; step = steps[++taken])
        group.push(step);
      const count = group.filter(t => t.detail.kind !== DetailKind.Reasoning).length;
      rows.push(...this.stepsEntry(reply, group, calls.slice(called, called + count), isFirst), ...[said.get(sequence)].filter(t => !Object.isUndefined(t)));
      called += count;
    }
    return rows;
  }

  private isEmptyAt(reply: Message, text: MessageDetail, last: number): boolean {
    const words = text.text.trim();
    if (text.sequence !== last)
      return words.length === 0;
    return this.formatter.isActive(reply) ? ChatDetails.startsEmptyText(words) : ChatDetails.isEmptyText(words);
  }

  private stepsEntry(reply: Message, steps: readonly ActivityEntry[], calls: readonly ToolCall[], isFirst: boolean): readonly WorkEntry[] {
    const step = steps[0];
    if (Object.isUndefined(step))
      return [];
    const source = `${reply.id}:steps`;
    const key = isFirst ? source : `${source}:${step.detail.sequence}`;
    const thought = steps.length === 1 && step.detail.kind === DetailKind.Reasoning ? this.formatter.title(step.detail) : String.empty;
    if (!String.isNullOrWhitespace(thought))
      return [new WorkEntry(key, WorkEntryKind.Command, reply, step.detail.createdAt, thought, String.empty, step.detail.text, null, steps, [], false,
        FormatterService.isWholeThought(step.detail.text, thought), [], null, source)];
    const call = calls.findLast(t => t.status === ToolCallStatus.Running) ?? calls[0];
    const isRunning = call?.status === ToolCallStatus.Running;
    const isLone = steps.length === 1 && !Object.isUndefined(call);
    const failed = calls.filter(t => t.status === ToolCallStatus.Failed).length;
    const lead = !Object.isUndefined(call) && (isLone || isRunning) ? call.title : this.formatter.activitySummary(steps);
    const ending = isRunning || Object.isUndefined(call) ? String.empty
      : steps.length > 1 ? failed === 0 ? String.empty : Resources.formatWorkFailed(failed)
      : Resources.formatStepEnding(call.status, call.error);
    return [new WorkEntry(key, WorkEntryKind.Command, reply, step.detail.createdAt, lead, ending, null, null,
      isLone && !FormatterService.hasBody(call) ? [] : steps, [], isRunning, false, [], isRunning ? Number(call.id) : null, source,
      isLone ? step.detail.sequence : null)];
  }

  private toEntry(reply: Message, sent: SentMessage, time: string): WorkEntry {
    const names = sent.recipientsIn(this.store.teammates());
    const lead = this.hasTeam(reply.chatId) ? Resources.formatNamesTo(this.nameOf(reply), names) : Resources.formatSentNames(names);
    return new WorkEntry(`${reply.id}:to:${sent.sequence}`, WorkEntryKind.To, reply, time, lead, WorkLines.firstWords(sent.text), sent.text, null, [], names, false,
      WorkLines.isWhole(sent.text), [], null, undefined, null, sent.sequence);
  }

  private noteEntry(message: Message, text: string, time: string, key: string, kind: WorkEntryKind = WorkEntryKind.Notice): WorkEntry {
    return new WorkEntry(`${message.id}:${key}`, kind, message, time, WorkLines.firstWords(text), String.empty, text, null, [], [], false,
      WorkLines.isWhole(text));
  }

  private leadFrom(message: Message, sender: string, answers: readonly Message[]): string {
    return answers.length === 0 || !this.hasTeam(message.chatId) ? Resources.formatReplyFrom(sender) : Resources.formatNamesTo(sender, [...new Set(answers.map(t => this.nameOf(t)))]);
  }

  private hasTeam(chatId: string): boolean {
    return this.store.membersOf(chatId).length > 1;
  }

  private nameOf(reply: Message): string {
    return this.formatter.authorLabel(reply, this.store.kinds(), this.store.providers());
  }

  private static sorted(entries: readonly WorkEntry[]): readonly WorkEntry[] {
    return [...entries].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  }

  private static isOnlyAwaited(message: Message, messages: readonly Message[], pending: readonly Message[]): boolean {
    return message.author === MessageAuthor.User && pending.some(t => t.inReplyTo === message.id)
      && messages.every(t => t.inReplyTo !== message.id || pending.includes(t));
  }

  private static hasNote(message: Message): boolean {
    return message.details.some(t => t.kind === DetailKind.Note);
  }

  private static isNote(message: Message): boolean {
    return message.author === MessageAuthor.TeamRun && NoteRows.isLine(message) && Object.isNull(WaitingNote.of(message));
  }

  public static firstWords(text: string): string {
    return FormatterService.plainTextOf(text.slice(0, Resources.workWordsRead)).replace(Resources.workAddressPattern, String.empty)
      .replace(Resources.workSpacePattern, " ").trim().slice(0, Resources.workWordsShown);
  }

  public static isWhole(text: string): boolean {
    const written = text.replace(Resources.workAddressPattern, String.empty).trim();
    return written.length <= Resources.workWordsShown && !written.includes(String.fromCharCode(10)) && written === WorkLines.firstWords(text);
  }
}
