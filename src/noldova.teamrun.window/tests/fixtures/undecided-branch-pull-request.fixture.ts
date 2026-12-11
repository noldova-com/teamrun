/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BranchPullRequest, type ReferenceState, type ReviewDecision } from "@noldova/git.hosting.protocol";

import { PullRequestSamples } from "./pull-request-samples.fixture";

export class UndecidedBranchPullRequest extends BranchPullRequest {
  public override readonly reviewDecision: ReviewDecision | null = null;

  public constructor(number: number, state: ReferenceState) {
    super(PullRequestSamples.item("app", number, state), []);
  }
}
