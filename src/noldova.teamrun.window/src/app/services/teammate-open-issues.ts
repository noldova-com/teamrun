/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { GitHubNames } from "@noldova/git.github.protocol";
import { HostingProtocolException, HostItem, HostItemList, HostReferenceList } from "@noldova/git.hosting.protocol";
import { ErrorCode, EventName, MethodName, ProtocolException, type TeammateIssue, TeammateIssueGiveParams, TeammateIssueList,
  type UnreadCommits } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { TeammateSourceState } from "../enums/teammate-source-state";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import { IssueAddress } from "../models/issue-address";
import { IssueRead } from "../models/issue-read";
import { OpenIssueList } from "../models/open-issue-list";
import { RateLimit } from "../models/rate-limit";
import { SourceFailure } from "../models/source-failure";
import { EngineResync } from "./engine-resync";
import { GitHubAccount } from "./github-account";
import { PullRequestAccess } from "./pull-request-access";
import { PullRequestTimer } from "./pull-request-timer";

export class TeammateOpenIssues {
  private static readonly lists: WeakMap<IWindowPartContext, TeammateOpenIssues> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly timer: IPullRequestTimer;
  private readonly access: PullRequestAccess;
  private readonly holders: Map<string, number> = new Map();
  private readonly releases: readonly (() => void)[];
  private readonly issues: WritableSignal<readonly TeammateIssue[] | null> = signal(null);
  private readonly unread: WritableSignal<SourceFailure | null> = signal(null);
  private readonly unreadCommits: WritableSignal<readonly UnreadCommits[]> = signal([]);
  private readonly answers: WritableSignal<number> = signal(0);
  private reads: Map<string, IssueRead> = new Map();
  private limit: RateLimit = new RateLimit();
  private account: number = 0;
  private readonly given: Map<string, HostItem> = new Map();
  private cancel: (() => void) | null = null;
  private listing: Promise<void> = Promise.resolve();
  private isListing: boolean = false;
  private isListOwed: boolean = false;
  private isReading: boolean = false;
  private isHeld: boolean = false;

  public constructor(context: IWindowPartContext, timer: IPullRequestTimer = new PullRequestTimer()) {
    this.context = context;
    this.timer = timer;
    this.access = new PullRequestAccess(context, () => this.readDue());
    const changed = [EventName.TeammateIssuesChanged, EventName.TeammatePullRequestsChanged, EventName.BranchPushed];
    this.releases = [
      ...changed.map(t => context.onEvent(Resources.formatQualifiedName(t), () => this.list())),
      GitHubAccount.of(context).onSignIn(t => this.onSignIn(t)),
      timer.onShown(() => this.onShown()),
      EngineResync.on(context, () => this.list())
    ];
  }

  public static of(context: IWindowPartContext): TeammateOpenIssues {
    const found = TeammateOpenIssues.lists.get(context);
    if (!Object.isUndefined(found))
      return found;
    const lists = new TeammateOpenIssues(context);
    TeammateOpenIssues.lists.set(context, lists);
    return lists;
  }

  public static release(context: IWindowPartContext): void {
    TeammateOpenIssues.lists.get(context)?.stop();
    TeammateOpenIssues.lists.delete(context);
  }

  public follow(teammateId: string): Signal<OpenIssueList> {
    this.holders.set(teammateId, (this.holders.get(teammateId) ?? 0) + 1);
    if (this.holders.get(teammateId) === 1)
      this.list();
    return computed(() => this.listOf(teammateId));
  }

  public unfollow(teammateId: string): void {
    const holders = (this.holders.get(teammateId) ?? 0) - 1;
    if (holders > 0)
      this.holders.set(teammateId, holders);
    else
      this.holders.delete(teammateId);
    if (this.holders.size === 0)
      this.cancelWait();
  }

