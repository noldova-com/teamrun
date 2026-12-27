/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PullRequestsMatch } from "@noldova/teamrun.protocol";

@TestClass
export class PullRequestsMatchTests {
  @TestMethod
  public readsBackWhatItWrites(): void {
    Assert.areEqual("{\"unmatchedBranches\":[\"left\"],\"undecided\":[\"https://github.com/pull/1\"],\"unreadTexts\":[\"https://github.com/pull/2\"]}",
      JSON.stringify(PullRequestsMatch.fromJson(new PullRequestsMatch(["left"], ["https://github.com/pull/1"], ["https://github.com/pull/2"]).toJson()).toJson()));
    Assert.areEqual(0, new PullRequestsMatch([], []).unreadTexts.length);
  }
}
