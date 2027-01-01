/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { copyFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import type { WindowsElevation } from "@noldova/desktop.runtime";

import "@noldova/context.core";

import { ExecutableLocator } from "../processes/executable-locator.ts";
import type { ProcessRunner } from "../processes/process-runner.ts";
import { AppDataFolder } from "./app-data-folder.ts";
import { FirstLaunchRecord } from "./first-launch-record.ts";
import { OpeningTabs } from "./opening-tabs.ts";
import { ProfileException } from "./profile.exception.ts";
import { ProfiledApp } from "./profiled-app.ts";
import { SettledDatabase } from "./settled-database.ts";

export class OpeningVersion {
  private static readonly NPM_VARIABLE: string = "npm_execpath";
  private static readonly PACKAGES_SCRIPT: string = "build";
  private static readonly SCRIPTS: readonly string[] = [OpeningVersion.PACKAGES_SCRIPT, "install:app", "build:app"];
  private static readonly FOLDER: readonly string[] = ["scripts", "profile"];
  private static readonly SEED: string = "opening-seed.ts";
  private static readonly SEED_FILES: readonly string[] = [OpeningVersion.SEED, "opening-chat.ts", "opening-messages.ts"];
  private static readonly SHOWN_LINES: number = 20;
  private static readonly AFTER_START: number = 1000;

  public readonly isReleased: boolean;
  public readonly build: number;
  public readonly data: string;
  private readonly root: string;
  private readonly given: string;
  private readonly device: string;
  private readonly runner: ProcessRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly log: (text: string) => void;

  public constructor(isReleased: boolean, build: number, root: string, folder: string, runner: ProcessRunner, environment: NodeJS.ProcessEnv,
    elevation: WindowsElevation | null, log: (text: string) => void) {
    this.isReleased = isReleased;
    this.build = build;
    this.root = root;
    this.given = path.join(folder, "data");
    this.data = AppDataFolder.of(this.given, elevation);
    this.device = path.join(folder, "device");
    this.runner = runner;
    this.environment = environment;
    this.log = log;
  }

  public get name(): string {
    return `${this.isReleased ? "the release" : "this version"}, build ${this.build}`;
  }

  public async fetchAsync(repository: string, commit: string): Promise<void> {
    await rm(this.root, { recursive: true, force: true });
    await mkdir(this.root, { recursive: true });
    const git = ExecutableLocator.locate("git");
    await this.runAsync(git, ["init", "--quiet"]);
    await this.runAsync(git, ["fetch", "--quiet", "--depth", "1", repository, commit]);
    await this.runAsync(git, ["checkout", "--quiet", "--force", "--detach", commit]);
  }

  public buildAsync(): Promise<void> {
    return this.runScriptsAsync(OpeningVersion.SCRIPTS);
  }

  public buildPackagesAsync(): Promise<void> {
    return this.runScriptsAsync([OpeningVersion.PACKAGES_SCRIPT]);
  }

  public async seedAsync(checkout: string, update: boolean = false): Promise<void> {
    const folder = path.join(this.root, ...OpeningVersion.FOLDER);
    for (const file of OpeningVersion.SEED_FILES)
      await copyFile(path.join(checkout, ...OpeningVersion.FOLDER, file), path.join(folder, file));
    await this.runAsync(process.execPath, [path.join(folder, OpeningVersion.SEED), this.data, ...update ? ["--update"] : []]);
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
      app = await ProfiledApp.startAsync(this.root, this.given, this.device, null, t => lines.push(t));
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

  private async runScriptsAsync(scripts: readonly string[]): Promise<void> {
    const npm = this.environment[OpeningVersion.NPM_VARIABLE];
    if (Object.isUndefined(npm))
      throw new ProfileException(`${OpeningVersion.NPM_VARIABLE} is not set; run this through npm, as npm run profile:opening.`);
    for (const script of scripts)
      await this.runAsync(process.execPath, [npm, "run", script]);
  }

  private async runAsync(command: string, commandArguments: readonly string[]): Promise<void> {
    const exitCode = await this.runner.runAsync(command, commandArguments, this.root, this.environment);
    if (exitCode !== 0)
      throw new ProfileException(`"${path.basename(command)} ${commandArguments.join(" ")}" failed with exit code ${exitCode}.`);
  }
}
