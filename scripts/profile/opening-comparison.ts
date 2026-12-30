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

import { ProcessRunner } from "../processes/process-runner.ts";
import { RunningProcess } from "../processes/running-process.ts";
import { TemporaryFolder } from "../processes/temporary-folder.ts";
import { OpeningChat } from "./opening-chat.ts";
import { OpeningFolder } from "./opening-folder.ts";
import { OpeningLeftovers } from "./opening-leftovers.ts";
import { OpeningOptions } from "./opening-options.ts";
import { OpeningStart } from "./opening-start.ts";
import { OpeningTable } from "./opening-table.ts";
import { OpeningVersion } from "./opening-version.ts";
import { ReleasedVersion } from "./released-version.ts";
import { UpdateTimes } from "./update-times.ts";

export class OpeningComparison {
  private static readonly USAGE: string = "Usage: npm run profile:opening [-- [--starts <count>] [--release <version>]]\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly FOLDER: readonly string[] = ["_build", "opening"];
  private static readonly TABLE_FILE: string = "table.md";
  private static readonly SEEDED: string = "seeded";
  private static readonly RELEASED: string = "released";
  private static readonly CURRENT: string = "current";
  private static readonly END_LIMIT: number = 30_000;

  private readonly root: string;
  private readonly runner: ProcessRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly output: Writable;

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
    this.log(`comparing this checkout with TeamRun ${released.version}, built from ${released.commit}`);
    const folder = path.join(this.root, ...OpeningComparison.FOLDER);
    const temporary = TemporaryFolder.locateRoot(process.platform);
    await new OpeningLeftovers(temporary, () => RunningProcess.readAll(), t => this.log(t)).removeAsync();
    const work = await OpeningFolder.createAsync(temporary, () => RunningProcess.readAll(), OpeningComparison.END_LIMIT, t => this.log(t));
    const table = new OpeningTable(released.version);
    let update: string;
    try {
      const releasedRoot = path.join(folder, released.version);
      const seeded = this.createVersion(true, releasedRoot, path.join(work.path, OpeningComparison.SEEDED));
      const earlier = this.createVersion(true, releasedRoot, path.join(work.path, OpeningComparison.RELEASED));
      const current = this.createVersion(false, this.root, path.join(work.path, OpeningComparison.CURRENT));
      await earlier.fetchAsync(released);
      await earlier.buildAsync();
      await current.buildAsync();
      update = await this.measureUpdateAsync(temporary, releasedRoot);
      this.output.write(`${update}\n`);
      await seeded.seedAsync(this.root);
      this.log(`wrote the made-up chats with TeamRun ${released.version}`);
      await seeded.settleAsync();
      for (const version of [earlier, current]) {
        await work.copyAsync(seeded.data, version.data);
        await version.settleAsync();
      }
      for (let start = 1; start <= options.starts; start++)
        for (const chat of OpeningChat.ALL)
          for (const version of start % 2 === 1 ? [earlier, current] : [current, earlier])
            await this.measureTwiceAtMostAsync(version, chat, start, table);
    }
    finally {
      await work.removeAsync();
    }
    await writeFile(path.join(folder, OpeningComparison.TABLE_FILE), `${table}\n\n${update}\n`);
    this.output.write(`\n${table}\n\n${table.verdict}\n`);
    return table.isHoldingRelease ? 1 : 0;
  }

  private async measureUpdateAsync(temporary: string, releasedRoot: string): Promise<string> {
    const work = await OpeningFolder.createAsync(temporary, () => RunningProcess.readAll(), OpeningComparison.END_LIMIT, t => this.log(t));
    try {
      const upgrade = this.createVersion(true, releasedRoot, work.path);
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
        table.add(version.isReleased, chat, action, sight);
      this.log(`start ${start}, ${version.isReleased ? "the release" : "this version"}, ${chat.pairs * 2} messages: `
        + [...sights].map(([action, { shown, last, changes }]) => `${action} ${Object.isNull(shown) ? "not reached" : `${Math.round(shown)} ms`}, `
          + `last change ${Math.round(last ?? 0)} ms, ${changes} changes`).join("; "));
    }
    finally {
      await app.stopAsync();
    }
  }

  private createVersion(isReleased: boolean, root: string, folder: string): OpeningVersion {
    return new OpeningVersion(isReleased, root, folder, this.runner, this.environment, t => this.log(t));
  }

  private log(text: string): void {
    this.output.write(`[${new Date().toISOString().slice(11, 19)}] ${text}\n`);
  }
}

if (import.meta.main)
  process.exitCode = await new OpeningComparison(process.cwd(), new ProcessRunner(), process.env, process.stdout).runAsync(process.argv.slice(2));
