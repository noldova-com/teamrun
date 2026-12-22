/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FileChangeReader, FileChangeSummary, FileEdit, type FileTrail } from "@noldova/teamrun.protocol";

import { JoinedFileEdit } from "./joined-file-edit";
import type { ReplyFiles } from "./reply-files";

export class CardFile {
  public readonly edit: JoinedFileEdit | FileChangeSummary;
  private readonly changes: readonly (FileEdit | FileChangeSummary)[];

  private constructor(trail: FileTrail<FileEdit | FileChangeSummary>) {
    const edits = trail.changes.filter(t => t instanceof FileEdit);
    this.edit = edits.length < trail.changes.length ? CardFile.countsOf(trail) : new JoinedFileEdit(trail, edits.map(t => t.lines));
    this.changes = trail.changes;
  }

  public static of(replies: readonly (readonly (FileEdit | FileChangeSummary)[])[], ids: readonly string[] = []): readonly CardFile[] {
    return new FileChangeReader().trailsOf(replies, ids).map(t => new CardFile(t));
  }

  public pathsIn(files: ReplyFiles): readonly string[] {
    return files.files.filter(t => this.changes.includes(t)).map(t => t.path);
  }

  private static countsOf(trail: FileTrail<FileEdit | FileChangeSummary>): FileChangeSummary {
    const { changes } = trail;
    return new FileChangeSummary(trail.path, trail.kind, changes.reduce((sum, t) => sum + t.additions, 0), changes.reduce((sum, t) => sum + t.deletions, 0),
      changes.some(t => t.hasDiff), false, trail.earlierPaths, trail.past);
  }
}
