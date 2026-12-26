/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TeammateIssue } from "@noldova/teamrun.protocol";

@TestClass
export class TeammateIssueTests {
  @TestMethod
  public readsBackWhatItWrites(): void {
    const issue = new TeammateIssue("t1", "github.com", "noldova-com/app", 12, "2026-12-26T08:00:00.000Z", "2026-12-26T09:00:00.000Z");

    Assert.areEqual("{\"teammateId\":\"t1\",\"host\":\"github.com\",\"path\":\"noldova-com/app\",\"number\":12,\"namedAt\":\"2026-12-26T08:00:00.000Z\","
      + "\"newestAt\":\"2026-12-26T09:00:00.000Z\"}",
      JSON.stringify(TeammateIssue.fromJson(issue.toJson()).toJson()));
  }

  @TestMethod
  public refusesABlankTextAndANumberNoIssueHas(): void {
    Assert.throws(() => new TeammateIssue(" ", "h", "o/r", 1, "t", "t"), ArgumentException);
    Assert.throws(() => new TeammateIssue("t1", " ", "o/r", 1, "t", "t"), ArgumentException);
    Assert.throws(() => new TeammateIssue("t1", "h", " ", 1, "t", "t"), ArgumentException);
    Assert.throws(() => new TeammateIssue("t1", "h", "o/r", 1, " ", "t"), ArgumentException);
    Assert.throws(() => new TeammateIssue("t1", "h", "o/r", 1, "t", " "), ArgumentException);
    Assert.throws(() => new TeammateIssue("t1", "h", "o/r", 0, "t", "t"), ArgumentOutOfRangeException);
    Assert.throws(() => new TeammateIssue("t1", "h", "o/r", 1.5, "t", "t"), ArgumentOutOfRangeException);
  }
}
