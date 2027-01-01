/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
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

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), "opening-version-"));
    mkdirSync(path.join(folder, "scripts", "profile"), { recursive: true });
    runner = new RecordingRunner();
  });

  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  it("writes its chats where Desktop keeps the app's data when it runs as administrator on Windows", async () => {
    const version = versionOf(new FixedElevation(true));

    await version.seedAsync(checkout);

    assert.equal(version.data, path.join(folder, "work", "data-elevated"));
    assert.deepEqual(runner.calls.map(t => t.slice(1)), [[version.data]]);
  });

  it("writes them into the folder it gives the app in every other case", async () => {
    for (const elevation of [new FixedElevation(false), null]) {
      const version = versionOf(elevation);
      await version.seedAsync(checkout);
      assert.equal(version.data, path.join(folder, "work", "data"));
    }

    assert.deepEqual(runner.calls.map(t => t.slice(1)), Array.from({ length: 2 }, () => [path.join(folder, "work", "data")]));
  });
});
