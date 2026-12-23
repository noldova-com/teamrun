/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WorkingTreeChange } from "./working-tree-change.js";

export class ReplyEvidence {
  public readonly changes: readonly WorkingTreeChange[];
  public readonly isComplete: boolean;
  public readonly refusal: string | null;
  public readonly isIgnoreChecked: boolean;
  public readonly foundFiles: number;
  public readonly isWatched: boolean;

  private constructor(changes: readonly WorkingTreeChange[], isComplete: boolean, refusal: string | null, isIgnoreChecked: boolean, foundFiles: number,
    isWatched: boolean) {
    this.changes = changes;
    this.isComplete = isComplete;
    this.refusal = refusal;
    this.isIgnoreChecked = isIgnoreChecked;
    this.foundFiles = foundFiles;
    this.isWatched = isWatched;
  }

  public static compared(changes: readonly WorkingTreeChange[], isComplete: boolean, isIgnoreChecked: boolean, foundFiles: number,
    isWatched: boolean): ReplyEvidence {
    return new ReplyEvidence(changes, isComplete, null, isIgnoreChecked, foundFiles, isWatched);
  }

  public static refused(refusal: string): ReplyEvidence {
    return new ReplyEvidence([], true, refusal, true, 0, false);
  }
}
