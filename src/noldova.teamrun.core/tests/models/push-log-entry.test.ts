/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PushLogEntry } from "@noldova/teamrun.core";

@TestClass
export class PushLogEntryTests {
  @TestMethod
  public givesItsTimeAsAnIsoTimestampAndStartsNoBranchUnlessTold(): void {
    Assert.areEqual("1970-01-01T00:00:10.000Z", new PushLogEntry("/a/.git", "/a", "origin", "b", "abcdef0", 10).pushedAt);
    Assert.areEqual("false,true", [false, true].map(t => new PushLogEntry("/a/.git", "/a", "origin", "b", "abcdef0", 10, t).isStart).join());
    Assert.isFalse(new PushLogEntry("/a/.git", "/a", "origin", "b", "abcdef0", 10).isStart);
  }
}
