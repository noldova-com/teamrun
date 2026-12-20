/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { statSync } from "node:fs";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import type { IDelays } from "../angular/interfaces/i-delays.ts";
import { NodeDelays } from "../angular/node-delays.ts";
import type { IWatchTools } from "./interfaces/i-watch-tools.ts";
import type { IWatchedShell } from "./interfaces/i-watched-shell.ts";
import { WatchText } from "./watch-text.ts";
import { WindowsWatchTools } from "./windows-watch-tools.ts";

export class PowershellWatch {
  private static readonly INTERVAL_MILLISECONDS: number = 15_000;
  private static readonly LIMIT_MILLISECONDS: number = 10_000;
  private static readonly PLATFORM: string = "win32";
  private static readonly HOSTED: string = "github-hosted";
  private static readonly ARCHITECTURE: string = "X64";
  private static readonly NO_STACKS: string = "Its stacks couldn't be read.";

  private readonly tools: IWatchTools;
  private readonly delays: IDelays;
  private readonly output: Writable;
  private readonly now: () => number;
  private readonly jobStarted: number | null;

  public constructor(tools: IWatchTools, delays: IDelays, output: Writable, now: () => number, jobStarted: number | null) {
    this.tools = tools;
    this.delays = delays;
    this.output = output;
    this.now = now;
    this.jobStarted = jobStarted;
  }

  public static createHosted(platform: string, environment: NodeJS.ProcessEnv, output: Writable): PowershellWatch | null {
    const isHosted = platform === PowershellWatch.PLATFORM && environment["RUNNER_ENVIRONMENT"] === PowershellWatch.HOSTED && environment["RUNNER_ARCH"] === PowershellWatch.ARCHITECTURE;
    const event = environment["GITHUB_EVENT_PATH"];
    const started = Object.isUndefined(event) ? undefined : statSync(event, { throwIfNoEntry: false })?.mtimeMs;
    return isHosted ? new PowershellWatch(new WindowsWatchTools(environment), new NodeDelays(), output, Date.now, started ?? null) : null;
  }

  public async watchAsync<T>(runAsync: () => Promise<T>): Promise<T> {
    const ending = new AbortController();
    const watching = this.followAsync(ending.signal).catch(() => undefined);
    try {
      return await runAsync();
    }
    finally {
      ending.abort();
      await watching;
    }
  }

  private async followAsync(signal: AbortSignal): Promise<void> {
    const ended = new Promise<null>(resolve => signal.addEventListener("abort", () => resolve(null), { once: true }));
    while (!signal.aborted) {
      const shell = this.tools.startShell();
      try {
        if (await this.recordStandingAsync(shell, ended, signal))
          return;
      }
      finally {
        shell.stop();
      }
      await this.pauseAsync(PowershellWatch.INTERVAL_MILLISECONDS, signal);
    }
  }

  private async recordStandingAsync(shell: IWatchedShell, ended: Promise<null>, signal: AbortSignal): Promise<boolean> {
    const started = this.now();
    const waited = new AbortController();
    const isStanding = await Promise.race([shell.readyAsync.then(() => false), ended.then(() => false),
      this.pauseAsync(PowershellWatch.LIMIT_MILLISECONDS, AbortSignal.any([signal, waited.signal])).then(() => !signal.aborted && !waited.signal.aborted)]);
    waited.abort();
    if (!isStanding || Object.isUndefined(shell.pid))
      return false;
    const job = Object.isNull(this.jobStarted) ? "" : `, ${this.secondsSince(this.jobStarted)} s after the job started`;
    const title = `A new PowerShell isn't ready after ${this.secondsSince(started)} s${job} (#1385)`;
    const back = shell.readyAsync.then(t => t ? `The PowerShell came back after ${this.secondsSince(started)} s` : `The PowerShell ended without an answer after ${this.secondsSince(started)} s`);
    const [stacks, load] = await Promise.all([this.tools.readStacksAsync(shell.pid, signal).then(t => WatchText.stacksOf(t)), this.readLoadAsync(signal)]);
    this.write(title, [...load, ...stacks.length === 0 ? [PowershellWatch.NO_STACKS] : stacks]);
    const answer = await Promise.race([back, ended]);
    if (Object.isNull(answer))
      this.write(`The PowerShell still wasn't ready when the tests ended, after ${this.secondsSince(started)} s (#1385)`, []);
    else
      this.write(`${answer} (#1385)`, await this.readLoadAsync(signal));
    return true;
  }

  private async readLoadAsync(signal: AbortSignal): Promise<readonly string[]> {
    const [load, scans] = await Promise.all([this.tools.readLoadAsync(signal), this.tools.readScansAsync(signal)]);
    return [...WatchText.loadOf(load), WatchText.scanOf(scans)];
  }

  private pauseAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    return this.delays.delayAsync(milliseconds, signal).catch(() => undefined);
  }

  private secondsSince(moment: number): string {
    return ((this.now() - moment) / 1000).toFixed(1);
  }

  private write(title: string, lines: readonly string[]): void {
    this.output.write(lines.length === 0 ? `${title}\n` : `::group::${title}\n${lines.join("\n")}\n::endgroup::\n`);
  }
}
