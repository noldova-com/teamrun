/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AcpHeldCall } from "@noldova/teamrun.providers";

@TestClass
export class AcpHeldCallTests {
  @TestMethod
  public keepsTheStepsIdAndItsUpdates(): void {
    const tool = { title: "Types" };
    const held = new AcpHeldCall("a", tool);

    Assert.areEqual("a", held.id);
    Assert.areEqual(tool, held.tool);
  }
}
