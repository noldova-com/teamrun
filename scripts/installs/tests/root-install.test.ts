/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, describe, it } from "node:test";

import { InstallPlatform } from "../install-platform.ts";
import { RootInstall } from "../root-install.ts";

const REQUESTS: readonly string[] = Array.from({ length: 7 }, (_, t) => `${t + 1} http fetch GET 200 https://registry.npmjs.org/package-${t}/-/package-${t}-1.0.0.tgz 12ms (cache miss)`);
const STALLED: readonly string[] = [...REQUESTS, "8 error code ETIMEDOUT", "9 error syscall read", "10 error errno -60"];
const ABORTED: readonly string[] = [...REQUESTS, "8 error code ECONNRESET", "9 error network aborted"];
const IDLE: readonly string[] = [...REQUESTS, "8 error code EIDLETIMEOUT", "9 error Idle timeout reached for host `registry.npmjs.org:443`"];
const CONNECTING: readonly string[] = [...REQUESTS, "8 error code ETIMEDOUT", "9 error syscall connect", "10 error errno -60"];
const OTHER: readonly string[] = [...REQUESTS, "8 error code EINTEGRITY", "9 error syscall read"];

const PLATFORM: InstallPlatform = new InstallPlatform("linux", "x64", "glibc");
const PROGRAM: string = "node_modules/@example/tool-linux-x64";
const PROGRAM_SOURCE: string = "https://registry.npmjs.org/@example/tool/-/tool-1.2.3-linux-x64.tgz";
const PROGRAM_LOG: readonly string[] = [`31 http fetch GET 200 ${PROGRAM_SOURCE} 912ms (cache miss)`, `44 verbose reify failed optional dependency /work/root/${PROGRAM}`];
const LEFT_OUT: string = "npm ci ended without an error, but left out @example/tool-linux-x64@1.2.3, which package-lock.json locks for this system: npm leaves out an optional package whose download or unpacking fails.";
const KEPT_LOG: string = `Its log of them:\n${PROGRAM_LOG.map(t => `${t}\n`).join("")}`;

const folders: string[] = [];

class InstallRoot {
  public readonly root: string;
  public readonly npm: string;
  public readonly record: string;

  public constructor(root: string, npm: string, record: string) {
    this.root = root;
    this.npm = npm;
    this.record = record;
  }

  public static create(): InstallRoot {
    const folder = mkdtempSync(path.join(tmpdir(), "root-install-"));
    folders.push(folder);
    const root = path.join(folder, "root");
    mkdirSync(root);
    writeFileSync(path.join(root, "package-lock.json"), JSON.stringify({ packages: { "": {} } }));
    const record = path.join(folder, "npm-call.json");
    const npm = path.join(folder, "npm-cli.js");
    writeFileSync(npm, [
      "const fs = require(\"node:fs\");",
      "const path = require(\"node:path\");",
      `const record = ${JSON.stringify(record)};`,
      "const calls = fs.existsSync(record) ? JSON.parse(fs.readFileSync(record, \"utf8\")) : [];",
      "calls.push({ values: process.argv.slice(2), directory: process.cwd(), logs: process.env.npm_config_logs_dir });",
      "fs.writeFileSync(record, JSON.stringify(calls));",
      "const results = JSON.parse(process.env.FAKE_NPM_RESULTS ?? '[{\"exitCode\":0}]');",
      "const result = results[Math.min(calls.length, results.length) - 1];",
      "fs.writeFileSync(path.join(process.env.npm_config_logs_dir, \"2026-11-20T00_00_00_000Z-debug-0.log\"), (result.log ?? []).join(\"\\n\"));",
      "for (const location of result.installs ?? []) {",
      "  fs.mkdirSync(location, { recursive: true });",
      "  fs.writeFileSync(path.join(location, \"package.json\"), \"{}\");",
      "}",
      "process.exitCode = result.exitCode;"
    ].join("\n"));
    return new InstallRoot(root, npm, record);
  }

  public static createWithProgram(): InstallRoot {
    const created = InstallRoot.create();
    writeFileSync(path.join(created.root, "package-lock.json"), JSON.stringify({
      packages: {
        "": { dependencies: { "@example/tool": "1.2.3" } },
        "node_modules/@example/tool": { version: "1.2.3", optionalDependencies: { "@example/tool-linux-x64": "1.2.3", "@example/tool-win32-x64": "1.2.3" } },
        [PROGRAM]: { version: "1.2.3", resolved: PROGRAM_SOURCE, optional: true, os: ["linux"], cpu: ["x64"] },
        "node_modules/@example/tool-win32-x64": { version: "1.2.3", resolved: "https://registry.npmjs.org/@example/tool/-/tool-1.2.3-win32-x64.tgz", optional: true, os: ["win32"], cpu: ["x64"] }
      }
    }));
    return created;
  }
}

