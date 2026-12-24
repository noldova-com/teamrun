/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Writable } from "node:stream";

import "@noldova/context.core";

import { AngularSpecs } from "../parts/angular-specs.ts";
import type { SpecPart } from "../parts/spec-part.ts";
import { AngularProject } from "../angular/angular-project.ts";
import type { AngularTestRun } from "../angular/angular-test-run.ts";
import { ProcessException } from "../processes/process.exception.ts";
import { TotalsException } from "../totals/totals.exception.ts";
import { CheckSelection } from "./check-selection.ts";
import type { FlakyRecord } from "./flaky-record.ts";
import { FlakyTest } from "./flaky-test.ts";
import type { ISelectableCheck } from "./interfaces/i-selectable-check.ts";
import type { SlowTests } from "./slow-tests.ts";

export class AngularTestCheck implements ISelectableCheck {
  public static readonly RUNNER: string = "angular";

  private static readonly UNIT: string = "spec files";
  private static readonly TOTALS_TITLE: string = "Angular tests";
  private static readonly NO_REPORT: string = "The Angular tests passed but wrote no report of the spec files they ran.\n";
  private static readonly LOG_HINT: string = `The Angular tests' full output is in ${AngularProject.LOG_FILE}.\n`;

  private readonly project: AngularProject;
  private readonly slow: SlowTests;
  private readonly flaky: FlakyRecord | null;
  private readonly part: SpecPart | null;
  private readonly mergedParts: string | null;

  public readonly title: string = "Angular tests and coverage";

  public constructor(project: AngularProject, slow: SlowTests, flaky: FlakyRecord | null, part: SpecPart | null = null, mergedParts: string | null = null) {
    this.project = project;
    this.slow = slow;
    this.flaky = flaky;
    this.part = part;
    this.mergedParts = mergedParts;
  }

  public async runAsync(output: Writable): Promise<boolean> {
    const isPassing = await this.checkAsync(output);
    if (!isPassing)
      output.write(AngularTestCheck.LOG_HINT);
    return isPassing;
  }

  public async runSelectedAsync(filters: readonly string[], output: Writable): Promise<CheckSelection> {
    try {
      const specs = await this.project.specFilesAsync();
      const selected = specs.filter(t => filters.some(u => t.includes(u)));
      if (selected.length === 0)
        return new CheckSelection(true, AngularTestCheck.UNIT, specs.length, 0);
      const isPassing = await this.checkAsync(output, selected);
      if (!isPassing)
        output.write(AngularTestCheck.LOG_HINT);
      return new CheckSelection(isPassing, AngularTestCheck.UNIT, specs.length, selected.length);
    }
    catch (error) {
      if (!(error instanceof ProcessException))
        throw error;
      output.write(`${error.message}\n${AngularTestCheck.LOG_HINT}`);
      return new CheckSelection(false, AngularTestCheck.UNIT, 0, 0);
    }
  }

  private static formatEnded(exitCode: number | null): string {
    return Object.isNull(exitCode)
      ? "The Angular tests were ended by a signal and wrote no report.\n"
      : `The Angular tests ended with exit code ${exitCode} and wrote no report.\n`;
  }

  private async totalAsync(run: AngularTestRun, expected: readonly string[], shard: string | null, isRecorded: boolean, output: Writable): Promise<boolean> {
    if (Object.isNull(run.result)) {
      output.write(run.isSuccessful ? AngularTestCheck.NO_REPORT : AngularTestCheck.formatEnded(run.exitCode));
      return false;
    }
    const totals = run.result.toTotals(AngularTestCheck.RUNNER, AngularTestCheck.TOTALS_TITLE, Object.isNull(shard) ? run.coverage : null, expected, shard);
    return (isRecorded ? await totals.recordAsync(this.project.root, output) : totals.report(output)) && run.isSuccessful;
  }

  private async checkAsync(output: Writable, include: readonly string[] = []): Promise<boolean> {
    try {
      if (!Object.isNull(this.mergedParts)) {
        const merged = await this.project.mergeAsync(this.mergedParts, output);
        await this.slow.reportAsync(merged.slow, output);
        return await this.totalAsync(merged, await this.project.specFilesAsync(), null, true, output);
      }
      await this.project.prepareAsync(output);
      if (!Object.isNull(this.part)) {
        const specs = await this.project.partSpecsAsync(this.part);
        output.write(`Running part ${this.part.label} of the Angular tests: ${specs.files.length} spec files, about ${Math.round(specs.seconds)} s of tests by ${AngularSpecs.TIMES_FILE}, ${specs.untimed.length} of them by their size.\n`);
        return await this.totalAsync(await this.project.testPartAsync(specs.files, output), specs.files, this.part.label, true, output);
      }
      const run = await this.project.testAsync(include, !Object.isNull(this.flaky), output);
      await this.flaky?.addAsync(run.retried.map(t => new FlakyTest(AngularTestCheck.TOTALS_TITLE, t.file, t.name, t.failure)), output);
      await this.slow.reportAsync(run.slow, output);
      return await this.totalAsync(run, include.length === 0 ? await this.project.specFilesAsync() : include, null, include.length === 0, output);
    }
    catch (error) {
      if (!(error instanceof ProcessException || error instanceof TotalsException))
        throw error;
      output.write(`${error.message}\n`);
      return false;
    }
  }
}
