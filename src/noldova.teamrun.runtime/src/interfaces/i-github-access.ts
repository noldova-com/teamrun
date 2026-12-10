/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { GitHubRepositoryQuery } from "../models/github-repository-query.js";
import type { IGitHubGrant } from "./i-github-grant.js";
import type { IGitHubRefusal } from "./i-github-refusal.js";

export interface IGitHubAccess {
  accessAsync(signal: AbortSignal): Promise<IGitHubGrant | IGitHubRefusal>;
  // Absent from a GitHub module older than the one with several accounts.
  accessForAsync?(repository: GitHubRepositoryQuery, signal: AbortSignal): Promise<IGitHubGrant | IGitHubRefusal>;
}
