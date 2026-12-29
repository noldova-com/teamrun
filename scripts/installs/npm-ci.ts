/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Writable } from "node:stream";
import { setTimeout as delayAsync } from "node:timers/promises";

import { InstallPlatform } from "./install-platform.ts";
import type { LeftOutPackage } from "./left-out-package.ts";
import { NpmCiAttempt } from "./npm-ci-attempt.ts";
import { OptionalPackages } from "./optional-packages.ts";

export class NpmCi {
  private static readonly RETRY_PAUSES: readonly number[] = [5000, 30000, 60000];
  private static readonly RETRY_LIMIT: number = 600000;
  private static readonly LOCKFILE_NAME: string = "package-lock.json";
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

  private readonly folder: string;
  private readonly npmArguments: readonly string[];
  private readonly name: string;
  private readonly lockfile: string;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly output: Writable;
  private readonly waitAsync: (milliseconds: number) => Promise<void>;
  private readonly now: () => number;
  private readonly optionalPackages: OptionalPackages;

  public constructor(folder: string, shownFolder: string, npmArguments: readonly string[], environment: NodeJS.ProcessEnv, output: Writable,
    waitAsync: (milliseconds: number) => Promise<void> = delayAsync, now: () => number = Date.now) {
    this.folder = folder;
    this.npmArguments = npmArguments;
    this.name = shownFolder.length === 0 ? "npm ci" : `npm ci in ${shownFolder}`;
    this.lockfile = `${shownFolder}${NpmCi.LOCKFILE_NAME}`;
    this.environment = environment;
    this.output = output;
    this.waitAsync = waitAsync;
    this.now = now;
    this.optionalPackages = new OptionalPackages(folder, InstallPlatform.current());
  }

  private static isNetworkFailure(log: string): boolean {
    return (NpmCi.ERROR_CODE_PATTERN.test(log) && NpmCi.NETWORK_PATTERN.test(log)) || NpmCi.IDLE_PATTERN.test(log);
  }

  private static formatLines(lines: readonly string[]): string {
    return lines.map(t => `${t}\n`).join("");
  }

  public findLeftOut(): readonly LeftOutPackage[] {
    return this.optionalPackages.findLeftOut();
  }

  public async runAsync(npm: string, hasLeftOutBefore: boolean = false, onInstalledAsync: () => Promise<void> = async () => undefined): Promise<number> {
    const start = this.now();
    let hasLeftOut = hasLeftOutBefore;
    let last = await this.attemptAsync(npm, onInstalledAsync);
    for (const pause of NpmCi.RETRY_PAUSES) {
      const isLeavingOut = last.leftOut.length > 0;
      if (isLeavingOut ? hasLeftOut : last.exitCode === NpmCi.SUCCESS_EXIT_CODE || !NpmCi.isNetworkFailure(last.log))
        return this.finish(last);
      if (this.now() - start + pause > NpmCi.RETRY_LIMIT) {
        if (!isLeavingOut)
          this.output.write(this.formatOutOfTime());
        return this.finish(last);
      }
      this.output.write(isLeavingOut
        ? `${this.formatLeftOut(last.leftOut)} It runs again in ${pause / 1000} seconds. Its log of them:\n${NpmCi.formatLines(last.listLeftOutLines())}`
        : this.formatRetry(last.log.split(NpmCi.LINE_PATTERN).filter(t => NpmCi.REQUEST_PATTERN.test(t)).slice(-NpmCi.REQUEST_LINES), pause));
      hasLeftOut ||= isLeavingOut;
      await this.waitAsync(pause);
      last = await this.attemptAsync(npm, onInstalledAsync);
    }
    return this.finish(last);
  }

  private formatRetry(requests: readonly string[], pause: number): string {
    return `${this.name} stopped on a read that stalled, a connection that was reset or one that went idle, which npm doesn't retry, so it runs again in ${pause / 1000} seconds. Its last requests:\n${NpmCi.formatLines(requests)}`;
  }

  private formatOutOfTime(): string {
    return `${this.name} stopped on a read that stalled, a connection that was reset or one that went idle, and another run would start more than ${NpmCi.RETRY_LIMIT / 60000} minutes after the first, so the install fails.\n`;
  }

  private formatLeftOut(leftOut: readonly LeftOutPackage[]): string {
    return `${this.name} ended without an error, but left out ${leftOut.join(", ")}, which ${this.lockfile} locks for this system: npm leaves out an optional package whose download or unpacking fails, or whose engines refuse this Node.js or npm.`;
  }

  private finish(last: NpmCiAttempt): number {
    if (last.leftOut.length === 0)
      return last.exitCode;
    this.output.write(`${this.formatLeftOut(last.leftOut)} So the install fails. Its log of them:\n${NpmCi.formatLines(last.listLeftOutLines())}`);
    return NpmCi.FAILED_EXIT_CODE;
  }

  private async attemptAsync(npm: string, onInstalledAsync: () => Promise<void>): Promise<NpmCiAttempt> {
    const logs = mkdtempSync(path.join(tmpdir(), NpmCi.LOGS_PREFIX));
    try {
      const exitCode = await new Promise<number>((resolve, reject) => {
        const child = spawn(process.execPath, [npm, ...this.npmArguments], { cwd: this.folder, shell: false, stdio: "inherit", env: { ...this.environment, [NpmCi.LOGS_VARIABLE]: logs } });
        child.once("error", reject);
        child.once("close", code => resolve(code ?? NpmCi.FAILED_EXIT_CODE));
      });
      if (exitCode === NpmCi.SUCCESS_EXIT_CODE)
        await onInstalledAsync();
      return new NpmCiAttempt(exitCode, readdirSync(logs).sort().map(t => readFileSync(path.join(logs, t), "utf8")).join("\n"),
        exitCode === NpmCi.SUCCESS_EXIT_CODE ? this.findLeftOut() : []);
    }
    finally {
      rmSync(logs, { recursive: true, force: true });
    }
  }
}
