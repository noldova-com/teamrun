/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FileChangeSummary } from "./file-change-summary.js";
import type { FileEdit } from "./file-edit.js";
import type { FilePast } from "./file-past.js";

export class FileTrail<T extends FileEdit | FileChangeSummary> {
  public readonly path: string;
  public readonly kind: string;
  public readonly earlierPaths: readonly string[];
  public readonly changes: readonly T[];
  public readonly counted: readonly T[];
  public readonly past: FilePast;

  public constructor(path: string, kind: string, earlierPaths: readonly string[], changes: readonly T[], counted: readonly T[], past: FilePast) {
    this.path = path;
    this.kind = kind;
    this.earlierPaths = earlierPaths;
    this.changes = changes;
    this.counted = counted;
    this.past = past;
  }
}
