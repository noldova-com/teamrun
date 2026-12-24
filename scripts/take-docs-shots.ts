/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import { DocsShotCheck } from "./checks/docs-shot-check.ts";
import { CompareDocsShots } from "./compare-docs-shots.ts";
import { ProcessException } from "./processes/process.exception.ts";
import { ProcessRunner } from "./processes/process-runner.ts";

export class TakeDocsShots {
  public static readonly FIRST_FOLDER: string = "_build/docs-shots-first";
  private static readonly START_FILE: string = "_build/docs-shots-start";
  private static readonly TWICE: string = "--twice";
  private static readonly USAGE: string = `Usage: npm run docs:shots [-- ${TakeDocsShots.TWICE}]\n`;
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly NPM_VARIABLE: string = "npm_execpath";
  private static readonly NPM_UNAVAILABLE: string = "npm_execpath is not set; run this through npm, as npm run docs:shots.";
  private static readonly BUILD: readonly string[] = ["run", "build"];
  private static readonly PREPARE: readonly (readonly string[])[] = [TakeDocsShots.BUILD, ["run", "install:app"], ["run", "build:app"]];
  private static readonly WINDOW: readonly string[] = ["run", "docs:shots:window"];
  private static readonly APP: readonly string[] = ["run", "docs:shots:app"];
  private static readonly MAC_SPEC: readonly string[] = ["--", "computer-use.spec.ts"];
  private static readonly MAC_SHOT: string = "computer-use-";
  private static readonly MAC: string = "darwin";
  private static readonly LINUX: string = "linux";
  private static readonly DISPLAY: string = "xvfb-run";
  private static readonly DISPLAY_ARGUMENTS: readonly string[] = ["-a", "-s", "-screen 0 2560x2000x24"];
  private static readonly EXTENSION: string = ".png";

  private readonly root: string;
  private readonly runner: ProcessRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly platform: string;
  private readonly output: Writable;

  public constructor(root: string, runner: ProcessRunner, environment: NodeJS.ProcessEnv, platform: string, output: Writable) {
    this.root = root;
    this.runner = runner;
    this.environment = environment;
    this.platform = platform;
    this.output = output;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const [option, ...rest] = args;
    if (rest.length > 0 || !Object.isUndefined(option) && option !== TakeDocsShots.TWICE) {
      this.output.write(TakeDocsShots.USAGE);
      return TakeDocsShots.USAGE_EXIT_CODE;
    }
    for (const step of TakeDocsShots.PREPARE)
      if (!await this.npmAsync(step))
        return 1;
    if (!await this.takeAsync())
      return 1;
    const compare = new CompareDocsShots(this.root, this.output);
    if (option === TakeDocsShots.TWICE) {
      const first = path.join(this.root, TakeDocsShots.FIRST_FOLDER);
      await rm(first, { recursive: true, force: true });
      await cp(path.join(this.root, DocsShotCheck.SCREENSHOTS), first, { recursive: true });
      if (!await this.npmAsync(TakeDocsShots.BUILD) || !await this.takeAsync())
        return 1;
      if ((await compare.compareAsync(first)).length > 0) {
        this.output.write("Two runs on one commit gave different pictures: a fault in the specs that take them.\n");
        return 1;
      }
      this.output.write("Two runs gave the same pictures. Compared with the last commit:\n");
    }
    await compare.compareAsync();
    return 0;
  }

  private async takeAsync(): Promise<boolean> {
    const start = await this.startAsync();
    const isMac = this.platform === TakeDocsShots.MAC;
    const isTaken = isMac
      ? await this.npmAsync([...TakeDocsShots.APP, ...TakeDocsShots.MAC_SPEC])
      : await this.npmAsync(TakeDocsShots.WINDOW) && await this.npmAsync(TakeDocsShots.APP);
    if (!isTaken)
      return false;
    const missed = await this.olderAsync(start);
    const own = missed.filter(t => t.startsWith(TakeDocsShots.MAC_SHOT) === isMac);
    for (const name of own)
      this.output.write(`${name}: this run did not take it.\n`);
    if (own.length < missed.length)
      this.output.write(`${missed.length - own.length} pictures are taken on ${isMac ? "Linux" : "macOS"}, by the same command there.\n`);
    return own.length === 0;
  }

  private async startAsync(): Promise<number> {
    const file = path.join(this.root, TakeDocsShots.START_FILE);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, String.empty);
    return (await stat(file)).mtimeMs;
  }

  private async olderAsync(start: number): Promise<readonly string[]> {
    const folder = path.join(this.root, DocsShotCheck.SCREENSHOTS);
    const older: string[] = [];
    for (const name of (await readdir(folder)).filter(t => t.endsWith(TakeDocsShots.EXTENSION)).sort())
      if ((await stat(path.join(folder, name))).mtimeMs < start)
        older.push(name);
    return older;
  }

  private async npmAsync(npmArguments: readonly string[]): Promise<boolean> {
    const npm = this.environment[TakeDocsShots.NPM_VARIABLE];
    if (Object.isUndefined(npm) || npm.length === 0)
      throw new ProcessException(TakeDocsShots.NPM_UNAVAILABLE);
    const command = [npm, ...npmArguments];
    const exitCode = this.platform === TakeDocsShots.LINUX
      ? await this.runner.runAsync(TakeDocsShots.DISPLAY, [...TakeDocsShots.DISPLAY_ARGUMENTS, process.execPath, ...command], this.root, this.environment)
      : await this.runner.runAsync(process.execPath, command, this.root, this.environment);
    if (exitCode !== 0)
      this.output.write(`npm ${npmArguments.join(" ")} failed, so the pictures are not complete.\n`);
    return exitCode === 0;
  }
}

if (import.meta.main)
  process.exitCode = await new TakeDocsShots(process.cwd(), new ProcessRunner(), process.env, process.platform, process.stdout).runAsync(process.argv.slice(2));
