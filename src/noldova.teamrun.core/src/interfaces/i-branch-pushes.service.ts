/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PullRequestsMatch, PullRequestsMatchParams, PushedRepositoryList } from "@noldova/teamrun.protocol";

export interface IBranchPushesService {
  listRepositoriesAsync(): Promise<PushedRepositoryList>;
  matchAsync(params: PullRequestsMatchParams): Promise<PullRequestsMatch>;
}
