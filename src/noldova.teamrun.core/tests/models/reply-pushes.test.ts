/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PushStep, ReplyPushes } from "@noldova/teamrun.core";

@TestClass
export class ReplyPushesTests {
  @TestMethod
  public startsWithItsFirstStep(): void {
    const steps = [30, 10, 20].map(t => new PushStep(t, t + 5, true, [], 1, []));

    Assert.areEqual(10, new ReplyPushes(steps, ["/a"]).since);
  }
}
