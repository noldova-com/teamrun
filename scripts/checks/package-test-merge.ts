/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFile, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import { BuildLayout } from "../packages/build-layout.ts";
import { PackageCatalog } from "../packages/package-catalog.ts";
import { JsonFields } from "../totals/json-fields.ts";
import { RunnerResult } from "../totals/runner-result.ts";
import { RunnerTotals } from "../totals/runner-totals.ts";
import { TotalsException } from "../totals/totals.exception.ts";
import { PackageCoverage } from "./package-coverage.ts";
import { PackageCoverageScope } from "./package-coverage-scope.ts";
import { PackageTestCheck } from "./package-test-check.ts";
import { PackageTestPart } from "./package-test-part.ts";

export class PackageTestMerge {
  private static readonly COVERAGE_SEGMENTS: readonly string[] = ["_build", "merged-coverage"];
  private static readonly SUMMARY_VARIABLE: string = "GITHUB_STEP_SUMMARY";

  private readonly root: string;
  private readonly output: Writable;
  private readonly environment: NodeJS.ProcessEnv;

  public constructor(root: string, output: Writable, environment: NodeJS.ProcessEnv) {
    this.root = root;
    this.output = output;
    this.environment = environment;
  }

  public async runAsync(folder: string, parts: number): Promise<boolean> {
    try {
      return await this.mergeAsync(folder, parts);
    }
    catch (error) {
      if (!(error instanceof TotalsException))
        throw error;
      this.output.write(`${error.message}\n`);
      return false;
    }
  }

  private async mergeAsync(folder: string, parts: number): Promise<boolean> {
    const kept = (await readdir(folder)).toSorted().map(t => new PackageTestPart(path.join(folder, t)));
    const results = await Promise.all(kept.map(async t => await t.readResultAsync()));
    const labels = results.map(t => t.text("part")).toSorted();
    const expected = Array.from({ length: parts }, (_, t) => `${t + 1}/${parts}`);
    if (labels.join() !== expected.join())
      throw new TotalsException(`The package tests ran in the parts ${expected.join(", ")}, but the folder holds ${labels.length === 0 ? "none" : labels.join(", ")}.`);
    const result = PackageTestMerge.add(results);

    const scope = new PackageCoverageScope(new BuildLayout(this.root), await new PackageCatalog(this.root).listPackagesAsync());
    const coverage = path.join(this.root, ...PackageTestMerge.COVERAGE_SEGMENTS);
    await rm(coverage, { recursive: true, force: true });
    await mkdir(coverage, { recursive: true });
    for (const [index, part] of kept.entries())
      await part.restoreCoverageAsync(coverage, `part-${index + 1}`, scope.projects);
    const count = await new PackageCoverage(true).measureAsync(coverage, scope.projects, this.output, scope.leftOut);
    const totals = result.toTotals(PackageTestCheck.RUNNER, PackageTestCheck.TOTALS_TITLE, count, result.files, null);
    this.output.write(`\nTest totals of ${parts} parts\n${totals.formatLine()}`);
    const summary = this.environment[PackageTestMerge.SUMMARY_VARIABLE];
    if (!Object.isUndefined(summary))
      await appendFile(summary, RunnerTotals.formatTable([totals]));
    return totals.report(this.output) && result.failed + result.unreached === 0 && totals.unselected === 0 && count.covered === count.total;
  }

  private static add(results: readonly JsonFields[]): RunnerResult {
    const discovered = new Set(results.map(t => t.count("discovered")));
    if (discovered.size !== 1)
      throw new TotalsException(`The parts discovered different numbers of package tests: ${[...discovered].join(", ")}.`);
    const files = results.flatMap(t => t.texts("files"));
    const repeated = files.filter((t, i) => files.indexOf(t) !== i);
    if (repeated.length > 0)
      throw new TotalsException(`More than one part ran ${[...new Set(repeated)].join(", ")}.`);
    const sum = (name: string): number => results.reduce((total, t) => total + t.count(name), 0);
    const merged = { discovered: [...discovered][0], selected: sum("selected"), passed: sum("passed"), failed: sum("failed"), skipped: sum("skipped"), unreached: sum("unreached"),
      skips: results.flatMap(t => t.list("skips")), files };
    if (merged.selected !== merged.discovered)
      throw new TotalsException(`The parts chose ${merged.selected} of the ${merged.discovered} package tests they discovered.`);
    return new RunnerResult(new JsonFields(merged, "The parts' results"));
  }
}
