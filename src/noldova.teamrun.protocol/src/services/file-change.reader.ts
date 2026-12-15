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
import { DiffLine } from "../models/diff-line.js";
import { FileChangeSummary } from "../models/file-change-summary.js";
import { FileEdit } from "../models/file-edit.js";
import type { Message } from "../models/message.js";
import type { MessageDetail } from "../models/message-detail.js";
import { Resources } from "../resources.js";

export class FileChangeReader {
  public editsOf(message: Message): readonly FileEdit[] {
    return this.editsIn(message.details);
  }

  public editsIn(details: readonly MessageDetail[]): readonly FileEdit[] {
    return FileChangeReader.read(details, true);
  }

  public editedFilesOf(message: Message): readonly FileEdit[] {
    return FileChangeReader.read(message.details, false);
  }

  public commandOutputsOf(message: Message): readonly FileEdit[] {
    return FileChangeReader.outputsIn(message.details, this.editedFilesOf(message));
  }

  public summariesIn(details: readonly MessageDetail[]): readonly FileChangeSummary[] {
    const edited = FileChangeReader.read(details, false);
    return [...edited.map(t => FileChangeSummary.fromEdit(t)), ...FileChangeReader.outputsIn(details, edited).map(t => FileChangeSummary.fromEdit(t, true))];
  }

  public sequencesOf(details: readonly MessageDetail[], path: string | null = null): readonly number[] {
    const key = Object.isNull(path) ? null : FileChangeReader.keyOf(path);
    const editing = details.filter(t => this.editsIn([t]).some(u => Object.isNull(key) || FileChangeReader.keyOf(u.path) === key));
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
    const keys = new Set(edited.map(t => FileChangeReader.keyOf(t.path)));
    return FileChangeReader.read(details, true).filter(t => !keys.has(FileChangeReader.keyOf(t.path)));
  }

  private static fieldOf(detail: MessageDetail, field: string): JsonValue | undefined {
    return FileChangeReader.isJsonObject(detail.payload) ? detail.payload[field] : undefined;
  }

  public isSameFile(path: string, other: string): boolean {
    return FileChangeReader.keyOf(path) === FileChangeReader.keyOf(other);
  }

  public isInFolder(path: string, folder: string): boolean {
    const root = FileChangeReader.keyOf(folder);
    const full = Resources.absolutePathPattern.test(path) ? path : [root, FileChangeReader.keyOf(path)].join(Resources.slash);
    const segments = FileChangeReader.segmentsOf(FileChangeReader.keyOf(full));
    return FileChangeReader.segmentsOf(root).every((t, index) => segments[index] === t);
  }

  public byFile<T extends FileEdit | FileChangeSummary>(edits: readonly T[]): readonly (readonly T[])[] {
    const files = new Map<string, T[]>();
    for (const edit of edits) {
      const key = FileChangeReader.keyOf(edit.path);
      const known = files.get(key);
      if (Object.isUndefined(known))
        files.set(key, [edit]);
      else
        known.push(edit);
    }

    return [...files.values()];
  }

  private static read(details: readonly MessageDetail[], withOutputs: boolean): readonly FileEdit[] {
    const edits: FileEdit[] = [];
    const compared = new Map<FileEdit, boolean>();
    const patches = FileChangeReader.patchesOf(details);
    for (const detail of details) {
      if (!FileChangeReader.isJsonObject(detail.payload))
        continue;
      const changes = FileChangeReader.arrayOf(detail.payload[Resources.changesField]);
      const found = detail.kind === DetailKind.FileChange && !Object.isNull(changes)
        ? FileChangeReader.readCodexChanges(changes.filter(t => withOutputs || !FileChangeReader.isCommandOutput(t)), FileChangeReader.sendsContent(detail.payload),
          detail.payload[Resources.sourceField] === Resources.workingTreeSource ? compared : null)
        : FileChangeReader.readClaudeTool(detail.payload, patches);
      const scratch = FileChangeReader.scratchKeyOf(detail.payload);
      edits.push(...found.filter(t => !FileChangeReader.isInScratch(scratch, t.path)));
    }

    return FileChangeReader.merge(edits, compared);
  }

