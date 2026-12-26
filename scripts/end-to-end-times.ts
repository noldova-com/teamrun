/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import { EndToEndLogTimes } from "./parts/end-to-end-log-times.ts";
import { EndToEndSpecs } from "./parts/end-to-end-specs.ts";
import { ProcessRunner } from "./processes/process-runner.ts";
import { ProcessException } from "./processes/process.exception.ts";

export class EndToEndTimesCommand {
  private static readonly COMMAND: string = "gh";
  private static readonly REPOSITORY: readonly string[] = ["--repo", "noldova-com/teamrun"];
  private static readonly LIST: readonly string[] = ["run", "list", "--workflow", "build-and-test.yml", "--branch", "main", "--status", "success", "--limit", "3",
    "--json", "databaseId", "--jq", ".[].databaseId"];
  private static readonly JOBS: readonly string[] = ["--json", "jobs", "--jq", ".jobs[] | \"\\(.databaseId) \\(.name)\""];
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
    const runs = await this.readLinesAsync(EndToEndTimesCommand.LIST);
    if (runs.length === 0)
      throw new ProcessException("main has no successful run to take the times from.");
    const folder = path.join(this.root, EndToEndSpecs.FOLDER);
    const times = new EndToEndLogTimes();
    for (const run of runs) {
      const jobs = await this.readLinesAsync(["run", "view", run, ...EndToEndTimesCommand.JOBS]);
      EndToEndLogTimes.checkComplete(run, jobs);
      for (const job of jobs) {
        const target = EndToEndLogTimes.targetOf(job);
        if (!Object.isNull(target))
          times.add(target, run, await this.readAsync(["run", "view", "--job", job.slice(0, job.indexOf(" ")), "--log"]));
      }
    }
    const kept = times.format(await EndToEndSpecs.listAsync(folder));
    await writeFile(path.join(folder, EndToEndSpecs.TIMES_FILE), kept);
    this.output.write(`${EndToEndSpecs.TIMES_FILE} holds each target's times from the runs ${runs.join(", ")}.\n`);
    return 0;
  }

  private async readLinesAsync(commandArguments: readonly string[]): Promise<readonly string[]> {
    return (await this.readAsync(commandArguments)).split("\n").map(t => t.trim()).filter(t => t.length > 0);
  }

  private async readAsync(commandArguments: readonly string[]): Promise<string> {
    const result = await this.runner.captureAsync(EndToEndTimesCommand.COMMAND, [...commandArguments, ...EndToEndTimesCommand.REPOSITORY], this.root, EndToEndTimesCommand.TIMEOUT);
    if (!result.isSuccessful)
      throw new ProcessException(`"${EndToEndTimesCommand.COMMAND} ${commandArguments.join(" ")}" failed: ${result.text}`);
    return result.output;
  }
}

if (import.meta.main)
  process.exitCode = await new EndToEndTimesCommand(process.cwd(), process.stdout, new ProcessRunner()).runAsync();
