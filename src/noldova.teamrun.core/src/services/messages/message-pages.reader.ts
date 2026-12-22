/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DataRecord, type DataValue } from "@noldova/context.data";
import { type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { MessagePageRead } from "../../models/message-page-read.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { StepPace } from "../step-pace.js";
import { DatabaseDamage } from "./database-damage.js";
import type { MessageTable } from "./message-table.js";

export class MessagePagesReader {
  private readonly context: DatabaseContext;
  private readonly table: MessageTable;

  public constructor(context: DatabaseContext) {
    this.context = context;
    this.table = context.messageTable;
  }

  private get connection(): SqlConnection {
    return this.context.database.connection;
  }

  public async readAsync(read: MessagePageRead, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    return DatabaseDamage.recoverAsync(() => this.table.queryAsync(read.query, undefined, signal), () => this.readSinglyAsync(read, signal));
  }

  private async readSinglyAsync(read: MessagePageRead, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    await DatabaseDamage.recoverAsync(() => this.table.joinChatAsync(read.chatId), () => Promise.resolve());
    const ids = await this.idsAsync(read.chatId);
    const records: DataRecord[] = [];
    let length = 0;
    for (const place of await this.connection.queryAsync(read.places)) {
      await StepPace.hearStopAsync(signal);
      const sequence = place.readInteger(Resources.sequenceColumn);
      const query = new SqlQuery(Resources.selectMessageBySequence, [read.chatId, sequence]);
      const found = await DatabaseDamage.recoverAsync(async () => this.table.stored.expandAsync(await this.connection.queryAsync(query),
        this.connection, signal, true),
        error => Promise.resolve([this.standIn(ids.get(sequence) ?? Resources.formatMessagePlace(read.chatId, sequence), read.chatId, sequence, error)]));
      length += found.reduce((sum, t) => sum + Math.min(read.messageLength, Buffer.byteLength(t.readString(Resources.jsonColumn), Resources.utf8Encoding)), 0);
      if (records.length > 0 && length > read.readLength)
        break;
      records.push(...found);
    }
    return records;
  }

  private standIn(id: string, chatId: string, sequence: number, error: unknown): DataRecord {
    this.table.reader.noteUnreadable(id, error);
    const at = MessagePagesReader.timeOf(id);
    const note = new MessageDetail(0, DetailKind.Note, Resources.storedMessageDamaged, { [ProtocolResources.storedJsonField]: String.empty }, at);
    const message = new Message(id, chatId, sequence, MessageAuthor.TeamRun, null, MessageStatus.Completed, [note], null, at, null, at);
    return new DataRecord(new Map<string, DataValue>([
      [Resources.idColumn, id], [Resources.chatIdColumn, chatId], [Resources.sequenceColumn, sequence], [Resources.createdAtColumn, at],
      [Resources.jsonColumn, JSON.stringify(message.toJson())]
    ]));
  }

  private async idsAsync(chatId: string): Promise<ReadonlyMap<number, string>> {
    const query = new SqlQuery(Resources.selectMessageFactIds, [chatId]);
    const records = await DatabaseDamage.recoverAsync(() => this.connection.queryAsync(query), () => Promise.resolve([]));
    return new Map(records.map(t => [t.readInteger(Resources.sequenceColumn), t.readString(Resources.idColumn)]));
  }

  private static timeOf(id: string): string {
    const [, high, low] = Resources.timedIdPattern.exec(id) ?? [];
    return new Date(Object.isUndefined(high) || Object.isUndefined(low) ? 0 : Number.parseInt(`${high}${low}`, 16)).toISOString();
  }
}
