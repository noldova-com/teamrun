/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class WatchText {
  private static readonly THREAD: RegExp = /^[.#\s]*(\d+)\s+Id: [0-9a-f]+\.[0-9a-f]+ /u;
  private static readonly FRAME: RegExp = /^[0-9a-f]{2,3} [0-9a-f`]{17} [0-9a-f`]{17}\s+(.+)$/u;
  private static readonly CALL: RegExp = /^[\w.]+(?:![\w:~<>,`'$@?*&=.-]+)?(?:\+0x[0-9a-f]+)?$/u;
  private static readonly MANAGED_THREAD: RegExp = /^OS Thread Id: 0x[0-9a-f]+ \((\d+)\)$/u;
  private static readonly MANAGED_FRAME: RegExp = /^[0-9a-f]{16} [0-9a-f]{16} (?:\[[^\]]*\] )?([\w.`+<>,]+)\(/u;
  private static readonly MODULE: RegExp = /^([0-9a-f]{8})`([0-9a-f]{8}) ([0-9a-f]{8})`([0-9a-f]{8})\s+([\w.]+)\s.*?\b([0-9A-F]{8})\b/u;
  private static readonly COUNTER: RegExp = /\\Process\(([\w .+-]+?)(?:#\d+)?\)\\(% Processor Time|IO Data Bytes\/sec)$/u;
  private static readonly EVENT: RegExp = /^\s*Event ID: (\d+)\s*$/mu;
  private static readonly DATE: RegExp = /^\s*Date: ([0-9T:.-]+Z?)\s*$/mu;
  private static readonly UNNAMED: string = "(code without a name)";
  private static readonly LEFT_OUT: readonly string[] = ["_Total", "Idle", "cdb", "typeperf", "wevtutil"];
  private static readonly PROCESSOR: string = "% Processor Time";
  private static readonly SCAN_STARTED: string = "1000";
  private static readonly DEFENDER: string = "MsMpEng";
  private static readonly TOP: number = 5;
  private static readonly LINES: number = 500;
  private static readonly MEGABYTE: number = 1024 * 1024;

  public static stacksOf(text: string): readonly string[] {
    const lines: string[] = [];
    const modules: string[] = [];
    for (const line of text.split(/\r?\n/u)) {
      const thread = WatchText.THREAD.exec(line)?.[1];
      const managed = WatchText.MANAGED_THREAD.exec(line)?.[1];
      const frame = WatchText.FRAME.exec(line)?.[1]?.trim();
      const call = WatchText.MANAGED_FRAME.exec(line)?.[1];
      if (!Object.isUndefined(thread))
        lines.push(`Thread ${thread}`);
      else if (!Object.isUndefined(managed))
        lines.push(`Thread ${managed}, PowerShell's own code`);
      else if (!Object.isUndefined(frame))
        lines.push(`  ${WatchText.CALL.test(frame) && !frame.startsWith("0x") ? frame : WatchText.UNNAMED}`);
      else if (!Object.isUndefined(call))
        lines.push(`  ${call}`);
      else
        modules.push(...WatchText.moduleOf(line));
    }
    const used = new Set(lines.map(t => /^ {2}([\w.]+)/u.exec(t)?.[1]));
    return [...lines, ...modules.filter(t => used.has(t.split(" ")[1]))].slice(0, WatchText.LINES);
  }

  public static loadOf(text: string): readonly string[] {
    const [names, values] = text.split(/\r?\n/u).filter(t => t.startsWith("\"")).map(t => t.slice(1, -1).split("\",\""));
    if (Object.isUndefined(names) || Object.isUndefined(values))
      return ["The processes' load couldn't be read."];
    const processor = new Map<string, number>();
    const disk = new Map<string, number>();
    for (const [index, name] of names.entries()) {
      const [, process, counter] = WatchText.COUNTER.exec(name) ?? [];
      const value = Number(values[index]);
      if (Object.isUndefined(process) || WatchText.LEFT_OUT.includes(process) || !Number.isFinite(value))
        continue;
      const sums = counter === WatchText.PROCESSOR ? processor : disk;
      sums.set(process, (sums.get(process) ?? 0) + value);
    }
    return [
      `Most processor, 100% is one core: ${WatchText.topOf(processor, t => `${t.toFixed(0)}%`)}`,
      `Most read and written: ${WatchText.topOf(disk, t => `${(t / WatchText.MEGABYTE).toFixed(1)} MB/s`)}`,
      `Defender's own process: ${(processor.get(WatchText.DEFENDER) ?? 0).toFixed(0)}%, ${((disk.get(WatchText.DEFENDER) ?? 0) / WatchText.MEGABYTE).toFixed(1)} MB/s`
    ];
  }

  public static scanOf(text: string): string {
    const id = WatchText.EVENT.exec(text)?.[1];
    const date = WatchText.DATE.exec(text)?.[1];
    if (Object.isUndefined(id) || Object.isUndefined(date))
      return "Defender's log names no scan.";
    return id === WatchText.SCAN_STARTED ? `Defender is scanning since ${date}.` : `Defender isn't scanning; its last scan ended at ${date}.`;
  }

  private static moduleOf(line: string): readonly string[] {
    const [, startHigh, startLow, endHigh, endLow, name, stamp] = WatchText.MODULE.exec(line) ?? [];
    if (Object.isUndefined(name))
      return [];
    const size = BigInt(`0x${endHigh}${endLow}`) - BigInt(`0x${startHigh}${startLow}`);
    return [`Module ${name} ${stamp} ${size.toString(16)}`];
  }

  private static topOf(sums: ReadonlyMap<string, number>, format: (value: number) => string): string {
    const top = [...sums].filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]).slice(0, WatchText.TOP);
    return top.length === 0 ? "none" : top.map(([name, value]) => `${name} ${format(value)}`).join(", ");
  }
}
