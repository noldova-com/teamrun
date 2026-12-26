/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ReferenceState } from "@noldova/git.hosting.protocol";

import { PullRequestLookMissingException } from "../../../src/app/exceptions/pull-request-look-missing.exception";
import { PullRequestLooks } from "../../../src/app/services/pull-request-looks";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";

describe("PullRequestLooks", () => {
  it("groups pull requests by state, open, draft, merged and then closed, leaving out a state without one, and says each group's count", () => {
    const groups = PullRequestLooks.groupsOf([PullRequestSamples.chatPullRequest(1, ReferenceState.Closed),
      PullRequestSamples.chatPullRequest(2, ReferenceState.Draft), PullRequestSamples.chatPullRequest(3, ReferenceState.Draft),
      PullRequestSamples.chatPullRequest(4, ReferenceState.Open)]);

    expect(groups.map(t => [t.state, t.count])).toEqual([[ReferenceState.Open, 1], [ReferenceState.Draft, 2], [ReferenceState.Closed, 1]]);
    expect(groups.every(t => t.mask.startsWith("url(\"data:image/svg+xml") && t.color.startsWith("light-dark("))).toBe(true);
    expect(PullRequestLooks.labelOf(groups)).toBe("1 open pull request, 2 draft pull requests, 1 closed pull request");
  });

  it("gives an open issue GitHub's own icon and color", () => {
    const [issue, pullRequest] = [PullRequestLooks.openIssue(), PullRequestLooks.groupOf(ReferenceState.Open, 1)];

    expect([issue.mask.startsWith("url(\"data:image/svg+xml"), issue.mask === pullRequest.mask, issue.color === pullRequest.color]).toEqual([true, false, true]);
  });

  it("refuses a state the GitHub module has no pull request look for", () => {
    expect(() => PullRequestLooks.groupOf(ReferenceState.ClosedDone, 1)).toThrow(PullRequestLookMissingException);
  });
});
