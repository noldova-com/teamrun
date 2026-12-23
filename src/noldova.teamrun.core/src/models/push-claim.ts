/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CreatedPullRequest } from "@noldova/teamrun.protocol";

import type { BranchPush } from "./branch-push.js";

export class PushClaim {
  public readonly push: BranchPush;
  public readonly released: readonly CreatedPullRequest[];

  public constructor(push: BranchPush, released: readonly CreatedPullRequest[]) {
    this.push = push;
    this.released = [...released];
  }
}
