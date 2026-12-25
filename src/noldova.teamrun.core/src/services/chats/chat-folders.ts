/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { access, cp, lstat, mkdir, readdir, readlink, realpath, rm } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

import "@noldova/context.core";
import { ErrorCode } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { ChatFolderEntry } from "../../models/chat-folder-entry.js";
import { Resources } from "../../resources.js";
import { HeldDatabases } from "../held-databases.js";
import { OwnFiles } from "../removals/own-files.js";

export class ChatFolders {
  private readonly root: string;

  public constructor(dataDirectory: string) {
    this.root = join(dataDirectory, Resources.chatsDirectoryName);
  }

  public pathOf(chatId: string): string {
    return join(this.root, chatId);
  }

  public find(chatId: string): string | null {
    return OwnFiles.find(dirname(this.root), [Resources.chatsDirectoryName, chatId]);
  }

  public prepare(chatId: string): string {
    const folder = this.pathOf(chatId);
    const git = join(folder, Resources.gitDirectoryName);
    const head = join(git, Resources.gitHeadFileName);
    if (!existsSync(head)) {
      mkdirSync(join(git, Resources.gitObjectsDirectoryName), { recursive: true });
      mkdirSync(join(git, Resources.gitBranchesPath), { recursive: true });
      writeFileSync(join(git, Resources.gitConfigFileName), Resources.chatGitConfig);
      const written = join(git, Resources.chatGitHeadDraftFileName);
      writeFileSync(written, Resources.chatGitHead);
      renameSync(written, head);
    }
    return folder;
  }

  public async countFilesAsync(chatId: string): Promise<number> {
    return (await this.entriesOfAsync(chatId)).filter(t => !t.isDirectory).length;
  }

  public async copyToAsync(chatId: string, target: string, copies: string[]): Promise<void> {
    const entries = await this.entriesOfAsync(chatId);
    const clashes: string[] = [];
    for (const entry of entries) {
      const there = await lstat(join(target, entry.path)).catch(() => null);
      if (!Object.isNull(there) && !(entry.isDirectory && there.isDirectory()))
        clashes.push(entry.path);
    }
    if (clashes.length > 0)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatMoveClash(clashes), clashes);
    const folder = this.pathOf(chatId);
    const database = await HeldDatabases.findInAsync(entries.filter(t => !t.isDirectory && !t.isLink).map(t => join(folder, t.path)));
    if (!Object.isNull(database))
      throw new ServiceException(ErrorCode.Conflict, Resources.heldDatabaseRefused, [relative(folder, database)]);
    const links: string[] = [];
    for (const entry of entries)
      if (entry.isLink && await ChatFolders.breaksOnMoveAsync(folder, entry.path))
        links.push(entry.path);
    if (links.length > 0)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatMoveLinks(links), links);
    for (const entry of entries) {
      const copy = join(target, entry.path);
      if (entry.isDirectory && await ChatFolders.existsAsync(copy))
        continue;
      if (entry.isDirectory)
        await mkdir(copy);
      else
        await cp(join(folder, entry.path), copy, { force: false, errorOnExist: true, preserveTimestamps: true, verbatimSymlinks: true });
      copies.push(copy);
    }
  }

  public static async removeCopiesAsync(copies: readonly string[]): Promise<readonly string[]> {
    const kept: string[] = [];
    for (const copy of [...copies].reverse())
      await rm(copy, { recursive: true, force: true, maxRetries: Resources.removeRetries }).catch(() => {
        kept.push(copy);
      });
    return kept;
  }

  public remove(chatId: string): void {
    const folder = this.find(chatId);
    if (!Object.isNull(folder))
      rmSync(folder, { recursive: true, force: true, maxRetries: Resources.removeRetries });
  }

  private async entriesOfAsync(chatId: string): Promise<readonly ChatFolderEntry[]> {
    const folder = this.pathOf(chatId);
    const entries: ChatFolderEntry[] = [];
    for (const name of await ChatFolders.namesOfAsync(folder)) {
      const top = await lstat(join(folder, name));
      entries.push(new ChatFolderEntry(name, top.isDirectory(), top.isSymbolicLink()));
      if (top.isDirectory())
        for (const t of await readdir(join(folder, name), { recursive: true, withFileTypes: true }))
          entries.push(new ChatFolderEntry(relative(folder, join(t.parentPath, t.name)), t.isDirectory(), t.isSymbolicLink()));
    }
    return entries;
  }

  private static async breaksOnMoveAsync(folder: string, path: string): Promise<boolean> {
    const place = join(folder, path);
    const link = await readlink(place);
    const target = resolve(dirname(place), link);
    const inside = ChatFolders.isInside(folder, target)
      || isAbsolute(link) && ChatFolders.isInside(await realpath(folder), await ChatFolders.realOfAsync(target));
    return isAbsolute(link) === inside;
  }

  private static isInside(folder: string, path: string): boolean {
    const away = relative(folder, path);
    return !isAbsolute(away) && !Resources.parentPathPattern.test(away);
  }

  private static async realOfAsync(path: string): Promise<string> {
    let real = path;
    for (let ancestor = dirname(path); ; ancestor = dirname(ancestor)) {
      if (await ChatFolders.existsAsync(ancestor)) {
        real = join(await realpath(ancestor), relative(ancestor, path));
        break;
      }
      if (dirname(ancestor) === ancestor)
        break;
    }
    return real;
  }

  private static async existsAsync(path: string): Promise<boolean> {
    return await access(path).then(() => true, () => false);
  }

  private static async namesOfAsync(folder: string): Promise<readonly string[]> {
    if (!await ChatFolders.existsAsync(folder))
      return [];
    return (await readdir(folder)).filter(t => t !== Resources.gitDirectoryName).sort();
  }
}
