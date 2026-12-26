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

import { ChangeEntity } from "../../enums/change-entity.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class UsedTeammates {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async listAsync(transaction?: SqlTransaction): Promise<readonly string[]> {
    return (await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectUsedTeammateIds)))
      .map(t => t.readString(Resources.idColumn));
  }

  public async noteAsync(teammateId: string, transaction: SqlTransaction): Promise<readonly string[]> {
    const known = await this.listAsync(transaction);
    const [stored] = await transaction.queryAsync(new SqlQuery(Resources.selectPreference, [Resources.usedTeammatesPreference]));
    const used = [teammateId, ...known.filter(t => t !== teammateId)];
    const json = JSON.stringify(used);
    if (stored?.readString(Resources.jsonColumn) === json)
      return [];
    await transaction.executeAsync(new SqlQuery(Resources.upsertPreference, [Resources.usedTeammatesPreference, json, new Date().toISOString()]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Preference, Resources.usedTeammatesPreference,
      Object.isUndefined(stored) ? ChangeOperation.Insert : ChangeOperation.Update, json, transaction);
    return used;
  }
}
