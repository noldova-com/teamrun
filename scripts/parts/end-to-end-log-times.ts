/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TotalsException } from "../totals/totals.exception.ts";

export class EndToEndLogTimes {
  private static readonly JOB: RegExp = /End-to-end test \((?<target>[^,)]+)(?:, (?<part>\d+) of (?<parts>\d+))?\)/u;
  private static readonly RAN: RegExp = /(?:✓|ok) +\d+ \S*?e2e[/\\](?<spec>\S+?\.spec\.ts):\d+:\d+ › .*\((?<time>[\d.]+)(?<unit>ms|s|m)\)\s*$/u;
  private static readonly SKIPPED: RegExp = / - +\d+ \S*?e2e[/\\](?<spec>\S+?\.spec\.ts):\d+:\d+ › /u;
  private static readonly UNIT_SECONDS: ReadonlyMap<string, number> = new Map([["ms", 0.001], ["s", 1], ["m", 60]]);
  private static readonly TARGETS: ReadonlyMap<string, string> = new Map([
    ["Linux x64", "linux-x64"],
    ["Linux arm64", "linux-arm64"],
    ["Windows x64", "win32-x64"],
    ["Windows arm64", "win32-arm64"],
    ["macOS x64", "darwin-x64"],
    ["macOS arm64", "darwin-arm64"]
  ]);

  private readonly targets: Map<string, Map<string, Map<string, number>>> = new Map();

  public static targetOf(job: string): string | null {
    const name = EndToEndLogTimes.JOB.exec(job)?.groups?.["target"];
    if (Object.isUndefined(name))
      return null;
    const target = EndToEndLogTimes.TARGETS.get(name);
    if (Object.isUndefined(target))
      throw new TotalsException(`The end-to-end test's times know no target ${name}.`);
    return target;
  }

  public static checkComplete(run: string, jobs: readonly string[]): void {
    const found = new Map([...EndToEndLogTimes.TARGETS.values()].map(t => [t, new Array<string>()]));
    let parts = new Map<string, number>();
    for (const job of jobs) {
      const target = EndToEndLogTimes.targetOf(job);
      if (Object.isNull(target))
        continue;
      const groups = EndToEndLogTimes.JOB.exec(job)?.groups;
      found.get(target)?.push(groups?.["part"] ?? "1");
      parts = parts.set(target, Number(groups?.["parts"] ?? 1));
    }
    for (const [target, numbers] of found) {
      const expected = Array.from({ length: parts.get(target) ?? 1 }, (_, i) => String(i + 1));
      const has = numbers.length === 0 ? "none" : numbers.join(", ");
      if (numbers.toSorted().join() !== expected.join())
        throw new TotalsException(`The run ${run} needs each of ${target}'s end-to-end parts once, ${expected.join(", ")}, and has ${has}.`);
    }
  }

  public add(target: string, run: string, log: string): void {
    let count = 0;
    for (const line of log.split("\n")) {
      const ran = EndToEndLogTimes.RAN.exec(line)?.groups;
      const spec = ran?.["spec"] ?? EndToEndLogTimes.SKIPPED.exec(line)?.groups?.["spec"];
      if (Object.isUndefined(spec))
        continue;
      count++;
      this.addSeconds(target, spec.replaceAll("\\", "/"), run, Number(ran?.["time"] ?? 0) * (EndToEndLogTimes.UNIT_SECONDS.get(ran?.["unit"] ?? "") ?? 0));
    }
    if (count === 0)
      throw new TotalsException(`The run ${run} has a log of ${target} that lists no test.`);
  }

  public format(specs: readonly string[]): string {
    const targets = [...this.targets.keys()].sort();
    const lines = specs.flatMap(spec => {
      const times = targets.flatMap(t => {
        const runs = this.targets.get(t)?.get(spec);
        return Object.isUndefined(runs) ? [] : [`"${t}": ${Math.round(EndToEndLogTimes.median([...runs.values()]))}`];
      });
      return times.length === 0 ? [] : [`  "${spec}": { ${times.join(", ")} }`];
    });
    return `{\n${lines.join(",\n")}\n}\n`;
  }

  private addSeconds(target: string, spec: string, run: string, seconds: number): void {
    const specs = this.targets.get(target) ?? new Map<string, Map<string, number>>();
    this.targets.set(target, specs);
    const runs = specs.get(spec) ?? new Map<string, number>();
    specs.set(spec, runs);
    runs.set(run, (runs.get(run) ?? 0) + seconds);
  }

  private static median(times: readonly number[]): number {
    const sorted = [...times].sort((a, b) => a - b);
    const middle = sorted.slice(Math.floor((sorted.length - 1) / 2), Math.floor(sorted.length / 2) + 1);
    return middle.reduce((sum, t) => sum + t, 0) / middle.length;
  }
}
