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
import { type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { ChangeEntity, DatabaseContext, type ILog, type IStoredKeyHider, type ITimer, Resources } from "@noldova/teamrun.core";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { RecordedRests } from "./recorded-rests.fixture.js";
import { TemporaryDataDirectory } from "./temporary-data-directory.fixture.js";

export class MessageChangeHost implements AsyncDisposable {
  public static readonly DEEP: string = `${"{\"a\":".repeat(100)}{}${"}".repeat(100)}`;
  private static readonly SHARED_MEMORY: string = "-shm";
  private static readonly LOG: string = "-wal";
  private static readonly LOG_HEADER_BYTES: number = 32;
  private static readonly FRAME_HEADER_BYTES: number = 24;
  private static readonly PAGE_SIZE_OFFSET: number = 8;
  private static readonly TIME: string = "2026-11-01T00:00:00.000Z";
  private static readonly SAVE: string =
    "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, 'c1', ?, 'Completed', ?, ?, ?)";
  private static empty: Promise<Buffer> | null = null;
  private readonly directory: TemporaryDataDirectory;
  public readonly context: DatabaseContext;
  private readonly keyHider: IStoredKeyHider | null;

  private constructor(directory: TemporaryDataDirectory, context: DatabaseContext, keyHider: IStoredKeyHider | null) {
    this.directory = directory;
    this.context = context;
    this.keyHider = keyHider;
  }

  public static async createAsync(log: ILog | null = null, timer: ITimer = new RecordedRests(), keyHider: IStoredKeyHider | null = null): Promise<MessageChangeHost> {
    MessageChangeHost.empty ??= MessageChangeHost.makeEmptyAsync();
    const empty = await MessageChangeHost.empty;
    const directory = new TemporaryDataDirectory();
    writeFileSync(join(directory.path, Resources.databaseFileName), empty);
    return new MessageChangeHost(directory, await DatabaseContext.openAsync(directory.path, log, timer, undefined, keyHider), keyHider);
  }

  public holdsText(text: string): boolean {
    return [String.empty, MessageChangeHost.LOG].some(t => readFileSync(join(this.directory.path, `${Resources.databaseFileName}${t}`)).includes(text));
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
    return new MessageChangeHost(directory, await DatabaseContext.openAsync(directory.path, null, new RecordedRests(), undefined, this.keyHider), this.keyHider);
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
    await this.connection.executeAsync(new SqlQuery(MessageChangeHost.SAVE, [id, sequence, json, MessageChangeHost.TIME, MessageChangeHost.TIME]));
  }

  public async saveNumberedAsync(messages: readonly string[]): Promise<void> {
    await this.connection.runInTransactionAsync(async t => {
      for (const [i, json] of messages.entries())
        await t.executeAsync(new SqlQuery(MessageChangeHost.SAVE, [`m${i}`, i, json, MessageChangeHost.TIME, MessageChangeHost.TIME]));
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

  public async readOwedAsync(): Promise<string> {
    return (await this.connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims))).map(t => t.readString(Resources.workColumn)).sort().join();
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.context[Symbol.asyncDispose]();
    this.directory[Symbol.dispose]();
  }

  private static async makeEmptyAsync(): Promise<Buffer> {
    using directory = new TemporaryDataDirectory();
    {
      await using context = await DatabaseContext.openAsync(directory.path, null);
      await context.database.connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', ?, ?)",
        [MessageChangeHost.TIME, MessageChangeHost.TIME]));
      await context.database.connection.queryAsync(new SqlQuery("PRAGMA wal_checkpoint(TRUNCATE)"));
    }
    return readFileSync(join(directory.path, Resources.databaseFileName));
  }

  private get logFile(): string {
    return join(this.directory.path, `${Resources.databaseFileName}${MessageChangeHost.LOG}`);
  }

  private static frameBytesOf(log: Buffer): number {
    return MessageChangeHost.FRAME_HEADER_BYTES + log.readUInt32BE(MessageChangeHost.PAGE_SIZE_OFFSET);
  }
}
