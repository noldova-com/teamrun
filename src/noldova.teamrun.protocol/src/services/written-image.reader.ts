/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind } from "../enums/detail-kind.js";
import type { Message } from "../models/message.js";
import type { MessageDetail } from "../models/message-detail.js";
import { Resources } from "../resources.js";
import { FileChangeReader } from "./file-change.reader.js";

export class WrittenImageReader {
  public pathsOf(message: Message, rootPath: string): readonly string[] {
    if (!WrittenImageReader.changesImage(message))
      return [];
    const found = new Map<string, string>();
    const edits = new FileChangeReader().editsOf(message);
    const excluded = new Set([...this.excludedOf(message, rootPath),
      ...edits.filter(t => t.kind === Resources.deleteKind).map(t => WrittenImageReader.normalize(t.path, rootPath))]);
    const root = WrittenImageReader.rootOf(rootPath);
    for (const edit of edits) {
      const key = WrittenImageReader.normalize(edit.path, rootPath);
      if (Resources.writtenImagePathPattern.test(edit.path) && WrittenImageReader.isUnder(key, root) && !excluded.has(key) && !found.has(key))
        found.set(key, edit.path);
    }

    return [...found.values()];
  }

  public shownPathsOf(message: Message, rootPath: string): readonly string[] {
    const written = this.pathsOf(message, rootPath);
    if (written.length === 0)
      return [];
    const failed = new Set(message.details.filter(t => WrittenImageReader.isFailed(t)).map(t => WrittenImageReader.toolUseIdOf(t)).filter(t => !Object.isNull(t)));
    const answered = new Set(message.details.filter(t => WrittenImageReader.isSucceeded(t)).map(t => WrittenImageReader.toolUseIdOf(t)).filter(t => !Object.isNull(t)));
    const own = message.details.filter(t => {
      const id = WrittenImageReader.toolUseIdOf(t);
      return !WrittenImageReader.isWorkingTree(t) && !WrittenImageReader.isFailed(t)
        && (Object.isNull(id) || (!failed.has(id) && (!Object.isNull(WrittenImageReader.statusOf(t)) || answered.has(id))));
    });
    const keys = new Set([...new FileChangeReader().editsIn(own).map(t => t.path), ...own.flatMap(t => WrittenImageReader.filesOf(t))]
      .map(t => WrittenImageReader.normalize(t, rootPath)));
    return written.filter(t => keys.has(WrittenImageReader.normalize(t, rootPath)));
  }

  public unconfirmedPathsOf(message: Message, rootPath: string): readonly string[] {
    if (!message.details.some(t => WrittenImageReader.isPartialNote(t)))
      return [];
    const written = new Set(this.pathsOf(message, rootPath).map(t => WrittenImageReader.normalize(t, rootPath)));
    return this.namedPathsOf(message, rootPath).filter(t => !written.has(WrittenImageReader.normalize(t, rootPath)));
  }

  public namedPathsOf(message: Message, rootPath: string): readonly string[] {
    const root = WrittenImageReader.rootOf(rootPath);
    const excluded = this.excludedOf(message, rootPath);
    const found = new Map<string, string>();
    const reads = message.details.filter(t => WrittenImageReader.isReadingStep(t));
    const readIds = new Set(reads.map(t => WrittenImageReader.toolUseIdOf(t)).filter(t => !Object.isNull(t)));
    const isRead = (detail: MessageDetail): boolean => {
      const id = WrittenImageReader.toolUseIdOf(detail);
      return reads.includes(detail) || (!Object.isNull(id) && readIds.has(id));
    };
    for (const detail of message.details.filter(t => WrittenImageReader.isToolStep(t) && !isRead(t)))
      for (const text of [detail.text, ...WrittenImageReader.stringsOf(detail.payload)])
        for (const path of WrittenImageReader.pathsIn(text)) {
          const key = WrittenImageReader.normalize(path, rootPath);
          if (WrittenImageReader.isUnder(key, root) && !excluded.has(key) && !found.has(key))
            found.set(key, path);
        }

    return [...found.values()];
  }

  public markdownImagePathsOf(message: Message, rootPath: string): readonly string[] {
    return this.markdownImageSourcesOf(message).map(t => this.markdownImagePathOf(t, rootPath))
      .filter((t, i, all): t is string => !Object.isNull(t) && all.indexOf(t) === i);
  }

  public markdownImageSourcesOf(message: Message): readonly string[] {
    return WrittenImageReader.addressesOf(message, Resources.markdownImageSearches).map(t => t.trim()).filter((t, i, all) => all.indexOf(t) === i);
  }

  public markdownImagePathOf(source: string, rootPath: string): string | null {
    const path = WrittenImageReader.decode(source.trim());
    return Resources.writtenImagePathPattern.test(path) ? WrittenImageReader.projectPathOf(path, rootPath) : null;
  }

