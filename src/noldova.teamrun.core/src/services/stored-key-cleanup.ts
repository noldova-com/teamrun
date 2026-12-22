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
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, type JsonObject, type JsonValue } from "@noldova/context.json";
import { JsonDepth, MessageDetail, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../enums/change-entity.js";
import type { IStoredKeyHider } from "../interfaces/i-stored-key-hider.js";
import { Resources } from "../resources.js";
import type { DiskRoom } from "./disk-room.js";
import { HiddenText } from "./hidden-text.js";
import type { MessageTable } from "./messages/message-table.js";
import type { StepPace } from "./step-pace.js";
import { SteppedWork } from "./stepped-work.js";

export class StoredKeyCleanup extends SteppedWork {
  private readonly table: MessageTable;
  private readonly hider: IStoredKeyHider;
  private readonly room: DiskRoom;
  private readonly kept: Set<string> = new Set();
  private changed: number = 0;

  public constructor(connection: SqlConnection, table: MessageTable, hider: IStoredKeyHider, room: DiskRoom, pace?: StepPace) {
    super(connection, pace);
    this.table = table;
    this.hider = hider;
    this.room = room;
  }

  public get changedCount(): number {
    return this.changed;
  }

  public get keptCount(): number {
    return this.kept.size;
  }

  protected override async takeStepAsync(budget: number): Promise<boolean> {
    this.room.require();
    const changed = this.changed;
    const isWorking = await super.takeStepAsync(budget);
    if (this.changed > changed)
      this.table.markRewritten();
    return isWorking;
  }

  protected override async stepAsync(transaction: SqlTransaction, budget: number): Promise<boolean> {
    const rows = await transaction.queryAsync(new SqlQuery(Resources.selectOwedReclaimPositions));
    const owed = new Map(rows.map(t => [t.readString(Resources.workColumn), t]));
    const place = Resources.storedKeyPlaces.find(t => owed.has(t.work));
    const debt = Object.isUndefined(place) ? undefined : owed.get(place.work);
    if (Object.isUndefined(place) || Object.isUndefined(debt))
      return false;
    const position = debt.readInteger(Resources.positionColumn);
    const end = SteppedWork.endOf(await transaction.queryAsync(new SqlQuery(place.selectRows, [position, Resources.indexStepRows])), budget);
    if (Object.isNull(end)) {
      await transaction.executeAsync(new SqlQuery(Resources.forgetReclaim, [place.work, debt.readInteger(Resources.generationColumn)]));
      return true;
    }
    let changed = 0;
    for (const record of await transaction.queryAsync(new SqlQuery(place.selectCandidates, [position, end])))
      if (await this.cleanAsync(place.work, place.update, record, transaction))
        changed++;
    if (changed > 0)
      await transaction.executeAsync(new SqlQuery(Resources.oweReclaim, [Resources.vacuumWork]));
    await transaction.executeAsync(new SqlQuery(Resources.advanceReclaim, [end, place.work]));
    this.changed += changed;
    return true;
  }

  private async cleanAsync(work: string, update: string, record: DataRecord, transaction: SqlTransaction): Promise<boolean> {
    const position = record.readInteger(Resources.positionColumn);
    const json = record.readString(Resources.jsonColumn);
    const value = StoredKeyCleanup.parsed(json);
    if (Object.isUndefined(value) || !StoredKeyCleanup.isJsonObject(value))
      return this.keep(work, position);
    if (work === Resources.messageKeysWork)
      return this.cleanMessageAsync(position, value, json, record, transaction);
    const isMessage = record.readString(Resources.entityColumn) === ChangeEntity.Message;
    const hidden = work === Resources.openStepKeysWork ? this.hiddenStepOf(value)
      : isMessage ? this.hiddenMessageOf(value) : this.hider.hideRequest(value);
    if (Object.isNull(hidden))
      return false;
    if (JSON.stringify(value) !== json || !HiddenText.isOnlyHidden(value, hidden))
      return this.keep(work, position);
    await transaction.executeAsync(new SqlQuery(update, [JSON.stringify(hidden), position]));
    return true;
  }

  private async cleanMessageAsync(position: number, message: JsonObject, json: string, record: DataRecord, transaction: SqlTransaction): Promise<boolean> {
    const id = record.readString(Resources.idColumn);
    const steps = await this.table.stored.expandStepsAsync(message, transaction);
    const hidden = this.hiddenStepsOf(steps);
    if (hidden.size === 0)
      return false;
    const isSafe = JSON.stringify(message) === json
      && [...hidden].every(([index, step]) => HiddenText.isOnlyHidden(steps[index] ?? null, step));
    const compact = isSafe
      ? await this.table.stored.replaceStepsAsync(id, message, record.readNullableInteger(Resources.storedLengthColumn), hidden, transaction) : null;
    if (Object.isNull(compact))
      return this.keep(Resources.messageKeysWork, position);
    await transaction.executeAsync(new SqlQuery(Resources.compactMessage, [compact.json, compact.storedLength, id]));
    return true;
  }

  private hiddenStepsOf(steps: readonly JsonValue[]): ReadonlyMap<number, JsonObject> {
    const hidden = new Map<number, JsonObject>();
    steps.forEach((step, index) => {
      const changed = StoredKeyCleanup.isJsonObject(step) ? this.hiddenStepOf(step) : null;
      if (!Object.isNull(changed))
        hidden.set(index, changed);
    });
    return hidden;
  }

  private hiddenMessageOf(message: JsonObject): JsonObject | null {
    const steps = message[ProtocolResources.detailsField];
    const details = Array.isArray(steps) ? steps : [];
    const hidden = this.hiddenStepsOf(details);
    return hidden.size === 0 ? null : { ...message, [ProtocolResources.detailsField]: details.map((t, index) => hidden.get(index) ?? t) };
  }

  private hiddenStepOf(step: JsonObject): JsonObject | null {
    return StoredKeyCleanup.isReadable(step) ? this.hider.hideStep(step) : null;
  }

  private keep(work: string, position: number): boolean {
    this.kept.add(`${work} ${position}`);
    return false;
  }

  private static isReadable(step: JsonObject): boolean {
    try {
      MessageDetail.fromJson(step);
      return true;
    }
    catch (error) {
      if (error instanceof JsonException || error instanceof ArgumentException)
        return false;
      throw error;
    }
  }

  private static parsed(json: string): JsonValue | undefined {
    try {
      return JsonDepth.parseValue(json);
    }
    catch (error) {
      if (error instanceof JsonException || error instanceof ArgumentException || error instanceof SyntaxError)
        return undefined;
      throw error;
    }
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
