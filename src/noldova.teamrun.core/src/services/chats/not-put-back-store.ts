/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader } from "@noldova/context.json";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { FilesNotPutBack } from "@noldova/teamrun.protocol";

import { SeenFolder } from "../../models/seen-folder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class NotPutBackStore {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async listAsync(identity: string): Promise<readonly FilesNotPutBack[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectNotPutBack, [identity])))
      .map(t => FilesNotPutBack.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))));
  }

  public async keepAsync(identity: string, folders: readonly FilesNotPutBack[]): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      for (const folder of folders)
        await transaction.executeAsync(new SqlQuery(Resources.saveNotPutBack, [identity, folder.folder, JSON.stringify(folder.toJson())]));
    });
  }

  public async listSeenAsync(identity: string): Promise<readonly SeenFolder[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectSeenNotPutBack, [identity])))
      .map(t => new SeenFolder(FilesNotPutBack.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))), t.readString(Resources.seenPathColumn),
        t.readString(Resources.seenMarkColumn)));
  }

  public async seeAsync(identity: string, folder: string, path: string, mark: string): Promise<void> {
    await this.context.database.connection.executeAsync(new SqlQuery(Resources.seeNotPutBack, [path, mark, identity, folder]));
  }

  public async removeAllAsync(identity: string, transaction?: SqlTransaction): Promise<void> {
    await (transaction ?? this.context.database.connection).executeAsync(new SqlQuery(Resources.deleteAllNotPutBack, [identity]));
  }
}
