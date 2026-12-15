/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { constants } from "node:fs";
import { open, readdir, readFile, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import "@noldova/context.core";

import { GitPlace } from "../../models/git-place.js";
import { PushLog } from "../../models/push-log.js";
import { PushLogEntry } from "../../models/push-log-entry.js";
import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";

export class PushLogReader {
  private readonly places: Map<string, GitPlace | null> = new Map();

  public async placeOfAsync(folder: string): Promise<GitPlace | null> {
    const known = this.places.get(folder);
    if (!Object.isUndefined(known))
      return known;
    const parent = dirname(folder);
    const place = await PushLogReader.placeAtAsync(folder) ?? (parent === folder ? null : await this.placeOfAsync(parent));
    this.places.set(folder, place);
    return place;
  }

  public async placesUnderAsync(folder: string): Promise<readonly GitPlace[]> {
    const own = await this.placeOfAsync(folder);
    const places = Object.isNull(own) ? [] : [own];
    for (const name of await PushLogReader.foldersInAsync(folder)) {
      const place = await PushLogReader.placeAtAsync(join(folder, name));
      if (!Object.isNull(place))
        places.push(place);
    }
    return places;
  }

  public async readAsync(places: readonly GitPlace[], since: number): Promise<PushLog> {
    const entries: PushLogEntry[] = [];
    const unread: string[] = [];
    for (const place of new Map(places.map(t => [t.gitFolder, t])).values()) {
      try {
        entries.push(...await PushLogReader.entriesOfAsync(place, since));
      }
      catch (error) {
        if (!FileSystemErrors.isFileSystemError(error))
          throw error;
        unread.push(place.folder);
      }
    }
    return new PushLog(entries, unread);
  }

  private static async entriesOfAsync(place: GitPlace, since: number): Promise<readonly PushLogEntry[]> {
    const logs = join(place.gitFolder, Resources.remoteLogsPath);
    const entries: PushLogEntry[] = [];
    for (const remote of await PushLogReader.foldersInAsync(logs)) {
      const branches = await PushLogReader.branchLogsOfAsync(join(logs, remote));
      const usual = await PushLogReader.usualBranchesOfAsync(place.gitFolder, remote, branches);
      for (const [branch, path] of branches) {
        if (usual.includes(branch) || (await stat(path)).mtimeMs < since - 1000)
          continue;
        for (const line of (await readFile(path, Resources.utf8Encoding)).split(Resources.lineSeparator)) {
          const match = Resources.pushLogPattern.exec(line);
          if (!Object.isNull(match))
            entries.push(new PushLogEntry(place.gitFolder, place.folder, remote, branch, match[1] as string, Number(match[2])));
        }
      }
    }
    return entries;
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
    const own = await PushLogReader.metadataAtAsync(join(gitFolder, Resources.headLogPath));
    if (named.length > 0 || Resources.clonedLogPattern.test(own))
      return named;
    const firsts = new Map<string, number>();
    for (const [branch, path] of logs) {
      const first = Resources.firstPushPattern.exec(await PushLogReader.metadataAtAsync(path));
      if (!Object.isNull(first))
        firsts.set(branch, Number(first[1]));
    }
    const start = Math.min(...firsts.values());
    return [...firsts].filter(t => t[1] === start).map(t => t[0]);
  }

  private static async placeAtAsync(folder: string): Promise<GitPlace | null> {
    const entry = join(folder, Resources.gitDirectoryName);
    try {
      const found = await stat(entry);
      if (found.isDirectory())
        return new GitPlace(folder, entry);
      const link = found.isFile() ? Resources.gitLinkPattern.exec(await PushLogReader.metadataAtAsync(entry)) : null;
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
    return (await PushLogReader.orMissingAsync(readdir(folder, { withFileTypes: true })) ?? []).filter(t => t.isDirectory()).map(t => t.name);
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
