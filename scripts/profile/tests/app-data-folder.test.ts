/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { AppDataFolder } from "../app-data-folder.ts";

const ELEVATED_GROUPS: string = "Mandatory Label\\High Mandatory Level Label S-1-16-12288\n";
const PERSON_GROUPS: string = "Mandatory Label\\Medium Mandatory Level Label S-1-16-8192\n";

class GroupReads {
  public count: number = 0;
  private readonly groups: string;

  public constructor(groups: string) {
    this.groups = groups;
  }

  public read(): string {
    this.count++;
    return this.groups;
  }
}

describe("AppDataFolder", () => {
  it("names Desktop's elevated data folder when the process runs as administrator on Windows", () => {
    const reads = new GroupReads(ELEVATED_GROUPS);

    assert.equal(AppDataFolder.of("C:\\app\\_build\\data", "win32", () => reads.read()), "C:\\app\\_build\\data-elevated");
  });

  it("keeps the data folder for a person's own process on Windows", () => {
    const reads = new GroupReads(PERSON_GROUPS);

    assert.equal(AppDataFolder.of("C:\\app\\_build\\data", "win32", () => reads.read()), "C:\\app\\_build\\data");
  });

  it("keeps the data folder on macOS and Linux without reading the groups", () => {
    const reads = new GroupReads(ELEVATED_GROUPS);

    assert.equal(AppDataFolder.of("/app/_build/data", "darwin", () => reads.read()), "/app/_build/data");
    assert.equal(AppDataFolder.of("/app/_build/data", "linux", () => reads.read()), "/app/_build/data");
    assert.equal(reads.count, 0);
  });

  it("reads the process's groups from Windows' own whoami, ahead of any other whoami on the path", { skip: process.platform !== "win32" }, () => {
    assert.match(AppDataFolder.readGroups(), /S-1-16-/);
  });

  it("refuses to read the groups when SystemRoot isn't set", () => {
    assert.throws(() => AppDataFolder.readGroups({}), /SystemRoot isn't set/);
  });
});
