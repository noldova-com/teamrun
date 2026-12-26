/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import { BuildLayout } from "../packages/build-layout.ts";
import type { PackageBuild } from "../packages/package-build.ts";
import { PackageCatalog } from "../packages/package-catalog.ts";
import { PackageException } from "../packages/package.exception.ts";
import { PackageTestTimes } from "../parts/package-test-times.ts";
import type { SpecPart } from "../parts/spec-part.ts";
import type { ProcessEnd } from "../processes/process-end.ts";
import type { ProcessRunner } from "../processes/process-runner.ts";
import { ProcessTimeoutException } from "../processes/process-timeout.exception.ts";
import { ProcessException } from "../processes/process.exception.ts";
import { CheckedOutCode } from "../repository/checked-out-code.ts";
import { Git } from "../repository/git.ts";
import type { TestOptions } from "../test-options.ts";
import { JsonFields } from "../totals/json-fields.ts";
import { RunnerResult } from "../totals/runner-result.ts";
import { TotalsException } from "../totals/totals.exception.ts";
import { CheckSelection } from "./check-selection.ts";
import { FailedTest } from "./failed-test.ts";
import type { FlakyRecord } from "./flaky-record.ts";
import { FlakyTest } from "./flaky-test.ts";
import type { ISelectableCheck } from "./interfaces/i-selectable-check.ts";
import { PackageCoverage } from "./package-coverage.ts";
import { PackageCoverageScope } from "./package-coverage-scope.ts";
import { PackageTestEntry } from "./package-test-entry.ts";
import { PackageTestPart } from "./package-test-part.ts";
import { PowershellWatch } from "./powershell-watch.ts";
import { ShardProgress } from "./shard-progress.ts";
import { ShardResults } from "./shard-results.ts";

export class PackageTestCheck implements ISelectableCheck {
  public static readonly RUNNER: string = "package";
  public static readonly TOTALS_TITLE: string = "Package tests";

  private static readonly ENTRY_SEGMENTS: readonly string[] = ["scripts", "checks", "package-test-entry.ts"];
  private static readonly COVERAGE_SEGMENTS: readonly string[] = ["_build", "coverage"];
  private static readonly SOURCE_MAPS_OPTION: string = "--enable-source-maps";
  private static readonly RUN_LIMIT_MILLISECONDS: number = 600_000;
  private static readonly CLAIMING_MILLISECONDS: number = PackageTestCheck.RUN_LIMIT_MILLISECONDS / 5;
  private static readonly STOPPED_CLAIMING_FIELD: string = "stoppedClaiming";
  private static readonly RESULT_SEGMENTS: readonly string[] = ["_build", "test-result.json"];
  private static readonly RERUN_RESULT_SEGMENTS: readonly string[] = ["_build", "test-rerun-result.json"];
  private static readonly PROGRESS_SEGMENTS: readonly string[] = ["_build", "test-progress.txt"];
  private static readonly UNCLOSED_SEGMENTS: readonly string[] = ["_build", "test-unclosed.txt"];
  private static readonly CLAIMS_SEGMENTS: readonly string[] = ["_build", "test-claims"];
  private static readonly SHARDS_VARIABLE: string = "NOLDOVA_TEST_SHARDS";
  private static readonly SHARD_LIMIT: number = 4;
  private static readonly SOURCE_EXTENSION: RegExp = /\.ts$/u;
  private static readonly COMPILED_EXTENSION: string = ".js";
  private static readonly RESULTS_SEGMENTS: readonly string[] = ["_build", "package-test-results.json"];
  private static readonly FIRST_RUN: string = "In the first run: ";
  private static readonly RERUN: string = "When the failed tests ran again: ";
  private static readonly RERUNNING: string = "Running the failed package tests once more.\n";
  private static readonly RESULTS_ENCODING: BufferEncoding = "utf8";
  private static readonly UNIT: string = "package tests";
  private static readonly ALL_TESTS: readonly string[] = [];
  private static readonly NO_TESTS: string = "No package has tests.\n";
  private static readonly NONE_DISCOVERED: string = "Packages have test output, but the test framework discovered no test in it.\n";
  private static readonly TIMED_OUT: string = "The package test run was stopped at its limit; a test that blocks the process without awaiting is never timed out by the test runner.\n";

