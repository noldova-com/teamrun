/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";

import { ProviderUpdateRecord } from "../../models/provider-update-record.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class ProviderUpdateStore {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async listAsync(): Promise<readonly ProviderUpdateRecord[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectProviderUpdates)))
      .map(t => ProviderUpdateRecord.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))));
  }

  public async saveAsync(record: ProviderUpdateRecord): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await transaction.executeAsync(new SqlQuery(Resources.saveProviderUpdate, [record.kind, JSON.stringify(record.toJson())]));
    });
  }
}
