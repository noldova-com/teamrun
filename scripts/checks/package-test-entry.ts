/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { closeSync, existsSync, openSync, writeFileSync, writeSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { inspect } from "node:util";

import "@noldova/context.core";
import type { DiscoveredTestClass, DiscoveredTestMethod, TestClassResult, TestConsoleReporter, TestRunResult } from "@noldova/context.testing";

import { PackageTestTimes } from "../parts/package-test-times.ts";
import { SizedSpec } from "../parts/sized-spec.ts";
import { SpecPart } from "../parts/spec-part.ts";
import { TestIdentity } from "../totals/test-identity.ts";
import { ModuleLoadException } from "./module-load.exception.ts";
import { PackageTestMethod } from "./package-test-method.ts";
import { PackageTestPrograms } from "./package-test-programs.ts";
import { PackageTestProject } from "./package-test-project.ts";
import type { PackageTestProgress } from "./package-test-progress.ts";

export class PackageTestEntry {
  public static readonly FILTERS_VARIABLE: string = "NOLDOVA_TEST_FILTERS";
  public static readonly RESULT_VARIABLE: string = "NOLDOVA_TEST_RESULT_FILE";
  public static readonly RESULTS_VARIABLE: string = "NOLDOVA_TEST_RESULTS_FILE";
  public static readonly PROGRESS_VARIABLE: string = "NOLDOVA_TEST_PROGRESS_FILE";
  public static readonly UNCLOSED_VARIABLE: string = "NOLDOVA_TEST_UNCLOSED_FILE";
  public static readonly CLAIMS_VARIABLE: string = "NOLDOVA_TEST_CLAIMS";
  public static readonly CLAIMING_VARIABLE: string = "NOLDOVA_TEST_CLAIMING_MILLISECONDS";
  public static readonly ISOLATED_VARIABLE: string = "NOLDOVA_TEST_ISOLATED";
  public static readonly PART_VARIABLE: string = "NOLDOVA_TEST_PART";
  public static readonly TIMES_VARIABLE: string = "NOLDOVA_TEST_TIMES_FILE";
  public static readonly ALONE_VARIABLE: string = "NOLDOVA_TEST_ALONE";
  public static readonly COVERAGE_VARIABLE: string = "NODE_V8_COVERAGE";
  public static readonly BUDGET_VARIABLE: string = "NOLDOVA_TEST_BUDGET";
  public static readonly SKIP_DETAILS_VARIABLE: string = "NOLDOVA_TEST_SKIP_DETAILS";
  public static readonly PROCESS_LISTING_CATEGORY: string = "ProcessListing";
  public static readonly PROCESS_LISTING_TIMEOUT_MILLISECONDS: number = 75_000;
  public static readonly SYSTEM_TOOL_CATEGORY: string = "SystemTool";
  public static readonly SYSTEM_TOOL_TIMEOUT_MILLISECONDS: number = 60_000;
  public static readonly NONE_LEFT: string = "The other test processes had already taken every test file, so this one ran none.\n";

  private static readonly TIMEOUT_MILLISECONDS: number = 30_000;
  private static readonly FILTERS_INVALID: string = `${PackageTestEntry.FILTERS_VARIABLE} must hold a JSON list of filter texts.`;
  private static readonly ISOLATED_INVALID: string = `${PackageTestEntry.ISOLATED_VARIABLE} must hold a JSON list of test files.`;
  private static readonly PAIRS_INVALID: string = "The package test entry takes pairs of a package name and its compiled tests' folder.";
  private static readonly ALONE_UNKNOWN: string = `${PackageTestEntry.ALONE_VARIABLE} must name a test file of a package the entry is given.`;
  private static readonly FAILURE_SEPARATOR: string = "\n";
  private static readonly SHUTDOWN_GRACE_MILLISECONDS: number = 1000;
  private static readonly STANDARD_ERROR: number = 2;
  private static readonly FAILED_EXIT_CODE: number = 1;
  private static readonly LONG_MILLISECONDS: number = 5_000;
  private static readonly PART_INVALID: string = `${PackageTestEntry.PART_VARIABLE} must hold a part and the parts, such as 1/2.`;
  private static readonly CLAIM_FLAGS: string = "wx";
  private static readonly CLAIMED_CODE: string = "EEXIST";

  private readonly commandArguments: readonly string[];
  private readonly environment: NodeJS.ProcessEnv;
  private readonly writeError: (text: string) => void;
  private isStopped: boolean = false;
  private openPrograms: () => readonly string[] = () => [];

  public constructor(commandArguments: readonly string[], environment: NodeJS.ProcessEnv, writeError: (text: string) => void) {
    this.commandArguments = commandArguments;
    this.environment = environment;
    this.writeError = writeError;
  }

  public static formatStopped(unreached: number): string {
    return `A test exceeded its time limit, so the run stopped after it; ${unreached} ${unreached === 1 ? "test" : "tests"} not yet started count as unreached.\n`;
  }

  public static formatUnkept(error: unknown): string {
    return `What the tests left open couldn't be kept for the end of the run: ${error instanceof Error ? error.message : String(error)}\n`;
  }

  public static formatUnclosed(resources: readonly string[], programs: readonly string[] = []): string {
    const opened = programs.map(t => `Still open: ${t}.\n`).join("");
    return resources.length === 0
      ? `The tests finished, but the process didn't exit within ${PackageTestEntry.SHUTDOWN_GRACE_MILLISECONDS} ms and Node names no open resource; a worker thread or a native handle keeps it alive.\n${opened}`
      : `The tests finished, but resources remain open: ${resources.join(", ")}.\n${opened}`;
  }

  public static formatUnloaded(url: string): string {
    return `Node couldn't load ${url} while the test files were being found, so no test started.`;
  }

  private static async discoverNamingAsync<T>(discoverAsync: () => Promise<T>): Promise<T> {
    const hooks = registerHooks({
      load: (url, context, nextLoad) => {
        try {
          return nextLoad(url, context);
        }
        catch (error) {
          throw new ModuleLoadException(PackageTestEntry.formatUnloaded(url), { cause: error });
        }
      }
    });
    try {
      return await discoverAsync();
    }
    finally {
      hooks.deregister();
    }
  }

  private static countMethods(testClasses: readonly DiscoveredTestClass[]): number {
    return testClasses.reduce((total, t) => total + t.methods.length, 0);
  }

  private static exitFlushed(exitCode: number): void {
    process.stdout.write("", () => process.exit(exitCode));
  }

  private static fileOf(testClass: DiscoveredTestClass): string {
    return `${testClass.packageName}/${testClass.filePath}`;
  }

  private static groupByFile(testClasses: readonly DiscoveredTestClass[], times: PackageTestTimes | null): Map<SizedSpec, DiscoveredTestClass[]> {
    const groups = new Map<string, DiscoveredTestClass[]>();
    for (const testClass of testClasses) {
      const file = PackageTestEntry.fileOf(testClass);
      groups.set(file, [...groups.get(file) ?? [], testClass]);
    }
    return new Map([...groups].map(([t, u]) => ({ spec: new SizedSpec(t, times?.secondsOf(t, PackageTestEntry.countMethods(u)) ?? PackageTestEntry.countMethods(u)), group: u }))
      .sort((t, u) => u.spec.size - t.spec.size || t.spec.name.localeCompare(u.spec.name)).map(t => [t.spec, t.group]));
  }

  private static timeoutOf(method: DiscoveredTestMethod): number {
    if (method.categories.includes(PackageTestEntry.PROCESS_LISTING_CATEGORY))
      return PackageTestEntry.PROCESS_LISTING_TIMEOUT_MILLISECONDS;
    return method.categories.includes(PackageTestEntry.SYSTEM_TOOL_CATEGORY) ? PackageTestEntry.SYSTEM_TOOL_TIMEOUT_MILLISECONDS : PackageTestEntry.TIMEOUT_MILLISECONDS;
  }

  private static async discoverAloneAsync(testing: typeof import("@noldova/context.testing"), projects: readonly PackageTestProject[],
    alone: string): Promise<DiscoveredTestClass[]> {
    const project = projects.find(t => alone.startsWith(`${t.name}/`));
    if (Object.isUndefined(project))
      throw new TypeError(PackageTestEntry.ALONE_UNKNOWN);
    const filePath = alone.slice(project.name.length + 1);
    const moduleExports: object = await import(pathToFileURL(path.join(project.folder, filePath)).href);
    return new testing.TestDiscovery().discoverModuleExports(moduleExports, filePath, project.name);
  }

  private static tellLong(group: readonly DiscoveredTestClass[], milliseconds: number): void {
    const first = group[0];
    if (milliseconds >= PackageTestEntry.LONG_MILLISECONDS && !Object.isUndefined(first))
      process.stdout.write(`${PackageTestEntry.fileOf(first)} took ${(milliseconds / 1000).toFixed(1)} s.\n`);
  }

  private static async executeAsync(testing: typeof import("@noldova/context.testing"), testClasses: readonly DiscoveredTestClass[],
    progress: PackageTestProgress): Promise<TestClassResult[]> {
    const results: TestClassResult[] = [];
    for (const testClass of testClasses)
      for (const timeout of new Set(testClass.methods.map(t => PackageTestEntry.timeoutOf(t)))) {
        const methods = testClass.methods.filter(t => PackageTestEntry.timeoutOf(t) === timeout);
        const part = methods.length === testClass.methods.length ? testClass : new testing.DiscoveredTestClass(testClass.packageName, testClass.className,
          testClass.filePath, testClass.testClassConstructor, testClass.skipReason, methods, testClass.categories);
        process.env[PackageTestEntry.BUDGET_VARIABLE] = String(timeout);
        results.push(...await new testing.TestExecutor(timeout).executeAsync([part], progress, new Set(), () => progress.isStopping));
      }
    return results;
  }

  private static claim(folder: string, index: number): boolean {
    try {
      closeSync(openSync(path.join(folder, String(index)), PackageTestEntry.CLAIM_FLAGS));
      return true;
    }
    catch (error) {
      if (error instanceof Error && "code" in error && error.code === PackageTestEntry.CLAIMED_CODE)
        return false;
      throw error;
    }
  }

  public createReporter(testing: typeof import("@noldova/context.testing"), write: (text: string) => void, isInteractive: boolean): TestConsoleReporter {
    return new testing.TestConsoleReporter(write, isInteractive, this.environment[PackageTestEntry.SKIP_DETAILS_VARIABLE] === String(true));
  }

  public async runAsync(): Promise<number> {
    const started = Date.now();
    const testing = await import("@noldova/context.testing");
    const { PackageTestProgress } = await import("./package-test-progress.ts");
    const reporter = this.createReporter(testing, t => process.stdout.write(t), process.stdout.isTTY === true);
    const progress = new PackageTestProgress(reporter, this.environment[PackageTestEntry.PROGRESS_VARIABLE] ?? null);
    const programs = new PackageTestPrograms(() => progress.moment);
    this.openPrograms = () => programs.listOpen();
    const claims = this.environment[PackageTestEntry.CLAIMS_VARIABLE];
    let result: TestRunResult;
    let wanted: number;
    let tests: readonly string[];
    let stoppedClaiming = false;
    let isNoneLeft = false;
    programs.start();
    try {
      const filters = this.readList(PackageTestEntry.FILTERS_VARIABLE, PackageTestEntry.FILTERS_INVALID);
      const projects = this.readProjects();
      const alone = this.environment[PackageTestEntry.ALONE_VARIABLE];
      const discovered = await PackageTestEntry.discoverNamingAsync(async () => Object.isUndefined(alone)
        ? await new testing.TestDiscovery().discoverAsync(projects.map(t => new testing.TestProject(t.name, t.folder)))
        : await PackageTestEntry.discoverAloneAsync(testing, projects, alone));
      const selected = new testing.TestRunner(new testing.TestDiscovery(), new testing.TestExecutor(PackageTestEntry.TIMEOUT_MILLISECONDS)).select(discovered, filters);
      wanted = PackageTestEntry.countMethods(selected);
      tests = discovered.flatMap(t => t.methods.map(u => TestIdentity.of(PackageTestEntry.fileOf(t), [`${t.className}.${u.displayName}`])));
      reporter.start();
      let ran: readonly DiscoveredTestClass[] = selected;
      let classResults: TestClassResult[];
      if (!Object.isUndefined(alone) || Object.isUndefined(claims))
        classResults = await PackageTestEntry.executeAsync(testing, selected, progress);
      else {
        const isolated = new Set(this.readList(PackageTestEntry.ISOLATED_VARIABLE, PackageTestEntry.ISOLATED_INVALID));
        const claiming = Number(this.environment[PackageTestEntry.CLAIMING_VARIABLE]);
        const claimed: DiscoveredTestClass[] = [];
        classResults = [];
        const isIsolated = (group: readonly DiscoveredTestClass[]): boolean => group.some(t => isolated.has(PackageTestEntry.fileOf(t)));
        const times = this.environment[PackageTestEntry.TIMES_VARIABLE];
        const sized = PackageTestEntry.groupByFile(selected, Object.isUndefined(times) ? null : await PackageTestTimes.readAsync(times));
        const part = this.readPart();
        const chosen = part?.select([...sized].filter(([, t]) => !isIsolated(t)).map(([t]) => t), PackageTestTimes.OTHER_CHECKS_SECONDS);
        const groups = [...sized].filter(([t, u]) => Object.isUndefined(chosen) || chosen.includes(t.name) || (part?.isLast === true && isIsolated(u))).map(([, t]) => t);
        wanted = groups.reduce((total, t) => total + PackageTestEntry.countMethods(t), 0);
        for (const [index, group] of groups.entries()) {
          if (progress.isStopping)
            break;
          if (claimed.length > 0 && Date.now() - started >= claiming) {
            stoppedClaiming = groups.some((t, u) => u >= index && !isIsolated(t) && !existsSync(path.join(claims, String(u))));
            break;
          }
          if (isIsolated(group) || !PackageTestEntry.claim(claims, index))
            continue;
          claimed.push(...group);
          const taken = Date.now();
          classResults.push(...await PackageTestEntry.executeAsync(testing, group, progress));
          PackageTestEntry.tellLong(group, Date.now() - taken);
        }
        ran = claimed;
        isNoneLeft = claimed.length === 0 && groups.length > 0;
      }
      result = new testing.TestRunResult(progress.complete(classResults),
        new testing.TestSelection(filters, PackageTestEntry.countMethods(discovered), PackageTestEntry.countMethods(ran)));
    }
    catch (error) {
      reporter.stop();
      this.writeError(`${inspect(error)}\n`);
      return PackageTestEntry.FAILED_EXIT_CODE;
    }
    finally {
      programs.stop();
    }
    this.isStopped = progress.isStopping;
    const unreached = result.selection.selected - result.total;
    reporter.writeSummary(result, result.selection);
    if (isNoneLeft)
      process.stdout.write(PackageTestEntry.NONE_LEFT);
    if (this.isStopped)
      writeSync(PackageTestEntry.STANDARD_ERROR, PackageTestEntry.formatStopped(unreached));

    const methods = result.classResults.flatMap(t => t.methodResults.map(u => new PackageTestMethod(`${t.packageName}/${t.filePath}`, u)));
    const writer = new testing.TestReportWriter();
    const failed = methods.filter(t => t.method.outcome === testing.TestOutcome.Failed)
      .map(t => ({ identity: t.method.displayName, file: t.file, failure: writer.formatMethodLines(t.method, false).slice(1).map(u => u.trim()).join(PackageTestEntry.FAILURE_SEPARATOR) }));
    const skips = methods.filter(t => t.method.outcome === testing.TestOutcome.Skipped)
      .map(t => ({ file: t.file, names: [t.method.displayName], reason: String(t.method.skipReason) }));
    const resultFile = this.environment[PackageTestEntry.RESULT_VARIABLE];
    const inventory = Object.isUndefined(this.environment[PackageTestEntry.ALONE_VARIABLE]) ? { tests } : {};
    if (!Object.isUndefined(resultFile))
      await writeFile(resultFile, JSON.stringify({
        discovered: result.selection.discovered,
        selected: result.selection.selected,
        wanted,
        passed: result.passed,
        failed: result.failed,
        skipped: result.skipped,
        unreached,
        skips,
        files: [...new Set(methods.map(t => t.file))],
        stoppedClaiming,
        ...Object.isNull(this.readPart()) ? {} : { ...inventory, ran: methods.map(t => TestIdentity.of(t.file, [t.method.displayName])) }
      }));
    const resultsFile = this.environment[PackageTestEntry.RESULTS_VARIABLE];
    if (!Object.isUndefined(resultsFile))
      await writeFile(resultsFile, JSON.stringify({ isComplete: !this.isStopped && unreached === 0, failed }));
    return result.failed + unreached === 0 ? 0 : PackageTestEntry.FAILED_EXIT_CODE;
  }

  public end(exitCode: number): void {
    process.exitCode = exitCode;
    if (this.isStopped) {
      PackageTestEntry.exitFlushed(exitCode);
      return;
    }
    setTimeout(() => {
      const unclosed = PackageTestEntry.formatUnclosed(process.getActiveResourcesInfo(), this.openPrograms());
      writeSync(PackageTestEntry.STANDARD_ERROR, unclosed);
      this.keepUnclosed(unclosed);
      PackageTestEntry.exitFlushed(PackageTestEntry.FAILED_EXIT_CODE);
    }, PackageTestEntry.SHUTDOWN_GRACE_MILLISECONDS).unref();
  }

  private keepUnclosed(unclosed: string): void {
    const file = this.environment[PackageTestEntry.UNCLOSED_VARIABLE];
    if (Object.isUndefined(file))
      return;
    try {
      writeFileSync(file, unclosed);
    }
    catch (error) {
      writeSync(PackageTestEntry.STANDARD_ERROR, PackageTestEntry.formatUnkept(error));
    }
  }

  private readList(variable: string, invalid: string): readonly string[] {
    let list: unknown;
    try {
      list = JSON.parse(this.environment[variable] ?? "[]");
    }
    catch (error) {
      throw new TypeError(invalid, { cause: error });
    }
    if (!Array.isArray(list) || list.some(t => !Object.isString(t)))
      throw new TypeError(invalid);
    return list.map(String);
  }

  private readPart(): SpecPart | null {
    const label = this.environment[PackageTestEntry.PART_VARIABLE];
    if (Object.isUndefined(label))
      return null;
    const part = SpecPart.parse(label);
    if (Object.isNull(part))
      throw new TypeError(PackageTestEntry.PART_INVALID);
    return part;
  }

  private readProjects(): readonly PackageTestProject[] {
    if (this.commandArguments.length === 0 || this.commandArguments.length % 2 !== 0)
      throw new TypeError(PackageTestEntry.PAIRS_INVALID);
    const projects: PackageTestProject[] = [];
    for (let index = 0; index < this.commandArguments.length; index += 2)
      projects.push(new PackageTestProject(String(this.commandArguments[index]), String(this.commandArguments[index + 1])));
    return projects;
  }
}

if (import.meta.main) {
  delete process.env[PackageTestEntry.COVERAGE_VARIABLE];
  const entry = new PackageTestEntry(process.argv.slice(2), process.env, t => process.stderr.write(t));
  entry.end(await entry.runAsync());
}
