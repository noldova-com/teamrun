/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Writable } from "node:stream";
import { setTimeout as delayAsync } from "node:timers/promises";

import { InstallPlatform } from "./install-platform.ts";
import type { LeftOutPackage } from "./left-out-package.ts";
import { NpmCiAttempt } from "./npm-ci-attempt.ts";
import { OptionalPackages } from "./optional-packages.ts";

export class RootInstall {
  public static readonly WITH_SCRIPTS_OPTION: string = "--with-scripts";

  private static readonly ARGUMENTS: readonly string[] = ["ci", "--ignore-scripts", "--no-audit", "--no-fund"];
  private static readonly WITH_SCRIPTS_ARGUMENTS: readonly string[] = ["ci", "--no-audit", "--no-fund"];
  private static readonly RETRY_PAUSES: readonly number[] = [5000, 30000, 60000];
  private static readonly RETRY_LIMIT: number = 600000;
  private static readonly MODULES_FOLDER: string = "node_modules";
  private static readonly NPM_VARIABLE: string = "npm_execpath";
  private static readonly LOGS_VARIABLE: string = "npm_config_logs_dir";
  private static readonly LOGS_PREFIX: string = "npm-ci-logs-";
  private static readonly SUCCESS_EXIT_CODE: number = 0;
  private static readonly FAILED_EXIT_CODE: number = 1;
  private static readonly ERROR_CODE_PATTERN: RegExp = /^\d+ error code (ETIMEDOUT|ECONNRESET)\r?$/m;
  private static readonly NETWORK_PATTERN: RegExp = /^\d+ error (syscall read|network aborted)\r?$/m;
  private static readonly IDLE_PATTERN: RegExp = /^\d+ error code EIDLETIMEOUT\r?$/m;
  private static readonly REQUEST_PATTERN: RegExp = /^\d+ http fetch /;
  private static readonly LINE_PATTERN: RegExp = /\r?\n/;
  private static readonly REQUEST_LINES: number = 5;
  private static readonly INSTALLING: string = "The root has no node_modules, so npm ci installs the root's and src/'s packages first, with install scripts off.\n";
  private static readonly UNAVAILABLE: string = "The root has no node_modules and npm_execpath is not set; run npm run build, which installs the packages through npm.\n";
  private static readonly UNAVAILABLE_WITH_SCRIPTS: string = "npm_execpath is not set; run npm run install:root, which runs npm ci through npm.\n";

  private readonly root: string;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly output: Writable;
  private readonly isWithScripts: boolean;
  private readonly waitAsync: (milliseconds: number) => Promise<void>;
  private readonly now: () => number;
  private readonly optionalPackages: OptionalPackages;

  public constructor(root: string, environment: NodeJS.ProcessEnv, output: Writable, isWithScripts: boolean = false,
    waitAsync: (milliseconds: number) => Promise<void> = delayAsync, now: () => number = Date.now) {
    this.root = root;
    this.environment = environment;
    this.output = output;
    this.isWithScripts = isWithScripts;
    this.waitAsync = waitAsync;
    this.now = now;
    this.optionalPackages = new OptionalPackages(root, InstallPlatform.current());
  }

  private static isNetworkFailure(log: string): boolean {
    return (RootInstall.ERROR_CODE_PATTERN.test(log) && RootInstall.NETWORK_PATTERN.test(log)) || RootInstall.IDLE_PATTERN.test(log);
  }

  private static formatRetry(requests: readonly string[], pause: number): string {
    return `npm ci stopped on a read that stalled, a connection that was reset or one that went idle, which npm doesn't retry, so it runs again in ${pause / 1000} seconds. Its last requests:\n${requests.map(t => `${t}\n`).join("")}`;
  }

  private static formatOutOfTime(): string {
    return `npm ci stopped on a read that stalled, a connection that was reset or one that went idle, and another run would start more than ${RootInstall.RETRY_LIMIT / 60000} minutes after the first, so the install fails.\n`;
  }

  private static formatAbsent(absent: readonly LeftOutPackage[]): string {
    return `The root's node_modules lacks ${absent.join(", ")}, which package-lock.json locks for this system`;
  }

  private static formatLeftOut(leftOut: readonly LeftOutPackage[]): string {
    return `npm ci ended without an error, but left out ${leftOut.join(", ")}, which package-lock.json locks for this system: npm leaves out an optional package whose download or unpacking fails, or whose engines refuse this Node.js or npm.`;
  }

