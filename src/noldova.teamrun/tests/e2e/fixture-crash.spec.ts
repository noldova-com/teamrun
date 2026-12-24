/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect } from "playwright/test";

import { CrashDump } from "./fixtures/crash-dump.ts";
import { MadeUpCrash } from "./fixtures/made-up-crash.ts";
import { ProcessControl } from "./fixtures/process-control.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

test("finds no fault in an app that ends as it should", async () => {
  const app = new TeamRunApp();
  try {
    await app.startAsync();
  }
  finally {
    await app.closeAsync(false);
  }

  expect([app.closeFault, app.crashes]).toEqual([null, []]);
});

test("names the exit code of an app that ended with another one than 0", async () => {
  const app = new TeamRunApp();
  try {
    await app.startAsync();
    await app.electronApp.evaluate(electron => {
      electron.app.once("will-quit", () => electron.app.exit(7));
    });
  }
  finally {
    await app.closeAsync(false);
  }

  expect([app.closeFault, app.crashes]).toEqual(["the app exited with code 0x7", []]);
});

test("records and attaches where an app crashed at the end of its quit", async ({}, testInfo) => {
  const app = new TeamRunApp();
  try {
    await app.startAsync();
    await app.electronApp.evaluate(() => {
      process.once("exit", () => process.crash());
    });
  }
  finally {
    await app.closeAsync(false);
  }

  expect(app.closeFault).toMatch(/^the app (?:exited with code 0x[0-9a-f]+|was ended by SIG[A-Z]+)$/u);
  expect(app.crashes).toEqual([expect.stringMatching(/^code 0x[0-9a-f]+ at electron[^\n]*\+0x[0-9a-f]+\naddress: 0x[0-9a-f]+\nparameters: [^\n]+\nplaces in modules [^\n]+\n {2}\S/iu)]);

  await app.attachCrashesAsync(testInfo);
  expect(testInfo.attachments.find(t => t.name === "crashes.txt")?.body?.toString("utf8")).toBe(app.crashes.join("\n\n"));
});

test("names the exit code of an app that ended before the test closed it", async () => {
  const app = new TeamRunApp();
  try {
    await app.startAsync();
    await app.electronApp.evaluate(electron => {
      electron.app.once("will-quit", () => electron.app.exit(7));
      setTimeout(() => electron.app.quit());
    });
    await app.waitForExitAsync();
  }
  finally {
    await app.closeAsync(false);
  }

  expect(app.closeFault).toBe("the app exited with code 0x7");
});

test("names no path when a crash file can't be read", () => {
  const folder = test.info().outputPath("crashes");
  mkdirSync(path.join(folder, "held.dmp"), { recursive: true });

  expect(CrashDump.describeAll(folder)).toEqual([expect.stringMatching(/^a crash file that couldn't be read: [A-Z]+$/u)]);
});

for (const crash of MadeUpCrash.ALL) {
  test(`reads a crashed thread's calls from its stack pointer on ${crash.name}, not what earlier calls left below it`, () => {
    const lines = new CrashDump(crash.write(16n)).describe().split("\n");

    expect([lines[0], ...lines.slice(3)]).toEqual(["code 0xc0000005 at app.exe+0x1",
      "places in modules on the crashed thread's stack, newest first, which hold its calls and leftovers of earlier ones:", "  app.exe+0x4", "  app.exe+0x5"]);
  });

  for (const outside of [-8n, 32n])
    test(`says that all places may be leftovers when the stack pointer on ${crash.name} lies ${outside < 0n ? "below" : "above"} the crashed thread's stack`, () => {
      const lines = new CrashDump(crash.write(outside)).describe().split("\n");

      expect(lines.slice(3)).toEqual([
        "places in modules on the crashed thread's stack from its start, since its stack pointer lies outside it, so all of them may be leftovers of earlier calls:",
        "  app.exe+0x2", "  app.exe+0x3", "  app.exe+0x4", "  app.exe+0x5"]);
    });
}

test("lets go of an ended app's output, which a program it started still holds, once its last text is read", async () => {
  const script = `const { spawn } = require("node:child_process");
    const held = spawn(process.execPath, ["-e", "setTimeout(() => {}, 120000)"], { detached: true, stdio: ["ignore", "ignore", "inherit"] });
    held.unref();
    process.stderr.write(String(held.pid));`;
  const child = spawn(process.execPath, ["-e", script], { stdio: ["ignore", "pipe", "pipe"] });
  let text = "";
  child.stderr.on("data", (data: Buffer) => {
    text += data.toString();
  });
  const closed = once(child, "close");
  await once(child, "exit");

  await TeamRunApp.letGoAsync(child);
  await closed;
  const isHeld = ProcessControl.isRunning(Number(text));
  ProcessControl.stop(Number(text));

  expect([text, isHeld]).toEqual([expect.stringMatching(/^\d+$/u), true]);
});

test("fails a spec that passed its own checks once its app exited with another code than 0", async ({ app }) => {
  test.fail();
  await app.startAsync();

  await app.electronApp.evaluate(electron => {
    electron.app.once("will-quit", () => electron.app.exit(7));
  });
});
