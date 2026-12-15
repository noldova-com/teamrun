/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { HostPullRequestCommitIds } from "@noldova/git.hosting.protocol";

export class KnownCommits {
  public readonly headCommit: string;
  public readonly commits: HostPullRequestCommitIds;

  public constructor(headCommit: string, commits: HostPullRequestCommitIds) {
    this.headCommit = headCommit;
    this.commits = commits;
  }
}
