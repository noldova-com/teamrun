/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { FileEdit } from "@noldova/teamrun.protocol";

export class OpenFilePart {
  public readonly path: string;
  public readonly replyId: string;
  public readonly edits: readonly FileEdit[];
  public readonly isWhole: boolean;

  public constructor(path: string, replyId: string, edits: readonly FileEdit[], isWhole: boolean) {
    this.path = path;
    this.replyId = replyId;
    this.edits = edits;
    this.isWhole = isWhole;
  }

  public static shownOf(parts: readonly OpenFilePart[], shown: readonly OpenFilePart[]): readonly OpenFilePart[] {
    const waiting = new Set<string>();
    return parts.flatMap(part => {
      const before = shown.filter(t => t.path === part.path && t.replyId === part.replyId);
      if (part.isWhole)
        return before.length > 0 || !waiting.has(part.path) ? [part] : [];
      if (before.length === 0)
        waiting.add(part.path);
      return before;
    });
  }
}
