/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import { type TestInfo, expect, test } from "playwright/test";

import { HangingStart } from "./fixtures/hanging-start.ts";
import MachineReporter from "./fixtures/machine-reporter.ts";
import { MachineState } from "./fixtures/machine-state.ts";
import { ProcessControl } from "./fixtures/process-control.ts";

class MadeUpStacks {
  public static readonly STUCK: string = MadeUpStacks.of("WindowServer", "com.apple.main-thread", 70);
  public static readonly RAN: string = MadeUpStacks.STUCK.replace("70 samples (1-70)", "70 samples (1-70)    cpu time <0.001s");

  public static threads(system: string = "0:04.12", user: string = "0:09.64", pid: number = 155): string {
    return [
      "USER             PID   TT   %CPU STAT PRI     STIME     UTIME COMMAND",
      `_windowserver    ${pid}   ??    0.0 U    79R   ${system}   ${user} /System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer -daemon`,
      `                 ${pid}         0.0 S    37T   0:00.31   0:00.22 `,
      String.empty
    ].join("\n");
  }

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
  private readonly newStacks: string;
  private readonly newThreads: string;

  public constructor(testInfo: TestInfo, ps: string, spindump: string | null, log: string) {
    this.newStacks = testInfo.outputPath("new-stacks.txt");
    this.newThreads = testInfo.outputPath("new-threads.txt");
    this.folder = testInfo.outputPath("kept", "hanging-start");
    this.ps = testInfo.outputPath("made-up-ps");
    this.sudo = testInfo.outputPath("programs", "made-up-sudo");
    this.reports = testInfo.outputPath("reports");
    mkdirSync(path.dirname(this.sudo));
    mkdirSync(this.reports);
    writeFileSync(this.ps, `#!/bin/sh\n${ps}\n`, { mode: 0o755 });
    writeFileSync(this.sudo, `#!/bin/sh\nshift\nPATH="${path.dirname(this.sudo)}:$PATH" exec "$@"\n`, { mode: 0o755 });
    writeFileSync(testInfo.outputPath("programs", "spindump"), `#!/bin/sh\n${spindump ?? `cat "${this.newStacks}"`}\n`, { mode: 0o755 });
    writeFileSync(testInfo.outputPath("programs", "pgrep"), "#!/bin/sh\necho \"155 $*\"\n", { mode: 0o755 });
    writeFileSync(testInfo.outputPath("programs", "ps"), `#!/bin/sh\necho "threads: $*"\ncat "${this.newThreads}"\n`, { mode: 0o755 });
    this.sample(MadeUpStacks.STUCK);
    writeFileSync(testInfo.outputPath("programs", "log"), `#!/bin/sh\n${log}\n`, { mode: 0o755 });
  }

  public hanging(limit?: number, most?: number, ps: string = this.ps, folder: string = this.folder): HangingStart {
    return new HangingStart(folder, ps, this.sudo, limit, most, this.reports);
  }

  public record(stacks: string, threads: string = MadeUpStacks.threads(), age: number = 61): void {
    mkdirSync(this.folder, { recursive: true });
    writeFileSync(path.join(this.folder, HangingStart.STACKS), stacks);
    writeFileSync(path.join(this.folder, HangingStart.THREADS), threads);
    const written = Date.now() / 1_000 - age;
    utimesSync(path.join(this.folder, HangingStart.THREADS), written, written);
  }

