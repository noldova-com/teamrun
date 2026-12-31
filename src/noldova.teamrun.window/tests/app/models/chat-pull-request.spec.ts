/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { BranchPullRequest, CheckState, HostCheck, HostItem, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";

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

  it("names its review, and none for one read by its number", () => {
    const item = PullRequestSamples.item("app", 7, ReferenceState.Open);
    const labels = [PullRequestSamples.answer(item, [], ReviewDecision.Approved)].map(t => ChatPullRequest.of(t)?.reviewLabel);

    expect([...labels, ChatPullRequest.ofItem(item).reviewLabel, ChatPullRequest.ofItem(item).checksState]).toEqual(["Approved", null, null]);
  });

  it("names its newest commit, and none when its host tells no changes", () => {
    const item = PullRequestSamples.item("app", 7, ReferenceState.Open);
    const { reference, kind, state, title, url, createdAt } = item;
    const bare = new HostItem(reference, kind, state, title, url, null, createdAt, null, 0, null);

    expect([ChatPullRequest.ofItem(item).commit, ChatPullRequest.ofItem(bare).commit]).toEqual([PullRequestSamples.changes.headCommit, null]);
  });

  it("refuses a pull request without a review decision", () => {
    expect(() => ChatPullRequest.of(new UndecidedBranchPullRequest(7, ReferenceState.Open))).toThrow(ReviewDecisionMissingException);
  });
});
