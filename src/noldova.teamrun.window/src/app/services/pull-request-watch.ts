/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { HostingProtocolException, type HostReference, ReferenceState } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import { PullRequestDeniedException } from "../exceptions/pull-request-denied.exception";
import { ReviewDecisionMissingException } from "../exceptions/review-decision-missing.exception";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import { ChatPullRequest } from "../models/chat-pull-request";
import type { PullRequestBranch } from "../models/pull-request-branch";
import { PullRequestRead } from "../models/pull-request-read";
import { PullRequestWatchEntry } from "../models/pull-request-watch-entry";
import { RateLimit } from "../models/rate-limit";
import { GitHubAccount } from "./github-account";
import { LivePullRequests } from "./live-pull-requests";
import { PullRequestEnds } from "./pull-request-ends";
import { PullRequestReads } from "./pull-request-reads";
import { PullRequestTimer } from "./pull-request-timer";

export class PullRequestWatch {
  private static readonly watches: WeakMap<IWindowPartContext, PullRequestWatch> = new WeakMap();
  private static readonly settledStates: readonly ReferenceState[] = [ReferenceState.Merged, ReferenceState.Closed, ReferenceState.ClosedDone,
    ReferenceState.ClosedNotPlanned];

  private readonly context: IWindowPartContext;
  private readonly timer: IPullRequestTimer;
  private readonly reads: PullRequestReads;
  private readonly ends: PullRequestEnds;
  private readonly live: LivePullRequests;
  private readonly entries: Map<string, PullRequestWatchEntry> = new Map();
  private readonly releases: readonly (() => void)[];
  private limit: RateLimit = new RateLimit();
  private aheadUntil: number = 0;
  private isPacing: boolean = false;
  private isStopped: boolean = false;

  public constructor(context: IWindowPartContext, timer: IPullRequestTimer) {
    this.timer = timer;
    this.context = context;
    this.reads = new PullRequestReads(context);
    this.ends = new PullRequestEnds(context, timer);
    this.live = new LivePullRequests(context, t => this.onChanged(t), () => this.paceSoon());
    this.releases = [
      GitHubAccount.of(context).onSignIn(t => this.onSignIn(t)),
      timer.onShown(() => this.onShown()),
      timer.onHidden(() => this.showLive()),
      timer.onBack(() => this.onChanged(t => this.live.isLive(t)))
    ];
  }

  public static of(context: IWindowPartContext): PullRequestWatch {
    const found = PullRequestWatch.watches.get(context);
    if (!Object.isUndefined(found))
      return found;
    const watch = new PullRequestWatch(context, new PullRequestTimer());
    PullRequestWatch.watches.set(context, watch);
    return watch;
  }

  public static release(context: IWindowPartContext): void {
    const watch = PullRequestWatch.watches.get(context);
    PullRequestWatch.watches.delete(context);
    if (!Object.isUndefined(watch))
      watch.stop();
  }

  public follow(branch: PullRequestBranch, number: number | null = null): Signal<PullRequestRead | null> {
    const kept = this.entries.get(branch.key);
    const known = Object.isUndefined(kept) || this.isLapsed(kept) ? undefined : kept;
    const entry = known ?? new PullRequestWatchEntry(branch);
    entry.holders++;
    if (!Object.isNull(number))
      entry.numbers.set(number, (entry.numbers.get(number) ?? 0) + 1);
    if (Object.isUndefined(known))
      this.entries.set(branch.key, entry);
    if (Object.isUndefined(known) || PullRequestWatch.isMissing(entry, number) || (entry.holders === 1 && entry.hasFailure))
      void this.readAsync(entry);
    else if (entry.holders === 1)
      this.wait(entry, entry.dueAt - this.timer.now());
    this.paceSoon();
    queueMicrotask(() => this.showLive());
    return entry.read.asReadonly();
  }

  public unfollow(branch: PullRequestBranch, number: number | null = null): void {
    const entry = this.entries.get(branch.key);
    if (Object.isUndefined(entry) || entry.holders === 0)
      return;
    if (!Object.isNull(number)) {
      const holders = (entry.numbers.get(number) ?? 0) - 1;
      if (holders > 0)
        entry.numbers.set(number, holders);
      else
        entry.numbers.delete(number);
    }
    if (--entry.holders > 0)
      return;
    if (Object.isNull(entry.cancel))
      this.entries.delete(branch.key);
    PullRequestWatch.cancel(entry);
    entry.reading++;
    this.forget(t => this.isLapsed(t));
    this.paceSoon();
    queueMicrotask(() => this.showLive());
  }

  public readAgain(branch: PullRequestBranch): void {
    const entry = this.entries.get(branch.key);
    if (!Object.isUndefined(entry) && entry.holders > 0)
      void this.readAsync(entry);
  }

