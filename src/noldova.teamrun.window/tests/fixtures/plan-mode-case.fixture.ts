/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PlanModeCase {
  public readonly kind: string;
  public readonly chosenMode: string | null;
  public readonly planMode: string | null;
  public readonly mode: string;

  public constructor(kind: string, chosenMode: string | null, planMode: string | null, mode: string) {
    this.kind = kind;
    this.chosenMode = chosenMode;
    this.planMode = planMode;
    this.mode = mode;
  }
}
