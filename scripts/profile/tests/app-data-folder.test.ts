/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { WindowsElevation } from "@noldova/desktop.runtime";

import { AppDataFolder } from "../app-data-folder.ts";

class FixedElevation extends WindowsElevation {
  private readonly elevated: boolean;

  public constructor(elevated: boolean) {
    super("windows-process.node");
    this.elevated = elevated;
  }

  public override isElevated(): boolean {
    return this.elevated;
  }
}

describe("AppDataFolder", () => {
  it("names Desktop's elevated data folder when the process runs as administrator on Windows", () => {
    assert.equal(AppDataFolder.of("C:\\app\\_build\\data", new FixedElevation(true)), "C:\\app\\_build\\data-elevated");
  });

  it("keeps the data folder for a person's own process on Windows", () => {
    assert.equal(AppDataFolder.of("C:\\app\\_build\\data", new FixedElevation(false)), "C:\\app\\_build\\data");
  });

  it("keeps the data folder on macOS and Linux, where there's no elevation to read", () => {
    assert.equal(AppDataFolder.of("/app/_build/data", WindowsElevation.create("darwin")), "/app/_build/data");
    assert.equal(AppDataFolder.of("/app/_build/data", WindowsElevation.create("linux")), "/app/_build/data");
  });

  it("reads this process's elevation through Desktop's Windows addon", { skip: process.platform !== "win32" }, () => {
    const data = "C:\\app\\_build\\data";

    assert.ok([data, `${data}-elevated`].includes(AppDataFolder.of(data, WindowsElevation.create("win32"))));
  });
});
