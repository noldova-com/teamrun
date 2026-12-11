/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { GitHubNames } from "@noldova/git.github.protocol";
import { BranchPullRequest, BranchQuery, HostingNames, HostSignIn, ReferenceState, SignInState } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import { HostEventKind } from "../enums/host-event-kind";
import type { IHostEvents } from "../interfaces/i-host-events";
import type { IHostEventsListener } from "../interfaces/i-host-events-listener";
import type { HostEventKey } from "../models/host-event-key";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import { ChatPullRequest } from "../models/chat-pull-request";
import type { PullRequestBranch } from "../models/pull-request-branch";
import { PullRequestRead } from "../models/pull-request-read";
import { PullRequestWatchEntry } from "../models/pull-request-watch-entry";
import { PolledHostEvents } from "./polled-host-events";
import { PullRequestTimer } from "./pull-request-timer";

export class PullRequestWatch implements IHostEventsListener {
  private static readonly watches: WeakMap<IWindowPartContext, PullRequestWatch> = new WeakMap();
  private static readonly settledStates: readonly ReferenceState[] = [ReferenceState.Merged, ReferenceState.Closed, ReferenceState.ClosedDone,
    ReferenceState.ClosedNotPlanned];

  private readonly context: IWindowPartContext;
  private readonly events: IHostEvents;
  private readonly timer: IPullRequestTimer;
  private readonly entries: Map<string, PullRequestWatchEntry> = new Map();
  private readonly releases: readonly (() => void)[];
  private limitedUntil: number = 0;

  public constructor(context: IWindowPartContext, events: IHostEvents, timer: IPullRequestTimer) {
    this.context = context;
    this.events = events;
    this.timer = timer;
    this.releases = [
      context.onEvent(GitHubNames.signInChangedEvent, t => this.onSignIn(HostSignIn.fromJson(t).state))
    ];
  }

  public static of(context: IWindowPartContext): PullRequestWatch {
    const found = PullRequestWatch.watches.get(context);
    if (!Object.isUndefined(found))
      return found;
    const watch = new PullRequestWatch(context, new PolledHostEvents(), new PullRequestTimer());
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
      if (!this.isWatched(branch))
        this.events.watch(branch.host, branch.path, this);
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
    if (!this.isWatched(branch))
      this.events.unwatch(branch.host, branch.path, this);
  }

  public readAll(): void {
    for (const entry of this.entries.values())
      void this.readAsync(entry);
  }

  public noticed(key: HostEventKey): void {
    for (const entry of this.entries.values())
      if (entry.branch.host === key.host && entry.branch.path === key.path && PullRequestWatch.isNoticed(entry, key))
        void this.readAsync(entry, true);
  }

  public reconnected(host: string): void {
    for (const entry of this.entries.values())
      if (entry.branch.host === host)
        void this.readAsync(entry, true);
  }

  public stop(): void {
    for (const release of this.releases)
      release();
    const repositories = new Map<string, PullRequestBranch>();
    for (const entry of this.entries.values()) {
      PullRequestWatch.cancel(entry);
      entry.reading++;
      repositories.set(entry.branch.repository, entry.branch);
    }
    this.entries.clear();
    for (const branch of repositories.values())
      this.events.unwatch(branch.host, branch.path, this);
  }

  private onSignIn(state: SignInState): void {
    if (state !== SignInState.Waiting)
      this.readAll();
  }

  private isWatched(branch: PullRequestBranch): boolean {
    for (const entry of this.entries.values())
      if (entry.branch.repository === branch.repository)
        return true;
    return false;
  }

  private async readAsync(entry: PullRequestWatchEntry, isFresh: boolean = false): Promise<void> {
    PullRequestWatch.cancel(entry);
    const reading = ++entry.reading;
    const { host, path, branch } = entry.branch;
    let read: PullRequestRead;
    try {
      const answer = BranchPullRequest.fromJson(await this.context.requestAsync(GitHubNames.readBranchPullRequestMethod,
        new BranchQuery(host, path, branch, null, isFresh).toJson()));
      read = new PullRequestRead(ChatPullRequest.of(answer));
      entry.failures = 0;
    }
    catch (error) {
      const until = PullRequestWatch.limitedUntilOf(error);
      if (!Object.isNull(until))
        this.limitedUntil = Math.max(this.limitedUntil, until);
      entry.failures++;
      const previous = entry.read();
      read = new PullRequestRead(Object.isNull(previous) ? null : previous.pullRequest, error instanceof Error ? error.message : String(error));
    }
    if (reading !== entry.reading)
      return;
    entry.read.set(read);
    this.schedule(entry, read);
  }

  private schedule(entry: PullRequestWatchEntry, read: PullRequestRead): void {
    const delay = PullRequestWatch.delayOf(read.pullRequest, this.events.covers(entry.branch.host, entry.branch.path), entry.failures, this.timer.isFocused());
    const wait = Math.max(delay, this.limitedUntil - this.timer.now());
    entry.cancel = this.timer.after(wait, () => {
      entry.cancel = null;
      void this.readAsync(entry);
    });
  }

  private static delayOf(pullRequest: ChatPullRequest | null, covered: boolean, failures: number, focused: boolean): number {
    const usual = covered ? Resources.pullRequestSafetyReadInterval
      : Object.isNull(pullRequest) ? Resources.pullRequestBranchReadInterval
        : PullRequestWatch.settledStates.includes(pullRequest.item.state) ? Resources.pullRequestSettledReadInterval
          : pullRequest.isChecking ? Resources.pullRequestCheckingReadInterval : Resources.pullRequestOpenReadInterval;
    const backedOff = failures === 0 ? usual : Math.min(usual * 2 ** failures, Resources.pullRequestLongestReadInterval);
    return focused ? backedOff : Math.min(backedOff * Resources.pullRequestUnfocusedFactor, Resources.pullRequestLongestReadInterval);
  }

  private static limitedUntilOf(error: unknown): number | null {
    const details = error instanceof RuntimeRequestException ? error.details : undefined;
    const until: unknown = Object.isUndefined(details) ? undefined : details[HostingNames.rateLimitedUntilDetail];
    return Object.isNumber(until) && Number.isSafeInteger(until) ? until : null;
  }

  private static isNoticed(entry: PullRequestWatchEntry, key: HostEventKey): boolean {
    const read = entry.read();
    const pullRequest = Object.isNull(read) ? null : read.pullRequest;
    if (Object.isNull(pullRequest))
      return true;
    if (key.kind === HostEventKind.Push)
      return false;
    const changes = pullRequest.item.changes;
    return (Object.isNull(key.pullRequest) || key.pullRequest === pullRequest.item.reference.number)
      && (key.kind === HostEventKind.PullRequest || Object.isNull(key.commit) || Object.isNull(changes) || key.commit === changes.headCommit);
  }

  private static cancel(entry: PullRequestWatchEntry): void {
    const cancel = entry.cancel;
    entry.cancel = null;
    if (!Object.isNull(cancel))
      cancel();
  }
}
