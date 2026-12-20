/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { describe, it } from "node:test";

import "@noldova/context.core";

import type { IDelays } from "../../angular/interfaces/i-delays.ts";
import type { IWatchTools } from "../interfaces/i-watch-tools.ts";
import type { IWatchedShell } from "../interfaces/i-watched-shell.ts";
import { PowershellWatch } from "../powershell-watch.ts";
import { ToolReading } from "../tool-reading.ts";
import { WatchedShell } from "../watched-shell.ts";

class PendingDelay {
  public readonly milliseconds: number;
  public readonly waiting: PromiseWithResolvers<void>;

  public constructor(milliseconds: number, waiting: PromiseWithResolvers<void>) {
    this.milliseconds = milliseconds;
    this.waiting = waiting;
  }
}

class Bench implements IWatchTools, IDelays {
  public readonly shells: PromiseWithResolvers<boolean>[] = [];
  public readonly delays: PendingDelay[] = [];
  public readonly loadTimes: number[] = [];
  public readonly heldLoads: number[] = [];
  public readonly heldStacks: PromiseWithResolvers<ToolReading>[] = [];
  public holdsStacks: boolean = false;
  public stops: number = 0;
  public text: string = "";
  public time: number = 100_000;
  public stacks: ToolReading = new ToolReading(".  0  Id: 41c.70c Suspend: 1\n00 00000059`1467d588 00007ffc`5dd9a34e     ntdll!NtWaitForSingleObject+0x14\n", true);
  public readonly output: Writable = new Writable({
    write: (chunk, _, done) => {
      this.text += String(chunk);
      done();
    }
  });

  public startShell(): IWatchedShell {
    const ready = Promise.withResolvers<boolean>();
    this.shells.push(ready);
    return new WatchedShell(7, ready.promise, () => this.stops++);
  }

  public readStacksAsync(_: number, signal: AbortSignal): Promise<ToolReading> {
    if (!this.holdsStacks)
      return Promise.resolve(this.stacks);
    return this.hold(this.heldStacks, signal);
  }

  public readLoadAsync(signal: AbortSignal): Promise<ToolReading> {
    const index = this.loadTimes.push(this.time) - 1;
    return this.heldLoads.includes(index) ? this.hold([], signal) : Promise.resolve(new ToolReading("", true));
  }

  public async readScansAsync(): Promise<ToolReading> {
    return new ToolReading("", true);
  }

  public delayAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted)
      return Promise.reject(new Error("stopped"));
    const waiting = Promise.withResolvers<void>();
    signal.addEventListener("abort", () => waiting.reject(new Error("stopped")), { once: true });
    this.delays.push(new PendingDelay(milliseconds, waiting));
    return waiting.promise;
  }

  public static at(seconds: number): string {
    return new Date(seconds * 1000).toISOString();
  }

  public create(): PowershellWatch {
    return new PowershellWatch(this, this, () => this.time);
  }

  public async settleAsync(): Promise<void> {
    for (let turn = 0; turn < 10; turn++)
      await new Promise<void>(resolve => setImmediate(resolve));
  }

  public async standAsync(seconds: number = 10): Promise<void> {
    this.time += seconds * 1000;
    this.delays.at(-1)?.waiting.resolve();
    await this.settleAsync();
  }

  private hold(held: PromiseWithResolvers<ToolReading>[], signal: AbortSignal): Promise<ToolReading> {
    const reading = Promise.withResolvers<ToolReading>();
    held.push(reading);
    signal.addEventListener("abort", () => reading.resolve(new ToolReading("", false, false, true)), { once: true });
    return reading.promise;
  }
}

const load = "The processes' load couldn't be read.\nDefender's log names no scan.";
const stack = "Thread 0\n  ntdll!NtWaitForSingleObject+0x14";

