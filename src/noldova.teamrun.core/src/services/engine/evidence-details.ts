/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename, relative } from "node:path";

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { DetailKind, type MessageDetail, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { EvidenceDetail } from "../../models/evidence-detail.js";
import type { ReplyEvidence } from "../../models/reply-evidence.js";
import type { WorkingTreeChange } from "../../models/working-tree-change.js";
import { Resources } from "../../resources.js";
import { CommandWrites } from "./command-writes.js";
import type { ToolPaths } from "./tool-paths.js";
import type { ToolWindows } from "./tool-windows.js";

export class EvidenceDetails {
  private readonly details: readonly MessageDetail[];
  private readonly root: string;
  private readonly paths: ToolPaths;

  public constructor(details: readonly MessageDetail[], root: string, paths: ToolPaths) {
    this.details = details;
    this.root = root;
    this.paths = paths;
  }

  public ofChanges(evidence: ReplyEvidence, windows: ToolWindows, stopped: number | null = null): readonly EvidenceDetail[] {
    const found: EvidenceDetail[] = [];
    const written = Object.isNull(stopped) ? evidence.changes : evidence.changes.filter(t => windows.isWrittenBy(t.path, this.root, this.paths, stopped));
    if (!evidence.isComplete || written.length < evidence.changes.length)
      found.push(EvidenceDetails.incomplete());
    if (!evidence.isIgnoreChecked)
      found.push(new EvidenceDetail(DetailKind.Note, Resources.ignoresNotCheckedNote, EvidenceDetails.changesNote()));
    const changes = written.filter(t => windows.covers(t.path, this.root, this.paths));
    const outside = written.filter(t => !changes.includes(t) && !EvidenceDetails.isFileManagerFile(t.path));
    if (changes.length > 0) {
      const outputs = this.outputKeys();
      found.push(new EvidenceDetail(DetailKind.FileChange, Resources.formatWorkingTreeChanges(EvidenceDetails.namesOf(this.root, changes)), {
        [Resources.filesField]: changes.map(t => t.path),
        status: Resources.completedStatus,
        changes: changes.map(t => EvidenceDetails.changeJson(t, outputs, this.paths)),
        source: Resources.workingTreeSource
      }));
    }
    if (outside.length > 0)
      found.push(new EvidenceDetail(DetailKind.Note, Resources.formatOutsideChanges(outside.map(t => relative(this.root, t.path))),
        { ...EvidenceDetails.changesNote(), [Resources.outsideFilesField]: outside.map(t => t.path) }));
    return found;
  }

  public ofCommandFolders(scratchDirectory: string): readonly EvidenceDetail[] {
    const rootKey = CommandWrites.folderKey(this.root, this.paths);
    const scratchKey = CommandWrites.folderKey(scratchDirectory, this.paths);
    const folders = new Map<string, string>();
    for (const path of this.commands.flatMap(t => CommandWrites.targetsOf(t.payload, this.root).unnamedIn)) {
      const key = CommandWrites.folderKey(path, this.paths);
      const isElsewhere = Object.isNull(this.paths.reach(path)) || CommandWrites.isOutside(rootKey, key) && CommandWrites.isOutside(scratchKey, key);
      if (isElsewhere && !folders.has(key))
        folders.set(key, path);
    }
    if (folders.size === 0)
      return [];
    const named = [...folders.values()].join(Resources.listSeparator);
    const text = named.length <= Resources.maximumNamedFoldersLength
      ? Resources.formatCommandsOutsideFolders(named)
      : Resources.formatCommandsOutsideFolder(this.root);
    return [new EvidenceDetail(DetailKind.Note, text, { ...EvidenceDetails.changesNote(), [Resources.foldersField]: [...folders.values()] })];
  }

  public get uncomparedIndex(): number {
    const text = this.commands.length === 0 ? Resources.incompleteWorkingTreeEvidence : Resources.uncomparedWorkingTree;
    return this.details.findLastIndex(t => t.kind === DetailKind.Note && t.text === text);
  }

  public outputKeys(): ReadonlySet<string> {
    return new Set(this.commands.flatMap(t => CommandWrites.targetsOf(t.payload, this.root).outputs).map(t => CommandWrites.pathKey(t, this.paths)));
  }

  public static incomplete(): EvidenceDetail {
    return new EvidenceDetail(DetailKind.Note, Resources.incompleteWorkingTreeEvidence, EvidenceDetails.partialNote());
  }

  public static changeJson(change: WorkingTreeChange, outputs: ReadonlySet<string>, paths: ToolPaths): JsonObject {
    const json: JsonObject = { path: change.path, kind: change.kind, diff: change.diff };
    return outputs.has(CommandWrites.pathKey(change.path, paths)) ? { ...json, [ProtocolResources.commandOutputField]: true } : json;
  }

  public static namesOf(root: string, changes: readonly WorkingTreeChange[]): string {
    return changes.map(t => relative(root, t.path)).join(Resources.listSeparator);
  }

  public static changesNote(): JsonObject {
    return { source: Resources.workingTreeSource, [ProtocolResources.changesNoteField]: true };
  }

  public static partialNote(): JsonObject {
    return { ...EvidenceDetails.changesNote(), [Resources.partialEvidenceField]: true };
  }

  private get commands(): readonly MessageDetail[] {
    return this.details.filter(t => t.kind === DetailKind.Command);
  }

  private static isFileManagerFile(path: string): boolean {
    return Resources.fileManagerFileNames.includes(basename(path).toLowerCase());
  }
}
