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
  private oldLinesLeft: number = 0;
  private newLinesLeft: number = 0;

  public constructor(diff: string) {
    this.lines = diff.split(Resources.lineSeparator);
  }

  public static read(diff: string): DiffLine[] {
    const reader = new UnifiedDiffReader(diff);
    return reader.lines.map((t, index) => reader.readLine(t, index)).filter(t => !Object.isNull(t));
  }

  private readLine(line: string, index: number): DiffLine | null {
    if (line.startsWith(Resources.diffHunkPrefix)) {
      this.startHunk(line);
      return new DiffLine(DiffLineKind.Meta, line);
    }
    if (this.oldLinesLeft + this.newLinesLeft === 0 && (this.startsFile(index) || this.startsFile(index - 1)))
      return new DiffLine(DiffLineKind.Meta, line);
    return this.readContent(line);
  }

  private readContent(line: string): DiffLine | null {
    if (line.startsWith(Resources.diffAddedPrefix)) {
      this.countLine(0, 1);
      return new DiffLine(DiffLineKind.Added, line.slice(1));
    }
    if (line.startsWith(Resources.diffRemovedPrefix)) {
      this.countLine(1, 0);
      return new DiffLine(DiffLineKind.Removed, line.slice(1));
    }
    if (!line.startsWith(Resources.backslash))
      this.countLine(1, 1);
    return line.length === 0 ? null : new DiffLine(DiffLineKind.Context, line.startsWith(Resources.diffContextPrefix) ? line.slice(1) : line);
  }

  private startHunk(line: string): void {
    const counts = Resources.diffHunkPattern.exec(line);
    this.oldLinesLeft = Object.isNull(counts) ? 0 : Number(counts[1] ?? 1);
    this.newLinesLeft = Object.isNull(counts) ? 0 : Number(counts[2] ?? 1);
  }

  private countLine(oldLines: number, newLines: number): void {
    this.oldLinesLeft = Math.max(0, this.oldLinesLeft - oldLines);
    this.newLinesLeft = Math.max(0, this.newLinesLeft - newLines);
  }

  private startsFile(index: number): boolean {
    const [removed, added, hunk] = [this.lines[index], this.lines[index + 1], this.lines[index + 2]];
    return removed?.startsWith(Resources.diffRemovedFilePrefix) === true && added?.startsWith(Resources.diffAddedFilePrefix) === true
      && hunk?.startsWith(Resources.diffHunkPrefix) === true;
  }
}
