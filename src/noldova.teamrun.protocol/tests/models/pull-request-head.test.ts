/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PullRequestHead } from "@noldova/teamrun.protocol";

@TestClass
export class PullRequestHeadTests {
  @TestMethod
  public readsBackWhatItWrites(): void {
    const head = new PullRequestHead(7, "feature", "https://github.com/noldova-com/app/pull/7");

    Assert.areEqual(JSON.stringify({ number: 7, branch: "feature", url: "https://github.com/noldova-com/app/pull/7" }), JSON.stringify(PullRequestHead.fromJson(head.toJson()).toJson()));
  }

  @TestMethod
  public refusesABlankTextAndANumberThatIsNone(): void {
    Assert.throws(() => new PullRequestHead(0, "b", "u"), ArgumentOutOfRangeException);
    Assert.throws(() => new PullRequestHead(1, " ", "u"), ArgumentException);
    Assert.throws(() => new PullRequestHead(1, "b", " "), ArgumentException);
  }
}
