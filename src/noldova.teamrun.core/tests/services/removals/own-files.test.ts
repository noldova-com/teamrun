/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { OutsideDataFolderException, OwnFiles } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class OwnFilesTests {
  @TestMethod
  public findsAPlainPlaceInTheDataFolderAndNoneThatIsMissing(): void {
    using directory = new TemporaryDataDirectory();
    mkdirSync(join(directory.path, "chats", "c1"), { recursive: true });
    writeFileSync(join(directory.path, "chats", "c1", "a.txt"), "a");

    Assert.areEqual(join(directory.path, "chats", "c1", "a.txt"), OwnFiles.find(directory.path, ["chats", "c1", "a.txt"]));
    Assert.isNull(OwnFiles.find(directory.path, ["chats", "c2"]));
    Assert.isNull(OwnFiles.find(directory.path, ["scratch", "c1"]));
  }

  @TestMethod
  public refusesANameThatLeadsOutAndALinkOnTheWayWhereverItLeads(): void {
    using directory = new TemporaryDataDirectory();
    using outside = new TemporaryDataDirectory();
    mkdirSync(join(directory.path, "chats", "c1"), { recursive: true });
    mkdirSync(join(outside.path, "c2"));
    symlinkSync(outside.path, join(directory.path, "scratch"), "junction");
    symlinkSync(join(directory.path, "chats", "c1"), join(directory.path, "chats", "linked"), "junction");
    symlinkSync(join(outside.path, "gone"), join(directory.path, "chats", "dangling"), "junction");

    for (const names of [["chats", ".."], ["..", "chats"], ["chats", "."], ["chats", ""], ["chats", "../chats"], ["scratch", "c2"], ["scratch", "missing"],
      ["chats", "linked"], ["chats", "dangling"]])
      Assert.throws(() => OwnFiles.find(directory.path, names), OutsideDataFolderException);
  }
}
