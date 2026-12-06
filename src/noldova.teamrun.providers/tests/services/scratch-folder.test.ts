/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { linkSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, ScratchFolder } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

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

  @TestMethod
  public holdsNoPathThatALinkInTheScratchFolderCarriesOutsideAndComparesTheRealFolders(): void {
    using folder = new TemporaryDirectory();
    const scratch = folder.resolve("scratch");
    mkdirSync(scratch);
    mkdirSync(folder.resolve("work"));
    symlinkSync(folder.resolve("work"), join(scratch, "w"), "junction");
    symlinkSync(folder.resolve("gone"), join(scratch, "g"), "junction");
    symlinkSync(scratch, folder.resolve("alias"), "junction");

    Assert.areEqual("false,false,false,true,true", [join(scratch, "w", "src", "app.ts"), join(scratch, "w"), join(scratch, "g", "x.ts"),
      join(scratch, "new", "x.ts"), folder.resolve("alias", "x.ts")].map(t => ScratchFolder.holds(scratch, t)).join(","));
    Assert.isTrue(ScratchFolder.holds(folder.resolve("alias"), join(scratch, "x.ts")));
  }

  @TestMethod
  public holdsNoExistingFileWithMoreThanOneHardLinkSoItsOtherNameOutsideIsNeverWrittenWithoutACard(): void {
    using folder = new TemporaryDirectory();
    const scratch = folder.resolve("scratch");
    mkdirSync(scratch);
    mkdirSync(folder.resolve("work"));
    writeFileSync(folder.resolve("work", "app.ts"), "x");
    writeFileSync(join(scratch, "plain.ts"), "x");
    linkSync(folder.resolve("work", "app.ts"), join(scratch, "linked.ts"));

    Assert.areEqual("true,false,true", [join(scratch, "plain.ts"), join(scratch, "linked.ts"), scratch].map(t => ScratchFolder.holds(scratch, t)).join(","));
  }

  @TestMethod
  public holdsNoPathWithANulCharacterOrANameTheFileSystemRefusesAsTooLongWithoutThrowingWhileWindowsTakesTheLongNameAsANewFile(): void {
    using folder = new TemporaryDirectory();
    const scratch = folder.resolve("scratch");
    mkdirSync(scratch);

    Assert.areEqual(process.platform === "win32" ? "false,true,true" : "false,false,false", [join(scratch, "a" + Resources.nulCharacter + ".js"), join(scratch, "a".repeat(300) + ".js"),
      join(scratch, "a".repeat(300), "x.js")].map(t => ScratchFolder.holds(scratch, t)).join(","));
  }
}
