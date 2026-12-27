/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import { type TestInfo, expect, test } from "playwright/test";

import { HangingStart } from "./fixtures/hanging-start.ts";
import MachineReporter from "./fixtures/machine-reporter.ts";
import { MachineState } from "./fixtures/machine-state.ts";
import { ProcessControl } from "./fixtures/process-control.ts";

class MadeUpStacks {
  public static readonly STUCK: string = MadeUpStacks.of("WindowServer", "com.apple.main-thread", 70);

  public static of(name: string, queue: string, waiting: number, samples: number = 70): string {
    return [
      `Process:          ${name} [155]`,
      `Num samples:      ${samples} (1-${samples})`,
      String.empty,
      `  Thread 0x2c1    DispatchQueue "${queue}"(1)    ${samples} samples (1-${samples})`,
      `  ${samples}  start + 3056 (dyld + 25904)`,
      `    ${waiting}  -[_MTLCommandBuffer initWithQueue:retainedReferences:synchronousDebugMode:] + 186 (Metal + 110435)`,
      `      ${waiting}  semaphore_wait_trap + 10 (libsystem_kernel.dylib + 2758)`,
      String.empty,
      `  Thread 0x6e7    ${samples} samples (1-${samples})`,
      `  ${samples}  start_wqthread + 15 (libsystem_pthread.dylib + 6211)`,
      String.empty,
      String.empty
    ].join("\n");
  }
}

class MadeUpCommands {
  public readonly folder: string;
  public readonly ps: string;
  public readonly sudo: string;
  public readonly reports: string;

  public constructor(testInfo: TestInfo, ps: string, spindump: string, log: string) {
    this.folder = testInfo.outputPath("kept", "hanging-start");
    this.ps = testInfo.outputPath("made-up-ps");
    this.sudo = testInfo.outputPath("programs", "made-up-sudo");
    this.reports = testInfo.outputPath("reports");
    mkdirSync(path.dirname(this.sudo));
    mkdirSync(this.reports);
    writeFileSync(this.ps, `#!/bin/sh\n${ps}\n`, { mode: 0o755 });
    writeFileSync(this.sudo, `#!/bin/sh\nshift\nPATH="${path.dirname(this.sudo)}:$PATH" exec "$@"\n`, { mode: 0o755 });
    writeFileSync(testInfo.outputPath("programs", "spindump"), `#!/bin/sh\n${spindump}\n`, { mode: 0o755 });
    writeFileSync(testInfo.outputPath("programs", "log"), `#!/bin/sh\n${log}\n`, { mode: 0o755 });
  }

  public hanging(limit?: number, most?: number, ps: string = this.ps, folder: string = this.folder): HangingStart {
    return new HangingStart(folder, ps, this.sudo, limit, most, this.reports);
  }

  public record(stacks: string): void {
    mkdirSync(this.folder, { recursive: true });
    writeFileSync(path.join(this.folder, HangingStart.STACKS), stacks);
  }

  public read(name: string): string {
    return readFileSync(path.join(this.folder, name), "utf8");
  }
}

