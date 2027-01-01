/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChangeOperation, type DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import type { JsonValue } from "@noldova/context.json";
import { type Message, type MessageDetail, type PictureSize, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../../enums/change-entity.js";
import { ValueReturn } from "../../enums/value-return.js";
import type { ILog } from "../../interfaces/i-log.js";
import { MessageFacts } from "../../models/message-facts.js";
import type { MessageMove } from "../../models/message-move.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import type { PreparedContent } from "../../models/prepared-content.js";
import { SavedReply } from "../../models/saved-reply.js";
import { SteppedReply } from "../../models/stepped-reply.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { MessageChangeCut } from "../message-change-cut.js";
import { StepPace } from "../step-pace.js";
import { UnflushedTransaction } from "../unflushed-transaction.js";
import { DamagedSteps } from "./damaged-steps.js";
import { DatabaseDamage } from "./database-damage.js";
import { ReportedWindows } from "./reported-windows.js";
import { StoredMessageReader } from "./stored-message.reader.js";
import { StoredValues } from "./stored-values.js";
import { UnreadableSteps } from "./unreadable-steps.js";

export class MessageTable {
  public readonly reader: StoredMessageReader;
  public readonly stored: StoredValues;
  public readonly windows: ReportedWindows;
  private readonly context: DatabaseContext;
  private readonly saved: Map<string, SavedReply> = new Map();
  private readonly stepped: Map<string, SteppedReply> = new Map();
  private readonly written: WeakMap<SqlTransaction, MessageReach[]> = new WeakMap();
  private isRecovered: boolean = false;

  public constructor(context: DatabaseContext, log: ILog | null = null, stored: StoredValues = new StoredValues()) {
    this.context = context;
    this.reader = new StoredMessageReader(log);
    this.stored = stored;
    this.windows = new ReportedWindows(this);
  }

  public async runInTransactionAsync<T>(action: (transaction: SqlTransaction) => Promise<T>): Promise<T> {
    const saved = [...this.stepped.values()];
    const written: MessageReach[] = [];
    const result = await this.context.database.connection.runInTransactionAsync(t => {
      this.written.set(t, written);
      return action(t);
    });
    for (const reply of saved)
      if (this.stepped.get(reply.messageId) === reply && written.some(t => t.includes(reply)))
        this.stepped.delete(reply.messageId);
    return result;
  }

  public readInTransactionAsync<T>(action: (transaction: SqlTransaction) => Promise<T>): Promise<T> {
    return this.runInTransactionAsync(t => {
      UnflushedTransaction.mark(t);
      return action(t);
    });
  }

  public async queryAsync(query: MessageQuery, transaction?: SqlTransaction, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    if (!Object.isUndefined(transaction)) {
      await this.joinAsync(query.reach, transaction, signal);
      return this.stored.expandAsync(await transaction.queryAsync(query.query), transaction, signal);
    }
    const isJoining = !Object.isNull(query.reach.unjoined);
    if (isJoining && !this.isRecovered)
      await this.recoverAsync();
    if (!isJoining || ![...this.stepped.values()].some(t => query.reach.includes(t))) {
      const records = await this.context.database.connection.queryAsync(query.query);
      if (!records.some(t => StoredValues.hasStored(t)))
        return records;
    }
    return this.readInTransactionAsync(t => this.queryAsync(query, t, signal));
  }

  public async queryStoredAsync(query: MessageQuery, transaction: SqlTransaction, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    await this.joinAsync(query.reach, transaction, signal);
    return transaction.queryAsync(query.query);
  }

  public async queryDamagedAsync(query: MessageQuery, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    const connection = this.context.database.connection;
    await DatabaseDamage.recoverAsync(() => this.readInTransactionAsync(t => this.joinAsync(query.reach, t, signal)), () => Promise.resolve());
    return this.stored.expandAsync(await connection.queryAsync(query.query), connection, signal, true);
  }

  public async executeAsync(query: MessageQuery, transaction?: SqlTransaction): Promise<number> {
    if (Object.isUndefined(transaction) && Object.isNull(query.reach.unjoined))
      return this.context.database.connection.executeAsync(query.query);
    if (Object.isUndefined(transaction))
      return this.runInTransactionAsync(t => this.executeAsync(query, t));
    await this.joinAsync(query.reach, transaction);
    this.forgetSaved(query.reach);
    return transaction.executeAsync(query.query);
  }

  public isSaved(message: Message): boolean {
    return this.saved.get(message.id)?.holds(message) === true;
  }

  public async isHeldAsync(message: Message, transaction: SqlTransaction): Promise<boolean> {
    if (this.isSaved(message))
      return true;
    const query = new MessageQuery(Resources.selectMessageById, [message.id], MessageReach.ofMessage(message.id));
    const json = JSON.stringify(message.toJson());
    return this.reader.readAll(await this.queryAsync(query, transaction)).some(t => JSON.stringify(t.toJson()) === json);
  }

  public async listUnjoinedAsync(messageIds: readonly string[], transaction: SqlTransaction): Promise<ReadonlySet<string>> {
    return new Set((await transaction.queryAsync(new SqlQuery(Resources.selectUnjoinedRepliesByIds, [JSON.stringify(messageIds)]))).map(t => t.readString(Resources.idColumn)));
  }

  public async insertAsync(message: Message, json: string, transaction: SqlTransaction): Promise<void> {
    await this.markAsync(message, json, transaction);
    await transaction.executeAsync(new SqlQuery(Resources.insertMessage,
      [message.id, message.chatId, message.sequence, message.status, json, message.createdAt, message.createdAt, null]));
    await this.saveFactsAsync(message, transaction);
    await this.recordAsync(message.id, ChangeOperation.Insert, transaction);
    this.keepCopy(message);
  }

  public async updateAsync(message: Message, json: string, transaction: SqlTransaction): Promise<boolean> {
    this.saved.delete(message.id);
    return this.writeWholeAsync(message, json, transaction);
  }

  public async addPictureSizesAsync(messageId: string, sizes: readonly PictureSize[], transaction: SqlTransaction): Promise<boolean> {
    this.saved.delete(messageId);
    await this.joinAsync(MessageReach.ofMessage(messageId), transaction);
    const json = JSON.stringify(sizes.map(t => t.toJson()));
    const added = Buffer.byteLength(`,"${ProtocolResources.pictureSizesField}":${json}`, Resources.utf8Encoding);
    const isAdded = await transaction.executeAsync(new SqlQuery(Resources.addMessagePictureSizes, [json, added, new Date().toISOString(), messageId])) > 0;
    if (isAdded)
      await this.recordAsync(messageId, ChangeOperation.Update, transaction);
    return isAdded;
  }

  public async moveAsync(chatId: string, moves: readonly MessageMove[], transaction: SqlTransaction): Promise<void> {
    for (const { messageId, to } of moves) {
      this.saved.delete(messageId);
      await this.executeAsync(new MessageQuery(Resources.moveMessage, [-1 - to, to, messageId], MessageReach.ofMessage(messageId)), transaction);
    }
    await transaction.executeAsync(new SqlQuery(Resources.placeMovedMessages, [chatId]));
    for (const { messageId, to } of moves) {
      await transaction.executeAsync(new SqlQuery(Resources.moveMessageFacts, [to, messageId]));
      await transaction.executeAsync(new SqlQuery(Resources.moveReadingPosition, [to, chatId, messageId]));
      await this.recordAsync(messageId, ChangeOperation.Update, transaction);
    }
  }

  public async updateOpenAsync(message: Message, isStreamed: boolean, held: Message | null = null): Promise<boolean> {
    const reply = new SavedReply(message);
    const maySettleLater = isStreamed && (MessageFacts.isOpenStatus(message.status) || this.saved.get(message.id)?.message.status === message.status);
    this.stepped.set(message.id, new SteppedReply(message.id, message.chatId));
    const isFound = await this.runInTransactionAsync(async t => {
      if (maySettleLater)
        UnflushedTransaction.mark(t);
      return (Object.isNull(held) || await this.isHeldAsync(held, t)) && this.writeOpenAsync(reply, t);
    });
    if (isFound)
      reply.markStored();
    else
      this.saved.delete(message.id);
    return isFound;
  }

  public async appendStepAsync(message: Message, detail: MessageDetail): Promise<Message | null> {
    if (!MessageFacts.isPlain(detail) || !MessageFacts.tellsSame(undefined, detail))
      return null;
    const reply = new SavedReply(message.withDetail(detail));
    this.stepped.set(message.id, new SteppedReply(message.id, message.chatId));
    const isAdded = await this.runInTransactionAsync(async t => {
      const isSaved = this.isSaved(message);
      this.saved.delete(message.id);
      const [record] = await t.queryAsync(new SqlQuery(Resources.countMessageSteps, [message.id]));
      if (record?.readInteger(Resources.stepsColumn) !== message.details.length)
        return false;
      await t.executeAsync(new SqlQuery(Resources.upsertOpenReplyStep,
        [message.details.length, JSON.stringify(detail.toJson()), new Date().toISOString(), message.id]));
      await this.recordAsync(message.id, ChangeOperation.Update, t);
      if (isSaved)
        this.saved.set(message.id, reply);
      return true;
    });
    if (!isAdded)
      return null;
    reply.markStored();
    return reply.message;
  }

  public async saveFactsAsync(message: Message, transaction: SqlTransaction): Promise<void> {
    this.windows.note(message);
    const facts = new MessageFacts(message);
    await transaction.executeAsync(new SqlQuery(Resources.saveMessageFacts, facts.values));
    if (facts.isOpen) {
      await transaction.executeAsync(new SqlQuery(Resources.removeMessageText, [message.id]));
      return;
    }
    await transaction.executeAsync(new SqlQuery(Resources.removeChangedMessageText, [message.id, facts.text]));
    await transaction.executeAsync(new SqlQuery(Resources.addMissingMessageText, [facts.text, message.id]));
  }

  public bringBackAsync(messageId: string, hash: string, content: PreparedContent | null): Promise<ValueReturn> {
    return this.context.database.connection.runInTransactionAsync(async t => {
      this.saved.delete(messageId);
      const [record] = await t.queryAsync(new SqlQuery(Resources.selectMessageById, [messageId]));
      if (Object.isUndefined(record))
        return ValueReturn.Whole;
      const result = await StoredValues.bringBackAsync(messageId, record.readString(Resources.jsonColumn), hash, content, t);
      if (result === ValueReturn.Back)
        await this.recordAsync(messageId, ChangeOperation.Update, t);
      if (result !== ValueReturn.Lost)
        await t.executeAsync(new SqlQuery(Resources.saveWrittenFolders, [null, messageId]));
      return result;
    });
  }

  public bringStepBackAsync(messageId: string, place: number, whole: JsonValue | null): Promise<ValueReturn> {
    return this.runInTransactionAsync(async t => {
      await this.joinAsync(MessageReach.ofMessage(messageId), t);
      const query = new SqlQuery(Resources.selectMessageById, [messageId]);
      const [record] = await t.queryAsync(query);
      const json = record?.readString(Resources.jsonColumn) ?? String.empty;
      const steps = StoredValues.stepsOf(json);
      const step = steps[place];
      if (Object.isUndefined(step) || !DamagedSteps.isDamaged(step))
        return ValueReturn.Whole;
      if (Object.isNull(whole) || !DamagedSteps.isSame(step, whole))
        return ValueReturn.Lost;
      const repaired = JSON.stringify({ ...StoredValues.messageOf(json), [ProtocolResources.detailsField]: steps.with(place, whole) });
      this.saved.delete(messageId);
      await t.executeAsync(new SqlQuery(Resources.repairMessage, [repaired, messageId]));
      await StoredValues.keepOnlyAsync(messageId, repaired, t);
      for (const message of this.reader.readAll(await this.stored.expandAsync(await t.queryAsync(query), t)))
        await this.saveFactsAsync(message, t);
      await this.recordAsync(messageId, ChangeOperation.Update, t);
      return ValueReturn.Back;
    });
  }

  public async deleteByChatAsync(chatId: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteOpenReplyStepsByChat, [chatId]));
    await this.deleteWorksAsync(chatId, 0, transaction);
    await transaction.executeAsync(new SqlQuery(Resources.deleteMessagesByChat, [chatId]));
    this.forgetSaved(MessageReach.ofChat(chatId));
    this.written.get(transaction)?.push(MessageReach.ofChat(chatId));
  }

  public async deleteFromSequenceAsync(chatId: string, sequence: number, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteOpenReplyStepsFromSequence, [chatId, sequence]));
    await this.deleteWorksAsync(chatId, sequence, transaction);
    await transaction.executeAsync(new SqlQuery(Resources.deleteMessagesFromSequence, [chatId, sequence]));
  }

  private async deleteWorksAsync(chatId: string, sequence: number, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteWorksFromSequence, [chatId, sequence]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteWorkMessagesFromSequence, [chatId, sequence]));
    this.context.works.noteChanged(true);
  }

  private forgetSaved(reach: MessageReach): void {
    for (const { message } of [...this.saved.values()])
      if (reach.includes(new SteppedReply(message.id, message.chatId)))
        this.saved.delete(message.id);
  }

  private async recoverAsync(): Promise<void> {
    const connection = this.context.database.connection;
    if ((await connection.queryAsync(new SqlQuery(Resources.selectUnjoinedReplies))).length > 0)
      await this.readInTransactionAsync(t => this.joinAsync(MessageReach.all, t));
    this.isRecovered = true;
  }

  private async writeOpenAsync(reply: SavedReply, transaction: SqlTransaction): Promise<boolean> {
    const message = reply.message;
    const previous = this.saved.get(message.id);
    this.saved.set(message.id, reply);
    const step = previous?.stepTo(reply, new Date().toISOString()) ?? null;
    if (Object.isNull(step) || previous?.savesStepAlone(reply, step) !== true)
      return this.writeWholeAsync(message, JSON.stringify(message.toJson()), transaction);
    const isFound = await transaction.executeAsync(new SqlQuery(Resources.upsertOpenReplyStep, [step.position, step.json, step.updatedAt, step.messageId])) > 0;
    if (isFound) {
      if (previous?.tellsSameAs(reply, step) !== true)
        await this.saveFactsAsync(message, transaction);
      await this.recordAsync(message.id, ChangeOperation.Update, transaction);
    }
    return isFound;
  }

  private async writeWholeAsync(message: Message, whole: string, transaction: SqlTransaction): Promise<boolean> {
    const json = await this.withUnreadableStepsAsync(message, whole, transaction);
    if (Object.isNull(json))
      return false;
    await this.markAsync(message, json, transaction, json !== whole);
    const isFound = await transaction.executeAsync(new SqlQuery(Resources.updateMessage,
      [message.status, message.sequence, json, new Date().toISOString(), null, message.id])) > 0;
    if (!isFound)
      await transaction.executeAsync(new SqlQuery(Resources.deleteMessageContentUses, [message.id]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteOpenReplySteps, [message.id]));
    this.written.get(transaction)?.push(MessageReach.ofMessage(message.id));
    if (isFound) {
      await this.saveFactsAsync(message, transaction);
      await this.recordAsync(message.id, ChangeOperation.Update, transaction);
      this.keepCopy(message);
    }
    return isFound;
  }

  private async withUnreadableStepsAsync(message: Message, json: string, transaction: SqlTransaction): Promise<string | null> {
    if (!message.details.some(t => t.isUnreadable))
      return json;
    await this.joinAsync(MessageReach.ofMessage(message.id), transaction);
    const stored = await transaction.queryAsync(new SqlQuery(Resources.selectMessageById, [message.id]));
    const [record] = stored;
    const isKnown = !Object.isUndefined(record)
      && new UnreadableSteps(record.readString(Resources.jsonColumn), record.readString(Resources.jsonColumn)).knows(message);
    const [read] = isKnown ? stored : await this.stored.expandAsync(stored, transaction);
    return Object.isUndefined(record) || Object.isUndefined(read) ? json
      : new UnreadableSteps(record.readString(Resources.jsonColumn), read.readString(Resources.jsonColumn)).putBack(message);
  }

  private async markAsync(message: Message, json: string, transaction: SqlTransaction, hasUnreadable: boolean = false): Promise<void> {
    if (hasUnreadable || Resources.openMessageStatuses.includes(message.status) || !this.stored.mayShorten(json)) {
      await StoredValues.keepOnlyAsync(message.id, json, transaction);
      return;
    }
    await transaction.executeAsync(new SqlQuery(Resources.markUnshortened, [message.id]));
    this.context.messageShortening.start();
  }

  private keepCopy(message: Message): void {
    if (!Resources.openMessageStatuses.includes(message.status))
      this.context.messageShortening.keepCopies(message.chatId, message.id);
  }

  private async recordAsync(messageId: string, operation: ChangeOperation, transaction: SqlTransaction): Promise<void> {
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Message, messageId, operation, JSON.stringify({ [Resources.idColumn]: messageId }), transaction);
  }

  private async joinAsync(reach: MessageReach, transaction: SqlTransaction, signal?: AbortSignal): Promise<void> {
    if (Object.isNull(reach.unjoined))
      return;
    const skipped: string[] = [];
    for (const record of await transaction.queryAsync(reach.unjoined)) {
      const messageId = record.readString(Resources.idColumn);
      await StepPace.hearStopAsync(signal);
      if (reach.skipsUnreadable && !await this.isReadableAsync(messageId, transaction)) {
        skipped.push(messageId);
        continue;
      }
      if (await transaction.executeAsync(new SqlQuery(Resources.joinOpenReplySteps, [messageId])) > 0) {
        await StepPace.hearStopAsync(signal);
        await transaction.executeAsync(new SqlQuery(Resources.deleteOpenReplySteps, [messageId]));
      }
    }
    await StepPace.hearStopAsync(signal);
    this.written.get(transaction)?.push(skipped.length === 0 ? reach : reach.without(skipped));
  }

  private async isReadableAsync(messageId: string, transaction: SqlTransaction): Promise<boolean> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectOpenReplyParts, [messageId, messageId])))
      .every(t => MessageChangeCut.isReadablePart(t));
  }
}
