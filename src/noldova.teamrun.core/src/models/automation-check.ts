/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AutomationPlace } from "../enums/automation-place.js";

export class AutomationCheck {
  public readonly place: AutomationPlace;
  public readonly writerIds: readonly string[];

  public constructor(place: AutomationPlace, writerIds: readonly string[]) {
    this.place = place;
    this.writerIds = [...writerIds];
  }
}
