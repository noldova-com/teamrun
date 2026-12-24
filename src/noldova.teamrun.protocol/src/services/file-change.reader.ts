/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { DetailKind } from "../enums/detail-kind.js";
import { DiffLineKind } from "../enums/diff-line-kind.js";
import { TreeComparison } from "../enums/tree-comparison.js";
import { DiffLine } from "../models/diff-line.js";
import { FileChangeSummary } from "../models/file-change-summary.js";
import { FileEdit } from "../models/file-edit.js";
import { FilePathKey } from "../models/file-path-key.js";
import type { FileTrail } from "../models/file-trail.js";
import type { Message } from "../models/message.js";
import type { MessageDetail } from "../models/message-detail.js";
import { Resources } from "../resources.js";
import { FileFollower } from "./file-follower.js";
import { UnifiedDiffReader } from "./unified-diff.reader.js";

export class FileChangeReader {
  public editsOf(message: Message): readonly FileEdit[] {
    return this.editsIn(message.details);
  }

  public editsIn(details: readonly MessageDetail[]): readonly FileEdit[] {
    return FileChangeReader.read(details, true).filter(t => !t.isBackInPlace);
  }

  public pathsIn(details: readonly MessageDetail[]): readonly string[] {
    const edits = FileChangeReader.trailsIn(details, true, null, false).map(t => new FileEdit(t.path, t.kind, [], t.earlierPaths, t.past));
    return (edits.some(t => t.isBackInPlace) ? this.editsIn(details) : edits).flatMap(t => [...t.earlierPaths, t.path]);
  }

  public editedFilesOf(message: Message): readonly FileEdit[] {
    return this.followedFilesOf(message).filter(t => !t.isBackInPlace);
  }

  public followedFilesOf(message: Message): readonly FileEdit[] {
    return FileChangeReader.read(message.details, false);
  }

  public commandOutputsOf(message: Message): readonly FileEdit[] {
    return FileChangeReader.outputsIn(message.details, this.editedFilesOf(message));
  }

  public linesOf(message: Message, paths: readonly string[]): readonly DiffLine[] {
    const keys = new Set(paths.map(t => FilePathKey.of(t)));
    const found = [false, true].flatMap(withOutputs => {
      const steps = new Map<FileEdit, MessageDetail>();
      const trails = FileChangeReader.trailsIn(message.details, withOutputs, steps).filter(t => keys.has(FilePathKey.of(t.path)));
      for (const trail of trails)
        keys.delete(FilePathKey.of(trail.path));
      const counted = new Set(trails.flatMap(t => t.counted));
      return [...steps].filter(([edit]) => counted.has(edit));
    });
    return found.toSorted(([, a], [, b]) => a.sequence - b.sequence).flatMap(([edit]) => edit.lines);
  }

  public summariesIn(details: readonly MessageDetail[]): readonly FileChangeSummary[] {
    const edited = FileChangeReader.read(details, false);
    return [...edited.map(t => FileChangeSummary.fromEdit(t)), ...FileChangeReader.outputsIn(details, edited).map(t => FileChangeSummary.fromEdit(t, true))];
  }

  public sequencesOf(details: readonly MessageDetail[], path: string | null = null): readonly number[] {
    const steps = new Map<FileEdit, MessageDetail>();
    const trails = FileChangeReader.trailsIn(details, true, steps);
    const found = Object.isNull(path) ? [...steps.keys()] : trails.filter(t => this.isSameFile(t.path, path)).flatMap(t => t.changes);
    const changing = new Set(found.map(t => steps.get(t)));
    const editing = details.filter(t => changing.has(t));
    const calls = new Set(editing.map(t => FileChangeReader.fieldOf(t, Resources.toolUseIdField)).filter(t => Object.isString(t)));
    const patches = details.filter(t => Object.isString(FileChangeReader.fieldOf(t, Resources.patchField))
      && calls.has(String(FileChangeReader.fieldOf(t, Resources.toolUseIdField))));
    return [...new Set([...editing, ...patches].map(t => t.sequence))].toSorted((a, b) => a - b);
  }

  public mayChangeFiles(payload: JsonValue): boolean {
    if (!FileChangeReader.isJsonObject(payload))
      return false;
    const input = payload[Resources.inputField];
    return [Resources.changesField, Resources.patchField].some(t => t in payload)
      || FileChangeReader.isJsonObject(input) && [Resources.filePathField, Resources.notebookPathField].some(t => t in input);
  }

  private static outputsIn(details: readonly MessageDetail[], edited: readonly FileEdit[]): readonly FileEdit[] {
    const keys = new Set(edited.map(t => FilePathKey.of(t.path)));
    return FileChangeReader.read(details, true).filter(t => !t.isBackInPlace && !keys.has(FilePathKey.of(t.path)));
  }

