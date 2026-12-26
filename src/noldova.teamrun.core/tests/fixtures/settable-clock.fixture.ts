/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IClock } from "@noldova/teamrun.core";

export class SettableClock implements IClock {
  public time: number = 0;

  public now(): number {
    return this.time;
  }
}
