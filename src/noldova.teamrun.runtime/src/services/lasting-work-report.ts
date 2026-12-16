/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WorkKind } from "@noldova/desktop.protocol";
import type { IRuntimePartContext, WorkItem } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { type IEventListener, type ILastingWorkSource, type LastingWork, LastingWorkKind, Resources as CoreResources } from "@noldova/teamrun.core";
import type { Event } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class LastingWorkReport implements IEventListener, Disposable {
  private static readonly KINDS: Readonly<Record<LastingWorkKind, WorkKind | null>> = {
    [LastingWorkKind.Command]: Resources.commandKind,
    [LastingWorkKind.SubAgent]: Resources.subAgentKind,
    [LastingWorkKind.Wait]: null
  };

  private readonly context: IRuntimePartContext;
  private readonly engine: ILastingWorkSource;
  private readonly items: Map<string, WorkItem> = new Map();
  private readonly unsubscribe: () => void;
  private reading: Promise<void> | null = null;
  private isStale: boolean = false;
  private isDisposed: boolean = false;

  public constructor(context: IRuntimePartContext, engine: ILastingWorkSource) {
    this.context = context;
    this.engine = engine;
    this.unsubscribe = engine.onLastingWorkChanged(() => void this.refresh());
  }

  public onEvent(event: Event): void {
    if (Resources.lastingWorkEvents.has(event.name))
      void this.refresh();
  }

  public refresh(): Promise<void> {
    if (this.isDisposed)
      return Promise.resolve();
    this.isStale = true;
    this.reading ??= this.readAsync();
    return this.reading;
  }

  public [Symbol.dispose](): void {
    this.isDisposed = true;
    this.unsubscribe();
    for (const item of this.items.values())
      item[Symbol.dispose]();
    this.items.clear();
  }

  private async readAsync(): Promise<void> {
    while (this.isStale && !this.isDisposed) {
      this.isStale = false;
      try {
        this.apply(await this.engine.readLastingWorkAsync());
      }
      catch (error) {
        this.context.log.write(Resources.formatLastingWorkUnread(CoreResources.formatFailureKind(error)));
      }
    }
    this.reading = null;
  }

  private apply(work: readonly LastingWork[]): void {
    if (this.isDisposed)
      return;
    const keys = new Set(work.map(t => t.key));
    for (const [key, item] of [...this.items].filter(([t]) => !keys.has(t))) {
      this.items.delete(key);
      item[Symbol.dispose]();
    }
    for (const entry of work.filter(t => !this.items.has(t.key))) {
      const item = this.context.beginWork(entry.description, LastingWorkReport.KINDS[entry.kind]);
      this.items.set(entry.key, item);
      const stop = entry.stop;
      if (!Object.isNull(stop))
        item.signal.addEventListener(Resources.abortEvent, () => {
          void stop().catch((error: unknown) => this.context.log.write(Resources.formatLastingWorkNotStopped(entry.description, CoreResources.formatFailureKind(error))));
        }, { once: true });
    }
  }
}