  private static fieldOf(detail: MessageDetail, field: string): JsonValue | undefined {
    return FileChangeReader.isJsonObject(detail.payload) ? detail.payload[field] : undefined;
  }

  public isSameFile(path: string, other: string): boolean {
    return FilePathKey.of(path) === FilePathKey.of(other);
  }

  public trailsOf<T extends FileEdit | FileChangeSummary>(replies: readonly (readonly T[])[],
    names: readonly string[] = []): readonly FileTrail<T>[] {
    return FileFollower.trailsOf(replies, names);
  }

  private static read(details: readonly MessageDetail[], withOutputs: boolean): readonly FileEdit[] {
    return FileChangeReader.trailsIn(details, withOutputs).map(t => new FileEdit(t.path, t.kind, t.counted.flatMap(u => u.lines), t.earlierPaths, t.past));
  }

  private static trailsIn(details: readonly MessageDetail[], withOutputs: boolean,
    steps: Map<FileEdit, MessageDetail> | null = null, withLines: boolean = true): readonly FileTrail<FileEdit>[] {
    const files = new FileFollower<FileEdit>();
    const patches = FileChangeReader.patchesOf(details);
    for (const detail of details) {
      if (!FileChangeReader.isJsonObject(detail.payload))
        continue;
      const compared = new Map<FileEdit, TreeComparison>();
      const changes = FileChangeReader.arrayOf(detail.payload[Resources.changesField]);
      const found = detail.kind === DetailKind.FileChange && !Object.isNull(changes)
        ? FileChangeReader.readCodexChanges(changes.filter(t => withOutputs || !FileChangeReader.isCommandOutput(t)), FileChangeReader.sendsContent(detail.payload),
          detail.payload[Resources.sourceField] === Resources.workingTreeSource ? compared : null, withLines)
        : FileChangeReader.readClaudeTool(detail.payload, patches, withLines);
      const scratch = FileChangeReader.scratchKeyOf(detail.payload);
      const edits = found.filter(t => ![t.startPath, t.path].every(u => FileChangeReader.isInScratch(scratch, u)));
      for (const edit of edits)
        steps?.set(edit, detail);
      files.addTogether(edits, compared);
    }

    return files.trails;
  }

  private static readCodexChanges(changes: readonly JsonValue[], sendsContent: boolean, compared: Map<FileEdit, TreeComparison> | null,
    withLines: boolean): FileEdit[] {
    const edits: FileEdit[] = [];
    for (const change of changes) {
      if (!FileChangeReader.isJsonObject(change))
        continue;
      const path = change[Resources.pathField];
      if (!Object.isString(path) || String.isNullOrWhitespace(path))
        continue;
      const kind = FileChangeReader.kindOf(change[Resources.kindField]);
      const diff = change[Resources.diffField];
      const movePath = FileChangeReader.movePathOf(change[Resources.kindField]);
      const edit = new FileEdit(movePath ?? path, kind, withLines && Object.isString(diff) ? FileChangeReader.changeLines(kind, diff, sendsContent) : [],
        Object.isNull(movePath) ? [] : [path]);
      compared?.set(edit, Object.isString(diff) && FileChangeReader.isWhole(diff) ? TreeComparison.Whole : TreeComparison.Cut);
      edits.push(edit);
    }

    return edits;
  }

  private static readClaudeTool(payload: JsonObject, patches: ReadonlyMap<string, string>, withLines: boolean): FileEdit[] {
    const tool = payload[Resources.toolField];
    const input = payload[Resources.inputField];
    if (!Object.isString(tool) || !FileChangeReader.isJsonObject(input))
      return [];
    const path = input[tool === Resources.notebookEditTool ? Resources.notebookPathField : Resources.filePathField];
    if (!Object.isString(path) || String.isNullOrWhitespace(path))
      return [];
    const toolUseId = payload[Resources.toolUseIdField];
    const patch = Object.isString(toolUseId) ? patches.get(toolUseId) : undefined;
    if (!Object.isUndefined(patch) && Resources.patchedTools.includes(tool))
      return [new FileEdit(path, patch.startsWith(Resources.newFilePatchStart) ? Resources.addKind : Resources.updateKind,
        withLines ? UnifiedDiffReader.read(patch) : [])];
    if (!withLines)
      return Resources.writingTools.includes(tool) ? [new FileEdit(path, tool === Resources.writeTool ? Resources.addKind : Resources.updateKind, [])] : [];
    switch (tool) {
      case Resources.notebookEditTool:
        return [new FileEdit(path, Resources.updateKind,
          input[Resources.editModeField] === Resources.deleteEditMode ? [] : FileChangeReader.replacementLines(undefined, input[Resources.newSourceField]))];
      case Resources.editTool:
        return [new FileEdit(path, Resources.updateKind, FileChangeReader.replacementLines(input[Resources.oldStringField], input[Resources.newStringField]))];
      case Resources.multiEditTool:
        return [new FileEdit(path, Resources.updateKind, FileChangeReader.multiEditLines(FileChangeReader.arrayOf(input[Resources.editsField])))];
      case Resources.writeTool:
        return [new FileEdit(path, Resources.addKind, FileChangeReader.replacementLines(undefined, input[Resources.contentField]))];
      default:
        return [];
    }
  }

