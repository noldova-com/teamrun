/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Dirent, constants } from "node:fs";
import { open, readdir, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import "@noldova/context.core";

import { GitPlace } from "../../models/git-place.js";
import { PushLog } from "../../models/push-log.js";
import { PushLogEntry } from "../../models/push-log-entry.js";
import { PushLogFile } from "../../models/push-log-file.js";
import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";
import { KeptPushLogs } from "./kept-push-logs.js";

export class PushLogReader {
  private readonly logs: KeptPushLogs;
  private readonly places: Map<string, GitPlace> = new Map();
  private readonly under: Map<string, readonly GitPlace[]> = new Map();
  private readonly underChangedAt: Map<string, number> = new Map();
  private readonly childNames: Map<string, readonly string[]> = new Map();
  private readonly files: Map<string, readonly PushLogFile[]> = new Map();
  private readonly clones: Map<string, string> = new Map();
  private readonly openedAt: number = Date.now();
  private readonly opened: number = performance.now();
  private fileCount: number = 0;

  public constructor(logs: KeptPushLogs = new KeptPushLogs()) {
    this.logs = logs;
  }

  public isFresh(interval: number, limit: number = Resources.pushLogFilesLimit): boolean {
    return performance.now() - this.opened < interval && this.fileCount <= limit;
  }

  public covers(endedAt: string | null): boolean {
    return !Object.isNull(endedAt) && Date.parse(endedAt) < this.openedAt;
  }

  public async placeOfAsync(folder: string): Promise<GitPlace | null> {
    const known = this.places.get(folder) ?? null;
    const found = await PushLogReader.placeAboveAsync(folder);
    const wentAway = !Object.isNull(known) && (Object.isNull(found) || found.folder.length < known.folder.length);
    if (wentAway || Object.isNull(found))
      return known;
    this.places.set(folder, found);
    return found;
  }

  public async placesUnderAsync(folder: string): Promise<readonly GitPlace[]> {
    const places = new Map((this.under.get(folder) ?? []).map(t => [t.folder, t]));
    const names = await PushLogReader.orMissingAsync(this.childNamesOfAsync(folder)) ?? this.childNames.get(folder) ?? [];
    for (const path of new Set([...places.keys(), ...names.map(t => join(folder, t))])) {
      const place = await PushLogReader.placeAtAsync(path);
      if (!Object.isNull(place))
        places.set(path, place);
    }
    const inside = [...places.values()];
    this.under.set(folder, inside);
    const own = await this.placeOfAsync(folder);
    return Object.isNull(own) ? inside : [own, ...inside];
  }

  public async readAsync(places: readonly GitPlace[], since: number): Promise<PushLog> {
    const entries: PushLogEntry[] = [];
    const unread: string[] = [];
    for (const place of new Map(places.map(t => [t.gitFolder, t])).values()) {
      try {
        entries.push(...await this.entriesOfAsync(place, since));
      }
      catch (error) {
        if (!FileSystemErrors.isFileSystemError(error))
          throw error;
        unread.push(place.folder);
      }
    }
    return new PushLog(entries, unread);
  }

  private async childNamesOfAsync(folder: string): Promise<readonly string[]> {
    const changedAt = (await stat(folder)).mtimeMs;
    const known = this.childNames.get(folder);
    if (!Object.isUndefined(known) && this.underChangedAt.get(folder) === changedAt)
      return known;
    const names = PushLogReader.foldersAmong(await readdir(folder, { withFileTypes: true }));
    this.childNames.set(folder, names);
    this.underChangedAt.set(folder, changedAt);
    return names;
  }

  private async entriesOfAsync(place: GitPlace, since: number, listedAgain: boolean = false): Promise<readonly PushLogEntry[]> {
    const entries: PushLogEntry[] = [];
    try {
      for (const file of await this.filesOfAsync(place.gitFolder, listedAgain)) {
        if (file.writtenAt < since - 1000)
          continue;
        for (const line of await this.logs.readAsync(file))
          entries.push(new PushLogEntry(place.gitFolder, place.folder, file.remote, file.branch, line.commit, line.seconds, line.previous));
      }
    }
    catch (error) {
      if (listedAgain || !FileSystemErrors.isMissing(error))
        throw error;
      return this.entriesOfAsync(place, since, true);
    }
    return entries;
  }

  private async filesOfAsync(gitFolder: string, listAgain: boolean): Promise<readonly PushLogFile[]> {
    const known = this.files.get(gitFolder);
    const clone = await PushLogReader.cloneOfAsync(gitFolder);
    if (!Object.isUndefined(known) && !listAgain && (Object.isNull(clone) || this.clones.get(gitFolder) === clone))
      return known;
    const logs = join(gitFolder, Resources.remoteLogsPath);
    const files: PushLogFile[] = [];
    for (const remote of await PushLogReader.foldersInAsync(logs)) {
      const branches = await PushLogReader.branchLogsOfAsync(join(logs, remote));
      const usual = await PushLogReader.usualBranchesOfAsync(gitFolder, remote, branches);
      for (const [branch, path] of branches) {
        if (usual.includes(branch))
          continue;
        const { mtimeMs, size, ino, ctimeMs } = await stat(path);
        files.push(new PushLogFile(remote, branch, path, mtimeMs, size, `${ino}:${ctimeMs}`));
      }
    }
    this.files.set(gitFolder, files);
    this.clones.set(gitFolder, String(clone));
    this.fileCount += files.length - (known ?? []).length;
    return files;
  }

  private static async cloneOfAsync(gitFolder: string): Promise<string | null> {
    const found = await PushLogReader.orMissingAsync(stat(gitFolder));
    return Object.isNull(found) ? null : `${found.ino}:${found.birthtimeMs}`;
  }

  private static async branchLogsOfAsync(folder: string): Promise<ReadonlyMap<string, string>> {
    const logs = new Map<string, string>();
    for (const file of await readdir(folder, { recursive: true, withFileTypes: true })) {
      const path = join(file.parentPath, file.name);
      const branch = path.slice(folder.length + 1).replaceAll(Resources.backslash, Resources.pathSeparator);
      if (file.isFile() && branch !== Resources.gitHeadFileName)
        logs.set(branch, path);
    }
    return logs;
  }

  private static async usualBranchesOfAsync(gitFolder: string, remote: string, logs: ReadonlyMap<string, string>): Promise<readonly string[]> {
    const head = await PushLogReader.metadataAtAsync(join(gitFolder, Resources.remoteRefsPath, remote, Resources.gitHeadFileName));
    const prefix = Resources.formatRemoteHead(remote);
    if (head.startsWith(prefix))
      return [head.slice(prefix.length).trim()];
    const named = Resources.usualBranchNames.filter(t => logs.has(t));
    if (named.length > 0)
      return named.length === 1 ? named : [];
    if (Resources.clonedLogPattern.test(await PushLogReader.metadataAtAsync(join(gitFolder, Resources.headLogPath))))
      return [];
    const starts = new Map<string, number>();
    const pushed = new Set<string>();
    for (const [branch, path] of logs) {
      const first = Resources.firstLogPattern.exec(await PushLogReader.metadataAtAsync(path));
      starts.set(branch, Number(first?.[1] ?? 0));
      if (first?.[2] === Resources.pushLogReason)
        pushed.add(branch);
    }
    const start = Math.min(...starts.values());
    const firsts = [...starts.keys()].filter(t => starts.get(t) === start);
    return firsts.length === 1 && firsts.every(t => pushed.has(t)) ? firsts : [];
  }

  private static async placeAboveAsync(folder: string): Promise<GitPlace | null> {
    const parent = dirname(folder);
    return await PushLogReader.placeAtAsync(folder) ?? (parent === folder ? null : await PushLogReader.placeAboveAsync(parent));
  }

  private static async placeAtAsync(folder: string): Promise<GitPlace | null> {
    const entry = join(folder, Resources.gitDirectoryName);
    try {
      const found = await stat(entry);
      if (found.isDirectory())
        return new GitPlace(folder, entry);
      const link = Resources.gitLinkPattern.exec(await PushLogReader.metadataAtAsync(entry));
      if (Object.isNull(link))
        return null;
      const own = resolve(folder, (link[1] as string).trim());
      const common = await PushLogReader.metadataAtAsync(join(own, Resources.gitCommonFolderFileName));
      return new GitPlace(folder, resolve(own, common.trim()));
    }
    catch (error) {
      if (!FileSystemErrors.isFileSystemError(error))
        throw error;
      return null;
    }
  }

  private static async foldersInAsync(folder: string): Promise<readonly string[]> {
    return PushLogReader.foldersAmong(await PushLogReader.orMissingAsync(readdir(folder, { withFileTypes: true })) ?? []);
  }

  private static foldersAmong(entries: readonly Dirent[]): readonly string[] {
    return entries.filter(t => t.isDirectory()).map(t => t.name);
  }

  private static async metadataAtAsync(path: string): Promise<string> {
    const file = await PushLogReader.orMissingAsync(open(path, constants.O_RDONLY | constants.O_NONBLOCK));
    if (Object.isNull(file))
      return String.empty;
    try {
      const { buffer, bytesRead } = await file.read(Buffer.alloc(Resources.gitMetadataLimit), 0, Resources.gitMetadataLimit, 0);
      return buffer.toString(Resources.utf8Encoding, 0, bytesRead);
    }
    finally {
      await file.close();
    }
  }

  private static async orMissingAsync<T>(reading: Promise<T>): Promise<T | null> {
    try {
      return await reading;
    }
    catch (error) {
      if (FileSystemErrors.isMissing(error))
        return null;
      throw error;
    }
  }
}
