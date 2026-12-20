/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";
import { gzipSync } from "node:zlib";

import "@noldova/context.core";

import { UpdateDataCheck } from "./checks/update-data-check.ts";
import { ProcessRunner } from "./processes/process-runner.ts";
import { ProcessException } from "./processes/process.exception.ts";
import { TemporaryFolder } from "./processes/temporary-folder.ts";
import { Git } from "./repository/git.ts";

export class UpdateDataCommand {
  private static readonly USAGE: string = "Usage: npm run update-data -- <released commit>\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly COMMIT_PATTERN: RegExp = /^[0-9a-f]{40}$/u;
  private static readonly VERSION_PATTERN: RegExp = /"version": "(\d+\.\d+\.\d+)"/u;
  private static readonly REPOSITORY: string = "https://github.com/noldova-com/teamrun.git";
  private static readonly TESTS: string = "src/noldova.teamrun.runtime/tests";
  private static readonly MAKER: readonly string[] = ["fixtures/updates", "services/update-data-maker.test.ts"];
  private static readonly DATABASE: string = "modules/teamrun/teamrun.sqlite";
  private static readonly GIT_FOLDER: string = ".git";
  private static readonly STEPS: readonly (readonly string[])[] = [
    ["scripts/installs/root-install.ts"],
    ["scripts/build.ts"],
    ["scripts/test.ts", "--filter", "UpdateDataMakerTests"]
  ];

  private readonly root: string;
  private readonly output: Writable;
  private readonly runner: ProcessRunner;
  private readonly repository: string;

  public constructor(root: string, output: Writable, runner: ProcessRunner, repository: string = UpdateDataCommand.REPOSITORY) {
    this.root = root;
    this.output = output;
    this.runner = runner;
    this.repository = repository;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const [commit, ...rest] = args;
    if (Object.isUndefined(commit) || rest.length > 0 || !UpdateDataCommand.COMMIT_PATTERN.test(commit)) {
      this.output.write(UpdateDataCommand.USAGE);
      return UpdateDataCommand.USAGE_EXIT_CODE;
    }
    const folders = new TemporaryFolder();
    const work = await folders.createAsync(process.platform, "teamrun-update-data-");
    try {
      const release = path.join(work, "release");
      const data = path.join(work, "data");
      const version = await this.checkOutAsync(commit, release);
      await this.makeAsync(release, data);
      const folder = path.join(this.root, UpdateDataCheck.FOLDER, version);
      await UpdateDataCommand.packAsync(data, folder);
      this.output.write(`The data TeamRun ${version} saved is in ${path.relative(this.root, folder)}.\n`);
      return 0;
    }
    finally {
      await folders.removeAsync(work);
    }
  }

  private async checkOutAsync(commit: string, release: string): Promise<string> {
    await mkdir(release);
    const git = new Git(release, this.runner);
    await git.readOutputAsync(["init", "--quiet"]);
    await git.readOutputAsync(["fetch", "--quiet", "--depth", "1", this.repository, commit]);
    await git.readOutputAsync(["checkout", "--quiet", "--detach", "FETCH_HEAD"]);
    const version = UpdateDataCommand.VERSION_PATTERN.exec(await readFile(path.join(release, "version.json"), "utf8"))?.[1];
    if (Object.isUndefined(version))
      throw new ProcessException(`version.json at ${commit} names no version.`);
    return version;
  }

  private async makeAsync(release: string, data: string): Promise<void> {
    for (const part of UpdateDataCommand.MAKER)
      await cp(path.join(this.root, UpdateDataCommand.TESTS, part), path.join(release, UpdateDataCommand.TESTS, part), { recursive: true });
    for (const step of UpdateDataCommand.STEPS) {
      const exitCode = await this.runner.runAsync(process.execPath, step, release, { ...process.env, TEAMRUN_UPDATE_DATA: data });
      if (exitCode !== 0)
        throw new ProcessException(`"${step.join(" ")}" of the release ended with exit code ${exitCode}.`);
    }
  }

  private static async packAsync(data: string, folder: string): Promise<void> {
    await rm(folder, { recursive: true, force: true });
    await cp(data, folder, { recursive: true, filter: t => path.basename(t) !== UpdateDataCommand.GIT_FOLDER });
    const database = path.join(folder, UpdateDataCommand.DATABASE);
    await writeFile(`${database}.gz`, gzipSync(await readFile(database), { level: 9 }));
    await rm(database);
  }
}

if (import.meta.main)
  process.exitCode = await new UpdateDataCommand(process.cwd(), process.stdout, new ProcessRunner()).runAsync(process.argv.slice(2));
