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
import { afterEach, beforeEach, describe, it } from "node:test";

import { ProcessException } from "../../processes/process.exception.ts";
import { AppInstall } from "../app-install.ts";

class PlannedRun {
  public readonly exitCode: number;
  public readonly log: readonly string[];
  public readonly isInstalling: boolean;

  public constructor(exitCode: number, log: readonly string[] = [], isInstalling: boolean = false) {
    this.exitCode = exitCode;
    this.log = log;
    this.isInstalling = isInstalling;
  }
}

class AppInstallScene {
  public static readonly ARGUMENTS: readonly string[] = ["ci", "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"];
  public static readonly REQUEST: string = "7 http fetch GET 200 https://registry.npmjs.org/tool/-/tool-1.0.0.tgz 12ms (cache miss)";
  public static readonly RESET: readonly string[] = [AppInstallScene.REQUEST, "8 error code ECONNRESET", "9 error syscall read", "10 error errno -104"];
  public static readonly STALLED: readonly string[] = [AppInstallScene.REQUEST, "8 error code ETIMEDOUT", "9 error syscall read"];
  public static readonly IDLE: readonly string[] = [AppInstallScene.REQUEST, "8 error code EIDLETIMEOUT"];
  public static readonly OTHER: readonly string[] = [AppInstallScene.REQUEST, "8 error code EINTEGRITY", "9 error syscall read"];
  public static readonly PROGRAM: string = "node_modules/@example/tool-here";

  public readonly folder: string;
  public readonly app: string;
  public readonly bundled: string;
  public readonly waits: number[] = [];
  public text: string = "";
  private readonly npm: string;
  private readonly record: string;
  private time: number = 0;

  public constructor() {
    this.folder = mkdtempSync(path.join(tmpdir(), "app-install-"));
    this.app = path.join(this.folder, "app");
    this.bundled = path.join(this.app, "source-stacks.mjs");
    this.npm = path.join(this.folder, "npm-cli.js");
    this.record = path.join(this.folder, "calls.json");
    mkdirSync(this.app);
    writeFileSync(this.bundled, "");
    writeFileSync(path.join(this.app, "package-lock.json"), JSON.stringify({
      packages: {
        "": { optionalDependencies: { "@example/tool-here": "1.2.3" } },
        [AppInstallScene.PROGRAM]: { version: "1.2.3", resolved: "https://registry.npmjs.org/tool-here.tgz", optional: true }
      }
    }));
    writeFileSync(this.npm, [
      "const fs = require(\"node:fs\");",
      "const path = require(\"node:path\");",
      `const record = ${JSON.stringify(this.record)};`,
      "const calls = fs.existsSync(record) ? JSON.parse(fs.readFileSync(record, \"utf8\")) : [];",
      "const { exitCode, log, isInstalling } = JSON.parse(process.env.FAKE_NPM_RUNS)[calls.length];",
      "calls.push([process.cwd(), ...process.argv.slice(2)]);",
      "fs.writeFileSync(record, JSON.stringify(calls));",
      "fs.writeFileSync(path.join(process.env.npm_config_logs_dir, \"debug-0.log\"), log.join(\"\\n\"));",
      `if (isInstalling) { fs.mkdirSync(${JSON.stringify(AppInstallScene.PROGRAM)}, { recursive: true }); fs.writeFileSync(${JSON.stringify(`${AppInstallScene.PROGRAM}/package.json`)}, "{}"); }`,
      "process.exitCode = exitCode;"
    ].join("\n"));
  }

  public readCalls(): readonly (readonly string[])[] {
    return existsSync(this.record) ? JSON.parse(readFileSync(this.record, "utf8")) : [];
  }

  public installAsync(runs: readonly PlannedRun[], runTime: number = 0): Promise<number> {
    const output = new Writable({ write: (chunk, _encoding, done): void => { this.text += String(chunk); done(); } });
    const environment = { ...process.env, npm_execpath: this.npm, FAKE_NPM_RUNS: JSON.stringify(runs) };
    let isStarted = false;
    return new AppInstall(this.app, environment, output, async milliseconds => {
      this.waits.push(milliseconds);
      this.time += milliseconds;
    }, () => {
      this.time += isStarted ? runTime : 0;
      isStarted = true;
      return this.time;
    }).runAsync();
  }

  public remove(): void {
    rmSync(this.folder, { recursive: true, force: true });
  }
}

