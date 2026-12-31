/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";
import { StepPace } from "./step-pace.js";

export class SharedSteps {
  private static last: Promise<void> = Promise.resolve();
  private begun: number = performance.now();

  private constructor() {
  }

  public static async startAsync(): Promise<SharedSteps> {
    await SharedSteps.takeTurnAsync();
    return new SharedSteps();
  }

  public async nextAsync(): Promise<void> {
    await SharedSteps.takeTurnAsync();
    this.begun = performance.now();
  }

  public async nextWhenLongAsync(): Promise<void> {
    if (performance.now() - this.begun >= Resources.sharedStepMilliseconds)
      await this.nextAsync();
  }

  private static takeTurnAsync(): Promise<void> {
    SharedSteps.last = SharedSteps.last.then(() => StepPace.yieldAsync());
    return SharedSteps.last;
  }
}
