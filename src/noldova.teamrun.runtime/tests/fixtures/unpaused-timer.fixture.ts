/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITimer } from "@noldova/teamrun.core";

export class UnpausedTimer implements ITimer {
  public now(): number {
    return performance.now();
  }

  public async delayAsync(): Promise<void> {
    await new Promise<void>(resolve => setImmediate(resolve));
  }
}