describe("AppInstall", () => {
  const { RESET, STALLED, IDLE, OTHER } = AppInstallScene;
  let scene: AppInstallScene;

  beforeEach(() => {
    scene = new AppInstallScene();
  });

  afterEach(() => scene.remove());

  it("runs npm ci in the app's folder with install scripts off, says nothing and takes away the sign of an earlier bundling", async () => {
    assert.equal(await scene.installAsync([new PlannedRun(0, [], true)]), 0);

    assert.deepEqual(scene.readCalls().map(([directory, ...values]) => [realpathSync(directory ?? ""), ...values]), [[realpathSync(scene.app), ...AppInstallScene.ARGUMENTS]]);
    assert.deepEqual([scene.text, scene.waits, existsSync(scene.bundled)], ["", [], false]);
  });

  for (const [name, log] of [["a connection was reset", RESET], ["a read stalled", STALLED], ["a connection went idle", IDLE]] as const)
    it(`runs npm ci again after 5 seconds when ${name}, and says so with npm's last requests`, async () => {
      assert.equal(await scene.installAsync([new PlannedRun(152, log), new PlannedRun(0, [], true)]), 0);

      assert.deepEqual(scene.readCalls().map(t => t.slice(1)), [AppInstallScene.ARGUMENTS, AppInstallScene.ARGUMENTS]);
      assert.deepEqual(scene.waits, [5000]);
      assert.equal(scene.text, "npm ci in app/ stopped on a read that stalled, a connection that was reset or one that went idle, which npm doesn't retry, so it runs again in 5 seconds. Its last requests:\n"
        + `${AppInstallScene.REQUEST}\n`);
    });

  it("fails with the fourth try's exit code, after pauses of 5, 30 and 60 seconds, and keeps the sign of an earlier bundling", async () => {
    assert.equal(await scene.installAsync([new PlannedRun(1, RESET), new PlannedRun(1, STALLED), new PlannedRun(1, IDLE), new PlannedRun(152, RESET), new PlannedRun(0, [], true)]), 152);

    assert.deepEqual([scene.readCalls().length, scene.waits, existsSync(scene.bundled)], [4, [5000, 30000, 60000], true]);
  });

  it("stops with a reason once the next try would start more than 10 minutes after the first", async () => {
    assert.equal(await scene.installAsync([new PlannedRun(152, RESET), new PlannedRun(0, [], true)], 600_000), 152);

    assert.deepEqual([scene.readCalls().length, scene.waits], [1, []]);
    assert.equal(scene.text, "npm ci in app/ stopped on a read that stalled, a connection that was reset or one that went idle, and another run would start more than 10 minutes after the first, so the install fails.\n");
  });

  it("fails at once with npm ci's exit code on anything but the network", async () => {
    assert.equal(await scene.installAsync([new PlannedRun(3, OTHER), new PlannedRun(0, [], true)]), 3);

    assert.deepEqual([scene.readCalls().length, scene.waits, scene.text], [1, [], ""]);
  });

  it("runs npm ci once more when it left out an optional package for this system, and fails, naming it, when that run leaves it out too", async () => {
    const leftOut = "npm ci in app/ ended without an error, but left out @example/tool-here@1.2.3, which app/package-lock.json locks for this system: ";

    assert.equal(await scene.installAsync([new PlannedRun(0), new PlannedRun(0), new PlannedRun(0, [], true)]), 1);

    assert.deepEqual([scene.readCalls().length, scene.waits], [2, [5000]]);
    assert.deepEqual(scene.text.split("\n").filter(t => t.startsWith(leftOut)).map(t => /(It runs again in 5 seconds|So the install fails)\./u.exec(t)?.[1]), ["It runs again in 5 seconds", "So the install fails"]);
  });

  it("takes away the sign of an earlier bundling when a run installed, though a later one failed", async () => {
    assert.equal(await scene.installAsync([new PlannedRun(0), new PlannedRun(3, OTHER)]), 3);

    assert.equal(existsSync(scene.bundled), false);
  });

  it("fails with a reason when npm_execpath is not set", async () => {
    const environment = { ...process.env };
    delete environment["npm_execpath"];

    await assert.rejects(new AppInstall(scene.app, environment, new Writable()).runAsync(), (error: unknown) => {
      assert.ok(error instanceof ProcessException);
      assert.equal(error.message, "npm_execpath is not set; run npm run install:app, which runs npm ci through npm.");
      return true;
    });
    assert.deepEqual(scene.readCalls(), []);
  });
});