  public listOf(teammateId: string, repositories: ReadonlySet<string> | null = null): OpenIssueList {
    const state = this.access.state();
    if (state === TeammateSourceState.Failed)
      return new OpenIssueList([], [new SourceFailure(Resources.accessFailureKey, String(this.access.failure()), () => this.access.readAgain())], false);
    if (state !== TeammateSourceState.Shown)
      return state === TeammateSourceState.Reading ? OpenIssueList.reading : OpenIssueList.none;
    const unread = this.unread();
    const isAsked = (host: string, path: string): boolean => Object.isNull(repositories) || repositories.has(Resources.formatPullRequestRepositoryKey(host, path).toLowerCase());
    const folders = new Set(this.unreadCommits().filter(t => t.teammateId === teammateId && isAsked(t.host, t.path)).map(t => t.folder));
    const failures = [...Object.isNull(unread) ? [] : [unread], ...[...folders]
      .map(t => new SourceFailure(Resources.formatFailureKey(Resources.commitFailureSource, t), Resources.formatCommitsUnread(t), null))];
    const issues = this.issues();
    this.answers();
    if (Object.isNull(issues))
      return new OpenIssueList([], failures, Object.isNull(unread));
    const items: HostItem[] = [];
    let isPending = false;
    for (const issue of issues.filter(t => t.teammateId === teammateId && isAsked(t.host, t.path))) {
      const read = this.reads.get(IssueRead.keyOf(issue));
      if (Object.isUndefined(read) || !read.isKnown && Object.isNull(read.failure)) {
        isPending = true;
        continue;
      }
      if (read.isOpenIssue && !Object.isNull(read.item))
        items.push(read.item);
      if (!Object.isNull(read.failure))
        failures.push(new SourceFailure(Resources.formatFailureKey(Resources.issueFailureSource, read.repository),
          Resources.formatIssuesUnread(read.path, read.failure), () => this.readAgain()));
    }
    return new OpenIssueList(items, failures, isPending);
  }

  public currentOf(teammateId: string | null): HostItem | null {
    this.answers();
    if (this.access.state() !== TeammateSourceState.Shown)
      return null;
    return (this.issues() ?? []).filter(t => t.teammateId === teammateId).toSorted((a, b) => Date.parse(b.newestAt) - Date.parse(a.newestAt))
      .map(t => this.reads.get(IssueRead.keyOf(t))).find(t => t?.isOpenIssue === true)?.item ?? null;
  }

  public get accessState(): Signal<TeammateSourceState> {
    return this.access.state;
  }

  public async findAsync(address: IssueAddress): Promise<HostItem | null> {
    const item = await this.readIssueAsync(address);
    const own = Object.isNull(item) ? null : IssueAddress.parse(item.url);
    return Object.isNull(own) || own.url === address.url ? item : this.readIssueAsync(own);
  }

  public get listed(): readonly TeammateIssue[] {
    return this.issues() ?? [];
  }

  public async giveAsync(address: IssueAddress, teammateId: string, item: HostItem, seen: readonly TeammateIssue[]): Promise<void> {
    await this.decideAsync(address, teammateId, seen.find(t => address.isOf(t))?.teammateId ?? null);
    const key = IssueRead.nameOf(address.host, address.path, address.number);
    this.given.set(key, item);
    await this.listAgainAsync();
    this.given.delete(key);
  }

  public async takeAsync(address: IssueAddress, teammateId: string): Promise<void> {
    await this.decideAsync(address, null, teammateId);
    await this.listAgainAsync();
  }

  public static isConflict(error: unknown): boolean {
    return error instanceof RuntimeRequestException && error.code === ErrorCode.Conflict;
  }

  public static isExpected(error: unknown): error is Error {
    return error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof HostingProtocolException
      || error instanceof ProtocolException;
  }

  public stop(): void {
    this.holders.clear();
    this.cancelWait();
    this.access.stop();
    for (const release of this.releases)
      release();
  }

  private list(): void {
    if (this.isListing)
      this.isListOwed = true;
    else if (this.holders.size > 0)
      this.listing = this.listAsync();
  }

