/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { resolve } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import { ErrorCode, PrivateFolder, PrivateFoldersPayload } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { PrivateListState } from "../../enums/private-list-state.js";
import { PrivateStandingState } from "../../enums/private-standing-state.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { PrivateFolderList } from "../../models/private-folder-list.js";
import { PrivateStanding } from "../../models/private-standing.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { PrivateFolderReader } from "./private-folder.reader.js";
import { PrivateFolderWriter } from "./private-folder-writer.js";

export class PrivateFolders {
  private readonly context: DatabaseContext;
  private readonly reader: PrivateFolderReader;
  private readonly writer: PrivateFolderWriter;

  public constructor(context: DatabaseContext, timer: ITimer) {
    this.context = context;
    this.reader = new PrivateFolderReader(context.dataDirectory);
    this.writer = new PrivateFolderWriter(this.reader, timer);
  }

  public standingOfAsync(folder: string, signal: AbortSignal | null = null): Promise<PrivateStanding> {
    return this.steadyAsync(() => this.lookAsync(folder), new PrivateStanding(PrivateStandingState.Unreadable), signal);
  }

  public readAsync(): Promise<PrivateFoldersPayload> {
    return this.steadyAsync(() => this.lookAtAllAsync(), new PrivateFoldersPayload(false), null);
  }

  private async steadyAsync<T>(lookAsync: () => Promise<T>, unreadable: T, signal: AbortSignal | null): Promise<T> {
    for (let look = 0; look < Resources.privateFoldersLooks; look++) {
      signal?.throwIfAborted();
      const mark = this.reader.mark();
      const seen = await lookAsync();
      if (this.reader.mark() === mark)
        return seen;
    }
    return unreadable;
  }

  private async lookAtAllAsync(): Promise<PrivateFoldersPayload> {
    const seen = await this.seenAsync();
    const list = await this.listAsync(seen);
    if (list.state === PrivateListState.Unreadable)
      return new PrivateFoldersPayload(false);
    try {
      await this.rememberListAsync(list, seen);
      const gone = await this.goneAsync(list, seen);
      return new PrivateFoldersPayload(true, await this.groupedAsync(list.folders), await this.groupedAsync(gone));
    }
    catch {
      return new PrivateFoldersPayload(false);
    }
  }

  private async lookAsync(folder: string): Promise<PrivateStanding> {
    const seen = await this.seenAsync();
    const list = await this.listAsync(seen);
    if (list.state === PrivateListState.Unreadable)
      return new PrivateStanding(PrivateStandingState.Unreadable);
    try {
      await this.rememberListAsync(list, seen);
      if (await this.reader.isPrivateAsync(folder, list))
        return new PrivateStanding(PrivateStandingState.Private);
      const gone = await this.touchingAsync(folder, await this.groupedAsync(await this.goneAsync(list, seen)));
      return new PrivateStanding(gone.length === 0 ? PrivateStandingState.Open : PrivateStandingState.Asked, gone);
    }
    catch {
      return new PrivateStanding(PrivateStandingState.Unreadable);
    }
  }

  public async addAsync(folders: readonly string[]): Promise<void> {
    await this.writer.addAsync(async () => {
      await this.requireFollowedAsync();
      return await PrivateFolderReader.withPlacesAsync(folders);
    });
  }

  public async keepAsync(folder: PrivateFolder): Promise<void> {
    const paths = [...folder.entries, folder.place];
    await this.writer.addAsync(async list => {
      await this.requireFollowedAsync();
      if (await this.isWaitingAsync(list, folder))
        return paths;
      if (await this.isAnyAsync(paths, async t => !await this.isHeldAsync(list, t)))
        throw new ServiceException(ErrorCode.Conflict, Resources.privateFoldersChanged, paths);
      return [];
    });
  }

  public async freeAsync(folder: PrivateFolder): Promise<void> {
    const { entries } = folder;
    await this.writer.removeAsync(async list => {
      await this.requireFollowedAsync();
      if (await this.isWaitingAsync(list, folder))
        return entries;
      if (!await this.isFreedAsync(list, folder))
        throw new ServiceException(ErrorCode.Conflict, Resources.privateFoldersChanged, [...entries]);
      return [];
    });
    await this.forgetAsync(entries);
  }

  public async removeAsync(folder: PrivateFolder): Promise<void> {
    const { entries, place } = folder;
    await this.writer.removeAsync(async list => {
      await this.requireFollowedAsync();
      if (!PrivateFolders.hasExactly(await this.groupedAsync(list.folders), folder))
        throw new ServiceException(ErrorCode.Conflict, Resources.privateFolderNotListed, [...entries]);
      return [...entries, place];
    });
    await this.forgetAsync([...entries, place]);
  }

