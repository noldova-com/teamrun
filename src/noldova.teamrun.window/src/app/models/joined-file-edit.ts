/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FileChangeReader, FileChangeSummary, FileEdit, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class JoinedFileEdit extends FileEdit {
  public readonly laterStarts: ReadonlySet<number>;

  public constructor(first: FileEdit, later: readonly FileEdit[]) {
    const last = later.at(-1) ?? first;
    super(first.path, JoinedFileEdit.kindOf(first.kind, last.kind),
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

  public static of(changes: readonly (FileEdit | FileChangeSummary)[]): readonly (JoinedFileEdit | FileChangeSummary)[] {
    return new FileChangeReader().byFile(changes).flatMap<JoinedFileEdit | FileChangeSummary>(t => {
      const edits = t.filter(u => u instanceof FileEdit);
      return edits.length < t.length ? JoinedFileEdit.countsOf(t) : JoinedFileEdit.joined(edits);
    });
  }

  public static joined(edits: readonly FileEdit[]): readonly JoinedFileEdit[] {
    return edits.slice(0, 1).map(t => new JoinedFileEdit(t, edits.slice(1)));
  }

  private static countsOf(changes: readonly (FileEdit | FileChangeSummary)[]): readonly FileChangeSummary[] {
    const additions = changes.reduce((sum, t) => sum + t.additions, 0);
    const deletions = changes.reduce((sum, t) => sum + t.deletions, 0);
    return changes.slice(0, 1).flatMap(first => changes.slice(-1).map(last => new FileChangeSummary(first.path,
      JoinedFileEdit.kindOf(first.kind, last.kind), additions, deletions, changes.some(t => t.hasDiff))));
  }

  private static kindOf(first: string, last: string): string {
    const isMoved = last === ProtocolResources.moveKind && first !== ProtocolResources.addKind;
    return isMoved || [first, last].includes(ProtocolResources.deleteKind) ? last : first;
  }
}
