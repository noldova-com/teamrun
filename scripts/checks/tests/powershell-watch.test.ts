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
import type { IShellListing } from "../interfaces/i-shell-listing.ts";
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

class StandInListing implements IShellListing {
  public readonly pid: number = 5;
  private readonly bench: Bench;

  public constructor(bench: Bench) {
    this.bench = bench;
  }

  public readAsync(signal: AbortSignal): Promise<ToolReading> {
    return this.bench.holdsListing ? this.bench.hold(this.bench.heldListings, signal) : Promise.resolve(this.bench.running);
  }

  public stop(): void {
    this.bench.listingStops++;
  }
}

class Bench implements IWatchTools, IDelays {
  private static readonly LOOK: number = 5_000;

  public readonly shells: PromiseWithResolvers<boolean>[] = [];
  public readonly delays: PendingDelay[] = [];
  public readonly looks: PendingDelay[] = [];
  public running: ToolReading = new ToolReading("end\n", true);
  public listings: number = 0;
  public listingStops: number = 0;
  public stackReads: number = 0;
  public readonly loadTimes: number[] = [];
  public readonly heldLoads: number[] = [];
  public readonly heldStacks: PromiseWithResolvers<ToolReading>[] = [];
  public holdsStacks: boolean = false;
  public holdsListing: boolean = false;
  public readonly heldListings: PromiseWithResolvers<ToolReading>[] = [];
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
    this.stackReads++;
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

  public startListing(): IShellListing {
    this.listings++;
    return new StandInListing(this);
  }

  public delayAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted)
      return Promise.reject(new Error("stopped"));
    const waiting = Promise.withResolvers<void>();
    signal.addEventListener("abort", () => waiting.reject(new Error("stopped")), { once: true });
    (milliseconds === Bench.LOOK ? this.looks : this.delays).push(new PendingDelay(milliseconds, waiting));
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

  public async lookAsync(...shells: readonly string[]): Promise<void> {
    await this.lookAtAsync(new ToolReading([...shells, "end"].join("\r\n"), true));
  }

  public async lookAtAsync(reading: ToolReading): Promise<void> {
    this.running = reading;
    this.looks.at(-1)?.waiting.resolve();
    await this.settleAsync();
  }

  public hold(held: PromiseWithResolvers<ToolReading>[], signal: AbortSignal): Promise<ToolReading> {
    const reading = Promise.withResolvers<ToolReading>();
    held.push(reading);
    signal.addEventListener("abort", () => reading.resolve(new ToolReading("", false, false, true)), { once: true });
    return reading.promise;
  }
}

const load = "The processes' load couldn't be read.\nDefender's log names no scan.";
const stack = "Thread 0\n  ntdll!NtWaitForSingleObject+0x14";

