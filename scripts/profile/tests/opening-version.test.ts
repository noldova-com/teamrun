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
import { ProfiledApp } from "../profiled-app.ts";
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

  for (const [name, elevation, kept] of [
    ["as administrator on Windows", new FixedElevation(true), "data-elevated"],
    ["on Windows without administrator rights", new FixedElevation(false), "data"],
    ["on a system without such rights", null, "data"]
  ] satisfies readonly [string, WindowsElevation | null, string][])
    it(`writes its chats where the app keeps its data, and gives the app the plain folder, ${name}`, async t => {
      const launched: string[] = [];
      t.mock.method(ProfiledApp, "startAsync", (_: string, data: string): Promise<ProfiledApp> => {
        launched.push(data);
        return Promise.reject(new Error("recorded"));
      });
      const version = versionOf(elevation);

      await version.seedAsync(checkout);
      await assert.rejects(version.startAsync(), /recorded/);

      assert.equal(version.data, path.join(folder, "work", kept));
      assert.deepEqual(runner.calls.map(u => u.slice(1)), [[version.data]]);
      assert.deepEqual(launched, [path.join(folder, "work", "data")]);
    });
});