  private async requireFollowedAsync(): Promise<void> {
    if (!await PrivateFolderReader.followsAsync(await this.seenAsync()))
      throw new ServiceException(ErrorCode.Unavailable, Resources.privateFoldersUnreadable, []);
  }

  private async isWaitingAsync(list: PrivateFolderList, folder: PrivateFolder): Promise<boolean> {
    return list.state === PrivateListState.Read
      && PrivateFolders.hasExactly(await this.groupedAsync(await this.goneAsync(list, await this.seenAsync())), folder);
  }

  private async isFreedAsync(list: PrivateFolderList, { place, entries }: PrivateFolder): Promise<boolean> {
    const seen = await this.seenAsync();
    return list.state === PrivateListState.Read && !entries.some(t => seen.includes(t))
      && (await this.groupedAsync(entries)).every(t => t.place === place) && !await this.isAnyAsync(entries, t => this.isHeldAsync(list, t));
  }

  private isHeldAsync(list: PrivateFolderList, path: string): Promise<boolean> {
    return this.isAnyAsync(list.folders, t => this.reader.holdsAsync(t, path));
  }

  private async touchingAsync(folder: string, groups: readonly PrivateFolder[]): Promise<readonly PrivateFolder[]> {
    const touching: PrivateFolder[] = [];
    for (const group of groups)
      if (await this.isAnyAsync(group.entries, async t => await this.reader.holdsAsync(t, folder) || await this.reader.holdsAsync(folder, t)))
        touching.push(group);
    return touching;
  }

  private async listAsync(seen: readonly string[]): Promise<PrivateFolderList> {
    const list = await this.reader.readAsync();
    if (list.state !== PrivateListState.Missing || seen.length === 0)
      return list;
    try {
      await this.writer.restoreAsync(seen.filter(t => t !== Resources.seenPrivateList));
      return await this.reader.readAsync();
    }
    catch {
      return new PrivateFolderList(PrivateListState.Unreadable);
    }
  }

  private async goneAsync(list: PrivateFolderList, seen: readonly string[]): Promise<readonly string[]> {
    const gone: string[] = [];
    for (const known of seen.filter(t => t !== Resources.seenPrivateList)) {
      if (await this.isHeldAsync(list, known))
        continue;
      if (list.freed.some(t => t.folder === known))
        await this.forgetAsync([known]);
      else
        gone.push(known);
    }
    return gone;
  }

  private async groupedAsync(entries: readonly string[]): Promise<readonly PrivateFolder[]> {
    const places = new Map<string, string[]>();
    for (const entry of entries) {
      const place = await PrivateFolderReader.realAsync(entry);
      places.set(place, [...places.get(place) ?? [], entry]);
    }
    return [...places].flatMap(([place, led]) => led.slice(0, 1).map(t => new PrivateFolder(led.find(u => resolve(u) !== place) ?? t, place, led)));
  }

  private async isAnyAsync(folders: readonly string[], test: (folder: string) => Promise<boolean>): Promise<boolean> {
    for (const folder of folders)
      if (await test(folder))
        return true;
    return false;
  }

  private static hasExactly(groups: readonly PrivateFolder[], { place, entries }: PrivateFolder): boolean {
    const now = groups.find(t => t.place === place)?.entries ?? [];
    return now.length > 0 && now.length === entries.length && now.every(t => entries.includes(t));
  }

  private async seenAsync(): Promise<readonly string[]> {
    const rows = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectSeenPrivateFolders));
    return rows.map(t => t.readString(Resources.folderField));
  }

  private async rememberListAsync(list: PrivateFolderList, seen: readonly string[]): Promise<void> {
    if (list.state !== PrivateListState.Read)
      return;
    const known = [Resources.seenPrivateList, ...list.folders, ...await this.realOfAsync(list.folders)];
    if (list.freed.some(t => known.includes(t.folder)))
      await this.writer.forgetFreedAsync(known);
    await this.rememberAsync(known.filter(t => !seen.includes(t)));
  }

  private async realOfAsync(folders: readonly string[]): Promise<readonly string[]> {
    const places = await Promise.all(folders.map(t => PrivateFolderReader.realAsync(t).catch(() => null)));
    return places.filter(t => t !== null);
  }

  private rememberAsync(folders: readonly string[]): Promise<void> {
    return this.changeAsync(Resources.insertSeenPrivateFolder, folders);
  }

  private forgetAsync(folders: readonly string[]): Promise<void> {
    return this.changeAsync(Resources.deleteSeenPrivateFolder, folders);
  }

  private async changeAsync(statement: string, folders: readonly string[]): Promise<void> {
    if (folders.length === 0)
      return;
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      for (const folder of folders)
        await transaction.executeAsync(new SqlQuery(statement, [folder]));
    });
  }
}
