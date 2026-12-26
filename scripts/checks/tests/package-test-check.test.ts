/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, describe, it } from "node:test";

import "@noldova/context.core";

import { PackageBuild } from "../../packages/package-build.ts";
import { ProcessEnd } from "../../processes/process-end.ts";
import { ProcessRunner } from "../../processes/process-runner.ts";
import { ProcessTimeoutException } from "../../processes/process-timeout.exception.ts";
import { Git } from "../../repository/git.ts";
import { TestOptions } from "../../test-options.ts";
import { JsonFields } from "../../totals/json-fields.ts";
import { FlakyRecord } from "../flaky-record.ts";
import { PackageTestCheck } from "../package-test-check.ts";
import { PackageTestEntry } from "../package-test-entry.ts";
import { PackageCheckRun } from "./fixtures/package-check-run.fixture.ts";

const folders: string[] = [];

class CompiledBuild extends PackageBuild {
  public override async compileTestsReportedAsync(): Promise<boolean> {
    return true;
  }
}

class ClaimingEnd {
  public readonly end: ProcessEnd | ProcessTimeoutException;
  public readonly failed: number;
  public readonly unclosed: string | null;
  public readonly isUnclosedReadable: boolean;

  public constructor(end: ProcessEnd | ProcessTimeoutException = new ProcessEnd(0, null), failed: number = 0, unclosed: string | null = null, isUnclosedReadable: boolean = true) {
    this.end = end;
    this.failed = failed;
    this.unclosed = unclosed;
    this.isUnclosedReadable = isUnclosedReadable;
  }
}

class RecordingRunner extends ProcessRunner {
  public readonly environments: NodeJS.ProcessEnv[] = [];

  private readonly production: string;
  private readonly tests: number;
  private readonly stops: (boolean | null)[];
  private readonly claimingEnds: ClaimingEnd[];

  public constructor(production: string, stops: readonly (boolean | null)[], tests: number, claimingEnds: readonly ClaimingEnd[]) {
    super();
    this.production = production;
    this.tests = tests;
    this.stops = [...stops];
    this.claimingEnds = [...claimingEnds];
  }

  public override async runToEndAsync(_command: string, _commandArguments: readonly string[], _directory: string, environment?: NodeJS.ProcessEnv): Promise<ProcessEnd> {
    const recorded = environment ?? {};
    this.environments.push(recorded);
    const run = spawnSync(process.execPath, [path.join(this.production, "covered-file.js")], { env: { ...process.env, NODE_V8_COVERAGE: recorded[PackageTestEntry.COVERAGE_VARIABLE] } });
    assert.equal(run.status, 0);
    const isAlone = Object.isUndefined(recorded[PackageTestEntry.CLAIMS_VARIABLE]);
    const stop = isAlone ? false : this.stops.shift();
    const stoppedClaiming = Object.isUndefined(stop) ? false : stop;
    if (Object.isNull(stoppedClaiming))
      return new ProcessEnd(1, null);
    const claiming = (isAlone ? undefined : this.claimingEnds.shift()) ?? new ClaimingEnd();
    if (claiming.end instanceof ProcessTimeoutException)
      throw claiming.end;
    const wanted = recorded[PackageTestEntry.FILTERS_VARIABLE] === "[]" ? this.tests : 1;
    const file = "@noldova/teamrun.sample/tests/sample.test.js";
    writeFileSync(String(recorded[PackageTestEntry.RESULT_VARIABLE]), JSON.stringify({ discovered: this.tests, selected: wanted, wanted, passed: 1, failed: claiming.failed, skipped: 0, unreached: 0, skips: [],
      files: [file], stoppedClaiming,
      ...isAlone ? { ran: ["alone"] } : { tests: ["alone", "claimed"], ran: ["claimed"] } }));
    const results = recorded[PackageTestEntry.RESULTS_VARIABLE];
    if (!Object.isUndefined(results))
      writeFileSync(results, JSON.stringify({ isComplete: true, failed: Array.from({ length: claiming.failed }, (_, t) => ({ identity: `fails${t}`, file, failure: "Failed." })) }));
    if (!Object.isNull(claiming.unclosed))
      writeFileSync(String(recorded[PackageTestEntry.UNCLOSED_VARIABLE]), claiming.unclosed);
    if (!claiming.isUnclosedReadable)
      mkdirSync(String(recorded[PackageTestEntry.UNCLOSED_VARIABLE]));
    return claiming.end;
  }
}

