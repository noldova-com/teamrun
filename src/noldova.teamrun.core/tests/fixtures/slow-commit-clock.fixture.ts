/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IClock } from "@noldova/teamrun.core";

export class SlowCommitClock implements IClock {
  private static readonly COMMIT: number = 40;
  private time: number = 0;

  public now(): number {
    return this.time;
  }

  public commit(): void {
    this.time += SlowCommitClock.COMMIT;
  }
}
