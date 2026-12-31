/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {
  CreatedPullRequestList, PullRequestEndParams, PullRequestsMatch, PullRequestsMatchParams, PullRequestsOpenParams, PushedRepositoryList,
  TeammatePullRequestList
} from "@noldova/teamrun.protocol";

export interface IBranchPushesService {
  listRepositoriesAsync(): Promise<PushedRepositoryList>;
  listOfTeammateAsync(teammateId: string): Promise<TeammatePullRequestList>;
  matchAsync(params: PullRequestsMatchParams): Promise<PullRequestsMatch>;
  noteOpenAsync(params: PullRequestsOpenParams): Promise<CreatedPullRequestList>;
  endAsync(params: PullRequestEndParams): Promise<void>;
}