  public markdownImagePathsIn(message: Message, rootPath: string, otherFolders: readonly string[]): readonly string[] {
    return this.markdownImageSourcesOf(message).map(t => this.markdownImagePathIn(t, rootPath, otherFolders))
      .filter((t, i, all): t is string => !Object.isNull(t) && all.indexOf(t) === i);
  }

  public markdownImagePathIn(source: string, rootPath: string, otherFolders: readonly string[]): string | null {
    const path = WrittenImageReader.decode(source.trim());
    const folders = Resources.absolutePathPattern.test(path) ? [rootPath, ...otherFolders] : [rootPath];
    return folders.map(t => this.markdownImagePathOf(source, t)).find(t => !Object.isNull(t))
      ?? WrittenImageReader.followedPathOf(path, rootPath, [rootPath, ...otherFolders]);
  }

  public outsideMarkdownImagePathOf(source: string, rootPath: string, otherFolders: readonly string[]): string | null {
    const path = WrittenImageReader.decode(source.trim());
    if (!Resources.writtenImagePathPattern.test(path) || Resources.controlCharacterPattern.test(path)
      || (Resources.uriSchemePattern.test(path) && !Resources.drivePathPattern.test(path)))
      return null;
    const full = WrittenImageReader.fullPathOf(path, rootPath);
    const isInside = [rootPath, ...otherFolders].some(t =>
      WrittenImageReader.isUnder(WrittenImageReader.collapse(WrittenImageReader.normalize(full, t)), WrittenImageReader.rootOf(t)));
    return isInside ? null : full;
  }

  public markdownLinkImagePathsOf(message: Message, rootPath: string): readonly string[] {
    return WrittenImageReader.addressesOf(message, Resources.markdownLinkSearches).map(t => this.linkedPathOf(WrittenImageReader.decode(t.trim()), rootPath))
      .filter((t, i, all): t is string => !Object.isNull(t) && Resources.writtenImagePathPattern.test(t) && all.indexOf(t) === i);
  }

  public linkedPathOf(target: string, rootPath: string): string | null {
    return WrittenImageReader.projectPathOf(WrittenImageReader.linkPathOf(target), rootPath);
  }

  public isSameFile(target: string, path: string | null, rootPath: string | null): boolean {
    if (Object.isNull(path) || Object.isNull(rootPath))
      return false;
    return WrittenImageReader.fileKeyOf(WrittenImageReader.linkPathOf(WrittenImageReader.decode(target.trim())), rootPath)
      === WrittenImageReader.fileKeyOf(path, rootPath);
  }

  public localPathOf(target: string): string | null {
    const path = WrittenImageReader.linkPathOf(target);
    return Resources.absolutePathPattern.test(path) && !Resources.networkPathPattern.test(path) && !Resources.controlCharacterPattern.test(path) ? path : null;
  }

  public generatedPathOf(detail: MessageDetail, rootPath: string): string | null {
    const path = WrittenImageReader.pathFieldOf(detail, Resources.savedPathField);
    return !Object.isNull(path) && Resources.writtenImagePathPattern.test(path)
      && WrittenImageReader.isUnder(WrittenImageReader.normalize(path, rootPath), WrittenImageReader.rootOf(rootPath)) ? path : null;
  }

  public storedPathOf(detail: MessageDetail): string | null {
    const path = WrittenImageReader.pathFieldOf(detail, Resources.storedPathField);
    return !Object.isNull(path) && Resources.writtenImagePathPattern.test(path) ? path : null;
  }

  private excludedOf(message: Message, rootPath: string): ReadonlySet<string> {
    const generated = message.details.flatMap(t => [Resources.savedPathField, Resources.storedPathField].map(u => WrittenImageReader.pathFieldOf(t, u)))
      .filter((t): t is string => !Object.isNull(t));
    return new Set([...generated, ...this.markdownImagePathsIn(message, rootPath, [])].map(t => WrittenImageReader.normalize(t, rootPath)));
  }

  private static changesImage(message: Message): boolean {
    return new FileChangeReader().pathsIn(message.details).some(t => Resources.writtenImagePathPattern.test(t));
  }

  private static isWorkingTree(detail: MessageDetail): boolean {
    return WrittenImageReader.isJsonObject(detail.payload) && detail.payload[Resources.sourceField] === Resources.workingTreeSource;
  }

  private static isFailed(detail: MessageDetail): boolean {
    const payload = detail.payload;
    const status = WrittenImageReader.statusOf(detail);
    if (!WrittenImageReader.isJsonObject(payload))
      return false;
    return payload[Resources.deniedField] === true || payload[Resources.isErrorField] === true || (!Object.isNull(status) && status !== Resources.completedStatus);
  }

