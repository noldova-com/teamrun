/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { ChildProcess, spawn, spawnSync } from "node:child_process";
import { channel } from "node:diagnostics_channel";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";

import { PackageTestEntry } from "../package-test-entry.ts";
import { PackageTestPrograms } from "../package-test-programs.ts";

const WAITING: string = "setInterval(() => undefined, 1000)";

describe("PackageTestPrograms", () => {
  it("names a program still running with the moment it started, and forgets it once it has closed", async () => {
    let moment = "during FirstTests.starts";
    const programs = new PackageTestPrograms(() => moment);
    programs.start();
    const child = spawn(process.execPath, ["-e", WAITING]);
    programs.stop();
    moment = "after LaterTests.ends";
    const closed = once(child, "close");
    try {
      assert.deepEqual(programs.listOpen(), [`${process.execPath} (process ${child.pid}, still running), started during FirstTests.starts`]);
    }
    finally {
      child.kill();
      await closed;
    }
    assert.deepEqual(programs.listOpen(), []);
  });

  it("leaves out a program that no longer keeps the process running, and names it again once it does", async () => {
    const programs = new PackageTestPrograms(() => "during IdleTests.starts");
    programs.start();
    const child = spawn(process.execPath, ["-e", WAITING], { stdio: "ignore" });
    programs.stop();
    const closed = once(child, "close");
    child.unref();
    const idle = programs.listOpen();
    child.ref();
    const held = programs.listOpen();
    child.kill();
    await closed;

    assert.deepEqual(idle, []);
    assert.deepEqual(held, [`${process.execPath} (process ${child.pid}, still running), started during IdleTests.starts`]);
  });

  it("names a program that is let go while its output pipe still keeps the process running, until that is let go too", async () => {
    const programs = new PackageTestPrograms(() => "during PipedTests.starts");
    programs.start();
    const child = spawn(process.execPath, ["-e", WAITING], { stdio: ["ignore", "pipe", "ignore"] });
    programs.stop();
    const closed = once(child, "close");
    child.unref();
    const piped = programs.listOpen();
    assert.ok(child.stdout instanceof Socket);
    child.stdout.unref();
    const idle = programs.listOpen();
    child.ref();
    child.kill();
    await closed;

    assert.deepEqual(piped, [`${process.execPath} (process ${child.pid}, still running), started during PipedTests.starts`]);
    assert.deepEqual(idle, []);
  });

  it("names a program that ended while another program holds its pipe", async () => {
    const programs = new PackageTestPrograms(() => "during HoldingTests.starts");
    programs.start();
    const child = spawn(process.execPath, ["-e", [
      `const held = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(WAITING)}],`,
      "  { detached: true, stdio: [\"ignore\", \"inherit\", \"ignore\"] });",
      "held.unref();",
      "require(\"node:fs\").writeSync(1, String(held.pid));"
    ].join("\n")], { stdio: ["ignore", "pipe", "ignore"] });
    programs.stop();
    let held = "";
    child.stdout.on("data", (t: Buffer) => { held += t.toString(); });
    const closed = once(child, "close");
    await once(child, "exit");
    const open = programs.listOpen();
    while (held === "")
      await once(child.stdout, "data");
    assert.match(held, /^[1-9]\d+$/u);
    process.kill(Number(held));
    await closed;

    assert.deepEqual(open, [`${process.execPath} (process ${child.pid}, ended, but a pipe to it is open), started during HoldingTests.starts`]);
    assert.deepEqual(programs.listOpen(), []);
  });

  it("leaves out a program that couldn't start, a test's double, one started after the stop and a message without a program", async () => {
    const programs = new PackageTestPrograms(() => "before the first test");
    programs.start();
    const missing = spawn(path.join(tmpdir(), "no-such-program-1378"));
    await once(missing, "error");
    channel("child_process").publish({ process: "text" });
    channel("child_process").publish({});
    channel("child_process").publish(null);
    const double = Object.assign(new ChildProcess(), { pid: 4321 });
    programs.stop();
    const later = spawn(process.execPath, ["-e", ""]);
    const open = programs.listOpen();
    await once(later, "close");

    assert.equal(double.pid, 4321);
    assert.deepEqual(open, []);
  });
});

describe("PackageTestEntry when a test leaves a program open", () => {
  it("fails and names the program and the test that started it", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "package-test-programs-"));
    try {
      writeFileSync(path.join(folder, "leaving.test.js"), [
        "import { spawn } from \"node:child_process\";",
        `import { TestClass, TestMethod } from ${JSON.stringify(import.meta.resolve("@noldova/context.testing"))};`,
        "export class LeavingTests {",
        "  leaves() {",
        `    const child = spawn(process.execPath, ["-e", ${JSON.stringify(WAITING)}]);`,
        "    process.on(\"exit\", () => child.kill());",
        "  }",
        "  passes() {}",
        "}",
        "TestMethod(LeavingTests.prototype.leaves);",
        "TestMethod(LeavingTests.prototype.passes);",
        "TestClass(LeavingTests);",
        ""
      ].join("\n"));
      const entry = fileURLToPath(new URL("../package-test-entry.ts", import.meta.url));
      const unclosed = path.join(folder, "unclosed.txt");
      const [run, unkept] = [unclosed, folder].map(t => spawnSync(process.execPath, [entry, "@noldova/teamrun.sample", folder], { encoding: "utf8", env: { ...process.env, [PackageTestEntry.UNCLOSED_VARIABLE]: t } }));
      assert.ok(!Object.isUndefined(run) && !Object.isUndefined(unkept));

      assert.equal(run.status, 1);
      assert.match(run.stderr, /resources remain open: .*ProcessWrap/u);
      assert.match(run.stderr, /Still open: .*\(process \d+, still running\), started during LeavingTests\.leaves\./u);
      assert.ok(run.stderr.includes(readFileSync(unclosed, "utf8")), run.stderr);
      assert.equal(unkept.status, 1);
      assert.match(unkept.stderr, /Still open: .*started during LeavingTests\.leaves\.\nWhat the tests left open couldn't be kept for the end of the run: .+/u);
    }
    finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
