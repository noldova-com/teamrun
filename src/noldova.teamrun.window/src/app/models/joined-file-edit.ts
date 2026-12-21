/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FileEdit } from "@noldova/teamrun.protocol";

export class JoinedFileEdit extends FileEdit {
  public readonly laterStarts: ReadonlySet<number>;

  public constructor(file: Pick<FileEdit, "path" | "kind" | "earlierPaths" | "past">, edits: readonly FileEdit[]) {
    super(file.path, file.kind, edits.flatMap(t => t.lines), file.earlierPaths, file.past);
    const starts = new Set<number>();
    let length = 0;
    for (const edit of edits) {
      if (length > 0 && edit.lines.length > 0)
        starts.add(length);
      length += edit.lines.length;
    }
    this.laterStarts = starts;
  }
}
