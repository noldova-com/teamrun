/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import "@noldova/context.core";
import { ChangeOperation, type DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { type Chat, ChatWrittenFolders, ContentClip, ContentRange, CutRange, DetailKind, ErrorCode, FileChangeReader, type FileEdit, JsonDepth, type Message, MessageAttachment,
  MessageAuthor, type MessageContentReadParams, type MessageDetailsPageParams,
  type MessageListParams, MessagePage, type MessagePageParams, MessageStatus, PlansClearedPayload, Resources as ProtocolResources, ReplyPanel,
  ReplyPage, ReplyPlan, ReplyStartReader, ReplySummary, ReplyUsage, TeammateDocument, TeammateLastReply,
  TeammateUsage, TeammateWork } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeEntity } from "../../enums/change-entity.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { ClearedPlan } from "../../models/cleared-plan.js";
import { FoldedReply } from "../../models/folded-reply.js";
import { HeldContent } from "../../models/held-content.js";
import { CutEntry } from "../../models/cut-entry.js";
import { HeldCut } from "../../models/held-cut.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { SearchIndexRebuild } from "../search-index-rebuild.js";
import type { MessageTable } from "./message-table.js";

export class MessagesService implements IMessagesService {
  private static readonly openStatuses: readonly MessageStatus[] = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval];
  private static readonly fileChanges: FileChangeReader = new FileChangeReader();
  private static readonly starts: ReplyStartReader = new ReplyStartReader();
  private readonly context: DatabaseContext;
  private readonly table: MessageTable;
  private held: HeldContent | null = null;
  private heldCut: HeldCut | null = null;
  private writes: number = 0;

  public constructor(context: DatabaseContext) {
    this.context = context;
    this.table = context.messageTable;
  }

  public async listAsync(params: MessageListParams, transaction?: SqlTransaction): Promise<readonly Message[]> {
    const after = Object.isNull(params.afterSequence) ? -1 : params.afterSequence;
    const query = params.kinds.length === 0
      ? new MessageQuery(Resources.selectMessagesByChat, [params.chatId, after], MessageReach.ofChat(params.chatId))
      : new MessageQuery(Resources.selectMessageDigest, [JSON.stringify(params.kinds), params.chatId, after], MessageReach.ofChat(params.chatId));
    return this.table.reader.readAll(await this.table.queryAsync(query, transaction));
  }

  public async listFirstAsync(params: MessageListParams): Promise<readonly Message[]> {
    if (params.kinds.length > 0)
      return this.listAsync(params);
    const after = Object.isNull(params.afterSequence) ? -1 : params.afterSequence;
    return this.listInAsync(MessageQuery.ofPage(Resources.selectMessagesAfterSequenceLimited, params.chatId, after, -1));
  }

  public async listOutlinesAsync(chatId: string, afterSequence: number | null, transaction?: SqlTransaction): Promise<readonly Message[]> {
    const after = Object.isNull(afterSequence) ? -1 : afterSequence;
    return this.table.reader.readAll(await this.table.queryAsync(new MessageQuery(Resources.selectMessageOutlinesByChat, [chatId, after],
      MessageReach.ofChat(chatId)), transaction));
  }

  public async pageAsync(params: MessagePageParams, transaction?: SqlTransaction): Promise<MessagePage> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.pageAsync(params, t));
    const length = params.shortensSteps ? Resources.shortenedReadLength : Resources.messageReadLength;
    const most = params.shortensSteps ? length : ProtocolResources.messagePageLength;
    const read = !Object.isNull(params.afterSequence)
      ? await this.listInAsync(MessageQuery.ofPage(Resources.selectMessagesAfterSequenceLimited, params.chatId, params.afterSequence, params.limit,
        length, most), transaction)
      : (Object.isNull(params.beforeSequence)
        ? await this.listInAsync(MessageQuery.ofPage(Resources.selectNewestMessagesByChat, params.chatId, null, params.limit, length, most), transaction)
        : await this.listInAsync(MessageQuery.ofPage(Resources.selectMessagesBeforeSequence, params.chatId, params.beforeSequence, params.limit,
          length, most), transaction));
    const found = params.shortensSteps ? [...read, ...await this.listFoldedAsync(params, read, transaction)] : read;
    const messages = Object.isNull(params.afterSequence) ? found.toReversed() : found;
    const first = messages[0];
    const last = messages.at(-1);
    const hasEarlier = !Object.isUndefined(first) && await this.existsAsync(new MessageQuery(Resources.selectEarlierMessageExists, [params.chatId, first.sequence], MessageReach.none), transaction);
    const hasLater = !Object.isUndefined(last) && await this.existsAsync(new MessageQuery(Resources.selectLaterMessageExists, [params.chatId, last.sequence], MessageReach.none), transaction);
    return new MessagePage(messages, hasEarlier, hasLater, await this.nextSequenceAsync(params.chatId, transaction),
      await this.listAskedAsync(messages, transaction), await this.listChatStartedAsync(messages, transaction));
  }

  private async listAskedAsync(messages: readonly Message[], transaction: SqlTransaction): Promise<readonly string[]> {
    const replies = messages.filter(t => t.author === MessageAuthor.Provider).map(t => t.id);
    if (replies.length === 0)
      return [];
    const records = await transaction.queryAsync(new SqlQuery(Resources.selectAskedReplies, [JSON.stringify(replies)]));
    return records.map(t => t.readString(ProtocolResources.messageIdField));
  }

  private async listChatStartedAsync(messages: readonly Message[], transaction: SqlTransaction): Promise<readonly string[]> {
    const held = new Map(messages.map(t => [t.id, t]));
    const known = new Map<string, boolean>();
    const started: string[] = [];
    for (const reply of messages)
      if (reply.author === MessageAuthor.Provider && await this.isChatStartedAsync(reply, held, known, transaction))
        started.push(reply.id);
    return started;
  }

  private async isChatStartedAsync(reply: Message, held: ReadonlyMap<string, Message>, known: Map<string, boolean>,
    transaction: SqlTransaction): Promise<boolean> {
    const passed: string[] = [reply.id];
    let isStarted = false;
    for (let id = MessagesService.starts.sourceIdOf(reply); !Object.isNull(id);) {
      const found = known.get(id);
      const message = Object.isUndefined(found) ? held.get(id) ?? await this.findSourceAsync(id, transaction) : null;
      isStarted = found ?? (!Object.isNull(message) && MessagesService.starts.isFromAnotherChat(message));
      passed.push(id);
      id = isStarted || Object.isNull(message) ? null : MessagesService.starts.sourceIdOf(message);
    }
    for (const id of passed)
      known.set(id, isStarted);
    return isStarted;
  }

  private async findSourceAsync(id: string, transaction: SqlTransaction): Promise<Message | null> {
    const outline = await this.findOneAsync(new MessageQuery(Resources.selectMessageOutlineById, [id], MessageReach.ofMessage(id)), transaction);
    return outline?.author === MessageAuthor.User ? this.findAsync(id, transaction) : outline;
  }

  public async listEndedAfterAsync(chatId: string, beforeSequence: number, endedAfter: string,
    transaction?: SqlTransaction): Promise<readonly Message[]> {
    const records = await this.table.queryAsync(new MessageQuery(Resources.selectEarlierMessagesEndedAfter,
      [chatId, beforeSequence, endedAfter, Resources.contextPageSize], MessageReach.ofChat(chatId)), transaction);
    return this.table.reader.readAll(records.toReversed());
  }

  private async existsAsync(query: MessageQuery, transaction: SqlTransaction): Promise<boolean> {
    return (await this.table.queryAsync(query, transaction)).length > 0;
  }

  public async findAsync(messageId: string, transaction?: SqlTransaction): Promise<Message | null> {
    return this.findOneAsync(new MessageQuery(Resources.selectMessageById, [messageId], MessageReach.ofMessage(messageId)), transaction);
  }

  public async readDetailsPageAsync(params: MessageDetailsPageParams, transaction?: SqlTransaction): Promise<Message | null> {
    const before = params.beforeSequence ?? Number.MAX_SAFE_INTEGER;
    const records = await this.table.queryAsync(new MessageQuery(Resources.selectMessageDetailsBefore,
      [before, params.shortensSteps ? Resources.shortenedReadLength : ProtocolResources.messagePageLength, before, params.messageId],
      MessageReach.ofMessage(params.messageId)), transaction);
    const [record] = records;
    const [message] = this.table.reader.readAll(records);
    if (Object.isUndefined(record) || Object.isUndefined(message))
      return null;
    return message.withDetails(message.details, message.details.length < record.readInteger(Resources.countColumn));
  }

  public async readContentAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<ContentRange> {
    const [stamp] = await this.table.queryAsync(new MessageQuery(Resources.selectMessageUpdatedAt, [params.messageId],
      MessageReach.ofMessage(params.messageId)), transaction);
    const writes = this.writes;
    const key = Object.isUndefined(stamp) ? null
      : JSON.stringify([params.messageId, params.sequence, params.path, stamp.readString(Resources.updatedAtColumn), writes]);
    const text = !Object.isNull(key) && this.held?.key === key ? this.held.text : await this.contentOfAsync(params, transaction);
    if (!Object.isNull(key) && writes === this.writes && text.length > ProtocolResources.contentRangeLength)
      this.held = new HeldContent(key, text);
    const next = Math.min(text.length, params.offset + ProtocolResources.contentRangeLength);
    return new ContentRange(text.slice(params.offset, next), next, next >= text.length);
  }

  private async contentOfAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<string> {
    const isEscaped = params.path.includes(ProtocolResources.contentPathEscape);
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectMessageContent, [1, Number.MAX_SAFE_INTEGER,
      Resources.formatDetailContentPath(params.sequence, isEscaped ? ProtocolResources.contentPathRoot : params.path), Resources.formatDetailSequencePath(params.sequence),
      params.messageId, params.sequence], MessageReach.ofMessage(params.messageId)), transaction);
    const value = Object.isUndefined(record) ? null : isEscaped ? MessagesService.valueAt(JsonDepth.parseValue(record.readString(Resources.textColumn)),
      new ContentClip(params.path, 0).segments()) : record.readString(Resources.textColumn);
    if (!Object.isString(value))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatContentNotFound(params.messageId, params.sequence, params.path), [params.messageId]);
    return value;
  }

  public async readCutAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<CutRange> {
    const [stamp] = await this.table.queryAsync(new MessageQuery(Resources.selectMessageUpdatedAt, [params.messageId],
      MessageReach.ofMessage(params.messageId)), transaction);
    const writes = this.writes;
    const held = Object.isUndefined(stamp) ? null
      : JSON.stringify([params.messageId, params.sequence, params.path, stamp.readString(Resources.updatedAtColumn), writes]);
    const cut = !Object.isNull(held) && !Object.isNull(this.heldCut) && this.heldCut.key === held ? this.heldCut
      : await this.cutOfAsync(params, Object.isNull(held) ? String.empty : held, transaction);
    const entries = cut.entries;
    let next = params.offset;
    let length = 0;
    for (const entry of entries.slice(params.offset)) {
      length += JSON.stringify(entry.value).length + (Object.isString(entry.key) ? JSON.stringify(entry.key).length + 2 : 1);
      if (next > params.offset && length > ProtocolResources.contentRangeLength)
        break;
      next++;
    }
    if (!Object.isNull(held) && writes === this.writes && next < entries.length)
      this.heldCut = cut;
    const read = entries.slice(params.offset, next);
    return new CutRange(cut.isArray ? read.map(t => t.value) : Object.fromEntries(read.map(t => [t.key, t.value])), next, next >= entries.length);
  }

  private async cutOfAsync(params: MessageContentReadParams, key: string, transaction?: SqlTransaction): Promise<HeldCut> {
    const isEscaped = params.path.includes(ProtocolResources.contentPathEscape);
    const path = Resources.formatDetailContentPath(params.sequence, isEscaped ? ProtocolResources.contentPathRoot : params.path);
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectMessageCut, [path, path,
      Resources.formatDetailSequencePath(params.sequence), params.messageId, params.sequence], MessageReach.ofMessage(params.messageId)), transaction);
    const value = Object.isUndefined(record) ? undefined
      : MessagesService.valueAt(JsonDepth.parseValue(record.readString(Resources.textColumn)), isEscaped ? new ContentClip(params.path, 0).segments() : []);
    if (!Object.isObject(value))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatCutNotFound(params.messageId, params.sequence, params.path), [params.messageId]);
    const entries = MessagesService.isArray(value) ? value.map((t, index) => new CutEntry(index, t))
      : Object.entries(value).map(([name, t]) => new CutEntry(name, t));
    return new HeldCut(key, MessagesService.isArray(value), entries);
  }

  private static isArray(value: JsonValue | undefined): value is readonly JsonValue[] {
    return Array.isArray(value);
  }

  private static valueAt(item: JsonValue | undefined, segments: readonly (string | number)[]): JsonValue | undefined {
    let current = item;
    for (const segment of segments)
      current = Array.isArray(current) ? Object.isNumber(segment) ? current[segment] : undefined
        : Object.isObject(current) && Object.isString(segment) ? Object.entries(current).find(([key]) => key === segment)?.[1] : undefined;
    return current;
  }

  public async findSummaryAsync(messageId: string, transaction?: SqlTransaction): Promise<ReplySummary | null> {
    const message = await this.findAsync(messageId, transaction);
    if (Object.isNull(message))
      return null;
    const connection = transaction ?? this.context.database.connection;
    const cleared = (await connection.queryAsync(new SqlQuery(Resources.selectClearedPlanSequence, [messageId])))[0];
    const superseded = ReplyPlan.ofDetails(message.details)?.isUnfinished === true
      && (await this.table.queryAsync(new MessageQuery(Resources.selectLaterPlanReply, [message.chatId, message.sequence, message.teammateId,
        message.provenance?.providerId ?? null], MessageReach.ofChat(message.chatId)), transaction)).length > 0;
    return ReplySummary.fromMessage(message, !Object.isUndefined(cleared) && cleared.readInteger(Resources.planSequenceColumn) >= MessagesService.planSequenceOf(message),
      superseded);
  }

  public async clearFinishedPlansAsync(chat: Chat, transaction?: SqlTransaction): Promise<PlansClearedPayload> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.clearFinishedPlansAsync(chat, t));
    const clearedAt = new Date().toISOString();
    const last = await this.nextSequenceAsync(chat.id, transaction) - 1;
    const finished = this.table.reader.readAll(await this.table.queryAsync(new MessageQuery(Resources.selectPlanReplies, [chat.id], MessageReach.ofChat(chat.id)), transaction))
      .filter(t => ReplyPlan.ofDetails(t.details)?.approved === true
        || (!MessagesService.openStatuses.includes(t.status) && !(t.sequence === last && t.awaitsPlanApproval(chat))));
    for (const cleared of finished.map(t => new ClearedPlan(t.id, chat.id, MessagesService.planSequenceOf(t), clearedAt)))
      await transaction.executeAsync(new SqlQuery(Resources.upsertClearedPlan, [cleared.messageId, cleared.chatId, cleared.planSequence, cleared.clearedAt]));
    return new PlansClearedPayload(chat.id, clearedAt, finished.map(t => t.id));
  }

  public async replyPageAsync(params: MessagePageParams, panel: ReplyPanel, transaction?: SqlTransaction): Promise<ReplyPage> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.replyPageAsync(params, panel, t));
    const ascending = !Object.isNull(params.afterSequence);
    const records = await this.table.queryAsync(new MessageQuery(Resources.formatReplyPageQuery(panel, ascending),
      [params.chatId, params.beforeSequence ?? Resources.maximumReplySequence, params.afterSequence ?? -1, params.limit + 1],
      MessageReach.ofChat(params.chatId)), transaction);
    const more = records.length > params.limit;
    const replies = this.table.reader.readAll(records.slice(0, params.limit)).map(t => ReplySummary.fromMessage(t));
    if (ascending)
      replies.reverse();
    const newest = replies[0]?.preview.sequence;
    const oldest = replies.at(-1)?.preview.sequence;
    const ranCommands = panel === ReplyPanel.Changes
      && (await this.table.queryAsync(new MessageQuery(Resources.selectCommandReply, [params.chatId], MessageReach.none), transaction)).length > 0;
    if (Object.isUndefined(newest) || Object.isUndefined(oldest))
      return new ReplyPage([], false, false, ranCommands);
    const existsAsync = async (before: number, after: number): Promise<boolean> => (await this.table.queryAsync(new MessageQuery(Resources.formatReplyPageQuery(panel, ascending),
      [params.chatId, before, after, 1], MessageReach.ofChat(params.chatId)), transaction)).length > 0;
    return new ReplyPage(replies, ascending ? await existsAsync(oldest, -1) : more,
      ascending ? more : await existsAsync(Resources.maximumReplySequence, newest), ranCommands);
  }

  public async findOpenReplyAsync(chatId: string, transaction?: SqlTransaction): Promise<Message | null> {
    return this.findOneAsync(new MessageQuery(Resources.selectOpenReplyByChat, [chatId], MessageReach.ofChat(chatId)), transaction);
  }

  public async findLastReplyAsync(chatId: string, teammateId: string | null, beforeSequence: number, transaction?: SqlTransaction): Promise<Message | null> {
    return this.findOneAsync(new MessageQuery(Resources.selectLastReply, [chatId, beforeSequence, teammateId], MessageReach.ofChat(chatId)), transaction);
  }

  public async findResumableSessionAsync(chatId: string, kind: string, providerId: string | null, transaction?: SqlTransaction): Promise<string | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectResumableSession,
      [chatId, kind, providerId, providerId, chatId], MessageReach.ofChat(chatId)), transaction);
    return Object.isUndefined(record) ? null : record.readString(Resources.nativeSessionIdColumn);
  }

  public async findWindowTokensAsync(providerId: string, model: string | null, transaction?: SqlTransaction): Promise<number | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectWindowTokens, [providerId, model], MessageReach.all), transaction);
    return Object.isUndefined(record) ? null : record.readInteger(Resources.windowTokensColumn);
  }

  public async findAttachmentAsync(chatId: string, path: string, transaction?: SqlTransaction): Promise<MessageAttachment | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectMessageAttachment, [chatId, path], MessageReach.ofChat(chatId)), transaction);
    return Object.isUndefined(record) ? null : MessageAttachment.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
  }

  public async findCheckpointAsync(messageId: string, transaction?: SqlTransaction): Promise<string | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectMessageCheckpoint, [messageId], MessageReach.none), transaction);
    return Object.isUndefined(record) ? null : record.readNullableString(Resources.checkpointIdColumn);
  }

  public async findEarlierCheckpointRefusalAsync(chatId: string, sequence: number, transaction?: SqlTransaction): Promise<string | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectEarlierCheckpointAttempt, [chatId, sequence],
      MessageReach.ofChat(chatId)), transaction);
    return Object.isUndefined(record) || !Object.isNull(record.readNullableString(Resources.checkpointIdColumn)) ? null : record.readNullableString(Resources.reasonColumn);
  }

  public async findCheckpointFolderAsync(messageId: string, transaction?: SqlTransaction): Promise<string | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectMessageCheckpointFolder, [messageId], MessageReach.none), transaction);
    return Object.isUndefined(record) ? null : record.readNullableString(Resources.checkpointFolderIdColumn);
  }

  public async listTeammateUsageAsync(): Promise<readonly TeammateUsage[]> {
    return (await this.table.queryAsync(new MessageQuery(Resources.selectTeammateUsage, [], MessageReach.all))).map(t => new TeammateUsage(
      t.readString(Resources.teammateIdColumn), t.readString(Resources.chatIdColumn), t.readString(Resources.idColumn),
      t.readNullableString(Resources.startedAtColumn), t.readNullableString(Resources.endedAtColumn),
      ReplyUsage.fromJson(JsonReader.parse(t.readString(Resources.usageColumn)).toJson())));
  }

  public async listTeammateLastRepliesAsync(): Promise<readonly TeammateLastReply[]> {
    const rows = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const isOwed = await SearchIndexRebuild.isOwedAsync(transaction);
      return this.table.queryAsync(new MessageQuery(isOwed ? Resources.selectTeammateLastRepliesUnindexed : Resources.selectTeammateLastReplies,
        [Resources.textBlanks], MessageReach.none), transaction);
    });
    return rows.map(t => new TeammateLastReply(
      t.readString(Resources.teammateIdColumn), t.readString(Resources.chatIdColumn), t.readString(Resources.idColumn), t.readString(Resources.textColumn),
      t.readString(Resources.endedAtColumn)));
  }

  public async readTeammateWorkAsync(teammateId: string): Promise<TeammateWork> {
    const folders = (await this.table.queryAsync(new MessageQuery(Resources.selectTeammateChatFolders, [teammateId], MessageReach.none))).map(t => this.folderOf(t));
    const documents = new Map<string, TeammateDocument>();
    const seen = new Set<string>();
    for (const reply of await this.table.queryAsync(new MessageQuery(Resources.selectTeammateDocumentReplies, [teammateId], MessageReach.none))) {
      if (documents.size >= Resources.teammateDocumentLimit)
        break;
      const message = this.table.reader.read(reply);
      if (Object.isNull(message))
        continue;
      for (const [file, present] of MessagesService.filesLeftBy(MessagesService.fileChanges.editsOf(message), this.folderOf(reply, message.chatId))) {
        if (seen.has(file))
          continue;
        seen.add(file);
        if (present && Resources.teammateDocumentPattern.test(file))
          documents.set(file, new TeammateDocument(file, message.chatId, reply.readString(Resources.endedAtColumn)));
      }
    }
    const ordered = [...new Set(folders)];
    return new TeammateWork(teammateId, ordered[0] ?? null, ordered, [...documents.values()].slice(0, Resources.teammateDocumentLimit));
  }

  public async listWrittenFoldersAsync(chatId: string, messageId: string | null): Promise<ChatWrittenFolders> {
    const query = Object.isNull(messageId) ? new MessageQuery(Resources.selectChatWrittenReplies, [chatId], MessageReach.ofChat(chatId))
      : new MessageQuery(Resources.selectChatWrittenReply, [chatId, messageId], MessageReach.ofMessage(messageId));
    const folders = new Set<string>();
    for (const record of await this.table.queryAsync(query))
      for (const detail of this.table.reader.readDetails(record))
        for (const edit of MessagesService.fileChanges.editsIn([detail]))
          for (const file of Object.isNull(edit.movePath) ? [edit.path] : [edit.path, edit.movePath]) {
            const folder = path.dirname(path.resolve(this.folderOf(record), file));
            folders.delete(folder);
            folders.add(folder);
          }

    return new ChatWrittenFolders([...folders]);
  }

  private static filesLeftBy(edits: readonly FileEdit[], folder: string): ReadonlyMap<string, boolean> {
    const files = new Map<string, boolean>();
    for (const edit of edits) {
      files.set(path.resolve(folder, edit.path), Object.isNull(edit.movePath) && edit.kind !== Resources.deletedFileKind);
      if (!Object.isNull(edit.movePath))
        files.set(path.resolve(folder, edit.movePath), true);
    }
    return files;
  }

  public async listOpenAsync(transaction?: SqlTransaction): Promise<readonly Message[]> {
    return this.table.reader.readAll(await this.table.queryAsync(new MessageQuery(Resources.selectOpenReplies, [], MessageReach.all), transaction));
  }

  public async endUnreadAsync(transaction: SqlTransaction): Promise<void> {
    await this.table.executeAsync(new MessageQuery(Resources.endUnreadReplies, [], MessageReach.none), transaction);
  }

  public async listWithRunningSubAgentsAsync(transaction?: SqlTransaction): Promise<readonly Message[]> {
    return this.table.reader.readAll(await this.table.queryAsync(new MessageQuery(Resources.selectRepliesWithRunningSubAgents, [], MessageReach.all), transaction));
  }

  public async nextSequenceAsync(chatId: string, transaction?: SqlTransaction): Promise<number> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectLastSequenceByChat, [chatId], MessageReach.none), transaction);
    if (Object.isUndefined(record))
      return 0;

    return record.readInteger(Resources.sequenceColumn) + 1;
  }

  public async insertAsync(message: Message, transaction?: SqlTransaction): Promise<void> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.insertAsync(message, t));
    this.forgetHeld();
    const json = JSON.stringify(message.toJson());
    await this.table.insertAsync(message, json, transaction);
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Message, message.id, ChangeOperation.Insert, json, transaction);
  }

  public async updateAsync(message: Message, transaction?: SqlTransaction): Promise<void> {
    if (Object.isUndefined(transaction) && MessagesService.openStatuses.includes(message.status)) {
      await this.table.updateOpenAsync(message);
      this.forgetHeld();
      return;
    }
    if (Object.isUndefined(transaction))
      return this.table.runInTransactionAsync(t => this.updateAsync(message, t));
    this.forgetHeld();
    const json = JSON.stringify(message.toJson());
    await this.table.updateAsync(message, json, transaction);
    if (!MessagesService.openStatuses.includes(message.status))
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Message, message.id, ChangeOperation.Update, json, transaction);
  }

  public async updateFoundAsync(message: Message, transaction?: SqlTransaction): Promise<boolean> {
    if (Object.isUndefined(transaction))
      return this.table.runInTransactionAsync(t => this.updateFoundAsync(message, t));
    this.forgetHeld();
    const json = JSON.stringify(message.toJson());
    const found = await this.table.updateAsync(message, json, transaction);
    if (found && !MessagesService.openStatuses.includes(message.status))
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Message, message.id, ChangeOperation.Update, json, transaction);
    return found;
  }

  public async setCheckpointAsync(messageId: string, checkpointId: string, transaction?: SqlTransaction): Promise<void> {
    await this.table.executeAsync(new MessageQuery(Resources.updateMessageCheckpoint, [checkpointId, messageId], MessageReach.none), transaction);
  }

  public async setCheckpointFolderAsync(messageId: string, folderId: string, transaction?: SqlTransaction): Promise<void> {
    await this.table.executeAsync(new MessageQuery(Resources.updateMessageCheckpointFolder, [folderId, messageId], MessageReach.none), transaction);
  }

  private forgetHeld(): void {
    this.held = null;
    this.heldCut = null;
    this.writes++;
  }

  private async findOneAsync(query: MessageQuery, transaction?: SqlTransaction): Promise<Message | null> {
    const [record] = await this.table.queryAsync(query, transaction);
    if (Object.isUndefined(record))
      return null;

    return this.table.reader.read(record);
  }

  private folderOf(record: DataRecord, chatId: string = record.readString(Resources.chatIdColumn)): string {
    return record.readNullableString(Resources.folderColumn) ?? this.context.chatFolders.pathOf(chatId);
  }

  private async listInAsync(query: MessageQuery, transaction?: SqlTransaction): Promise<readonly Message[]> {
    return this.table.reader.readAll(await this.table.queryAsync(query, transaction));
  }

  private async listFoldedAsync(params: MessagePageParams, read: readonly Message[], transaction: SqlTransaction): Promise<readonly Message[]> {
    const edge = read.at(-1);
    if (Object.isUndefined(edge) || read.length >= params.limit)
      return [];
    const folded: Message[] = [];
    let { sequence } = edge;
    for (let left = params.limit - read.length, length = 0; left > 0 && length < Resources.foldedReadLength; left--) {
      const [record] = await this.table.queryAsync(MessageQuery.ofPage(
        Object.isNull(params.afterSequence) ? Resources.selectMessagesBeforeSequence : Resources.selectMessagesAfterSequenceLimited,
        params.chatId, sequence, 1), transaction);
      if (Object.isUndefined(record))
        break;
      sequence = record.readInteger(Resources.sequenceColumn);
      length += Buffer.byteLength(record.readString(Resources.jsonColumn), Resources.utf8Encoding);
      folded.push(...this.table.reader.readAll([record]).map(t => new FoldedReply(t).message));
    }
    return folded;
  }

  private static planSequenceOf(message: Message): number {
    return Math.max(-1, ...message.details.filter(t => t.kind === DetailKind.Plan && !t.isNested).map(t => t.sequence));
  }
}
