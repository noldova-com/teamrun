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
import { HostingNames, HostingProtocolException, ReferenceState } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import { ReviewDecisionMissingException } from "../exceptions/review-decision-missing.exception";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import { ChatPullRequest } from "../models/chat-pull-request";
import type { PullRequestBranch } from "../models/pull-request-branch";
import { PullRequestRead } from "../models/pull-request-read";
import { PullRequestWatchEntry } from "../models/pull-request-watch-entry";
import { GitHubAccount } from "./github-account";
import { PullRequestReads } from "./pull-request-reads";
import { PullRequestTimer } from "./pull-request-timer";

export class PullRequestWatch {
  private static readonly watches: WeakMap<IWindowPartContext, PullRequestWatch> = new WeakMap();
  private static readonly settledStates: readonly ReferenceState[] = [ReferenceState.Merged, ReferenceState.Closed, ReferenceState.ClosedDone,
    ReferenceState.ClosedNotPlanned];

  private readonly timer: IPullRequestTimer;
  private readonly reads: PullRequestReads;
  private readonly entries: Map<string, PullRequestWatchEntry> = new Map();
  private readonly releases: readonly (() => void)[];
  private limitedUntil: number = 0;
  private limitedFailure: string = "";
  private aheadUntil: number = 0;
  private isPacing: boolean = false;

