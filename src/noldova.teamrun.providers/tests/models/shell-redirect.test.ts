/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ShellRedirect, ShellToken } from "@noldova/teamrun.providers";

@TestClass
export class ShellRedirectTests {
  @TestMethod
  public keepsItsOperatorAndTarget(): void {
    const target = ShellToken.word("build.log");
    const redirect = new ShellRedirect(">>", target);

    Assert.areEqual(">>", redirect.operator);
    Assert.areEqual(target, redirect.target);
  }
}
