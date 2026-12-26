/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import "@noldova/context.core";
import * as testing from "@noldova/context.testing";

import { PackageTestTimes } from "../../parts/package-test-times.ts";
import { JsonFields } from "../../totals/json-fields.ts";
import { PackageTestEntry } from "../package-test-entry.ts";
import { EntryRun } from "./fixtures/entry-run.fixture.ts";

const folders: string[] = [];

class WrittenFile {
  public readonly name: string;
  public readonly text: string;

  public constructor(name: string, text: string) {
    this.name = name;
    this.text = text;
  }
}

class EntryRuns {
  public static reportPassingClass(environment: NodeJS.ProcessEnv): string {
    let text = "";
    const reporter = new PackageTestEntry([], environment, () => undefined).createReporter(testing, t => { text += t; }, false);
    const method = new testing.TestMethodResult("Sample", "SampleTests", "passesQuietly", undefined, [], testing.TestOutcome.Passed, 2, undefined, undefined);
    reporter.onClassCompleted(new testing.TestClassResult("Sample", "SampleTests", "sample.test.js", [method]));
    return text;
  }

  public static async runFilesAsync(environment: NodeJS.ProcessEnv, unloadable: readonly string[] = [], written: readonly WrittenFile[] = [],
    writeError: (text: string) => void = () => undefined): Promise<EntryRun> {
    const folder = mkdtempSync(path.join(tmpdir(), "package-test-entry-"));
    folders.push(folder);
    const testing = import.meta.resolve("@noldova/context.testing");
    for (const name of ["first", "second", "third"]) {
      const className = `${name.charAt(0).toUpperCase()}${name.slice(1)}Tests`;
      writeFileSync(path.join(folder, `${name}.test.js`), [
        `import { TestClass, TestMethod } from ${JSON.stringify(testing)};`,
        `export class ${className} { passes() {} }`,
        `TestMethod(${className}.prototype.passes);`,
        `TestClass(${className});`,
        ""
      ].join("\n"));
    }
    for (const name of unloadable)
      writeFileSync(path.join(folder, `${name}.test.js`), `throw new Error("${name}.test.js was loaded.");\n`);
    for (const { name, text } of written)
      writeFileSync(path.join(folder, name), text);
    const result = path.join(folder, "result.json");
    const exitCode = await new PackageTestEntry(["@noldova/teamrun.sample", folder], { ...environment, [PackageTestEntry.RESULT_VARIABLE]: result,
      [PackageTestEntry.SKIP_DETAILS_VARIABLE]: "true" }, writeError).runAsync();
    let files: readonly string[] = [];
    let stoppedClaiming = false;
    let kept: unknown = null;
    try {
      const written: unknown = JSON.parse(readFileSync(result, "utf8"));
      kept = written;
      if (Object.isObject(written) && "files" in written && Array.isArray(written.files))
        files = written.files.map(String).sort();
      stoppedClaiming = Object.isObject(written) && "stoppedClaiming" in written && written.stoppedClaiming === true;
    }
    catch {
      files = [];
    }
    return new EntryRun(exitCode, files, stoppedClaiming, kept);
  }
}

