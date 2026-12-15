/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PullRequestHead, TeammatePullRequest } from "@noldova/teamrun.protocol";

@TestClass
export class TeammatePullRequestTests {
  private static readonly head: PullRequestHead = new PullRequestHead(7, "feature", "https://github.com/noldova-com/app/pull/7");

  @TestMethod
  public readsBackWhatItWritesAndGivesItsPage(): void {
    const own = new TeammatePullRequest("t1", "github.com", "noldova-com/app", TeammatePullRequestTests.head, "2026-12-15T08:00:00.000Z");

    Assert.areEqual(JSON.stringify(own.toJson()), JSON.stringify(TeammatePullRequest.fromJson(own.toJson()).toJson()));
    Assert.areEqual("https://github.com/noldova-com/app/pull/7", own.url);
  }

  @TestMethod
  public refusesABlankText(): void {
    Assert.throws(() => new TeammatePullRequest(" ", "h", "o/r", TeammatePullRequestTests.head, "t"), ArgumentException);
    Assert.throws(() => new TeammatePullRequest("t1", " ", "o/r", TeammatePullRequestTests.head, "t"), ArgumentException);
    Assert.throws(() => new TeammatePullRequest("t1", "h", " ", TeammatePullRequestTests.head, "t"), ArgumentException);
    Assert.throws(() => new TeammatePullRequest("t1", "h", "o/r", TeammatePullRequestTests.head, " "), ArgumentException);
  }
}
