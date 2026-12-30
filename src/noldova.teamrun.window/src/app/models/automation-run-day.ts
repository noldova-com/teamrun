/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AutomationRun } from "@noldova/teamrun.protocol";

export class AutomationRunDay {
  public readonly label: string;
  public readonly runs: readonly AutomationRun[];

  public constructor(label: string, runs: readonly AutomationRun[]) {
    this.label = label;
    this.runs = runs;
  }
}
