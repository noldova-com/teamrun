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
import { Chat, ChatArchive } from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../../enums/change-entity.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class ArchivedChats {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async archiveAsync(chat: Chat, transaction: SqlTransaction): Promise<Chat> {
    return chat.isArchived ? chat : this.storeAsync(chat.withArchive(new ChatArchive(new Date().toISOString())), transaction);
  }

  public takeBackAsync(chatId: string, transaction: SqlTransaction): Promise<Chat | null> {
    return this.takeBackFoundAsync(new SqlQuery(Resources.selectArchivedChat, [chatId]), transaction);
  }

  public takeBackOfApprovalAsync(approvalId: string, transaction: SqlTransaction): Promise<Chat | null> {
    return this.takeBackFoundAsync(new SqlQuery(Resources.selectArchivedChatOfApproval, [approvalId]), transaction);
  }

  public async noteReplyAsync(chatId: string, endedAt: string, transaction: SqlTransaction): Promise<void> {
    await this.changeAsync(new SqlQuery(Resources.selectArchivedChat, [chatId]), t => t?.withReply(endedAt), transaction);
  }

  public async seeAsync(chatId: string, transaction: SqlTransaction): Promise<void> {
    await this.changeAsync(new SqlQuery(Resources.selectArchivedChat, [chatId]), t => t?.seen(new Date().toISOString()), transaction);
  }

  private takeBackFoundAsync(query: SqlQuery, transaction: SqlTransaction): Promise<Chat | null> {
    return this.changeAsync(query, () => null, transaction);
  }

  private async changeAsync(query: SqlQuery, change: (archive: ChatArchive | null) => ChatArchive | null | undefined,
    transaction: SqlTransaction): Promise<Chat | null> {
    const [record] = await transaction.queryAsync(query);
    if (Object.isUndefined(record))
      return null;
    const chat = Chat.fromJson(JSON.parse(record.readString(Resources.jsonColumn)));
    const archive = change(chat.archive) ?? null;
    return archive === chat.archive ? chat : this.storeAsync(chat.withArchive(archive), transaction);
  }

  private async storeAsync(chat: Chat, transaction: SqlTransaction): Promise<Chat> {
    const json = JSON.stringify(chat.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateChatArchive, [json, chat.archive?.at ?? null, chat.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, chat.id, ChangeOperation.Update, json, transaction);
    return chat;
  }
}
