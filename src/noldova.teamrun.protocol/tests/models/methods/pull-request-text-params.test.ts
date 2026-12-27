/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PullRequestTextParams } from "@noldova/teamrun.protocol";

@TestClass
export class PullRequestTextParamsTests {
  @TestMethod
  public readsBackWhatItWritesAndRefusesABlankName(): void {
    Assert.areEqual("{\"host\":\"github.com\",\"path\":\"o/r\",\"url\":\"https://github.com/o/r/pull/1\",\"commitId\":\"abc\",\"text\":\"\"}",
      JSON.stringify(PullRequestTextParams.fromJson(
        new PullRequestTextParams("github.com", "o/r", "https://github.com/o/r/pull/1", "abc", "").toJson()).toJson()));
    Assert.throws(() => new PullRequestTextParams(" ", "o/r", "u", "c", "text"), ArgumentException);
    Assert.throws(() => new PullRequestTextParams("h", " ", "u", "c", "text"), ArgumentException);
    Assert.throws(() => new PullRequestTextParams("h", "o/r", " ", "c", "text"), ArgumentException);
    Assert.throws(() => new PullRequestTextParams("h", "o/r", "u", " ", "text"), ArgumentException);
  }
}
