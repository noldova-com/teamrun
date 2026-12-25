/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class PressedLineCase {
  public readonly place: string;
  public readonly steps: readonly MessageDetail[];
  public readonly isAtEnd: boolean;
  public readonly isLastTextOnly: boolean;

  public constructor(place: string, steps: readonly MessageDetail[], isAtEnd: boolean, isLastTextOnly: boolean = false) {
    this.place = place;
    this.steps = steps;
    this.isAtEnd = isAtEnd;
    this.isLastTextOnly = isLastTextOnly;
  }
}
