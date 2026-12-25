/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Message, MessagePageParams } from "@noldova/teamrun.protocol";

import { LightRow } from "../../models/light-row.js";
import { LightView } from "../../models/light-view.js";
import { MessagePageRead } from "../../models/message-page-read.js";
import { Resources } from "../../resources.js";
import { StepPace } from "../step-pace.js";
import type { MessageTable } from "./message-table.js";

export class LightPagesReader {
  private readonly table: MessageTable;

  public constructor(table: MessageTable) {
    this.table = table;
  }

  public async readAsync(params: MessagePageParams, transaction: SqlTransaction, signal: AbortSignal): Promise<readonly Message[]> {
    const { chatId, beforeSequence, afterSequence, limit } = params;
    if (!params.isAround) {
      const { messages } = await this.readOnAsync(chatId, beforeSequence, afterSequence, limit, new LightView(), transaction, signal);
      return Object.isNull(afterSequence) ? messages.toReversed() : messages;
    }
    const kept = Math.min(Resources.fewestLightAbove, Math.ceil(limit / 2));
    const below = await this.readOnAsync(chatId, null, afterSequence, limit - kept, new LightView(), transaction, signal);
    const above = await this.readOnAsync(chatId, beforeSequence, null, limit - below.messages.length,
      new LightView(kept, below.height), transaction, signal);
    return [...above.messages.toReversed(), ...below.messages];
  }

  private async readOnAsync(chatId: string, before: number | null, after: number | null, limit: number, view: LightView, transaction: SqlTransaction,
    signal: AbortSignal): Promise<LightView> {
    let [beforeSequence, afterSequence] = [before, after];
    while (!view.isFull && view.messages.length < limit) {
      await StepPace.hearStopAsync(signal);
      const size = Math.min(Resources.lightBlockLength, limit - view.messages.length);
      const query = new MessagePageRead(chatId, beforeSequence, afterSequence, size, Resources.lightReadLength).query;
      const rows = (await this.table.queryStoredAsync(query, transaction, signal)).map(t => new LightRow(t));
      if (rows.length === 0)
        break;
      const chosen = view.choose(rows);
      const records = await this.table.stored.expandAsync(chosen.map(t => view.isLight(t) ? t.lightRecord() : t.record), transaction, signal);
      records.forEach((record, index) => {
        const message = this.table.reader.read(record);
        const row = chosen[index];
        if (!Object.isNull(message) && !Object.isUndefined(row))
          view.messages.push(view.isLight(row) ? row.lightOf(message) : message);
      });
      const last = chosen.at(-1)?.record.readInteger(Resources.sequenceColumn) ?? null;
      beforeSequence = Object.isNull(after) ? last : null;
      afterSequence = Object.isNull(after) ? null : last;
    }
    return view;
  }
}
