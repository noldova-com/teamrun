/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CheckState, HostChanges, HostItem, HostReference, ReferenceKind, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";

import { TeammatePullRequest } from "../../../src/app/models/teammate-pull-request";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("TeammatePullRequest", () => {
  it("keeps a folder's pull request with its checks and review", () => {
    const pull = new HostItem(new HostReference("git-github", "octocat", "hello-world", 42), ReferenceKind.PullRequest, ReferenceState.Open, "Fix the greeting",
      "https://github.com/octocat/hello-world/pull/42", null, Date.parse(SampleData.timestamp), null, 0, new HostChanges(106, 1, 7, "fix", "main", "7fd1a60b01f91b314f59955a4e4d4e80d8edf11d"));
    const item = new TeammatePullRequest("D:/repo", pull, CheckState.Running, ReviewDecision.Approved);

    expect([item.folder, item.pullRequest, item.checksState, item.reviewDecision]).toEqual(["D:/repo", pull, CheckState.Running, ReviewDecision.Approved]);
  });
});
