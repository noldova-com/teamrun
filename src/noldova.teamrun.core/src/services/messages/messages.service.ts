/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import "@noldova/context.core";
import { Change, ChangeOperation, type DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { type Chat, ChatReturn, ChatWrittenFolders, ContentClip, ContentRange, CutRange, DetailKind, ErrorCode, FileChangeReader, type FileEdit, JsonDepth, type Message, MessageAttachment,
  MessageAuthor, type MessageContentReadParams, MessageDetail, type MessageDetailsPageParams,
  type MessageListParams, MessagePage, type MessagePageParams, type MessageShapeListParams, type MessageShapes, MessageStatus, type PictureSize, PlansClearedPayload, PlanWait, Provenance, Resources as ProtocolResources, ReplyPanel,
  ReplyPage, ReplyPlan, ReplySummary, ReplyUsage, TeammateDocument, TeammateLastReply,
  TeammateUsage, TeammateWork } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeEntity } from "../../enums/change-entity.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { ClearedPlan } from "../../models/cleared-plan.js";
import { FoldedReply } from "../../models/folded-reply.js";
import { FolderStep } from "../../models/folder-step.js";
import { HeldContent } from "../../models/held-content.js";
import { CutEntry } from "../../models/cut-entry.js";
import { HeldCut } from "../../models/held-cut.js";
import { MessageFacts } from "../../models/message-facts.js";
import { MessagePageRead } from "../../models/message-page-read.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { MessageRow } from "../../models/message-row.js";
import { MovedMessages } from "../../models/moved-messages.js";
import { ReplyPageRead } from "../../models/reply-page-read.js";
import { ReplyRows } from "../../models/reply-rows.js";
import { WaitingPlace } from "../../models/waiting-place.js";
import { WrittenFolders } from "../../models/written-folders.js";
import { Resources } from "../../resources.js";
import { ArchivedChats } from "../chats/archived-chats.js";
import type { DatabaseContext } from "../database-context.js";
import { ReplyOrigins } from "../engine/reply-origins.js";
import { MessageChangeCut } from "../message-change-cut.js";
import { SearchIndexRebuild } from "../search-index-rebuild.js";
import { OrderedWork } from "../ordered-work.js";
import { StepPace } from "../step-pace.js";
import { DatabaseDamage } from "./database-damage.js";
import { LightPagesReader } from "./light-pages.reader.js";
import { MessagePagesReader } from "./message-pages.reader.js";
import { MessageShapesReader } from "./message-shapes.reader.js";
import type { MessageTable } from "./message-table.js";
import { StoredValues } from "./stored-values.js";

