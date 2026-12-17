/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, type JsonReader } from "@noldova/context.json";
import { JsonDepth, Message, MessageDetail } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { SteppedWork } from "./stepped-work.js";
import { UnflushedTransaction } from "./unflushed-transaction.js";

export class MessageChangeCut extends SteppedWork {
  private readonly kept: Set<string> = new Set();

  public get keptCount(): number {
    return this.kept.size;
  }

  public static isReadable(record: DataRecord): boolean {
    const id = record.readString(Resources.idColumn);
    return MessageChangeCut.reads(record, t => Message.fromJson(t.toJson()).id === id);
  }

  public static isReadablePart(record: DataRecord): boolean {
    return record.readInteger(Resources.positionColumn) === Resources.headerPosition ? MessageChangeCut.isReadable(record) : MessageChangeCut.reads(record, t => {
      MessageDetail.fromJson(t.toJson());
      return true;
    });
  }

  protected override async takeStepAsync(budget: number): Promise<boolean> {
    return await UnflushedTransaction.runAsync(this.connection, t => this.cutAsync(t, budget)) || await super.takeStepAsync(budget);
  }

  protected override async stepAsync(transaction: SqlTransaction, budget: number): Promise<boolean> {
    if (await this.cutAsync(transaction, budget))
      return true;
    const [owed] = await transaction.queryAsync(new SqlQuery(Resources.selectOwedMessageChanges));
    if (!Object.isUndefined(owed))
      await transaction.executeAsync(new SqlQuery(Resources.forgetReclaim, [Resources.changesWork, owed.readInteger(Resources.generationColumn)]));
    return false;
  }

  private async cutAsync(transaction: SqlTransaction, budget: number): Promise<boolean> {
    const [owed] = await transaction.queryAsync(new SqlQuery(Resources.selectOwedMessageChanges));
    if (Object.isUndefined(owed))
      return false;
    const position = owed.readInteger(Resources.positionColumn);
    const end = SteppedWork.endOf(await transaction.queryAsync(new SqlQuery(Resources.selectMessageChangeStepRows, [position, Resources.indexStepRows])), budget);
    if (Object.isNull(end))
      return false;
    const held: string[] = [];
    const copied = await transaction.queryAsync(new SqlQuery(Resources.selectCopiedMessages, [position, end]));
    const copiedIds = JSON.stringify(copied.map(t => t.readString(Resources.idColumn)));
    const steps = await transaction.queryAsync(new SqlQuery(Resources.selectOpenReplyStepsByIds, [copiedIds]));
    const broken = new Set(steps.filter(t => !MessageChangeCut.isReadablePart(t)).map(t => t.readString(Resources.idColumn)));
    for (const record of copied) {
      const id = record.readString(Resources.idColumn);
      if (!Object.isNull(record.readNullableString(Resources.jsonColumn)) && !broken.has(id) && MessageChangeCut.isReadable(record))
        held.push(id);
      else
        this.kept.add(id);
    }
    if (held.length > 0) {
      await transaction.executeAsync(new SqlQuery(Resources.cutMessageChanges, [position, end, JSON.stringify(held)]));
      await transaction.executeAsync(new SqlQuery(Resources.oweReclaim, [Resources.vacuumWork]));
    }
    await transaction.executeAsync(new SqlQuery(Resources.advanceMessageChanges, [end]));
    return true;
  }

  private static reads(record: DataRecord, read: (json: JsonReader) => boolean): boolean {
    const json = record.readString(Resources.jsonColumn);
    try {
      return read(JsonDepth.parse(json));
    }
    catch (error) {
      if (error instanceof JsonException || error instanceof ArgumentException)
        return false;
      throw error;
    }
  }
}