  private async readIssueAsync(address: IssueAddress): Promise<HostItem | null> {
    const answer = await this.context.requestAsync(GitHubNames.readReferenceMethod, address.toReference().toJson());
    return Object.isNull(answer) ? null : HostItem.fromJson(answer);
  }

  private async decideAsync(address: IssueAddress, teammateId: string | null, seenTeammateId: string | null): Promise<void> {
    try {
      await this.context.requestAsync(Resources.formatQualifiedName(MethodName.TeammateIssueGive),
        new TeammateIssueGiveParams(address.url, teammateId, seenTeammateId).toJson());
    }
    catch (error) {
      if (TeammateOpenIssues.isConflict(error))
        await this.listAgainAsync();
      throw error;
    }
  }

  private async listAgainAsync(): Promise<void> {
    while (this.isListing)
      await this.listing;
    this.list();
    await this.listing;
  }

  private async listAsync(): Promise<void> {
    this.isListing = true;
    this.isListOwed = false;
    try {
      const { issues, unreadCommits } = TeammateIssueList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.TeammateIssueList), null));
      const reads = new Map<string, IssueRead>();
      for (const issue of issues) {
        const key = IssueRead.keyOf(issue);
        const read = this.reads.get(key) ?? IssueRead.of(issue);
        read?.nameAgain(issue);
        const item = this.given.get(key);
        if (!Object.isUndefined(item) && !Object.isNull(read)) {
          read.start();
          read.answer(item, this.timer.now() + Resources.pullRequestBranchReadInterval);
        }
        if (!Object.isNull(read))
          reads.set(key, read);
      }
      this.reads = reads;
      this.unread.set(null);
      this.unreadCommits.set(unreadCommits);
      this.issues.set([...reads.values()].map(t => t.issue));
    }
    catch (error) {
      if (!TeammateOpenIssues.isExpected(error))
        throw error;
      const failure = Resources.formatTeammateIssuesUnread(error.message);
      this.context.log(failure);
      this.unread.set(new SourceFailure(Resources.issueFailureSource, failure, () => this.list()));
    }
    finally {
      this.isListing = false;
    }
    if (this.isListOwed)
      this.list();
    else
      this.readDue();
  }

  private readAgain(): void {
    for (const read of this.followed())
      if (!Object.isNull(read.failure))
        read.fail(read.failure, 0);
    this.readDue();
  }

  private onSignIn(isSame: boolean): void {
    if (isSame)
      return;
    this.account++;
    this.limit = new RateLimit();
    this.reads = new Map([...this.reads].map(([key, read]) => [key, read.startOver()]));
    this.answers.update(t => t + 1);
    this.readDue();
  }

  private onShown(): void {
    if (this.isHeld)
      this.readDue();
  }

  private readDue(): void {
    if (this.isReading || this.holders.size === 0 || this.access.state() !== TeammateSourceState.Shown)
      return;
    this.cancelWait();
    const now = this.timer.now();
    const followed = this.followed();
    const next = Math.min(...followed.map(t => t.dueIn(now)));
    this.isHeld = next === 0 && this.timer.isHidden();
    if (this.isHeld || next === Infinity)
      return;
    const delay = Math.max(next, this.limit.until - now);
    if (delay > 0) {
      this.failUnread();
      this.wait(delay);
    }
    else
      void this.readAsync(followed.filter(t => t.dueIn(now) === 0));
  }

  private followed(): readonly IssueRead[] {
    return [...this.reads.values()].filter(t => this.holders.has(t.teammateId));
  }

  private failUnread(): void {
    const { until, failure } = this.limit;
    if (until <= this.timer.now())
      return;
    for (const read of this.followed())
      if (read.dueIn(this.timer.now()) === 0) {
        read.start();
        read.fail(failure, until);
      }
    queueMicrotask(() => this.answers.update(t => t + 1));
  }

  private async readAsync(due: readonly IssueRead[]): Promise<void> {
    this.isReading = true;
    const { account } = this;
    const batched = due.filter(t => t.isBatched);
    const left = due.filter(t => !t.isBatched);
    for (let start = 0; start < batched.length; start += HostReferenceList.maximumReferences)
      left.push(...await this.readTogetherAsync(batched.slice(start, start + HostReferenceList.maximumReferences), account));
    for (const read of left)
      await this.readOneAsync(read, account);
    if (account === this.account)
      await this.settleAsync(due.filter(t => t.isOver));
    this.isReading = false;
    this.answers.update(t => t + 1);
    this.readDue();
  }

  private startWanted(reads: readonly IssueRead[], account: number): readonly IssueRead[] {
    if (account !== this.account || this.timer.isHidden() || this.access.state() !== TeammateSourceState.Shown)
      return [];
    const wanted = reads.filter(t => this.holders.has(t.teammateId));
    const isHeld = this.limit.until > this.timer.now();
    for (const read of wanted) {
      read.start();
      if (isHeld)
        read.fail(this.limit.failure, this.limit.until);
    }
    return isHeld ? [] : wanted;
  }

  private async readTogetherAsync(due: readonly IssueRead[], account: number): Promise<readonly IssueRead[]> {
    const reads = this.startWanted(due, account);
    if (reads.length === 0)
      return [];
    let items: readonly HostItem[];
    try {
      items = HostItemList.fromJson(await this.context.requestAsync(GitHubNames.readReferencesMethod,
        new HostReferenceList(reads.map(t => t.reference)).toJson())).items;
    }
    catch (error) {
      this.failAll(reads, error, account);
      return [];
    }
    if (account !== this.account)
      return [];
    const found = new Map(items.map(t => [t.reference.text.toLowerCase(), t]));
    return reads.filter(t => {
      const item = found.get(t.reference.text.toLowerCase());
      if (!Object.isUndefined(item))
        t.answer(item, this.timer.now() + Resources.pullRequestBranchReadInterval);
      return Object.isUndefined(item);
    });
  }

  private async readOneAsync(read: IssueRead, account: number): Promise<void> {
    if (this.startWanted([read], account).length === 0)
      return;
    try {
      const answer = await this.context.requestAsync(GitHubNames.readReferenceMethod, read.reference.toJson());
      const isSeen = !Object.isNull(answer);
      read.answer(isSeen ? HostItem.fromJson(answer) : null,
        this.timer.now() + (isSeen ? Resources.pullRequestBranchReadInterval : Resources.pullRequestLongestReadInterval));
    }
    catch (error) {
      this.failAll([read], error, account);
    }
  }

  private failAll(reads: readonly IssueRead[], error: unknown, account: number): void {
    if (!TeammateOpenIssues.isExpected(error))
      throw error;
    if (account !== this.account)
      return;
    this.limit.extend(error);
    const dueAt = Math.max(this.timer.now() + Resources.pullRequestBranchReadInterval, this.limit.until);
    for (const read of reads)
      read.fail(error.message, dueAt);
    this.context.log(Resources.formatIssuesUnread([...new Set(reads.map(t => t.path))].join(Resources.issuePathSeparator), error.message));
  }

  private async settleAsync(reads: readonly IssueRead[]): Promise<void> {
    if (reads.length === 0)
      return;
    try {
      await this.context.requestAsync(Resources.formatQualifiedName(MethodName.IssuesSettle), new TeammateIssueList(reads.map(t => t.issue)).toJson());
      for (const read of reads)
        read.isSettled = true;
    }
    catch (error) {
      if (!TeammateOpenIssues.isExpected(error))
        throw error;
      this.context.log(Resources.formatIssuesNotSettled([...new Set(reads.map(t => t.path))].join(Resources.issuePathSeparator), error.message));
    }
  }

  private wait(delay: number): void {
    this.cancel = this.timer.after(delay, () => {
      this.cancel = null;
      this.readDue();
    });
  }

  private cancelWait(): void {
    this.cancel?.();
    this.cancel = null;
  }
}
