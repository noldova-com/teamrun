/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";
import { gzipSync } from "node:zlib";

import "@noldova/context.core";

import { UpdateDataCheck } from "./checks/update-data-check.ts";
import { ProcessRunner } from "./processes/process-runner.ts";
import { ProcessException } from "./processes/process.exception.ts";
import { TemporaryFolder } from "./processes/temporary-folder.ts";
import { Git } from "./repository/git.ts";
import { JsonFields } from "./totals/json-fields.ts";

export class UpdateDataCommand {
  public static readonly RELEASE_FILE: string = "release.json";

  private static readonly USAGE: string = "Usage: npm run update-data -- <released version>\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly VERSION_PATTERN: RegExp = /^\d+\.\d+\.\d+$/u;
  private static readonly BUILT_PATTERN: RegExp = /^Built from noldova-com\/teamrun at ([0-9a-f]{40})\.\r?$/gmu;
  private static readonly BODY_FIELD: string = "body";
  private static readonly ROOT_FIELD: string = "root";
  private static readonly REPOSITORY: string = "https://github.com/noldova-com/teamrun.git";
  private static readonly RELEASES: string = "https://api.github.com/repos/noldova-com/downloads/releases/tags/teamrun-";
  private static readonly RECORD_TIMEOUT: number = 60_000;
  private static readonly UNPUBLISHED: ReadonlyMap<string, string> = new Map([["0.0.1", "e2193913ce65cdf4ab084319ce551059082efe2d"]]);
  private static readonly TESTS: string = "src/noldova.teamrun.runtime/tests";
  private static readonly MAKER: readonly string[] = ["fixtures/updates", "services/update-data-maker.test.ts"];
  private static readonly DATABASE: string = "modules/teamrun/teamrun.sqlite";
  private static readonly DATABASE_HEADER: string = "SQLite format 3\0";
  private static readonly STAGE: string = "_build/update-data";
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
  private readonly releases: string;

  public constructor(root: string, output: Writable, runner: ProcessRunner, repository: string = UpdateDataCommand.REPOSITORY,
    releases: string = UpdateDataCommand.RELEASES) {
    this.root = root;
    this.output = output;
    this.runner = runner;
    this.repository = repository;
    this.releases = releases;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const [version, ...rest] = args;
    if (Object.isUndefined(version) || rest.length > 0 || !UpdateDataCommand.VERSION_PATTERN.test(version)) {
      this.output.write(UpdateDataCommand.USAGE);
      return UpdateDataCommand.USAGE_EXIT_CODE;
    }
    const commit = UpdateDataCommand.UNPUBLISHED.get(version) ?? await this.readCommitAsync(version);
    const folders = new TemporaryFolder();
    const work = await folders.createAsync(process.platform, "teamrun-update-data-");
    try {
      const release = path.join(work, "release");
      const data = path.join(work, "data");
      await this.checkOutAsync(commit, release);
      await this.makeAsync(release, data);
      const folder = path.join(this.root, UpdateDataCheck.FOLDER, version);
      await this.replaceAsync(data, folder, version, commit);
      this.output.write(`The data TeamRun ${version} saved, built from ${commit}, is in ${path.relative(this.root, folder)}.\n`);
      return 0;
    }
    finally {
      await folders.removeAsync(work);
    }
  }

  private async readCommitAsync(version: string): Promise<string> {
    const address = `${this.releases}${version}`;
    const answer = await fetch(address, { signal: AbortSignal.timeout(UpdateDataCommand.RECORD_TIMEOUT) });
    if (!answer.ok)
      throw new ProcessException(`${address} answered ${answer.status}, so TeamRun ${version} has no release record to take its commit from.`);
    const body = JsonFields.parse(await answer.text(), address).text(UpdateDataCommand.BODY_FIELD);
    const [built, ...others] = [...body.matchAll(UpdateDataCommand.BUILT_PATTERN)].map(t => t[1]);
    if (Object.isUndefined(built) || others.length > 0)
      throw new ProcessException(`The release record of TeamRun ${version} doesn't name exactly one commit it was built from.`);
    return built;
  }

  private async checkOutAsync(commit: string, release: string): Promise<void> {
    await mkdir(release);
    const git = new Git(release, this.runner);
    await git.readOutputAsync(["init", "--quiet"]);
    await git.readOutputAsync(["fetch", "--quiet", "--depth", "1", this.repository, commit]);
    await git.readOutputAsync(["checkout", "--quiet", "--detach", "FETCH_HEAD"]);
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

  private async replaceAsync(data: string, folder: string, version: string, commit: string): Promise<void> {
    const stage = path.join(this.root, UpdateDataCommand.STAGE);
    const packed = path.join(stage, "new");
    const held = path.join(stage, "old");
    await rm(stage, { recursive: true, force: true });
    try {
      await UpdateDataCommand.packAsync(data, packed, version, commit);
      await mkdir(path.dirname(folder), { recursive: true });
      const isHeld = await UpdateDataCommand.moveAsync(folder, held);
      try {
        await rename(packed, folder);
      }
      catch (error) {
        if (isHeld)
          await rename(held, folder);
        throw error;
      }
    }
    finally {
      await rm(stage, { recursive: true, force: true });
    }
  }

  private static async packAsync(data: string, packed: string, version: string, commit: string): Promise<void> {
    await cp(data, packed, { recursive: true, filter: t => path.basename(t) !== UpdateDataCommand.GIT_FOLDER });
    const database = path.join(packed, UpdateDataCommand.DATABASE);
    const bytes = await readFile(database);
    if (bytes.toString("latin1", 0, UpdateDataCommand.DATABASE_HEADER.length) !== UpdateDataCommand.DATABASE_HEADER)
      throw new ProcessException(`TeamRun ${version} left no SQLite database in ${UpdateDataCommand.DATABASE}.`);
    const contents = await readFile(path.join(packed, UpdateDataCheck.CONTENTS_FILE), "utf8");
    JsonFields.parse(contents, UpdateDataCheck.CONTENTS_FILE).text(UpdateDataCommand.ROOT_FIELD);
    await writeFile(path.join(packed, UpdateDataCheck.DATABASE_FILE), gzipSync(bytes, { level: 9 }));
    await rm(database);
    await writeFile(path.join(packed, UpdateDataCommand.RELEASE_FILE), `${JSON.stringify({ version, commit }, null, 2)}\n`);
  }

  private static async moveAsync(from: string, to: string): Promise<boolean> {
    try {
      await rename(from, to);
      return true;
    }
    catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT")
        return false;
      throw error;
    }
  }
}

if (import.meta.main)
  process.exitCode = await new UpdateDataCommand(process.cwd(), process.stdout, new ProcessRunner()).runAsync(process.argv.slice(2));
