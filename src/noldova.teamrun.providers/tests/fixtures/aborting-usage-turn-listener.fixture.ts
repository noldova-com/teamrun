/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ReplyUsage } from "@noldova/teamrun.protocol";

import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";

export class AbortingUsageTurnListener extends RecordingTurnListener {
  public readonly controller: AbortController = new AbortController();

  public override onUsageAsync(usage: ReplyUsage): Promise<void> {
    this.controller.abort();
    return super.onUsageAsync(usage);
  }
}