class NpmCall {
  public readonly values: readonly string[];
  public readonly directory: string;
  public readonly logs: string;

  public constructor(values: readonly string[], directory: string, logs: string) {
    this.values = values;
    this.directory = directory;
    this.logs = logs;
  }

  public static readAll(record: string): NpmCall[] {
    const calls: readonly NpmCall[] = JSON.parse(readFileSync(record, "utf8"));
    return calls.map(t => new NpmCall(t.values, t.directory, t.logs));
  }
}

class PlannedRun {
  public readonly exitCode: number;
  public readonly log: readonly string[] | undefined;
  public readonly installs: readonly string[];

  public constructor(exitCode: number, log?: readonly string[], installs: readonly string[] = []) {
    this.exitCode = exitCode;
    this.log = log;
    this.installs = installs;
  }

  public static toJson(...runs: readonly PlannedRun[]): string {
    return JSON.stringify(runs);
  }
}

class FakeClock {
  public readonly waits: number[] = [];
  private readonly runTime: number;
  private time: number = 0;
  private isStarted: boolean = false;

  public constructor(runTime: number) {
    this.runTime = runTime;
  }

  public now(): number {
    if (this.isStarted)
      this.time += this.runTime;
    this.isStarted = true;
    return this.time;
  }

  public async waitAsync(milliseconds: number): Promise<void> {
    this.waits.push(milliseconds);
    this.time += milliseconds;
  }
}

class RootInstallOutcome {
  public readonly exitCode: number;
  public readonly text: string;
  public readonly waits: readonly number[];

  public constructor(exitCode: number, text: string, waits: readonly number[]) {
    this.exitCode = exitCode;
    this.text = text;
    this.waits = waits;
  }

  public static async runAsync(root: string, environment: NodeJS.ProcessEnv, isWithScripts: boolean = false, runTime: number = 0): Promise<RootInstallOutcome> {
    let text = "";
    const clock = new FakeClock(runTime);
    const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
    const exitCode = await new RootInstall(root, environment, output, isWithScripts, t => clock.waitAsync(t), () => clock.now(), PLATFORM).runAsync();
    return new RootInstallOutcome(exitCode, text, clock.waits);
  }
}

