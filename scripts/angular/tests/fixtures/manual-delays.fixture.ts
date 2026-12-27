/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setImmediate } from "node:timers/promises";

import type { IDelays } from "../../interfaces/i-delays.ts";

class PendingDelay {
  public readonly until: number;
  public readonly resolve: () => void;

  public constructor(until: number, resolve: () => void) {
    this.until = until;
    this.resolve = resolve;
  }
}

export class ManualDelays implements IDelays {
  private readonly pending: Set<PendingDelay> = new Set();
  private now: number = 0;

  public delayAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const delay = new PendingDelay(this.now + milliseconds, resolve);
      this.pending.add(delay);
      signal.addEventListener("abort", () => {
        this.pending.delete(delay);
        reject(signal.reason);
      }, { once: true });
    });
  }

  public async advanceAsync(milliseconds: number): Promise<void> {
    this.now += milliseconds;
    for (const delay of [...this.pending].filter(t => t.until <= this.now)) {
      this.pending.delete(delay);
      delay.resolve();
    }
    await setImmediate();
    await setImmediate();
  }
}
