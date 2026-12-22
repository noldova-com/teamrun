/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITimer } from "@noldova/teamrun.core";

export class ActingDelayTimer implements ITimer {
  public readonly delays: number[] = [];
  private readonly act: () => void;

  public constructor(act: () => void) {
    this.act = act;
  }

  public now(): number {
    return 0;
  }

  public delayAsync(milliseconds: number): Promise<void> {
    this.delays.push(milliseconds);
    this.act();
    return Promise.resolve();
  }
}
