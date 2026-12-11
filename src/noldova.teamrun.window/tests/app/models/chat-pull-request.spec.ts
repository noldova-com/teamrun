/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { BranchPullRequest, CheckState, HostCheck, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";

import { ReviewDecisionMissingException } from "../../../src/app/exceptions/review-decision-missing.exception";
import { ChatPullRequest } from "../../../src/app/models/chat-pull-request";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { UndecidedBranchPullRequest } from "../../fixtures/undecided-branch-pull-request.fixture";

describe("ChatPullRequest", () => {
  it("reads a branch's pull request with its checks and review, and no pull request as none", () => {
    const read = ChatPullRequest.of(new BranchPullRequest(PullRequestSamples.item("app", 7, ReferenceState.Open), [new HostCheck("build",
      CheckState.Running, null)], ReviewDecision.Approved));

    expect([read?.item.title, read?.checksState, read?.reviewDecision, read?.isChecking]).toEqual(["Change 7", CheckState.Running, ReviewDecision.Approved,
      true]);
    expect(ChatPullRequest.of(new BranchPullRequest(null, []))).toBeNull();
  });

  it("refuses a pull request without a review decision", () => {
    expect(() => ChatPullRequest.of(new UndecidedBranchPullRequest(7, ReferenceState.Open))).toThrow(ReviewDecisionMissingException);
  });
});