describe("PackageTestEntry's reporter", () => {
  it("lists a passing test unless the run skips test details", () => {
    assert.match(EntryRuns.reportPassingClass({}), /passesQuietly/u);
    assert.match(EntryRuns.reportPassingClass({ [PackageTestEntry.SKIP_DETAILS_VARIABLE]: "false" }), /passesQuietly/u);
  });

  it("leaves a passing test out when the run skips test details", () => {
    assert.doesNotMatch(EntryRuns.reportPassingClass({ [PackageTestEntry.SKIP_DETAILS_VARIABLE]: "true" }), /passesQuietly/u);
  });

  it("still lists a failing test, a skipped test and the run's totals when the run skips test details", () => {
    let text = "";
    const reporter = new PackageTestEntry([], { [PackageTestEntry.SKIP_DETAILS_VARIABLE]: "true" }, () => undefined).createReporter(testing, t => { text += t; }, false);
    const passing = new testing.TestMethodResult("Sample", "SampleTests", "passesQuietly", undefined, [], testing.TestOutcome.Passed, 2, undefined, undefined);
    const failing = new testing.TestMethodResult("Sample", "SampleTests", "failsLoudly", undefined, [], testing.TestOutcome.Failed, 2, new Error("Broken."), undefined);
    const skipped = new testing.TestMethodResult("Sample", "SampleTests", "waitsForAServer", undefined, [], testing.TestOutcome.Skipped, 0, undefined, "Server unavailable.");
    const result = new testing.TestClassResult("Sample", "SampleTests", "sample.test.js", [passing, failing, skipped]);
    reporter.onClassCompleted(result);
    reporter.writeSummary(new testing.TestRunResult([result]));

    assert.doesNotMatch(text, /passesQuietly/u);
    assert.match(text, /failsLoudly/u);
    assert.match(text, /waitsForAServer/u);
    assert.match(text, /Server unavailable\./u);
    assert.match(text, /Total:\s+3/u);
    assert.match(text, /Passed:\s+1/u);
    assert.match(text, /Failed:\s+1/u);
    assert.match(text, /Skipped:\s+1/u);
  });
});