  private static statusOf(detail: MessageDetail): string | null {
    const status = WrittenImageReader.isJsonObject(detail.payload) ? detail.payload[Resources.statusField] : null;
    return Object.isString(status) ? status : null;
  }

  private static isSucceeded(detail: MessageDetail): boolean {
    return WrittenImageReader.isJsonObject(detail.payload) && detail.payload[Resources.isErrorField] === false;
  }

  private static filesOf(detail: MessageDetail): string[] {
    const payload = detail.payload;
    if (!WrittenImageReader.isJsonObject(payload) || detail.kind !== DetailKind.FileChange)
      return [];
    const files = payload[Resources.filesField];
    const input = payload[Resources.inputField] ?? null;
    const path = WrittenImageReader.isJsonObject(input) ? input[Resources.pathField] : null;
    return [...Array.isArray(files) ? files : [], path ?? null].filter((t): t is string => Object.isString(t));
  }

  private static isToolStep(detail: MessageDetail): boolean {
    return detail.kind === DetailKind.Command || detail.kind === DetailKind.FileChange
      || (detail.kind === DetailKind.Note && !Object.isNull(WrittenImageReader.toolUseIdOf(detail)));
  }

  private static isPartialNote(detail: MessageDetail): boolean {
    return detail.kind === DetailKind.Note && WrittenImageReader.isJsonObject(detail.payload) && detail.payload[Resources.partialEvidenceField] === true;
  }

  private static pathFieldOf(detail: MessageDetail, field: string): string | null {
    const payload = detail.payload;
    if (!WrittenImageReader.isJsonObject(payload) || payload[Resources.itemTypeField] !== Resources.imageGenerationItemType)
      return null;
    const path = payload[field];
    return Object.isString(path) ? path : null;
  }

  private static isReadingStep(detail: MessageDetail): boolean {
    const payload = detail.payload;
    if (!WrittenImageReader.isJsonObject(payload))
      return false;
    const tool = payload[Resources.toolField];
    const kinds = Object.isString(payload[Resources.acpToolCallIdField]) ? Resources.acpReadingKinds : Resources.readingTools;
    return payload[Resources.readOnlyField] === true || (Object.isString(tool) && kinds.includes(tool));
  }

  private static toolUseIdOf(detail: MessageDetail): string | null {
    const payload = detail.payload;
    const id = WrittenImageReader.isJsonObject(payload) ? payload[Resources.toolUseIdField] : null;
    return Object.isString(id) ? id : null;
  }

  private static isUnder(key: string, root: string): boolean {
    return key.startsWith(root) && !Resources.parentSegmentPattern.test(key);
  }

  private static rootOf(rootPath: string): string {
    return `${WrittenImageReader.normalize(rootPath, rootPath).replace(Resources.trailingSlashesPattern, String.empty)}${Resources.slash}`;
  }

  private static pathsIn(text: string): string[] {
    return text.split(Resources.pathBreakPattern).flatMap(run => {
      const last = [...run.matchAll(Resources.imageExtensionSearch)].at(-1);
      return Object.isUndefined(last) ? [] : [...run.slice(0, last.index + last[0].length).matchAll(Resources.writtenImagePathSearch)].map(t => t[0]);
    });
  }

  private static stringsOf(value: JsonValue): string[] {
    if (Object.isString(value))
      return [value];
    if (Array.isArray(value))
      return value.flatMap(t => WrittenImageReader.stringsOf(t));
    if (!WrittenImageReader.isJsonObject(value))
      return [];
    return Object.entries(value).filter(([key]) => key !== Resources.imageDataField).flatMap(([, t]) => WrittenImageReader.stringsOf(t));
  }

  private static addressesOf(message: Message, searches: readonly RegExp[]): string[] {
    return message.details.flatMap(t => {
      const text = WrittenImageReader.proseOf(WrittenImageReader.readPartOf(t.text)).replace(Resources.markdownCodeSpanPattern, Resources.codeSpanReplacement);
      return searches.flatMap(u => [...text.matchAll(u)].map(v => (v[1] ?? v[2]!).replace(Resources.markdownEscapePattern, "$1")));
    });
  }

  private static readPartOf(text: string): string {
    if (text.length <= Resources.markdownReadLength)
      return text;
    return text.slice(0, Math.max(...[Resources.lineSeparator, Resources.markdownSpace].map(t => text.lastIndexOf(t, Resources.markdownReadLength - 1))) + 1);
  }

