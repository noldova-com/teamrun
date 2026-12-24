/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChangeOperation } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../enums/change-entity.js";
import { Resources } from "../resources.js";
import type { DatabaseContext } from "./database-context.js";

export class StoppedBackupStore {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async readAsync(): Promise<string | null> {
    const [record] = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectPreference, [Resources.stoppedBackupPreference]));
    return Object.isUndefined(record) ? null
      : JsonReader.parse(record.readString(Resources.jsonColumn)).readString(ProtocolResources.stoppedSinceField);
  }

  public async saveAsync(stoppedSince: string): Promise<void> {
    const json = JSON.stringify({ [ProtocolResources.stoppedSinceField]: stoppedSince });
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await transaction.executeAsync(new SqlQuery(Resources.upsertPreference, [Resources.stoppedBackupPreference, json, new Date().toISOString()]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Preference, Resources.stoppedBackupPreference, ChangeOperation.Update, json, transaction);
    });
  }
}
