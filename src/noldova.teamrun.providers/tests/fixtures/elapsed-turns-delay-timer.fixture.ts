/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ITimer, NodeTimer } from "@noldova/teamrun.core";

export class ElapsedTurnsDelayTimer implements ITimer {
  public readonly requested: number[] = [];
  public beforeElapse: (turn: number) => Promise<void> = () => Promise.resolve();
  private readonly milliseconds: number;
  private readonly held: readonly number[];
  private readonly elapsed: readonly number[];
  private readonly timer: ITimer = new NodeTimer();
  private readonly failed: PromiseWithResolvers<never> = Promise.withResolvers<never>();

  public constructor(milliseconds: number, held: readonly number[], ...elapsed: number[]) {
    this.milliseconds = milliseconds;
    this.held = held;
    this.elapsed = elapsed;
  }

  public now(): number {
    return this.timer.now();
  }

  public delayAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    this.requested.push(milliseconds);
    const turn = this.requested.filter(t => t === this.milliseconds).length;
    if (milliseconds === this.milliseconds && this.elapsed.includes(turn))
      return this.elapseAsync(turn);
    if (milliseconds !== this.milliseconds && !this.held.includes(milliseconds))
      return this.timer.delayAsync(milliseconds, signal);
    const held = Promise.withResolvers<void>();
    signal.addEventListener("abort", () => held.reject(signal.reason), { once: true });
    return held.promise;
  }

  public raceAsync<T>(work: Promise<T>): Promise<T> {
    return Promise.race([work, this.failed.promise]);
  }

  private async elapseAsync(turn: number): Promise<void> {
    try {
      await this.beforeElapse(turn);
    }
    catch (error) {
      this.failed.reject(error);
      throw error;
    }
  }
}