describe("RootInstall", () => {
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("runs npm ci with install scripts off in the root when the root has no node_modules", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, text } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(0)) });

    assert.equal(exitCode, 0);
    assert.equal(text, "The root has no node_modules, so npm ci installs the root's and src/'s packages first, with install scripts off.\n");
    const [call, ...rest] = NpmCall.readAll(record);
    assert.deepEqual(rest, []);
    assert.deepEqual(call?.values, ["ci", "--ignore-scripts", "--no-audit", "--no-fund"]);
    assert.equal(realpathSync(call?.directory ?? ""), realpathSync(root));
    assert.equal(existsSync(call?.logs ?? ""), false);
  });

  it("returns npm ci's exit code at once when the install fails for another reason than the network", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(3, OTHER), new PlannedRun(0)) });

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [3, 1, []]);
    assert.equal(text.includes("runs again"), false);
  });

  it("returns npm ci's exit code at once when a connection timed out before any read", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(1, CONNECTING), new PlannedRun(0)) });

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [1, 1, []]);
  });

  it("runs npm ci again after a pause when a read stalled, says so with the last requests, and passes when the second try does", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(1, STALLED), new PlannedRun(0)) });

    const calls = NpmCall.readAll(record);
    assert.deepEqual([exitCode, calls.length, waits], [0, 2, [5000]]);
    assert.deepEqual(calls.map(t => t.values), [["ci", "--ignore-scripts", "--no-audit", "--no-fund"], ["ci", "--ignore-scripts", "--no-audit", "--no-fund"]]);
    assert.equal(text, "The root has no node_modules, so npm ci installs the root's and src/'s packages first, with install scripts off.\n"
      + "npm ci stopped on a read that stalled, a connection that was reset or one that went idle, which npm doesn't retry, so it runs again in 5 seconds. Its last requests:\n"
      + REQUESTS.slice(-5).map(t => `${t}\n`).join(""));
  });

  it("passes when npm ci stops on the network twice and the third try installs, after pauses of 5 then 30 seconds", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(1, ABORTED), new PlannedRun(1, STALLED), new PlannedRun(0)) });

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [0, 3, [5000, 30000]]);
    assert.deepEqual(text.split("\n").filter(t => t.startsWith("npm ci stopped")).map(t => /runs again in (\d+) seconds/.exec(t)?.[1]), ["5", "30"]);
  });

  it("fails with the fourth try's exit code when npm ci stops on the network four times, after pauses of 5, 30 and 60 seconds, and tries no fifth time", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm,
      FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(1, ABORTED), new PlannedRun(1, STALLED), new PlannedRun(1, ABORTED), new PlannedRun(2, STALLED), new PlannedRun(0)) });

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [2, 4, [5000, 30000, 60000]]);
  });

  it("stops with a reason, without its pause, once the next try would start more than 10 minutes after the first", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm,
      FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(1, STALLED), new PlannedRun(1, STALLED), new PlannedRun(3, STALLED), new PlannedRun(0)) }, false, 200000);

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [3, 3, [5000, 30000]]);
    assert.equal(text.endsWith("npm ci stopped on a read that stalled, a connection that was reset or one that went idle, and another run would start more than 10 minutes after the first, so the install fails.\n"), true);
  });

  it("stops after the first try alone, with the same reason, when that try stalled after 10 minutes", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(1, ABORTED), new PlannedRun(0)) }, false, 600000);

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [1, 1, []]);
    assert.equal(text, "The root has no node_modules, so npm ci installs the root's and src/'s packages first, with install scripts off.\n"
      + "npm ci stopped on a read that stalled, a connection that was reset or one that went idle, and another run would start more than 10 minutes after the first, so the install fails.\n");
  });

  it("starts the last try, after its 60 seconds, when that leaves it 10 seconds inside the 10 minutes", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm,
      FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(1, STALLED), new PlannedRun(1, STALLED), new PlannedRun(1, STALLED), new PlannedRun(0)) }, false, 165000);

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [0, 4, [5000, 30000, 60000]]);
  });

  it("fails at once with npm ci's exit code when a try after a stall fails for another reason than the network", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(1, STALLED), new PlannedRun(4, OTHER), new PlannedRun(0)) });

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [4, 2, [5000]]);
  });

  it("runs npm ci with install scripts on for install:root, though the root has node_modules, and says nothing first", async () => {
    const { root, npm, record } = InstallRoot.create();
    mkdirSync(path.join(root, "node_modules"));

    const { exitCode, text } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(0)) }, true);

    assert.deepEqual([exitCode, text], [0, ""]);
    assert.deepEqual(NpmCall.readAll(record).map(t => t.values), [["ci", "--no-audit", "--no-fund"]]);
  });

  it("runs npm ci again after a pause when a connection went idle, which npm reports with no syscall, and passes when the second try does", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(1, IDLE), new PlannedRun(0)) });

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [0, 2, [5000]]);
    assert.equal(text.includes("npm ci stopped on a read that stalled, a connection that was reset or one that went idle, which npm doesn't retry, so it runs again in 5 seconds. Its last requests:"), true);
  });

  it("runs install:root's npm ci again after a pause when a connection was reset, with install scripts on both times", async () => {
    const { root, npm, record } = InstallRoot.create();

    const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(1, ABORTED), new PlannedRun(0)) }, true);

    assert.deepEqual([exitCode, waits], [0, [5000]]);
    assert.deepEqual(NpmCall.readAll(record).map(t => t.values), [["ci", "--no-audit", "--no-fund"], ["ci", "--no-audit", "--no-fund"]]);
    assert.equal(text.startsWith("npm ci stopped on a read that stalled, a connection that was reset or one that went idle"), true);
  });

  it("fails install:root with a reason when npm_execpath is not set", async () => {
    const { root, record } = InstallRoot.create();
    const environment = { ...process.env };
    delete environment["npm_execpath"];

    const { exitCode, text } = await RootInstallOutcome.runAsync(root, environment, true);

    assert.deepEqual([exitCode, text], [1, "npm_execpath is not set; run npm run install:root, which runs npm ci through npm.\n"]);
    assert.equal(existsSync(record), false);
  });

  it("runs nothing when the root already has node_modules", async () => {
    const { root, npm, record } = InstallRoot.create();
    mkdirSync(path.join(root, "node_modules"));

    const { exitCode, text } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm });

    assert.equal(exitCode, 0);
    assert.equal(text, "");
    assert.equal(existsSync(record), false);
  });

  it("fails with a reason when npm_execpath is not set", async () => {
    const { root, record } = InstallRoot.create();
    const environment = { ...process.env };
    delete environment["npm_execpath"];

    const { exitCode, text } = await RootInstallOutcome.runAsync(root, environment);

    assert.equal(exitCode, 1);
    assert.equal(text, "The root has no node_modules and npm_execpath is not set; run npm run build, which installs the packages through npm.\n");
    assert.equal(existsSync(record), false);
  });

  it("runs npm ci once more when it left out an optional package for this system, says which with npm's log of it, and passes when the second run installs it", async () => {
    const { root, npm, record } = InstallRoot.createWithProgram();

    const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm,
      FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(0, [...REQUESTS, ...PROGRAM_LOG]), new PlannedRun(0, [], [PROGRAM])) }, true);

    assert.deepEqual([exitCode, waits], [0, [5000]]);
    assert.deepEqual(NpmCall.readAll(record).map(t => t.values), [["ci", "--no-audit", "--no-fund"], ["ci", "--no-audit", "--no-fund"]]);
    assert.equal(text, `${LEFT_OUT} It runs again in 5 seconds. ${KEPT_LOG}`);
  });

  it("fails, naming the optional package, when the second run left it out too, though npm ci ended without an error both times", async () => {
    const { root, npm, record } = InstallRoot.createWithProgram();

    const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm,
      FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(0, PROGRAM_LOG), new PlannedRun(0, PROGRAM_LOG), new PlannedRun(0, [], [PROGRAM])) }, true);

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [1, 2, [5000]]);
    assert.equal(text, `${LEFT_OUT} It runs again in 5 seconds. ${KEPT_LOG}${LEFT_OUT} So the install fails. ${KEPT_LOG}`);
  });

  it("passes at once when npm ci installed the package for this system and left out only the one for another", async () => {
    const { root, npm, record } = InstallRoot.createWithProgram();

    const { exitCode, text } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(0, [], [PROGRAM])) }, true);

    assert.deepEqual([exitCode, text, NpmCall.readAll(record).length], [0, "", 1]);
  });

  it("goes on past a stalled run after one that left a package out, and passes when the third run installs it", async () => {
    const { root, npm, record } = InstallRoot.createWithProgram();

    const { exitCode, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm,
      FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(0, PROGRAM_LOG), new PlannedRun(1, STALLED), new PlannedRun(0, [], [PROGRAM])) }, true);

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [0, 3, [5000, 30000]]);
  });

  it("fails, naming the package, without another run when that would start more than 10 minutes after the first", async () => {
    const { root, npm, record } = InstallRoot.createWithProgram();

    const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(0, PROGRAM_LOG)) }, true, 600000);

    assert.deepEqual([exitCode, NpmCall.readAll(record).length, waits], [1, 1, []]);
    assert.equal(text, `${LEFT_OUT} So the install fails. ${KEPT_LOG}`);
  });

  it("installs again when the root's node_modules, as another npm ci left it, lacks an optional package for this system, and fails when that run leaves it out too", async () => {
    const lacking = "The root's node_modules lacks @example/tool-linux-x64@1.2.3, which package-lock.json locks for this system, so npm ci installs the packages again, with install scripts off.\n";
    const outcomes: unknown[] = [];
    for (const installs of [[PROGRAM], []]) {
      const { root, npm, record } = InstallRoot.createWithProgram();
      mkdirSync(path.join(root, "node_modules"));

      const { exitCode, text, waits } = await RootInstallOutcome.runAsync(root, { ...process.env, npm_execpath: npm, FAKE_NPM_RESULTS: PlannedRun.toJson(new PlannedRun(0, PROGRAM_LOG, installs)) });

      outcomes.push([exitCode, text, NpmCall.readAll(record).map(t => t.values), waits]);
    }

    const calls = [["ci", "--ignore-scripts", "--no-audit", "--no-fund"]];
    assert.deepEqual(outcomes, [[0, lacking, calls, []], [1, `${lacking}${LEFT_OUT} So the install fails. ${KEPT_LOG}`, calls, []]]);
  });

  it("fails, naming the package, when the root's node_modules lacks it and npm_execpath is not set", async () => {
    const { root, record } = InstallRoot.createWithProgram();
    mkdirSync(path.join(root, "node_modules"));
    const environment = { ...process.env };
    delete environment["npm_execpath"];

    const { exitCode, text } = await RootInstallOutcome.runAsync(root, environment);

    assert.deepEqual([exitCode, text], [1, "The root's node_modules lacks @example/tool-linux-x64@1.2.3, which package-lock.json locks for this system, and npm_execpath is not set; run npm run build, which installs the packages again through npm.\n"]);
    assert.equal(existsSync(record), false);
  });

  it("rejects when npm can't start in the root", async () => {
    const { root, npm, record } = InstallRoot.create();
    const missing = path.join(root, "missing");

    await assert.rejects(RootInstallOutcome.runAsync(missing, { ...process.env, npm_execpath: npm }), { code: "ENOENT" });
    assert.equal(existsSync(record), false);
  });
});
