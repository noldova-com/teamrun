/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DiffLineKind } from "../enums/diff-line-kind.js";
import { DiffLine } from "../models/diff-line.js";
import { Resources } from "../resources.js";

export class UnifiedDiffReader {
  private readonly lines: readonly string[];
  private parents: number = 1;
  private oldLinesLeft: readonly number[] = [];
  private newLinesLeft: number = 0;
  private headerEnd: number = 0;
  private removedEnd: number = 0;

  public constructor(diff: string) {
    this.lines = diff.split(Resources.lineSeparator);
  }

  public static read(diff: string): DiffLine[] {
    const reader = new UnifiedDiffReader(diff);
    return reader.lines.map((t, index) => reader.readLine(t, index)).filter(t => !Object.isNull(t));
  }

  private readLine(line: string, index: number): DiffLine | null {
    const hunk = Resources.diffHunkPattern.exec(line);
    if (!Object.isNull(hunk)) {
      this.startHunk(hunk);
      return new DiffLine(DiffLineKind.Meta, line);
    }
    if (this.newLinesLeft === 0 && this.oldLinesLeft.every(t => t === 0))
      this.headerEnd = Math.max(this.headerEnd, this.findHeaderEnd(index));
    return index < this.headerEnd ? new DiffLine(DiffLineKind.Meta, line) : this.readContent(line);
  }

  private readContent(line: string): DiffLine | null {
    const marks = line.slice(0, this.parents);
    if (!line.startsWith(Resources.backslash))
      this.countLine(marks);
    if (marks.includes(Resources.diffAddedPrefix))
      return new DiffLine(DiffLineKind.Added, line.slice(this.parents));
    if (marks.includes(Resources.diffRemovedPrefix))
      return new DiffLine(DiffLineKind.Removed, line.slice(this.parents));
    const context = Resources.diffContextPrefix.repeat(this.parents);
    return line.length === 0 ? null : new DiffLine(DiffLineKind.Context, line.startsWith(context) ? line.slice(this.parents) : line);
  }

  private startHunk(hunk: RegExpExecArray): void {
    const [, marks, ranges, newLines] = hunk;
    this.parents = String(marks).length - 1;
    const counts = [...(ranges ?? String.empty).matchAll(Resources.diffOldRangePattern)].map(t => Number(t[1] ?? 1));
    const isCounted = counts.length === this.parents;
    this.oldLinesLeft = isCounted ? counts : [];
    this.newLinesLeft = isCounted ? Number(newLines ?? 1) : 0;
  }

  private countLine(marks: string): void {
    const isRemoved = marks.includes(Resources.diffRemovedPrefix);
    this.oldLinesLeft = this.oldLinesLeft.map((t, parent) =>
      Math.max(0, t - Number(isRemoved ? marks[parent] === Resources.diffRemovedPrefix : marks[parent] !== Resources.diffAddedPrefix)));
    this.newLinesLeft = Math.max(0, this.newLinesLeft - Number(!isRemoved));
  }

  private findHeaderEnd(index: number): number {
    this.removedEnd = Math.max(this.removedEnd, index);
    while (this.lines[this.removedEnd]?.startsWith(Resources.diffRemovedFilePrefix) === true)
      this.removedEnd++;
    const added = this.removedEnd;
    const marks = Resources.diffHunkPattern.exec(this.lines[added + 1] ?? String.empty)?.[1];
    const isHeader = !Object.isUndefined(marks) && this.lines[added]?.startsWith(Resources.diffAddedFilePrefix) === true
      && [1, marks.length - 1].includes(added - index);
    return isHeader ? added + 1 : 0;
  }
}
