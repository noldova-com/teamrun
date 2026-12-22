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
import { MessagePreparer } from "./message-preparer.js";
import type { StoredValues } from "./stored-values.js";
import { WorkerMessagePreparer } from "./worker-message-preparer.js";

export class MessageShortening implements AsyncDisposable {
  private readonly connection: SqlConnection;
  private readonly stored: StoredValues;
  private readonly room: DiskRoom;
  private readonly log: ILog | null;
  private readonly pace: StepPace;
  private readonly createPreparer: () => IMessagePreparer;
  private readonly stop: AbortController = new AbortController();
  private readonly failed: Set<string> = new Set();
  private running: Promise<void> = Promise.resolve();
  private isRunning: boolean = false;
  private isPending: boolean = false;

  public constructor(connection: SqlConnection, stored: StoredValues, room: DiskRoom, log: ILog | null = null, pace: StepPace = new StepPace(),
    createPreparer: () => IMessagePreparer = () => new MessagePreparer(stored, new WorkerMessagePreparer(stored.threshold))) {
    this.connection = connection;
    this.stored = stored;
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
    if (same.length > 0 && await this.stored.storeAsync(id, prepared, transaction))
      await transaction.executeAsync(new SqlQuery(Resources.compactMessage, [prepared.json, prepared.storedLength, id]));
  }
}
