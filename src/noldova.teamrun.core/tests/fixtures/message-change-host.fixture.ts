/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeOperation } from "@noldova/context.data";
import { type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { ChangeEntity, DatabaseContext, type ILog, Resources } from "@noldova/teamrun.core";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { RecordedRests } from "./recorded-rests.fixture.js";
import { TemporaryDataDirectory } from "./temporary-data-directory.fixture.js";

export class MessageChangeHost implements AsyncDisposable {
  public static readonly DEEP: string = `${"{\"a\":".repeat(100)}{}${"}".repeat(100)}`;
  private static readonly TIME: string = "2026-11-01T00:00:00.000Z";
  private readonly directory: TemporaryDataDirectory;
  public readonly context: DatabaseContext;

  private constructor(directory: TemporaryDataDirectory, context: DatabaseContext) {
    this.directory = directory;
    this.context = context;
  }

  public static async createAsync(log: ILog | null = null): Promise<MessageChangeHost> {
    const directory = new TemporaryDataDirectory();
    const host = new MessageChangeHost(directory, await DatabaseContext.openAsync(directory.path, log, new RecordedRests()));
    await host.connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', ?, ?)",
      [MessageChangeHost.TIME, MessageChangeHost.TIME]));
    return host;
  }

  public get connection(): SqlConnection {
    return this.context.database.connection;
  }

  public static jsonOf(id: string, text: string = id): string {
    return JSON.stringify(new Message(id, "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, MessageChangeHost.TIME)], null, MessageChangeHost.TIME, null, MessageChangeHost.TIME).toJson());
  }

  public static idOf(id: string): string {
    return JSON.stringify({ id });
  }

  public async saveAsync(id: string, sequence: number, json: string = MessageChangeHost.jsonOf(id)): Promise<void> {
    await this.connection.executeAsync(new SqlQuery(
      "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, 'c1', ?, 'Completed', ?, ?, ?)",
      [id, sequence, json, MessageChangeHost.TIME, MessageChangeHost.TIME]));
  }

  public async copyAsync(id: string, operation: ChangeOperation = ChangeOperation.Insert, payload: string = MessageChangeHost.jsonOf(id)): Promise<void> {
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Message, id, operation, payload);
  }

  public async oweAsync(): Promise<void> {
    await this.connection.executeAsync(new SqlQuery(Resources.oweMessageChanges));
  }

  public async readPositionAsync(): Promise<number | null> {
    const [owed] = await this.connection.queryAsync(new SqlQuery(Resources.selectOwedMessageChanges));
    return owed?.readInteger(Resources.positionColumn) ?? null;
  }

  public async readFeedAsync(): Promise<readonly string[]> {
    return (await this.context.database.changeFeed.readAfterAsync(0, 10_000)).map(t => `${t.entityId} ${t.operation} ${t.payload}`);
  }

  public async readOwedAsync(): Promise<string> {
    return (await this.connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims))).map(t => t.readString(Resources.workColumn)).sort().join();
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.context[Symbol.asyncDispose]();
    this.directory[Symbol.dispose]();
  }
}
