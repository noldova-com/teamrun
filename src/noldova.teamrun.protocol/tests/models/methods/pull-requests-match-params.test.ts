/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PullRequestCommits, PullRequestHead, PullRequestsMatchParams } from "@noldova/teamrun.protocol";

@TestClass
export class PullRequestsMatchParamsTests {
  @TestMethod
  public readsBackWhatItWritesWithAndWithoutABranchToGoOnAfter(): void {
    const commits = new PullRequestCommits(new PullRequestHead(7, "feature", "https://github.com/noldova-com/app/pull/7"), ["abc"], false);
    const params = new PullRequestsMatchParams("github.com", "noldova-com/app", [commits], "last");

    Assert.areEqual(JSON.stringify(params.toJson()), JSON.stringify(PullRequestsMatchParams.fromJson(params.toJson()).toJson()));
    Assert.areEqual("last", PullRequestsMatchParams.fromJson(params.toJson()).afterBranch);
    Assert.isNull(PullRequestsMatchParams.fromJson(new PullRequestsMatchParams("h", "o/r", []).toJson()).afterBranch);
  }

  @TestMethod
  public refusesABlankText(): void {
    Assert.throws(() => new PullRequestsMatchParams(" ", "o/r", []), ArgumentException);
    Assert.throws(() => new PullRequestsMatchParams("h", " ", []), ArgumentException);
  }
}
