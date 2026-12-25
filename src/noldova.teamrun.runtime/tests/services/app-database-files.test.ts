/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DataDirectory } from "@noldova/desktop.runtime";
import { AppDatabaseFiles } from "@noldova/teamrun.runtime";

import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class AppDatabaseFilesTests {
  @TestMethod
  public listsTheAppsDatabasesAndEachModulesAlsoOneThatComesLater(): void {
    using directory = new TemporaryDirectory();
    const data = new DataDirectory(directory.path);
    const teamrun = join(data.modulesFolder, "teamrun");
    const files = new AppDatabaseFiles(teamrun);
    const own = [data.ownershipDatabase, data.shellDatabase, join(data.backupsFolder, ".backup-guard")];

    const before = files.list();
    mkdirSync(join(data.modulesFolder, "terminal"), { recursive: true });
    mkdirSync(teamrun);
    writeFileSync(join(data.modulesFolder, "notes.txt"), "a");
    for (const file of ["teamrun.sqlite", "teamrun.sqlite-wal", "teamrun.log"])
      writeFileSync(join(teamrun, file), "a");
    writeFileSync(join(data.modulesFolder, "terminal", "terminal.sqlite"), "a");

    Assert.areEqual(own.join("\n"), before.join("\n"));
    Assert.areEqual([...own, join(teamrun, "teamrun.sqlite"), join(data.modulesFolder, "terminal", "terminal.sqlite")].sort().join("\n"),
      [...files.list()].sort().join("\n"));
  }
}