  public sample(stacks: string, threads: string = MadeUpStacks.threads()): void {
    writeFileSync(this.newStacks, stacks);
    writeFileSync(this.newThreads, threads);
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
    expect(made.read(HangingStart.THREADS)).toBe(`threads: -M -p 155 -x WindowServer\n${MadeUpStacks.threads()}\n`);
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

  test("finds the wait only when the window server's main thread waits for the graphics card in every sample and never ran", () => {
    expect(HangingStart.waitIn(`${MadeUpStacks.of("Electron", "com.apple.main-thread", 3)}${MadeUpStacks.STUCK}`)).toBe([
      "start + 3056 (dyld + 25904)",
      "-[_MTLCommandBuffer initWithQueue:retainedReferences:synchronousDebugMode:] + 186 (Metal + 110435)",
      "semaphore_wait_trap + 10 (libsystem_kernel.dylib + 2758)"
    ].join("\n"));
    expect(HangingStart.waitIn(MadeUpStacks.of("WindowServer", "com.apple.main-thread", 85, 85))).toBe(HangingStart.waitIn(MadeUpStacks.STUCK));

    expect([
      String.empty,
      "spindump listed none of the named programs.\n",
      MadeUpStacks.of("Electron", "com.apple.main-thread", 70),
      MadeUpStacks.of("WindowServer", "com.apple.main-thread", 69),
      MadeUpStacks.of("WindowServer", "com.apple.VirtualDisplayListener", 70),
      MadeUpStacks.of("WindowServer", "com.apple.main-thread", 1, 1),
      MadeUpStacks.RAN,
      MadeUpStacks.STUCK.replace("semaphore_wait_trap", "mach_msg2_trap"),
      MadeUpStacks.STUCK.replace("_MTLCommandBuffer", "SomethingElse")
    ].map(t => HangingStart.waitIn(t))).toEqual(Array.from({ length: 9 }, () => String.empty));
  });

  test("fails a later start at once when the window server's main thread hasn't moved since the recording", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "echo", null, "echo");
    made.record(MadeUpStacks.STUCK);

    await expect(made.hanging().refuseStuckAsync(true)).rejects.toThrow(HangingStart.STUCK);
    expect(HangingStart.STUCK).toMatch(/window server.*Rerunning the job is right\.$/u);
  });

  test("lets a start go on without a new sample when there is no recording, on another machine, or when the recording shows no wait", async ({}, testInfo) => {
    const sampled = testInfo.outputPath("sampled");
    const made = new MadeUpCommands(testInfo, "echo", `echo once >> "${sampled}"`, "echo");
    const hanging = made.hanging();

    await hanging.refuseStuckAsync(true);
    made.record(MadeUpStacks.STUCK);
    await hanging.refuseStuckAsync(false);
    for (const recorded of [MadeUpStacks.of("WindowServer", "com.apple.main-thread", 12), MadeUpStacks.RAN]) {
      made.record(recorded);
      await hanging.refuseStuckAsync(true);
    }
    made.record(MadeUpStacks.STUCK, "not read: sudo was stopped at its limit.\n");
    await hanging.refuseStuckAsync(true);

    expect(existsSync(sampled)).toBe(false);
  });

  test("lets a start go on when the recording is less than a minute old, since a slow graphics card may not have finished a command yet", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "echo", null, "echo");
    made.record(MadeUpStacks.STUCK, undefined, 30);

    await made.hanging().refuseStuckAsync(true);
  });

  test("lets a start go on when a slow graphics card still works: the main thread ran since the recording, runs now, or waits elsewhere", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "echo", null, "echo");
    made.record(MadeUpStacks.STUCK);

    for (const threads of [MadeUpStacks.threads("0:04.13"), MadeUpStacks.threads(undefined, "0:09.65"), MadeUpStacks.threads(undefined, undefined, 156)]) {
      made.sample(MadeUpStacks.STUCK, threads);
      await made.hanging().refuseStuckAsync(true);
    }
    for (const stacks of [MadeUpStacks.of("WindowServer", "com.apple.main-thread", 12), MadeUpStacks.RAN, MadeUpStacks.STUCK.replace("start + 3056", "start + 4001")]) {
      made.sample(stacks);
      await made.hanging().refuseStuckAsync(true);
    }
  });

  test("lets a start go on when the new sample can't be read", async ({}, testInfo) => {
    const sampled = testInfo.outputPath("sampled");
    const made = new MadeUpCommands(testInfo, "echo", `echo once >> "${sampled}"; exit 3`, "echo");
    made.record(MadeUpStacks.STUCK);

    await made.hanging().refuseStuckAsync(true);

    expect(readFileSync(sampled, "utf8")).toBe("once\n");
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
    expect(HangingStart.standstillIn(MadeUpStacks.STUCK, readFileSync(path.join(folder, HangingStart.THREADS), "utf8"))).toMatch(/^\d+ \d+:\d\d\.\d\d /u);
    expect(readFileSync(path.join(folder, HangingStart.REPORTS), "utf8")).not.toMatch(/^not read: /u);
    const [first, second] = readFileSync(path.join(folder, HangingStart.LOG), "utf8").split("\n", 2);
    if (first !== "not read: sudo was stopped at its limit." || second !== "what came before:")
      expect(first).not.toMatch(/^not read: /u);
  });
});
