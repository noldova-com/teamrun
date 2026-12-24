/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ICoverageCount } from "../totals/interfaces/i-coverage-count.ts";
import type { RunnerResult } from "../totals/runner-result.ts";
import type { RetriedTest } from "./retried-test.ts";
import type { SlowTest } from "./slow-test.ts";

export class AngularTestRun {
  public readonly exitCode: number | null;
  public readonly result: RunnerResult | null;
  public readonly coverage: ICoverageCount | null;
  public readonly retried: readonly RetriedTest[];
  public readonly slow: readonly SlowTest[];

  public constructor(exitCode: number | null, result: RunnerResult | null, coverage: ICoverageCount | null, retried: readonly RetriedTest[],
    slow: readonly SlowTest[]) {
    this.exitCode = exitCode;
    this.result = result;
    this.coverage = coverage;
    this.retried = retried;
    this.slow = slow;
  }

  public get isSuccessful(): boolean {
    return this.exitCode === 0;
  }
}