  public readRecent(branch: PullRequestBranch): void {
    const entry = this.entries.get(branch.key);
    const now = this.timer.now();
    if (Object.isUndefined(entry) || Object.isNull(entry.cancel) || now - entry.readAt <= Resources.pullRequestRecentAge || now < this.limit.until)
      return;
    if (entry.branch.isBatched) {
      void this.readAsync(entry);
      return;
    }
    const extra = PullRequestWatch.requestsOf(entry) * Resources.millisecondsPerHour / Resources.pullRequestHourlyRequests;
    const ahead = Math.max(this.aheadUntil, now) + extra;
    if (ahead - now > Resources.pullRequestLongestAhead)
      return;
    this.aheadUntil = ahead;
    void this.readAsync(entry);
    for (const waiting of this.entries.values())
      if (!waiting.branch.isBatched && !Object.isNull(waiting.cancel)) {
        PullRequestWatch.cancel(waiting);
        waiting.postponed += extra;
        this.wait(waiting, waiting.dueAt + extra - now);
      }
    this.pace();
  }

  public get isLimited(): boolean {
    return this.timer.now() < this.limit.until;
  }

  public heed(error: Error): void {
    if (this.limit.extend(error))
      this.holdAll();
  }

  public readAll(): void {
    for (const entry of this.entries.values())
      if (entry.holders > 0)
        void this.readAsync(entry);
  }

  public stop(): void {
    this.isStopped = true;
    for (const release of this.releases)
      release();
    for (const entry of this.entries.values()) {
      PullRequestWatch.cancel(entry);
      entry.reading++;
    }
    this.entries.clear();
    this.live.stop();
  }

  private onSignIn(isSame: boolean): void {
    if (!isSame)
      this.forgetAnswers();
    this.readAll();
  }

  private forgetAnswers(): void {
    this.limit = new RateLimit();
    this.forget(t => t.holders === 0);
    for (const entry of this.entries.values()) {
      entry.read.set(null);
      entry.failures = 0;
    }
  }

  private onShown(): void {
    for (const entry of this.entries.values())
      if (entry.isOwed)
        void this.readAsync(entry);
    this.showLive();
  }

  private onChanged(isNamed: (reference: HostReference) => boolean): void {
    for (const entry of this.entries.values())
      if (PullRequestWatch.openOf(entry).some(t => isNamed(t.item.reference))) {
        entry.isUnsettled = true;
        void this.readAsync(entry);
      }
  }

  private showLive(): void {
    const open = this.timer.isHidden() ? [] : [...this.entries.values()].flatMap(t => PullRequestWatch.openOf(t));
    const shown = new Map(open.sort((a, b) => Number(b.isChecking) - Number(a.isChecking) || b.item.createdAt - a.item.createdAt)
      .map(t => [t.item.url, t.item.reference]));
    this.live.show([...shown.values()]);
  }

  private forget(isForgotten: (entry: PullRequestWatchEntry) => boolean): void {
    for (const [key, entry] of this.entries)
      if (isForgotten(entry))
        this.entries.delete(key);
  }

  private isLapsed(entry: PullRequestWatchEntry): boolean {
    return entry.holders === 0 && entry.dueAt <= this.timer.now();
  }

  private async noteAsync(branch: PullRequestBranch, pullRequest: ChatPullRequest | null): Promise<void> {
    if (Object.isNull(pullRequest) || this.isStopped)
      return;
    try {
      await this.ends.noteAsync(branch, pullRequest.item);
    }
    catch (error) {
      if (!PullRequestWatch.isExpected(error))
        throw error;
      this.context.log(Resources.formatPullRequestEndsUnread(branch.path, error.message));
    }
  }

  private async readAsync(entry: PullRequestWatchEntry): Promise<void> {
    PullRequestWatch.cancel(entry);
    const reading = ++entry.reading;
    entry.isOwed = this.timer.isHidden();
    if (entry.isOwed)
      return;
    if (this.timer.now() < this.limit.until) {
      this.holdUntilLimitEnds(entry);
      return;
    }
    const limit = this.limit;
    const previous = entry.read();
    let pullRequest = previous?.pullRequest ?? null;
    let read: PullRequestRead;
    let isLimited = false;
    try {
      pullRequest = await this.reads.readBranchAsync(entry.branch);
      void this.noteAsync(entry.branch, pullRequest);
      if (reading !== entry.reading)
        return;
      read = await this.readNumbersAsync(entry, pullRequest, previous, limit);
      entry.failures = 0;
    }
    catch (error) {
      if (!PullRequestWatch.isExpected(error))
        throw error;
      isLimited = limit.extend(error) && limit === this.limit;
      entry.failures++;
      const reason = Resources.formatPullRequestUnread(entry.branch.path, entry.branch.branch, error.message);
      read = error instanceof PullRequestDeniedException ? new PullRequestRead(null, reason, [], new Map(), entry.numbers.keys())
        : new PullRequestRead(pullRequest, reason, previous?.others, previous?.unread, entry.numbers.keys());
    }
    if (isLimited)
      this.holdAll();
    if (reading !== entry.reading)
      return;
    entry.read.set(read);
    this.schedule(entry, read);
    this.showLive();
    if (PullRequestWatch.pendingOf(entry, read).length > 0)
      void this.readAsync(entry);
  }

