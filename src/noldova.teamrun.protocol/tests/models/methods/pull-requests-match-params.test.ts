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
  public namesTheForkWhosePushesItsPullRequestsComeFrom(): void {
    const own = new PullRequestCommits(new PullRequestHead(7, "feature", "https://github.com/noldova-com/app/pull/7"), ["abc"], false);
    const forked = new PullRequestCommits(new PullRequestHead(8, "dev/app-2:feature", "https://github.com/noldova-com/app/pull/8"), ["abc"], false);
    const plain = PullRequestsMatchParams.fromJson(new PullRequestsMatchParams("github.com", "noldova-com/app", [own]).toJson());
    const fork = PullRequestsMatchParams.fromJson(new PullRequestsMatchParams("github.com", "noldova-com/app", [forked], null, "dev/app").toJson());

    Assert.isNull(plain.forkPath);
    Assert.areEqual("noldova-com/app feature", `${plain.pushedPath} ${plain.pushedBranchOf(own)}`);
    Assert.areEqual("dev/app dev/app feature", `${fork.forkPath} ${fork.pushedPath} ${fork.pushedBranchOf(forked)}`);
  }

  @TestMethod
  public refusesABlankText(): void {
    Assert.throws(() => new PullRequestsMatchParams(" ", "o/r", []), ArgumentException);
    Assert.throws(() => new PullRequestsMatchParams("h", " ", []), ArgumentException);
    Assert.throws(() => new PullRequestsMatchParams("h", "o/r", [], null, " "), ArgumentException);
  }
}
