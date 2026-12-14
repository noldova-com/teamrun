/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";

export class StepPace {
  public static next(size: number, largest: number, milliseconds: number): number {
    return Math.max(1, Math.min(size * 2, largest, Math.floor(size * Resources.reclaimStepMilliseconds / Math.max(milliseconds, 1))));
  }

  public static yieldAsync(): Promise<void> {
    return new Promise<void>(resolve => setImmediate(resolve));
  }
}
