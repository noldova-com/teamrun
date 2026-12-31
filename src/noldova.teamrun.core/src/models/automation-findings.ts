/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AutomationPlace } from "../enums/automation-place.js";
import type { AutomationEvent } from "./automation-event.js";
import type { AutomationOrigin } from "./automation-origin.js";

export class AutomationFindings {
  public readonly events: readonly AutomationEvent[];
  public readonly cursor: string;
  public readonly place: AutomationPlace;
  public readonly origin: AutomationOrigin;

  public constructor(events: readonly AutomationEvent[], cursor: string, place: AutomationPlace, origin: AutomationOrigin) {
    this.events = [...events];
    this.cursor = cursor;
    this.place = place;
    this.origin = origin;
  }
}