  private readonly root: string;
  private readonly build: PackageBuild;
  private readonly runner: ProcessRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly flaky: FlakyRecord | null;
  private readonly skipsTestDetails: boolean;
  private readonly coverage: PackageCoverage;
  private readonly watch: PowershellWatch | null;
  private readonly part: SpecPart | null;
  private readonly failedEnds: string[] = [];
  private runLabel: string = String.empty;
  private started: number = 0;

  public readonly title: string = "Package tests and coverage";

  public constructor(root: string, build: PackageBuild, runner: ProcessRunner, environment: NodeJS.ProcessEnv, flaky: FlakyRecord | null, options: TestOptions) {
    this.root = root;
    this.build = build;
    this.runner = runner;
    this.environment = environment;
    this.flaky = flaky;
    this.skipsTestDetails = options.skipsTestDetails;
    this.coverage = new PackageCoverage(options.skipsCoverageDetails);
    this.part = options.packagePart;
    this.watch = PowershellWatch.createHosted(process.platform, environment);
  }

  public async runAsync(output: Writable): Promise<boolean> {
    return (await this.checkAsync(output, PackageTestCheck.ALL_TESTS)).isPassing;
  }

  public runSelectedAsync(filters: readonly string[], output: Writable): Promise<CheckSelection> {
    return this.checkAsync(output, filters);
  }

  public static formatEnded(end: ProcessEnd, place: string): string {
    return `The test process ended ${end.describe()} before writing its result, ${place}.
`;
  }

  public static formatFailedEnd(index: number, end: ProcessEnd, reason: string | null): string {
    return `Test process ${index + 1} ended ${end.describe()} though every test it ran passed, so the package tests failed. ${reason ?? "It left no reason; its own lines above may name one.\n"}`;
  }

  public static formatRan(index: number, milliseconds: number): string {
    return `Test process ${index + 1} ran for ${(milliseconds / 1000).toFixed(1)} s.
`;
  }

  public static formatStopped(place: string): string {
    return `The test process was stopped at its limit ${place}.
`;
  }

  public static formatPlace(progress: ShardProgress | null): string {
    if (Object.isNull(progress))
      return "before any test started";
    return progress.isRunning ? `while ${progress.test} was running` : `after ${progress.test} ended`;
  }

