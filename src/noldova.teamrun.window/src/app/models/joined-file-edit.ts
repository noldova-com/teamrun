/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type DiffLine, FileEdit } from "@noldova/teamrun.protocol";

export class JoinedFileEdit extends FileEdit {
  public readonly laterStarts: ReadonlySet<number>;

  public constructor(file: Pick<FileEdit, "path" | "kind" | "earlierPaths" | "past">, replies: readonly (readonly DiffLine[])[]) {
    super(file.path, file.kind, replies.flat(), file.earlierPaths, file.past);
    const starts = new Set<number>();
    let length = 0;
    for (const lines of replies) {
      if (length > 0 && lines.length > 0)
        starts.add(length);
      length += lines.length;
    }
    this.laterStarts = starts;
  }
}
