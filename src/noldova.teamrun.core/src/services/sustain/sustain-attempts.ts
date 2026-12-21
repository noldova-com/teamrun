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

import { LimitedAccount } from "../../models/limited-account.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class SustainAttempts {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async recordAsync(chatId: string, chainId: string, teammateId: string, account: LimitedAccount, reason: string, transaction?: SqlTransaction): Promise<void> {
    await (transaction ?? this.context.database.connection).executeAsync(new SqlQuery(Resources.insertSustainAttempt,
      [chainId, teammateId, account.providerId, account.pool ?? String.empty, chatId, reason]));
  }

  public async recordedForAsync(chainId: string, teammateId: string, reason: string, transaction?: SqlTransaction): Promise<ReadonlySet<string>> {
    return new Set((await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectSustainAttemptsFor, [chainId, teammateId, reason])))
      .map(t => SustainAttempts.keyOf(t)));
  }

  public async triedAsync(chainId: string, teammateId: string, transaction?: SqlTransaction): Promise<ReadonlySet<string>> {
    return new Set((await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectSustainAttempts, [chainId, teammateId])))
      .map(t => SustainAttempts.keyOf(t)));
  }
  private static keyOf(row: DataRecord): string {
    const pool = row.readString(Resources.poolColumn);
    return new LimitedAccount(row.readString(Resources.providerIdColumn), String.isNullOrEmpty(pool) ? null : pool).key;
  }
}
