/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class FoldedStepsCase {
  public readonly place: string;
  public readonly steps: readonly MessageDetail[];
  public readonly isOpenedBefore: boolean;

  public constructor(place: string, steps: readonly MessageDetail[], isOpenedBefore: boolean) {
    this.place = place;
    this.steps = steps;
    this.isOpenedBefore = isOpenedBefore;
  }
}
