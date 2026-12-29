/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TaskEnd } from "@noldova/teamrun.core";

import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";

export class SavingTaskListener extends RecordingTurnListener {
  public readonly saved: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public override async onTaskEndedAsync(end: TaskEnd): Promise<void> {
    await super.onTaskEndedAsync(end);
    await this.saved.promise;
  }
}