  private async checkAsync(output: Writable, filters: readonly string[]): Promise<CheckSelection> {
    const isFiltered = filters.length > 0;
    this.failedEnds.length = 0;
    this.runLabel = String.empty;
    try {
      const code = Object.isNull(this.part) ? null : await CheckedOutCode.readAsync(this.root, new Git(this.root, this.runner));
      if (!await this.build.compileTestsReportedAsync(output))
        return new CheckSelection(false, PackageTestCheck.UNIT, 0, 0);
      const layout = new BuildLayout(this.root);
      const packages = await new PackageCatalog(this.root).listPackagesAsync();
      const tested = packages.filter(t => existsSync(layout.locateTestOutput(t)));
      if (tested.length === 0) {
        output.write(PackageTestCheck.NO_TESTS);
        return new CheckSelection(true, PackageTestCheck.UNIT, 0, 0);
      }

      const coverage = path.join(this.root, ...PackageTestCheck.COVERAGE_SEGMENTS);
      const resultFile = path.join(this.root, ...PackageTestCheck.RESULT_SEGMENTS);
      const tests = tested.flatMap(t => [t.name, layout.locateCompiledTests(t)]);
      const isolated = tested.flatMap(t => t.isolatedTests.map(u => `${t.name}/${u.replace(PackageTestCheck.SOURCE_EXTENSION, PackageTestCheck.COMPILED_EXTENSION)}`));
      await mkdir(path.dirname(resultFile), { recursive: true });
      await rm(resultFile, { force: true });
      let environment: NodeJS.ProcessEnv = { ...this.environment, [PackageTestEntry.FILTERS_VARIABLE]: JSON.stringify(filters), [PackageTestEntry.RESULT_VARIABLE]: resultFile,
        [PackageTestEntry.SKIP_DETAILS_VARIABLE]: String(this.skipsTestDetails), [PackageTestEntry.ISOLATED_VARIABLE]: JSON.stringify(isolated),
        [PackageTestEntry.TIMES_VARIABLE]: path.join(this.root, ...PackageTestTimes.FILE_SEGMENTS), ...Object.isNull(this.part) ? {} : { [PackageTestEntry.PART_VARIABLE]: this.part.label } };
      if (!isFiltered) {
        await rm(coverage, { recursive: true, force: true });
        await mkdir(coverage, { recursive: true });
        environment = { ...environment, [PackageTestEntry.COVERAGE_VARIABLE]: coverage };
      }
      const commandArguments = [PackageTestCheck.SOURCE_MAPS_OPTION, path.join(this.root, ...PackageTestCheck.ENTRY_SEGMENTS), ...tests];
      const testsPassed = Object.isNull(this.flaky) || isFiltered
        ? await this.runEntryAsync(commandArguments, environment, isolated, output)
        : await this.runRerunningFailedAsync(commandArguments, environment, isolated, this.flaky, output);
      const result = await RunnerResult.readAsync(this.root, resultFile);
      if (isFiltered) {
        if (result.discovered === 0)
          output.write(PackageTestCheck.NONE_DISCOVERED);
        return new CheckSelection(testsPassed && result.discovered > 0, PackageTestCheck.UNIT, result.discovered, result.selected);
      }
      const scope = new PackageCoverageScope(layout, packages);
      if (!Object.isNull(this.part) && !Object.isNull(code)) {
        await this.coverage.checkReportsAsync(coverage, scope.projects, output);
        await new PackageTestPart(path.join(this.root, ...PackageTestPart.FOLDER_SEGMENTS)).writeAsync(this.part, code, resultFile, coverage, scope.projects);
        const recorded = await result.toTotals(PackageTestCheck.RUNNER, PackageTestCheck.TOTALS_TITLE, null, result.files, this.part.label).recordAsync(this.root, output);
        return new CheckSelection(testsPassed && recorded, PackageTestCheck.UNIT, 0, 0);
      }
      const count = await this.coverage.measureAsync(coverage, scope.projects, output, scope.leftOut);
      const isExcluding = scope.refusesExclusions(output);
      const recorded = await result.toTotals(PackageTestCheck.RUNNER, PackageTestCheck.TOTALS_TITLE, count, result.files, null).recordAsync(this.root, output);
      return new CheckSelection(testsPassed && count.covered === count.total && !isExcluding && recorded, PackageTestCheck.UNIT, 0, 0);
    }
    catch (error) {
      if (!(error instanceof PackageException || error instanceof ProcessException || error instanceof TotalsException))
        throw error;
      output.write(`${error.message}\n`);
      if (error instanceof ProcessTimeoutException)
        output.write(PackageTestCheck.TIMED_OUT);
      return new CheckSelection(false, PackageTestCheck.UNIT, 0, 0);
    }
  }

