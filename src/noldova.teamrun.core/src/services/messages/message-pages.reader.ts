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
    const places = await DatabaseDamage.recoverAsync<readonly DataRecord[] | null>(() => this.table.queryDamagedAsync(read.places),
      t => Promise.resolve(this.leaveOut(read.chatId, t)));
    if (Object.isNull(places))
      return new ReplyRows([], true);
    const ids = await this.idsAsync(read.chatId);
    const records: DataRecord[] = [];
    const parts = places.length === 0 ? [] : [places.map(t => t.readInteger(Resources.sequenceColumn))];
    let hasUnreadable = false;
    for (let part = parts.pop(); !Object.isUndefined(part) && records.length < read.limit; part = parts.pop()) {
      const found = await this.readPartAsync(read, part, read.limit - records.length, ids);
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

  private readPartAsync(read: ReplyPageRead, part: readonly number[], limit: number, ids: ReadonlyMap<number, string>): Promise<readonly DataRecord[] | null> {
    const [place, ...others] = part;
    return DatabaseDamage.recoverAsync<readonly DataRecord[] | null>(() => this.table.queryDamagedAsync(read.queryAt(part, limit)),
      t => Object.isUndefined(place) || others.length > 0 ? Promise.resolve(null) : this.readAloneAsync(read, place, MessagePagesReader.nameAt(ids, read.chatId, place), t));
  }

  private readAloneAsync(read: ReplyPageRead, place: number, name: string, error: unknown): Promise<readonly DataRecord[] | null> {
    const leaveOutAsync = (reason: unknown): Promise<null> => Promise.resolve(this.leaveOut(name, reason));
    return read.isOfPlans ? DatabaseDamage.recoverAsync<readonly DataRecord[] | null>(() => this.readPlanAsync(read, place), leaveOutAsync) : leaveOutAsync(error);
  }

  private async readPlanAsync(read: ReplyPageRead, place: number): Promise<readonly DataRecord[]> {
    const found = await this.table.queryDamagedAsync(read.planAt(place));
    for (const later of await this.table.queryDamagedAsync(read.laterPlansOf(place))) {
      const replaced = read.replacedAt(place, later.readInteger(Resources.sequenceColumn));
      if ((await DatabaseDamage.recoverAsync(() => this.table.queryDamagedAsync(replaced), () => Promise.resolve([]))).length > 0)
        return [];
    }
    return found;
  }

  private leaveOut(name: string, error: unknown): null {
    this.table.reader.noteUnreadable(name, error);
    return null;
  }

  private async readSinglyAsync(read: MessagePageRead, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    const ids = await this.idsAsync(read.chatId);
    const records: DataRecord[] = [];
    let length = 0;
    for (const place of await this.table.queryAsync(read.places, undefined, signal)) {
      await StepPace.hearStopAsync(signal);
      const sequence = place.readInteger(Resources.sequenceColumn);
      const found = await DatabaseDamage.recoverAsync(() => this.table.queryDamagedAsync(read.queryAt(sequence), signal),
        error => Promise.resolve([this.standIn(MessagePagesReader.nameAt(ids, read.chatId, sequence), read.chatId, sequence, error)]));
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

  private static nameAt(ids: ReadonlyMap<number, string>, chatId: string, sequence: number): string {
    return ids.get(sequence) ?? Resources.formatMessagePlace(chatId, sequence);
  }

  private static timeOf(id: string): string {
    const [, high, low] = Resources.timedIdPattern.exec(id) ?? [];
    return new Date(Object.isUndefined(high) || Object.isUndefined(low) ? 0 : Number.parseInt(`${high}${low}`, 16)).toISOString();
  }
}
