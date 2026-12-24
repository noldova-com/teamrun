/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IClock } from "../interfaces/i-clock.js";
import type { ITimer } from "../interfaces/i-timer.js";
import { Resources } from "../resources.js";
import { NodeTimer } from "./node-timer.js";

export class StepPace {
  private readonly timer: ITimer;
  private readonly clock: IClock;

  public constructor(timer: ITimer = new NodeTimer(), clock: IClock = performance) {
    this.timer = timer;
    this.clock = clock;
  }

  public static next(size: number, smallest: number, largest: number, milliseconds: number,
    aim: number = Resources.reclaimStepMilliseconds): number {
    return Math.max(smallest, Math.min(size * 2, largest, Math.floor(size * aim / Math.max(milliseconds, 1))));
  }

  public static yieldAsync(): Promise<void> {
    return new Promise<void>(resolve => setImmediate(resolve));
  }

  public static async hearStopAsync(signal?: AbortSignal): Promise<void> {
    if (Object.isUndefined(signal))
      return;
    await StepPace.yieldAsync();
    signal.throwIfAborted();
  }

  public now(): number {
    return this.clock.now();
  }

  public async shareAsync(milliseconds: number): Promise<void> {
    await this.timer.delayAsync(Math.min(Math.ceil(milliseconds), Resources.sharedPauseLimit), new AbortController().signal);
  }

  public async restAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    try {
      await this.timer.delayAsync(Math.min(Math.ceil(milliseconds * Resources.reclaimRestFactor), Resources.reclaimRestLimit), signal);
    }
    catch (error) {
      if (!signal.aborted)
        throw error;
    }
  }
}
