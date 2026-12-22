/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";

import type { PullRequestBranch } from "./pull-request-branch";
import type { PullRequestRead } from "./pull-request-read";

export class FollowedBranch {
  public readonly branch: PullRequestBranch;
  public readonly read: Signal<PullRequestRead | null>;

  public constructor(branch: PullRequestBranch, read: Signal<PullRequestRead | null>) {
    this.branch = branch;
    this.read = read;
  }
}
