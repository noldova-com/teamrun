/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IGitRemoteAddress } from "./i-git-remote-address.js";

export interface IGitRepositories {
  readPushedMessagesAsync?(folder: string, remote: string, branch: string, commit: string, signal: AbortSignal,
    previous: string | null): Promise<readonly string[] | null>;
  readRemoteAsync(folder: string, name: string, signal: AbortSignal): Promise<IGitRemoteAddress | null>;
}
