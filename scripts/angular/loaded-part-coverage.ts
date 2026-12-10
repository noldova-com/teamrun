/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { JsonFields } from "../totals/json-fields.ts";
import type { IMergedRun } from "./interfaces/i-merged-run.ts";

export class LoadedPartCoverage {
  private static readonly STATEMENT_HITS: string = "s";

  public onInit(vitest: IMergedRun): void {
    const dropped = LoadedPartCoverage.keepLoaded(vitest.state.blobs.coverages);
    vitest.logger.log(`The merged coverage leaves out ${dropped} of the parts' entries for files that part never loaded and another part did.`);
  }

  public static keepLoaded(coverages: readonly unknown[]): number {
    const files = new Set(coverages.flatMap(t => Object.keys(JsonFields.record(t))));
    let dropped = 0;
    for (const file of files) {
      const loaded = coverages.filter(t => LoadedPartCoverage.isLoaded(JsonFields.read(t, file)));
      if (loaded.length === 0)
        continue;
      for (const coverage of coverages) {
        if (loaded.includes(coverage) || !Object.isObject(coverage) || !Reflect.has(coverage, file))
          continue;
        Reflect.deleteProperty(coverage, file);
        dropped++;
      }
    }
    return dropped;
  }

  private static isLoaded(file: unknown): boolean {
    return Object.values(JsonFields.record(JsonFields.read(file, LoadedPartCoverage.STATEMENT_HITS))).some(t => Object.isNumber(t) && t > 0);
  }
}
