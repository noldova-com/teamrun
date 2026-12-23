/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HostReference } from "@noldova/git.hosting.protocol";

import { OpenPullRequest } from "../../../src/app/models/open-pull-request";

describe("OpenPullRequest", () => {
  it("gives its last commit as only a part of its commits, and those it is told as all of them", () => {
    const url = "https://github.com/noldova-com/app/pull/7";
    const head = { number: 7, branch: "feature", url };
    const pullRequest = new OpenPullRequest(new HostReference("git-github", "noldova-com", "app", 7), "feature", url, "b");

    expect([pullRequest.last.toJson(), pullRequest.wholeOf(["a", "b"]).toJson()])
      .toEqual([{ ...head, commitIds: ["b"], isWhole: false }, { ...head, commitIds: ["a", "b"], isWhole: true }]);
  });
});
