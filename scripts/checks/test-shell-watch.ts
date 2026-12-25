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

  public async followAsync(output: Writable, own: ReadonlySet<number>, signal: AbortSignal): Promise<void> {
    while (!signal.aborted && this.count < TestShellWatch.RECORDS) {
      await this.delays.delayAsync(TestShellWatch.INTERVAL_MILLISECONDS, signal).catch(() => undefined);
      if (signal.aborted)
        return;
      const reading = await this.tools.readShellsAsync(signal);
      const running = RunningShell.listOf(reading.text).filter(t => !own.has(t.pid) && t.seconds >= TestShellWatch.LIMIT_SECONDS);
      if (reading.isRead)
        this.forgetEnded(running);
      for (const shell of running.filter(t => !this.recorded.has(t.pid)))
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
    const processor = Object.isNull(shell.processor) ? "not read" : `${shell.processor.toFixed(0)}%`;
    const title = `A ${shell.name} the tests started has been running for ${shell.seconds.toFixed(1)} s, processor ${processor}, at ${new Date(this.now()).toISOString()} (#1385)`;
    const lines = this.count > TestShellWatch.STACKS ? [] : WatchText.stackLinesOf(await this.tools.readStacksAsync(shell.pid, signal));
    output.write(WatchText.groupOf(title, lines));
  }
}