  private async readNumbersAsync(entry: PullRequestWatchEntry, pullRequest: ChatPullRequest | null,
    previous: PullRequestRead | null, limit: RateLimit): Promise<PullRequestRead> {
    const unread = new Map<number, string>();
    const asked = [...entry.numbers.keys()];
    const left = asked.filter(t => pullRequest?.item.reference.number !== t);
    const items: (ChatPullRequest | null)[] = [];
    if (entry.branch.isBatched)
      items.push(...await Promise.all(left.map(t => this.readNumberAsync(entry, t, previous, unread, limit))));
    else
      for (const number of left)
        items.push(await this.readNumberAsync(entry, number, previous, unread, limit));
    return new PullRequestRead(pullRequest, null, items.filter(t => !Object.isNull(t)), unread, asked);
  }

  private async readNumberAsync(entry: PullRequestWatchEntry, number: number, previous: PullRequestRead | null,
    unread: Map<number, string>, limit: RateLimit): Promise<ChatPullRequest | null> {
    const last = previous?.numbered(number) ?? null;
    const known = Object.isNull(last) || entry.branch.isBatched ? last : ChatPullRequest.ofItem(last.item);
    if (this.timer.now() < limit.until) {
      if (Object.isNull(known))
        unread.set(number, Resources.formatPullRequestNumberUnread(entry.branch.path, number, limit.failure));
      return known;
    }
    try {
      const read = await this.reads.readNumberAsync(entry.branch, number);
      void this.noteAsync(entry.branch, read);
      return read ?? known;
    }
    catch (error) {
      if (!PullRequestWatch.isExpected(error))
        throw error;
      limit.extend(error);
      unread.set(number, Resources.formatPullRequestNumberUnread(entry.branch.path, number, error.message));
      return error instanceof PullRequestDeniedException ? null : known;
    }
  }

  private holdAll(): void {
    for (const entry of this.entries.values())
      if (!Object.isNull(entry.cancel)) {
        PullRequestWatch.cancel(entry);
        this.holdUntilLimitEnds(entry);
      }
  }

  private holdUntilLimitEnds(entry: PullRequestWatchEntry): void {
    const previous = entry.read();
    if (Object.isNull(previous))
      entry.read.set(new PullRequestRead(null, Resources.formatPullRequestUnread(entry.branch.path, entry.branch.branch, this.limit.failure), [], new Map(),
        entry.numbers.keys()));
    else if (PullRequestWatch.pendingOf(entry, previous).length > 0)
      entry.read.set(previous.withUnread(new Map(PullRequestWatch.pendingOf(entry, previous)
        .map(t => [t, Resources.formatPullRequestNumberUnread(entry.branch.path, t, this.limit.failure)]))));
    this.wait(entry, this.limit.until - this.timer.now());
  }

  private schedule(entry: PullRequestWatchEntry, read: PullRequestRead): void {
    entry.readAt = this.timer.now();
    entry.postponed = 0;
    entry.hasFailure = entry.failures > 0 || read.unread.size > 0;
    this.wait(entry, Math.max(this.intervalOf(entry), this.limit.until - this.timer.now()));
  }

  private paceSoon(): void {
    if (this.isPacing)
      return;
    this.isPacing = true;
    queueMicrotask(() => {
      this.isPacing = false;
      this.pace();
    });
  }

  private pace(): void {
    const now = this.timer.now();
    for (const entry of this.entries.values()) {
      const wakeAt = Math.max(this.earliestOf(entry), now + Resources.pullRequestSettleDelay, this.limit.until);
      if (!Object.isNull(entry.cancel) && wakeAt < entry.wakeAt) {
        PullRequestWatch.cancel(entry);
        this.wake(entry, wakeAt);
      }
    }
  }

  private earliestOf(entry: PullRequestWatchEntry): number {
    return Math.min(entry.dueAt, entry.readAt + this.intervalOf(entry) + entry.postponed);
  }