describe("PackageTestEntry with isolated test files", () => {
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("runs only the one file it is given to run alone", async () => {
    const { exitCode, files } = await EntryRuns.runFilesAsync({ [PackageTestEntry.ALONE_VARIABLE]: "@noldova/teamrun.sample/second.test.js" });

    assert.equal(exitCode, 0);
    assert.deepEqual(files, ["@noldova/teamrun.sample/second.test.js"]);
  });

  it("loads no test file but the one it runs alone", async () => {
    const { exitCode, files } = await EntryRuns.runFilesAsync({ [PackageTestEntry.ALONE_VARIABLE]: "@noldova/teamrun.sample/second.test.js" }, ["fourth"]);

    assert.equal(exitCode, 0);
    assert.deepEqual(files, ["@noldova/teamrun.sample/second.test.js"]);
  });

  it("fails without a result when the file to run alone belongs to no package it is given or doesn't exist", async () => {
    const unknown = await EntryRuns.runFilesAsync({ [PackageTestEntry.ALONE_VARIABLE]: "@noldova/teamrun.other/second.test.js" });
    const missing = await EntryRuns.runFilesAsync({ [PackageTestEntry.ALONE_VARIABLE]: "@noldova/teamrun.sample/fifth.test.js" });

    assert.deepEqual([unknown.exitCode, unknown.files], [1, []]);
    assert.deepEqual([missing.exitCode, missing.files], [1, []]);
  });

  it("leaves the isolated files to their own processes when it claims test files", async () => {
    const claims = mkdtempSync(path.join(tmpdir(), "package-test-claims-"));
    folders.push(claims);
    const { exitCode, files } = await EntryRuns.runFilesAsync({ [PackageTestEntry.CLAIMS_VARIABLE]: claims,
      [PackageTestEntry.ISOLATED_VARIABLE]: JSON.stringify(["@noldova/teamrun.sample/first.test.js", "@noldova/teamrun.sample/third.test.js"]) });

    assert.equal(exitCode, 0);
    assert.deepEqual(files, ["@noldova/teamrun.sample/second.test.js"]);
  });

  it("claims every file when none is isolated, and fails without a result when the isolated list isn't a list of files", async () => {
    const claims = mkdtempSync(path.join(tmpdir(), "package-test-claims-"));
    folders.push(claims);
    const every = await EntryRuns.runFilesAsync({ [PackageTestEntry.CLAIMS_VARIABLE]: claims });
    const refused = await EntryRuns.runFilesAsync({ [PackageTestEntry.CLAIMS_VARIABLE]: mkdtempSync(path.join(claims, "next-")), [PackageTestEntry.ISOLATED_VARIABLE]: "{" });

    assert.deepEqual([every.exitCode, every.files, every.stoppedClaiming], [0, ["@noldova/teamrun.sample/first.test.js", "@noldova/teamrun.sample/second.test.js",
      "@noldova/teamrun.sample/third.test.js"], false]);
    assert.deepEqual([refused.exitCode, refused.files], [1, []]);
  });

  it("says that it ran none because the other processes had taken every test file, and says nothing when it took one", async () => {
    const claims = mkdtempSync(path.join(tmpdir(), "package-test-claims-"));
    folders.push(claims);
    await EntryRuns.runFilesAsync({ [PackageTestEntry.CLAIMS_VARIABLE]: claims });
    const files = String(folders.at(-1));
    const entry = fileURLToPath(new URL("../package-test-entry.ts", import.meta.url));
    const [none, every] = [claims, mkdtempSync(path.join(claims, "next-"))].map(t => spawnSync(process.execPath, [entry, "@noldova/teamrun.sample", files],
      { encoding: "utf8", env: { ...process.env, [PackageTestEntry.CLAIMS_VARIABLE]: t } }));

    assert.deepEqual([none?.status, none?.stdout.includes(PackageTestEntry.NONE_LEFT)], [0, true]);
    assert.deepEqual([every?.status, every?.stdout.includes(PackageTestEntry.NONE_LEFT)], [0, false]);
  });

  it("stops taking test files once it has run for its claiming time, after at least one file, and says so in its result", async () => {
    const claims = mkdtempSync(path.join(tmpdir(), "package-test-claims-"));
    folders.push(claims);
    const environment = { [PackageTestEntry.CLAIMS_VARIABLE]: claims, [PackageTestEntry.CLAIMING_VARIABLE]: "0" };
    const runs: EntryRun[] = [];
    for (let index = 0; index < 3; index++)
      runs.push(await EntryRuns.runFilesAsync(environment));

    assert.deepEqual(runs.map(t => [t.exitCode, t.files.map(u => path.basename(u)), t.stoppedClaiming]), [
      [0, ["first.test.js"], true],
      [0, ["second.test.js"], true],
      [0, ["third.test.js"], false]
    ]);
  });

  it("says it didn't stop when the claiming time is up but every file after its own is taken or isolated, so no empty process follows", async () => {
    const taken = mkdtempSync(path.join(tmpdir(), "package-test-claims-"));
    const isolating = mkdtempSync(path.join(tmpdir(), "package-test-claims-"));
    folders.push(taken, isolating);
    for (const marker of ["1", "2"])
      writeFileSync(path.join(taken, marker), String.empty);
    writeFileSync(path.join(isolating, "1"), String.empty);

    const afterTaken = await EntryRuns.runFilesAsync({ [PackageTestEntry.CLAIMS_VARIABLE]: taken, [PackageTestEntry.CLAIMING_VARIABLE]: "0" });
    const afterIsolated = await EntryRuns.runFilesAsync({ [PackageTestEntry.CLAIMS_VARIABLE]: isolating, [PackageTestEntry.CLAIMING_VARIABLE]: "0",
      [PackageTestEntry.ISOLATED_VARIABLE]: JSON.stringify(["@noldova/teamrun.sample/third.test.js"]) });

    assert.deepEqual([afterTaken, afterIsolated].map(t => [t.exitCode, t.files.map(u => path.basename(u)), t.stoppedClaiming]), [
      [0, ["first.test.js"], false],
      [0, ["first.test.js"], false]
    ]);
  });
});

