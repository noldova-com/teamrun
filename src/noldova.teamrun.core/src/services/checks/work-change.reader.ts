/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import { WorkCheckException } from "../../exceptions/work-check.exception.js";
import { WorkChange } from "../../models/work-change.js";
import type { WorkFolder } from "../../models/work-folder.js";
import { WorkingTreeChange } from "../../models/working-tree-change.js";
import { Resources } from "../../resources.js";
import { GitIgnores } from "../engine/git-ignores.js";
import type { ReplyCheckpoints } from "../engine/reply-checkpoints.js";
import { ReplyRun } from "../engine/reply-run.js";
import { FileMarks } from "./file-marks.js";
import { ReplyFiles } from "./reply-files.js";

export class WorkChangeReader {
  private readonly checkpoints: ReplyCheckpoints;
  private readonly ignores: GitIgnores = new GitIgnores();

  public constructor(checkpoints: ReplyCheckpoints) {
    this.checkpoints = checkpoints;
  }

  public async readAsync(folder: WorkFolder, checkpoint: string, replies: readonly Message[], signal: AbortSignal): Promise<WorkChange> {
    const files = new ReplyFiles(folder.path, replies);
    const read = await FileMarks.readAsync(folder.path, files.all, signal);
    const before = new Map([...read].map(([path, mark]) => [files.keyOf(path), mark]));
    const found = await this.checkpoints.changesSinceAsync(folder, checkpoint, t => !files.has(t), signal, undefined, Number.POSITIVE_INFINITY);
    if (!Object.isNull(found.refusal))
      throw new WorkCheckException(Resources.workCheckFilesGone);
    const asked = await this.ignores.ignoredAsync(folder.path, files.askedOfGit, signal);
    signal.throwIfAborted();
    if (!found.isIgnoreChecked || !asked.isChecked)
      throw new WorkCheckException(Resources.workCheckIgnoresUnread);
    const shown = found.changes.map(t => t.path);
    const missing = files.editedBeside(shown).filter(t => files.isOutside(t) || !Object.isNull(before.get(files.keyOf(t))));
    const written = files.writtenBeside(shown, asked.paths);
    const changes = found.changes.map(t => new WorkingTreeChange(files.nameOf(t.path), t.kind, t.diff));
    const lines = changes.flatMap(t => WorkChangeReader.linesOf(t.diff));
    const marks = [...shown, ...missing, ...written].map((t): [string, string | null] => [files.nameOf(t), before.get(files.keyOf(t)) ?? null]);
    return new WorkChange(folder.path, changes,
      [...WorkChangeReader.leftOf(changes, files.withheldOf(changes.map(t => t.path), asked.paths)), ...[...missing, ...written].map(t => files.nameOf(t))],
      found.isComplete && !replies.some(t => ReplyRun.hasPartialEvidence(t.details)), lines.filter(t => t.startsWith(Resources.addedLinePrefix)).length,
      lines.filter(t => t.startsWith(Resources.removedLinePrefix)).length, new Map(marks));
  }

  private static leftOf(changes: readonly WorkingTreeChange[], withheld: readonly string[]): readonly string[] {
    const left: string[] = [];
    let size = 0;
    for (const { path, diff } of changes) {
      if (Object.isNull(diff) || withheld.includes(path) || diff.length > Resources.maximumCheckedFileLength
        || size + diff.length > Resources.maximumCheckedLength)
        left.push(path);
      else
        size += diff.length;
    }
    return left;
  }

  private static linesOf(diff: string | null): readonly string[] {
    let isBody = false;
    return (diff ?? String.empty).split(Resources.lineSeparator).filter(t => (isBody ||= t.startsWith(Resources.diffHunkStart)));
  }
}
