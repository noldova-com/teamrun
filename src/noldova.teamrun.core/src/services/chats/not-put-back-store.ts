/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader } from "@noldova/context.json";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { FilesNotPutBack, type NotPutBackDoneParams } from "@noldova/teamrun.protocol";

import { Guid } from "../../models/guid.js";
import { KeptFolder } from "../../models/kept-folder.js";
import { SeenFolder } from "../../models/seen-folder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class NotPutBackStore {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async listAsync(): Promise<readonly KeptFolder[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectNotPutBack)))
      .map(t => new KeptFolder(t.readString(Resources.identityColumn), FilesNotPutBack.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))),
        t.readString(Resources.versionColumn)));
  }

  public async keepAsync(identity: string, folders: readonly FilesNotPutBack[], others: readonly SeenFolder[]): Promise<boolean> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const seen = (await this.listSeenAsync(identity, transaction)).filter(t => !others.some(u => u.equals(t)));
      const added = folders.filter(t => !seen.some(u => u.covers(t)));
      for (const folder of added)
        await transaction.executeAsync(new SqlQuery(Resources.saveNotPutBack,
          [identity, folder.folder, JSON.stringify(folder.toJson()), Guid.createVersion7().toString()]));
      return added.length > 0;
    });
  }

  public async listSeenAsync(identity: string, transaction?: SqlTransaction): Promise<readonly SeenFolder[]> {
    return (await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectSeenNotPutBack, [identity])))
      .map(t => new SeenFolder(FilesNotPutBack.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))), t.readString(Resources.seenPathColumn),
        t.readString(Resources.seenMarkColumn)));
  }

  public async seeAsync({ identity, folder, path, version, mark }: NotPutBackDoneParams): Promise<void> {
    await this.context.database.connection.executeAsync(new SqlQuery(Resources.seeNotPutBack, [path, mark, identity, folder, version]));
  }

  public async removeAsync(identity: string, folders: readonly string[]): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      for (const folder of folders)
        await transaction.executeAsync(new SqlQuery(Resources.deleteNotPutBack, [identity, folder]));
    });
  }

  public async removeAllAsync(identity: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteAllNotPutBack, [identity]));
  }
}
