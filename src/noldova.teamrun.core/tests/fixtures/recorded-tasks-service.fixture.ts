/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { BackgroundTasksService } from "@noldova/teamrun.core";

import type { RecordingEventListener } from "./recording-event-listener.fixture.js";

export class RecordedTasksService {
  public readonly service: BackgroundTasksService;
  public readonly listener: RecordingEventListener;

  public constructor(service: BackgroundTasksService, listener: RecordingEventListener) {
    this.service = service;
    this.listener = listener;
  }
}
