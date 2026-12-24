/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DataRecord, type DataValue } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { MessagePageRead } from "../../models/message-page-read.js";
import type { MessageQuery } from "../../models/message-query.js";
import type { ReplyPageRead } from "../../models/reply-page-read.js";
import { ReplyRows } from "../../models/reply-rows.js";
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

  public async readAsync(read: MessagePageRead, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    return DatabaseDamage.recoverAsync(() => this.table.queryAsync(read.query, undefined, signal), () => this.readSinglyAsync(read, signal));
  }

  public async readRepliesAsync(read: ReplyPageRead): Promise<ReplyRows> {
    const places = await this.readableAsync(read.places);
    if (Object.isNull(places))
      return new ReplyRows([], true);
    const records: DataRecord[] = [];
    const parts = places.length === 0 ? [] : [places.map(t => t.readInteger(Resources.sequenceColumn))];
    let hasUnreadable = false;
    for (let part = parts.pop(); !Object.isUndefined(part) && records.length < read.limit; part = parts.pop()) {
      const found = await this.readableAsync(read.queryAt(part, read.limit - records.length));
      if (!Object.isNull(found))
        records.push(...found);
      else if (part.length === 1)
        hasUnreadable = true;
      else {
        const middle = Math.ceil(part.length / 2);
        parts.push(part.slice(middle), part.slice(0, middle));
      }
    }
    return new ReplyRows(records, hasUnreadable);
  }

  private readableAsync(query: MessageQuery): Promise<readonly DataRecord[] | null> {
    return DatabaseDamage.recoverAsync<readonly DataRecord[] | null>(() => this.table.queryDamagedAsync(query), () => Promise.resolve(null));
  }

  private async readSinglyAsync(read: MessagePageRead, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    const ids = await this.idsAsync(read.chatId);
    const records: DataRecord[] = [];
    let length = 0;
    for (const place of await this.table.queryAsync(read.places, undefined, signal)) {
      await StepPace.hearStopAsync(signal);
      const sequence = place.readInteger(Resources.sequenceColumn);
      const found = await DatabaseDamage.recoverAsync(() => this.table.queryDamagedAsync(read.queryAt(sequence), signal),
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
    const records = await DatabaseDamage.recoverAsync(() => this.context.database.connection.queryAsync(query), () => Promise.resolve([]));
    return new Map(records.map(t => [t.readInteger(Resources.sequenceColumn), t.readString(Resources.idColumn)]));
  }

  private static timeOf(id: string): string {
    const [, high, low] = Resources.timedIdPattern.exec(id) ?? [];
    return new Date(Object.isUndefined(high) || Object.isUndefined(low) ? 0 : Number.parseInt(`${high}${low}`, 16)).toISOString();
  }
}
