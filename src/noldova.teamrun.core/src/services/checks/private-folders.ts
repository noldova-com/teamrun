/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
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
    await this.rememberListAsync(list, seen);
    try {
      const gone = await this.goneAsync(list, seen, null);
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
    await this.rememberListAsync(list, seen);
    if (await this.reader.isPrivateAsync(folder, list))
      return new PrivateStanding(PrivateStandingState.Private);
    try {
      const gone = await this.groupedAsync(await this.goneAsync(list, seen, folder));
      return new PrivateStanding(gone.length === 0 ? PrivateStandingState.Open : PrivateStandingState.Asked, gone);
    }
    catch {
      return new PrivateStanding(PrivateStandingState.Unreadable);
    }
  }

  public async keepAsync(folders: readonly string[]): Promise<void> {
    await this.requireFollowedAsync();
    await this.writer.addAsync(folders);
  }

  public async freeAsync(folder: PrivateFolder): Promise<void> {
    await this.requireFollowedAsync();
    await this.writer.removeAsync(list => this.waitingAsync(list, folder));
    await this.forgetAsync(folder.entries);
  }

  public async removeAsync({ place, entries }: PrivateFolder): Promise<void> {
    await this.requireFollowedAsync();
    await this.writer.removeAsync(async list => {
      const now = (await this.groupedAsync(list.folders)).find(t => t.place === place);
      if (Object.isUndefined(now) || now.entries.length !== entries.length || !now.entries.every(t => entries.includes(t)))
        throw new ServiceException(ErrorCode.Conflict, Resources.privateFolderNotListed, [...entries]);
      return [...now.entries, place];
    });
    await this.forgetAsync([...entries, place]);
  }

  private async requireFollowedAsync(): Promise<void> {
    if (!await PrivateFolderReader.followsAsync(await this.seenAsync()))
      throw new ServiceException(ErrorCode.Unavailable, Resources.privateFoldersUnreadable, []);
  }

  private async waitingAsync(list: PrivateFolderList, { place, entries }: PrivateFolder): Promise<readonly string[]> {
    if (list.state !== PrivateListState.Read || (await this.groupedAsync(entries)).some(t => t.place !== place)
      || await this.isAnyAsync(entries, t => this.isAnyAsync(list.folders, u => this.reader.holdsAsync(u, t))))
      throw new ServiceException(ErrorCode.Conflict, Resources.privateFoldersChanged, [...entries]);
    const seen = await this.seenAsync();
    return entries.filter(t => seen.includes(t));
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

  private async goneAsync(list: PrivateFolderList, seen: readonly string[], folder: string | null): Promise<readonly string[]> {
    const gone: string[] = [];
    for (const known of seen.filter(t => t !== Resources.seenPrivateList)) {
      if (await this.isAnyAsync(list.folders, t => this.reader.holdsAsync(t, known)))
        continue;
      if (list.freed.some(t => t.folder === known))
        await this.forgetAsync([known]);
      else if (Object.isNull(folder) || await this.reader.holdsAsync(known, folder) || await this.reader.holdsAsync(folder, known))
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
    return [...places].flatMap(([place, led]) => led.slice(0, 1).map(t => new PrivateFolder(t, place, led)));
  }

  private async isAnyAsync(folders: readonly string[], test: (folder: string) => Promise<boolean>): Promise<boolean> {
    for (const folder of folders)
      if (await test(folder))
        return true;
    return false;
  }

  private async seenAsync(): Promise<readonly string[]> {
    const rows = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectSeenPrivateFolders));
    return rows.map(t => t.readString(Resources.folderField));
  }

  private async rememberListAsync(list: PrivateFolderList, seen: readonly string[]): Promise<void> {
    if (list.state !== PrivateListState.Read)
      return;
    const known = [Resources.seenPrivateList, ...list.folders, ...await this.realOfAsync(list.folders)];
    await this.rememberAsync(known.filter(t => !seen.includes(t)));
  }

  private async realOfAsync(folders: readonly string[]): Promise<readonly string[]> {
    try {
      return await Promise.all(folders.map(PrivateFolderReader.realAsync));
    }
    catch {
      return [];
    }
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
