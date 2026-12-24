/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";
import { StepPace } from "./step-pace.js";

export class StepSize {
  private readonly smallest: number;
  private readonly largest: number;
  private size: number;
  private otherSize: number = 0;
  private otherTime: number = 0;
  private smallestSteps: number = 0;

  public constructor(smallest: number, largest: number) {
    this.smallest = smallest;
    this.largest = largest;
    this.size = smallest;
  }

  public get value(): number {
    return this.size;
  }

  public update(milliseconds: number): void {
    const aim = Math.max(Resources.reclaimStepMilliseconds,
      Math.min(Resources.reclaimStepLimit, this.commitTimeOf(milliseconds) * Resources.reclaimStepGrowth));
    const next = StepPace.next(this.size, this.smallest, this.largest, milliseconds, aim);
    if (next !== this.size)
      this.compareWith(this.size, milliseconds);
    else if (next === this.smallest && ++this.smallestSteps === Resources.reclaimSmallestSteps)
      this.compareWith(0, 0);
    this.size = next;
  }

  private commitTimeOf(milliseconds: number): number {
    if (this.otherSize === 0)
      return milliseconds;
    const unitTime = Math.max(0, (milliseconds - this.otherTime) / (this.size - this.otherSize));
    return Math.max(0, milliseconds - unitTime * this.size);
  }

  private compareWith(size: number, milliseconds: number): void {
    this.otherSize = size;
    this.otherTime = milliseconds;
    this.smallestSteps = 0;
  }
}
