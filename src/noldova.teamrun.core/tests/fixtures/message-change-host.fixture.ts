/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { ChangeOperation } from "@noldova/context.data";
import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { ChangeEntity, DatabaseContext, type ILog, type ITimer, Resources } from "@noldova/teamrun.core";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { RecordedRests } from "./recorded-rests.fixture.js";
import { TemporaryDataDirectory } from "./temporary-data-directory.fixture.js";
import { TestDatabase } from "./test-database.fixture.js";

export class MessageChangeHost implements AsyncDisposable {
  public static readonly DEEP: string = `${"{\"a\":".repeat(100)}{}${"}".repeat(100)}`;
  private static readonly SHARED_MEMORY: string = "-shm";
  private static readonly LOG: string = "-wal";
  private static readonly LOG_HEADER_BYTES: number = 32;
  private static readonly FRAME_HEADER_BYTES: number = 24;
  private static readonly PAGE_SIZE_OFFSET: number = 8;
  private static readonly TIME: string = "2026-11-01T00:00:00.000Z";
  private readonly directory: TemporaryDataDirectory;
  public readonly context: DatabaseContext;

  private constructor(directory: TemporaryDataDirectory, context: DatabaseContext) {
    this.directory = directory;
    this.context = context;
  }

  public static async createAsync(log: ILog | null = null, timer: ITimer = new RecordedRests()): Promise<MessageChangeHost> {
    const directory = new TemporaryDataDirectory();
    const host = new MessageChangeHost(directory, await TestDatabase.openFlushedAsync(directory.path, log, timer));
    await host.connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', ?, ?)",
      [MessageChangeHost.TIME, MessageChangeHost.TIME]));
    return host;
  }

  public countLogFrames(): number {
    const log = readFileSync(this.logFile);
    return (log.length - MessageChangeHost.LOG_HEADER_BYTES) / MessageChangeHost.frameBytesOf(log);
  }

  public async openCopyAsync(lostFrame: number | null = null): Promise<MessageChangeHost> {
    const directory = new TemporaryDataDirectory();
    cpSync(this.directory.path, directory.path, { recursive: true, filter: t => !t.endsWith(MessageChangeHost.SHARED_MEMORY) });
    if (!Object.isNull(lostFrame)) {
      const log = readFileSync(this.logFile);
      const start = MessageChangeHost.LOG_HEADER_BYTES + lostFrame * MessageChangeHost.frameBytesOf(log);
      log.fill(0, start, start + MessageChangeHost.frameBytesOf(log));
      writeFileSync(join(directory.path, `${Resources.databaseFileName}${MessageChangeHost.LOG}`), log);
    }
    return new MessageChangeHost(directory, await DatabaseContext.openAsync(directory.path, null, new RecordedRests()));
  }

  public get connection(): SqlConnection {
    return this.context.database.connection;
  }

  public static jsonOf(id: string, text: string = id): string {
    return JSON.stringify(new Message(id, "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, MessageChangeHost.TIME)], null, MessageChangeHost.TIME, null, MessageChangeHost.TIME).toJson());
  }

  public static headerOf(id: string): string {
    return JSON.stringify(Message.fromJson(JSON.parse(MessageChangeHost.jsonOf(id))).withDetails([], false).toJson());
  }

  public static idOf(id: string): string {
    return JSON.stringify({ id });
  }

  public async saveAsync(id: string, sequence: number, json: string = MessageChangeHost.jsonOf(id)): Promise<void> {
    await this.connection.executeAsync(MessageChangeHost.insertOf(id, sequence, json));
  }

  public async saveAllAsync(ids: readonly string[], jsonOf: (id: string) => string): Promise<void> {
    await this.connection.runInTransactionAsync(async (t: SqlTransaction): Promise<void> => {
      for (const [i, id] of ids.entries())
        await t.executeAsync(MessageChangeHost.insertOf(id, i + 1, jsonOf(id)));
    });
  }

  public async saveAllWithCopiesAsync(ids: readonly string[]): Promise<void> {
    await this.connection.runInTransactionAsync(async (t: SqlTransaction): Promise<void> => {
      for (const [i, id] of ids.entries()) {
        await t.executeAsync(MessageChangeHost.insertOf(id, i + 1, MessageChangeHost.jsonOf(id)));
        await this.context.database.changeFeed.appendAsync(ChangeEntity.Message, id, ChangeOperation.Insert, MessageChangeHost.jsonOf(id), t);
      }
    });
  }

  public async copyAsync(id: string, operation: ChangeOperation = ChangeOperation.Insert, payload: string = MessageChangeHost.jsonOf(id)): Promise<void> {
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Message, id, operation, payload);
  }

  public async waitAsync(id: string, position: number, json: string): Promise<void> {
    await this.connection.executeAsync(new SqlQuery(Resources.upsertOpenReplyStep, [position, json, MessageChangeHost.TIME, id]));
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

  public async readMessagesAsync(): Promise<readonly string[]> {
    return (await this.connection.queryAsync(new SqlQuery("SELECT json FROM messages ORDER BY sequence"))).map(t => t.readString(Resources.jsonColumn));
  }

  public async readKeptValuesAsync(): Promise<string> {
    const statement = "SELECT (SELECT count(*) FROM messageContents) || ' values, ' || (SELECT count(*) FROM messageContentUses WHERE contentId > 0) || ' uses: ' "
      + "|| (SELECT coalesce(group_concat(id), '') FROM (SELECT m.id FROM messages m JOIN messageContentUses u ON u.messageId = m.id "
      + "JOIN messageContents c ON c.id = u.contentId WHERE instr(m.json, c.hash) > 0 ORDER BY m.sequence)) AS text";
    return (await this.connection.queryAsync(new SqlQuery(statement))).map(t => t.readString(Resources.textColumn)).join();
  }

  public async readOwedAsync(): Promise<string> {
    return (await this.connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims))).map(t => t.readString(Resources.workColumn)).sort().join();
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.context[Symbol.asyncDispose]();
    this.directory[Symbol.dispose]();
  }

  private get logFile(): string {
    return join(this.directory.path, `${Resources.databaseFileName}${MessageChangeHost.LOG}`);
  }

  private static insertOf(id: string, sequence: number, json: string): SqlQuery {
    return new SqlQuery("INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, 'c1', ?, 'Completed', ?, ?, ?)",
      [id, sequence, json, MessageChangeHost.TIME, MessageChangeHost.TIME]);
  }

  private static frameBytesOf(log: Buffer): number {
    return MessageChangeHost.FRAME_HEADER_BYTES + log.readUInt32BE(MessageChangeHost.PAGE_SIZE_OFFSET);
  }
}