describe("PackageTestEntry with a part of the test files", () => {
  const name = (file: string): string => `@noldova/teamrun.sample/${file}.test.js`;

  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  const prepare = (part: string): NodeJS.ProcessEnv => {
    const folder = mkdtempSync(path.join(tmpdir(), "package-test-claims-"));
    folders.push(folder);
    const claims = mkdtempSync(path.join(folder, "claims-"));
    const times = path.join(folder, "times.json");
    writeFileSync(times, JSON.stringify({ [name("third")]: PackageTestTimes.OTHER_CHECKS_SECONDS * 2 }));
    return { [PackageTestEntry.CLAIMS_VARIABLE]: claims, [PackageTestEntry.TIMES_VARIABLE]: times, [PackageTestEntry.PART_VARIABLE]: part };
  };

  it("gives the file with the longest recorded time to the second part and the others to the first, which has other checks to run, so each file runs in exactly one", async () => {
    const first = await EntryRuns.runFilesAsync(prepare("1/2"));
    const second = await EntryRuns.runFilesAsync(prepare("2/2"));

    assert.deepEqual([first.exitCode, first.files, second.exitCode, second.files], [0, [name("first"), name("second")], 0, [name("third")]]);
  });

  it("names every test it discovered and those it ran, and only those it ran when it runs one file alone", async () => {
    const test = (file: string, className: string): string => `${name(file)} › ${className}.passes`;
    const second = new JsonFields((await EntryRuns.runFilesAsync(prepare("2/2"))).result, "second");
    const alone = new JsonFields((await EntryRuns.runFilesAsync({ [PackageTestEntry.PART_VARIABLE]: "2/2", [PackageTestEntry.ALONE_VARIABLE]: name("first") })).result, "alone");
    const whole = new JsonFields((await EntryRuns.runFilesAsync({})).result, "whole");

    assert.deepEqual([second.texts("tests").toSorted(), second.texts("ran")],
      [[test("first", "FirstTests"), test("second", "SecondTests"), test("third", "ThirdTests")], [test("third", "ThirdTests")]]);
    assert.deepEqual([alone.has("tests"), alone.texts("ran")], [false, [test("first", "FirstTests")]]);
    assert.deepEqual([whole.has("tests"), whole.has("ran")], [false, false]);
  });

  it("takes the file with the longest recorded time first", async () => {
    const environment = prepare("1/2");
    delete environment[PackageTestEntry.PART_VARIABLE];

    const run = await EntryRuns.runFilesAsync({ ...environment, [PackageTestEntry.CLAIMING_VARIABLE]: "0" });

    assert.deepEqual([run.files, run.stoppedClaiming], [[name("third")], true]);
  });

  it("leaves an isolated file out of what the parts share, and fails without a result when the part is none", async () => {
    const isolated = { [PackageTestEntry.ISOLATED_VARIABLE]: JSON.stringify([name("first")]) };
    const second = await EntryRuns.runFilesAsync({ ...prepare("2/2"), ...isolated });
    const refused = await EntryRuns.runFilesAsync(prepare("3/2"));

    assert.deepEqual([second.exitCode, second.files], [0, [name("third")]]);
    assert.deepEqual([refused.exitCode, refused.files], [1, []]);
  });
});

describe("PackageTestEntry when Node can't load a module the test files import", () => {
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("names the module and prints Node's error with its code and stack, and leaves later loads to Node", async () => {
    let errorText = "";
    const { exitCode, files } = await EntryRuns.runFilesAsync({}, [], [new WrittenFile("fourth.test.js", "import \"./helper.data\";\n"), new WrittenFile("helper.data", "data\n")], t => { errorText += t; });
    const helper = pathToFileURL(path.join(realpathSync(String(folders.at(-1))), "helper.data")).href;
    const later = await import(`${helper}?later`).then(() => null, (error: unknown) => error);

    assert.deepEqual([exitCode, files], [1, []]);
    assert.ok(errorText.includes(PackageTestEntry.formatUnloaded(helper)), errorText);
    assert.ok(errorText.includes("code: 'ERR_UNKNOWN_FILE_EXTENSION'"), errorText);
    assert.match(errorText, /\n {4}at /u);
    assert.ok(later instanceof Error && "code" in later && later.code === "ERR_UNKNOWN_FILE_EXTENSION", String(later));
  });
});
