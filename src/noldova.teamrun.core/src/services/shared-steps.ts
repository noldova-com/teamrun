/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IClock } from "../interfaces/i-clock.js";
import { Resources } from "../resources.js";
import { StepPace } from "./step-pace.js";

export class SharedSteps {
  private static last: Promise<void> = Promise.resolve();
  private readonly clock: IClock;
  private begun: number;

  private constructor(clock: IClock) {
    this.clock = clock;
    this.begun = clock.now();
  }

  public static async startAsync(clock: IClock = performance): Promise<SharedSteps> {
    await SharedSteps.takeTurnAsync();
    return new SharedSteps(clock);
  }

  public async nextAsync(): Promise<void> {
    await SharedSteps.takeTurnAsync();
    this.begun = this.clock.now();
  }

  public async nextWhenLongAsync(): Promise<void> {
    if (this.clock.now() - this.begun >= Resources.sharedStepMilliseconds)
      await this.nextAsync();
  }

  private static takeTurnAsync(): Promise<void> {
    SharedSteps.last = SharedSteps.last.then(() => StepPace.yieldAsync());
    return SharedSteps.last;
  }
}
