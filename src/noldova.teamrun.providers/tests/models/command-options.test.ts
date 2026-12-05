/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CommandOptions, ShellToken } from "@noldova/teamrun.providers";

@TestClass
export class CommandOptionsTests {
  @TestMethod
  public keepsItsOperandsAndOptions(): void {
    const operand = ShellToken.word("notes.md");
    const value = ShellToken.word("4");
    const options = new CommandOptions([operand], new Map([["-n", value], ["-a", null]]));

    Assert.areEqual(operand, options.operands[0]);
    Assert.areEqual(1, options.operands.length);
    Assert.areEqual(value, options.options.get("-n"));
    Assert.isNull(options.options.get("-a"));
  }
}
