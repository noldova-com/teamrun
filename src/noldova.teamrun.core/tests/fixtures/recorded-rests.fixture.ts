/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ITimer, StepPace } from "@noldova/teamrun.core";

export class RecordedRests implements ITimer {
  public static readonly REST: string = "rest";
  private static readonly TURNS: number = 4;
  public readonly events: string[] = [];

  public static pace(): StepPace {
    return new StepPace(new RecordedRests());
  }

  public now(): number {
    return 0;
  }

  public async delayAsync(milliseconds: number): Promise<void> {
    for (let turn = 0; turn < RecordedRests.TURNS; turn++)
      await new Promise<void>(resolve => setImmediate(resolve));
    if (milliseconds > 0)
      this.events.push(RecordedRests.REST);
  }
}
