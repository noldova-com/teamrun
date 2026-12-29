/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class BusyTime {
  public readonly from: number;
  public readonly to: number | null;

  public constructor(from: number, to: number | null = null) {
    this.from = from;
    this.to = to;
  }

  public endedBy(now: number): BusyTime {
    return Object.isNull(this.to) ? new BusyTime(this.from, now) : this;
  }
}
