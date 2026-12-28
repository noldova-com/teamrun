/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChangeOperation } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Chat } from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../../enums/change-entity.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class ArchivedChats {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async archiveAsync(chat: Chat, transaction: SqlTransaction): Promise<Chat> {
    return Object.isNull(chat.archivedAt) ? this.storeAsync(chat.withArchivedAt(new Date().toISOString()), transaction) : chat;
  }

  public takeBackAsync(chatId: string, transaction: SqlTransaction): Promise<Chat | null> {
    return this.takeBackFoundAsync(new SqlQuery(Resources.selectArchivedChat, [chatId]), transaction);
  }

  public takeBackOfApprovalAsync(approvalId: string, transaction: SqlTransaction): Promise<Chat | null> {
    return this.takeBackFoundAsync(new SqlQuery(Resources.selectArchivedChatOfApproval, [approvalId]), transaction);
  }

  private async takeBackFoundAsync(query: SqlQuery, transaction: SqlTransaction): Promise<Chat | null> {
    const [record] = await transaction.queryAsync(query);
    return Object.isUndefined(record) ? null
      : this.storeAsync(Chat.fromJson(JSON.parse(record.readString(Resources.jsonColumn))).withArchivedAt(null), transaction);
  }

  private async storeAsync(chat: Chat, transaction: SqlTransaction): Promise<Chat> {
    const json = JSON.stringify(chat.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateChatArchive, [json, chat.archivedAt, chat.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, chat.id, ChangeOperation.Update, json, transaction);
    return chat;
  }
}
