/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PullRequestTextParams, TeammateIssueList } from "@noldova/teamrun.protocol";

export interface ITeammateIssuesService {
  listAsync(): Promise<TeammateIssueList>;
  saveTextAsync(params: PullRequestTextParams): Promise<void>;
  settleAsync(params: TeammateIssueList): Promise<void>;
}