test.describe("what a hanging start of the app waits for", () => {
  test.skip(process.platform === "win32", "The fixture records it on GitHub's hosted Macs only.");

  test("keeps the named programs' state, their stacks and their lines in the system log, and nothing of the others", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "printf '  1 0 Ss 10:00 0:01.00 launchd\\n 70 1 S 01:00 0:00.20 /opt/tools/Electron\\n 71 1 S 01:00 0:09.00 Mail\\n'",
      "printf 'Machine: made up\\n\\nProcess:          Electron [70]\\nwaits for trustd\\n\\nProcess:          Mail [71]\\nits stack\\n\\nProcess:          trustd [72]\\nidle\\n'",
      "echo \"trustd: checked $*\"");

    for (const name of ["gpuEvent-made-up.ips", "WindowServer-made-up.diag", "Mail-made-up.ips"])
      writeFileSync(path.join(made.reports, name), `the text of ${name}\n`);

    expect(await made.hanging().recordAsync()).toBe(true);

    expect(made.read(HangingStart.PROCESSES)).toBe(`${HangingStart.PROCESSES_HEADER}\n1 0 Ss 10:00 0:01.00 launchd\n70 1 S 01:00 0:00.20 Electron\n`);
    expect(made.read(HangingStart.STACKS)).toBe("Process:          Electron [70]\nwaits for trustd\n\nProcess:          trustd [72]\nidle\n\n");
    expect(made.read(HangingStart.LOG)).toMatch(/^trustd: checked show --last 5m .*process MATCHES ".*syspolicyd\|trustd.*" OR \(process == "kernel" AND \(eventMessage CONTAINS\[c\] "gpu" OR /u);
    expect(made.read(HangingStart.REPORTS).trim().split("\n").sort()).toEqual([
      ...["Mail-made-up.ips", "WindowServer-made-up.diag", "gpuEvent-made-up.ips"].map(t => path.join(made.reports, t)),
      "the text of WindowServer-made-up.diag", "the text of gpuEvent-made-up.ips"
    ].sort());
  });

  test("says what couldn't be read, and doesn't throw", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "exit 3", "exit 0", "echo 'a password is required' >&2; exit 1");

    expect(await made.hanging(undefined, undefined, "trb-no-such-ps").recordAsync()).toBe(true);

    expect(made.read(HangingStart.PROCESSES)).toBe("not read: spawn trb-no-such-ps ENOENT\n");
    expect(made.read(HangingStart.STACKS)).toBe("spindump listed none of the named programs.\n");
    expect(made.read(HangingStart.LOG)).toMatch(/^not read: Command failed: [\s\S]*a password is required\n$/u);
  });

  test("stops a program that hangs at its limit, and keeps what it had written", async ({}, testInfo) => {
    const file = testInfo.outputPath("log.pid");
    const made = new MadeUpCommands(testInfo, "echo", "echo", `echo $$ > "${file}"; echo "trustd: checked"; exec sleep 600`);

    expect(await made.hanging(10).recordAsync()).toBe(true);

    expect(made.read(HangingStart.LOG)).toBe("not read: made-up-sudo was stopped at its limit.\nwhat came before:\ntrustd: checked\n\n");
    expect(ProcessControl.isRunning(Number(readFileSync(file, "utf8")))).toBe(false);
  });

  test("keeps the newest lines of a system log over the limit, and says that it was cut", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "echo", "echo", "awk 'BEGIN { for (i = 1; i <= 200000; i++) print \"WindowServer: Timer delayed \" i }'");

    expect(await made.hanging(undefined, 100).recordAsync()).toBe(true);

    expect(made.read(HangingStart.LOG)).toBe(`cut: these are the newest of 6888895 characters.\n${[199999, 200000].map(t => `WindowServer: Timer delayed ${t}\n`).join("")}\n`);
  });

  test("doesn't throw when its folder can't be made", async ({}, testInfo) => {
    const file = testInfo.outputPath("a-file");
    writeFileSync(file, String.empty);

    expect(await new HangingStart(path.join(file, "hanging-start")).recordAsync()).toBe(false);
  });

  test("records once a start takes longer than its time, once per run, and gives the start's own result or error", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "echo", "echo", "echo once");
    const hanging = made.hanging();
    const others = [testInfo.outputPath("quick"), testInfo.outputPath("not-watched")];
    const [quick, unwatched] = others.map(t => made.hanging(undefined, undefined, made.ps, t));
    const start = Promise.withResolvers<string>();

    expect(await quick?.watchAsync(Promise.resolve("quick"), true, 1)).toBe("quick");
    const left = unwatched?.watchAsync(start.promise, false, 1);
    const watched = hanging.watchAsync(start.promise, true, 100);
    await expect.poll(() => [HangingStart.STACKS, HangingStart.LOG].map(t => existsSync(path.join(made.folder, t)))).toEqual([true, true]);
    start.reject(new Error("the start's own limit"));

    await expect(watched).rejects.toThrow("the start's own limit");
    await expect(left).rejects.toThrow("the start's own limit");
    expect(made.read(HangingStart.STACKS)).toBe("spindump listed none of the named programs.\n");
    expect(others.filter(t => existsSync(t))).toEqual([]);
    expect(await hanging.recordAsync()).toBe(false);
  });

  test("counts the window server as stuck only when its main thread waits for the graphics card in every sample", () => {
    expect(HangingStart.isStuckIn(`${MadeUpStacks.of("Electron", "com.apple.main-thread", 3)}${MadeUpStacks.STUCK}`)).toBe(true);

    expect([
      String.empty,
      "spindump listed none of the named programs.\n",
      MadeUpStacks.of("Electron", "com.apple.main-thread", 70),
      MadeUpStacks.of("WindowServer", "com.apple.main-thread", 69),
      MadeUpStacks.of("WindowServer", "com.apple.VirtualDisplayListener", 70),
      MadeUpStacks.of("WindowServer", "com.apple.main-thread", 1, 1),
      MadeUpStacks.STUCK.replace("semaphore_wait_trap", "mach_msg2_trap"),
      MadeUpStacks.STUCK.replace("_MTLCommandBuffer", "SomethingElse")
    ].map(t => HangingStart.isStuckIn(t))).toEqual(Array.from({ length: 8 }, () => false));
  });

  test("fails a later start at once when the recording and a new sample both show the window server stuck", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "echo", `cat "${testInfo.outputPath("now.txt")}"`, "echo");
    writeFileSync(testInfo.outputPath("now.txt"), MadeUpStacks.STUCK);
    made.record(MadeUpStacks.STUCK);

    await expect(made.hanging().refuseStuckAsync(true)).rejects.toThrow(HangingStart.STUCK);
    expect(HangingStart.STUCK).toMatch(/window server.*Rerunning the job is right\.$/u);
  });

  test("lets a start go on without a recording, on another machine, and when only one of the two shows the window server stuck", async ({}, testInfo) => {
    const sampled = testInfo.outputPath("sampled");
    const now = testInfo.outputPath("now.txt");
    const made = new MadeUpCommands(testInfo, "echo", `echo once >> "${sampled}"; cat "${now}"`, "echo");
    const hanging = made.hanging();
    writeFileSync(now, MadeUpStacks.STUCK);

    await hanging.refuseStuckAsync(true);
    made.record(MadeUpStacks.STUCK);
    await hanging.refuseStuckAsync(false);
    made.record(MadeUpStacks.of("WindowServer", "com.apple.main-thread", 12));
    await hanging.refuseStuckAsync(true);
    expect(existsSync(sampled)).toBe(false);

    made.record(MadeUpStacks.STUCK);
    writeFileSync(now, MadeUpStacks.of("WindowServer", "com.apple.main-thread", 12));
    await hanging.refuseStuckAsync(true);
    expect(readFileSync(sampled, "utf8")).toBe("once\n");
  });

  test("lets a start go on when the new sample can't be read", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "echo", "exit 3", "echo");
    made.record(MadeUpStacks.STUCK);

    await made.hanging().refuseStuckAsync(true);
  });

  test("adds the machine's state to one file, each with its time", async ({}, testInfo) => {
    const file = testInfo.outputPath("over", "time.txt");

    await MachineReporter.writeAsync(file);
    await MachineReporter.writeAsync(file);

    expect(readFileSync(file, "utf8").match(/^\d{4}-\d\d-\d\dT[\d:.]+Z\nload averages: /gmu)).toHaveLength(2);
  });

  test("reads the stacks and the system log of a hosted Mac", async ({}, testInfo) => {
    test.skip(!MachineState.isHostedMac, "Only a hosted Mac lets the fixture run these programs without a password.");
    const folder = testInfo.outputPath("hanging-start");

    expect(await new HangingStart(folder).recordAsync()).toBe(true);

    expect(readFileSync(path.join(folder, HangingStart.PROCESSES), "utf8")).toMatch(/ launchd$/mu);
    expect(readFileSync(path.join(folder, HangingStart.STACKS), "utf8")).toMatch(/^Process: +WindowServer \[\d+\]/mu);
    expect(readFileSync(path.join(folder, HangingStart.REPORTS), "utf8")).not.toMatch(/^not read: /u);
    const [first, second] = readFileSync(path.join(folder, HangingStart.LOG), "utf8").split("\n", 2);
    if (first !== "not read: sudo was stopped at its limit." || second !== "what came before:")
      expect(first).not.toMatch(/^not read: /u);
  });
});
