/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WorkingTreeChange } from "./working-tree-change.js";

export class WorkChange {
  public readonly folder: string;
  public readonly changes: readonly WorkingTreeChange[];
  public readonly left: readonly string[];
  public readonly isComplete: boolean;
  public readonly added: number;
  public readonly removed: number;
  public readonly marks: ReadonlyMap<string, string | null>;

  public constructor(folder: string, changes: readonly WorkingTreeChange[], left: readonly string[], isComplete: boolean, added: number, removed: number,
    marks: ReadonlyMap<string, string | null>) {
    this.folder = folder;
    this.changes = [...changes];
    this.left = [...left];
    this.isComplete = isComplete;
    this.added = added;
    this.removed = removed;
    this.marks = marks;
  }
}
