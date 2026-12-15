/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdir, readFile, stat } from "node:fs/promises";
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
    if (own?.folder === folder)
      return [own];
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
      const usual = await PushLogReader.usualBranchOfAsync(place.gitFolder, remote);
      for (const file of await readdir(join(logs, remote), { recursive: true, withFileTypes: true })) {
        const path = join(file.parentPath, file.name);
        const branch = path.slice(join(logs, remote).length + 1).replaceAll(Resources.backslash, Resources.pathSeparator);
        if (!file.isFile() || branch === usual || branch === Resources.gitHeadFileName || (await stat(path)).mtimeMs < since - 1000)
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

  private static async usualBranchOfAsync(gitFolder: string, remote: string): Promise<string | null> {
    const head = await PushLogReader.textAtAsync(join(gitFolder, Resources.remoteRefsPath, remote, Resources.gitHeadFileName));
    const prefix = Resources.formatRemoteHead(remote);
    return head?.startsWith(prefix) === true ? head.slice(prefix.length).trim() : null;
  }

  private static async placeAtAsync(folder: string): Promise<GitPlace | null> {
    const entry = join(folder, Resources.gitDirectoryName);
    const found = await PushLogReader.orMissingAsync(stat(entry));
    if (Object.isNull(found))
      return null;
    if (found.isDirectory())
      return new GitPlace(folder, entry);
    const link = Resources.gitLinkPattern.exec(await PushLogReader.textAtAsync(entry) ?? String.empty);
    if (Object.isNull(link))
      return null;
    const own = resolve(folder, link[1] as string);
    const common = await PushLogReader.textAtAsync(join(own, Resources.gitCommonFolderFileName));
    return new GitPlace(folder, Object.isNull(common) ? own : resolve(own, common.trim()));
  }

  private static async foldersInAsync(folder: string): Promise<readonly string[]> {
    return (await PushLogReader.orMissingAsync(readdir(folder, { withFileTypes: true })) ?? []).filter(t => t.isDirectory()).map(t => t.name);
  }

  private static textAtAsync(path: string): Promise<string | null> {
    return PushLogReader.orMissingAsync(readFile(path, Resources.utf8Encoding));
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
