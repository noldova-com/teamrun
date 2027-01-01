/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NodeTimer } from "@noldova/teamrun.core";
import { Resources } from "@noldova/teamrun.providers";

export class SkippedToolsWaitTimer extends NodeTimer {
  public override delayAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    return milliseconds === Resources.teamRunToolsWait ? Promise.resolve() : super.delayAsync(milliseconds, signal);
  }
}
