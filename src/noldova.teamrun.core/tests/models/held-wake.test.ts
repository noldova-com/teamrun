/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join, parse } from "node:path";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { HeldWake } from "@noldova/teamrun.core";

@TestClass
export class HeldWakeTests {
  @TestMethod
  public async namesItsFolderByItsNameOrARootWhichHasNoneByItsWholePath(): Promise<void> {
    const root = parse(process.cwd()).root;

    const names = [new HeldWake("m1", "c1", join(root, "work", "alpha")), new HeldWake("m2", "c2", root)].map(t => t.folderName);

    Assert.areEqual(JSON.stringify(["alpha", root]), JSON.stringify(names));
  }
}
