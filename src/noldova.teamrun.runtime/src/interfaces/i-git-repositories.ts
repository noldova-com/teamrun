/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IGitRemoteAddress } from "./i-git-remote-address.js";

export interface IGitRepositories {
  readRemoteAsync(folder: string, name: string, signal: AbortSignal): Promise<IGitRemoteAddress | null>;
}
