/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CmdletCall, ShellToken } from "@noldova/teamrun.providers";

@TestClass
export class CmdletCallTests {
  @TestMethod
  public keepsItsNamedSwitchAndPositionalArguments(): void {
    const path = ShellToken.word("notes.md");
    const value = ShellToken.word("Remember the cache.");
    const call = new CmdletCall(new Map([["-value", value]]), ["-force"], [path]);

    Assert.areEqual(value, call.named.get("-value"));
    Assert.areEqual("-force", call.switches.join(","));
    Assert.areEqual(path, call.positional[0]);
    Assert.areEqual(1, call.positional.length);
  }
}
