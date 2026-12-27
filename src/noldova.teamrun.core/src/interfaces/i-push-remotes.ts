/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushRemote } from "../models/push-remote.js";

export interface IPushRemotes {
  readonly isReady: boolean;
  readonly hasMessages: boolean;
  readAsync(folder: string, remote: string): Promise<PushRemote | null>;
  readMessagesAsync(folder: string, remote: string, branch: string, commitId: string, previousCommitId: string | null): Promise<readonly string[] | null>;
}
