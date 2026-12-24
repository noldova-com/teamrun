/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class EarlierStepsCase {
  public readonly place: string;
  public readonly steps: readonly MessageDetail[];
  public readonly isRedrawn: boolean;

  public constructor(place: string, steps: readonly MessageDetail[], isRedrawn: boolean) {
    this.place = place;
    this.steps = steps;
    this.isRedrawn = isRedrawn;
  }
}
