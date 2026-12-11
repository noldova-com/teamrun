/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IEventTiming } from "./interfaces/i-event-timing.ts";

export class EventWindow {
  public static startedSince(events: readonly IEventTiming[], start: number): readonly IEventTiming[] {
    return events.filter(t => t.startTime >= start);
  }
}
