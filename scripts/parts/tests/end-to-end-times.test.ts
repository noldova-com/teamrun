/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, it } from "node:test";

import "@noldova/context.core";

import { EndToEndTimesCommand } from "../../end-to-end-times.ts";
import { ProcessResult } from "../../processes/process-result.ts";
import { ProcessRunner } from "../../processes/process-runner.ts";
import { EndToEndLogTimes } from "../end-to-end-log-times.ts";
import { EndToEndSpecs } from "../end-to-end-specs.ts";

class LogRunner extends ProcessRunner {
  public readonly commands: string[] = [];
  public readonly jobs: Map<string, string> = new Map();
  public readonly logs: Map<string, string> = new Map();
  public runs: string = "11\n12\n";

  public override async captureAsync(command: string, commandArguments: readonly string[]): Promise<ProcessResult> {
    this.commands.push([command, ...commandArguments].join(" "));
    const [, verb, name = "", job = ""] = commandArguments;
    const text = verb === "list" ? this.runs : name === "--job" ? this.logs.get(job) : this.jobs.get(name);
    return await Promise.resolve(Object.isUndefined(text) ? new ProcessResult(1, "", "HTTP 404: Not Found") : new ProcessResult(0, text, ""));
  }
}

const line = (mark: string, spec: string, time: string): string => `2026-12-26T21:08:44.7174791Z   ${mark}  1 ${spec}:47:1 › it works (well)${time}\r`;

describe("EndToEndTimesCommand", () => {
  const target = "Build and test / End-to-end test";
  const posix = "src/noldova.teamrun/tests/e2e";
  const windows = "src\\noldova.teamrun\\tests\\e2e";
  let root: string;
  let folder: string;
  let runner: LogRunner;
  let output: PassThrough;
  let command: EndToEndTimesCommand;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "teamrun-end-to-end-times-test-"));
    folder = path.join(root, EndToEndSpecs.FOLDER);
    await mkdir(path.join(folder, "docs-shots"), { recursive: true });
    for (const spec of ["long.spec.ts", "mac.spec.ts", "new.spec.ts", "docs-shots/page.spec.ts"])
      await writeFile(path.join(folder, spec), "");
    runner = new LogRunner();
    const others = ["Linux x64", "Linux arm64", "Windows arm64", "macOS x64"].map(t => `8 ${target} (${t})\n`).join("");
    runner.jobs.set("11", `1 Build and test / Linux x64\n2 ${target} (Windows x64, 1 of 2)\n3 ${target} (Windows x64, 2 of 2)\n4 ${target} (macOS arm64)\n${others}`);
    runner.jobs.set("12", `5 ${target} (Windows x64)\n6 ${target} (macOS arm64)\n${others}`);
    runner.logs.set("2", ["Running 3 tests", line("ok", `${windows}\\long.spec.ts`, " (1.5m)"), line("ok", `${windows}\\long.spec.ts`, " (9.6s)"),
      line("-", `${windows}\\mac.spec.ts`, "")].join("\n"));
    runner.logs.set("3", line("ok", `${windows}\\docs-shots\\page.spec.ts`, " (600ms)"));
    runner.logs.set("4", [line("✓", `${posix}/long.spec.ts`, " (40.0s)"), line("✓", `${posix}/mac.spec.ts`, " (7.0s)"), line("✓", `${posix}/gone.spec.ts`, " (7.0s)")].join("\n"));
    runner.logs.set("5", line("ok", `${windows}\\long.spec.ts`, " (50.0s)"));
    runner.logs.set("6", line("✓", `${posix}/long.spec.ts`, " (20.0s)"));
    runner.logs.set("8", line("✓", `${posix}/gone.spec.ts`, " (7.0s)"));
    output = new PassThrough({ encoding: "utf8" });
    command = new EndToEndTimesCommand(root, output, runner);
  });

  afterEach(async () => await rm(root, { recursive: true, force: true }));

  it("keeps each spec file's median on each system and architecture, from main's last successful runs, and 0 where it is skipped", async () => {
    assert.equal(await command.runAsync(), 0);

    assert.equal(await readFile(path.join(folder, EndToEndSpecs.TIMES_FILE), "utf8"), "{\n  \"docs-shots/page.spec.ts\": { \"win32-x64\": 1 },\n"
      + "  \"long.spec.ts\": { \"darwin-arm64\": 30, \"win32-x64\": 75 },\n  \"mac.spec.ts\": { \"darwin-arm64\": 7, \"win32-x64\": 0 }\n}\n");
    assert.equal(output.read(), "spec-times.json holds each target's times from the runs 11, 12.\n");
    assert.match(runner.commands[0] ?? "", /^gh run list --workflow build-and-test\.yml --branch main --status success --limit 3 /u);
    assert.equal(runner.commands.length, 16);
  });

  it("fails and leaves the times as they are when a run lacks a target or a part, or has a part twice", async () => {
    const file = path.join(folder, EndToEndSpecs.TIMES_FILE);
    const jobs = runner.jobs.get("12") ?? "";
    await writeFile(file, "{}\n");

    runner.jobs.set("12", jobs.replace("(Windows x64)", "(Windows x64, 1 of 2)"));
    await assert.rejects(command.runAsync(), /The run 12 needs each of win32-x64's end-to-end parts once, 1, 2, and has 1\.$/u);
    runner.jobs.set("12", jobs.replace("(Windows x64)", `(Windows x64, 1 of 2)\n5 ${target} (Windows x64, 1 of 2)`));
    await assert.rejects(command.runAsync(), /The run 12 needs each of win32-x64's end-to-end parts once, 1, 2, and has 1, 1\.$/u);
    runner.jobs.set("12", jobs.replace(`6 ${target} (macOS arm64)\n`, ""));
    await assert.rejects(command.runAsync(), /The run 12 needs each of darwin-arm64's end-to-end parts once, 1, and has none\.$/u);
    runner.jobs.set("12", "9 Versions / Versions\n");
    await assert.rejects(command.runAsync(), /The run 12 needs each of linux-x64's end-to-end parts once, 1, and has none\.$/u);

    assert.equal(await readFile(file, "utf8"), "{}\n");
  });

  it("fails and leaves the times as they are when a log is gone or lists no test, a target is unknown or main has no successful run", async () => {
    const file = path.join(folder, EndToEndSpecs.TIMES_FILE);
    await writeFile(file, "{}\n");

    runner.logs.set("6", "Running 0 tests\n");
    await assert.rejects(command.runAsync(), /The run 12 has a log of darwin-arm64 that lists no test\.$/u);
    runner.logs.delete("6");
    await assert.rejects(command.runAsync(), /"gh run view --job 6 --log" failed: HTTP 404: Not Found$/u);
    assert.throws(() => EndToEndLogTimes.targetOf(`7 ${target} (BeOS x64, 1 of 2)`), /The end-to-end test's times know no target BeOS x64\.$/u);
    runner.runs = "\n";
    await assert.rejects(command.runAsync(), /main has no successful run to take the times from\.$/u);

    assert.equal(await readFile(file, "utf8"), "{}\n");
  });
});
