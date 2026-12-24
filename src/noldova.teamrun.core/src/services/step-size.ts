/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";

export class StepSize {
  private readonly smallest: number;
  private readonly largest: number;
  private size: number;
  private weight: number = 0;
  private meanSize: number = 0;
  private meanTime: number = 0;
  private spread: number = 0;
  private relation: number = 0;

  public constructor(smallest: number, largest: number) {
    this.smallest = smallest;
    this.largest = largest;
    this.size = smallest;
  }

  public get value(): number {
    return this.size;
  }

  public update(milliseconds: number): void {
    const time = Math.max(milliseconds, 1);
    this.remember(time);
    this.size = Math.max(this.smallest, Math.min(this.size * 2, this.largest, Math.floor(this.sizeAfter(time))));
  }

  private sizeAfter(time: number): number {
    if (this.spread < this.meanSize * this.meanSize * Resources.reclaimStepSpread)
      return this.sizeToCompareWith(time);
    const unitTime = Math.max(0, this.relation / this.spread);
    const commitTime = Math.max(0, this.meanTime - unitTime * this.meanSize);
    return (StepSize.aimFor(commitTime) - commitTime) / unitTime;
  }

  private sizeToCompareWith(time: number): number {
    if (time <= Resources.reclaimStepLimit || this.size < this.smallest * 2)
      return Math.max(this.size + 1, this.size * StepSize.aimFor(time) / time);
    this.weight = 0;
    this.remember(time);
    return this.size / 2;
  }

  private remember(time: number): void {
    this.weight = this.weight * Resources.reclaimStepMemory + 1;
    const share = 1 / this.weight;
    const sizeChange = this.size - this.meanSize;
    const timeChange = time - this.meanTime;
    this.meanSize += sizeChange * share;
    this.meanTime += timeChange * share;
    this.spread = (1 - share) * (this.spread + share * sizeChange * sizeChange);
    this.relation = (1 - share) * (this.relation + share * sizeChange * timeChange);
  }

  private static aimFor(commitTime: number): number {
    return Math.max(Resources.reclaimStepMilliseconds,
      Math.min(commitTime * Resources.reclaimStepGrowth, Math.max(Resources.reclaimStepLimit, commitTime + Resources.reclaimStepMilliseconds)));
  }
}
