/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class RunningShell {
  private static readonly COUNTER: RegExp = /\\Process\(((?:powershell|pwsh)(?:#\d+)?)\)\\(ID Process|Elapsed Time|% Processor Time)$/iu;
  private static readonly ID: string = "ID Process";
  private static readonly AGE: string = "Elapsed Time";
  private static readonly PROCESSOR: string = "% Processor Time";

  public readonly name: string;
  public readonly pid: number;
  public readonly seconds: number;
  public readonly processor: number | null;

  public constructor(name: string, pid: number, seconds: number, processor: number | null) {
    this.name = name;
    this.pid = pid;
    this.seconds = seconds;
    this.processor = processor;
  }

  public static listOf(text: string): readonly RunningShell[] {
    const [names, values] = text.split(/\r?\n/u).filter(t => t.startsWith("\"")).map(t => t.slice(1, -1).split("\",\""));
    const counters = new Map<string, Map<string, number>>();
    for (const [index, name] of (names ?? []).entries()) {
      const [, instance, counter] = RunningShell.COUNTER.exec(name) ?? [];
      const raw = values?.[index]?.trim() ?? "";
      const value = Number(raw);
      if (Object.isUndefined(instance) || Object.isUndefined(counter) || raw.length === 0 || !Number.isFinite(value) || value < 0)
        continue;
      const read = counters.get(instance) ?? new Map<string, number>();
      counters.set(instance, read.set(counter, value));
    }
    return [...counters].flatMap(([instance, read]) => {
      const pid = read.get(RunningShell.ID);
      const seconds = read.get(RunningShell.AGE);
      return Object.isUndefined(pid) || Object.isUndefined(seconds) || pid === 0 ? []
        : [new RunningShell(instance.split("#")[0], pid, seconds, read.get(RunningShell.PROCESSOR) ?? null)];
    });
  }
}