export class MessagesService implements IMessagesService {
  private static readonly openStatuses: readonly MessageStatus[] = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval];
  private static readonly fileChanges: FileChangeReader = new FileChangeReader();
  private readonly archived: ArchivedChats;
  private readonly context: DatabaseContext;
  private readonly table: MessageTable;
  private readonly pages: MessagePagesReader;
  private readonly lightPages: LightPagesReader;
  private readonly shapes: MessageShapesReader;
  private readonly pace: StepPace;
  private readonly folderReads: OrderedWork = new OrderedWork();
  private held: HeldContent | null = null;
  private heldCut: HeldCut | null = null;
  private writes: number = 0;

  public constructor(context: DatabaseContext, pace: StepPace = new StepPace()) {
    this.context = context;
    this.pace = pace;
    this.table = context.messageTable;
    this.archived = new ArchivedChats(context);
    this.pages = new MessagePagesReader(context);
    this.shapes = new MessageShapesReader(this.table);
    this.lightPages = new LightPagesReader(this.table, (ids, transaction) => this.listAskedAsync(ids, transaction),
      chatId => context.messageShortening.keepCopies(chatId), messageId => context.messageShortening.renewCopy(messageId));
  }

  public async listAsync(params: MessageListParams, transaction?: SqlTransaction): Promise<readonly Message[]> {
    const after = Object.isNull(params.afterSequence) ? -1 : params.afterSequence;
    const query = params.kinds.length === 0
      ? new MessageQuery(Resources.selectMessagesByChat, [params.chatId, after], MessageReach.ofChat(params.chatId))
      : new MessageQuery(Resources.selectMessageDigest, [JSON.stringify(params.kinds), params.chatId, after], MessageReach.ofChat(params.chatId));
    return this.table.reader.readAll(await this.table.queryAsync(query, transaction));
  }

  public async whenFreeAsync(): Promise<void> {
    await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectNothing)).catch(() => []);
  }

  public async listFirstAsync(params: MessageListParams): Promise<readonly Message[]> {
    if (params.kinds.length > 0)
      return this.listAsync(params);
    const after = Object.isNull(params.afterSequence) ? -1 : params.afterSequence;
    return this.table.reader.readAll(await this.pages.readAsync(new MessagePageRead(params.chatId, null, after, -1)));
  }

  public async listOutlinesAsync(chatId: string, afterSequence: number | null, transaction?: SqlTransaction): Promise<readonly Message[]> {
    const after = Object.isNull(afterSequence) ? -1 : afterSequence;
    return this.table.reader.readAll(await this.table.queryAsync(new MessageQuery(Resources.selectMessageOutlinesByChat, [chatId, after],
      MessageReach.ofChat(chatId)), transaction));
  }

  public async listTakenInAsync(chatId: string, replyIds: readonly string[], since: string, transaction?: SqlTransaction): Promise<readonly Message[]> {
    return this.table.reader.readAll(await this.table.queryAsync(new MessageQuery(Resources.selectMessagesTakenIn, [chatId, since, JSON.stringify(replyIds)], MessageReach.none), transaction));
  }

  public async pageAsync(params: MessagePageParams, transaction?: SqlTransaction, signal?: AbortSignal): Promise<MessagePage> {
    if (Object.isUndefined(transaction)) {
      await StepPace.hearStopAsync(signal);
      return DatabaseDamage.recoverAsync(() => this.table.readInTransactionAsync(t => this.readPageAsync(params, t, signal)),
        () => this.readPageAsync(params, undefined, signal));
    }
    return this.readPageAsync(params, transaction, signal);
  }

  private async readPageAsync(params: MessagePageParams, transaction: SqlTransaction | undefined, signal: AbortSignal | undefined): Promise<MessagePage> {
    signal?.throwIfAborted();
    const messages = params.foldsReplies && !Object.isUndefined(transaction) && !await this.readsWholeAsync(params, transaction)
      ? await this.lightPages.readAsync(params, transaction, signal) : await this.readWholeAsync(params, transaction, signal);
    await StepPace.hearStopAsync(signal);
    const first = messages[0];
    const last = messages.at(-1);
    const hasEarlier = !Object.isUndefined(first) && await this.existsAsync(new MessageQuery(Resources.selectEarlierMessageExists, [params.chatId, first.sequence], MessageReach.none), transaction);
    await StepPace.hearStopAsync(signal);
    const hasLater = !Object.isUndefined(last) && await this.existsAsync(new MessageQuery(Resources.selectLaterMessageExists, [params.chatId, last.sequence], MessageReach.none), transaction);
    await StepPace.hearStopAsync(signal);
    return new MessagePage(messages, hasEarlier, hasLater, await this.nextSequenceAsync(params.chatId, transaction),
      await this.listAskedAsync(messages.filter(t => t.author === MessageAuthor.Provider).map(t => t.id), transaction));
  }

  private async readsWholeAsync({ chatId, beforeSequence, limit, shortensSteps, isAround }: MessagePageParams, transaction: SqlTransaction): Promise<boolean> {
    return shortensSteps && !isAround && !Object.isNull(beforeSequence) && !await this.existsAsync(new MessageQuery(Resources.selectSomeCopy,
      [chatId, beforeSequence - limit, beforeSequence, Resources.lightCopyFormat], MessageReach.none), transaction);
  }

  private async readWholeAsync(params: MessagePageParams, transaction: SqlTransaction | undefined,
    signal: AbortSignal | undefined): Promise<readonly Message[]> {
    const length = params.shortensSteps ? Resources.shortenedReadLength : Resources.messageReadLength;
    const most = params.shortensSteps ? length : ProtocolResources.messagePageLength;
    const after = params.isAround ? Number(params.afterSequence) - 1 : params.afterSequence;
    const read = this.table.reader.readAll(await this.recordsAsync(new MessagePageRead(params.chatId, params.beforeSequence, after,
      params.limit, length, most), transaction, signal));
    const messages = params.shortensSteps ? [...read, ...await this.listFoldedAsync(params, read, transaction, signal)] : read;
    return Object.isNull(after) ? messages.toReversed() : messages;
  }

  public async listAskedAsync(replyIds: readonly string[], transaction?: SqlTransaction): Promise<readonly string[]> {
    if (replyIds.length === 0)
      return [];
    const query = new SqlQuery(Resources.selectAskedReplies, [JSON.stringify(replyIds)]);
    const records = await (transaction ?? this.context.database.connection).queryAsync(query);
    return records.map(t => t.readString(ProtocolResources.messageIdField));
  }

  public async listEndedAfterAsync(chatId: string, beforeSequence: number, endedAfter: string,
    transaction?: SqlTransaction): Promise<readonly Message[]> {
    const records = await this.table.queryAsync(new MessageQuery(Resources.selectEarlierMessagesEndedAfter,
      [chatId, beforeSequence, endedAfter, Resources.contextPageSize], MessageReach.ofChat(chatId)), transaction);
    return this.table.reader.readAll(records.toReversed());
  }

  public async listRepliesEndedAfterAsync(chatId: string, teammateId: string | null, beforeSequence: number, endedAfter: string,
    transaction?: SqlTransaction): Promise<readonly Message[]> {
    return this.table.reader.readAll(await this.table.queryAsync(new MessageQuery(Resources.selectRepliesEndedAfter,
      [chatId, beforeSequence, teammateId, endedAfter], MessageReach.ofChat(chatId)), transaction));
  }

  private async existsAsync(query: MessageQuery, transaction?: SqlTransaction): Promise<boolean> {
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
    if (Object.isUndefined(transaction))
      return this.table.readInTransactionAsync(t => this.readContentAsync(params, t));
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

  private async contentOfAsync(params: MessageContentReadParams, transaction: SqlTransaction): Promise<string> {
    const detail = await this.storedDetailAsync(params, transaction);
    if (!Object.isNull(detail)) {
      const found = new ContentClip(params.path, 0).valueIn(detail);
      if (!Object.isString(found))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatContentNotFound(params.messageId, params.sequence, params.path), [params.messageId]);
      return found;
    }
    const isEscaped = params.path.includes(ProtocolResources.contentPathEscape);
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectMessageContent, [1, Number.MAX_SAFE_INTEGER,
      Resources.formatDetailContentPath(params.sequence, isEscaped ? ProtocolResources.contentPathRoot : params.path), Resources.formatDetailSequencePath(params.sequence),
      params.messageId, params.sequence], MessageReach.ofMessage(params.messageId)), transaction);
    const value = Object.isUndefined(record) ? null : isEscaped
      ? new ContentClip(params.path, 0).valueIn(JsonDepth.parseValue(record.readString(Resources.textColumn))) : record.readString(Resources.textColumn);
    if (!Object.isString(value))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatContentNotFound(params.messageId, params.sequence, params.path), [params.messageId]);
    return value;
  }

  public async readCutAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<CutRange> {
    if (Object.isUndefined(transaction))
      return this.table.readInTransactionAsync(t => this.readCutAsync(params, t));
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

  private async cutOfAsync(params: MessageContentReadParams, key: string, transaction: SqlTransaction): Promise<HeldCut> {
    const detail = await this.storedDetailAsync(params, transaction);
    const value = Object.isNull(detail) ? await this.cutValueAsync(params, transaction) : new ContentClip(params.path, 0).valueIn(detail);
    if (!Object.isObject(value))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatCutNotFound(params.messageId, params.sequence, params.path), [params.messageId]);
    const entries = MessagesService.isArray(value) ? value.map((t, index) => new CutEntry(index, t))
      : Object.entries(value).map(([name, t]) => new CutEntry(name, t));
    return new HeldCut(key, MessagesService.isArray(value), entries);
  }

  private async cutValueAsync(params: MessageContentReadParams, transaction: SqlTransaction): Promise<JsonValue | undefined> {
    const isEscaped = params.path.includes(ProtocolResources.contentPathEscape);
    const path = Resources.formatDetailContentPath(params.sequence, isEscaped ? ProtocolResources.contentPathRoot : params.path);
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectMessageCut, [path, path,
      Resources.formatDetailSequencePath(params.sequence), params.messageId, params.sequence], MessageReach.ofMessage(params.messageId)), transaction);
    const stored = Object.isUndefined(record) ? undefined : JsonDepth.parseValue(record.readString(Resources.textColumn));
    return isEscaped && !Object.isUndefined(stored) ? new ContentClip(params.path, 0).valueIn(stored) : stored;
  }

  private async storedDetailAsync(params: MessageContentReadParams, transaction: SqlTransaction): Promise<JsonValue | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectStoredDetail, [Resources.formatDetailContentPath(params.sequence,
      ProtocolResources.contentPathRoot), Resources.formatDetailSequencePath(params.sequence), params.messageId, params.sequence],
      MessageReach.ofMessage(params.messageId)), transaction);
    return Object.isUndefined(record) ? null : StoredValues.expandDetailAsync(JsonDepth.parseValue(record.readString(Resources.textColumn)), transaction);
  }

  private static isArray(value: JsonValue | undefined): value is readonly JsonValue[] {
    return Array.isArray(value);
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
    const query = new MessageQuery(Resources.selectPlanReplies, [chat.id], MessageReach.ofChat(chat.id));
    const replies = this.table.reader.readAll(await this.table.queryAsync(query, transaction));
    const waiting = new Set<string>();
    for (const reply of replies.filter(t => t.awaitsPlanApproval(chat)))
      if (await this.isPlanWaitingAsync(reply, transaction))
        waiting.add(reply.id);
    const finished = replies.filter(t => ReplyPlan.ofDetails(t.details)?.approved === true
      || (!MessagesService.openStatuses.includes(t.status) && !waiting.has(t.id)));
    for (const cleared of finished.map(t => new ClearedPlan(t.id, chat.id, MessagesService.planSequenceOf(t), clearedAt)))
      await transaction.executeAsync(new SqlQuery(Resources.upsertClearedPlan, [cleared.messageId, cleared.chatId, cleared.planSequence, cleared.clearedAt]));
    return new PlansClearedPayload(chat.id, clearedAt, finished.map(t => t.id));
  }

  public async isPlanWaitingAsync(reply: Message, transaction: SqlTransaction): Promise<boolean> {
    const next = await this.nextSequenceAsync(reply.chatId, transaction);
    for (let sequence = reply.sequence + 1; sequence < next; sequence++) {
      const query = new MessageQuery(Resources.selectMessageBySequence, [reply.chatId, sequence], MessageReach.ofChat(reply.chatId));
      if (!this.table.reader.readAll(await this.table.queryAsync(query, transaction)).every(t => PlanWait.goesOnAfter(t, reply)))
        return false;
    }
    return true;
  }

  public async replyPageAsync(params: MessagePageParams, panel: ReplyPanel, transaction?: SqlTransaction): Promise<ReplyPage> {
    if (Object.isUndefined(transaction))
      return DatabaseDamage.recoverAsync(() => this.table.readInTransactionAsync(t => this.readReplyPageAsync(params, panel, t)),
        () => this.readReplyPageAsync(params, panel));
    return this.readReplyPageAsync(params, panel, transaction);
  }

  private async readReplyPageAsync(params: MessagePageParams, panel: ReplyPanel, transaction?: SqlTransaction): Promise<ReplyPage> {
    const ascending = !Object.isNull(params.afterSequence);
    const rowsAsync = (before: number, after: number, limit: number): Promise<ReplyRows> =>
      this.replyRowsAsync(new ReplyPageRead(params.chatId, panel, before, after, limit, ascending), transaction);
    const rows = await rowsAsync(params.beforeSequence ?? Resources.maximumReplySequence, params.afterSequence ?? -1, params.limit + 1);
    const more = rows.records.length > params.limit;
    const replies = this.table.reader.readAll(rows.records.slice(0, params.limit)).map(t => ReplySummary.fromMessage(t));
    if (ascending)
      replies.reverse();
    const newest = replies[0]?.preview.sequence;
    const oldest = replies.at(-1)?.preview.sequence;
    const commands = panel === ReplyPanel.Changes ? await this.commandRowsAsync(params.chatId, transaction) : new ReplyRows([], false);
    const ranCommands = commands.records.length > 0;
    const hasUnreadable = rows.hasUnreadable || commands.hasUnreadable;
    if (Object.isUndefined(newest) || Object.isUndefined(oldest))
      return new ReplyPage([], false, false, ranCommands, hasUnreadable);
    const existsAsync = async (before: number, after: number): Promise<boolean> => (await rowsAsync(before, after, 1)).records.length > 0;
    return new ReplyPage(replies, ascending ? await existsAsync(oldest, -1) : more,
      ascending ? more : await existsAsync(Resources.maximumReplySequence, newest), ranCommands, hasUnreadable);
  }

  private async replyRowsAsync(read: ReplyPageRead, transaction?: SqlTransaction): Promise<ReplyRows> {
    return Object.isUndefined(transaction) ? this.pages.readRepliesAsync(read) : new ReplyRows(await this.table.queryAsync(read.query, transaction), false);
  }

  private async commandRowsAsync(chatId: string, transaction?: SqlTransaction): Promise<ReplyRows> {
    const readAsync = async (): Promise<ReplyRows> =>
      new ReplyRows(await this.table.queryAsync(new MessageQuery(Resources.selectCommandReply, [chatId], MessageReach.none), transaction), false);
    return Object.isUndefined(transaction) ? DatabaseDamage.recoverAsync(readAsync, error => {
      this.table.reader.noteUnreadable(chatId, error);
      return Promise.resolve(new ReplyRows([], true));
    }) : readAsync();
  }

  public async findOpenReplyAsync(chatId: string, transaction?: SqlTransaction): Promise<Message | null> {
    return this.findOneAsync(new MessageQuery(Resources.selectOpenReplyByChat, [chatId], MessageReach.ofChat(chatId)), transaction);
  }

  public async findLastUseAsync(chatId: string): Promise<string | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectLastUseByChat, [chatId, chatId], MessageReach.ofChat(chatId)));
    return record?.readNullableString(Resources.usedAtColumn) ?? null;
  }

  public async findLastReplyAsync(chatId: string, teammateId: string | null, beforeSequence: number, transaction?: SqlTransaction): Promise<Message | null> {
    return this.findOneAsync(new MessageQuery(Resources.selectLastReply, [chatId, beforeSequence, teammateId], MessageReach.ofChat(chatId)), transaction);
  }

  public async findResumableSessionAsync(chatId: string, kind: string, providerId: string | null, transaction?: SqlTransaction): Promise<string | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectResumableSession,
      [chatId, chatId, chatId, kind, providerId, providerId, chatId], MessageReach.ofChat(chatId)), transaction);
    return Object.isUndefined(record) ? null : record.readString(Resources.nativeSessionIdColumn);
  }

  public async findLastMentionedAsync(chatId: string): Promise<string | null> {
    for (let before = await this.nextSequenceAsync(chatId); before > 0; before -= Resources.mentionsSearched) {
      const [found] = await this.table.queryAsync(new MessageQuery(Resources.selectLastMentioned, [chatId, before, before - Resources.mentionsSearched], MessageReach.none));
      if (!Object.isUndefined(found))
        return found.readString(Resources.idColumn);
      await StepPace.yieldAsync();
    }
    return null;
  }

  public async findWindowTokensAsync(providerId: string, model: string | null): Promise<number | null> {
    const kind = await this.findProviderKindAsync(providerId);
    return Object.isNull(kind) ? null : this.table.windows.findAsync(kind, model);
  }

  public async findOwnWindowTokensAsync(providerId: string, model: string | null): Promise<number | null> {
    const kind = await this.findProviderKindAsync(providerId);
    return Object.isNull(kind) ? null : this.table.windows.findOwnAsync(kind, model);
  }

  private async findProviderKindAsync(providerId: string): Promise<string | null> {
    const [provider] = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectProviderKind, [providerId]));
    return Object.isUndefined(provider) ? null : provider.readString(Resources.kindColumn);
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

  public async findLastProvenanceAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<Provenance | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectLastProvenance, [chatId, teammateId, chatId, teammateId], MessageReach.none),
      transaction);
    return Object.isUndefined(record) ? null : Provenance.fromJson(JsonReader.parse(record.readString(Resources.provenanceColumn)).toJson());
  }

  public async findLastDefaultProvenanceAsync(chatId: string, transaction?: SqlTransaction): Promise<Provenance | null> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectLastDefaultProvenance, [chatId], MessageReach.none), transaction);
    return Object.isUndefined(record) ? null : Provenance.fromJson(JsonReader.parse(record.readString(Resources.provenanceColumn)).toJson());
  }

  public async listTeammateLastRepliesAsync(): Promise<readonly TeammateLastReply[]> {
    const rows = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const isOwed = await SearchIndexRebuild.isOwedAsync(transaction);
      return this.table.queryAsync(new MessageQuery(isOwed ? Resources.selectTeammateLastRepliesUnindexed : Resources.selectTeammateLastReplies,
        [Resources.textBlanks], MessageReach.none), transaction);
    });
    return rows.map(t => new TeammateLastReply(
      t.readString(Resources.teammateIdColumn), t.readString(Resources.chatIdColumn), t.readString(Resources.idColumn), t.readString(Resources.textColumn),
      t.readString(Resources.endedAtColumn), t.readNullableString(Resources.providerIdColumn)));
  }

  public async readTeammateWorkAsync(teammateId: string): Promise<TeammateWork> {
    const folders = (await this.table.queryAsync(new MessageQuery(Resources.selectTeammateChatFolders, [teammateId], MessageReach.none))).map(t => this.folderOf(t));
    const documents = new Map<string, TeammateDocument>();
    const seen = new Set<string>();
    for (const reply of await this.table.queryAsync(new MessageQuery(Resources.selectTeammateDocumentReplies, [teammateId], MessageReach.none))) {
      if (documents.size >= Resources.teammateDocumentLimit)
        break;
      const message = await this.findOneAsync(new MessageQuery(Resources.selectMessageById, [reply.readString(Resources.idColumn)], MessageReach.none));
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

  public async listWrittenFoldersAsync(chatId: string, messageId: string | null, isShown: boolean = false): Promise<ChatWrittenFolders> {
    let records = await this.selectFoldersAsync(chatId, messageId);
    if (records.some(t => Object.isNull(t.readNullableString(Resources.writtenFoldersColumn)))) {
      await this.saveChatFoldersAsync(chatId, isShown);
      records = await this.selectFoldersAsync(chatId, messageId);
    }
    const written = new WrittenFolders();
    for (const record of records)
      written.addStored(record.readNullableString(Resources.writtenFoldersColumn), this.folderOf(record));
    return new ChatWrittenFolders(written.all);
  }

  private selectFoldersAsync(chatId: string, messageId: string | null): Promise<readonly DataRecord[]> {
    return this.table.queryAsync(new MessageQuery(Resources.selectWrittenFolders, [chatId, messageId], MessageReach.none));
  }

  private async saveChatFoldersAsync(chatId: string, isShown: boolean): Promise<void> {
    let step: FolderStep | null = new FolderStep(-1, Resources.firstWrittenStepReplies);
    while (!Object.isNull(step)) {
      const next: FolderStep = step;
      step = await this.folderReads.runAsync(() => this.saveFolderStepAsync(chatId, next), isShown);
    }
  }

  private async saveFolderStepAsync(chatId: string, step: FolderStep): Promise<FolderStep | null> {
    let started = 0;
    const query = new MessageQuery(Resources.selectChatWrittenReplies, [chatId, step.after, step.replies], MessageReach.ofChat(chatId));
    const records = await this.table.readInTransactionAsync(async t => {
      started = performance.now();
      return this.saveFoldersAsync(await this.table.queryAsync(query, t), t);
    });
    const elapsed = performance.now() - started;
    await this.pace.shareAsync(elapsed);
    const last = records.at(-1);
    return Object.isUndefined(last) || records.length < step.replies ? null : new FolderStep(last.readInteger(Resources.sequenceColumn),
      StepPace.next(step.replies, Resources.firstWrittenStepReplies, Resources.maximumWrittenStepReplies, elapsed));
  }

  private async saveFoldersAsync(records: readonly DataRecord[], transaction: SqlTransaction): Promise<readonly DataRecord[]> {
    for (const record of records)
      await transaction.executeAsync(new SqlQuery(Resources.saveWrittenFolders,
        [WrittenFolders.formatOf(this.table.reader.readDetails(record)), record.readString(Resources.idColumn)]));
    return records;
  }

  private static filesLeftBy(edits: readonly FileEdit[], folder: string): ReadonlyMap<string, boolean> {
    const files = new Map<string, boolean>();
    for (const edit of edits)
      files.set(path.resolve(folder, edit.path), edit.kind !== Resources.deletedFileKind);
    for (const left of edits.flatMap(t => t.earlierPaths).map(t => path.resolve(folder, t)))
      files.set(left, files.get(left) ?? false);
    return files;
  }

  public listShapesAsync(params: MessageShapeListParams): Promise<MessageShapes> {
    return this.shapes.readAsync(params);
  }

  public async listOpenAsync(transaction?: SqlTransaction): Promise<readonly Message[]> {
    return this.table.reader.readAll(await this.table.queryAsync(new MessageQuery(Resources.selectOpenReplies, [], MessageReach.all), transaction));
  }

  public async endUnreadAsync(keptIds: readonly string[], transaction: SqlTransaction): Promise<void> {
    await this.table.executeAsync(new MessageQuery(Resources.endUnreadReplies, [JSON.stringify(keptIds)], MessageReach.none), transaction);
  }

  public async listWithRunningSubAgentsAsync(transaction?: SqlTransaction): Promise<readonly Message[]> {
    return this.table.reader.readAll(await this.table.queryAsync(new MessageQuery(Resources.selectRepliesWithRunningSubAgents, [], MessageReach.all), transaction));
  }

  public async listChangesAsync(sequence: number, limit: number, transaction?: SqlTransaction): Promise<readonly Change[]> {
    if (Object.isUndefined(transaction))
      return this.table.readInTransactionAsync(t => this.listChangesAsync(sequence, limit, t));
    const changes = await this.context.database.changeFeed.readAfterAsync(sequence, limit, transaction);
    const changed = [...new Set(changes.filter(t => MessagesService.holdsMessage(t)).map(t => t.entityId))];
    if (changed.length === 0)
      return changes;
    const records = await this.table.queryAsync(new MessageQuery(Resources.selectMessagesByIds, [JSON.stringify(changed)], MessageReach.ofReadable(changed)), transaction);
    const unjoined = await this.table.listUnjoinedAsync(changed, transaction);
    const messages = new Map(records.filter(t => !unjoined.has(t.readString(Resources.idColumn)) && MessageChangeCut.isReadable(t)).map(t => [t.readString(Resources.idColumn), t.readString(Resources.jsonColumn)]));
    return changes.map(t => MessagesService.holdsMessage(t)
      ? new Change(t.sequence, t.entity, t.entityId, t.operation, messages.get(t.entityId) ?? t.payload, t.createdAt) : t);
  }

  public async nextSequenceAsync(chatId: string, transaction?: SqlTransaction): Promise<number> {
    const [record] = await this.table.queryAsync(new MessageQuery(Resources.selectLastSequenceByChat, [chatId], MessageReach.none), transaction);
    if (Object.isUndefined(record))
      return 0;

    return record.readInteger(Resources.sequenceColumn) + 1;
  }

  public hasStartedAsync(chatId: string, transaction?: SqlTransaction): Promise<boolean> {
    return this.existsAsync(new MessageQuery(Resources.selectWrittenMessageExists, [chatId], MessageReach.none), transaction);
  }

  public async findWaitingPlaceAsync(chatId: string, startedIds: readonly string[], startingId: string | null, transaction: SqlTransaction,
    asideIds: readonly string[] = []): Promise<WaitingPlace> {
    const waiting = new Map<string, number>();
    const starting = new Set<string>();
    const records = await this.table.queryAsync(new MessageQuery(Resources.selectWaitingRows, [chatId, JSON.stringify(asideIds)], MessageReach.none), transaction);
    const hasStarted = (id: string): boolean => startedIds.includes(id) && id !== startingId;
    const answered = new Set(records.filter(t => hasStarted(t.readString(Resources.idColumn))).map(t => t.readNullableString(Resources.triggerIdColumn)));
    for (const record of records) {
      const id = record.readString(Resources.idColumn);
      const triggerId = record.readNullableString(Resources.triggerIdColumn);
      if (hasStarted(id))
        continue;
      waiting.set(id, record.readInteger(Resources.sequenceColumn));
      if (id === startingId)
        starting.add(id);
      if (Object.isNull(triggerId) || answered.has(triggerId) || asideIds.includes(id))
        continue;
      waiting.set(triggerId, record.readInteger(Resources.triggerSequenceColumn));
      if (id === startingId)
        starting.add(triggerId);
    }
    if (waiting.size === 0)
      return new WaitingPlace(chatId, await this.nextSequenceAsync(chatId, transaction));
    const first = Math.min(...waiting.values());
    const rows = (await this.table.queryAsync(new MessageQuery(Resources.selectRowsFromSequence, [chatId, first], MessageReach.none), transaction))
      .map(t => new MessageRow(t.readString(Resources.idColumn), t.readInteger(Resources.sequenceColumn)));
    return new WaitingPlace(chatId, first, [...rows.filter(t => !waiting.has(t.messageId)), ...rows.filter(t => starting.has(t.messageId))],
      rows.filter(t => waiting.has(t.messageId) && !starting.has(t.messageId)));
  }

  public async makeRoomAsync(place: WaitingPlace, count: number, transaction: SqlTransaction): Promise<MovedMessages> {
    const moves = place.movesFor(count);
    if (moves.length === 0)
      return new MovedMessages(place.chatId, [], []);
    this.forgetHeld();
    await this.table.moveAsync(place.chatId, moves, transaction);
    return new MovedMessages(place.chatId, moves, this.table.reader.readAll(await this.table.queryAsync(new MessageQuery(Resources.selectMessagesByChat,
      [place.chatId, Math.min(...moves.map(t => t.to)) - 1], MessageReach.ofChat(place.chatId)), transaction)));
  }

  public async insertAsync(message: Message, transaction?: SqlTransaction, originId: string | null = null): Promise<void> {
    if (Object.isUndefined(transaction))
      return this.context.database.connection.runInTransactionAsync(t => this.insertAsync(message, t, originId));
    this.forgetHeld();
    const json = JSON.stringify(message.toJson());
    await this.table.insertAsync(message, json, transaction);
    await this.context.works.addAsync(message, originId, transaction);
    if (message.author === MessageAuthor.User && !ReplyOrigins.isNotice(message))
      await this.archived.takeBackAsync(message.chatId, transaction,
        Object.isNull(message.sender) ? null : new ChatReturn(message.id, message.sender.name));
  }

  public async updateAsync(message: Message, transaction?: SqlTransaction): Promise<void> {
    if (Object.isUndefined(transaction) && MessagesService.isGrowing(message)) {
      await this.updateOpenAsync(message, false);
      return;
    }
    await this.updateFoundAsync(message, transaction);
  }

  public async updateStreamedAsync(message: Message): Promise<void> {
    if (MessagesService.isGrowing(message))
      await this.updateOpenAsync(message, true);
    else
      await this.updateFoundAsync(message);
  }

  public async isSavedAsync(message: Message): Promise<boolean> {
    return await this.existsAsync(new MessageQuery(Resources.selectMessageExists, [message.id], MessageReach.none)) && this.table.isSaved(message);
  }

  public async updateFoundAsync(message: Message, transaction?: SqlTransaction): Promise<boolean> {
    if (Object.isUndefined(transaction))
      return this.table.runInTransactionAsync(t => this.updateFoundAsync(message, t));
    this.forgetHeld();
    const json = JSON.stringify(message.toJson());
    const isUpdated = await this.table.updateAsync(message, json, transaction);
    if (isUpdated && message.author === MessageAuthor.Provider && !Object.isNull(message.endedAt))
      await this.archived.noteReplyAsync(message.chatId, message.endedAt, transaction);
    return isUpdated;
  }

  public async updateHeldAsync(message: Message, held: Message, isStreamed: boolean): Promise<boolean> {
    if (!MessagesService.isGrowing(message))
      return this.table.runInTransactionAsync(async t => await this.table.isHeldAsync(held, t) && this.updateFoundAsync(message, t));
    const isUpdated = await this.table.updateOpenAsync(message, isStreamed, held);
    this.forgetHeld();
    return isUpdated;
  }

  public async updateEndedAsync(message: Message, transaction?: SqlTransaction): Promise<boolean> {
    if (Object.isUndefined(transaction))
      return this.table.runInTransactionAsync(t => this.updateEndedAsync(message, t));
    const stored = await this.findOneAsync(new MessageQuery(Resources.selectMessageById, [message.id], MessageReach.ofMessage(message.id)), transaction);
    return !Object.isNull(stored) && this.updateFoundAsync(message.withPictureSizes(stored.pictureSizes), transaction);
  }

  public async appendEndedAsync(message: Message, detail: MessageDetail): Promise<Message | null> {
    const appended = await this.table.appendStepAsync(message, detail);
    this.forgetHeld();
    return appended ?? this.table.runInTransactionAsync(t => this.appendReadAsync(message.id, detail, t));
  }

  public addPictureSizesAsync(messageId: string, sizes: readonly PictureSize[], transaction?: SqlTransaction): Promise<boolean> {
    return Object.isUndefined(transaction) ? this.table.runInTransactionAsync(t => this.table.addPictureSizesAsync(messageId, sizes, t))
      : this.table.addPictureSizesAsync(messageId, sizes, transaction);
  }

  public async setCheckpointAsync(messageId: string, checkpointId: string, transaction?: SqlTransaction): Promise<void> {
    await this.table.executeAsync(new MessageQuery(Resources.updateMessageCheckpoint, [checkpointId, messageId], MessageReach.none), transaction);
  }

  public async setCheckpointFolderAsync(messageId: string, folderId: string, transaction?: SqlTransaction): Promise<void> {
    await this.table.executeAsync(new MessageQuery(Resources.updateMessageCheckpointFolder, [folderId, messageId], MessageReach.none), transaction);
  }

  private async updateOpenAsync(message: Message, isStreamed: boolean): Promise<void> {
    await this.table.updateOpenAsync(message, isStreamed);
    this.forgetHeld();
  }

  private async appendReadAsync(messageId: string, detail: MessageDetail, transaction: SqlTransaction): Promise<Message | null> {
    const stored = await this.findAsync(messageId, transaction);
    if (Object.isNull(stored))
      return null;
    const appended = stored.withDetail(new MessageDetail(stored.details.length, detail.kind, detail.text, detail.payload, detail.createdAt,
      detail.parentSequence));
    await this.updateFoundAsync(appended, transaction);
    return appended;
  }

  private static isGrowing(message: Message): boolean {
    return MessagesService.openStatuses.includes(message.status) || MessageFacts.runsHelper(message);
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

  private recordsAsync(read: MessagePageRead, transaction: SqlTransaction | undefined, signal: AbortSignal | undefined): Promise<readonly DataRecord[]> {
    return Object.isUndefined(transaction) ? this.pages.readAsync(read, signal) : this.table.queryAsync(read.query, transaction, signal);
  }

  private async listFoldedAsync(params: MessagePageParams, read: readonly Message[], transaction: SqlTransaction | undefined,
    signal: AbortSignal | undefined): Promise<readonly Message[]> {
    const edge = read.at(-1);
    if (Object.isUndefined(edge) || read.length >= params.limit)
      return [];
    const folded: Message[] = [];
    let { sequence } = edge;
    for (let left = params.limit - read.length, length = 0; left > 0 && length < Resources.foldedReadLength; left--) {
      await StepPace.hearStopAsync(signal);
      const [record] = await this.recordsAsync(Object.isNull(params.afterSequence) ? new MessagePageRead(params.chatId, sequence, null, 1)
        : new MessagePageRead(params.chatId, null, sequence, 1), transaction, signal);
      if (Object.isUndefined(record))
        break;
      sequence = record.readInteger(Resources.sequenceColumn);
      length += Buffer.byteLength(record.readString(Resources.jsonColumn), Resources.utf8Encoding);
      folded.push(...this.table.reader.readAll([record]).map(t => new FoldedReply(t).message));
    }
    return folded;
  }

  private static holdsMessage(change: Change): boolean {
    return change.entity === ChangeEntity.Message && change.operation !== ChangeOperation.Delete;
  }

  private static planSequenceOf(message: Message): number {
    return Math.max(-1, ...message.details.filter(t => t.kind === DetailKind.Plan && !t.isNested).map(t => t.sequence));
  }
}