const runAsync = async (args: readonly string[], isolatedTests: readonly string[] = [], stops: readonly (boolean | null)[] = [false],
  alone: number = isolatedTests.length, claimingEnds: readonly ClaimingEnd[] = []): Promise<PackageCheckRun> => {
  const root = mkdtempSync(path.join(tmpdir(), "package-test-check-"));
  folders.push(root);
  mkdirSync(path.join(root, "src", "noldova.teamrun.sample", "src"), { recursive: true });
  writeFileSync(path.join(root, "src", "noldova.teamrun.sample", "package.json"), JSON.stringify({ name: "@noldova/teamrun.sample", version: "__VERSION__", private: true, noldova: { isolatedTests } }));
  mkdirSync(path.join(root, "_build", "tests", "noldova.teamrun.sample"), { recursive: true });
  const production = path.join(root, "node_modules", "@noldova", "teamrun.sample");
  mkdirSync(production, { recursive: true });
  writeFileSync(path.join(production, "covered-file.js"), "const value = 1;\nglobalThis.coveredValue = value;\n");
  const options = TestOptions.parse(args);
  if (!options.isRerunningFailed)
    writeFileSync(path.join(production, "uncovered-file.js"), "globalThis.uncoveredValue = 2;\n");
  const runner = new RecordingRunner(production, stops, stops.length + alone, claimingEnds);
  const git = new Git(root, new ProcessRunner());
  await git.readOutputAsync(["init", "--quiet"]);
  await git.readOutputAsync(["-c", "user.name=Test", "-c", "user.email=user-1@host-1.example", "-c", "commit.gpgsign=false", "commit", "--quiet", "--allow-empty", "-m", "Sample"]);
  const environment: NodeJS.ProcessEnv = { ...process.env, NOLDOVA_TEST_SHARDS: "1" };
  delete environment[PackageTestEntry.SKIP_DETAILS_VARIABLE];
  let text = "";
  const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
  const flaky = options.isRerunningFailed ? new FlakyRecord(root, {}) : null;
  const isPassing = await new PackageTestCheck(root, new CompiledBuild(root, runner, environment), runner, environment, flaky, options).runAsync(output);
  assert.equal(runner.environments.length, stops.length + alone);
  return new PackageCheckRun(runner.environments[0]?.[PackageTestEntry.SKIP_DETAILS_VARIABLE], text, runner.environments, isPassing);
};

describe("PackageTestCheck with npm test's skip options", () => {
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("tells the test process to keep every test's details, and lists every file's coverage, without the options", async () => {
    const { variable, text } = await runAsync([]);

    assert.equal(variable, "false");
    assert.match(text, /[^n]covered-file\.js/u);
    assert.match(text, /uncovered-file\.js/u);
  });

  it("tells the test process to skip passing tests' details with --skip-test-details", async () => {
    const { variable, text } = await runAsync(["--skip-test-details"]);

    assert.equal(variable, "true");
    assert.match(text, /[^n]covered-file\.js/u);
  });

  it("leaves fully covered files out of the coverage table, and keeps incomplete ones, with --skip-coverage-details", async () => {
    const { variable, text } = await runAsync(["--skip-coverage-details"]);

    assert.equal(variable, "false");
    assert.doesNotMatch(text, /[^n]covered-file\.js/u);
    assert.match(text, /uncovered-file\.js/u);
  });
});

describe("PackageTestCheck with a package's isolated tests", () => {
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("tells the shards which files are isolated and has each process's place run the isolated files alone, one process each, before it takes test files", async () => {
    const { text, environments } = await runAsync([], ["services/b.test.ts", "a.test.ts"]);

    const isolated = JSON.stringify(["@noldova/teamrun.sample/a.test.js", "@noldova/teamrun.sample/services/b.test.js"]);
    assert.deepEqual(environments.map(t => [t[PackageTestEntry.ISOLATED_VARIABLE], t[PackageTestEntry.ALONE_VARIABLE], !Object.isUndefined(t[PackageTestEntry.CLAIMS_VARIABLE])]), [
      [isolated, "@noldova/teamrun.sample/a.test.js", false],
      [isolated, "@noldova/teamrun.sample/services/b.test.js", false],
      [isolated, undefined, true]
    ]);
    assert.match(text, /Running the package tests in one process at a time, taking the next test file for up to 120 s before a new process goes on, after taking turns at 2 test files that run alone, each in a process of its own\./u);
    assert.match(text, /Test process 3 ran for/u);
  });

  it("names no isolated file when its package lists none", async () => {
    const { text, environments } = await runAsync([]);

    assert.deepEqual(environments.map(t => t[PackageTestEntry.ISOLATED_VARIABLE]), ["[]"]);
    assert.match(text, /Running the package tests in one process at a time, taking the next test file for up to 120 s before a new process goes on\./u);
  });

  it("names a single isolated file as one test file", async () => {
    const { text } = await runAsync([], ["a.test.ts"]);

    assert.match(text, /after taking turns at 1 test file that runs alone/u);
  });
});

describe("PackageTestCheck with a part of the package tests", () => {
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("tells each process its part, runs the isolated files in the last part, judges no coverage, and keeps the part's commit, every test discovered and the tests it ran", async () => {
    const { text, environments } = await runAsync(["--shard=2/2"], ["a.test.ts"]);

    assert.deepEqual(environments.map(t => [t[PackageTestEntry.PART_VARIABLE], t[PackageTestEntry.ALONE_VARIABLE]]), [["2/2", "@noldova/teamrun.sample/a.test.js"], ["2/2", undefined]]);
    assert.doesNotMatch(text, /covered-file\.js/u);
    const root = String(folders.at(-1));
    const kept = JsonFields.parse(readFileSync(path.join(root, "_build", "package-part", "result.json"), "utf8"), "result.json");
    const commit = (await new Git(root, new ProcessRunner()).readOutputAsync(["rev-parse", "HEAD"])).trim();
    assert.deepEqual([kept.text("part"), kept.text("commit"), kept.texts("tests"), kept.texts("ran")], ["2/2", commit, ["alone", "claimed"], ["alone", "claimed"]]);
  });

  it("leaves the isolated files out of the first part", async () => {
    const { text, environments } = await runAsync(["--shard=1/2"], ["a.test.ts"], [false], 0);

    assert.deepEqual(environments.map(t => t[PackageTestEntry.ALONE_VARIABLE]), [undefined]);
    assert.match(text, /before a new process goes on\./u);
  });
});

