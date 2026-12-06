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

import { RootInstall } from "../root-install.ts";

const REQUESTS: readonly string[] = Array.from({ length: 7 }, (_, t) => `${t + 1} http fetch GET 200 https://registry.npmjs.org/package-${t}/-/package-${t}-1.0.0.tgz 12ms (cache miss)`);
const STALLED: readonly string[] = [...REQUESTS, "8 error code ETIMEDOUT", "9 error syscall read", "10 error errno -60"];
const ABORTED: readonly string[] = [...REQUESTS, "8 error code ECONNRESET", "9 error network aborted"];
const IDLE: readonly string[] = [...REQUESTS, "8 error code EIDLETIMEOUT", "9 error Idle timeout reached for host `registry.npmjs.org:443`"];
const CONNECTING: readonly string[] = [...REQUESTS, "8 error code ETIMEDOUT", "9 error syscall connect", "10 error errno -60"];
const OTHER: readonly string[] = [...REQUESTS, "8 error code EINTEGRITY", "9 error syscall read"];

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
      "process.exitCode = result.exitCode;"
    ].join("\n"));
    return new InstallRoot(root, npm, record);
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

  public constructor(exitCode: number, log?: readonly string[]) {
    this.exitCode = exitCode;
    this.log = log;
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
    const exitCode = await new RootInstall(root, environment, output, isWithScripts, t => clock.waitAsync(t), () => clock.now()).runAsync();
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

  it("rejects when npm can't start in the root", async () => {
    const { root, npm, record } = InstallRoot.create();
    const missing = path.join(root, "missing");

    await assert.rejects(RootInstallOutcome.runAsync(missing, { ...process.env, npm_execpath: npm }), { code: "ENOENT" });
    assert.equal(existsSync(record), false);
  });
});
