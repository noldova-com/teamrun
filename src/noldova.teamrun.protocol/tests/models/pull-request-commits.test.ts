/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PullRequestCommits, PullRequestHead } from "@noldova/teamrun.protocol";

@TestClass
export class PullRequestCommitsTests {
  @TestMethod
  public readsBackWhatItWritesWithItsHeadBesideTheCommits(): void {
    const commits = new PullRequestCommits(new PullRequestHead(7, "feature", "https://github.com/noldova-com/app/pull/7"), ["abc", "def"], true);

    Assert.areEqual(JSON.stringify({ number: 7, branch: "feature", url: "https://github.com/noldova-com/app/pull/7", commitIds: ["abc", "def"], isWhole: true }),
      JSON.stringify(PullRequestCommits.fromJson(commits.toJson()).toJson()));
  }
}
