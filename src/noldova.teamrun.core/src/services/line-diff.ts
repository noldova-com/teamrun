/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { DiffHunk } from "../models/diff-hunk.js";
import { DiffRun } from "../models/diff-run.js";
import { Resources } from "../resources.js";

export class LineDiff {
  private readonly old: readonly string[];
  private readonly next: readonly string[];
  private readonly hunks: readonly DiffHunk[];

  private constructor(old: readonly string[], next: readonly string[], hunks: readonly DiffHunk[]) {
    this.old = old;
    this.next = next;
    this.hunks = hunks;
  }

  public static of(before: string, after: string): LineDiff {
    const old = LineDiff.linesOf(before);
    const next = LineDiff.linesOf(after);
    let start = 0;
    while (start < old.length && start < next.length && old[start] === next[start])
      start += 1;
    let end = 0;
    while (end < old.length - start && end < next.length - start && old[old.length - 1 - end] === next[next.length - 1 - end])
      end += 1;
    const hunks: DiffHunk[] = [];
    for (const run of LineDiff.runsOf(old, next, start, old.length - end, next.length - end)) {
      const hunk = hunks.at(-1);
      if (Object.isUndefined(hunk) || run.oldAt - hunk.last.oldAt - hunk.last.removed > 2 * Resources.diffContextLines)
        hunks.push(new DiffHunk(run));
      else
        hunk.add(run);
    }
    return new LineDiff(old, next, hunks);
  }

  public get lines(): readonly string[] {
    return this.hunks.flatMap(t => this.linesOfHunk(t, true));
  }

  public get changedLines(): readonly string[] {
    const shown = this.hunks.flatMap(t => this.linesOfHunk(t, false));
    if (shown.every(t => t.startsWith(Resources.diffContextPrefix)))
      return [];
    return shown.filter(t => !t.startsWith(Resources.diffAddedPrefix)).length === this.old.length ? shown : this.lines;
  }

  private static runsOf(old: readonly string[], next: readonly string[], start: number, oldEnd: number, newEnd: number): readonly DiffRun[] {
    const isSmall = (oldEnd - start + 1) * (newEnd - start + 1) <= Resources.maximumDiffCells;
    const runs = isSmall ? LineDiff.commonRunsOf(old, next, start, oldEnd, newEnd)
      : old.length === next.length ? LineDiff.pairedRunsOf(old, next, start, oldEnd) : [];
    return runs.length > 0 ? runs : [new DiffRun(start, start, oldEnd - start, newEnd - start)];
  }

  private static commonRunsOf(old: readonly string[], next: readonly string[], start: number, oldEnd: number, newEnd: number): readonly DiffRun[] {
    const rows = oldEnd - start;
    const columns = newEnd - start;
    const common = new Uint32Array((rows + 1) * (columns + 1));
    const commonAt = (row: number, column: number): number => Number(common[row * (columns + 1) + column]);
    const matches = (row: number, column: number): boolean => row < rows && column < columns && old[start + row] === next[start + column];
    for (let row = rows - 1; row >= 0; row--)
      for (let column = columns - 1; column >= 0; column--)
        common[row * (columns + 1) + column] = matches(row, column) ? commonAt(row + 1, column + 1) + 1
          : Math.max(commonAt(row + 1, column), commonAt(row, column + 1));
    const runs: DiffRun[] = [];
    let row = 0;
    let column = 0;
    while (row < rows || column < columns) {
      if (matches(row, column)) {
        row += 1;
        column += 1;
        continue;
      }
      const oldAt = row;
      const newAt = column;
      while ((row < rows || column < columns) && !matches(row, column)) {
        if (column < columns && (row === rows || commonAt(row, column + 1) >= commonAt(row + 1, column)))
          column += 1;
        else
          row += 1;
      }
      runs.push(new DiffRun(start + oldAt, start + newAt, row - oldAt, column - newAt));
    }
    return runs;
  }

  private static pairedRunsOf(old: readonly string[], next: readonly string[], start: number, end: number): readonly DiffRun[] {
    const runs: DiffRun[] = [];
    let index = start;
    while (index < end) {
      if (old[index] === next[index]) {
        index += 1;
        continue;
      }
      const at = index;
      while (index < end && old[index] !== next[index])
        index += 1;
      runs.push(new DiffRun(at, at, index - at, index - at));
    }
    return runs;
  }

  private static linesOf(text: string): readonly string[] {
    if (text.length === 0)
      return [];
    const lines = text.split(Resources.lineSeparator).map(t => t.replace(Resources.trailingCarriageReturnPattern, String.empty));
    return text.endsWith(Resources.lineSeparator) ? lines.slice(0, -1) : lines;
  }

  private linesOfHunk(hunk: DiffHunk, withHead: boolean): readonly string[] {
    const head = hunk.head;
    const first = Math.max(0, head.oldAt - Resources.diffContextLines);
    const parts: (readonly string[])[] = [];
    let index = first;
    let removed = 0;
    let added = 0;
    for (const run of hunk.runs) {
      parts.push(this.old.slice(index, run.oldAt).map(t => `${Resources.diffContextPrefix}${t}`),
        this.old.slice(run.oldAt, run.oldAt + run.removed).map(t => `${Resources.diffRemovedPrefix}${t}`),
        this.next.slice(run.newAt, run.newAt + run.added).map(t => `${Resources.diffAddedPrefix}${t}`));
      index = run.oldAt + run.removed;
      removed += run.removed;
      added += run.added;
    }
    const tail = this.old.slice(index, index + Resources.diffContextLines);
    const kept = index + tail.length - first - removed;
    return [...withHead ? [Resources.formatDiffHunk(first, kept + removed, head.newAt - head.oldAt + first, kept + added)] : [], ...parts.flat(),
      ...tail.map(t => `${Resources.diffContextPrefix}${t}`)];
  }
}
