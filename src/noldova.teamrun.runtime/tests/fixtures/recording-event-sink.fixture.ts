/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IEventSink } from "@noldova/teamrun.core";
import type { Event } from "@noldova/teamrun.protocol";

export class RecordingEventSink implements IEventSink {
  public readonly events: Event[] = [];

  public publish(event: Event): void {
    this.events.push(event);
  }
}