  public constructor(context: IWindowPartContext, timer: IPullRequestTimer) {
    this.timer = timer;
    this.reads = new PullRequestReads(context);
    this.releases = [
      GitHubAccount.of(context).onSignIn(t => this.onSignIn(t)),
      timer.onShown(() => this.onShown())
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
  }

  public readAgain(branch: PullRequestBranch): void {
    const entry = this.entries.get(branch.key);
    if (!Object.isUndefined(entry) && entry.holders > 0)
      void this.readAsync(entry);
  }

  public readRecent(branch: PullRequestBranch): void {
    const entry = this.entries.get(branch.key);
    const now = this.timer.now();
    if (Object.isUndefined(entry) || Object.isNull(entry.cancel) || now - entry.readAt <= Resources.pullRequestRecentAge || now < this.limitedUntil)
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

  public readAll(): void {
    for (const entry of this.entries.values())
      if (entry.holders > 0)
        void this.readAsync(entry);
  }

  public stop(): void {
    for (const release of this.releases)
      release();
    for (const entry of this.entries.values()) {
      PullRequestWatch.cancel(entry);
      entry.reading++;
    }
    this.entries.clear();
  }

  private onSignIn(isSame: boolean): void {
    if (!isSame)
      this.forgetAnswers();
    this.readAll();
  }

  private forgetAnswers(): void {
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
  }

  private forget(isForgotten: (entry: PullRequestWatchEntry) => boolean): void {
    for (const [key, entry] of this.entries)
      if (isForgotten(entry))
        this.entries.delete(key);
  }

  private isLapsed(entry: PullRequestWatchEntry): boolean {
    return entry.holders === 0 && entry.dueAt <= this.timer.now();
  }

  private async readAsync(entry: PullRequestWatchEntry): Promise<void> {
    PullRequestWatch.cancel(entry);
    const reading = ++entry.reading;
    entry.isOwed = this.timer.isHidden();
    if (entry.isOwed)
      return;
    if (this.timer.now() < this.limitedUntil) {
      this.holdUntilLimitEnds(entry);
      return;
    }
    const previous = entry.read();
    let pullRequest = Object.isNull(previous) ? null : previous.pullRequest;
    let read: PullRequestRead;
    let isLimited = false;
    try {
      pullRequest = await this.reads.readBranchAsync(entry.branch);
      read = await this.readNumbersAsync(entry, pullRequest, previous);
      entry.failures = 0;
    }
    catch (error) {
      if (!PullRequestWatch.isExpected(error))
        throw error;
      const until = PullRequestWatch.limitedUntilOf(error);
      if (!Object.isNull(until) && until > this.limitedUntil) {
        this.limitedUntil = until;
        this.limitedFailure = error.message;
        isLimited = true;
      }
      entry.failures++;
      const reason = Resources.formatPullRequestUnread(entry.branch.path, entry.branch.branch, error.message);
      read = new PullRequestRead(pullRequest, reason, Object.isNull(previous) ? [] : previous.others,
        Object.isNull(previous) ? new Map() : previous.unread);
    }
    if (isLimited)
      this.holdAll();
    if (reading !== entry.reading)
      return;
    entry.read.set(read);
    this.schedule(entry, read);
  }

  private async readNumbersAsync(entry: PullRequestWatchEntry, pullRequest: ChatPullRequest | null,
    previous: PullRequestRead | null): Promise<PullRequestRead> {
    const others: ChatPullRequest[] = [];
    const unread = new Map<number, string>();
    for (const number of entry.numbers.keys()) {
      if (pullRequest?.item.reference.number === number)
        continue;
      const last = previous?.numbered(number) ?? null;
      const known = Object.isNull(last) || entry.branch.isBatched ? last : ChatPullRequest.ofItem(last.item);
      const item = this.timer.now() < this.limitedUntil ? known : await this.readNumberAsync(entry, number, known, unread);
      if (!Object.isNull(item))
        others.push(item);
    }
    return new PullRequestRead(pullRequest, null, others, unread);
  }

  private async readNumberAsync(entry: PullRequestWatchEntry, number: number, known: ChatPullRequest | null,
    unread: Map<number, string>): Promise<ChatPullRequest | null> {
    try {
      return await this.reads.readNumberAsync(entry.branch, number) ?? known;
    }
    catch (error) {
      if (!PullRequestWatch.isExpected(error))
        throw error;
      const until = PullRequestWatch.limitedUntilOf(error);
      if (!Object.isNull(until) && until > this.limitedUntil) {
        this.limitedUntil = until;
        this.limitedFailure = error.message;
      }
      unread.set(number, Resources.formatPullRequestNumberUnread(entry.branch.path, number, error.message));
      return known;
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
      entry.read.set(new PullRequestRead(null, Resources.formatPullRequestUnread(entry.branch.path, entry.branch.branch, this.limitedFailure)));
    this.wait(entry, this.limitedUntil - this.timer.now());
  }

  private schedule(entry: PullRequestWatchEntry, read: PullRequestRead): void {
    entry.readAt = this.timer.now();
    entry.postponed = 0;
    entry.hasFailure = entry.failures > 0 || read.unread.size > 0;
    this.wait(entry, Math.max(this.intervalOf(entry), this.limitedUntil - this.timer.now()));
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
      const wakeAt = Math.max(this.earliestOf(entry), now + Resources.pullRequestSettleDelay, this.limitedUntil);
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
    const usual = PullRequestWatch.usualOf(entry);
    const own = PullRequestWatch.delayOf(usual, entry.failures, this.timer.isFocused());
    if (entry.branch.isBatched)
      return own;
    const shared = usual * this.hourlyRequests() / Resources.pullRequestHourlyRequests;
    return Math.max(own, shared);
  }

  private hourlyRequests(): number {
    return [...this.entries.values()].filter(t => t.holders > 0 && !t.branch.isBatched).map(t => PullRequestWatch.hourlyRequestsOf(t))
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
    void this.readAsync(due);
    if (due.branch.isBatched)
      for (const entry of this.entries.values())
        if (entry.branch.isBatched && !Object.isNull(entry.cancel) && this.timer.now() - entry.readAt >= this.intervalOf(entry) / 2)
          void this.readAsync(entry);
  }

  private static isMissing(entry: PullRequestWatchEntry, number: number | null): boolean {
    const read = entry.read();
    return !Object.isNull(number) && entry.numbers.get(number) === 1 && !Object.isNull(read) && Object.isNull(read.numbered(number));
  }

  private static hourlyRequestsOf(entry: PullRequestWatchEntry): number {
    return PullRequestWatch.requestsOf(entry) * Resources.millisecondsPerHour / PullRequestWatch.usualOf(entry);
  }

  private static requestsOf(entry: PullRequestWatchEntry): number {
    const read = entry.read();
    if (Object.isNull(read))
      return Resources.pullRequestReadRequests;
    return (Object.isNull(read.pullRequest) ? 1 : Resources.pullRequestReadRequests) + read.others.length * Resources.pullRequestNumberRequests;
  }

  private static usualOf(entry: PullRequestWatchEntry): number {
    const read = entry.read();
    if (Object.isNull(read))
      return Resources.pullRequestOpenReadInterval;
    const pullRequest = read.pullRequest;
    return Object.isNull(pullRequest) ? Resources.pullRequestBranchReadInterval
      : PullRequestWatch.settledStates.includes(pullRequest.item.state) ? Resources.pullRequestSettledReadInterval
        : pullRequest.isChecking ? Resources.pullRequestCheckingReadInterval : Resources.pullRequestOpenReadInterval;
  }

  private static delayOf(usual: number, failures: number, focused: boolean): number {
    const backedOff = failures === 0 ? usual : Math.min(usual * 2 ** failures, Resources.pullRequestLongestReadInterval);
    return focused ? backedOff : Math.min(backedOff * Resources.pullRequestUnfocusedFactor, Resources.pullRequestLongestReadInterval);
  }

  private static isExpected(error: unknown): error is Error {
    return error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof HostingProtocolException
      || error instanceof ReviewDecisionMissingException;
  }

  private static limitedUntilOf(error: Error): number | null {
    const details = error instanceof RuntimeRequestException ? error.details : undefined;
    const until: unknown = Object.isUndefined(details) ? undefined : details[HostingNames.rateLimitedUntilDetail];
    return Object.isNumber(until) && Number.isSafeInteger(until) ? until : null;
  }

  private static cancel(entry: PullRequestWatchEntry): void {
    const cancel = entry.cancel;
    entry.cancel = null;
    if (!Object.isNull(cancel))
      cancel();
  }
}
