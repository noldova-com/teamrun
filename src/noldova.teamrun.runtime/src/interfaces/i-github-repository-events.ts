/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IGitHubRepositoryEvent } from "./i-github-repository-event.js";

export interface IGitHubRepositoryEvents {
  readAsync(host: string, path: string, kind: string, since: string | null, signal: AbortSignal): Promise<{
    readonly rows: readonly IGitHubRepositoryEvent[];
    readonly until: string | null;
    readonly isRestarted: boolean;
    readonly isSignedIn: boolean;
  }>;
}