  private intervalOf(entry: PullRequestWatchEntry): number {
    const usual = this.usualOf(entry);
    const own = PullRequestWatch.delayOf(usual, entry.failures, this.timer.isFocused());
    if (entry.branch.isBatched)
      return own;
    const shared = usual * this.hourlyRequests() / Resources.pullRequestHourlyRequests;
    return Math.max(own, shared);
  }

  private hourlyRequests(): number {
    return [...this.entries.values()].filter(t => t.holders > 0 && !t.branch.isBatched).map(t => this.hourlyRequestsOf(t))
      .reduce((sum, t) => sum + t, 0);
  }

  private wait(entry: PullRequestWatchEntry, delay: number): void {
    entry.dueAt = this.timer.now() + delay;
    this.wake(entry, entry.dueAt);
  }

  private wake(entry: PullRequestWatchEntry, wakeAt: number): void {
    entry.wakeAt = wakeAt;
    entry.cancel = this.timer.after(wakeAt - this.timer.now(), () => {
      entry.cancel = null;
      const earliest = this.earliestOf(entry);
      if (wakeAt < entry.dueAt && earliest > this.timer.now())
        this.wake(entry, earliest);
      else
        this.readDue(entry);
    });
  }

  private readDue(due: PullRequestWatchEntry): void {
    this.readSettled(due);
    if (due.branch.isBatched)
      for (const entry of this.entries.values())
        if (entry.branch.isBatched && !Object.isNull(entry.cancel) && this.timer.now() - entry.readAt >= this.intervalOf(entry) / 2)
          this.readSettled(entry);
  }

  private readSettled(entry: PullRequestWatchEntry): void {
    entry.isUnsettled = false;
    void this.readAsync(entry);
  }

  private hourlyRequestsOf(entry: PullRequestWatchEntry): number {
    return PullRequestWatch.requestsOf(entry) * Resources.millisecondsPerHour / this.usualOf(entry);
  }

  private usualOf(entry: PullRequestWatchEntry): number {
    const read = entry.read();
    if (Object.isNull(read))
      return Resources.pullRequestOpenReadInterval;
    const pullRequest = read.pullRequest;
    if (Object.isNull(pullRequest))
      return Resources.pullRequestBranchReadInterval;
    if (PullRequestWatch.settledStates.includes(pullRequest.item.state))
      return Resources.pullRequestSettledReadInterval;
    if (this.isLive(entry))
      return pullRequest.isChecking ? Resources.pullRequestLiveCheckingReadInterval : Resources.pullRequestLiveReadInterval;
    return pullRequest.isChecking ? Resources.pullRequestCheckingReadInterval : Resources.pullRequestOpenReadInterval;
  }

  private isLive(entry: PullRequestWatchEntry): boolean {
    const open = PullRequestWatch.openOf(entry);
    return !entry.isUnsettled && !entry.hasFailure && open.length > 0 && open.every(t => this.live.isLive(t.item.reference));
  }

  private static openOf(entry: PullRequestWatchEntry): readonly ChatPullRequest[] {
    const read = entry.read();
    return entry.holders === 0 || !entry.branch.isBatched || Object.isNull(read) ? []
      : [...Object.isNull(read.pullRequest) ? [] : [read.pullRequest], ...read.others].filter(t => t.isOpen);
  }

  private static pendingOf(entry: PullRequestWatchEntry, read: PullRequestRead): readonly number[] {
    return [...entry.numbers.keys()].filter(t => read.isPending(t));
  }

  private static isMissing(entry: PullRequestWatchEntry, number: number | null): boolean {
    const read = entry.read();
    return !Object.isNull(number) && entry.numbers.get(number) === 1 && !Object.isNull(read) && Object.isNull(read.numbered(number));
  }

  private static requestsOf(entry: PullRequestWatchEntry): number {
    const read = entry.read();
    if (Object.isNull(read))
      return Resources.pullRequestReadRequests;
    return (Object.isNull(read.pullRequest) ? 1 : Resources.pullRequestReadRequests) + read.others.length * Resources.pullRequestNumberRequests;
  }

  private static delayOf(usual: number, failures: number, focused: boolean): number {
    const backedOff = failures === 0 ? usual : Math.min(usual * 2 ** failures, Resources.pullRequestLongestReadInterval);
    return focused ? backedOff : Math.min(backedOff * Resources.pullRequestUnfocusedFactor, Resources.pullRequestLongestReadInterval);
  }

  private static isExpected(error: unknown): error is Error {
    return error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof HostingProtocolException
      || error instanceof ReviewDecisionMissingException || error instanceof PullRequestDeniedException;
  }

  private static cancel(entry: PullRequestWatchEntry): void {
    const cancel = entry.cancel;
    entry.cancel = null;
    if (!Object.isNull(cancel))
      cancel();
  }
}
