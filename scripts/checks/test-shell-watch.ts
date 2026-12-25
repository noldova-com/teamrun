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
import type { IShellListing } from "./interfaces/i-shell-listing.ts";
import type { IWatchTools } from "./interfaces/i-watch-tools.ts";
import { RunningShell } from "./running-shell.ts";
import { WatchText } from "./watch-text.ts";

export class TestShellWatch {
  private static readonly INTERVAL_MILLISECONDS: number = 5_000;
  private static readonly LIMIT_SECONDS: number = 15;
  private static readonly STACKS: number = 4;
  private static readonly RECORDS: number = 40;

  private readonly tools: IWatchTools;
  private readonly delays: IDelays;
  private readonly now: () => number;
  private readonly recorded: Set<number> = new Set<number>();
  private count: number = 0;

  public constructor(tools: IWatchTools, delays: IDelays, now: () => number) {
    this.tools = tools;
    this.delays = delays;
    this.now = now;
  }

  public async followAsync(output: Writable, own: Set<number>, signal: AbortSignal): Promise<void> {
    const testsStarted = this.now();
    while (!signal.aborted && this.count < TestShellWatch.RECORDS) {
      const listing = this.tools.startListing();
      if (!Object.isUndefined(listing.pid))
        own.add(listing.pid);
      try {
        await this.readAsync(listing, testsStarted, output, own, signal);
      }
      finally {
        listing.stop();
      }
    }
  }

  private async readAsync(listing: IShellListing, testsStarted: number, output: Writable, own: ReadonlySet<number>, signal: AbortSignal): Promise<void> {
    while (this.count < TestShellWatch.RECORDS) {
      await this.delays.delayAsync(TestShellWatch.INTERVAL_MILLISECONDS, signal).catch(() => undefined);
      if (signal.aborted)
        return;
      const before = new Set(own);
      const reading = await listing.readAsync(signal);
      if (reading.isStopped)
        return;
      if (!reading.isRead) {
        this.count++;
        output.write(`Windows didn't list the running PowerShells${reading.isTimedOut ? " within 10 s" : ""}, at ${new Date(this.now()).toISOString()} (#1385)\n`);
        return;
      }
      const elapsed = (this.now() - testsStarted) / 1000;
      const running = RunningShell.listOf(reading.text).filter(t => !before.has(t.pid) && !own.has(t.pid) && !t.isSession && t.seconds >= TestShellWatch.LIMIT_SECONDS && t.seconds < elapsed);
      this.forgetEnded(running);
      for (const shell of running.filter(t => !this.recorded.has(t.pid)).slice(0, TestShellWatch.RECORDS - this.count))
        await this.recordAsync(shell, output, signal);
    }
  }

  private forgetEnded(running: readonly RunningShell[]): void {
    for (const pid of [...this.recorded].filter(t => !running.some(u => u.pid === t)))
      this.recorded.delete(pid);
  }

  private async recordAsync(shell: RunningShell, output: Writable, signal: AbortSignal): Promise<void> {
    this.recorded.add(shell.pid);
    this.count++;
    const title = `A ${shell.name} the tests started has been running for ${shell.seconds.toFixed(1)} s, with ${shell.processorSeconds.toFixed(1)} s of processor time, at ${new Date(this.now()).toISOString()} (#1385)`;
    const lines = this.count > TestShellWatch.STACKS ? [] : WatchText.stackLinesOf(await this.tools.readStacksAsync(shell.pid, signal));
    output.write(WatchText.groupOf(title, lines));
  }
}
