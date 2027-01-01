/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import type { WindowsElevation } from "@noldova/desktop.runtime";

import { ProcessRunner } from "../../processes/process-runner.ts";
import { OpeningVersion } from "../opening-version.ts";
import { FixedElevation } from "./fixtures/fixed-elevation.fixture.ts";

class RecordingRunner extends ProcessRunner {
  public readonly calls: (readonly string[])[] = [];

  public override runAsync(_: string, commandArguments: readonly string[]): Promise<number | null> {
    this.calls.push(commandArguments);
    return Promise.resolve(0);
  }
}

describe("OpeningVersion", () => {
  const checkout = path.join(import.meta.dirname, "..", "..", "..");
  let folder: string;
  let runner: RecordingRunner;

  const versionOf = (elevation: WindowsElevation | null): OpeningVersion =>
    new OpeningVersion(true, 1, folder, path.join(folder, "work"), runner, {}, elevation, () => undefined);

  const installApp = (): () => readonly string[] => {
    const modules = path.join(folder, "app", "node_modules");
    const desktop = path.join(modules, "@noldova", "desktop.electron");
    const launched = path.join(folder, "launched.txt");
    for (const [file, text] of [
      [path.join(modules, "electron", "index.js"), "module.exports = process.execPath;"],
      [path.join(folder, "node_modules", "playwright", "index.js"), "module.exports = { chromium: null };"],
      [path.join(desktop, "main.js"), `require("node:fs").writeFileSync(${JSON.stringify(launched)}, process.argv.slice(2).join("\\n"));`]
    ] satisfies readonly [string, string][]) {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
    return () => readFileSync(launched, "utf8").split("\n");
  };

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), "opening-version-"));
    mkdirSync(path.join(folder, "scripts", "profile"), { recursive: true });
    runner = new RecordingRunner();
  });

  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  for (const [name, elevation, kept] of [
    ["as administrator on Windows", new FixedElevation(true), "data-elevated"],
    ["on Windows without administrator rights", new FixedElevation(false), "data"],
    ["on a system without such rights", null, "data"]
  ] satisfies readonly [string, WindowsElevation | null, string][])
    it(`writes its chats where the app keeps its data, and gives the app the plain folder, ${name}`, async () => {
      const launch = installApp();
      const version = versionOf(elevation);

      await version.seedAsync(checkout);
      await assert.rejects(version.startAsync(), /exited: true/);

      const given = launch().filter(t => t.startsWith("--data-dir="));
      assert.equal(version.data, path.join(folder, "work", kept));
      assert.deepEqual(runner.calls.map(t => t.slice(1)), [[version.data]]);
      assert.deepEqual(given, [`--data-dir=${path.join(folder, "work", "data")}`]);
    });
});
