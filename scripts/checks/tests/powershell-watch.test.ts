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
  public stops: number = 0;
  public text: string = "";
  public time: number = 100_000;
  public stacks: string = ".  0  Id: 41c.70c Suspend: 1\n00 00000059`1467d588 00007ffc`5dd9a34e     ntdll!NtWaitForSingleObject+0x14\n";

  public startShell(): IWatchedShell {
    const ready = Promise.withResolvers<boolean>();
    this.shells.push(ready);
    return new WatchedShell(7, ready.promise, () => this.stops++);
  }

  public async readStacksAsync(): Promise<string> {
    return this.stacks;
  }

  public async readLoadAsync(): Promise<string> {
    return "";
  }

  public async readScansAsync(): Promise<string> {
    return "";
  }

  public delayAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted)
      return Promise.reject(new Error("stopped"));
    const waiting = Promise.withResolvers<void>();
    signal.addEventListener("abort", () => waiting.reject(new Error("stopped")), { once: true });
    this.delays.push(new PendingDelay(milliseconds, waiting));
    return waiting.promise;
  }

  public create(jobStarted: number | null = null): PowershellWatch {
    const output = new Writable({
      write: (chunk, _, done) => {
        this.text += String(chunk);
        done();
      }
    });
    return new PowershellWatch(this, this, output, () => this.time, jobStarted);
  }

  public async settleAsync(): Promise<void> {
    for (let turn = 0; turn < 10; turn++)
      await new Promise<void>(resolve => setImmediate(resolve));
  }
}

const load = "The processes' load couldn't be read.\nDefender's log names no scan.";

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
    });

    assert.deepEqual([result, bench.text, bench.shells.length, bench.stops, bench.delays.map(t => t.milliseconds)], ["passed", "", 2, 2, [10_000, 15_000, 10_000, 15_000]]);
  });

  it("records a standing PowerShell once, then how long it took to come back, and starts no other one", async () => {
    const bench = new Bench();
    await bench.create(40_000).watchAsync(async () => {
      bench.time += 10_000;
      bench.delays[0]?.waiting.resolve();
      await bench.settleAsync();
      bench.time += 35_000;
      bench.shells[0]?.resolve(true);
      await bench.settleAsync();
    });

    assert.equal(bench.text, `::group::A new PowerShell isn't ready after 10.0 s, 70.0 s after the job started (#1385)\n${load}\nThread 0\n  ntdll!NtWaitForSingleObject+0x14\n::endgroup::\n`
      + `::group::The PowerShell came back after 45.0 s (#1385)\n${load}\n::endgroup::\n`);
    assert.deepEqual([bench.shells.length, bench.stops], [1, 1]);
  });

  it("says when the PowerShell ended without an answer, and when its stacks couldn't be read", async () => {
    const bench = new Bench();
    bench.stacks = "Access is denied.";
    await bench.create().watchAsync(async () => {
      bench.time += 10_000;
      bench.delays[0]?.waiting.resolve();
      await bench.settleAsync();
      bench.shells[0]?.resolve(false);
      await bench.settleAsync();
    });

    assert.equal(bench.text, `::group::A new PowerShell isn't ready after 10.0 s (#1385)\n${load}\nIts stacks couldn't be read.\n::endgroup::\n`
      + `::group::The PowerShell ended without an answer after 10.0 s (#1385)\n${load}\n::endgroup::\n`);
  });

  it("ends with the tests while a PowerShell still stands, and says so", async () => {
    const bench = new Bench();
    await bench.create().watchAsync(async () => {
      bench.time += 10_000;
      bench.delays[0]?.waiting.resolve();
      await bench.settleAsync();
      bench.time += 50_000;
    });

    assert.match(bench.text, /::endgroup::\nThe PowerShell still wasn't ready when the tests ended, after 60\.0 s \(#1385\)\n$/u);
    assert.equal(bench.stops, 1);
  });

  it("leaves the tests' own failure as it is, and never fails them itself", async () => {
    const bench = new Bench();
    await assert.rejects(bench.create().watchAsync(() => Promise.reject(new Error("a test process didn't start"))), { message: "a test process didn't start" });
    bench.startShell = () => {
      throw new Error("no PowerShell");
    };

    assert.equal(await bench.create().watchAsync(async () => "passed"), "passed");
  });

  it("is created only on GitHub's hosted Windows x64 machine", () => {
    const output = new Writable();
    const hosted = { RUNNER_ENVIRONMENT: "github-hosted", RUNNER_ARCH: "X64" };
    const created = [PowershellWatch.createHosted("win32", hosted, output), PowershellWatch.createHosted("linux", hosted, output), PowershellWatch.createHosted("win32", { ...hosted, RUNNER_ARCH: "ARM64" }, output),
      PowershellWatch.createHosted("win32", { ...hosted, RUNNER_ENVIRONMENT: "self-hosted" }, output), PowershellWatch.createHosted("win32", {}, output)];

    assert.deepEqual(created.map(t => Object.isNull(t)), [false, true, true, true, true]);
  });
});
