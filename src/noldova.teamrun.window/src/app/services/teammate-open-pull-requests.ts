/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { EventName, MethodName, ProtocolException, TeammateIdParams, TeammatePullRequestList } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { TeammateSourceState } from "../enums/teammate-source-state";
import { OpenPullRequestList } from "../models/open-pull-request-list";
import { PullRequestRecord } from "../models/pull-request-record";
import { PullRequestRecordEntry } from "../models/pull-request-record-entry";
import { RecordedPullRequest } from "../models/recorded-pull-request";
import { SourceFailure } from "../models/source-failure";
import { EngineResync } from "./engine-resync";
import { OpenPullRequestRecords } from "./open-pull-request-records";
import { PullRequestWatch } from "./pull-request-watch";
import { PushedPullRequests } from "./pushed-pull-requests";

export class TeammateOpenPullRequests {
  private static readonly lists: WeakMap<IWindowPartContext, TeammateOpenPullRequests> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly records: OpenPullRequestRecords;
  private readonly entries: Map<string, PullRequestRecordEntry> = new Map();
  private readonly releases: readonly (() => void)[];

  public readonly accessState: Signal<TeammateSourceState>;
  public readonly accessFailure: Signal<SourceFailure | null>;

  public constructor(context: IWindowPartContext, pushed: PushedPullRequests, watch: PullRequestWatch) {
    this.context = context;
    this.records = new OpenPullRequestRecords(context, pushed, watch);
    this.accessState = this.records.accessState;
    this.accessFailure = this.records.accessFailure;
    this.releases = [
      context.onEvent(Resources.formatQualifiedName(EventName.TeammatePullRequestsChanged), () => this.readAll()),
      EngineResync.on(context, () => this.readAll())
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
    const entry = this.entryOf(teammateId);
    entry.holders++;
    return computed(() => this.records.listOf(entry));
  }

  public listOn(teammateId: string, branches: ReadonlySet<string>): OpenPullRequestList {
    const entry = this.entries.get(teammateId);
    const record = entry?.record() ?? null;
    return Object.isUndefined(entry) ? OpenPullRequestList.reading : this.records.listOf(entry, Object.isNull(record) ? null : record.on(branches));
  }

  public isRecordRead(teammateId: string): boolean {
    const record = this.entries.get(teammateId)?.record() ?? null;
    return !Object.isNull(record) || !Object.isNull(this.failureOf(teammateId));
  }

  public hasRecorded(teammateId: string, url: string): boolean | null {
    const entry = this.entries.get(teammateId);
    const record = entry?.record() ?? null;
    if (!Object.isNull(record))
      return record.has(url);
    return Object.isNull(this.failureOf(teammateId)) ? null : false;
  }

  public failureOf(teammateId: string): SourceFailure | null {
    return this.entries.get(teammateId)?.failure() ?? null;
  }

  public unfollow(teammateId: string): void {
    const entry = this.entries.get(teammateId);
    if (Object.isUndefined(entry) || --entry.holders > 0)
      return;
    this.drop(entry);
  }

  public readRecent(teammateId: string): void {
    const entry = this.entries.get(teammateId);
    if (!Object.isUndefined(entry))
      this.records.readRecent(entry);
  }

  public stop(): void {
    for (const release of this.releases)
      release();
    for (const entry of [...this.entries.values()])
      this.drop(entry);
    this.records.stop();
  }

  private entryOf(teammateId: string): PullRequestRecordEntry {
    const known = this.entries.get(teammateId);
    if (!Object.isUndefined(known))
      return known;
    const entry = new PullRequestRecordEntry(teammateId);
    this.entries.set(teammateId, entry);
    void this.readAsync(entry);
    return entry;
  }

  private drop(entry: PullRequestRecordEntry): void {
    this.entries.delete(entry.id);
    this.records.drop(entry);
  }

  private readAll(): void {
    for (const entry of this.entries.values())
      void this.readAsync(entry);
  }

  private async readAsync(entry: PullRequestRecordEntry): Promise<void> {
    const reading = ++entry.reading;
    let list: TeammatePullRequestList | null = null;
    let failure: string | null = null;
    try {
      list = TeammatePullRequestList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.TeammatePullRequestList),
        new TeammateIdParams(entry.id).toJson()));
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof ProtocolException))
        throw error;
      failure = Resources.formatTeammatePullRequestsUnread(error.message);
      this.context.log(failure);
    }
    if (reading !== entry.reading)
      return;
    entry.failure.set(Object.isNull(failure) ? null : new SourceFailure(
      Resources.formatFailureKey(Resources.teammateFailureSource, entry.id), failure, () => void this.readAsync(entry)));
    if (Object.isNull(list))
      return;
    const pullRequests = list.pullRequests.map(t => new RecordedPullRequest(t.host, t.path, t.head, Date.parse(t.createdAt)));
    this.records.set(entry, new PullRequestRecord(pullRequests, list.repositories, list.unreadFolders));
  }
}
