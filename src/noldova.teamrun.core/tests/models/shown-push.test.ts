/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PushLogEntry, ShownPush } from "@noldova/teamrun.core";

@TestClass
export class ShownPushTests {
  @TestMethod
  public showsTheLoggedPushOfItsBranchAndCommit(): void {
    const entry = new PushLogEntry("/a/.git", "/a", "origin", "b", "abcdef0123", 10, "0000000000");

    Assert.areEqual("true,true,false,false", [new ShownPush("b", null), new ShownPush("b", "abcdef0"), new ShownPush("b", "1234567"), new ShownPush("c", null)]
      .map(t => t.shows(entry)).join());
  }
}
