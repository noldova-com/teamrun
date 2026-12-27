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
    return new PushLogEntry("/a/.git", "/a", "origin", branch, commit, seconds, "0000000");
  }

  private static matchedBy(step: PushStep, entries: readonly PushLogEntry[]): string {
    return step.matchesOf(entries).map(t => `${t.branch}@${t.seconds}`).join();
  }

  @TestMethod
  public takesThePushesACommandNamesWhileItRan(): void {
    const entries = [PushStepTests.entryOf("b", 13), PushStepTests.entryOf("a", 10), PushStepTests.entryOf("a", 9), PushStepTests.entryOf("c", 11),
      PushStepTests.entryOf("b", 14)];

    Assert.areEqual("a@10,b@13", PushStepTests.matchedBy(new PushStep(10_500, 13_200, ["a", "b"], 0, []), entries));
    Assert.areEqual("a@10", PushStepTests.matchedBy(new PushStep(10_500, 12_900, ["a", "b"], 0, []), entries));
  }

  @TestMethod
  public takesNoneWhenGitLoggedMoreThanItMade(): void {
    const entries = [PushStepTests.entryOf("a", 10), PushStepTests.entryOf("a", 11), PushStepTests.entryOf("b", 12)];

    Assert.areEqual("b@12", PushStepTests.matchedBy(new PushStep(10_000, 12_000, ["a", "b"], 0, []), entries));
    Assert.areEqual("a@10,a@11", PushStepTests.matchedBy(new PushStep(10_000, 12_000, ["a", "a"], 0, []), entries));
    Assert.areEqual("b@12", PushStepTests.matchedBy(new PushStep(10_000, 12_000, ["a"], 1, []), entries));
    Assert.areEqual("", PushStepTests.matchedBy(new PushStep(10_000, 12_000, [], 1, []), entries));
    Assert.areEqual("a@10,a@11,b@12", PushStepTests.matchedBy(new PushStep(10_000, 12_000, [], 3, []), entries));
  }

  @TestMethod
  public takesTheOnesItsOutputShowsAndNoOtherOfThoseBranches(): void {
    const entries = [PushStepTests.entryOf("a", 10, "1111111aaa"), PushStepTests.entryOf("b", 11, "2222222bbb"), PushStepTests.entryOf("b", 12, "3333333bbb")];

    Assert.areEqual("b@12", PushStepTests.matchedBy(new PushStep(10_000, 12_000, ["b"], 1, [new ShownPush("b", "3333333")]), entries));
    Assert.areEqual("a@10,b@11", PushStepTests.matchedBy(new PushStep(10_000, 12_000, ["a"], 0, [new ShownPush("b", null)]), entries));
    Assert.areEqual("b@11,b@12", PushStepTests.matchedBy(new PushStep(10_000, 12_000, [], 0, [new ShownPush("b", null), new ShownPush("b", null)]), entries));
    Assert.areEqual("", PushStepTests.matchedBy(new PushStep(10_000, 12_000, [], 1, [new ShownPush("c", null)]), entries));
  }
}
