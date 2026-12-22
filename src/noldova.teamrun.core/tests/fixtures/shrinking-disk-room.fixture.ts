/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DiskRoom } from "@noldova/teamrun.core";

export class ShrinkingDiskRoom extends DiskRoom {
  private steps: number;

  public constructor(folder: string, steps: number) {
    super(folder, Number.MAX_SAFE_INTEGER);
    this.steps = steps;
  }

  public override require(): void {
    if (this.steps > 0)
      this.steps--;
    else
      super.require();
  }
}
