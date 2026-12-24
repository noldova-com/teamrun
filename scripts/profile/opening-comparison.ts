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
import { TemporaryFolder } from "../processes/temporary-folder.ts";
import { OpeningChat } from "./opening-chat.ts";
import { OpeningOptions } from "./opening-options.ts";
import { OpeningStart } from "./opening-start.ts";
import { OpeningTable } from "./opening-table.ts";
import { OpeningVersion } from "./opening-version.ts";
import { ReleasedVersion } from "./released-version.ts";

export class OpeningComparison {
  private static readonly USAGE: string = "Usage: npm run profile:opening [-- [--starts <count>] [--release <version>]]\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly FOLDER: readonly string[] = ["_build", "opening"];
  private static readonly TABLE_FILE: string = "table.md";
  private static readonly WORK_PREFIX: string = "teamrun-opening-";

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
    const folders = new TemporaryFolder();
    const work = await folders.createAsync(process.platform, OpeningComparison.WORK_PREFIX);
    const table = new OpeningTable(released.version);
    try {
      const earlier = this.createVersion(true, path.join(folder, released.version), work);
      const current = this.createVersion(false, this.root, work);
      await earlier.fetchAsync(released);
      await earlier.buildAsync();
      await current.buildAsync();
      await earlier.seedAsync(this.root);
      this.log(`wrote the made-up chats with TeamRun ${released.version}`);
      await earlier.settleAsync();
      await earlier.copyDataAsync(current);
      await current.settleAsync();
      for (let start = 1; start <= options.starts; start++)
        for (const chat of OpeningChat.ALL)
          for (const version of start % 2 === 1 ? [earlier, current] : [current, earlier])
            await this.measureTwiceAtMostAsync(version, chat, start, table);
    }
    finally {
      await folders.removeAsync(work);
    }
    await writeFile(path.join(folder, OpeningComparison.TABLE_FILE), `${table}\n`);
    this.output.write(`\n${table}\n\n${table.verdict}\n`);
    return table.isHoldingRelease ? 1 : 0;
  }

  private async measureTwiceAtMostAsync(version: OpeningVersion, chat: OpeningChat, start: number, table: OpeningTable): Promise<void> {
    try {
      await this.measureAsync(version, chat, start, table);
    }
    catch (error) {
      this.log(`start ${start} failed, so it runs once more: ${String(error)}`);
      await this.closeTabsAsync(version, chat);
      await this.measureAsync(version, chat, start, table);
    }
  }

  private async closeTabsAsync(version: OpeningVersion, chat: OpeningChat): Promise<void> {
    const app = await version.startAsync();
    try {
      await new OpeningStart(app, chat).closeLeftTabsAsync();
    }
    finally {
      await app.stopAsync();
    }
  }

  private async measureAsync(version: OpeningVersion, chat: OpeningChat, start: number, table: OpeningTable): Promise<void> {
    const app = await version.startAsync();
    try {
      const times = await new OpeningStart(app, chat).measureAsync();
      for (const [action, time] of times)
        table.add(version.isReleased, chat, action, time);
      this.log(`start ${start}, ${version.isReleased ? "the release" : "this version"}, ${chat.pairs * 2} messages: `
        + [...times].map(([action, time]) => `${action} ${Object.isNull(time) ? "not reached" : `${Math.round(time)} ms`}`).join(", "));
    }
    finally {
      await app.stopAsync();
    }
  }

  private createVersion(isReleased: boolean, root: string, work: string): OpeningVersion {
    return new OpeningVersion(isReleased, root, path.join(work, isReleased ? "released" : "current"), this.runner, this.environment, t => this.log(t));
  }

  private log(text: string): void {
    this.output.write(`[${new Date().toISOString().slice(11, 19)}] ${text}\n`);
  }
}

if (import.meta.main)
  process.exitCode = await new OpeningComparison(process.cwd(), new ProcessRunner(), process.env, process.stdout).runAsync(process.argv.slice(2));
