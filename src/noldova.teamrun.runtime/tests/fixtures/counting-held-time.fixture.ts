/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IHeldTime } from "@noldova/teamrun.core";

export class CountingHeldTime implements IHeldTime {
  public reads: number = 0;

  public get heldTime(): number {
    this.reads++;
    return 0;
  }
}
