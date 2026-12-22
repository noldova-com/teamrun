/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DiffLine } from "@noldova/teamrun.protocol";

export class OpenFilePart {
  public readonly file: string;
  public readonly replyId: string;
  public readonly lines: readonly DiffLine[];
  public readonly isWhole: boolean;

  public constructor(file: string, replyId: string, lines: readonly DiffLine[], isWhole: boolean) {
    this.file = file;
    this.replyId = replyId;
    this.lines = lines;
    this.isWhole = isWhole;
  }

  public static shownOf(parts: readonly OpenFilePart[], shown: readonly OpenFilePart[]): readonly OpenFilePart[] {
    const waiting = new Set<string>();
    return parts.flatMap(part => {
      const before = shown.filter(t => t.file === part.file && t.replyId === part.replyId);
      if (part.isWhole)
        return before.length > 0 || !waiting.has(part.file) ? [part] : [];
      if (before.length === 0)
        waiting.add(part.file);
      return before;
    });
  }
}
