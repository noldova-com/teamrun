/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { ReferenceState } from "@noldova/git.hosting.protocol";
import { PushedRepository } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { TeammateSourceState } from "../enums/teammate-source-state";
import type { ChatPullRequest } from "../models/chat-pull-request";
import { FollowedPullRequest } from "../models/followed-pull-request";
import { NumberedPullRequest } from "../models/numbered-pull-request";
import { OpenPullRequestList } from "../models/open-pull-request-list";
import { PullRequestBranch } from "../models/pull-request-branch";
import type { PullRequestRecord } from "../models/pull-request-record";
import type { PullRequestRecordEntry } from "../models/pull-request-record-entry";
import type { PushedRepositoryReads } from "../models/pushed-repository-reads";
import type { RecordedPullRequest } from "../models/recorded-pull-request";
import { SourceFailure } from "../models/source-failure";
import { PullRequestAccess } from "./pull-request-access";
import { PullRequestActings } from "./pull-request-actings";
import type { PullRequestWatch } from "./pull-request-watch";
import type { PushedPullRequests } from "./pushed-pull-requests";

export class OpenPullRequestRecords {
  private readonly context: IWindowPartContext;
  private readonly pushed: PushedPullRequests;
  private readonly watch: PullRequestWatch;
  private readonly access: PullRequestAccess;
  private readonly entries: Map<PullRequestRecordEntry, PullRequestRecord> = new Map();
  private readonly repositoryReads: WritableSignal<number> = signal(0);
  private readonly releases: readonly (() => void)[];

  public readonly accessState: Signal<TeammateSourceState>;
  public readonly accessFailure: Signal<SourceFailure | null> = computed(() => {
    const isSignedOut = this.access.state() === TeammateSourceState.SignedOut;
    const text = isSignedOut ? Resources.teammateGitHubSignedOut : this.access.failure();
    return Object.isNull(text) ? null : new SourceFailure(Resources.accessFailureKey, text,
      this.access.state() === TeammateSourceState.Failed ? () => this.access.readAgain() : null);
  });

  public constructor(context: IWindowPartContext, pushed: PushedPullRequests, watch: PullRequestWatch) {
    this.context = context;
    this.pushed = pushed;
    this.watch = watch;
    this.access = new PullRequestAccess(context);
    this.accessState = this.access.state;
    this.releases = [pushed.onRead(() => this.onRepositoryRead()), pushed.keepWhile(t => this.names(t))];
  }

  public static compare(a: ChatPullRequest, b: ChatPullRequest): number {
    return OpenPullRequestRecords.rankOf(a) - OpenPullRequestRecords.rankOf(b) || b.item.createdAt - a.item.createdAt;
  }

  public set(entry: PullRequestRecordEntry, record: PullRequestRecord): void {
    this.entries.set(entry, record);
    entry.record.set(record);
    for (const repository of record.repositories)
      this.pushed.readsOf(repository);
    for (const pullRequest of record.pullRequests)
      this.pushed.expect(new PushedRepository(pullRequest.host, pullRequest.path), pullRequest.head.number, pullRequest.recordedAt);
    this.followOpen(entry, record);
  }

  public drop(entry: PullRequestRecordEntry): void {
    entry.reading++;
    this.entries.delete(entry);
    for (const followed of entry.followed())
      this.watch.unfollow(followed.branch, followed.head.number);
    entry.followed.set([]);
    entry.record.set(null);
  }

  public readRecent(entry: PullRequestRecordEntry): void {
    for (const { branch } of entry.followed())
      this.watch.readRecent(branch);
  }

  public stop(): void {
    this.access.stop();
    for (const release of this.releases)
      release();
  }

  public listOf(entry: PullRequestRecordEntry, record: PullRequestRecord | null = entry.record()): OpenPullRequestList {
    const unread = entry.failure();
    if (Object.isNull(record))
      return Object.isNull(unread) ? OpenPullRequestList.reading : OpenPullRequestRecords.failed(unread);
    if (record.isEmpty)
      return Object.isNull(unread) ? OpenPullRequestList.none : OpenPullRequestRecords.failed(unread);
    const state = this.access.state();
    if (state !== TeammateSourceState.Shown) {
      const failure = this.accessFailure();
      return new OpenPullRequestList(state, [], [], [], Object.isNull(failure) ? [] : [failure], state === TeammateSourceState.Reading);
    }
    this.repositoryReads();
    return this.shownOf(record, entry.followed().filter(t => record.has(t.head.url)), Object.isNull(unread) ? [] : [unread]);
  }

  private names(repository: PushedRepository): boolean {
    return [...this.entries.values()].some(t => t.names(repository));
  }

  private onRepositoryRead(): void {
    for (const [entry, record] of this.entries)
      this.followOpen(entry, record);
    this.repositoryReads.update(t => t + 1);
  }

