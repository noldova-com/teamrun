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

import { AngularTimesCommand } from "../../angular-times.ts";
import { ProcessResult } from "../../processes/process-result.ts";
import { ProcessRunner } from "../../processes/process-runner.ts";
import { AngularReportNames } from "../angular-report-names.ts";
import { AngularSpecs } from "../angular-specs.ts";

class ReportRunner extends ProcessRunner {
  public readonly commands: string[] = [];
  public readonly reports: Map<string, Readonly<Record<string, number>>> = new Map();
  public runs: string = "11\n12\n";

  public override async captureAsync(command: string, commandArguments: readonly string[]): Promise<ProcessResult> {
    this.commands.push([command, ...commandArguments].join(" "));
    if (commandArguments[1] === "list")
      return new ProcessResult(0, this.runs, "");
    const run = commandArguments[2] ?? "";
    const folder = commandArguments[4] ?? "";
    const reports = [...this.reports].filter(([name]) => name.startsWith(`${run}/`));
    for (const [name, times] of reports) {
      const report = path.join(folder, name.slice(run.length + 1));
      await mkdir(report, { recursive: true });
      await writeFile(path.join(report, "angular-blob.json"), ReportRunner.format(times));
    }
    return reports.length === 0 ? new ProcessResult(1, "", "no valid artifacts found to download") : new ProcessResult(0, "", "");
  }

  private static format(times: Readonly<Record<string, number>>): string {
    const files: string[] = [];
    const values: unknown[] = [["1", "2"], "5.1.2", files];
    for (const [name, seconds] of Object.entries(times)) {
      const index = values.length;
      files.push(String(index));
      values.push({ filepath: String(index + 1), result: String(index + 2) }, name, { duration: seconds * 1000 });
    }
    return JSON.stringify(values);
  }
}

describe("AngularTimesCommand", () => {
  let root: string;
  let runner: ReportRunner;
  let output: PassThrough;
  let command: AngularTimesCommand;

  beforeEach(async () => {
    runner = new ReportRunner();
    root = await mkdtemp(path.join(tmpdir(), "teamrun-angular-times-test-"));
    await mkdir(path.join(root, "src", "window"), { recursive: true });
    await mkdir(path.dirname(path.join(root, AngularReportNames.WORKFLOW)), { recursive: true });
    await writeFile(path.join(root, AngularReportNames.WORKFLOW), "include: ${{ fromJSON(github.event_name == 'push' && '[{\"target\":\"Linux arm64\",\"parts\":\"[1]\"},"
      + "{\"target\":\"Windows x64\",\"parts\":\"[1,2]\"},{\"target\":\"macOS arm64\",\"parts\":\"[1,2]\"}]' || '[{\"target\":\"Windows x64\",\"parts\":\"[1,2]\"}]') }}\n");
    for (const name of ["Windows x64-1", "Windows x64-2", "macOS arm64-1", "macOS arm64-2"])
      for (const run of ["11", "12"])
        runner.reports.set(`${run}/angular-blob-${name}`, {});
    for (const name of ["long", "middle", "short"])
      await writeFile(path.join(root, "src", "window", `${name}.spec.ts`), "");
    output = new PassThrough({ encoding: "utf8" });
    command = new AngularTimesCommand(root, output, runner);
  });

  afterEach(async () => await rm(root, { recursive: true, force: true }));

  it("keeps each spec file of 5 seconds or more with the average of its targets' medians, from main's last successful runs", async () => {
    runner.reports.set("11/angular-blob-macOS arm64-1", { "/work/src/window/middle.spec.ts": 10, "/work/src/window/short.spec.ts": 4, "/work/src/window/gone.spec.ts": 90 });
    runner.reports.set("11/angular-blob-macOS arm64-2", { "/work/src/window/long.spec.ts": 100 });
    runner.reports.set("12/angular-blob-macOS arm64-1", { "/work/src/window/long.spec.ts": 120, "/work/src/window/middle.spec.ts": 14 });
    runner.reports.set("12/angular-blob-Windows x64-1", { "D:\\checkout\\src\\window\\long.spec.ts": 50, "D:\\checkout\\src\\window\\middle.spec.ts": 6 });

    assert.equal(await command.runAsync(), 0);

    assert.equal(await readFile(path.join(root, "src", AngularSpecs.TIMES_FILE), "utf8"), "{\n  \"window/long.spec.ts\": 80,\n  \"window/middle.spec.ts\": 9\n}\n");
    assert.equal(output.read(), "angular-spec-times.json holds the times of 2 spec files from the runs 11, 12.\n");
    assert.match(runner.commands[0] ?? "", /^gh run list --workflow build-and-test\.yml --branch main --status success --limit 3 /u);
    assert.equal(runner.commands.length, 3);
  });

  it("expects a report of each part main runs of this repository's Angular tests", async () => {
    const names = await AngularReportNames.readAsync(path.resolve(import.meta.dirname, "..", "..", ".."));

    assert.deepEqual(names, ["Linux x64-1", "Linux x64-2", "Linux arm64-1", "Linux arm64-2", "Windows x64-1", "Windows x64-2", "Windows arm64-1",
      "Windows arm64-2", "Windows arm64-3", "macOS x64-1", "macOS x64-2", "macOS x64-3", "macOS x64-4", "macOS arm64-1", "macOS arm64-2",
      "macOS arm64-3"].map(t => `angular-blob-${t}`));
  });

  it("fails and leaves the times as they are when a report or all of a run's reports are gone or main has no successful run", async () => {
    const file = path.join(root, "src", AngularSpecs.TIMES_FILE);
    await writeFile(file, "{}\n");

    runner.reports.delete("12/angular-blob-macOS arm64-2");
    await assert.rejects(command.runAsync(), /The run 12 lacks the reports angular-blob-macOS arm64-2\.$/u);
    runner.reports.clear();
    await assert.rejects(command.runAsync(), /"gh run download 11 .*" failed: no valid artifacts found to download$/u);
    runner.runs = "\n";
    await assert.rejects(command.runAsync(), /main has no successful run to take the times from\.$/u);

    assert.equal(await readFile(file, "utf8"), "{}\n");
  });
});
