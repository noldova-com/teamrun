/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Event, EventName, MessageStatus, Resources as ProtocolResources, type WorkClearParams, type WorkList } from "@noldova/teamrun.protocol";

import type { IEventListener } from "../../interfaces/i-event-listener.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { IWindowsService } from "../../interfaces/i-windows.service.js";
import type { IWorksService } from "../../interfaces/i-works.service.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { OrderedWork } from "../ordered-work.js";

export class WorksService implements IWorksService, IEventListener {
  private readonly context: DatabaseContext;
  private readonly windows: IWindowsService;
  private readonly events: IEventSink;
  private readonly timer: ITimer;
  private readonly log: ILog | null;
  private readonly saves: OrderedWork = new OrderedWork();
  private readonly closing: AbortController = new AbortController();
  private readonly stopShown: () => void;
  private readonly stopChanged: () => void;
  private readonly stopResults: () => void;
  private readonly recent: Set<string> = new Set();
  private readonly ended: Map<string, string> = new Map();
  private readonly seen: Set<string> = new Set();
  private isCheckOwed: boolean = false;
  private isRemovalOwed: boolean = false;
  private settling: Promise<void> | null = null;

  public constructor(context: DatabaseContext, windows: IWindowsService, events: IEventSink, timer: ITimer, log: ILog | null) {
    this.context = context;
    this.windows = windows;
    this.events = events;
    this.timer = timer;
    this.log = log;
    this.stopShown = windows.onShown(t => this.see(t));
    this.stopChanged = context.works.onChanged(t => this.check(t));
    this.stopResults = context.workResults.onChanged(t => this.showResult(t));
  }

  public start(): void {
    this.save(() => this.checkAsync(new Set(this.recent), false));
  }

  public async stopAsync(): Promise<void> {
    this.stopShown();
    this.stopChanged();
    this.stopResults();
    this.closing.abort();
    await this.settling;
    await this.saves.runAsync(() => Promise.resolve(), false);
  }

  public listAsync(): Promise<WorkList> {
    return this.context.works.listAsync(new Date(this.timer.now() - Resources.workListedTime).toISOString());
  }

  public async clearAsync(params: WorkClearParams): Promise<void> {
    await this.saves.runAsync(() => this.changeAsync(async t => {
      const isWorkCleared = await this.context.works.clearAsync(params.replyIds, this.now(), t);
      return await this.context.workResults.hideAsync(params.resultIds, this.now(), t) || isWorkCleared;
    }), false);
  }

  public onEvent(event: Event): void {
    if (event.name !== EventName.MessageCreated && event.name !== EventName.MessageUpdated)
      return;
    const message = JsonReader.fromValue(event.payload);
    if (Resources.endedMessageStatuses.includes(message.readOneOf(ProtocolResources.statusField, Object.values(MessageStatus)))) {
      const id = message.readNonBlankString(ProtocolResources.idField);
      const chatId = message.readNonBlankString(ProtocolResources.chatIdField);
      this.recent.add(id);
      this.ended.set(id, chatId);
      if (this.windows.isSeen(chatId))
        this.seen.add(id);
      this.check(false);
    }
    if (event.name === EventName.MessageCreated)
      this.tell();
  }

  private check(isRemoved: boolean): void {
    this.isCheckOwed = true;
    this.isRemovalOwed ||= isRemoved;
    this.settling ??= this.settleAsync();
  }

  private async settleAsync(): Promise<void> {
    while (this.isCheckOwed) {
      const isRemoved = this.isRemovalOwed;
      this.isCheckOwed = false;
      this.isRemovalOwed = false;
      const due = new Set(this.recent);
      if (!this.closing.signal.aborted)
        await this.timer.delayAsync(Resources.workSettleDelay, this.closing.signal).catch(() => undefined);
      this.save(() => this.checkAsync(due, isRemoved));
    }
    this.settling = null;
  }

  private async checkAsync(dueIds: ReadonlySet<string>, isRemoved: boolean): Promise<void> {
    const { works } = this.context;
    if ((await works.listAtRestAsync(this.recentIds(dueIds))).length > 0)
      await this.changeAsync(async transaction => {
        for (const workId of await works.listAtRestAsync(this.recentIds(dueIds), transaction))
          await works.endAsync(workId, this.now(), (chatId, replyId) => this.seen.has(replyId) || this.windows.isSeen(chatId), transaction);
        await works.pruneAsync(this.timer.now(), transaction);
        return true;
      });
    else if (isRemoved)
      this.tell();
    for (const id of dueIds)
      this.recent.delete(id);
    await this.forgetAsync([...this.ended.keys()]);
  }

  private async forgetAsync(ids: readonly string[]): Promise<void> {
    const open = new Set(await this.context.works.listOpenAsync(ids));
    for (const id of ids.filter(t => !open.has(t))) {
      this.ended.delete(id);
      this.seen.delete(id);
    }
  }

  private recentIds(dueIds: ReadonlySet<string>): readonly string[] {
    return this.closing.signal.aborted ? [] : [...this.recent].filter(t => !dueIds.has(t));
  }

  private see(chatId: string): void {
    if (!this.windows.isSeen(chatId))
      return;
    for (const [id, endedIn] of this.ended)
      if (endedIn === chatId)
        this.seen.add(id);
    const results = this.shownResultsIn(chatId);
    this.save(async () => this.seeAsync(chatId, await results));
  }

  private async seeAsync(chatId: string, results: readonly string[]): Promise<void> {
    const seen = await this.context.works.listShownInAsync(chatId);
    if (seen.length === 0 && results.length === 0)
      return;
    await this.changeAsync(async t => {
      const isWorkHidden = await this.context.works.hideAsync(seen, this.now(), t);
      return await this.context.workResults.hideAsync(results, this.now(), t) || isWorkHidden;
    });
  }

  private showResult(chatId: string): void {
    const seen = this.windows.isSeen(chatId) ? this.shownResultsIn(chatId) : Promise.resolve([]);
    this.save(async () => this.showResultsAsync(await seen));
  }

  private shownResultsIn(chatId: string): Promise<readonly string[]> {
    const results = this.context.workResults.listShownInAsync(chatId);
    results.catch(() => undefined);
    return results;
  }

  private async showResultsAsync(seen: readonly string[]): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.context.workResults.hideAsync(seen, this.now(), transaction);
      await this.context.workResults.pruneAsync(this.timer.now(), transaction);
    });
    this.tell();
  }

  private async changeAsync(change: (transaction: SqlTransaction) => Promise<boolean>): Promise<void> {
    if (await this.context.database.connection.runInTransactionAsync(change))
      this.tell();
  }

  private save(work: () => Promise<void>): void {
    this.saves.runAsync(work, false).catch((error: unknown) => this.log?.write(Resources.formatWorksNotSaved(Resources.formatFailureKind(error))));
  }

  private tell(): void {
    this.events.publish(new Event(EventName.WorksChanged, null));
  }

  private now(): string {
    return new Date(this.timer.now()).toISOString();
  }
}
