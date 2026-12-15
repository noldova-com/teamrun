/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PullRequestHead, PullRequestsMatch, PullRequestsMatchParams, PushedRepository, PushedRepositoryList, TeammatePullRequest } from "@noldova/teamrun.protocol";

@TestClass
export class PushedPullRequestsTests {
  private static readonly head: PullRequestHead = new PullRequestHead(7, "feature", "https://github.com/noldova-com/app/pull/7");

  @TestMethod
  public readsEachModelBackAsItWasWritten(): void {
    const repositories = new PushedRepositoryList([new PushedRepository("github.com", "noldova-com/app")]);
    const params = new PullRequestsMatchParams("github.com", "noldova-com/app", [PushedPullRequestsTests.head], "last");
    const match = new PullRequestsMatch(["left"]);
    const own = new TeammatePullRequest("t1", "github.com", "noldova-com/app", PushedPullRequestsTests.head, "2026-12-15T08:00:00.000Z");

    Assert.areEqual(JSON.stringify(repositories.toJson()), JSON.stringify(PushedRepositoryList.fromJson(repositories.toJson()).toJson()));
    Assert.areEqual(JSON.stringify(params.toJson()), JSON.stringify(PullRequestsMatchParams.fromJson(params.toJson()).toJson()));
    Assert.areEqual("last", PullRequestsMatchParams.fromJson(params.toJson()).afterBranch);
    Assert.isNull(PullRequestsMatchParams.fromJson(new PullRequestsMatchParams("h", "o/r", []).toJson()).afterBranch);
    Assert.areEqual('{"unmatchedBranches":["left"]}', JSON.stringify(PullRequestsMatch.fromJson(match.toJson()).toJson()));
    Assert.areEqual(JSON.stringify(own.toJson()), JSON.stringify(TeammatePullRequest.fromJson(own.toJson()).toJson()));
    Assert.areEqual("https://github.com/noldova-com/app/pull/7", own.url);
    Assert.areEqual("noldova-com/app", PushedRepository.fromJson({ host: "github.com", path: "noldova-com/app" }).path);
    Assert.areEqual(7, PullRequestHead.fromJson(PushedPullRequestsTests.head.toJson()).number);
  }

  @TestMethod
  public refusesABlankTextAndANumberThatIsNone(): void {
    Assert.throws(() => new PushedRepository(" ", "o/r"), ArgumentException);
    Assert.throws(() => new PushedRepository("h", " "), ArgumentException);
    Assert.throws(() => new PullRequestHead(0, "b", "u"), ArgumentOutOfRangeException);
    Assert.throws(() => new PullRequestHead(1, " ", "u"), ArgumentException);
    Assert.throws(() => new PullRequestHead(1, "b", " "), ArgumentException);
    Assert.throws(() => new PullRequestsMatchParams(" ", "o/r", []), ArgumentException);
    Assert.throws(() => new PullRequestsMatchParams("h", " ", []), ArgumentException);
    Assert.throws(() => new TeammatePullRequest(" ", "h", "o/r", PushedPullRequestsTests.head, "t"), ArgumentException);
    Assert.throws(() => new TeammatePullRequest("t1", " ", "o/r", PushedPullRequestsTests.head, "t"), ArgumentException);
    Assert.throws(() => new TeammatePullRequest("t1", "h", " ", PushedPullRequestsTests.head, "t"), ArgumentException);
    Assert.throws(() => new TeammatePullRequest("t1", "h", "o/r", PushedPullRequestsTests.head, " "), ArgumentException);
    Assert.throws(() => PushedRepositoryList.fromJson({ repositories: [{ host: "h" }] }), JsonException);
  }
}
