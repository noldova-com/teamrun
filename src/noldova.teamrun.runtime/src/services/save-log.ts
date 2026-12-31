/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type IClock, type IHeldTime, type ILog, type ITimer, NodeTimer, Resources as CoreResources } from "@noldova/teamrun.core";

import { SaveStep } from "../enums/save-step.js";
import { LoggedSave } from "../models/logged-save.js";
import { Resources } from "../resources.js";

export class SaveLog {
  private readonly log: ILog | null;
  private readonly timer: ITimer;
  private readonly clock: IClock;
  private readonly held: IHeldTime;
  private readonly open: Set<LoggedSave> = new Set();
  private holder: LoggedSave | null = null;
  private named: LoggedSave | null = null;
  private failure: string | null = null;
  private toldUntil: number = Number.NEGATIVE_INFINITY;

  public constructor(log: ILog | null = null, timer: ITimer = new NodeTimer(), clock: IClock = performance, held: IHeldTime = CoreResources.neverHeld) {
    this.log = log;
    this.timer = timer;
    this.clock = clock;
    this.held = held;
  }

  public get statement(): string | null {
    return this.holder?.statement ?? null;
  }

  public async followAsync<T>(statement: string | null, work: (save: LoggedSave) => Promise<T>): Promise<T> {
    const save = new LoggedSave(this.clock.now(), statement, this.held.heldTime);
    const ended = new AbortController();
    this.open.add(save);
    if (!Object.isNull(this.log))
      void this.watchAsync(this.log, save, ended.signal);
    try {
      return await work(save);
    }
    finally {
      ended.abort();
      this.open.delete(save);
    }
  }

  public async holdAsync<T>(save: LoggedSave | null, work: () => Promise<T>): Promise<T> {
    const holder = save ?? new LoggedSave(this.clock.now(), null, this.held.heldTime);
    this.holder = holder;
    this.enter(SaveStep.Write);
    try {
      return await work();
    }
    finally {
      this.holder = null;
    }
  }

  public enter(step: SaveStep, save: LoggedSave | null = this.holder): void {
    save?.enter(step, this.clock.now(), this.held.heldTime);
  }

  public noteStatement(statement: string): void {
    this.holder?.run(statement);
  }

  public noteFailure(error: unknown): void {
    this.failure = CoreResources.formatFailureKind(error);
  }

  public noteFlushed(): void {
    this.failure = null;
  }

  private async watchAsync(log: ILog, save: LoggedSave, ended: AbortSignal): Promise<void> {
    do
      await this.timer.delayAsync(Resources.longSaveDelay, ended).catch(() => undefined);
    while (!ended.aborted && !Object.isNull(this.named));
    if (ended.aborted) {
      if (save.measure(this.clock.now()) >= Resources.longSaveDelay && save.begun >= this.toldUntil)
        this.finish(log, save);
      return;
    }
    this.named = save;
    log.write(this.describe(save));
    ended.addEventListener(Resources.abortEvent, () => {
      this.named = null;
      this.finish(log, save);
    }, { once: true });
  }

  private finish(log: ILog, save: LoggedSave): void {
    const now = this.clock.now();
    const held = this.held.heldTime;
    save.enter(save.step, now, held);
    this.toldUntil = now;
    log.write(Resources.formatLongSaveDone(save.name, save.measure(now), save.measureHeld(now, held), save.longestStep, save.longestMilliseconds));
  }

  private describe(save: LoggedSave): string {
    const now = this.clock.now();
    const held = this.held.heldTime;
    const holder = Object.isNull(this.holder) || this.holder === save ? null
      : Resources.formatTurnHolder(this.holder.name, this.holder.step, this.holder.measureStep(now, held));
    return Resources.formatLongSave(save.name, save.step, save.measureStep(now, held), save.measure(now), save.measureHeld(now, held), holder, this.failure, this.open.size - 1);
  }
}