  private static readCodexChanges(changes: readonly JsonValue[], sendsContent: boolean, compared: Map<FileEdit, boolean> | null): FileEdit[] {
    const edits: FileEdit[] = [];
    for (const change of changes) {
      if (!FileChangeReader.isJsonObject(change))
        continue;
      const path = change[Resources.pathField];
      if (!Object.isString(path) || String.isNullOrWhitespace(path))
        continue;
      const kind = FileChangeReader.kindOf(change[Resources.kindField]);
      const diff = change[Resources.diffField];
      const edit = new FileEdit(path, kind, Object.isString(diff) ? FileChangeReader.changeLines(kind, diff, sendsContent) : [],
        FileChangeReader.movePathOf(change[Resources.kindField]));
      compared?.set(edit, Object.isString(diff) && FileChangeReader.isWhole(diff));
      edits.push(edit);
    }

    return edits;
  }

  private static readClaudeTool(payload: JsonObject, patches: ReadonlyMap<string, string>): FileEdit[] {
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
        FileChangeReader.parseUnifiedDiff(patch))];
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

  private static parseUnifiedDiff(diff: string): DiffLine[] {
    return diff.split(Resources.lineSeparator).filter(t => t.length > 0).map(line => {
      if (line.startsWith(Resources.diffAddedFilePrefix) || line.startsWith(Resources.diffRemovedFilePrefix) || line.startsWith(Resources.diffHunkPrefix))
        return new DiffLine(DiffLineKind.Meta, line);
      if (line.startsWith(Resources.diffAddedPrefix))
        return new DiffLine(DiffLineKind.Added, line.slice(1));
      if (line.startsWith(Resources.diffRemovedPrefix))
        return new DiffLine(DiffLineKind.Removed, line.slice(1));
      return new DiffLine(DiffLineKind.Context, line.startsWith(Resources.diffContextPrefix) ? line.slice(1) : line);
    });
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
      return FileChangeReader.parseUnifiedDiff(diff);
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

  private static merge(edits: readonly FileEdit[], compared: ReadonlyMap<FileEdit, boolean>): readonly FileEdit[] {
    const merged = new Map<string, FileEdit>();
    const fromTree = new Set<string>();
    for (const edit of edits) {
      const key = FileChangeReader.keyOf(edit.path);
      const previous = merged.get(key);
      const replaces = compared.has(edit) && !fromTree.has(key);
      if (Object.isUndefined(previous) || (replaces && compared.get(edit) === true))
        merged.set(key, edit);
      else if (!replaces)
        merged.set(key, new FileEdit(previous.path, previous.kind, [...previous.lines, ...edit.lines], previous.movePath));
      if (merged.get(key) === edit && compared.has(edit))
        fromTree.add(key);
    }

    return [...merged.values()];
  }

  private static keyOf(path: string): string {
    const slashed = path.replaceAll(Resources.backslash, Resources.slash);
    return Resources.drivePathPattern.test(path) || path.includes(Resources.backslash) ? slashed.toLowerCase() : slashed;
  }

  private static scratchKeyOf(payload: JsonObject): string | null {
    const root = payload[Resources.scratchRootField];
    return Object.isString(root) && root.length > 0 ? FileChangeReader.keyOf(root) : null;
  }

  private static isInScratch(scratch: string | null, path: string): boolean {
    return !Object.isNull(scratch) && FileChangeReader.isUnder(scratch, path);
  }

  private static isUnder(folderKey: string, path: string): boolean {
    const key = FileChangeReader.keyOf(path);
    return key === folderKey || key.startsWith(`${folderKey}${Resources.slash}`);
  }

  private static segmentsOf(key: string): readonly string[] {
    const segments: string[] = [];
    for (const segment of key.split(Resources.slash))
      if (segment === Resources.parentSegment)
        segments.pop();
      else if (segment.length > 0 && segment !== Resources.currentSegment)
        segments.push(segment);
    return segments;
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