describe("PowershellWatch", () => {
  it("writes nothing while each PowerShell gets ready, starts the next one 15 s after it, stops them all, and says at the end how long they took", async () => {
    const bench = new Bench();
    const result = await bench.create().watchAsync(async () => {
      bench.time += 300;
      bench.shells[0]?.resolve(true);
      await bench.settleAsync();
      bench.delays.at(-1)?.waiting.resolve();
      await bench.settleAsync();
      bench.time += 2_000;
      bench.shells[1]?.resolve(true);
      await bench.settleAsync();
      return "passed";
    }, bench.output);

    assert.deepEqual([result, bench.text, bench.shells.length, bench.stops, bench.delays.map(t => t.milliseconds)], ["passed", `New PowerShells of the watch that got ready: 2, after a median of 0.3 s and at most 2.0 s, at ${Bench.at(100.3)} (#1385)\n`, 2, 2, [10_000, 15_000, 10_000, 15_000]]);
  });

  it("records a standing PowerShell once, then how long it took to come back, and goes on with the next one", async () => {
    const bench = new Bench();
    await bench.create().watchAsync(async () => {
      await bench.standAsync();
      bench.time += 35_000;
      bench.shells[0]?.resolve(true);
      await bench.settleAsync();
      await bench.standAsync(15);
      bench.shells[1]?.resolve(true);
      await bench.settleAsync();
    }, bench.output);

    assert.equal(bench.text, `::group::A new PowerShell isn't ready after 10.0 s, 10.0 s after these tests started, at ${Bench.at(110)} (#1385)\n${load}\n${stack}\n::endgroup::\n`
      + `::group::The PowerShell came back after 45.0 s (#1385)\n${load}\n::endgroup::\nNew PowerShells of the watch that got ready: 2, after a median of 0.0 s and at most 45.0 s, at ${Bench.at(100)} (#1385)\n`);
    assert.deepEqual([bench.shells.length, bench.stops], [2, 2]);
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
      + `::group::The PowerShell ended without an answer after 10.0 s (#1385)\n${load}\n::endgroup::\nThe watch saw no new PowerShell get ready (#1385)\n`);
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
      + `::group::The PowerShell came back after 12.0 s (#1385)\n${load}\n::endgroup::\nNew PowerShells of the watch that got ready: 1, after a median of 12.0 s and at most 12.0 s, at ${Bench.at(100)} (#1385)\n`);
  });

  it("ends with the tests while the stacks are read and the PowerShell still stands, and says so", async () => {
    const bench = new Bench();
    bench.holdsStacks = true;
    await bench.create().watchAsync(async () => {
      await bench.standAsync();
      bench.time += 50_000;
    }, bench.output);

    assert.match(bench.text, /\nIts stacks couldn't be read: the tests ended before the debugger finished\.\n::endgroup::\nThe PowerShell still wasn't ready when the tests ended, after 60\.0 s \(#1385\)\nThe watch saw no new PowerShell get ready \(#1385\)\n$/u);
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

    assert.match(bench.text, /::group::The PowerShell came back after 15\.0 s \(#1385\)\nThe processes' load couldn't be read: the tests ended before typeperf finished\.\nDefender's log names no scan\.\n::endgroup::\nNew PowerShells of the watch that got ready: 1, [^\n]+\n$/u);
  });

  it("goes on in the second pass of a run that reruns its failed tests, keeps each pass's result, and reads the stacks of three standing PowerShells at most", async () => {
    const bench = new Bench();
    const watch = bench.create();
    const passes: string[] = [];
    for (const pass of ["first", "second"])
      passes.push(await watch.watchAsync(async () => {
        await bench.standAsync();
        bench.shells.at(-1)?.resolve(true);
        await bench.settleAsync();
        await bench.standAsync(15);
        await bench.standAsync();
        return pass;
      }, bench.output));

    assert.deepEqual([passes, bench.shells.length, bench.stops, bench.stackReads], [["first", "second"], 4, 4, 3]);
    assert.deepEqual([bench.text.split("isn't ready after").length - 1, bench.text.split(stack).length - 1, bench.text.split("still wasn't ready").length - 1], [4, 3, 2]);
  });

  it("records once each PowerShell the tests have had running for 15 s, but neither its own, a lasting session, one from before the tests nor one that has just started", async () => {
    const bench = new Bench();
    await bench.create().watchAsync(async () => {
      bench.time += 60_000;
      const others = ["5 20000 100 command powershell.exe", "7 20000 100 command powershell.exe", "10 20000 100 session powershell.exe", "11 61000 100 command pwsh.exe"];
      await bench.lookAsync(...others, "8 14900 250 command powershell.exe", "9 16200 250 command pwsh.exe");
      await bench.lookAsync(...others, "8 20100 3000 command powershell.exe", "9 21300 250 command pwsh.exe");
    }, bench.output);

    const records = bench.text.split("\n").filter(t => t.includes("the tests started has"));
    assert.deepEqual(records, [`::group::A pwsh the tests started has been running for 16.2 s, with 0.3 s of processor time, at ${Bench.at(160)} (#1385)`,
      `::group::A powershell the tests started has been running for 20.1 s, with 3.0 s of processor time, at ${Bench.at(160)} (#1385)`]);
    assert.deepEqual([bench.text.split(stack).length - 1, bench.listings, bench.listingStops], [2, 1, 1]);
  });

  it("doesn't take its own PowerShell for one of the tests' when it's stopped while a listing is being read", async () => {
    const bench = new Bench();
    bench.holdsListing = true;
    await bench.create().watchAsync(async () => {
      await bench.standAsync();
      bench.time += 10_000;
      await bench.lookAsync();
      bench.shells[0]?.resolve(true);
      await bench.settleAsync();
      assert.deepEqual([bench.stops, bench.heldListings.length], [1, 1]);
      bench.heldListings[0]?.resolve(new ToolReading("7 19900 100 command powershell.exe\r\nend\r\n", true));
      await bench.settleAsync();
      assert.equal(bench.looks.length, 2);
    }, bench.output);

    assert.equal(bench.text.includes("the tests started has"), false);
  });

  it("records a later PowerShell with an ended one's number", async () => {
    const bench = new Bench();
    await bench.create().watchAsync(async () => {
      bench.time += 60_000;
      await bench.lookAsync("9 16000 250 command pwsh.exe");
      await bench.lookAsync("9 21000 250 command pwsh.exe");
      assert.equal(bench.stackReads, 1);
      await bench.lookAsync();
      await bench.lookAsync("9 16000 250 command pwsh.exe");
    }, bench.output);

    assert.equal(bench.stackReads, 2);
  });

  it("says when Windows didn't list the PowerShells, starts a new listing then, and is quiet when the tests ended first", async () => {
    const bench = new Bench();
    await bench.create().watchAsync(async () => {
      await bench.lookAtAsync(new ToolReading("", false, true));
      await bench.lookAtAsync(new ToolReading("", false));
      await bench.lookAsync();
    }, bench.output);
    const stopped = new Bench();
    await stopped.create().watchAsync(async () => {
      stopped.holdsListing = true;
      await stopped.lookAsync();
    }, stopped.output);

    assert.deepEqual(bench.text.split("\n").filter(t => t.startsWith("Windows")), [`Windows didn't list the running PowerShells within 10 s, at ${Bench.at(100)} (#1385)`,
      `Windows didn't list the running PowerShells, at ${Bench.at(100)} (#1385)`]);
    assert.deepEqual([bench.listings, bench.listingStops, stopped.listings, stopped.listingStops, stopped.text.includes("Windows didn't")], [3, 3, 1, 1, false]);
  });

  it("reads the stacks of four of the tests' PowerShells, names up to 40, and then looks no more", async () => {
    const bench = new Bench();
    await bench.create().watchAsync(async () => {
      bench.time += 60_000;
      await bench.lookAsync(...Array.from({ length: 41 }, (_, index) => `${100 + index} 20000 100 command pwsh.exe`));
    }, bench.output);

    assert.deepEqual([bench.stackReads, bench.text.split("the tests started has").length - 1, bench.looks.length], [4, 40, 1]);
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
