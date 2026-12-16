/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PullRequestHead, PushedRepository, TeammatePullRequest, TeammatePullRequestList } from "@noldova/teamrun.protocol";

@TestClass
export class TeammatePullRequestListTests {
  @TestMethod
  public keepsItsValuesThroughJson(): void {
    const own = new TeammatePullRequest("t1", "github.com", "noldova-com/app", new PullRequestHead(7, "feature", "https://github.com/noldova-com/app/pull/7"),
      "2026-12-15T08:00:00.000Z");
    const list = new TeammatePullRequestList([own], [new PushedRepository("github.com", "noldova-com/app")], ["/work/app"]);

    Assert.areEqual(JSON.stringify(list.toJson()), JSON.stringify(TeammatePullRequestList.fromJson(list.toJson()).toJson()));
  }

  @TestMethod
  public refusesAnAnswerThatDoesntSayWhichFoldersAreUnread(): void {
    Assert.throws(() => TeammatePullRequestList.fromJson({ pullRequests: [], repositories: [] }), JsonException);
  }
}
