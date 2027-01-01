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
import { type Message, MessageAuthor, type MessagePageParams, ReplyDivision } from "@noldova/teamrun.protocol";

import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ILightRow } from "../../interfaces/i-light-row.js";
import { CopiedLightRow } from "../../models/copied-light-row.js";
import { LightRow } from "../../models/light-row.js";
import { LightView } from "../../models/light-view.js";
import { MessagePageRead } from "../../models/message-page-read.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import { StepPace } from "../step-pace.js";
import type { MessageTable } from "./message-table.js";
import { StoredMessageReader } from "./stored-message.reader.js";

export class LightPagesReader {
  private readonly table: MessageTable;
  private readonly listAskedAsync: IMessagesService["listAskedAsync"];
  private readonly keepCopies: (chatId: string) => void;
  private readonly renewCopy: (messageId: string) => void;

  public constructor(table: MessageTable, listAskedAsync: IMessagesService["listAskedAsync"], keepCopies: (chatId: string) => void,
    renewCopy: (messageId: string) => void) {
    this.table = table;
    this.listAskedAsync = listAskedAsync;
    this.keepCopies = keepCopies;
    this.renewCopy = renewCopy;
  }

  public async readAsync(params: MessagePageParams, transaction: SqlTransaction, signal: AbortSignal | undefined): Promise<readonly Message[]> {
    const { chatId, beforeSequence, afterSequence, limit } = params;
    if (!params.isAround) {
      const { messages, folded } = await this.readOnAsync(chatId, beforeSequence, afterSequence, limit, new LightView(), transaction, signal);
      return this.withSteeredAsync(Object.isNull(afterSequence) ? messages.toReversed() : messages, folded, transaction, signal);
    }
    const kept = Math.min(Resources.fewestLightAbove, Math.ceil(limit / 2));
    const below = await this.readOnAsync(chatId, null, afterSequence, limit - kept, new LightView(), transaction, signal);
    const above = await this.readOnAsync(chatId, beforeSequence, null, limit - below.messages.length,
      new LightView(kept, below.height), transaction, signal);
    return this.withSteeredAsync([...above.messages.toReversed(), ...below.messages], new Set([...above.folded, ...below.folded]), transaction, signal);
  }

  private async withSteeredAsync(messages: readonly Message[], folded: ReadonlySet<string>, transaction: SqlTransaction,
    signal: AbortSignal | undefined): Promise<readonly Message[]> {
    const steered = messages.filter(t => LightPagesReader.isPersonsMessage(t)).map(t => ReplyDivision.steeredIntoOf(t))
      .filter(t => !Object.isNull(t) && folded.has(t));
    if (steered.length === 0)
      return messages;
    const query = new MessageQuery(Resources.selectMessagesByIds, [JSON.stringify(steered)], MessageReach.none);
    const records = await this.table.queryAsync(query, transaction, signal);
    const whole = new Map(this.table.reader.readAll(records).map((t): [string, Message] => [t.id, t]));
    return messages.map(t => whole.get(t.id) ?? t);
  }

  private async readOnAsync(chatId: string, before: number | null, after: number | null, limit: number, view: LightView, transaction: SqlTransaction,
    signal: AbortSignal | undefined): Promise<LightView> {
    let [beforeSequence, afterSequence] = [before, after];
    while (!view.isFull && view.messages.length < limit) {
      await StepPace.hearStopAsync(signal);
      const size = Math.min(Resources.lightBlockLength, limit - view.messages.length);
      const query = new MessagePageRead(chatId, beforeSequence, afterSequence, size, Resources.lightReadLength).lightQuery;
      const stored = await this.table.queryStoredAsync(query, transaction, signal);
      if (stored.length === 0)
        break;
      const asked = new Set(await this.listAskedAsync(stored.map(t => t.readString(Resources.idColumn)), transaction));
      const chosen = view.choose(LightPagesReader.rowsOf(stored, asked));
      if (chosen.some(t => t.lacksCopy))
        this.keepCopies(chatId);
      const read = await this.wholeOfAsync(chosen.filter(t => !view.isLight(t)), transaction, signal);
      const records = await this.table.stored.expandAsync(chosen.map(t => read.get(t.id) ?? t.lightRecord()), transaction, signal);
      for (const [index, record] of records.entries()) {
        const row = chosen[index];
        if (!Object.isUndefined(row))
          view.messages.push(...await this.shownOfAsync(row, record, view.isLight(row), transaction, signal));
      }
      const places = chosen.map(t => t.sequence);
      beforeSequence = Object.isNull(after) ? Math.min(...places) : null;
      afterSequence = Object.isNull(after) ? null : Math.max(...places);
    }
    return view;
  }

  private async shownOfAsync(row: ILightRow, record: DataRecord, isLight: boolean, transaction: SqlTransaction,
    signal: AbortSignal | undefined): Promise<readonly Message[]> {
    const isFromCopy = row.isCopied && (isLight || !Object.isNull(row.whole));
    const copy = isFromCopy ? StoredMessageReader.strictOf(record) : null;
    if (isFromCopy && Object.isNull(copy))
      return this.originalOfAsync(row.id, isLight, transaction, signal);
    const messages = Object.isNull(copy) ? this.table.reader.readAll([record]) : [copy];
    return isLight ? messages.map(t => row.lightOf(t)) : messages;
  }

  private async originalOfAsync(id: string, isLight: boolean, transaction: SqlTransaction, signal: AbortSignal | undefined): Promise<readonly Message[]> {
    this.renewCopy(id);
    const shown: Message[] = [];
    const query = new MessageQuery(Resources.selectWholeMessagesByIds, [JSON.stringify([id])], MessageReach.none);
    for (const original of await this.table.queryStoredAsync(query, transaction, signal)) {
      const row = new LightRow(original, false);
      for (const record of await this.table.stored.expandAsync([isLight ? row.lightRecord() : row.whole], transaction, signal))
        shown.push(...await this.shownOfAsync(row, record, isLight, transaction, signal));
    }
    return shown;
  }

  private async wholeOfAsync(rows: readonly ILightRow[], transaction: SqlTransaction,
    signal: AbortSignal | undefined): Promise<ReadonlyMap<string, DataRecord>> {
    const read = rows.map(t => t.whole).filter(t => !Object.isNull(t));
    const copied = rows.filter(t => Object.isNull(t.whole)).map(t => t.id);
    const query = new MessageQuery(Resources.selectWholeMessagesByIds, [JSON.stringify(copied)], MessageReach.none);
    const whole = copied.length === 0 ? read : [...read, ...await this.table.queryStoredAsync(query, transaction, signal)];
    return new Map(whole.map((t): [string, DataRecord] => [t.readString(Resources.idColumn), t]));
  }

  private static *rowsOf(stored: readonly DataRecord[], asked: ReadonlySet<string>): Generator<ILightRow> {
    for (const record of stored) {
      const isAsked = asked.has(record.readString(Resources.idColumn));
      yield CopiedLightRow.isCopied(record) ? new CopiedLightRow(record, isAsked) : new LightRow(record, isAsked);
    }
  }

  private static isPersonsMessage(message: Message): boolean {
    const { author, chatId, sender } = message;
    return author === MessageAuthor.User && (Object.isNull(sender) || sender.outside || sender.chatId === chatId);
  }
}