  private followOpen(entry: PullRequestRecordEntry, record: PullRequestRecord): void {
    const previous = entry.followed();
    entry.followed.set(record.pullRequests.flatMap(t => {
      const { open, isWhole } = this.repositoryOf(t);
      const isListed = open?.has(t.head.number) === true;
      const isKept = !isListed && isWhole;
      if (Object.isNull(open) || isKept && Object.isNull(this.askedAt(t.head.url)))
        return [];
      const branch = PullRequestBranch.recorded(t.host, t.path, t.head.branch, t.head.number);
      return [new FollowedPullRequest(t.head, branch, this.watch.follow(branch, t.head.number), isListed, isKept)];
    }));
    for (const followed of previous)
      this.watch.unfollow(followed.branch, followed.head.number);
  }

  private askedAt(url: string): ChatPullRequest | null {
    return PullRequestActings.of(this.context).askedAt(url);
  }

  private repositoryOf(pullRequest: RecordedPullRequest): PushedRepositoryReads {
    return this.pushed.readsOf(new PushedRepository(pullRequest.host, pullRequest.path));
  }

  private shownOf(record: PullRequestRecord, followed: readonly FollowedPullRequest[], unread: readonly SourceFailure[]): OpenPullRequestList {
    const failures = [...unread, ...record.unreadFolders.map(t => new SourceFailure(
      Resources.formatFailureKey(Resources.pushLogFailureSource, t), Resources.formatPushLogUnread(t), null))];
    const items: ChatPullRequest[] = [];
    const numbered: NumberedPullRequest[] = [];
    let isPending = false;
    const repositories = [...record.repositories.map(t => this.pushed.readsOf(t)), ...record.pullRequests.map(t => this.repositoryOf(t))]
      .flatMap(t => Object.isNull(t.original) ? [t] : [t, t.original]);
    for (const reads of new Set(repositories)) {
      if (!Object.isNull(reads.failure))
        failures.push(new SourceFailure(Resources.formatFailureKey(Resources.repositoryFailureSource, reads.repository.path), reads.failure,
          () => this.pushed.readAgain(reads.repository)));
      else if (Object.isNull(reads.open))
        isPending = true;
      if (!Object.isNull(reads.textFailure))
        failures.push(new SourceFailure(Resources.formatFailureKey(Resources.pullRequestTextFailureSource, reads.repository.path), reads.textFailure,
          () => this.pushed.readAgain(reads.repository)));
    }
    for (const { head, branch, read, isListed, isKept } of followed) {
      const answer = read();
      if (Object.isNull(answer)) {
        isPending = true;
        continue;
      }
      if (!Object.isNull(answer.failure))
        failures.push(new SourceFailure(Resources.formatFailureKey(Resources.branchFailureSource, branch.key), answer.failure,
          () => this.watch.readAgain(branch)));
      if (answer.isPending(head.number)) {
        isPending = true;
        continue;
      }
      const unreadNumber = answer.unreadOf(head.number);
      if (!Object.isNull(unreadNumber))
        failures.push(new SourceFailure(Resources.formatFailureKey(Resources.numberFailureSource, head.url), unreadNumber,
          () => this.watch.readAgain(branch)));
      const item = answer.numbered(head.number) ?? (isListed ? this.askedAt(head.url) : null);
      if (item?.isOpen === true && !isKept)
        items.push(item);
      else if (Object.isNull(item) && isListed)
        numbered.push(new NumberedPullRequest(branch.path, head.number, head.url));
    }
    const asked = this.askedOf(record, followed, items);
    const isReading = isPending && items.length === 0 && asked.length === 0 && numbered.length === 0 && failures.length === 0;
    return isReading ? OpenPullRequestList.reading
      : new OpenPullRequestList(TeammateSourceState.Shown, items.sort((a, b) => OpenPullRequestRecords.compare(a, b)), asked, numbered,
        failures, isPending);
  }

  private askedOf(record: PullRequestRecord, followed: readonly FollowedPullRequest[], items: readonly ChatPullRequest[]): readonly ChatPullRequest[] {
    return record.pullRequests.flatMap(({ head }) => {
      const asked = this.askedAt(head.url);
      if (Object.isNull(asked) || items.some(t => t.item.url === head.url))
        return [];
      return [followed.find(t => t.head.url === head.url)?.read()?.numbered(head.number) ?? asked];
    });
  }

  private static failed(unread: SourceFailure): OpenPullRequestList {
    return new OpenPullRequestList(TeammateSourceState.Failed, [], [], [], [unread], false);
  }

  private static rankOf(pullRequest: ChatPullRequest): number {
    if (pullRequest.isFailing)
      return 0;
    if (pullRequest.item.state === ReferenceState.Draft)
      return 3;
    return pullRequest.isChecking ? 1 : 2;
  }
}