  private static proseOf(text: string): string {
    const kept: string[] = [];
    const items: number[] = [];
    let fence: string | null = null;
    let blockStart = true;
    let inCode = false;
    for (const line of text.split(Resources.lineSeparator)) {
      const indent = WrittenImageReader.indentOf(line);
      if (!Object.isNull(fence)) {
        if (line.trimStart().startsWith(fence) && indent < (items.at(-1) ?? 0) + Resources.markdownCodeIndent) {
          fence = null;
          blockStart = true;
        }
        kept.push(String.empty);
        continue;
      }
      if (String.isNullOrWhitespace(line)) {
        kept.push(line);
        blockStart = true;
        continue;
      }
      const item = Resources.markdownListItemPattern.exec(line);
      if (blockStart || !Object.isNull(item))
        WrittenImageReader.closeItems(items, indent);
      const listIndent = items.at(-1) ?? 0;
      const opening = Resources.markdownFenceOpenPattern.exec(line);
      if (!Object.isNull(opening) && indent < listIndent + Resources.markdownCodeIndent) {
        fence = opening[1]!;
        kept.push(String.empty);
        inCode = false;
        continue;
      }
      if ((blockStart || inCode) && indent >= listIndent + Resources.markdownCodeIndent) {
        kept.push(String.empty);
        blockStart = false;
        inCode = true;
        continue;
      }
      if (!Object.isNull(item))
        items.push(WrittenImageReader.indentOf(item[0]) + item[0].trimStart().length);
      kept.push(line);
      blockStart = indent < listIndent + Resources.markdownCodeIndent && Resources.markdownHeadingPattern.test(line);
      inCode = false;
    }
    return kept.join(Resources.lineSeparator);
  }

  private static closeItems(items: number[], indent: number): void {
    while (items.length > 0 && items.at(-1)! > indent)
      items.pop();
  }

  private static indentOf(line: string): number {
    let columns = 0;
    for (const character of line) {
      if (character === Resources.markdownSpace)
        columns += 1;
      else if (character === Resources.markdownTab)
        columns += Resources.markdownTabWidth - columns % Resources.markdownTabWidth;
      else
        break;
    }
    return columns;
  }

  private static projectPathOf(path: string, rootPath: string): string | null {
    if (!WrittenImageReader.isLocal(path))
      return null;
    const full = WrittenImageReader.fullPathOf(path, rootPath);
    const key = WrittenImageReader.normalize(full, rootPath).replace(Resources.currentSegmentsPattern, Resources.slash);
    return WrittenImageReader.isUnder(key, WrittenImageReader.rootOf(rootPath)) ? full : null;
  }

  private static followedPathOf(path: string, rootPath: string, folders: readonly string[]): string | null {
    if (!Resources.writtenImagePathPattern.test(path) || !WrittenImageReader.isLocal(path))
      return null;
    const full = WrittenImageReader.collapse(WrittenImageReader.fullPathOf(path, rootPath).replaceAll(Resources.backslash, Resources.slash));
    if (!folders.some(t => WrittenImageReader.isUnder(WrittenImageReader.normalize(full, t), WrittenImageReader.rootOf(t))))
      return null;
    return rootPath.includes(Resources.backslash) ? full.replaceAll(Resources.slash, Resources.backslash) : full;
  }

  private static isLocal(path: string): boolean {
    return !String.isNullOrWhitespace(path) && !Resources.controlCharacterPattern.test(path) && !Resources.networkPathPattern.test(path)
      && (!Resources.uriSchemePattern.test(path) || Resources.drivePathPattern.test(path));
  }

  private static fullPathOf(path: string, rootPath: string): string {
    const separator = rootPath.includes(Resources.backslash) ? Resources.backslash : Resources.slash;
    return Resources.absolutePathPattern.test(path) ? path
      : `${rootPath.replace(Resources.trailingSeparatorsPattern, String.empty)}${separator}${path.replace(Resources.leadingCurrentSegmentsPattern, String.empty)}`;
  }

  private static fileKeyOf(path: string, rootPath: string): string {
    return WrittenImageReader.normalize(WrittenImageReader.collapse(WrittenImageReader.fullPathOf(path, rootPath).replaceAll(Resources.backslash, Resources.slash)), rootPath);
  }

  private static collapse(path: string): string {
    const kept: string[] = [];
    for (const [index, segment] of path.split(Resources.slash).entries())
      if (segment === Resources.parentSegment)
        kept.splice(Math.max(kept.length - 1, 1));
      else if (segment !== Resources.currentSegment && (segment.length > 0 || index < 2 && kept.every(t => t.length === 0)))
        kept.push(segment);
    return kept.join(Resources.slash);
  }

  private static linkPathOf(target: string): string {
    return target.replace(Resources.lineSuffixPattern, String.empty).replace(Resources.slashBeforeDrivePattern, String.empty);
  }

  private static decode(path: string): string {
    try {
      return decodeURIComponent(path);
    }
    catch {
      return path;
    }
  }

  private static normalize(path: string, rootPath: string): string {
    const slashed = path.replaceAll(Resources.backslash, Resources.slash);
    return Resources.drivePathPattern.test(rootPath) || rootPath.includes(Resources.backslash) ? slashed.toLowerCase() : slashed;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
