/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DiffLineKind } from "../enums/diff-line-kind.js";
import { Resources } from "../resources.js";
import type { DiffLine } from "./diff-line.js";
import { FilePast } from "./file-past.js";
import { FilePathKey } from "./file-path-key.js";

export class FileEdit {
  public readonly path: string;
  public readonly kind: string;
  public readonly lines: readonly DiffLine[];
  public readonly earlierPaths: readonly string[];
  public readonly past: FilePast;

  public constructor(path: string, kind: string, lines: readonly DiffLine[], earlierPaths: readonly string[] = [], past: FilePast | null = null) {
    this.path = path;
    this.kind = kind;
    this.lines = lines;
    this.earlierPaths = earlierPaths;
    this.past = past ?? FilePast.plainOf(path, kind, earlierPaths);
  }

  public get startPath(): string {
    return this.earlierPaths[0] ?? this.path;
  }

  public get isBackInPlace(): boolean {
    return this.kind === Resources.moveKind && this.earlierPaths.length > 0 && FilePathKey.slashed(this.startPath) === FilePathKey.slashed(this.path);
  }

  public get additions(): number {
    return this.lines.filter(t => t.kind === DiffLineKind.Added).length;
  }

  public get deletions(): number {
    return this.lines.filter(t => t.kind === DiffLineKind.Removed).length;
  }

  public get hasDiff(): boolean {
    return this.lines.some(t => t.kind !== DiffLineKind.Meta);
  }
}
