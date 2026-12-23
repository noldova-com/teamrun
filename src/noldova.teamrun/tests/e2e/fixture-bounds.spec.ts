/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { BoundedCommand } from "./fixtures/bounded-command.ts";
import { HolderProcess } from "./fixtures/holder-process.ts";
import { LaunchedApps } from "./fixtures/launched-apps.ts";
import LeftoversReporter from "./fixtures/leftovers-reporter.ts";
import { ProcessControl } from "./fixtures/process-control.ts";
import { StartedTests } from "./fixtures/started-tests.ts";
import { StopFailure } from "./fixtures/stop-failure.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const HOLDER: string = HolderProcess.scriptOf("inherit", true);

test.describe("the end-to-end fixture's bounds", () => {
  test("ends nothing for a number that is no program's id, as an empty output gives", () => {
    const asked: number[] = [];
    const kill = process.kill;
    process.kill = id => {
      asked.push(id);
      return true;
    };
    try {
      for (const pid of [Number(""), 1, -7, 7.5, Number.NaN]) {
        expect(() => ProcessControl.stop(pid)).toThrow(RangeError);
        expect(() => ProcessControl.stopGroup(pid)).toThrow(RangeError);
      }
    }
    finally {
      process.kill = kill;
    }

    expect(asked).toEqual([]);
  });

  test("fails a command it waits for by naming it once its limit passes, even one that ignores TERM and whose child holds its output open", () => {
    const work = mkdtempSync(path.join(tmpdir(), "trb-"));
    const file = path.join(work, "child.pid");
    const started = Date.now();
    try {
      expect(() => BoundedCommand.run(process.execPath, ["-e", HOLDER, file], { encoding: "utf8" }, 2_000))
        .toThrow(`${process.execPath} -e ${HOLDER} ${file} ran past its 2000 ms and was stopped.`);
      expect(Date.now() - started).toBeLessThan(20_000);
    }
    finally {
      const child = TeamRunApp.readPid(file);
      if (!Object.isNull(child) && ProcessControl.isRunning(child))
        ProcessControl.stop(child);
      rmSync(work, { recursive: true, force: true });
    }
  });

  test("keeps a program's failure to stop when reading what it did throws, as a ps past its limit does", () => {
    const failure = new Error("Expected: false\nReceived: true");

    const thrown = StopFailure.of(failure, () => {
      throw new Error("ps -o pid=,pgid=,tpgid=,stat=,ucomm= -p 1 ran past its 5000 ms and was stopped.");
    });

    expect([thrown.message, thrown.cause])
      .toEqual(["Expected: false\nReceived: true\nThe details couldn't be read: ps -o pid=,pgid=,tpgid=,stat=,ucomm= -p 1 ran past its 5000 ms and was stopped.", failure]);
  });

  test("keeps a failure that isn't an Error as text, with what the program did", () => {
    expect(StopFailure.of("timed out", () => "The program stopped beating.").message).toBe("timed out\nThe program stopped beating.");
  });

  test("lists a process's group, and says why it read none when ps can't start", () => {
    test.skip(process.platform === "win32", "Windows has no process groups, so the fixture reads none there.");

    const listed = StopFailure.groupsOf([process.pid]);
    const missing = StopFailure.groupsOf([process.pid], "trb-no-such-ps");

    expect(listed).toMatch(new RegExp(`^Processes \\(pid, group, terminal's foreground group, state, name\\):\\n\\s*${process.pid}\\s+\\d+\\s+-?\\d+\\s`, "u"));
    expect(missing).toBe("Processes (pid, group, terminal's foreground group, state, name):\nspawnSync trb-no-such-ps ENOENT");
  });

  test("names the test the run ended in while it still ran, once, and no test once the last one finished", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "trt-"));
    const apps = path.join(folder, "launched");
    const started = path.join(folder, "started-test.txt");
    try {
      StartedTests.begin("hangs.spec.ts › waits for ever, line 12", started);
      const unfinished = [LeftoversReporter.linesOf(apps, started), LeftoversReporter.linesOf(apps, started)];
      StartedTests.begin("ends.spec.ts › ends, line 3", started);
      StartedTests.end(started);

      expect([...unfinished, LeftoversReporter.linesOf(apps, started)])
        .toEqual([["The run ended while a test was still running: hangs.spec.ts › waits for ever, line 12"], [], []]);
    }
    finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  test("ends the process group of each recorded app still running once the run ends, and leaves an app that exited", async () => {
    test.skip(process.platform === "win32", "Windows has no process groups; the worker's process tree holds the app there.");
    const folder = mkdtempSync(path.join(tmpdir(), "tra-"));
    const records = path.join(folder, "launched");
    const file = path.join(folder, "child.pid");
    const leader = spawn(process.execPath, ["-e", HolderProcess.scriptOf("ignore", false), file], { detached: true, stdio: "ignore" });
    const exited = spawn(process.execPath, ["-e", "undefined"], { stdio: "ignore" });
    const pid = HolderProcess.pidOf(leader);
    try {
      await new Promise<void>(resolve => exited.once("exit", () => resolve()));
      await expect.poll(() => TeamRunApp.readPid(file)).not.toBeNull();
      const child = TeamRunApp.readPid(file);
      LaunchedApps.add(pid, records);
      LaunchedApps.add(HolderProcess.pidOf(exited), records);

      const ended = LaunchedApps.endLeftovers(records);

      expect(ended).toEqual([pid]);
      await expect
        .poll(() => [ProcessControl.isRunning(pid), Object.isNull(child) || ProcessControl.isRunning(child), existsSync(records)])
        .toEqual([false, false, false]);
    }
    finally {
      const child = TeamRunApp.readPid(file);
      if (ProcessControl.isRunning(pid))
        ProcessControl.stopGroup(pid);
      if (!Object.isNull(child) && ProcessControl.isRunning(child))
        ProcessControl.stop(child);
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
