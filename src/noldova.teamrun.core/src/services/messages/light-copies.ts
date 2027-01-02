/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";

import { ExpandedRecord } from "../../models/expanded-record.js";
import { Guid } from "../../models/guid.js";
import { LightRow } from "../../models/light-row.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import { StepPace } from "../step-pace.js";
import { UnflushedTransaction } from "../unflushed-transaction.js";
import type { MessageTable } from "./message-table.js";
import { StoredMessageReader } from "./stored-message.reader.js";
import { StoredValues } from "./stored-values.js";

export class LightCopies {
  private readonly connection: SqlConnection;
  private readonly table: MessageTable;

  public constructor(connection: SqlConnection, table: MessageTable) {
    this.connection = connection;
    this.table = table;
  }

  public async listChatsAsync(): Promise<readonly string[]> {
    return (await this.connection.queryAsync(new SqlQuery(Resources.selectListedChatIds))).map(t => t.readString(Resources.idColumn));
  }

  public async listLackingAsync(chatId: string, skipped: readonly string[]): Promise<readonly string[]> {
    const query = new MessageQuery(Resources.selectLackingCopies, [chatId, Resources.lightCopiesPerChat, Resources.lightCopyFormat,
      Resources.tooLongCopyFormat, Resources.lackingCopiesLimit + skipped.length, JSON.stringify(skipped)], MessageReach.none);
    const records = await this.table.queryAsync(query);
    return records.map(t => t.readString(Resources.idColumn));
  }

  public async keepAsync(messageId: string): Promise<boolean> {
    await StepPace.yieldAsync();
    const token = Guid.createVersion7().toString();
    const claim = new MessageQuery(Resources.claimMessageLight, [token, messageId], MessageReach.none);
    if (await UnflushedTransaction.runAsync(this.connection, t => this.table.executeAsync(claim, t)) === 0)
      return false;
    const [record] = await this.connection.queryAsync(new MessageQuery(Resources.selectMessageById, [messageId], MessageReach.none).query);
    if (Object.isUndefined(record))
      return false;
    const row = new LightRow(record, false);
    const json = await this.copyOfAsync(record, row);
    if (Object.isNull(json))
      return false;
    await StepPace.yieldAsync();
    await UnflushedTransaction.runAsync(this.connection, t => this.publishAsync(record, row, json, token, t));
    return true;
  }

  private async copyOfAsync(record: DataRecord, row: LightRow): Promise<string | null> {
    if (!row.isReadable)
      return null;
    const shown = row.isCut ? row.lightRecord() : row.whole;
    const read = await this.table.stored.expandAsync([shown], this.connection);
    const [copied] = read.map(t => StoredMessageReader.strictOf(t)).filter(t => !Object.isNull(t))
      .map(t => row.isCut ? row.cutOf(row.lightOf(t)) : record.readString(Resources.jsonColumn));
    if (Object.isUndefined(copied))
      return null;
    return this.withValuesAsync(record, copied);
  }

  private async withValuesAsync(record: DataRecord, json: string): Promise<string> {
    if (!StoredValues.isStored(json))
      return json;
    const read = await this.table.stored.expandAsync([new ExpandedRecord(record, StoredValues.messageOf(json))], this.connection);
    return read.map(t => t.readString(Resources.jsonColumn)).find(t => t.length <= Resources.wholeCopyLength && !StoredValues.isStored(t)) ?? json;
  }

  private async publishAsync(record: DataRecord, row: LightRow, json: string, token: string, transaction: SqlTransaction): Promise<void> {
    const chatId = record.readString(Resources.chatIdColumn);
    const isTooLong = json.length > Resources.longestLightCopy;
    const isPublished = await transaction.executeAsync(new SqlQuery(Resources.publishMessageLight,
      [row.length, row.height, Number(row.isFolded), Number(row.closesLineShown), Number(!row.isCut), isTooLong ? null : json,
        isTooLong ? Resources.tooLongCopyFormat : Resources.lightCopyFormat, chatId, row.sequence, row.id, token])) > 0;
    if (isPublished)
      await this.table.executeAsync(new MessageQuery(Resources.pruneMessageLights,
        [chatId, chatId, Resources.lightCopiesPerChat - 1], MessageReach.none), transaction);
  }
}
