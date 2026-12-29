/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PlanWindowName } from "@noldova/teamrun.protocol";

export class RefusedWindow {
  public readonly name: PlanWindowName;
  public readonly percent: number;

  public constructor(name: PlanWindowName, percent: number) {
    this.name = name;
    this.percent = percent;
  }
}
