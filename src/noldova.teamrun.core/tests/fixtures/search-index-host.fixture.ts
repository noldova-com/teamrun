/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { type DatabaseContext, Resources } from "@noldova/teamrun.core";

import { StoredText } from "./stored-text.fixture.js";
import { TemporaryDataDirectory } from "./temporary-data-directory.fixture.js";
import { TestDatabase } from "./test-database.fixture.js";

export class SearchIndexHost implements AsyncDisposable {
  private static readonly TIME: string = "2026-11-01T00:00:00.000Z";
  private static readonly SELECT_DIFFERENCES: string =
    `SELECT count(*) AS count FROM (SELECT rowid AS id, ${Resources.formatMessageText("m")} AS text FROM messages m) e `
    + "FULL JOIN (SELECT rowid AS id, text FROM messageText) t ON t.id = e.id WHERE t.text IS NOT e.text OR t.id IS NULL OR e.id IS NULL";
  private readonly directory: TemporaryDataDirectory;
  public readonly context: DatabaseContext;

  private constructor(directory: TemporaryDataDirectory, context: DatabaseContext) {
    this.directory = directory;
    this.context = context;
  }

  public static async createAsync(): Promise<SearchIndexHost> {
    const directory = new TemporaryDataDirectory();
    const host = new SearchIndexHost(directory, await TestDatabase.openFlushedAsync(directory.path));
    await host.connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', ?, ?)",
      [SearchIndexHost.TIME, SearchIndexHost.TIME]));
    return host;
  }

  public get connection(): SqlConnection {
    return this.context.database.connection;
  }

  public async saveAsync(sequence: number, text: string): Promise<void> {
    await this.connection.executeAsync(SearchIndexHost.insertOf(sequence, text));
    await StoredText.indexAsync(this.connection, `m${sequence}`);
  }

  public async saveAllAsync(count: number, textOf: (sequence: number) => string): Promise<void> {
    await this.connection.runInTransactionAsync(async (t: SqlTransaction): Promise<void> => {
      for (let sequence = 1; sequence <= count; sequence++) {
        await t.executeAsync(SearchIndexHost.insertOf(sequence, textOf(sequence)));
        await StoredText.indexAsync(t, `m${sequence}`);
      }
    });
  }

  public async changeAsync(sequence: number, text: string): Promise<void> {
    await this.connection.executeAsync(new SqlQuery("UPDATE messages SET json = ? WHERE id = ?", [SearchIndexHost.jsonOf(text), `m${sequence}`]));
    await StoredText.indexAsync(this.connection, `m${sequence}`);
  }

  public async deleteAsync(sequence: number): Promise<void> {
    await this.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [`m${sequence}`]));
  }

  public async shiftIndexAsync(): Promise<void> {
    await this.connection.executeAsync(new SqlQuery("DELETE FROM messageText"));
    await this.connection.executeAsync(new SqlQuery(Resources.indexMessageText.replace("SELECT m.rowid,", "SELECT m.rowid + 3,")));
    await this.connection.queryAsync(new SqlQuery(Resources.oweIndex));
  }

  public async readPositionAsync(): Promise<number | null> {
    const [owed] = await this.connection.queryAsync(new SqlQuery(Resources.selectOwedIndex));
    return owed?.readInteger(Resources.positionColumn) ?? null;
  }

  public async countDifferencesAsync(): Promise<number> {
    const [row] = await this.connection.queryAsync(new SqlQuery(SearchIndexHost.SELECT_DIFFERENCES));
    return row?.readInteger("count") ?? -1;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.context[Symbol.asyncDispose]();
    this.directory[Symbol.dispose]();
  }

  private static insertOf(sequence: number, text: string): SqlQuery {
    return new SqlQuery("INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, 'c1', ?, 'Completed', ?, ?, ?)",
      [`m${sequence}`, sequence, SearchIndexHost.jsonOf(text), SearchIndexHost.TIME, SearchIndexHost.TIME]);
  }

  private static jsonOf(text: string): string {
    return JSON.stringify({ details: [{ kind: "Text", text }] });
  }
}
