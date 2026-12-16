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
import { GitHubNames } from "@noldova/git.github.protocol";
import { BranchPullRequest, BranchQuery, HostingNames, HostingProtocolException, HostSignIn, ReferenceState, SignInState } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import { ReviewDecisionMissingException } from "../exceptions/review-decision-missing.exception";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import { ChatPullRequest } from "../models/chat-pull-request";
import type { PullRequestBranch } from "../models/pull-request-branch";
import { PullRequestRead } from "../models/pull-request-read";
import { PullRequestWatchEntry } from "../models/pull-request-watch-entry";
import { PullRequestTimer } from "./pull-request-timer";

export class PullRequestWatch {
  private static readonly watches: WeakMap<IWindowPartContext, PullRequestWatch> = new WeakMap();
  private static readonly settledStates: readonly ReferenceState[] = [ReferenceState.Merged, ReferenceState.Closed, ReferenceState.ClosedDone,
    ReferenceState.ClosedNotPlanned];

  private readonly context: IWindowPartContext;
  private readonly timer: IPullRequestTimer;
  private readonly entries: Map<string, PullRequestWatchEntry> = new Map();
  private readonly releases: readonly (() => void)[];
  private limitedUntil: number = 0;
  private limitedFailure: string = "";

  public constructor(context: IWindowPartContext, timer: IPullRequestTimer) {
    this.context = context;
    this.timer = timer;
    this.releases = [
      context.onEvent(GitHubNames.signInChangedEvent, t => this.onSignIn(HostSignIn.fromJson(t).state))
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

  public follow(branch: PullRequestBranch): Signal<PullRequestRead | null> {
    let entry = this.entries.get(branch.key);
    if (Object.isUndefined(entry)) {
      entry = new PullRequestWatchEntry(branch);
      this.entries.set(branch.key, entry);
      void this.readAsync(entry);
    }
    entry.holders++;
    return entry.read.asReadonly();
  }

  public unfollow(branch: PullRequestBranch): void {
    const entry = this.entries.get(branch.key);
    if (Object.isUndefined(entry) || --entry.holders > 0)
      return;
    PullRequestWatch.cancel(entry);
    entry.reading++;
    this.entries.delete(branch.key);
  }

  public readAgain(branch: PullRequestBranch): void {
    const entry = this.entries.get(branch.key);
    if (!Object.isUndefined(entry))
      void this.readAsync(entry);
  }

  public readAll(): void {
    for (const entry of this.entries.values())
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

  private onSignIn(state: SignInState): void {
    if (state !== SignInState.Waiting)
      this.readAll();
  }

  private async readAsync(entry: PullRequestWatchEntry): Promise<void> {
    PullRequestWatch.cancel(entry);
    const reading = ++entry.reading;
    if (this.timer.now() < this.limitedUntil) {
      this.holdUntilLimitEnds(entry);
      return;
    }
    const { host, path, branch } = entry.branch;
    let read: PullRequestRead;
    let isLimited = false;
    try {
      const answer = BranchPullRequest.fromJson(await this.context.requestAsync(GitHubNames.readBranchPullRequestMethod,
        new BranchQuery(host, path, branch, null).toJson()));
      read = new PullRequestRead(ChatPullRequest.of(answer));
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
      const previous = entry.read();
      const reason = Resources.formatPullRequestUnread(entry.branch.path, entry.branch.branch, error.message);
      read = new PullRequestRead(Object.isNull(previous) ? null : previous.pullRequest, reason);
    }
    if (isLimited)
      this.holdAll();
    if (reading !== entry.reading)
      return;
    entry.read.set(read);
    this.schedule(entry, read);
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
    const delay = PullRequestWatch.delayOf(read.pullRequest, entry.failures, this.timer.isFocused());
    this.wait(entry, Math.max(delay, this.limitedUntil - this.timer.now()));
  }

  private wait(entry: PullRequestWatchEntry, delay: number): void {
    entry.cancel = this.timer.after(delay, () => {
      entry.cancel = null;
      void this.readAsync(entry);
    });
  }

  private static delayOf(pullRequest: ChatPullRequest | null, failures: number, focused: boolean): number {
    const usual = Object.isNull(pullRequest) ? Resources.pullRequestBranchReadInterval
      : PullRequestWatch.settledStates.includes(pullRequest.item.state) ? Resources.pullRequestSettledReadInterval
        : pullRequest.isChecking ? Resources.pullRequestCheckingReadInterval : Resources.pullRequestOpenReadInterval;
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