  private async runRerunningFailedAsync(commandArguments: readonly string[], environment: NodeJS.ProcessEnv, isolated: readonly string[], flaky: FlakyRecord,
    output: Writable): Promise<boolean> {
    const results = path.join(this.root, ...PackageTestCheck.RESULTS_SEGMENTS);
    const recording = { ...environment, [PackageTestEntry.RESULTS_VARIABLE]: results };
    await rm(results, { force: true });
    if (await this.runEntryAsync(commandArguments, recording, isolated, output))
      return true;
    const first = await this.readResultsAsync(results);
    if (Object.isNull(first) || !first.isComplete || first.failed.length === 0)
      return false;
    output.write(PackageTestCheck.RERUNNING);
    this.failedEnds.splice(0, this.failedEnds.length, ...this.failedEnds.map(t => `${PackageTestCheck.FIRST_RUN}${t}`));
    this.runLabel = PackageTestCheck.RERUN;
    await rm(results, { force: true });
    const rerunResult = path.join(this.root, ...PackageTestCheck.RERUN_RESULT_SEGMENTS);
    const rerun = { ...recording, [PackageTestEntry.FILTERS_VARIABLE]: JSON.stringify(first.failed.map(t => t.identity)), [PackageTestEntry.RESULT_VARIABLE]: rerunResult };
    const isPassing = await this.runEntryAsync(commandArguments, rerun, isolated, output);
    const second = await this.readResultsAsync(results);
    if (Object.isNull(second) || !second.isComplete)
      return false;
    const failedAgain = new Set(second.failed.map(t => t.identity));
    await flaky.addAsync(first.failed.filter(t => !failedAgain.has(t.identity)).map(t => new FlakyTest(PackageTestCheck.TOTALS_TITLE, t.file, t.identity, t.failure)), output);
    return isPassing && failedAgain.size === 0 && this.failedEnds.length === 0;
  }

  private static formatShards(count: number, isolated: number): string {
    const taking = `taking the next test file for up to ${PackageTestCheck.CLAIMING_MILLISECONDS / 1000} s before a new process goes on`;
    const shards = count === 1 ? `Running the package tests in one process at a time, ${taking}` : `Running the package tests in ${count} processes at a time, each ${taking}`;
    if (isolated === 0)
      return `${shards}.\n`;
    return `${shards}, after taking turns at ${isolated === 1 ? "1 test file that runs" : `${isolated} test files that run`} alone, each in a process of its own.\n`;
  }

  private static shardFile(file: string, index: number): string {
    const { dir, name, ext } = path.parse(file);
    return path.join(dir, `${name}-${index + 1}${ext}`);
  }

  private static async readShardsAsync(files: readonly string[]): Promise<JsonFields[] | null> {
    const shards: JsonFields[] = [];
    for (const file of files) {
      let shard: unknown;
      try {
        shard = JSON.parse(await readFile(file, PackageTestCheck.RESULTS_ENCODING));
      }
      catch {
        return null;
      }
      if (!Object.isObject(shard) || Array.isArray(shard))
        return null;
      shards.push(new JsonFields(shard, file));
    }
    return shards;
  }

  private static listOf(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
  }

  private static async mergeResultAsync(files: readonly string[], target: string): Promise<void> {
    const shards = await PackageTestCheck.readShardsAsync(files);
    if (Object.isNull(shards))
      return;
    const sum = (field: string): number => shards.reduce((total, t) => total + Number(t.field(field)), 0);
    const list = (field: string): unknown[] => shards.flatMap(t => PackageTestCheck.listOf(t.field(field)));
    const inventory = shards.map(t => t.field("tests")).find(t => Array.isArray(t));
    const wanted = Math.max(...shards.map(t => Number(t.field("wanted"))));
    await writeFile(target, JSON.stringify({
      discovered: Math.max(...shards.map(t => Number(t.field("discovered")))),
      selected: wanted,
      passed: sum("passed"),
      failed: sum("failed"),
      skipped: sum("skipped"),
      unreached: wanted - sum("passed") - sum("failed") - sum("skipped"),
      skips: list("skips"),
      files: [...new Set(list("files"))],
      ...Object.isUndefined(inventory) ? {} : { tests: inventory, ran: list("ran") }
    }));
  }

  private static async mergeResultsAsync(files: readonly string[], target: string, isEveryTestRun: boolean): Promise<void> {
    const shards = await PackageTestCheck.readShardsAsync(files);
    if (Object.isNull(shards))
      return;
    await writeFile(target, JSON.stringify({
      isComplete: isEveryTestRun && shards.every(t => t.field("isComplete") === true),
      failed: shards.flatMap(t => PackageTestCheck.listOf(t.field("failed")))
    }));
  }

