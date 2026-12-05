/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join, resolve } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ScratchFolder } from "@noldova/teamrun.providers";

@TestClass
export class ScratchFolderTests {
  @TestMethod
  public holdsOnlyAnAbsolutePathThatStaysInsideTheScratchFolderOnceResolved(): void {
    const scratch = resolve("/data/scratch/c1");

    Assert.areEqual("true,true,false,false,false,false,false,false", [join(scratch, "probe.js"), join(scratch, "deep", "..", "notes.md"),
      join(scratch, "..", "c2", "x.js"), resolve("/data/scratch/c10/x.js"), "probe.js", 5, null, undefined].map(t => ScratchFolder.holds(scratch, t)).join(","));
    Assert.isFalse(ScratchFolder.holds(null, join(scratch, "probe.js")));
  }

  @TestMethod
  public holdsAllOnlyANonEmptyListWhosePathsAreAllInside(): void {
    const scratch = resolve("/data/scratch/c1");

    Assert.isTrue(ScratchFolder.holdsAll(scratch, [join(scratch, "a"), join(scratch, "b")]));
    Assert.isFalse(ScratchFolder.holdsAll(scratch, [join(scratch, "a"), resolve("/repo/a.ts")]));
    Assert.isFalse(ScratchFolder.holdsAll(scratch, []));
    Assert.isFalse(ScratchFolder.holdsAll(null, [join(scratch, "a")]));
  }
}