describe("PowershellWatch", () => {
  it("writes nothing while each PowerShell gets ready, starts the next one 15 s after it, and stops them all", async () => {
    const bench = new Bench();
    const result = await bench.create().watchAsync(async () => {
      bench.shells[0]?.resolve(true);
      await bench.settleAsync();
      bench.delays.at(-1)?.waiting.resolve();
      await bench.settleAsync();
      bench.shells[1]?.resolve(true);
      await bench.settleAsync();
      return "passed";
    }, bench.output);

    assert.deepEqual([result, bench.text, bench.shells.length, bench.stops, bench.delays.map(t => t.milliseconds)], ["passed", "", 2, 2, [10_000, 15_000, 10_000, 15_000]]);
  });

  it("records a standing PowerShell once, then how long it took to come back, and starts no other one", async () => {
    const bench = new Bench();
    await bench.create().watchAsync(async () => {
      await bench.standAsync();
      bench.time += 35_000;
      bench.shells[0]?.resolve(true);
      await bench.settleAsync();
    }, bench.output);

    assert.equal(bench.text, `::group::A new PowerShell isn't ready after 10.0 s, 10.0 s after these tests started, at ${Bench.at(110)} (#1385)\n${load}\n${stack}\n::endgroup::\n`
      + `::group::The PowerShell came back after 45.0 s (#1385)\n${load}\n::endgroup::\n`);
    assert.deepEqual([bench.shells.length, bench.stops], [1, 1]);
  });

  it("counts the time from when these tests started, not from when the standing PowerShell did, and gives the UTC time", async () => {
    const bench = new Bench();
    await bench.create().watchAsync(async () => {
      bench.shells[0]?.resolve(true);
      await bench.settleAsync();
      await bench.standAsync(15);
      await bench.standAsync();
    }, bench.output);

    assert.match(bench.text, new RegExp(`^::group::A new PowerShell isn't ready after 10\\.0 s, 25\\.0 s after these tests started, at ${Bench.at(125).replaceAll(".", "\\.")} \\(#1385\\)\n`, "u"));
  });

  it("says when the PowerShell ended without an answer, and why its stacks couldn't be read", async () => {
    const reasons: string[] = [];
    for (const stacks of [new ToolReading("Access is denied.", true), new ToolReading("", false), new ToolReading("", false, true)]) {
      const bench = new Bench();
      bench.stacks = stacks;
      await bench.create().watchAsync(async () => {
        await bench.standAsync();
        bench.shells[0]?.resolve(false);
        await bench.settleAsync();
      }, bench.output);
      reasons.push(bench.text);
    }

    assert.equal(reasons[0], `::group::A new PowerShell isn't ready after 10.0 s, 10.0 s after these tests started, at ${Bench.at(110)} (#1385)\n${load}\nIts stacks couldn't be read.\n::endgroup::\n`
      + `::group::The PowerShell ended without an answer after 10.0 s (#1385)\n${load}\n::endgroup::\n`);
    assert.deepEqual(reasons.slice(1).map(t => /Its stacks.*/u.exec(t)?.[0]), ["Its stacks couldn't be read: the debugger failed.", "Its stacks couldn't be read: the debugger didn't finish within 60 s."]);
  });

  it("reads the load the moment the PowerShell comes back, while the stacks are still being read, and writes the records in order", async () => {
    const bench = new Bench();
    bench.holdsStacks = true;
    await bench.create().watchAsync(async () => {
      await bench.standAsync();
      bench.time += 2_000;
      bench.shells[0]?.resolve(true);
      await bench.settleAsync();
      const before = [...bench.loadTimes];
      bench.time += 48_000;
      bench.heldStacks[0]?.resolve(bench.stacks);
      await bench.settleAsync();
      assert.deepEqual(before, [110_000, 112_000]);
    }, bench.output);

    assert.equal(bench.text, `::group::A new PowerShell isn't ready after 10.0 s, 10.0 s after these tests started, at ${Bench.at(110)} (#1385)\n${load}\n${stack}\n::endgroup::\n`
      + `::group::The PowerShell came back after 12.0 s (#1385)\n${load}\n::endgroup::\n`);
  });

  it("ends with the tests while the stacks are read and the PowerShell still stands, and says so", async () => {
    const bench = new Bench();
    bench.holdsStacks = true;
    await bench.create().watchAsync(async () => {
      await bench.standAsync();
      bench.time += 50_000;
    }, bench.output);

    assert.match(bench.text, /\nIts stacks couldn't be read: the tests ended before the debugger finished\.\n::endgroup::\nThe PowerShell still wasn't ready when the tests ended, after 60\.0 s \(#1385\)\n$/u);
    assert.deepEqual([bench.stops, bench.loadTimes.length], [1, 1]);
  });

  it("ends with the tests while the load is read after the PowerShell came back, and says the load wasn't read", async () => {
    const bench = new Bench();
    bench.heldLoads.push(1);
    await bench.create().watchAsync(async () => {
      await bench.standAsync();
      bench.time += 5_000;
      bench.shells[0]?.resolve(true);
      await bench.settleAsync();
    }, bench.output);

    assert.match(bench.text, /::group::The PowerShell came back after 15\.0 s \(#1385\)\nThe processes' load couldn't be read: the tests ended before typeperf finished\.\nDefender's log names no scan\.\n::endgroup::\n$/u);
  });

  it("writes one record for both passes of a run that reruns its failed tests, and keeps each pass's result", async () => {
    const bothStand = new Bench();
    const watch = bothStand.create();
    const both = [await watch.watchAsync(async () => {
      await bothStand.standAsync();
      return "first";
    }, bothStand.output), await watch.watchAsync(async () => {
      await bothStand.standAsync();
      return "second";
    }, bothStand.output)];
    const laterStands = new Bench();
    const later = laterStands.create();
    const quietFirst = [await later.watchAsync(async () => {
      laterStands.shells[0]?.resolve(true);
      await laterStands.settleAsync();
      return false;
    }, laterStands.output), await later.watchAsync(async () => {
      await laterStands.standAsync();
      return true;
    }, laterStands.output)];

    assert.deepEqual([both, bothStand.shells.length, bothStand.text.split("isn't ready").length - 1], [["first", "second"], 1, 1]);
    assert.deepEqual([quietFirst, laterStands.shells.length, laterStands.text.split("isn't ready").length - 1], [[false, true], 2, 1]);
  });

  it("leaves the tests' own failure as it is, and never fails them itself", async () => {
    const bench = new Bench();
    await assert.rejects(bench.create().watchAsync(() => Promise.reject(new Error("a test process didn't start")), bench.output), { message: "a test process didn't start" });
    bench.startShell = () => {
      throw new Error("no PowerShell");
    };

    assert.equal(await bench.create().watchAsync(async () => "passed", bench.output), "passed");
  });

  it("is created only on GitHub's hosted Windows x64 machine, whatever the event file's path", () => {
    const hosted = { RUNNER_ENVIRONMENT: "github-hosted", RUNNER_ARCH: "X64" };
    const created = ["missing.json", "bad\0path", "", undefined].flatMap(event => {
      const withEvent = Object.isUndefined(event) ? hosted : { ...hosted, GITHUB_EVENT_PATH: event };
      return [PowershellWatch.createHosted("win32", withEvent), PowershellWatch.createHosted("linux", withEvent), PowershellWatch.createHosted("win32", { ...withEvent, RUNNER_ARCH: "ARM64" }),
        PowershellWatch.createHosted("win32", { ...withEvent, RUNNER_ENVIRONMENT: "self-hosted" })];
    });

    assert.deepEqual(created.map(t => Object.isNull(t)), Array.from({ length: 4 }, () => [false, true, true, true]).flat());
    assert.equal(PowershellWatch.createHosted("win32", {}), null);
  });
});