  private static formatLines(lines: readonly string[]): string {
    return lines.map(t => `${t}\n`).join("");
  }

  public async runAsync(): Promise<number> {
    const isInstalled = !this.isWithScripts && existsSync(path.join(this.root, RootInstall.MODULES_FOLDER));
    const absent = isInstalled ? this.optionalPackages.findLeftOut() : [];
    if (isInstalled && absent.length === 0)
      return RootInstall.SUCCESS_EXIT_CODE;
    const npm = this.environment[RootInstall.NPM_VARIABLE];
    if (npm === undefined || npm.length === 0) {
      this.output.write(this.isWithScripts ? RootInstall.UNAVAILABLE_WITH_SCRIPTS
        : isInstalled ? `${RootInstall.formatAbsent(absent)}, and npm_execpath is not set; run npm run build, which installs the packages again through npm.\n`
          : RootInstall.UNAVAILABLE);
      return RootInstall.FAILED_EXIT_CODE;
    }
    if (isInstalled)
      this.output.write(`${RootInstall.formatAbsent(absent)}, so npm ci installs the packages again, with install scripts off.\n`);
    else if (!this.isWithScripts)
      this.output.write(RootInstall.INSTALLING);
    const start = this.now();
    let hasLeftOut = isInstalled;
    let last = await this.attemptAsync(npm);
    for (const pause of RootInstall.RETRY_PAUSES) {
      const isLeavingOut = last.leftOut.length > 0;
      if (isLeavingOut ? hasLeftOut : last.exitCode === RootInstall.SUCCESS_EXIT_CODE || !RootInstall.isNetworkFailure(last.log))
        return this.finish(last);
      if (this.now() - start + pause > RootInstall.RETRY_LIMIT) {
        if (!isLeavingOut)
          this.output.write(RootInstall.formatOutOfTime());
        return this.finish(last);
      }
      this.output.write(isLeavingOut
        ? `${RootInstall.formatLeftOut(last.leftOut)} It runs again in ${pause / 1000} seconds. Its log of them:\n${RootInstall.formatLines(last.listLeftOutLines())}`
        : RootInstall.formatRetry(last.log.split(RootInstall.LINE_PATTERN).filter(t => RootInstall.REQUEST_PATTERN.test(t)).slice(-RootInstall.REQUEST_LINES), pause));
      hasLeftOut ||= isLeavingOut;
      await this.waitAsync(pause);
      last = await this.attemptAsync(npm);
    }
    return this.finish(last);
  }

  private finish(last: NpmCiAttempt): number {
    if (last.leftOut.length === 0)
      return last.exitCode;
    this.output.write(`${RootInstall.formatLeftOut(last.leftOut)} So the install fails. Its log of them:\n${RootInstall.formatLines(last.listLeftOutLines())}`);
    return RootInstall.FAILED_EXIT_CODE;
  }

  private async attemptAsync(npm: string): Promise<NpmCiAttempt> {
    const logs = mkdtempSync(path.join(tmpdir(), RootInstall.LOGS_PREFIX));
    try {
      const exitCode = await new Promise<number>((resolve, reject) => {
        const child = spawn(process.execPath, [npm, ...(this.isWithScripts ? RootInstall.WITH_SCRIPTS_ARGUMENTS : RootInstall.ARGUMENTS)], { cwd: this.root, shell: false, stdio: "inherit", env: { ...this.environment, [RootInstall.LOGS_VARIABLE]: logs } });
        child.once("error", reject);
        child.once("close", code => resolve(code ?? RootInstall.FAILED_EXIT_CODE));
      });
      return new NpmCiAttempt(exitCode, readdirSync(logs).sort().map(t => readFileSync(path.join(logs, t), "utf8")).join("\n"),
        exitCode === RootInstall.SUCCESS_EXIT_CODE ? this.optionalPackages.findLeftOut() : []);
    }
    finally {
      rmSync(logs, { recursive: true, force: true });
    }
  }
}

if (import.meta.main)
  process.exitCode = await new RootInstall(process.cwd(), process.env, process.stdout, process.argv.includes(RootInstall.WITH_SCRIPTS_OPTION)).runAsync();
