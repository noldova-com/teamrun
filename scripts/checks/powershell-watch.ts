/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Writable } from "node:stream";

import "@noldova/context.core";

import type { IDelays } from "../angular/interfaces/i-delays.ts";
import { NodeDelays } from "../angular/node-delays.ts";
import type { IWatchTools } from "./interfaces/i-watch-tools.ts";
import type { IWatchedShell } from "./interfaces/i-watched-shell.ts";
import { WatchRecord } from "./watch-record.ts";
import { WatchText } from "./watch-text.ts";
import { WindowsWatchTools } from "./windows-watch-tools.ts";

export class PowershellWatch {
  private static readonly INTERVAL_MILLISECONDS: number = 15_000;
  private static readonly LIMIT_MILLISECONDS: number = 10_000;
  private static readonly PLATFORM: string = "win32";
  private static readonly HOSTED: string = "github-hosted";
  private static readonly ARCHITECTURE: string = "X64";

  private readonly tools: IWatchTools;
  private readonly delays: IDelays;
  private readonly now: () => number;
  private hasRecorded: boolean = false;

  public constructor(tools: IWatchTools, delays: IDelays, now: () => number) {
    this.tools = tools;
    this.delays = delays;
    this.now = now;
  }

  public static createHosted(platform: string, environment: NodeJS.ProcessEnv): PowershellWatch | null {
    if (platform !== PowershellWatch.PLATFORM || environment["RUNNER_ENVIRONMENT"] !== PowershellWatch.HOSTED || environment["RUNNER_ARCH"] !== PowershellWatch.ARCHITECTURE)
      return null;
    return new PowershellWatch(new WindowsWatchTools(environment), new NodeDelays(), Date.now);
  }

  public async watchAsync<T>(runAsync: () => Promise<T>, output: Writable): Promise<T> {
    if (this.hasRecorded)
      return runAsync();
    const ending = new AbortController();
    const watching = this.followAsync(this.now(), output, ending.signal).catch(() => undefined);
    try {
      return await runAsync();
    }
    finally {
      ending.abort();
      await watching;
    }
  }

  private async followAsync(testsStarted: number, output: Writable, signal: AbortSignal): Promise<void> {
    const ended = new Promise<null>(resolve => signal.addEventListener("abort", () => resolve(null), { once: true }));
    while (!signal.aborted) {
      const shell = this.tools.startShell();
      try {
        if (await this.recordStandingAsync(shell, testsStarted, output, ended, signal))
          return;
      }
      finally {
        shell.stop();
      }
      await this.pauseAsync(PowershellWatch.INTERVAL_MILLISECONDS, signal);
    }
  }

  private async recordStandingAsync(shell: IWatchedShell, testsStarted: number, output: Writable, ended: Promise<null>, signal: AbortSignal): Promise<boolean> {
    const started = this.now();
    const waited = new AbortController();
    const isStanding = await Promise.race([shell.readyAsync.then(() => false), ended.then(() => false),
      this.pauseAsync(PowershellWatch.LIMIT_MILLISECONDS, AbortSignal.any([signal, waited.signal])).then(() => !signal.aborted && !waited.signal.aborted)]);
    waited.abort();
    if (!isStanding || Object.isUndefined(shell.pid))
      return false;
    this.hasRecorded = true;
    const title = `A new PowerShell isn't ready after ${this.secondsSince(started)} s, ${this.secondsSince(testsStarted)} s after these tests started, at ${new Date(this.now()).toISOString()} (#1385)`;
    const answered = Promise.race([shell.readyAsync, ended]).then(ready => this.answerOf(ready, started, signal));
    const load = await this.readLoadAsync(signal);
    const stacks = await this.tools.readStacksAsync(shell.pid, signal);
    const lines = WatchText.stacksOf(stacks.text);
    this.write(output, title, [...load, ...lines.length === 0 ? [WatchText.noStacksOf(stacks)] : lines]);
    const answer = await answered;
    this.write(output, answer.title, await answer.linesAsync);
    return true;
  }

  private answerOf(ready: boolean | null, started: number, signal: AbortSignal): WatchRecord {
    const seconds = this.secondsSince(started);
    if (Object.isNull(ready))
      return new WatchRecord(`The PowerShell still wasn't ready when the tests ended, after ${seconds} s (#1385)`, Promise.resolve([]));
    const title = ready ? `The PowerShell came back after ${seconds} s (#1385)` : `The PowerShell ended without an answer after ${seconds} s (#1385)`;
    return new WatchRecord(title, signal.aborted ? Promise.resolve([]) : this.readLoadAsync(signal));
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

  private write(output: Writable, title: string, lines: readonly string[]): void {
    output.write(lines.length === 0 ? `${title}\n` : `::group::${title}\n${lines.join("\n")}\n::endgroup::\n`);
  }
}
