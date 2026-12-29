/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PrivateStandingState } from "@noldova/teamrun.core";

@TestClass
export class PrivateStandingStateTests {
  @TestMethod
  public namesEveryStanding(): void {
    Assert.areEqual("Open,Private,Asked,Unreadable", Object.values(PrivateStandingState).join());
  }
}
