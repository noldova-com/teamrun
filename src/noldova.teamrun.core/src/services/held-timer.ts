/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IHeldTime } from "../interfaces/i-held-time.js";
import type { ITimer } from "../interfaces/i-timer.js";
import { NodeTimer } from "./node-timer.js";
import { StepPace } from "./step-pace.js";

export class HeldTimer implements ITimer {
  private readonly held: IHeldTime;
  private readonly timer: ITimer;

  public constructor(held: IHeldTime, timer: ITimer = new NodeTimer()) {
    this.held = held;
    this.timer = timer;
  }

  public now(): number {
    return this.timer.now();
  }

  public async delayAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    let counted = this.held.heldTime;
    await this.timer.delayAsync(milliseconds, signal);
    for (let held = this.held.heldTime; held > counted; held = this.held.heldTime) {
      const missed = held - counted;
      counted = held;
      await this.timer.delayAsync(missed, signal);
    }
    await StepPace.yieldAsync();
  }
}
