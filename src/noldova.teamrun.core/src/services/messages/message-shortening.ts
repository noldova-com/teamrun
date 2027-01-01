/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";

import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagePreparer } from "../../interfaces/i-message-preparer.js";
import type { PreparedMessage } from "../../models/prepared-message.js";
import { Resources } from "../../resources.js";
import type { DiskRoom } from "../disk-room.js";
import { StepPace } from "../step-pace.js";
import { UnflushedTransaction } from "../unflushed-transaction.js";
import { DatabaseDamage } from "./database-damage.js";
import type { LightCopies } from "./light-copies.js";
import { MessagePreparer } from "./message-preparer.js";
import type { StoredValues } from "./stored-values.js";
import { WorkerMessagePreparer } from "./worker-message-preparer.js";

export class MessageShortening implements AsyncDisposable {
  private readonly connection: SqlConnection;
  private readonly stored: StoredValues;
  private readonly copies: LightCopies;
  private readonly room: DiskRoom;
  private readonly log: ILog | null;
  private readonly pace: StepPace;
  private readonly createPreparer: () => IMessagePreparer;
  private readonly stop: AbortController = new AbortController();
  private readonly failed: Set<string> = new Set();
  private readonly passed: Set<string> = new Set();
  private readonly chats: Set<string> = new Set();
  private readonly damaged: Set<string> = new Set();
  private older: readonly string[] | null = [];
  private running: Promise<void> = Promise.resolve();
  private isRunning: boolean = false;
  private isPending: boolean = false;

  public constructor(connection: SqlConnection, stored: StoredValues, copies: LightCopies, room: DiskRoom, log: ILog | null = null,
    pace: StepPace = new StepPace(),
    createPreparer: () => IMessagePreparer = () => new MessagePreparer(stored, new WorkerMessagePreparer(stored.threshold))) {
    this.connection = connection;
    this.stored = stored;
    this.copies = copies;
    this.room = room;
    this.log = log;
    this.pace = pace;
    this.createPreparer = createPreparer;
  }

  public start(): void {
    this.isPending = true;
    if (this.isRunning || this.stop.signal.aborted)
      return;
    this.isRunning = true;
    this.running = this.runAsync(this.stop.signal);
  }

  public keepCopies(chatId: string, messageId: string | null = null): void {
    if (!Object.isNull(messageId))
      this.passed.delete(messageId);
    this.chats.add(chatId);
    this.start();
  }

  public renewCopy(messageId: string): void {
    this.damaged.add(messageId);
    this.start();
  }

  public fillCopies(): void {
    this.older = null;
    this.start();
  }

  public async whenEndedAsync(): Promise<void> {
    await this.running;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.stop.abort();
    await this.running;
  }

  private async runAsync(signal: AbortSignal): Promise<void> {
    try {
      const preparer = this.createPreparer();
      while (this.isPending && !signal.aborted) {
        this.isPending = false;
        while (!signal.aborted && await this.shortenNextAsync(preparer, signal))
          await StepPace.yieldAsync();
        while (!signal.aborted && !this.isPending && await this.copyNextAsync(signal))
          await StepPace.yieldAsync();
      }
    }
    catch (error) {
      if (!signal.aborted)
        this.log?.write(Resources.formatMessagesNotShortened(Resources.formatDatabaseFailure(error)));
    }
    finally {
      this.isRunning = false;
    }
  }

  private async shortenNextAsync(preparer: IMessagePreparer, signal: AbortSignal): Promise<boolean> {
    const [next] = await this.connection.queryAsync(new SqlQuery(Resources.selectUnshortenedMessage, [JSON.stringify([...this.failed])]));
    if (Object.isUndefined(next))
      return false;
    const id = next.readString(Resources.idColumn);
    const json = next.readString(Resources.jsonColumn);
    this.room.require();
    const prepared = await this.prepareAsync(id, json, preparer, signal);
    if (Object.isNull(prepared))
      return true;
    const started = performance.now();
    await DatabaseDamage.recoverAsync(() => UnflushedTransaction.runAsync(this.connection, t => this.swapAsync(id, json, prepared, t)),
      async error => this.skip(id, error));
    await this.pace.restAsync(performance.now() - started, signal);
    return true;
  }

  private async copyNextAsync(signal: AbortSignal): Promise<boolean> {
    const [damaged] = this.damaged;
    if (!Object.isUndefined(damaged)) {
      this.damaged.delete(damaged);
      await this.keepCopyAsync(damaged, signal);
      return true;
    }
    const [opened] = this.chats;
    if (Object.isUndefined(opened))
      this.older ??= await this.copies.listChatsAsync();
    const chatId = opened ?? this.older?.[0];
    if (Object.isUndefined(chatId))
      return false;
    this.chats.delete(chatId);
    const looked = performance.now();
    const lacking = await this.copies.listLackingAsync(chatId, [...this.failed, ...this.passed]);
    await this.pace.restAsync(performance.now() - looked, signal);
    if (lacking.length === 0)
      this.older = this.older?.filter(t => t !== chatId) ?? null;
    else if (!Object.isUndefined(opened))
      this.chats.add(chatId);
    for (const id of lacking) {
      if (signal.aborted || this.isPending)
        break;
      await this.keepCopyAsync(id, signal);
    }
    return true;
  }

  private async keepCopyAsync(id: string, signal: AbortSignal): Promise<void> {
    this.room.require();
    const started = performance.now();
    await DatabaseDamage.recoverAsync(async () => {
      if (!await this.copies.keepAsync(id))
        this.passed.add(id);
    }, async error => this.skip(id, error));
    await this.pace.restAsync(performance.now() - started, signal);
  }

  private async prepareAsync(id: string, json: string, preparer: IMessagePreparer, signal: AbortSignal): Promise<PreparedMessage | null> {
    try {
      return await preparer.prepareAsync(json, signal);
    }
    catch (error) {
      signal.throwIfAborted();
      this.skip(id, error);
      return null;
    }
  }

  private skip(id: string, error: unknown): void {
    this.failed.add(id);
    this.log?.write(Resources.formatMessageNotShortened(Resources.formatDatabaseFailure(error)));
  }

  private async swapAsync(id: string, json: string, prepared: PreparedMessage, transaction: SqlTransaction): Promise<void> {
    const same = await transaction.queryAsync(new SqlQuery(Resources.selectSameMessage, [id, json]));
    const [found] = same;
    if (Object.isUndefined(found) || !await this.stored.storeAsync(id, prepared, transaction))
      return;
    await transaction.executeAsync(new SqlQuery(Resources.compactMessage, [prepared.json, prepared.storedLength, id]));
    this.chats.add(found.readString(Resources.chatIdColumn));
  }
}