describe("PackageTestCheck's processes that take test files", () => {
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("gives each process a fifth of the limit to take test files, and starts a new process while the last one stopped taking them", async () => {
    const { text, environments } = await runAsync([], ["a.test.ts"], [true, true, false]);

    assert.deepEqual(environments.map(t => t[PackageTestEntry.CLAIMING_VARIABLE]), [undefined, "120000", "120000", "120000"]);
    assert.deepEqual(environments.map(t => path.basename(String(t[PackageTestEntry.RESULT_VARIABLE]))), ["test-result-1.json", "test-result-2.json", "test-result-3.json", "test-result-4.json"]);
    assert.match(text, /Test process 4 ran for/u);
  });

  it("starts no new process after one that ended without its result", async () => {
    const { text, environments } = await runAsync([], [], [true, null]);

    assert.equal(environments.length, 2);
    assert.match(text, /The test process ended .* before writing its result, before any test started in process 2\./u);
  });

  it("names at its end a process that failed though its tests passed, with its exit code and what it left open", async () => {
    const unclosed = PackageTestEntry.formatUnclosed(["PipeWrap"], ["sample (process 7, still running), started during SampleTests.leaves"]);
    const { text } = await runAsync([], ["a.test.ts"], [false], 1, [new ClaimingEnd(new ProcessEnd(1, null), 0, unclosed)]);

    const named = `Test process 2 ended with exit code 1 though every test it ran passed, so the package tests failed. ${unclosed}`;
    assert.ok(text.includes(named), text);
    assert.ok(text.indexOf(named) > text.indexOf("Test process 2 ran for"), text);
  });

  it("says that such a process left no reason when it wrote none", async () => {
    const { text } = await runAsync([], [], [false], 0, [new ClaimingEnd(new ProcessEnd(null, "SIGKILL"))]);

    assert.match(text, /Test process 1 ended on signal SIGKILL though every test it ran passed, so the package tests failed\. It left no reason/u);
  });

  it("still names such a process when what it left open can't be read", async () => {
    const { text } = await runAsync([], [], [false], 0, [new ClaimingEnd(new ProcessEnd(1, null), 0, null, false)]);

    assert.match(text, /Test process 1 ended with exit code 1 though every test it ran passed, so the package tests failed\. It left no reason/u);
  });

  it("names no process whose own failed tests say why it failed", async () => {
    const { text } = await runAsync([], [], [false], 0, [new ClaimingEnd(new ProcessEnd(1, null), 1)]);

    assert.doesNotMatch(text, /though every test it ran passed/u);
  });

  it("still names such a process when another one is stopped at its limit", async () => {
    const unclosed = PackageTestEntry.formatUnclosed(["PipeWrap"], []);
    const timedOut = new ProcessTimeoutException("The sample run took too long.");
    const { text, isPassing } = await runAsync([], [], [true, false], 0, [new ClaimingEnd(new ProcessEnd(1, null), 0, unclosed), new ClaimingEnd(timedOut)]);

    assert.ok(text.includes(PackageTestCheck.formatFailedEnd(0, new ProcessEnd(1, null), unclosed)), text);
    assert.match(text, /The test process was stopped at its limit before any test started in process 2\./u);
    assert.ok(text.includes(timedOut.message), text);
    assert.equal(isPassing, false);
  });

  it("stays failed for such a process though another one's failed test passes when it runs again", async () => {
    const failing = new ClaimingEnd(new ProcessEnd(1, null), 1);
    const args = ["--rerun-failed"];
    const left = await runAsync(args, [], [true, false, false], 0, [new ClaimingEnd(new ProcessEnd(1, null)), failing]);
    const again = await runAsync(args, [], [true, false, false], 0, [new ClaimingEnd(new ProcessEnd(1, null)), failing, new ClaimingEnd(new ProcessEnd(2, null))]);
    const clean = await runAsync(args, [], [true, false, false], 0, [new ClaimingEnd(), failing]);

    assert.match(left.text, /Running the failed package tests once more\.[^]*In the first run: Test process 1 ended with exit code 1 though every test it ran passed, so the package tests failed\./u);
    assert.equal(left.isPassing, false);
    assert.match(again.text, /In the first run: Test process 1 ended with exit code 1 though[^]*When the failed tests ran again: Test process 1 ended with exit code 2 though/u);
    assert.doesNotMatch(clean.text, /though every test it ran passed/u);
    assert.equal(clean.isPassing, true, clean.text);
  });
});
