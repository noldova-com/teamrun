/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { HostReference } from "@noldova/git.hosting.protocol";
import { PullRequestCommits, PullRequestHead } from "@noldova/teamrun.protocol";

export class OpenPullRequest {
  public readonly reference: HostReference;
  public readonly branch: string;
  public readonly url: string;
  public readonly headCommit: string;

  public constructor(reference: HostReference, branch: string, url: string, headCommit: string) {
    this.reference = reference;
    this.branch = branch;
    this.url = url;
    this.headCommit = headCommit;
  }

  public get last(): PullRequestCommits {
    return new PullRequestCommits(this.head, [this.headCommit], false);
  }

  public wholeOf(commitIds: readonly string[]): PullRequestCommits {
    return new PullRequestCommits(this.head, commitIds, true);
  }

  private get head(): PullRequestHead {
    return new PullRequestHead(this.reference.number, this.branch, this.url);
  }
}
