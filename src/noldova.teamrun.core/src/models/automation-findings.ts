/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AutomationEvent } from "./automation-event.js";

export class AutomationFindings {
  public readonly events: readonly AutomationEvent[];
  public readonly cursor: string;
  public readonly isRestarted: boolean;

  public constructor(events: readonly AutomationEvent[], cursor: string, isRestarted: boolean) {
    this.events = [...events];
    this.cursor = cursor;
    this.isRestarted = isRestarted;
  }
}