  private static patchesOf(details: readonly MessageDetail[]): ReadonlyMap<string, string> {
    const patches = new Map<string, string>();
    for (const detail of details) {
      if (!FileChangeReader.isJsonObject(detail.payload))
        continue;
      const toolUseId = detail.payload[Resources.toolUseIdField];
      const patch = detail.payload[Resources.patchField];
      if (Object.isString(toolUseId) && Object.isString(patch))
        patches.set(toolUseId, patch);
    }
    return patches;
  }

  private static multiEditLines(edits: readonly JsonValue[] | null): DiffLine[] {
    if (Object.isNull(edits))
      return [];

    return edits.flatMap(t => FileChangeReader.isJsonObject(t) ? FileChangeReader.replacementLines(t[Resources.oldStringField], t[Resources.newStringField]) : []);
  }

  private static replacementLines(before: JsonValue | undefined, after: JsonValue | undefined): DiffLine[] {
    const removed = Object.isString(before) ? before.split(Resources.lineSeparator).map(t => new DiffLine(DiffLineKind.Removed, t)) : [];
    const added = Object.isString(after) ? after.split(Resources.lineSeparator).map(t => new DiffLine(DiffLineKind.Added, t)) : [];

    return [...removed, ...added];
  }

  private static kindOf(kind: JsonValue | undefined): string {
    const value = Object.isString(kind) && kind.startsWith(Resources.jsonObjectStart) ? FileChangeReader.parse(kind) : kind;
    if (Object.isString(value))
      return value;
    if (!FileChangeReader.isJsonObject(value))
      return Resources.updateKind;
    const type = value[Resources.typeField];
    if (!Object.isString(type))
      return Resources.updateKind;
    return Object.isNull(FileChangeReader.movePathOf(value)) ? type : Resources.moveKind;
  }

  private static movePathOf(kind: JsonValue | undefined): string | null {
    const value = Object.isString(kind) && kind.startsWith(Resources.jsonObjectStart) ? FileChangeReader.parse(kind) : kind;
    if (!FileChangeReader.isJsonObject(value) || value[Resources.typeField] !== Resources.updateKind)
      return null;
    const movePath = value[Resources.movePathField];
    return Object.isString(movePath) ? movePath : null;
  }

  private static sendsContent(payload: JsonObject): boolean {
    return Object.isUndefined(payload[Resources.toolField]) && Object.isUndefined(payload[Resources.sourceField]);
  }

  private static changeLines(kind: string, diff: string, sendsContent: boolean): DiffLine[] {
    const whole = !sendsContent ? null : kind === Resources.addKind ? DiffLineKind.Added : kind === Resources.deleteKind ? DiffLineKind.Removed : null;
    if (Object.isNull(whole))
      return UnifiedDiffReader.read(diff);
    if (diff.length === 0)
      return [];
    const content = diff.endsWith(Resources.lineSeparator) ? diff.slice(0, -Resources.lineSeparator.length) : diff;
    return content.split(Resources.lineSeparator).map(t => new DiffLine(whole, t));
  }

  private static isWhole(diff: string): boolean {
    return diff.endsWith(Resources.lineSeparator) || diff.split(Resources.lineSeparator).length < Resources.maximumDiffLines;
  }

  private static parse(text: string): JsonObject | null {
    try {
      return JsonReader.parse(text).toJson();
    }
    catch {
      return null;
    }
  }

  private static scratchKeyOf(payload: JsonObject): string | null {
    const root = payload[Resources.scratchRootField];
    return Object.isString(root) && root.length > 0 ? FilePathKey.of(root) : null;
  }

  private static isInScratch(scratch: string | null, path: string): boolean {
    if (Object.isNull(scratch))
      return false;
    const key = FilePathKey.of(path);
    return key === scratch || key.startsWith(`${scratch}${Resources.slash}`);
  }

  private static isCommandOutput(change: JsonValue): boolean {
    return FileChangeReader.isJsonObject(change) && change[Resources.commandOutputField] === true;
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static arrayOf(value: JsonValue | undefined): readonly JsonValue[] | null {
    return Array.isArray(value) ? value : null;
  }
}
