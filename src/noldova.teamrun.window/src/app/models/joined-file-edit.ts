/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FileChangeReader, FileEdit, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class JoinedFileEdit extends FileEdit {
  public readonly laterStarts: ReadonlySet<number>;

  public constructor(first: FileEdit, later: readonly FileEdit[]) {
    const last = later.at(-1) ?? first;
    super(first.path, [first.kind, last.kind].includes(ProtocolResources.deleteKind) ? last.kind : first.kind,
      [first, ...later].flatMap(t => t.lines), last.movePath ?? first.movePath);
    const starts = new Set<number>();
    let length = first.lines.length;
    for (const edit of later) {
      if (length > 0 && edit.lines.length > 0)
        starts.add(length);
      length += edit.lines.length;
    }
    this.laterStarts = starts;
  }

  public static of(edits: readonly FileEdit[]): readonly JoinedFileEdit[] {
    return new FileChangeReader().byFile(edits).flatMap(t => t.slice(0, 1).map(first => new JoinedFileEdit(first, t.slice(1))));
  }
}
