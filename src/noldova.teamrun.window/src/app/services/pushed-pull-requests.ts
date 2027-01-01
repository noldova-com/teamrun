/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { GitHubNames } from "@noldova/git.github.protocol";
import { BranchPullRequest, BranchQuery, HostingProtocolException, HostPullRequest, HostPullRequestCommitIds, type HostPullRequestHead, HostPullRequestHeads,
  HostRepositoryOrigin, PullRequestHeadsQuery, ReferenceState, RepositoryQuery } from "@noldova/git.hosting.protocol";
import { EventName, Message, MethodName, ProtocolException, type PullRequestCommits, PullRequestsMatch, PullRequestsMatchParams, PullRequestTextParams,
  PushedRepository, PushedRepositoryList } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import { KnownCommits } from "../models/known-commits";
import { OpenPullRequest } from "../models/open-pull-request";
import { PushedRepositoryReads } from "../models/pushed-repository-reads";
import { RateLimit } from "../models/rate-limit";
import { TextTry } from "../models/text-try";
import { EngineResync } from "./engine-resync";
import { GitHubAccount } from "./github-account";
import { PullRequestEnds } from "./pull-request-ends";
import { PullRequestTimer } from "./pull-request-timer";

export class PushedPullRequests {
  private static readonly lists: WeakMap<IWindowPartContext, PushedPullRequests> = new WeakMap();
  private static readonly openStates: readonly ReferenceState[] = [ReferenceState.Open, ReferenceState.Draft];

  private readonly context: IWindowPartContext;
  private readonly timer: IPullRequestTimer;
  private readonly ends: PullRequestEnds;
  private readonly repositories: Map<string, PushedRepositoryReads> = new Map();
  private readonly releases: readonly (() => void)[];
  private readonly listeners: Set<() => void> = new Set();
  private readonly keepers: Set<(repository: PushedRepository) => boolean> = new Set();
  private limit: RateLimit = new RateLimit();
  private pushes: number = 0;
  private listing: number = 0;
  private tries: number = 0;
  private isReadOwed: boolean = false;
  private isStopped: boolean = false;

  public constructor(context: IWindowPartContext, timer: IPullRequestTimer = new PullRequestTimer()) {
    this.context = context;
    this.timer = timer;
    this.ends = new PullRequestEnds(context, timer);
    this.releases = [
      context.onEvent(Resources.formatQualifiedName(EventName.BranchPushed), t => this.onPushed(PushedRepository.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.PullRequestCreated), t => this.onOpened(PushedRepository.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.PullRequestReopened), t => this.onOpened(PushedRepository.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.StateInvalidated), () => void this.onStateAsync()),
      context.onEvent(Resources.formatQualifiedName(EventName.MessageUpdated), t => this.onMessage(Message.fromJson(t))),
      GitHubAccount.of(context).onSignIn(t => this.onSignIn(t)),
      context.onDependencyChanged(t => this.onDependency(t)),
      timer.onShown(() => this.onShown()),
      EngineResync.on(context, () => void this.startAsync())
    ];
  }

  public static of(context: IWindowPartContext): PushedPullRequests {
    const found = PushedPullRequests.lists.get(context);
    if (!Object.isUndefined(found))
      return found;
    const lists = new PushedPullRequests(context);
    PushedPullRequests.lists.set(context, lists);
    return lists;
  }

  public static release(context: IWindowPartContext): void {
    PushedPullRequests.lists.get(context)?.stop();
    PushedPullRequests.lists.delete(context);
  }

