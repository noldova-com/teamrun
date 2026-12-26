/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IClock } from "../../interfaces/i-clock.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { Resources } from "../../resources.js";

export class QuietTime {
  private readonly timer: ITimer;
  private readonly clock: IClock;
  private runningCount: number = 0;
  private lastEnd: number = Number.NEGATIVE_INFINITY;

  public constructor(timer: ITimer, clock: IClock = performance) {
    this.timer = timer;
    this.clock = clock;
  }

  public async disturbAsync<T>(action: () => Promise<T>): Promise<T> {
    this.runningCount++;
    try {
      return await action();
    }
    finally {
      this.runningCount--;
      this.lastEnd = this.clock.now();
    }
  }

  public async whenQuietAsync(signal: AbortSignal): Promise<void> {
    for (let left = this.left(); left > 0; left = this.left())
      await this.timer.delayAsync(Math.ceil(left), signal);
  }

  private left(): number {
    return this.runningCount > 0 ? Resources.quietMilliseconds : this.lastEnd + Resources.quietMilliseconds - this.clock.now();
  }
}
