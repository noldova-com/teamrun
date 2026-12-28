/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";
import type { PullRequestHead } from "@noldova/teamrun.protocol";

import type { PullRequestBranch } from "./pull-request-branch";
import type { PullRequestRead } from "./pull-request-read";

export class FollowedPullRequest {
  public readonly head: PullRequestHead;
  public readonly branch: PullRequestBranch;
  public readonly read: Signal<PullRequestRead | null>;
  public readonly isListed: boolean;
  public readonly isKept: boolean;

  public constructor(head: PullRequestHead, branch: PullRequestBranch, read: Signal<PullRequestRead | null>, isListed: boolean,
    isKept: boolean) {
    this.head = head;
    this.branch = branch;
    this.read = read;
    this.isListed = isListed;
    this.isKept = isKept;
  }
}
