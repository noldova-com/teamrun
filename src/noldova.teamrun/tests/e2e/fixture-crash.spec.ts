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

for (const { name, system, instruction, stackPointer } of [{ name: "x64", system: 9, instruction: 248, stackPointer: 152 },
  { name: "ARM64", system: 12, instruction: 264, stackPointer: 256 }])
  test(`reads a crashed thread's calls from its stack pointer on ${name}, not what earlier calls left below it`, () => {
    const [directory, threads, modules, exception, machine, context, stack, title] = [32, 80, 132, 244, 412, 416, 700, 740];
    const [base, memory] = [0x10000n, 0x500000n];
    const dump = Buffer.alloc(780);
    dump.write("MDMP", 0, "latin1");
    dump.writeUInt32LE(4, 8);
    dump.writeUInt32LE(directory, 12);
    [[3, threads], [4, modules], [6, exception], [7, machine]].forEach(([type = 0, at = 0], index) => {
      dump.writeUInt32LE(type, directory + index * 12);
      dump.writeUInt32LE(at, directory + index * 12 + 8);
    });
    dump.writeUInt32LE(1, threads);
    dump.writeUInt32LE(5, threads + 4);
    dump.writeBigUInt64LE(memory, threads + 28);
    dump.writeUInt32LE(32, threads + 36);
    dump.writeUInt32LE(stack, threads + 40);
    dump.writeUInt32LE(1, modules);
    dump.writeBigUInt64LE(base, modules + 4);
    dump.writeUInt32LE(0x1000, modules + 12);
    dump.writeUInt32LE(title, modules + 24);
    dump.writeUInt32LE(5, exception);
    dump.writeUInt32LE(0xc0000005, exception + 8);
    dump.writeUInt32LE(context, exception + 164);
    dump.writeUInt16LE(system, machine);
    dump.writeBigUInt64LE(base + 1n, context + instruction);
    dump.writeBigUInt64LE(memory + 16n, context + stackPointer);
    [2n, 3n, 4n, 5n].forEach((place, index) => dump.writeBigUInt64LE(base + place, stack + index * 8));
    dump.writeUInt32LE(14, title);
    dump.write("app.exe", title + 4, "utf16le");

    const lines = new CrashDump(dump).describe().split("\n");

    expect([lines[0], ...lines.slice(4)]).toEqual(["code 0xc0000005 at app.exe+0x1", "  app.exe+0x4", "  app.exe+0x5"]);
  });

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
