/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IGitHubRepositoryEvent } from "./i-github-repository-event.js";

export interface IGitHubRepositoryEvents {
  waitForSignInsAsync(signal: AbortSignal): Promise<void>;
  readAsync(host: string, path: string, kind: string, since: string | null, signal: AbortSignal): Promise<{
    readonly rows: readonly IGitHubRepositoryEvent[];
    readonly until: string | null;
    readonly restart: string | null;
    readonly repositoryId: string | null;
    readonly accountId: string | null;
    readonly isSignedIn: boolean;
  }>;
  checkActorsAsync(host: string, path: string, repositoryId: string, accountId: string, actorIds: readonly string[], signal: AbortSignal): Promise<{
    readonly state: string;
    readonly writerIds: readonly string[];
  }>;
}
