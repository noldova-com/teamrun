/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { mkdirSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { mock } from "node:test";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ScratchFolder } from "@noldova/teamrun.providers";

import { CodedError } from "../fixtures/coded-error.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class ScratchFolderErrorsTests {
  @TestMethod
  public holdsNoPathTheFileSystemRefusesWithAKnownCodeAndRethrowsAnyOtherFailure(): void {
    using folder = new TemporaryDirectory();
    const scratch = folder.resolve("scratch");
    mkdirSync(scratch);
    const codes = ["EACCES", "EIO"];
    const read = mock.method(fs, "lstatSync", (): never => {
      throw new CodedError("The disk refused.", codes.shift() ?? "EIO");
    });
    syncBuiltinESMExports();
    try {
      Assert.isFalse(ScratchFolder.holds(scratch, join(scratch, "x.js")));
      Assert.throws(() => ScratchFolder.holds(scratch, join(scratch, "x.js")), CodedError);
    }
    finally {
      read.mock.restore();
      syncBuiltinESMExports();
    }
  }
}
