/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";

import type { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import { OwedRemoval } from "../../models/owed-removal.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class OwedRemovalStore {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async addAsync(kind: OwedRemovalKind, names: readonly string[], transaction: SqlTransaction, path: string | null = null): Promise<void> {
    if (names.length > 0)
      await transaction.executeAsync(new SqlQuery(Resources.oweRemovals, [kind, path, JSON.stringify(names)]));
  }

  public async listAsync(kind: OwedRemovalKind): Promise<readonly OwedRemoval[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectOwedRemovals, [kind])))
      .map(t => new OwedRemoval(t.readString(Resources.nameColumn), t.readNullableString(Resources.pathColumn)));
  }

  public async settleAsync(kind: OwedRemovalKind, names: readonly string[], transaction?: SqlTransaction): Promise<void> {
    if (names.length > 0)
      await (transaction ?? this.context.database.connection).executeAsync(new SqlQuery(Resources.settleRemovals, [kind, JSON.stringify(names)]));
  }
}
