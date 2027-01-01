/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";
import { pathToFileURL } from "node:url";

import { WindowsElevation } from "@noldova/desktop.runtime";

import "@noldova/context.core";

import { ProcessRunner } from "../processes/process-runner.ts";
import { RunningProcess } from "../processes/running-process.ts";
import { Git } from "../repository/git.ts";
import { OpeningBuilds } from "./opening-builds.ts";
import { OpeningChat } from "./opening-chat.ts";
import { OpeningFolder } from "./opening-folder.ts";
import { OpeningLeftovers } from "./opening-leftovers.ts";
import { OpeningOptions } from "./opening-options.ts";
import { OpeningDisk } from "./opening-disk.ts";
import { OpeningPlace } from "./opening-place.ts";
import { OpeningStart } from "./opening-start.ts";
import { OpeningTable } from "./opening-table.ts";
import { OpeningTurns } from "./opening-turns.ts";
import { OpeningVersion } from "./opening-version.ts";
import { ReleasedVersion } from "./released-version.ts";
import { UpdateTimes } from "./update-times.ts";

export class OpeningComparison {
  private static readonly REPOSITORY: string = "https://github.com/noldova-com/teamrun.git";
  private static readonly USAGE: string = "Usage: npm run profile:opening [-- [--starts <count>] [--release <version>]]\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly TABLE_FILE: string = "table.md";
  private static readonly SEEDED: string = "seeded";
  private static readonly CHECKOUT: string = "checkout";
  private static readonly RELEASED: string = "release";
  private static readonly CURRENT: string = "current";
  private static readonly END_LIMIT: number = 30_000;

  private readonly root: string;
  private readonly runner: ProcessRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly output: Writable;
  private readonly elevation: WindowsElevation | null = WindowsElevation.create();

  public constructor(root: string, runner: ProcessRunner, environment: NodeJS.ProcessEnv, output: Writable) {
    this.root = root;
    this.runner = runner;
    this.environment = environment;
    this.output = output;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const options = OpeningOptions.parse(args);
    if (Object.isNull(options)) {
      this.output.write(OpeningComparison.USAGE);
      return OpeningComparison.USAGE_EXIT_CODE;
    }
    const released = await ReleasedVersion.readAsync(options.release);
    const git = new Git(this.root, this.runner);
    const commit = (await git.readOutputAsync(["rev-parse", "--verify", "HEAD"])).trim();
    this.log(`comparing this checkout's commit ${commit} with TeamRun ${released.version}, built from ${released.commit}`);
    if ((await git.readOutputAsync(["status", "--porcelain"])).trim().length > 0)
      this.log("this checkout holds changes that aren't committed, and the opening times leave them out");
    const place = new OpeningPlace(this.root, t => OpeningDisk.readAsync(t),
      t => new OpeningLeftovers(t, () => RunningProcess.readAll(), u => this.log(u)).removeAsync());
    const folder = place.builds;
    await mkdir(folder, { recursive: true });
    const work = await place.openAsync(OpeningPlace.locateRoots(process.platform), t => this.createFolderAsync(t));
    const temporary = path.dirname(work.path);
    this.log(`the made-up databases go to ${temporary}`);
    const table = new OpeningTable(released.version);
    let update: string;
    try {
      const versions: OpeningVersion[] = [];
      for (const build of OpeningBuilds.NUMBERS)
        for (const isReleased of [true, false]) {
          const name = OpeningComparison.nameOf(isReleased, build);
          const version = this.createVersion(isReleased, build, path.join(folder, name), path.join(work.path, name));
          await version.fetchAsync(isReleased ? OpeningComparison.REPOSITORY : pathToFileURL(this.root).href, isReleased ? released.commit : commit);
          await version.buildAsync();
          this.log(`built ${version.name} in ${path.join(folder, name)}`);
          versions.push(version);
        }
      const releasedRoot = OpeningComparison.locate(folder, true, 1);
      const seeded = this.createVersion(true, 1, releasedRoot, path.join(work.path, OpeningComparison.SEEDED));
      await this.createVersion(false, 1, this.root, path.join(work.path, OpeningComparison.CHECKOUT)).buildPackagesAsync();
      update = await this.measureUpdateAsync(temporary, releasedRoot);
      this.output.write(`${update}\n`);
      await seeded.seedAsync(this.root);
      this.log(`wrote the made-up chats with TeamRun ${released.version}`);
      await seeded.settleAsync();
      for (const version of versions) {
        await work.copyAsync(seeded.data, version.data);
        await version.settleAsync();
      }
      for (let start = 1; start <= options.starts; start++)
        for (const chat of OpeningChat.ALL)
          for (const version of OpeningTurns.orderOf(versions, start))
            await this.measureTwiceAtMostAsync(version, chat, start, table);
    }
    finally {
      await work.removeAsync();
    }
    const measured = OpeningComparison.describe(folder, released, commit, options.starts);
    await writeFile(path.join(folder, OpeningComparison.TABLE_FILE), `${measured}\n\n${table}\n\n${update}\n`);
    this.output.write(`\n${measured}\n\n${table}\n\n${table.verdict}\n`);
    return table.isHoldingRelease ? 1 : 0;
  }

