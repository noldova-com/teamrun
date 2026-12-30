/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { randomUUID } from "node:crypto";
import { open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";

import "@noldova/context.core";
import { ErrorCode } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { PrivateListState } from "../../enums/private-list-state.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { FreedFolder } from "../../models/freed-folder.js";
import type { PrivateFolderList } from "../../models/private-folder-list.js";
import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";
import { PrivateFolderReader } from "./private-folder.reader.js";

export class PrivateFolderWriter {
  private readonly reader: PrivateFolderReader;
  private readonly timer: ITimer;
  private readonly lock: string;

  public constructor(reader: PrivateFolderReader, timer: ITimer) {
    this.reader = reader;
    this.timer = timer;
    this.lock = `${reader.file}${Resources.privateFoldersLockSuffix}`;
  }

  public addAsync(chooseAsync: (list: PrivateFolderList) => Promise<readonly string[]>): Promise<void> {
    return this.changeAsync(async list => {
      const added = await chooseAsync(list);
      if (added.length === 0)
        return null;
      if (!added.every(PrivateFolderReader.isFolderPath))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.privateFolderIsDrive, []);
      return PrivateFolderWriter.textOf(list, [...list.folders, ...added], await this.stillFreedAsync(list, added));
    });
  }

  public removeAsync(chooseAsync: (list: PrivateFolderList) => Promise<readonly string[]>): Promise<void> {
    return this.changeAsync(async list => {
      const folders = await chooseAsync(list);
      if (folders.length === 0)
        return null;
      const at = new Date().toISOString();
      return PrivateFolderWriter.textOf(list, list.folders.filter(t => !folders.includes(t)),
        [...list.freed.filter(t => !folders.includes(t.folder)), ...[...new Set(folders)].map(t => new FreedFolder(t, at))]);
    });
  }

  public restoreAsync(folders: readonly string[]): Promise<void> {
    return this.changeAsync(list => Promise.resolve(list.state === PrivateListState.Missing ? PrivateFolderWriter.textOf(list, folders, []) : null));
  }

  public forgetFreedAsync(folders: readonly string[]): Promise<void> {
    return this.changeAsync(list => {
      const freed = list.freed.filter(t => !folders.includes(t.folder));
      return Promise.resolve(freed.length === list.freed.length ? null : PrivateFolderWriter.textOf(list, list.folders, freed));
    }, false);
  }

  private async changeAsync(change: (list: PrivateFolderList) => Promise<string | null>, needsPlaces: boolean = true): Promise<void> {
    const token = randomUUID();
    const partial = `${this.reader.file}.${token}${Resources.privateFoldersPartialSuffix}`;
    await this.takeLockAsync(token);
    try {
      const list = await this.reader.readAsync();
      if (list.state === PrivateListState.Unreadable || needsPlaces && !await PrivateFolderReader.followsAsync(list.folders))
        throw new ServiceException(ErrorCode.Unavailable, Resources.privateFoldersUnreadable, []);
      const text = await change(list);
      if (Object.isNull(text))
        return;
      await PrivateFolderWriter.writeAsync(partial, text);
      if (!await this.holdsLockAsync(token))
        throw new ServiceException(ErrorCode.Unavailable, Resources.privateFoldersBusy, []);
      await rename(partial, this.reader.file);
    }
    catch (error) {
      throw FileSystemErrors.isFileSystemError(error) ? new ServiceException(ErrorCode.Unavailable, Resources.privateFoldersNotSaved, []) : error;
    }
    finally {
      await Promise.allSettled([rm(partial, { force: true })]);
      if (await this.holdsLockAsync(token))
        await Promise.allSettled([rm(this.lock, { force: true })]);
    }
  }

  private async takeLockAsync(token: string): Promise<void> {
    const end = this.timer.now() + Resources.privateFoldersLockWait;
    while (!await this.tryLockAsync(token)) {
      if (this.timer.now() >= end)
        throw new ServiceException(ErrorCode.Unavailable, Resources.privateFoldersBusy, []);
      await this.timer.delayAsync(Resources.privateFoldersLockStep, new AbortController().signal);
    }
  }

  private async tryLockAsync(token: string): Promise<boolean> {
    try {
      await writeFile(this.lock, token, { flag: Resources.exclusiveWriteFlag, mode: Resources.ownFileMode });
      return true;
    }
    catch {
      await this.dropLeftLockAsync();
      return false;
    }
  }

  private async dropLeftLockAsync(): Promise<void> {
    try {
      if (Date.now() - (await stat(this.lock)).mtimeMs > Resources.privateFoldersLockAge)
        await rm(this.lock, { force: true });
    }
    catch {
      return;
    }
  }

  private async holdsLockAsync(token: string): Promise<boolean> {
    return await readFile(this.lock, Resources.utf8Encoding).catch(() => null) === token;
  }

  private async stillFreedAsync(list: PrivateFolderList, folders: readonly string[]): Promise<readonly FreedFolder[]> {
    const kept = await this.withoutAsync(list.freed.map(t => t.folder), folders);
    return list.freed.filter(t => kept.includes(t.folder));
  }

  private async withoutAsync(from: readonly string[], folders: readonly string[]): Promise<readonly string[]> {
    const isGone = await Promise.all(from.map(async t => (await Promise.all(folders.map(u => this.reader.isSameAsync(t, u)))).includes(true)));
    return from.filter((_, i) => isGone[i] === false);
  }

  private static async writeAsync(path: string, text: string): Promise<void> {
    const file = await open(path, Resources.exclusiveWriteFlag, Resources.ownFileMode);
    try {
      await file.writeFile(text);
      await file.sync();
    }
    finally {
      await file.close();
    }
  }

  private static textOf(list: PrivateFolderList, folders: readonly string[], freed: readonly FreedFolder[]): string {
    const next = {
      ...list.fields, [Resources.privateFoldersVersionField]: Resources.privateFoldersVersion, [Resources.foldersField]: [...new Set(folders)],
      [Resources.freedField]: freed.map(t => ({ folder: t.folder, at: t.at }))
    };
    return `${JSON.stringify(next, null, 2)}${Resources.lineSeparator}`;
  }
}
