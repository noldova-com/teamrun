/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { type CreatedPullRequest, CreatedPullRequestList, EventName, MethodName, ProtocolException, PullRequestHead } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { OpenPullRequestList } from "../models/open-pull-request-list";
import { PullRequestRecord } from "../models/pull-request-record";
import { PullRequestRecordEntry } from "../models/pull-request-record-entry";
import { RecordedPullRequest } from "../models/recorded-pull-request";
import { SourceFailure } from "../models/source-failure";
import { EngineResync } from "./engine-resync";
import { OpenPullRequestRecords } from "./open-pull-request-records";
import { PullRequestWatch } from "./pull-request-watch";
import { PushedPullRequests } from "./pushed-pull-requests";

export class ChatOpenPullRequests {
  private static readonly lists: WeakMap<IWindowPartContext, ChatOpenPullRequests> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly records: OpenPullRequestRecords;
  private readonly entries: WritableSignal<ReadonlyMap<string, PullRequestRecordEntry>> = signal(new Map());
  private readonly readSignal: WritableSignal<boolean> = signal(false);
  private readonly failureSignal: WritableSignal<SourceFailure | null> = signal(null);
  private readonly releases: readonly (() => void)[];
  private readonly holders: Map<string, number> = new Map();
  private list: CreatedPullRequestList | null = null;
  private reading: number = 0;

  public readonly isRead: Signal<boolean> = this.readSignal.asReadonly();
  public readonly failure: Signal<SourceFailure | null> = this.failureSignal.asReadonly();

  public constructor(context: IWindowPartContext, pushed: PushedPullRequests, watch: PullRequestWatch) {
    this.context = context;
    this.records = new OpenPullRequestRecords(context, pushed, watch);
    this.releases = [
      ...[EventName.PullRequestCreated, EventName.PullRequestReleased, EventName.ChatDeleted, EventName.ChatRewound]
        .map(t => context.onEvent(Resources.formatQualifiedName(t), () => this.refresh())),
      EngineResync.on(context, () => this.refresh())
    ];
  }

  public static of(context: IWindowPartContext): ChatOpenPullRequests {
    const found = ChatOpenPullRequests.lists.get(context);
    if (!Object.isUndefined(found))
      return found;
    const lists = new ChatOpenPullRequests(context, PushedPullRequests.of(context), PullRequestWatch.of(context));
    ChatOpenPullRequests.lists.set(context, lists);
    return lists;
  }

  public static release(context: IWindowPartContext): void {
    ChatOpenPullRequests.lists.get(context)?.stop();
    ChatOpenPullRequests.lists.delete(context);
  }

  public follow(chatId: string): void {
    const isFirst = this.holders.size === 0;
    this.holders.set(chatId, (this.holders.get(chatId) ?? 0) + 1);
    if (isFirst)
      void this.readAsync();
    else
      this.showKnown();
  }

  public unfollow(chatId: string): void {
    const holders = this.holders.get(chatId);
    if (Object.isUndefined(holders))
      return;
    if (holders > 1)
      this.holders.set(chatId, holders - 1);
    else
      this.holders.delete(chatId);
    if (this.holders.size === 0)
      this.drop();
    else
      this.showKnown();
  }

  public readAgain(): void {
    this.refresh();
  }

  public listOf(chatId: string): OpenPullRequestList {
    const entry = this.entries().get(chatId);
    if (!Object.isUndefined(entry))
      return this.records.listOf(entry);
    return this.isRead() ? OpenPullRequestList.none : OpenPullRequestList.reading;
  }

  public listsWithout(isLeftOut: (url: string) => boolean): ReadonlyMap<string, OpenPullRequestList> {
    const lists = new Map<string, OpenPullRequestList>();
    for (const [chatId, entry] of this.entries()) {
      const record = entry.record()?.without(isLeftOut);
      if (record?.isEmpty === false)
        lists.set(chatId, this.records.listOf(entry, record));
    }
    return lists;
  }

  public stop(): void {
    for (const release of this.releases)
      release();
    this.drop();
    this.records.stop();
  }

  private refresh(): void {
    if (this.holders.size > 0)
      void this.readAsync();
  }

  private drop(): void {
    this.reading++;
    this.list = null;
    for (const entry of this.entries().values())
      this.records.drop(entry);
    this.entries.set(new Map());
    this.readSignal.set(false);
    this.failureSignal.set(null);
  }

  private async readAsync(): Promise<void> {
    const reading = ++this.reading;
    let list: CreatedPullRequestList | null = null;
    let failure: string | null = null;
    try {
      list = CreatedPullRequestList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.CreatedPullRequestList), null));
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof ProtocolException))
        throw error;
      failure = Resources.formatCreatedPullRequestsUnread(error.message);
      this.context.log(failure);
    }
    if (reading !== this.reading)
      return;
    this.failureSignal.set(Object.isNull(failure) ? null : new SourceFailure(Resources.createdFailureKey, failure, () => this.refresh()));
    if (Object.isNull(list))
      return;
    this.list = list;
    this.show(list);
    this.readSignal.set(true);
  }

  private showKnown(): void {
    if (!Object.isNull(this.list))
      this.show(this.list);
  }

  private show(list: CreatedPullRequestList): void {
    const known = this.entries();
    const shown = new Map<string, PullRequestRecordEntry>();
    const groups = new Map<string, CreatedPullRequest[]>();
    const isEvery = this.holders.has(Resources.everyChatKey);
    for (const created of list.pullRequests.filter(t => isEvery || this.holders.has(t.chatId))) {
      const group = groups.get(created.chatId);
      if (Object.isUndefined(group))
        groups.set(created.chatId, [created]);
      else
        group.push(created);
    }
    for (const [chatId, created] of groups) {
      const entry = known.get(chatId) ?? new PullRequestRecordEntry(chatId);
      const pullRequests = created.map(t => new RecordedPullRequest(t.host, t.path, new PullRequestHead(t.number, t.branch, t.url), Date.parse(t.createdAt)));
      this.records.set(entry, new PullRequestRecord(pullRequests, [], []));
      shown.set(chatId, entry);
    }
    for (const [chatId, entry] of known)
      if (!shown.has(chatId))
        this.records.drop(entry);
    this.entries.set(shown);
  }
}
