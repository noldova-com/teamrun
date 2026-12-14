/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITimer } from "@noldova/teamrun.core";

export class RecordedRests implements ITimer {
  public static readonly REST: string = "rest";
  public readonly events: string[] = [];

  public now(): number {
    return 0;
  }

  public delayAsync(milliseconds: number): Promise<void> {
    if (milliseconds > 0)
      this.events.push(RecordedRests.REST);
    return new Promise<void>(resolve => setImmediate(resolve));
  }
}
