/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { type Message, MessageAuthor, MessageStatus, ReplyDivision, Work, WorkingReply, WorkList } from "@noldova/teamrun.protocol";

import { JsonObjects } from "../../models/json-objects.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { ReplyOrigins } from "../engine/reply-origins.js";

export class WorkStore {
  private readonly context: DatabaseContext;
  private readonly listeners: Set<(isRemoved: boolean) => void> = new Set();

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async addAsync(message: Message, originId: string | null, transaction: SqlTransaction): Promise<void> {
    const isReply = message.author === MessageAuthor.Provider;
    if (isReply && ReplyOrigins.isCompaction(message))
      return;
    const sourceId = originId ?? message.inReplyTo ?? WorkStore.wakeSourceOf(message);
    const isNew = Object.isNull(sourceId) && !isReply;
    const workId = isNew ? message.id : Object.isNull(sourceId) ? null : await this.findAsync(sourceId, transaction);
    if (Object.isNull(workId))
      return;
    if (isNew)
      await this.executeAsync(Resources.insertWork, [message.id, message.id, Object.isNull(message.sender) ? 1 : 0, message.createdAt], transaction);
    await this.executeAsync(Resources.insertWorkMessage, [message.id, workId, isReply ? 1 : 0, message.teammateId], transaction);
    if (isReply)
      await this.executeAsync(Resources.reopenWork, [workId], transaction);
    const readerId = ReplyDivision.steeredIntoOf(message);
    if (!Object.isNull(readerId))
      await this.mergeAsync(message.id, readerId, transaction);
  }

  public async readIntoAsync(message: Message, unread: Message, readerId: string, transaction: SqlTransaction): Promise<void> {
    await this.executeAsync(Resources.markReadWithoutAnswer, [unread.id], transaction);
    await this.mergeAsync(message.id, readerId, transaction);
  }

  public async listAsync(since: string): Promise<WorkList> {
    return this.context.messageTable.readInTransactionAsync(async transaction => {
      const replies = await this.context.messageTable.queryAsync(new MessageQuery(Resources.selectWorkingReplies, [], MessageReach.none), transaction);
      const finished = await this.context.messageTable.queryAsync(new MessageQuery(Resources.selectFinishedWorks, [since], MessageReach.none), transaction);
      return new WorkList(replies.map(t => WorkingReply.fromReader(WorkStore.readerOf(t))), finished.map(t => Work.fromReader(WorkStore.readerOf(t))),
        await this.context.workResults.listAsync(since, transaction));
    });
  }

  public onChanged(listener: (isRemoved: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  public noteChanged(isRemoved: boolean): void {
    for (const listener of [...this.listeners])
      listener(isRemoved);
  }

  public async listAtRestAsync(recentIds: readonly string[], transaction?: SqlTransaction): Promise<readonly string[]> {
    const query = new MessageQuery(Resources.selectWorksAtRest, [JSON.stringify(recentIds)], MessageReach.none);
    return (await this.context.messageTable.queryAsync(query, transaction)).map(t => t.readString(Resources.idColumn));
  }

  public async listOpenAsync(messageIds: readonly string[]): Promise<readonly string[]> {
    return (await this.context.messageTable.queryAsync(new MessageQuery(Resources.selectMessagesOfOpenWorks, [JSON.stringify(messageIds)], MessageReach.none)))
      .map(t => t.readString(Resources.idColumn));
  }

  public async listShownInAsync(chatId: string): Promise<readonly string[]> {
    return (await this.context.messageTable.queryAsync(new MessageQuery(Resources.selectShownWorks, [chatId], MessageReach.none)))
      .map(t => t.readString(Resources.idColumn));
  }

  public async endAsync(workId: string, now: string, isSeen: (chatId: string, replyId: string) => boolean, transaction: SqlTransaction): Promise<void> {
    const table = this.context.messageTable;
    await table.executeAsync(new MessageQuery(Resources.saveWorkReplyEnds, [workId], MessageReach.none), transaction);
    const [last] = await table.queryAsync(new MessageQuery(Resources.selectLastWorkReply, [workId], MessageReach.none), transaction);
    const isHidden = Object.isUndefined(last) || last.readString(Resources.statusColumn) === MessageStatus.Cancelled
      || isSeen(last.readString(Resources.chatIdColumn), last.readString(Resources.idColumn));
    await this.executeAsync(Resources.endWork,
      [last?.readString(Resources.endedAtColumn) ?? now, last?.readString(Resources.idColumn) ?? null, isHidden ? now : null, workId], transaction);
  }

  public async hideAsync(workIds: readonly string[], now: string, transaction: SqlTransaction): Promise<boolean> {
    return await this.executeAsync(Resources.hideWorks, [now, JSON.stringify(workIds)], transaction) > 0;
  }

  public async clearAsync(replyIds: readonly string[], now: string, transaction: SqlTransaction): Promise<boolean> {
    return await this.executeAsync(Resources.clearWorks, [now, JSON.stringify(replyIds)], transaction) > 0;
  }

  public async pruneAsync(now: number, transaction: SqlTransaction): Promise<void> {
    await this.executeAsync(Resources.hideWorksBeyond, [new Date(now).toISOString(), new Date(now - Resources.workListedTime).toISOString(),
      Resources.worksListed, Resources.worksListed], transaction);
    await this.executeAsync(Resources.deleteOldWorks, [new Date(now - Resources.workKeptTime).toISOString(), Resources.worksKept], transaction);
  }

  private async mergeAsync(messageId: string, readerId: string, transaction: SqlTransaction): Promise<void> {
    const from = await this.findAsync(messageId, transaction);
    if (Object.isNull(from))
      return;
    const into = await this.findAsync(readerId, transaction);
    if (Object.isNull(into)) {
      await this.context.messageTable.executeAsync(new MessageQuery(Resources.joinReplyToWork, [from, readerId], MessageReach.none), transaction);
      return;
    }
    if (from !== messageId || from === into)
      return;
    await this.executeAsync(Resources.giveWorkToPerson, [messageId, into, from], transaction);
    await this.executeAsync(Resources.moveWorkMessages, [into, from], transaction);
    await this.executeAsync(Resources.deleteWork, [from], transaction);
  }

  private async findAsync(messageId: string, transaction: SqlTransaction): Promise<string | null> {
    const [record] = await this.queryAsync(Resources.selectWorkOfMessage, [messageId], transaction);
    return record?.readString(Resources.workIdColumn) ?? null;
  }

  private queryAsync(statement: string, parameters: readonly string[], transaction: SqlTransaction): Promise<readonly DataRecord[]> {
    return this.context.messageTable.queryAsync(new MessageQuery(statement, parameters, MessageReach.none), transaction);
  }

  private executeAsync(statement: string, parameters: readonly (string | number | null)[], transaction: SqlTransaction): Promise<number> {
    return this.context.messageTable.executeAsync(new MessageQuery(statement, parameters, MessageReach.none), transaction);
  }

  private static wakeSourceOf(message: Message): string | null {
    return message.details.map(t => t.payload).filter(JsonObjects.is).map(t => t[Resources.wakeSourceMessageField]).find(Object.isString) ?? null;
  }

  private static readerOf(record: DataRecord): JsonReader {
    return JsonReader.parse(record.readString(Resources.jsonColumn));
  }
}
