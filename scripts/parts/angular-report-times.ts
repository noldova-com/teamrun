/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

import { JsonFields } from "../totals/json-fields.ts";
import { TotalsException } from "../totals/totals.exception.ts";

export class AngularReportTimes {
  private static readonly REPORT_FILE: string = "angular-blob.json";
  private static readonly REPORT_FOLDER: RegExp = /^angular-blob-(?<target>.+)-\d$/u;
  private static readonly SOURCE_FOLDER: string = "/src/";
  private static readonly SHORTEST_SECONDS: number = 5;
  private static readonly MILLISECONDS_PER_SECOND: number = 1000;

  private readonly targets: Map<string, Map<string, number[]>> = new Map();

  public async addAsync(folder: string, names: readonly string[]): Promise<void> {
    const found = await readdir(folder);
    const missing = names.filter(t => !found.includes(t));
    if (missing.length > 0)
      throw new TotalsException(`The run ${path.basename(folder)} lacks the reports ${missing.join(", ")}.`);
    for (const name of names) {
      const target = AngularReportTimes.REPORT_FOLDER.exec(name)?.groups?.["target"];
      if (Object.isUndefined(target))
        continue;
      const file = path.join(folder, name, AngularReportTimes.REPORT_FILE);
      this.addReport(target, JSON.parse(await readFile(file, "utf8")), file);
    }
  }

  public average(): ReadonlyMap<string, number> {
    const averages = new Map<string, number>();
    const targets = [...this.targets.values()];
    for (const spec of [...new Set(targets.flatMap(t => [...t.keys()]))].sort()) {
      const medians = targets.flatMap(t => {
        const times = t.get(spec);
        return Object.isUndefined(times) ? [] : [AngularReportTimes.median(times)];
      });
      const seconds = medians.reduce((sum, t) => sum + t, 0) / medians.length;
      if (seconds >= AngularReportTimes.SHORTEST_SECONDS)
        averages.set(spec, Math.round(seconds));
    }
    return averages;
  }

  private addReport(target: string, report: unknown, file: string): void {
    if (!Array.isArray(report))
      throw new TotalsException(`${file} is not a blob report.`);
    const values: readonly unknown[] = report;
    const resolve = (t: unknown): unknown => Object.isString(t) ? values[Number(t)] : t;
    const [head] = values;
    const files = Array.isArray(head) ? resolve(head[1]) : undefined;
    if (!Array.isArray(files))
      throw new TotalsException(`${file} lists no spec files.`);
    const specs = this.targets.get(target) ?? new Map<string, number[]>();
    this.targets.set(target, specs);
    for (const item of files) {
      const spec = new JsonFields(resolve(item), file);
      const name = String(resolve(spec.field("filepath"))).replaceAll("\\", "/");
      const duration = JsonFields.read(resolve(spec.field("result")), "duration");
      const start = name.lastIndexOf(AngularReportTimes.SOURCE_FOLDER);
      if (start < 0 || !Object.isNumber(duration))
        continue;
      const relative = name.slice(start + AngularReportTimes.SOURCE_FOLDER.length);
      specs.set(relative, [...specs.get(relative) ?? [], duration / AngularReportTimes.MILLISECONDS_PER_SECOND]);
    }
  }

  private static median(times: readonly number[]): number {
    const sorted = [...times].sort((a, b) => a - b);
    const middle = sorted.slice(Math.floor((sorted.length - 1) / 2), Math.floor(sorted.length / 2) + 1);
    return middle.reduce((sum, t) => sum + t, 0) / middle.length;
  }
}
