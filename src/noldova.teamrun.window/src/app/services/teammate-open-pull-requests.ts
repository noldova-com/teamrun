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
import { ReferenceState } from "@noldova/git.hosting.protocol";
import { EventName, MethodName, ProtocolException, PushedRepository, TeammateIdParams, type TeammatePullRequest,
  TeammatePullRequestList } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { TeammateSourceState } from "../enums/teammate-source-state";
import type { ChatPullRequest } from "../models/chat-pull-request";
import { FollowedPullRequest } from "../models/followed-pull-request";
import { NumberedPullRequest } from "../models/numbered-pull-request";
import { OpenPullRequestList } from "../models/open-pull-request-list";
import { PullRequestBranch } from "../models/pull-request-branch";
import type { PushedRepositoryReads } from "../models/pushed-repository-reads";
import { TeammateRecordEntry } from "../models/teammate-record-entry";
import { EngineResync } from "./engine-resync";
import { PullRequestAccess } from "./pull-request-access";
import { PullRequestWatch } from "./pull-request-watch";
import { PushedPullRequests } from "./pushed-pull-requests";

export class TeammateOpenPullRequests {
  private static readonly lists: WeakMap<IWindowPartContext, TeammateOpenPullRequests> = new WeakMap();
  private static readonly openStates: readonly ReferenceState[] = [ReferenceState.Open, ReferenceState.Draft];

  private readonly context: IWindowPartContext;
  private readonly pushed: PushedPullRequests;
  private readonly watch: PullRequestWatch;
  private readonly access: PullRequestAccess;
  private readonly entries: Map<string, TeammateRecordEntry> = new Map();
  private readonly repositoryReads: WritableSignal<number> = signal(0);
  private readonly releases: readonly (() => void)[];

  public constructor(context: IWindowPartContext, pushed: PushedPullRequests, watch: PullRequestWatch) {
    this.context = context;
    this.pushed = pushed;
    this.watch = watch;
    this.access = new PullRequestAccess(context);
    this.releases = [
      context.onEvent(Resources.formatQualifiedName(EventName.TeammatePullRequestsChanged), () => this.readAll()),
      EngineResync.on(context, () => this.readAll()),
      pushed.onRead(() => this.onRepositoryRead())
    ];
  }

  public static of(context: IWindowPartContext): TeammateOpenPullRequests {
    const found = TeammateOpenPullRequests.lists.get(context);
    if (!Object.isUndefined(found))
      return found;
    const lists = new TeammateOpenPullRequests(context, PushedPullRequests.of(context), PullRequestWatch.of(context));
    TeammateOpenPullRequests.lists.set(context, lists);
    return lists;
  }

  public static release(context: IWindowPartContext): void {
    TeammateOpenPullRequests.lists.get(context)?.stop();
    TeammateOpenPullRequests.lists.delete(context);
  }

  public follow(teammateId: string): Signal<OpenPullRequestList> {
    const known = this.entries.get(teammateId);
    const entry = known ?? new TeammateRecordEntry(teammateId);
    entry.holders++;
    if (Object.isUndefined(known)) {
      this.entries.set(teammateId, entry);
      void this.readAsync(entry);
    }
    return computed(() => this.listOf(entry));
  }

  public unfollow(teammateId: string): void {
    const entry = this.entries.get(teammateId);
    if (Object.isUndefined(entry) || --entry.holders > 0)
      return;
    this.drop(entry);
  }

  public readRecent(teammateId: string): void {
    for (const { branch } of this.entries.get(teammateId)?.followed() ?? [])
      this.watch.readRecent(branch);
  }

  public stop(): void {
    this.access.stop();
    for (const release of this.releases)
      release();
    for (const entry of [...this.entries.values()])
      this.drop(entry);
  }

  private drop(entry: TeammateRecordEntry): void {
    entry.reading++;
    this.entries.delete(entry.teammateId);
    for (const followed of entry.followed())
      this.watch.unfollow(followed.branch, followed.head.number);
    entry.followed.set([]);
  }

  private readAll(): void {
    for (const entry of this.entries.values())
      void this.readAsync(entry);
  }

  private onRepositoryRead(): void {
    for (const entry of this.entries.values())
      this.followOpen(entry);
    this.repositoryReads.update(t => t + 1);
  }