  private countShards(): number {
    const chosen = Number(this.environment[PackageTestCheck.SHARDS_VARIABLE]);
    return Number.isInteger(chosen) && chosen > 0 ? chosen : Math.min(PackageTestCheck.SHARD_LIMIT, availableParallelism());
  }

  private async runEntryAsync(commandArguments: readonly string[], environment: NodeJS.ProcessEnv, isolated: readonly string[], output: Writable): Promise<boolean> {
    const resultFile = environment[PackageTestEntry.RESULT_VARIABLE];
    const resultsFile = environment[PackageTestEntry.RESULTS_VARIABLE];
    const claims = path.join(this.root, ...PackageTestCheck.CLAIMS_SEGMENTS);
    const count = this.countShards();
    await rm(claims, { recursive: true, force: true });
    await mkdir(claims, { recursive: true });
    if (!Object.isUndefined(resultFile))
      await rm(resultFile, { force: true });
    this.started = 0;
    const alone = Object.isNull(this.part) || this.part.isLast ? [...isolated] : [];
    output.write(PackageTestCheck.formatShards(count, alone.length));
    const pool = { ...environment, [PackageTestEntry.CLAIMS_VARIABLE]: claims, [PackageTestEntry.CLAIMING_VARIABLE]: String(PackageTestCheck.CLAIMING_MILLISECONDS) };
    const runLanesAsync = (): Promise<PromiseSettledResult<boolean>[]> =>
      Promise.allSettled(Array.from({ length: count }, () => this.runLaneAsync(alone, commandArguments, environment, pool, output)));
    const ends = await (Object.isNull(this.watch) ? runLanesAsync() : this.watch.watchAsync(runLanesAsync, output));
    for (const failed of this.failedEnds)
      output.write(failed);
    for (const end of ends)
      if (end.status === "rejected")
        throw end.reason;
    const shards = Array.from({ length: this.started }, (_, t) => t);
    if (!Object.isUndefined(resultFile))
      await PackageTestCheck.mergeResultAsync(shards.map(t => PackageTestCheck.shardFile(resultFile, t)), resultFile);
    if (!Object.isUndefined(resultsFile) && !Object.isUndefined(resultFile) && existsSync(resultFile))
      await PackageTestCheck.mergeResultsAsync(shards.map(t => PackageTestCheck.shardFile(resultsFile, t)), resultsFile, (await RunnerResult.readAsync(this.root, resultFile)).unreached === 0);
    return ends.every(t => t.status === "fulfilled" && t.value);
  }

  private async runLaneAsync(alone: string[], commandArguments: readonly string[], environment: NodeJS.ProcessEnv, pool: NodeJS.ProcessEnv,
    output: Writable): Promise<boolean> {
    let isPassing = true;
    for (let next = alone.shift(); !Object.isUndefined(next); next = alone.shift())
      isPassing = await this.runShardAsync(this.started++, commandArguments, { ...environment, [PackageTestEntry.ALONE_VARIABLE]: next }, output) && isPassing;
    for (;;) {
      const index = this.started++;
      isPassing = await this.runShardAsync(index, commandArguments, pool, output) && isPassing;
      if (!await PackageTestCheck.stoppedClaimingAsync(pool[PackageTestEntry.RESULT_VARIABLE], index))
        return isPassing;
    }
  }

  private static async stoppedClaimingAsync(resultFile: string | undefined, index: number): Promise<boolean> {
    const shards = Object.isUndefined(resultFile) ? null : await PackageTestCheck.readShardsAsync([PackageTestCheck.shardFile(resultFile, index)]);
    return shards?.[0]?.field(PackageTestCheck.STOPPED_CLAIMING_FIELD) === true;
  }

