/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import { AngularReportNames } from "./parts/angular-report-names.ts";
import { AngularReportTimes } from "./parts/angular-report-times.ts";
import { AngularSpecs } from "./parts/angular-specs.ts";
import { ProcessRunner } from "./processes/process-runner.ts";
import { ProcessException } from "./processes/process.exception.ts";
import { TemporaryFolder } from "./processes/temporary-folder.ts";

export class AngularTimesCommand {
  private static readonly COMMAND: string = "gh";
  private static readonly REPOSITORY: readonly string[] = ["--repo", "noldova-com/teamrun"];
  private static readonly LIST: readonly string[] = ["run", "list", "--workflow", "build-and-test.yml", "--branch", "main", "--status", "success", "--limit", "3",
    "--json", "databaseId", "--jq", ".[].databaseId"];
  private static readonly REPORTS: string = "angular-blob-*";
  private static readonly SOURCE: string = "src";
  private static readonly TIMEOUT: number = 600_000;

  private readonly root: string;
  private readonly output: Writable;
  private readonly runner: ProcessRunner;

  public constructor(root: string, output: Writable, runner: ProcessRunner) {
    this.root = root;
    this.output = output;
    this.runner = runner;
  }

  public async runAsync(): Promise<number> {
    const runs = (await this.readAsync(AngularTimesCommand.LIST)).split("\n").map(t => t.trim()).filter(t => t.length > 0);
    if (runs.length === 0)
      throw new ProcessException("main has no successful run to take the times from.");
    const names = await AngularReportNames.readAsync(this.root);
    const folders = new TemporaryFolder();
    const work = await folders.createAsync(process.platform, "teamrun-angular-times-");
    try {
      const times = new AngularReportTimes();
      for (const run of runs) {
        const folder = path.join(work, run);
        await this.readAsync(["run", "download", run, "--dir", folder, "--pattern", AngularTimesCommand.REPORTS]);
        await times.addAsync(folder, names);
      }
      const source = path.join(this.root, AngularTimesCommand.SOURCE);
      const kept = [...times.average()].filter(([spec]) => existsSync(path.join(source, spec)));
      await writeFile(path.join(source, AngularSpecs.TIMES_FILE), `${JSON.stringify(Object.fromEntries(kept), null, 2)}\n`);
      this.output.write(`${AngularSpecs.TIMES_FILE} holds the times of ${kept.length} spec files from the runs ${runs.join(", ")}.\n`);
      return 0;
    }
    finally {
      await folders.removeAsync(work);
    }
  }

  private async readAsync(commandArguments: readonly string[]): Promise<string> {
    const result = await this.runner.captureAsync(AngularTimesCommand.COMMAND, [...commandArguments, ...AngularTimesCommand.REPOSITORY], this.root, AngularTimesCommand.TIMEOUT);
    if (!result.isSuccessful)
      throw new ProcessException(`"${AngularTimesCommand.COMMAND} ${commandArguments.join(" ")}" failed: ${result.text}`);
    return result.output;
  }
}

if (import.meta.main)
  process.exitCode = await new AngularTimesCommand(process.cwd(), process.stdout, new ProcessRunner()).runAsync();
