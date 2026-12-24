/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { copyFile, cp, mkdir } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import "@noldova/context.core";

import { ExecutableLocator } from "../processes/executable-locator.ts";
import type { ProcessRunner } from "../processes/process-runner.ts";
import { FirstLaunchRecord } from "./first-launch-record.ts";
import { OpeningTabs } from "./opening-tabs.ts";
import { ProfileException } from "./profile.exception.ts";
import { ProfiledApp } from "./profiled-app.ts";
import type { ReleasedVersion } from "./released-version.ts";
import { SettledDatabase } from "./settled-database.ts";

export class OpeningVersion {
  private static readonly REPOSITORY: string = "https://github.com/noldova-com/teamrun.git";
  private static readonly NPM_VARIABLE: string = "npm_execpath";
  private static readonly SCRIPTS: readonly string[] = ["build", "install:app", "build:app"];
  private static readonly FOLDER: readonly string[] = ["scripts", "profile"];
  private static readonly SEED: string = "opening-seed.ts";
  private static readonly SEED_FILES: readonly string[] = [OpeningVersion.SEED, "opening-chat.ts", "opening-messages.ts"];
  private static readonly SHOWN_LINES: number = 20;
  private static readonly AFTER_START: number = 1000;

  public readonly isReleased: boolean;
  private readonly root: string;
  private readonly data: string;
  private readonly device: string;
  private readonly runner: ProcessRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly log: (text: string) => void;

  public constructor(isReleased: boolean, root: string, folder: string, runner: ProcessRunner, environment: NodeJS.ProcessEnv, log: (text: string) => void) {
    this.isReleased = isReleased;
    this.root = root;
    this.data = path.join(folder, "data");
    this.device = path.join(folder, "device");
    this.runner = runner;
    this.environment = environment;
    this.log = log;
  }

  public async fetchAsync(released: ReleasedVersion): Promise<void> {
    await mkdir(this.root, { recursive: true });
    const git = ExecutableLocator.locate("git");
    await this.runAsync(git, ["init", "--quiet"]);
    await this.runAsync(git, ["fetch", "--quiet", "--depth", "1", OpeningVersion.REPOSITORY, released.commit]);
    await this.runAsync(git, ["checkout", "--quiet", "--force", "--detach", released.commit]);
  }

  public async buildAsync(): Promise<void> {
    const npm = this.environment[OpeningVersion.NPM_VARIABLE];
    if (Object.isUndefined(npm))
      throw new ProfileException(`${OpeningVersion.NPM_VARIABLE} is not set; run this through npm, as npm run profile:opening.`);
    for (const script of OpeningVersion.SCRIPTS)
      await this.runAsync(process.execPath, [npm, "run", script]);
  }

  public async seedAsync(checkout: string): Promise<void> {
    const folder = path.join(this.root, ...OpeningVersion.FOLDER);
    for (const file of OpeningVersion.SEED_FILES)
      await copyFile(path.join(checkout, ...OpeningVersion.FOLDER, file), path.join(folder, file));
    await this.runAsync(process.execPath, [path.join(folder, OpeningVersion.SEED), this.data]);
  }

  public async copyDataAsync(other: OpeningVersion): Promise<void> {
    await cp(this.data, other.data, { recursive: true, mode: constants.COPYFILE_FICLONE });
  }

  public async settleAsync(): Promise<void> {
    const app = await this.startAsync();
    try {
      this.log(`the database settled after ${Math.round(await new SettledDatabase(this.data).waitAsync() / 1000)} s`);
      await new OpeningTabs(app).closeAsync();
    }
    finally {
      await app.stopAsync();
    }
  }

  public async closeTabsAsync(): Promise<void> {
    const app = await this.startAsync();
    try {
      await delay(OpeningVersion.AFTER_START);
      await new OpeningTabs(app).closeAsync();
    }
    finally {
      await app.stopAsync();
    }
  }

  public async startAsync(): Promise<ProfiledApp> {
    const welcome = FirstLaunchRecord.isPending(this.data);
    const lines: string[] = [];
    let app: ProfiledApp | null = null;
    try {
      app = await ProfiledApp.startAsync(this.root, this.data, this.device, null, t => lines.push(t));
      await app.skipWelcomeAsync(welcome);
      return app;
    }
    catch (error) {
      for (const line of lines.slice(-OpeningVersion.SHOWN_LINES))
        this.log(line);
      await app?.stopAsync();
      throw error;
    }
  }

  private async runAsync(command: string, commandArguments: readonly string[]): Promise<void> {
    const exitCode = await this.runner.runAsync(command, commandArguments, this.root, this.environment);
    if (exitCode !== 0)
      throw new ProfileException(`"${path.basename(command)} ${commandArguments.join(" ")}" failed with exit code ${exitCode}.`);
  }
}
