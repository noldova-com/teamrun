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
import { ShellTime } from "./shell-time.ts";
import { ShellTimes } from "./shell-times.ts";
import { TestShellWatch } from "./test-shell-watch.ts";
import { WatchRecord } from "./watch-record.ts";
import { WatchText } from "./watch-text.ts";
import { WatchedShell } from "./watched-shell.ts";
import { WindowsWatchTools } from "./windows-watch-tools.ts";

export class PowershellWatch {
  private static readonly INTERVAL_MILLISECONDS: number = 15_000;
  private static readonly LIMIT_MILLISECONDS: number = 10_000;
  private static readonly STACKS: number = 3;
  private static readonly PLATFORM: string = "win32";
  private static readonly HOSTED: string = "github-hosted";
  private static readonly ARCHITECTURE: string = "X64";

  private readonly tools: IWatchTools;
  private readonly delays: IDelays;
  private readonly now: () => number;
  private readonly tests: TestShellWatch;
  private readonly own: Set<number> = new Set<number>();
  private records: number = 0;

  public constructor(tools: IWatchTools, delays: IDelays, now: () => number) {
    this.tools = tools;
    this.delays = delays;
    this.now = now;
    this.tests = new TestShellWatch(tools, delays, now);
  }

  public static createHosted(platform: string, environment: NodeJS.ProcessEnv): PowershellWatch | null {
    if (platform !== PowershellWatch.PLATFORM || environment["RUNNER_ENVIRONMENT"] !== PowershellWatch.HOSTED || environment["RUNNER_ARCH"] !== PowershellWatch.ARCHITECTURE)
      return null;
    return new PowershellWatch(new WindowsWatchTools(environment), new NodeDelays(), Date.now);
  }

  public async watchAsync<T>(runAsync: () => Promise<T>, output: Writable): Promise<T> {
    const ending = new AbortController();
    const times = new ShellTimes();
    const watching = Promise.allSettled([this.followAsync(this.now(), times, output, ending.signal), this.tests.followAsync(output, this.own, ending.signal)]);
    try {
      return await runAsync();
    }
    finally {
      ending.abort();
      await watching;
      this.write(output, times.format(), []);
    }
  }

  private async followAsync(testsStarted: number, times: ShellTimes, output: Writable, signal: AbortSignal): Promise<void> {
    const ended = new Promise<null>(resolve => signal.addEventListener("abort", () => resolve(null), { once: true }));
    while (!signal.aborted) {
      const shell = this.tools.startShell();
      const started = this.now();
      if (!Object.isUndefined(shell.pid))
        this.own.add(shell.pid);
      const readyAsync = shell.readyAsync.then(isReady => {
        if (isReady && !signal.aborted)
          times.add(new ShellTime((this.now() - started) / 1000, started));
        return isReady;
      });
      try {
        await this.recordStandingAsync(new WatchedShell(shell.pid, readyAsync, () => shell.stop()), started, testsStarted, output, ended, signal);
      }
      finally {
        shell.stop();
        if (!Object.isUndefined(shell.pid))
          this.own.delete(shell.pid);
      }
      await this.pauseAsync(PowershellWatch.INTERVAL_MILLISECONDS, signal);
    }
  }

  private async recordStandingAsync(shell: IWatchedShell, started: number, testsStarted: number, output: Writable, ended: Promise<null>, signal: AbortSignal): Promise<void> {
    const waited = new AbortController();
    const isStanding = await Promise.race([shell.readyAsync.then(() => false), ended.then(() => false),
      this.pauseAsync(PowershellWatch.LIMIT_MILLISECONDS, AbortSignal.any([signal, waited.signal])).then(() => !signal.aborted && !waited.signal.aborted)]);
    waited.abort();
    if (!isStanding || Object.isUndefined(shell.pid))
      return;
    this.records++;
    const title = `A new PowerShell isn't ready after ${this.secondsSince(started)} s, ${this.secondsSince(testsStarted)} s after these tests started, at ${new Date(this.now()).toISOString()} (#1385)`;
    const answered = Promise.race([shell.readyAsync, ended]).then(ready => this.answerOf(ready, started, signal));
    const isDetailed = this.records <= PowershellWatch.STACKS;
    const load = await this.readLoadAsync(signal);
    const stacks = isDetailed ? WatchText.stackLinesOf(await this.tools.readStacksAsync(shell.pid, signal)) : [];
    this.write(output, title, [...load, ...stacks]);
    const answer = await answered;
    this.write(output, answer.title, await answer.linesAsync);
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
    output.write(WatchText.groupOf(title, lines));
  }
}
