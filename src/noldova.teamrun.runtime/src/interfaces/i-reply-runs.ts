/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { RunningReply } from "@noldova/teamrun.core";

export interface IReplyRuns {
  readonly activeRunCount: number;
  readonly runningReplies: readonly RunningReply[];

  onLastingWorkChanged(listener: () => void): () => void;
  waitForIdle(): Promise<void>;
}
