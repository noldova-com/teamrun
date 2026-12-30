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
  private readonly ended: Set<string> = new Set();
  private settling: Promise<void> | null = null;

  public constructor(context: DatabaseContext, windows: IWindowsService, events: IEventSink, timer: ITimer, log: ILog | null) {
    this.context = context;
    this.windows = windows;
    this.events = events;
    this.timer = timer;
    this.log = log;
    this.stopShown = windows.onShown(t => this.save(() => this.seeAsync(t)));
  }

  public start(): void {
    this.save(async () => {
      await this.endAsync(await this.context.works.listOpenAsync());
      await this.context.database.connection.runInTransactionAsync(t => this.context.works.pruneAsync(this.timer.now(), t));
    });
  }

  public async stopAsync(): Promise<void> {
    this.stopShown();
    this.closing.abort();
    await this.settling;
    await this.saves.runAsync(() => Promise.resolve(), false);
  }

  public listAsync(): Promise<WorkList> {
    return this.context.works.listAsync(new Date(this.timer.now() - Resources.workListedTime).toISOString());
  }

  public async clearAsync(params: WorkClearParams): Promise<void> {
    await this.saves.runAsync(() => this.changeAsync(t => this.context.works.clearAsync(params.replyIds, this.now(), t)), false);
  }

  public onEvent(event: Event): void {
    if (event.name !== EventName.MessageCreated && event.name !== EventName.MessageUpdated)
      return;
    const message = JsonReader.fromValue(event.payload);
    if (Resources.endedMessageStatuses.includes(message.readOneOf(ProtocolResources.statusField, Object.values(MessageStatus)))) {
      this.ended.add(message.readNonBlankString(ProtocolResources.idField));
      this.settling ??= this.settleAsync();
    }
    if (event.name === EventName.MessageCreated)
      this.tell();
  }

  private async settleAsync(): Promise<void> {
    while (this.ended.size > 0 && await this.waitAsync()) {
      const ended = [...this.ended];
      this.ended.clear();
      this.save(async () => this.endAsync(await this.context.works.listOfMessagesAsync(ended)));
    }
    this.settling = null;
  }

  private async waitAsync(): Promise<boolean> {
    try {
      await this.timer.delayAsync(Resources.workSettleDelay, this.closing.signal);
      return true;
    }
    catch {
      return false;
    }
  }

  private async endAsync(workIds: readonly string[]): Promise<void> {
    for (const workId of workIds)
      await this.changeAsync(async transaction => {
        const isEnded = await this.context.works.endAsync(workId, this.now(), t => this.windows.isSeen(t), transaction);
        if (isEnded)
          await this.context.works.pruneAsync(this.timer.now(), transaction);
        return isEnded;
      });
  }

  private async seeAsync(chatId: string): Promise<void> {
    const seen = this.windows.isSeen(chatId) ? await this.context.works.listShownInAsync(chatId) : [];
    if (seen.length > 0)
      await this.changeAsync(t => this.context.works.hideAsync(seen, this.now(), t));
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