  private async readAsync(entry: TeammateRecordEntry): Promise<void> {
    const reading = ++entry.reading;
    let record: TeammatePullRequestList | null = null;
    let failure: string | null = null;
    try {
      record = TeammatePullRequestList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.TeammatePullRequestList),
        new TeammateIdParams(entry.teammateId).toJson()));
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof ProtocolException))
        throw error;
      failure = Resources.formatTeammatePullRequestsUnread(error.message);
      this.context.log(failure);
    }
    if (reading !== entry.reading)
      return;
    entry.failure.set(failure);
    if (Object.isNull(record))
      return;
    entry.record.set(record);
    for (const repository of record.repositories)
      this.pushed.readsOf(repository);
    for (const pullRequest of record.pullRequests)
      this.pushed.expect(new PushedRepository(pullRequest.host, pullRequest.path), pullRequest.head.number, Date.parse(pullRequest.createdAt));
    this.followOpen(entry);
  }

  private followOpen(entry: TeammateRecordEntry): void {
    const record = entry.record();
    if (Object.isNull(record))
      return;
    const previous = entry.followed();
    entry.followed.set(record.pullRequests.filter(t => this.repositoryOf(t).open?.has(t.head.number) === true).map(t => {
      const branch = new PullRequestBranch(t.host, t.path, t.head.branch);
      return new FollowedPullRequest(t.head, branch, this.watch.follow(branch, t.head.number));
    }));
    for (const followed of previous)
      this.watch.unfollow(followed.branch, followed.head.number);
  }

  private repositoryOf(pullRequest: TeammatePullRequest): PushedRepositoryReads {
    return this.pushed.readsOf(new PushedRepository(pullRequest.host, pullRequest.path));
  }

  private listOf(entry: TeammateRecordEntry): OpenPullRequestList {
    const record = entry.record();
    const unread = entry.failure();
    if (Object.isNull(record))
      return Object.isNull(unread) ? OpenPullRequestList.reading : new OpenPullRequestList(TeammateSourceState.Failed, [], [], [unread]);
    if (record.pullRequests.length === 0 && record.repositories.length === 0 && record.unreadFolders.length === 0)
      return Object.isNull(unread) ? OpenPullRequestList.none : new OpenPullRequestList(TeammateSourceState.Failed, [], [], [unread]);
    const state = this.access.state();
    if (state !== TeammateSourceState.Shown)
      return new OpenPullRequestList(state, [], [], this.accessFailures(state));
    this.repositoryReads();
    return this.shownOf(record, entry.followed(), Object.isNull(unread) ? [] : [unread]);
  }

  private accessFailures(state: TeammateSourceState): readonly string[] {
    const failure = state === TeammateSourceState.SignedOut ? Resources.teammateGitHubSignedOut : this.access.failure();
    return Object.isNull(failure) ? [] : [failure];
  }

  private shownOf(record: TeammatePullRequestList, followed: readonly FollowedPullRequest[], unread: readonly string[]): OpenPullRequestList {
    const failures = [...unread, ...record.unreadFolders.map(t => Resources.formatPushLogUnread(t))];
    const items: ChatPullRequest[] = [];
    const numbered: NumberedPullRequest[] = [];
    let isPending = false;
    const repositories = [...record.repositories.map(t => this.pushed.readsOf(t)), ...record.pullRequests.map(t => this.repositoryOf(t))];
    for (const reads of new Set(repositories)) {
      if (!Object.isNull(reads.failure))
        failures.push(reads.failure);
      else if (Object.isNull(reads.open))
        isPending = true;
    }
    for (const { head, branch, read } of followed) {
      const answer = read();
      if (Object.isNull(answer)) {
        isPending = true;
        continue;
      }
      if (!Object.isNull(answer.failure))
        failures.push(answer.failure);
      const unreadNumber = answer.unreadOf(head.number);
      if (!Object.isNull(unreadNumber))
        failures.push(unreadNumber);
      const item = answer.numbered(head.number);
      if (Object.isNull(item))
        numbered.push(new NumberedPullRequest(branch.path, head.number, head.url));
      else if (TeammateOpenPullRequests.openStates.includes(item.item.state))
        items.push(item);
    }
    const isReading = isPending && items.length === 0 && numbered.length === 0 && failures.length === 0;
    return isReading ? OpenPullRequestList.reading
      : new OpenPullRequestList(TeammateSourceState.Shown, items.sort((a, b) => TeammateOpenPullRequests.compare(a, b)), numbered, failures);
  }

  private static compare(a: ChatPullRequest, b: ChatPullRequest): number {
    return TeammateOpenPullRequests.rankOf(a) - TeammateOpenPullRequests.rankOf(b) || b.item.createdAt - a.item.createdAt;
  }

  private static rankOf(pullRequest: ChatPullRequest): number {
    if (pullRequest.isFailing)
      return 0;
    if (pullRequest.item.state === ReferenceState.Draft)
      return 3;
    return pullRequest.isChecking ? 1 : 2;
  }
}