  private async measureUpdateAsync(temporary: string, releasedRoot: string): Promise<string> {
    const work = await this.createFolderAsync(temporary);
    try {
      const upgrade = this.createVersion(true, 1, releasedRoot, work.path);
      await upgrade.seedAsync(this.root, true);
      return await UpdateTimes.measureAsync(upgrade.data, this.output);
    }
    finally {
      await work.removeAsync();
    }
  }

  private async measureTwiceAtMostAsync(version: OpeningVersion, chat: OpeningChat, start: number, table: OpeningTable): Promise<void> {
    try {
      await this.measureAsync(version, chat, start, table);
    }
    catch (error) {
      this.log(`start ${start} failed, so it runs once more: ${String(error)}`);
      await version.closeTabsAsync();
      await this.measureAsync(version, chat, start, table);
    }
  }

  private async measureAsync(version: OpeningVersion, chat: OpeningChat, start: number, table: OpeningTable): Promise<void> {
    const app = await version.startAsync();
    try {
      const sights = await new OpeningStart(app, chat).measureAsync();
      for (const [action, sight] of sights)
        table.add(version.isReleased, version.build, chat, action, sight);
      this.log(`start ${start}, ${version.name}, ${chat.pairs * 2} messages: `
        + [...sights].map(([action, { shown, last, changes }]) => `${action} ${Object.isNull(shown) ? "not reached" : `${Math.round(shown)} ms`}, `
          + `last change ${Math.round(last ?? 0)} ms, ${changes} changes`).join("; "));
    }
    finally {
      await app.stopAsync();
    }
  }

  private static nameOf(isReleased: boolean, build: number): string {
    return `${isReleased ? OpeningComparison.RELEASED : OpeningComparison.CURRENT}-${build}`;
  }

  private static locate(folder: string, isReleased: boolean, build: number): string {
    return path.join(folder, OpeningComparison.nameOf(isReleased, build));
  }

  private static describe(folder: string, released: ReleasedVersion, commit: string, starts: number): string {
    const count = OpeningBuilds.NUMBERS.length;
    const foldersOf = (isReleased: boolean): string => OpeningBuilds.NUMBERS.map(t => OpeningComparison.locate(folder, isReleased, t)).join(" and ");
    return [
      `${starts} turns, each through ${count} separate builds of each version, so ${starts * count} starts of each chat and version.`,
      `- TeamRun ${released.version}, commit ${released.commit}, built in ${foldersOf(true)}`,
      `- This version, commit ${commit}, built in ${foldersOf(false)}`
    ].join("\n");
  }

  private createFolderAsync(root: string): Promise<OpeningFolder> {
    return OpeningFolder.createAsync(root, () => RunningProcess.readAll(), OpeningComparison.END_LIMIT, t => this.log(t));
  }

  private createVersion(isReleased: boolean, build: number, root: string, folder: string): OpeningVersion {
    return new OpeningVersion(isReleased, build, root, folder, this.runner, this.environment, this.elevation, t => this.log(t));
  }

  private log(text: string): void {
    this.output.write(`[${new Date().toISOString().slice(11, 19)}] ${text}\n`);
  }
}

if (import.meta.main)
  process.exitCode = await new OpeningComparison(process.cwd(), new ProcessRunner(), process.env, process.stdout).runAsync(process.argv.slice(2));
