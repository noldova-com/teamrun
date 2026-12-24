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
  private least: number = 0;

  public constructor(smallest: number, largest: number) {
    this.smallest = smallest;
    this.largest = largest;
    this.size = smallest;
  }

  public get value(): number {
    return this.size;
  }

  public update(milliseconds: number): void {
    this.least = this.size === this.smallest ? milliseconds : Math.min(this.least, milliseconds);
    this.size = StepPace.next(this.size, this.smallest, this.largest, milliseconds,
      Math.max(Resources.reclaimStepMilliseconds, this.least * Resources.reclaimStepGrowth));
  }
}