  public onRead(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public keepWhile(isKept: (repository: PushedRepository) => boolean): () => void {
    this.keepers.add(isKept);
    return () => this.keepers.delete(isKept);
  }

  public readsOf(repository: PushedRepository): PushedRepositoryReads {
    const known = this.repositories.get(PushedPullRequests.keyOf(repository));
    if (!Object.isUndefined(known))
      return known;
    this.onPushed(repository);
    return this.entryOf(repository);
  }

  public readAgain(repository: PushedRepository): void {
    const entry = this.entryOf(repository);
    PushedPullRequests.retryTexts(entry);
    this.readNow(entry);
  }

  public expect(repository: PushedRepository, number: number, recordedAt: number): void {
    const entry = this.readsOf(repository);
    if (entry.open?.has(number) !== true && recordedAt >= entry.readAt)
      this.readNow(entry);
  }

  public async startAsync(): Promise<void> {
    if (!this.context.isDependencyActive(GitHubNames.moduleId))
      return;
    this.isReadOwed = true;
    await this.listAsync();
  }

  public stop(): void {
    this.isStopped = true;
    this.listing++;
    this.listeners.clear();
    for (const release of this.releases)
      release();
    for (const entry of this.repositories.values())
      PushedPullRequests.forget(entry);
    this.repositories.clear();
  }

  private async listAsync(): Promise<void> {
    const listing = ++this.listing;
    const pushes = this.pushes;
    try {
      const list = PushedRepositoryList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PushedRepositoryList), null));
      if (listing !== this.listing)
        return;
      const listed = new Set(list.repositories.map(t => this.entryOf(t)));
      for (const [key, entry] of this.repositories)
        if (!listed.has(entry) && entry.push <= pushes && entry.forks.size === 0 && ![...this.keepers].some(t => t(entry.repository))) {
          PushedPullRequests.forget(entry);
          this.repositories.delete(key);
        }
      if (this.isReadOwed) {
        this.isReadOwed = false;
        this.readAll();
      }
    }
    catch (error) {
      if (!PushedPullRequests.isExpected(error))
        throw error;
      this.context.log(Resources.formatPushedRepositoriesUnread(error.message));
    }
  }

  private onPushed(repository: PushedRepository): void {
    const entry = this.entryOf(repository);
    entry.push = ++this.pushes;
    this.readNow(entry);
    if (!Object.isNull(entry.original))
      this.readNow(entry.original);
  }

  private onOpened(repository: PushedRepository): void {
    const entry = this.entryOf(repository);
    entry.push = ++this.pushes;
    entry.isReopened = true;
    if (!entry.isReading && Object.isNull(entry.cancel))
      this.wait(entry, Resources.pullRequestLongestReadInterval);
  }

  private async onStateAsync(): Promise<void> {
    if (this.isReadOwed || this.repositories.size > 0)
      await this.listAsync();
  }

  private onMessage(message: Message): void {
    if (Object.isNull(message.endedAt))
      return;
    for (const entry of this.repositories.values()) {
      const dueAt = Math.max(this.timer.now(), entry.readAt + PushedPullRequests.intervalOf(entry));
      if (entry.isReading || !Object.isNull(entry.cancel) && (entry.dueAt <= dueAt || !Object.isNull(entry.failure)))
        continue;
      PushedPullRequests.cancel(entry);
      this.wait(entry, dueAt - this.timer.now());
    }
  }

  private onSignIn(isSame: boolean): void {
    if (!isSame)
      this.startOver();
    this.readAll();
  }

  private startOver(): void {
    this.limit = new RateLimit();
    for (const [key, entry] of [...this.repositories]) {
      PushedPullRequests.forget(entry);
      const next = new PushedRepositoryReads(entry.repository);
      next.push = entry.push;
      this.repositories.set(key, next);
    }
    this.tell();
  }

  private tell(): void {
    for (const listener of this.listeners)
      listener();
  }

  private onShown(): void {
    for (const entry of this.repositories.values())
      if (entry.isHeld)
        this.readNow(entry);
  }

  private onDependency(moduleId: string): void {
    if (moduleId === GitHubNames.moduleId)
      void this.startAsync();
  }

  private readAll(): void {
    for (const entry of this.repositories.values()) {
      entry.commits = new Map();
      PushedPullRequests.retryTexts(entry);
      this.readNow(entry);
    }
  }

  private entryOf(repository: PushedRepository): PushedRepositoryReads {
    const key = PushedPullRequests.keyOf(repository);
    const entry = this.repositories.get(key) ?? new PushedRepositoryReads(repository);
    this.repositories.set(key, entry);
    return entry;
  }

  private readNow(entry: PushedRepositoryReads): void {
    if (this.isStopped || !this.context.isDependencyActive(GitHubNames.moduleId))
      return;
    if (entry.isReading) {
      entry.isOwed = true;
      return;
    }
    PushedPullRequests.cancel(entry);
    entry.isHeld = this.timer.isHidden();
    if (entry.isHeld)
      return;
    const held = this.limit.until - this.timer.now();
    if (held > 0)
      this.holdUntilLimitEnds(entry, held);
    else
      void this.readAsync(entry);
  }

  private holdUntilLimitEnds(entry: PushedRepositoryReads, delay: number): void {
    if (Object.isNull(entry.open) && Object.isNull(entry.failure)) {
      entry.failure = Resources.formatPushedPullRequestsUnread(entry.repository.path, this.limit.failure);
      queueMicrotask(() => this.tell());
    }
    this.wait(entry, delay);
  }

  private async readAsync(entry: PushedRepositoryReads): Promise<void> {
    entry.isReading = true;
    entry.isOwed = false;
    entry.readAt = this.timer.now();
    const limit = this.limit;
    let retry: number | null = null;
    try {
      await this.matchAsync(entry);
      entry.failures = 0;
    }
    catch (error) {
      if (!PushedPullRequests.isExpected(error))
        throw error;
      entry.failures++;
      entry.failure = Resources.formatPushedPullRequestsUnread(entry.repository.path, error.message);
      this.context.log(entry.failure);
      limit.extend(error);
      const now = this.timer.now();
      retry = Math.max(Math.min(PushedPullRequests.delayAfter(entry.failures), ...[...entry.textDeadlines].filter(t => t > now).map(t => t - now)),
        Resources.pullRequestCheckingReadInterval, limit.until - now);
    }
    finally {
      entry.isReading = false;
    }
    if (entry.isForgotten)
      return;
    this.tell();
    if (!Object.isNull(retry))
      this.wait(entry, retry);
    else if (entry.isOwed)
      this.readNow(entry);
    else if (entry.isOriginPutOff || entry.isReopened || !Object.isNull(entry.endRetryAt) || !Object.isNull(entry.open) && entry.open.size > 0)
      this.wait(entry, this.untilNextRead(entry));
  }

  private untilNextRead(entry: PushedRepositoryReads): number {
    const now = this.timer.now();
    const times = [...Object.isNull(entry.endRetryAt) ? [] : [entry.endRetryAt], ...entry.textDeadlines,
      ...[...entry.unreadTexts.values()].map(t => PushedPullRequests.retryAt(entry, t))];
    return Math.max(Math.min(entry.isOriginPutOff ? 0 : Resources.pullRequestLongestReadInterval, ...times.map(t => t - now)),
      Resources.pullRequestCheckingReadInterval, this.limit.until - now);
  }

  private async matchAsync(entry: PushedRepositoryReads): Promise<void> {
    const repository = entry.repository;
    const { host, path } = repository;
    const rows: HostPullRequestHead[] = [];
    let page = 0;
    let listed: HostPullRequestHeads;
    entry.isOriginPutOff = false;
    do {
      listed = HostPullRequestHeads.fromJson(await this.context.requestAsync(GitHubNames.readPullRequestHeadsMethod,
        new PullRequestHeadsQuery(host, path, ++page).toJson()));
      if (entry.isForgotten)
        return;
      if (!listed.isSignedIn || !listed.isVisible) {
        entry.open = null;
        entry.found.clear();
        entry.unreadTexts.clear();
        entry.textFailure = null;
        entry.endRetryAt = null;
        entry.failure = listed.isSignedIn ? Resources.formatRepositoryUnseen(path) : Resources.formatRepositorySignedOut(path);
        return;
      }
      rows.push(...listed.rows);
      await this.ends.tellOpenAsync(repository, listed.rows.map(t => t.reference.number));
      if (entry.isForgotten)
        return;
    } while (listed.hasMore && page < Resources.pullRequestHeadPages);
    entry.isLarge = page > 1;
    entry.isWhole = !listed.hasMore;
    this.passTextDeadlines(entry);
    entry.open = new Set([...rows.map(t => t.reference.number), ...entry.found.values()]);
    entry.commitReads = 0;
    entry.unreadTexts.clear();
    const opened = rows.flatMap(t => Object.isNull(t.headCommit) ? [] : [new OpenPullRequest(t.reference, t.headBranch, t.url, t.headCommit)]);
    await this.matchPushesAsync(entry, entry, String.empty, opened, listed.hasMore);
    for (const [fork, prefix] of [...entry.forks])
      await this.matchPushesAsync(entry, fork, prefix, opened, listed.hasMore);
    if (entry.isForgotten)
      return;
    if (!listed.hasMore)
      entry.found.clear();
    entry.open = new Set([...rows.map(t => t.reference.number), ...entry.found.values()]);
    entry.failure = null;
    await this.readLeftAsync(entry, entry.open);
    if (entry.isForgotten)
      return;
    await this.readTextsAsync(entry);
    if (!entry.isForgotten)
      await this.findOriginalAsync(entry);
  }

  private async readLeftAsync(entry: PushedRepositoryReads, open: ReadonlySet<number>): Promise<void> {
    entry.isReopened = false;
    const { failure, nextAt } = await this.ends.readLeftAsync(entry.repository, open, entry.isWhole, this.limit);
    entry.endFailures = Object.isNull(failure) ? 0 : entry.endFailures + 1;
    const now = this.timer.now();
    const times = [...Object.isNull(nextAt) ? [] : [nextAt], ...Object.isNull(failure) ? [] : [now + PushedPullRequests.delayAfter(entry.endFailures)]];
    entry.endRetryAt = times.length === 0 ? null : Math.min(...times);
    if (!Object.isNull(failure))
      this.context.log(Resources.formatPullRequestEndsUnread(entry.repository.path, failure));
  }

  private passTextDeadlines(entry: PushedRepositoryReads): void {
    const now = this.timer.now();
    for (const deadline of entry.textDeadlines)
      if (deadline <= now)
        entry.textDeadlines.delete(deadline);
    if (Object.isNull(entry.open))
      entry.textDeadlines.add(now + Resources.pullRequestLongestReadInterval);
  }

  private async matchPushesAsync(entry: PushedRepositoryReads, pushed: PushedRepositoryReads, prefix: string, opened: readonly OpenPullRequest[],
    hasMore: boolean): Promise<void> {
    if (entry.isForgotten)
      return;
    const { host, path } = entry.repository;
    const left = await this.sendAsync(entry, pushed, opened.filter(t => t.branch.startsWith(prefix)));
    for (const branch of hasMore ? left.unmatchedBranches : []) {
      if (entry.isForgotten)
        return;
      const head = `${prefix}${branch}`;
      const item = BranchPullRequest.fromJson(await this.context.requestAsync(GitHubNames.readBranchPullRequestMethod,
        new BranchQuery(host, path, head, null).toJson())).pullRequest;
      entry.found.delete(head);
      if (!Object.isNull(item) && !Object.isNull(item.changes) && PushedPullRequests.openStates.includes(item.state)) {
        entry.found.set(head, item.reference.number);
        await this.ends.tellOpenAsync(entry.repository, [item.reference.number]);
        const found = new OpenPullRequest(item.reference, head, item.url, item.changes.headCommit);
        const match = await this.sendAsync(entry, pushed, [found]);
        if (match.undecided.includes(found.url) && PushedPullRequests.isOutOfReads(entry, found))
          break;
      }
      entry.askedBranches.set(pushed.repository.path, branch);
    }
  }

  private async findOriginalAsync(entry: PushedRepositoryReads): Promise<void> {
    if (entry.isOriginKnown)
      return;
    entry.isOriginPutOff = this.timer.isHidden() || this.limit.until > this.timer.now();
    if (entry.isOriginPutOff)
      return;
    const { host, path } = entry.repository;
    const origin = HostRepositoryOrigin.fromJson(await this.context.requestAsync(GitHubNames.readRepositoryOriginMethod,
      new RepositoryQuery(host, path).toJson()));
    if (entry.isForgotten || Object.isNull(origin.path))
      return;
    entry.isOriginKnown = true;
    if (Object.isNull(origin.originalPath))
      return;
    entry.original = this.entryOf(new PushedRepository(host, origin.originalPath));
    entry.original.forks.set(entry, Resources.formatForkBranchPrefix(origin.path));
    this.readNow(entry.original);
  }

  private async sendAsync(entry: PushedRepositoryReads, pushed: PushedRepositoryReads, opened: readonly OpenPullRequest[]): Promise<PullRequestsMatch> {
    const match = await this.sendCommitsAsync(entry, pushed, opened.map(t => t.last));
    const { commits } = entry;
    const whole: PullRequestCommits[] = [];
    for (const pullRequest of opened.filter(t => match.undecided.includes(t.url))) {
      let known = commits.get(pullRequest.url);
      if (known?.headCommit !== pullRequest.headCommit) {
        if (entry.isForgotten || PushedPullRequests.isOutOfReads(entry, pullRequest))
          continue;
        entry.commitReads++;
        known = new KnownCommits(pullRequest.headCommit, HostPullRequestCommitIds.fromJson(await this.context.requestAsync(
          GitHubNames.readPullRequestCommitIdsMethod, pullRequest.reference.toJson())));
        if (!known.commits.isKnown || known.commits.ids.includes(pullRequest.headCommit))
          commits.set(pullRequest.url, known);
      }
      if (known.commits.ids.includes(pullRequest.headCommit))
        whole.push(pullRequest.wholeOf(known.commits.ids));
    }
    const { unreadTexts } = whole.length > 0 ? await this.sendCommitsAsync(entry, pushed, whole) : match;
    const unread = new Set([...match.unreadTexts, ...unreadTexts]);
    for (const pullRequest of opened.filter(t => unread.has(t.url)))
      entry.unreadTexts.set(pullRequest.url, pullRequest);
    return match;
  }

  private async readTextsAsync(entry: PushedRepositoryReads): Promise<void> {
    const { path } = entry.repository;
    const limit = this.limit;
    const { size } = entry.unreadTexts;
    const due = [...entry.unreadTexts.values()].filter(t => PushedPullRequests.retryAt(entry, t) <= this.timer.now())
      .sort((a, b) => PushedPullRequests.orderOf(entry, a) - PushedPullRequests.orderOf(entry, b));
    for (const pullRequest of due.slice(0, Resources.pullRequestCommitReads)) {
      if (this.timer.isHidden() || limit.until > this.timer.now())
        break;
      try {
        await this.sendTextAsync(entry, pullRequest);
      }
      catch (error) {
        if (!PushedPullRequests.isExpected(error))
          throw error;
        limit.extend(error);
        const failures = (PushedPullRequests.lastTry(entry, pullRequest)?.failures ?? 0) + 1;
        entry.textTries.set(pullRequest.url, new TextTry(pullRequest.headCommit, ++this.tries, failures, error.message,
          this.timer.now() + PushedPullRequests.delayAfter(failures)));
        this.context.log(Resources.formatPullRequestTextUnread(pullRequest.url, error.message));
      }
      if (entry.isForgotten)
        return;
    }
    const left = entry.unreadTexts.size;
    if (left < size)
      entry.textDeadlines.add(this.timer.now() + Resources.pullRequestLongestReadInterval);
    const failure = [...entry.unreadTexts.values()].map(t => PushedPullRequests.lastTry(entry, t)?.failure).find(t => !Object.isNullOrUndefined(t));
    entry.textFailure = !Object.isUndefined(failure) ? Resources.formatPullRequestTextsUnread(path, failure)
      : left > 0 ? Resources.formatPullRequestTextsLeft(path, left) : null;
  }

  private async sendTextAsync(entry: PushedRepositoryReads, pullRequest: OpenPullRequest): Promise<void> {
    const { host, path } = entry.repository;
    const { item, description } = HostPullRequest.fromJson(await this.context.requestAsync(GitHubNames.readPullRequestMethod, pullRequest.reference.toJson()));
    if (entry.isForgotten)
      return;
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PullRequestTextSave), new PullRequestTextParams(host, path, pullRequest.url,
      pullRequest.headCommit, `${item.title}${Resources.lineSeparator}${description}`).toJson());
    entry.unreadTexts.delete(pullRequest.url);
    entry.textTries.set(pullRequest.url, new TextTry(pullRequest.headCommit, ++this.tries));
  }

  private async sendCommitsAsync(entry: PushedRepositoryReads, pushed: PushedRepositoryReads,
    pullRequests: readonly PullRequestCommits[]): Promise<PullRequestsMatch> {
    const { host, path } = entry.repository;
    const pushedPath = pushed.repository.path;
    return PullRequestsMatch.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PullRequestsMatch),
      new PullRequestsMatchParams(host, path, pullRequests, entry.askedBranches.get(pushedPath) ?? null, pushed === entry ? null : pushedPath).toJson()));
  }

  private wait(entry: PushedRepositoryReads, delay: number): void {
    entry.dueAt = this.timer.now() + delay;
    entry.cancel = this.timer.after(delay, () => {
      entry.cancel = null;
      this.readNow(entry);
    });
  }

  private static orderOf(entry: PushedRepositoryReads, pullRequest: OpenPullRequest): number {
    return PushedPullRequests.lastTry(entry, pullRequest)?.order ?? 0;
  }

  private static retryAt(entry: PushedRepositoryReads, pullRequest: OpenPullRequest): number {
    return PushedPullRequests.lastTry(entry, pullRequest)?.retryAt ?? 0;
  }

  private static lastTry(entry: PushedRepositoryReads, pullRequest: OpenPullRequest): TextTry | undefined {
    const last = entry.textTries.get(pullRequest.url);
    return last?.headCommit === pullRequest.headCommit ? last : undefined;
  }

  private static retryTexts(entry: PushedRepositoryReads): void {
    for (const [url, last] of entry.textTries)
      entry.textTries.set(url, last.retryNow());
  }

  private static delayAfter(failures: number): number {
    return Math.min(Resources.pullRequestCheckingReadInterval * 2 ** failures, Resources.pullRequestLongestReadInterval);
  }

  private static isOutOfReads(entry: PushedRepositoryReads, pullRequest: OpenPullRequest): boolean {
    return entry.commitReads === Resources.pullRequestCommitReads && entry.commits.get(pullRequest.url)?.headCommit !== pullRequest.headCommit;
  }

  private static keyOf(repository: PushedRepository): string {
    return JSON.stringify([repository.host, repository.path]);
  }

  private static intervalOf(entry: PushedRepositoryReads): number {
    return entry.isLarge ? Resources.pullRequestLongestReadInterval : Resources.pullRequestBranchReadInterval;
  }

  private static isExpected(error: unknown): error is Error {
    return error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof HostingProtocolException
      || error instanceof ProtocolException;
  }

  private static forget(entry: PushedRepositoryReads): void {
    entry.isForgotten = true;
    entry.original?.forks.delete(entry);
    PushedPullRequests.cancel(entry);
  }

  private static cancel(entry: PushedRepositoryReads): void {
    const cancel = entry.cancel;
    entry.cancel = null;
    cancel?.();
  }
}
