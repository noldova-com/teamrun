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
import { JsonReader } from "@noldova/context.json";

import { ChangeEntity } from "../../enums/change-entity.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class DefaultNotes {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async claimAsync(teammateId: string, transaction: SqlTransaction): Promise<void> {
    if (Object.isNull(await this.readAsync(transaction)))
      await this.writeAsync(teammateId, false, transaction);
  }

  public async findWaitingAsync(): Promise<string | null> {
    const claim = await this.readAsync();
    return Object.isNull(claim) || claim.readBoolean(Resources.passedOnField) ? null : claim.readString(Resources.teammateIdField);
  }

  public settleAsync(teammateId: string): Promise<void> {
    return this.context.database.connection.runInTransactionAsync(t => this.writeAsync(teammateId, true, t));
  }

  private async readAsync(transaction?: SqlTransaction): Promise<JsonReader | null> {
    const [stored] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectPreference, [Resources.defaultNotesPreference]));
    return Object.isUndefined(stored) ? null : JsonReader.parse(stored.readString(Resources.jsonColumn));
  }

  private async writeAsync(teammateId: string, passedOn: boolean, transaction: SqlTransaction): Promise<void> {
    const json = JSON.stringify({ [Resources.teammateIdField]: teammateId, [Resources.passedOnField]: passedOn });
    await transaction.executeAsync(new SqlQuery(Resources.upsertPreference, [Resources.defaultNotesPreference, json, new Date().toISOString()]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Preference, Resources.defaultNotesPreference,
      passedOn ? ChangeOperation.Update : ChangeOperation.Insert, json, transaction);
  }
}
