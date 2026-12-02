/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { BoundedCommand } from "./fixtures/bounded-command.ts";
import { LaunchedApps } from "./fixtures/launched-apps.ts";
import { leftoversOf } from "./fixtures/leftovers-reporter.ts";
import { StartedTests } from "./fixtures/started-tests.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const HOLD: string = "setInterval(() => undefined, 1000)";
const holderOf = (stdio: string, isTermIgnored: boolean): string => `const child = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(HOLD)}], { stdio: "${stdio}" });
require("node:fs").writeFileSync(process.argv[1], String(child.pid));
${isTermIgnored ? "process.on(\"SIGTERM\", () => undefined);" : String.empty}
${HOLD};`;
const HOLDER: string = holderOf("inherit", true);
const readPid = (file: string): number | null => {
  const text = existsSync(file) ? readFileSync(file, "utf8") : String.empty;
  return /^\d+$/.test(text) ? Number(text) : null;
};

const pidOf = (child: ChildProcess): number => {
  if (Object.isUndefined(child.pid))
    throw new Error("The process didn't start.");
  return child.pid;
};

test.describe("the end-to-end fixture's bounds", () => {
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
      const child = readPid(file);
      if (!Object.isNull(child) && TeamRunApp.isRunning(child))
        process.kill(child, "SIGKILL");
      rmSync(work, { recursive: true, force: true });
    }
  });

  test("names the test the run ended in while it still ran, once, and no test once the last one finished", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "trt-"));
    const apps = path.join(folder, "launched");
    const started = path.join(folder, "started-test.txt");
    try {
      StartedTests.begin("hangs.spec.ts › waits for ever, line 12", started);
      const unfinished = [leftoversOf(apps, started), leftoversOf(apps, started)];
      StartedTests.begin("ends.spec.ts › ends, line 3", started);
      StartedTests.end(started);

      expect([...unfinished, leftoversOf(apps, started)]).toEqual([["The run ended while a test was still running: hangs.spec.ts › waits for ever, line 12"], [], []]);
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
    const leader = spawn(process.execPath, ["-e", holderOf("ignore", false), file], { detached: true, stdio: "ignore" });
    const exited = spawn(process.execPath, ["-e", "undefined"], { stdio: "ignore" });
    const pid = pidOf(leader);
    try {
      await new Promise<void>(resolve => exited.once("exit", () => resolve()));
      await expect.poll(() => readPid(file)).not.toBeNull();
      const child = readPid(file);
      LaunchedApps.add(pid, records);
      LaunchedApps.add(pidOf(exited), records);

      const ended = LaunchedApps.endLeftovers(records);

      expect(ended).toEqual([pid]);
      await expect.poll(() => [TeamRunApp.isRunning(pid), Object.isNull(child) || TeamRunApp.isRunning(child), existsSync(records)]).toEqual([false, false, false]);
    }
    finally {
      if (TeamRunApp.isRunning(pid))
        process.kill(-pid, "SIGKILL");
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
