/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { glob } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";

import "@noldova/context.core";

import { ProcessRunner } from "../../processes/process-runner.ts";
import { ScriptTestCheck } from "../script-test-check.ts";

class ArgumentRunner extends ProcessRunner {
  public commandArguments: readonly string[] = [];
  private readonly exitCode: number;

  public constructor(exitCode: number) {
    super();
    this.exitCode = exitCode;
  }

  public override async runAsync(_command: string, commandArguments: readonly string[]): Promise<number | null> {
    this.commandArguments = commandArguments;
    return this.exitCode;
  }
}

describe("ScriptTestCheck", () => {
  const root = path.resolve(import.meta.dirname, "../../..");
  const outside: readonly string[] = ["node_modules", "_build", "_packages", ".angular", ".git"];

  const listAsync = async (patterns: readonly string[]): Promise<readonly string[]> => {
    const files: string[] = [];
    for await (const file of glob(patterns, { cwd: root, exclude: t => outside.includes(path.basename(t)) }))
      files.push(file.replaceAll("\\", "/"));
    return files.sort();
  };

  it("runs every test file that isn't a package's own, so a new folder of tests can't be left out", async () => {
    const runner = new ArgumentRunner(0);

    assert.equal(await new ScriptTestCheck(root, runner).runAsync(), true);

    const [option, ...patterns] = runner.commandArguments;
    const expected = (await listAsync(["**/*.test.ts"])).filter(t => !/^src\/[^/]+\/tests\//u.test(t));
    assert.equal(option, "--test");
    assert.ok(expected.includes("scripts/updates/tests/outside-packages.test.ts"));
    assert.deepEqual(await listAsync(patterns), expected);
  });

  it("fails when a test fails", async () => {
    assert.equal(await new ScriptTestCheck(root, new ArgumentRunner(1)).runAsync(), false);
  });
});
