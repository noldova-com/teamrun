/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { InstructionKey } from "@noldova/teamrun.protocol";

@TestClass
export class InstructionKeyTests {
  @TestMethod
  public usesMemberNamesAsValues(): void {
    for (const [name, value] of Object.entries(InstructionKey))
      Assert.areEqual(name, value);
    Assert.areEqual(105, Object.values(InstructionKey).length);
  }
}
