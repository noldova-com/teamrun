/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PushLogEntry, PushStep, ShownPush } from "@noldova/teamrun.core";

@TestClass
export class PushStepTests {
  private static entryOf(branch: string, seconds: number, commit: string = "abcdef0"): PushLogEntry {
    return new PushLogEntry("/a/.git", "/a", "origin", branch, commit, seconds);
  }

  private static matchedBy(step: PushStep, entries: readonly PushLogEntry[]): string {
    return step.matchesOf(entries).map(t => `${t.branch}@${t.seconds}`).join();
  }

  @TestMethod
  public takesEveryPushACommandNamesWhileItRan(): void {
    const step = new PushStep(10_500, 13_200, true, ["a", "b"], 0, []);
    const entries = [PushStepTests.entryOf("b", 13), PushStepTests.entryOf("a", 10), PushStepTests.entryOf("a", 9), PushStepTests.entryOf("c", 11),
      PushStepTests.entryOf("b", 14)];

    Assert.areEqual("a@10,b@13", PushStepTests.matchedBy(step, entries));
  }

  @TestMethod
  public leavesAPushGitLoggedInTheSecondAfterTheCommandEnded(): void {
    const entries = [PushStepTests.entryOf("b", 12), PushStepTests.entryOf("b", 13)];

    Assert.areEqual("b@12", PushStepTests.matchedBy(new PushStep(10_500, 12_200, true, ["b"], 0, []), entries));
  }

  @TestMethod
  public takesOneOfAnyBranchForEachPushThatNamesNoneUnlessTheOutputShowsWhich(): void {
    const entries = [PushStepTests.entryOf("a", 10, "1111111aaa"), PushStepTests.entryOf("b", 11, "2222222bbb"), PushStepTests.entryOf("b", 12, "3333333bbb")];

    Assert.areEqual("a@10", PushStepTests.matchedBy(new PushStep(10_000, 12_000, true, [], 1, []), entries));
    Assert.areEqual("a@10,b@11", PushStepTests.matchedBy(new PushStep(10_000, 12_000, true, [], 2, []), entries));
    Assert.areEqual("", PushStepTests.matchedBy(new PushStep(10_000, 12_000, true, [], 0, []), entries));
    Assert.areEqual("b@11", PushStepTests.matchedBy(new PushStep(10_000, 12_000, true, [], 1, [new ShownPush("b", "2222222")]), entries));
    Assert.areEqual("a@10,b@11,b@12", PushStepTests.matchedBy(new PushStep(10_000, 12_000, true, ["a"], 1, [new ShownPush("b", null)]), entries));
    Assert.areEqual("", PushStepTests.matchedBy(new PushStep(10_000, 12_000, true, ["other"], 0, []), entries));
  }

  @TestMethod
  public takesOnlyTheFirstOfEachNamedPushWhenItsEndIsNotKnown(): void {
    const entries = [PushStepTests.entryOf("a", 30), PushStepTests.entryOf("a", 12), PushStepTests.entryOf("c", 13), PushStepTests.entryOf("d", 14),
      PushStepTests.entryOf("b", 15), PushStepTests.entryOf("b", 40)];

    Assert.areEqual("a@12,c@13,b@15", PushStepTests.matchedBy(new PushStep(10_000, 60_000, false, ["a", "b"], 1, []), entries));
  }
}
