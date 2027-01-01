/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { AsyncLocalStorage } from "node:async_hooks";

import "@noldova/context.core";
import { type IClock, type IHeldTime, type ILog, type ITimer, NodeTimer } from "@noldova/teamrun.core";

import { HeldPart } from "../models/held-part.js";
import { Resources } from "../resources.js";

export class HeldRuntime implements Disposable, IHeldTime {
  private readonly log: ILog | null;
  private readonly timer: ITimer;
  private readonly clock: IClock;
  private readonly readProcessor: () => number;
  private readonly request: AsyncLocalStorage<number> = new AsyncLocalStorage<number>();
  private readonly parts: Map<string, HeldPart> = new Map();
  private readonly answering: Map<number, string> = new Map();
  private readonly answered: Set<string> = new Set();
  private lastRequest: number = 0;
  private ending: AbortController | null = null;
  private lookBegun: number | null = null;
  private ended: number = 0;

  public constructor(log: ILog | null = null, timer: ITimer = new NodeTimer(), clock: IClock = performance,
    readProcessor: () => number = () => HeldRuntime.readThreadTime()) {
    this.log = log;
    this.timer = timer;
    this.clock = clock;
    this.readProcessor = readProcessor;
  }

  public get heldTime(): number {
    return this.ended + (Object.isNull(this.lookBegun) ? 0 : HeldRuntime.beyondLook(this.clock.now() - this.lookBegun));
  }

  public start(): void {
    if (Object.isNull(this.log) || !Object.isNull(this.ending))
      return;
    this.ending = new AbortController();
    void this.watchAsync(this.log, this.ending.signal);
  }

  public async answerAsync<T>(request: string, work: () => Promise<T>): Promise<T> {
    const id = ++this.lastRequest;
    this.answering.set(id, request);
    try {
      return await this.request.run(id, work);
    }
    finally {
      this.answering.delete(id);
      this.answered.add(request);
    }
  }

  public measure<T>(name: string, work: () => T): T {
    if (Object.isNull(this.ending))
      return work();
    const begun = this.clock.now();
    try {
      return work();
    }
    finally {
      const request = this.answering.get(this.request.getStore() ?? 0) ?? null;
      const key = JSON.stringify([request, name]);
      const part = this.parts.get(key) ?? new HeldPart(request, name);
      part.add(this.clock.now() - begun);
      this.parts.set(key, part);
    }
  }

  public [Symbol.dispose](): void {
    this.ending?.abort();
    this.ending = null;
  }

  private static beyondLook(time: number): number {
    return time < Resources.heldRuntimeLimit ? 0 : time - Resources.heldCheckPause;
  }

  private static readThreadTime(): number {
    const usage = process.threadCpuUsage();
    return (usage.user + usage.system) / Resources.microsecondsPerMillisecond;
  }

  private async watchAsync(log: ILog, ended: AbortSignal): Promise<void> {
    while (!ended.aborted) {
      this.parts.clear();
      this.answered.clear();
      const begun = this.clock.now();
      this.lookBegun = begun;
      const processor = this.readProcessor();
      await this.timer.delayAsync(Resources.heldCheckPause, ended).catch(() => undefined);
      const held = this.clock.now() - begun;
      this.lookBegun = null;
      this.ended += HeldRuntime.beyondLook(held);
      if (!ended.aborted && held >= Resources.heldRuntimeLimit && (this.parts.size > 0 || held < Resources.sleepLimit))
        log.write(this.describe(held, this.readProcessor() - processor));
    }
  }

  private describe(held: number, processor: number): string {
    const times = new Map<string, number>();
    for (const part of this.parts.values())
      times.set(part.name, (times.get(part.name) ?? 0) + part.time);
    const longest = [...times].filter(t => t[1] >= 1).toSorted((a, b) => b[1] - a[1]).slice(0, Resources.heldNameCount);
    return Resources.formatHeldRuntime(held, processor, new Map(longest), [...new Set([...this.answering.values(), ...this.answered])].toSorted());
  }
}
