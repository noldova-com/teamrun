/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ProviderUpdateChoice } from "../../enums/provider-update-choice.js";
import { ProviderUpdateOutcome } from "../../enums/provider-update-outcome.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IProviderUpdateNotices } from "../../interfaces/i-provider-update-notices.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { CheckedKind } from "../../models/checked-kind.js";
import { ProviderUpdateRecord } from "../../models/provider-update-record.js";
import { Resources } from "../../resources.js";
import type { ProviderKindsService } from "./provider-kinds.service.js";
import type { ProviderUpdateStore } from "./provider-update-store.js";

export class ProviderUpdates implements Disposable {
  private readonly store: ProviderUpdateStore;
  private readonly kinds: ProviderKindsService;
  private readonly choice: () => ProviderUpdateChoice;
  private readonly notices: IProviderUpdateNotices;
  private readonly timer: ITimer;
  private readonly log: ILog | null;
  private readonly records: Map<string, ProviderUpdateRecord> = new Map();
  private readonly stopping: AbortController = new AbortController();
  private work: Promise<void> = Promise.resolve();
  private pause: AbortController = new AbortController();

  public constructor(store: ProviderUpdateStore, kinds: ProviderKindsService, choice: () => ProviderUpdateChoice, notices: IProviderUpdateNotices, timer: ITimer,
    log: ILog | null) {
    this.store = store;
    this.kinds = kinds;
    this.choice = choice;
    this.notices = notices;
    this.timer = timer;
    this.log = log;
  }

  public async startAsync(): Promise<void> {
    for (const record of await this.store.listAsync()) {
      this.records.set(record.kind, record);
      this.kinds.noteUpdated(record);
    }
    this.kinds.onChecked(t => this.enqueue(() => this.takeAsync(t)));
    this.kinds.onEnded((kind, version) => this.enqueue(() => {
      const record = this.recordOf(kind);
      this.notices.withdraw(kind);
      return this.saveAsync(Object.isNull(version) ? record.cancelled() : record.updated(version, this.timer.now()));
    }));
    void this.watchAsync();
  }

  public whenIdleAsync(): Promise<void> {
    return this.work;
  }

  public [Symbol.dispose](): void {
    this.stopping.abort();
    this.pause.abort();
  }

  private async watchAsync(): Promise<void> {
    while (!this.stopping.signal.aborted) {
      const pause = new AbortController();
      this.pause = pause;
      const isOver = await this.timer.delayAsync(this.nextWait(), pause.signal).then(() => true, () => false);
      if (isOver)
        await this.kinds.checkUnaskedAsync();
      await this.work;
    }
  }

  private nextWait(): number {
    const now = this.timer.now();
    const left = [...this.records.values()].flatMap(t => {
      const due = t.dueAt();
      return Object.isNull(due) || due <= now ? [] : [due - now];
    });
    return Math.min(Resources.providerUpdateCheckInterval, ...left);
  }

  private async takeAsync(checked: CheckedKind): Promise<void> {
    if (this.stopping.signal.aborted)
      return;
    const now = this.timer.now();
    const before = this.recordOf(checked.kind);
    const record = before.seen(checked.update, now);
    if (record !== before) {
      if (!Object.isNull(before.offeredVersion))
        this.notices.withdraw(checked.kind);
      await this.saveAsync(record);
      this.pause.abort();
    }
    if (Object.isNull(record.version) || !record.isDue(now))
      return;
    if (this.choice() === ProviderUpdateChoice.Ask)
      await this.offerAsync(record, checked.name, record.version);
    else if (record.cancelledVersion !== record.version)
      void this.updateAsync(record, checked.name, record.version);
  }

  private async offerAsync(record: ProviderUpdateRecord, name: string, version: string): Promise<void> {
    if (record.offeredVersion === version)
      return;
    this.notices.offer(record.kind, name, version);
    await this.saveAsync(record.offered());
  }

  private async updateAsync(record: ProviderUpdateRecord, name: string, version: string): Promise<void> {
    try {
      if (await this.kinds.updateAsync(record.kind, version) === ProviderUpdateOutcome.Updated)
        this.notices.updated(record.kind, name, version);
    }
    catch (error) {
      if (record.failedVersion !== version)
        this.notices.failed(record.kind, name, version, error instanceof Error ? error.message : String(error));
      this.enqueue(() => this.saveAsync(this.recordOf(record.kind).failed()));
    }
  }

  private recordOf(kind: string): ProviderUpdateRecord {
    return this.records.get(kind) ?? new ProviderUpdateRecord(kind);
  }

  private async saveAsync(record: ProviderUpdateRecord): Promise<void> {
    this.records.set(record.kind, record);
    this.kinds.noteUpdated(record);
    await this.store.saveAsync(record);
  }

  private enqueue(step: () => Promise<void>): void {
    this.work = this.work.then(step).catch((error: unknown) => this.write(error));
  }

  private write(error: unknown): void {
    this.log?.write(Resources.formatProviderUpdateFailed(Resources.formatFailureKind(error)));
  }
}