  private async runShardAsync(index: number, commandArguments: readonly string[], environment: NodeJS.ProcessEnv, output: Writable): Promise<boolean> {
    const progressFile = PackageTestCheck.shardFile(path.join(this.root, ...PackageTestCheck.PROGRESS_SEGMENTS), index);
    const unclosedFile = PackageTestCheck.shardFile(path.join(this.root, ...PackageTestCheck.UNCLOSED_SEGMENTS), index);
    const shardEnvironment: NodeJS.ProcessEnv = { ...environment, [PackageTestEntry.PROGRESS_VARIABLE]: progressFile, [PackageTestEntry.UNCLOSED_VARIABLE]: unclosedFile };
    for (const variable of [PackageTestEntry.RESULT_VARIABLE, PackageTestEntry.RESULTS_VARIABLE]) {
      const file = environment[variable];
      if (!Object.isUndefined(file))
        shardEnvironment[variable] = PackageTestCheck.shardFile(file, index);
    }
    for (const file of [progressFile, unclosedFile, shardEnvironment[PackageTestEntry.RESULT_VARIABLE], shardEnvironment[PackageTestEntry.RESULTS_VARIABLE]])
      if (!Object.isUndefined(file))
        await rm(file, { force: true });
    const place = async (): Promise<string> => `${PackageTestCheck.formatPlace(await PackageTestCheck.readProgressAsync(progressFile))} in process ${index + 1}`;
    let end: ProcessEnd;
    const started = Date.now();
    try {
      end = await this.runner.runToEndAsync(process.execPath, commandArguments, this.root, shardEnvironment, PackageTestCheck.RUN_LIMIT_MILLISECONDS);
    }
    catch (error) {
      if (error instanceof ProcessTimeoutException)
        output.write(PackageTestCheck.formatStopped(await place()));
      throw error;
    }
    finally {
      output.write(PackageTestCheck.formatRan(index, Date.now() - started));
    }
    const resultFile = shardEnvironment[PackageTestEntry.RESULT_VARIABLE];
    if (!Object.isUndefined(resultFile) && !existsSync(resultFile))
      output.write(PackageTestCheck.formatEnded(end, await place()));
    else if (!end.isSuccessful && !Object.isUndefined(resultFile) && await PackageTestCheck.passedEveryTestAsync(resultFile))
      this.failedEnds.push(`${this.runLabel}${PackageTestCheck.formatFailedEnd(index, end, await PackageTestCheck.readUnclosedAsync(unclosedFile))}`);
    return end.isSuccessful;
  }

  private static async passedEveryTestAsync(resultFile: string): Promise<boolean> {
    const shards = await PackageTestCheck.readShardsAsync([resultFile]);
    return shards?.every(t => t.field("failed") === 0 && t.field("unreached") === 0) === true;
  }

  private static async readUnclosedAsync(file: string): Promise<string | null> {
    try {
      return await readFile(file, PackageTestCheck.RESULTS_ENCODING);
    }
    catch {
      return null;
    }
  }

  private static async readProgressAsync(file: string): Promise<ShardProgress | null> {
    let progress: unknown;
    try {
      progress = JSON.parse(await readFile(file, PackageTestCheck.RESULTS_ENCODING));
    }
    catch {
      return null;
    }
    const test = JsonFields.read(progress, "test");
    const isRunning = JsonFields.read(progress, "isRunning");
    return Object.isString(test) && Object.isBoolean(isRunning) ? new ShardProgress(test, isRunning) : null;
  }

  private async readResultsAsync(file: string): Promise<ShardResults | null> {
    let results: unknown;
    try {
      results = JSON.parse(await readFile(file, PackageTestCheck.RESULTS_ENCODING));
    }
    catch {
      return null;
    }
    const isComplete = JsonFields.read(results, "isComplete");
    const failed = JsonFields.read(results, "failed");
    if (!Object.isBoolean(isComplete) || !Array.isArray(failed) || failed.some(t => ["identity", "file", "failure"].some(u => !Object.isString(JsonFields.read(t, u)))))
      return null;
    return new ShardResults(isComplete, failed.map(t => new FailedTest(String(JsonFields.read(t, "identity")), String(JsonFields.read(t, "file")), String(JsonFields.read(t, "failure")))));
  }
}
