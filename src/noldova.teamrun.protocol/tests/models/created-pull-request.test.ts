/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CreatedPullRequest } from "@noldova/teamrun.protocol";

@TestClass
export class CreatedPullRequestTests {
  private static readonly created: CreatedPullRequest = new CreatedPullRequest("c1", "github.com", "noldova-com/app", 7, "feature",
    "https://github.com/noldova-com/app/pull/7", "2026-12-11T08:00:00.000Z");

  @TestMethod
  public roundTripsThroughJsonAndNamesABadValuesPath(): void {
    const json = CreatedPullRequestTests.created.toJson();

    const read = CreatedPullRequest.fromJson(json);
    const bad = Assert.throws(() => CreatedPullRequest.fromJson({ ...json, branch: " " }, "$.pullRequests.0"), JsonException);

    Assert.areEqual(JSON.stringify(json), JSON.stringify(read.toJson()));
    Assert.areEqual(JSON.stringify({ chatId: "c1", host: "github.com", path: "noldova-com/app", number: 7, branch: "feature",
      url: "https://github.com/noldova-com/app/pull/7", createdAt: "2026-12-11T08:00:00.000Z" }), JSON.stringify(json));
    Assert.areEqual("$.pullRequests.0.branch", bad.path);
  }

  @TestMethod
  public refusesABlankTextAndANumberBelowOne(): void {
    Assert.throws(() => new CreatedPullRequest(" ", "github.com", "o/r", 1, "b", "u", "t"), ArgumentException);
    Assert.throws(() => new CreatedPullRequest("c1", "", "o/r", 1, "b", "u", "t"), ArgumentException);
    Assert.throws(() => new CreatedPullRequest("c1", "github.com", " ", 1, "b", "u", "t"), ArgumentException);
    Assert.throws(() => new CreatedPullRequest("c1", "github.com", "o/r", 1, "", "u", "t"), ArgumentException);
    Assert.throws(() => new CreatedPullRequest("c1", "github.com", "o/r", 1, "b", " ", "t"), ArgumentException);
    Assert.throws(() => new CreatedPullRequest("c1", "github.com", "o/r", 1, "b", "u", ""), ArgumentException);
    Assert.throws(() => new CreatedPullRequest("c1", "github.com", "o/r", 0, "b", "u", "t"), ArgumentOutOfRangeException);
    Assert.throws(() => new CreatedPullRequest("c1", "github.com", "o/r", 1.5, "b", "u", "t"), ArgumentOutOfRangeException);
  }
}
