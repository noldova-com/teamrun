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
import { type PlanUsage, PlanWindowName } from "@noldova/teamrun.protocol";

import { LimitStop } from "../../models/limit-stop.js";
import { LimitedAccount } from "../../models/limited-account.js";
import { RefusedWindow } from "../../models/refused-window.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class AccountLimits {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async recordAsync(account: LimitedAccount, seenAt: string, resetsAt: string | null, refused: RefusedWindow | null = null): Promise<void> {
    await this.context.database.connection.executeAsync(new SqlQuery(Resources.upsertAccountLimit,
      [account.providerId, account.pool ?? String.empty, seenAt, resetsAt, refused?.name ?? null, refused?.percent ?? null]));
  }

  public async forgetAsync(account: LimitedAccount): Promise<void> {
    await this.context.database.connection.executeAsync(new SqlQuery(Resources.deletePoolLimit, [account.providerId, account.pool ?? String.empty]));
  }

  public async listStopsAsync(): Promise<ReadonlyMap<LimitedAccount, LimitStop>> {
    const rows = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectAccountLimits, []));
    return new Map(rows.map((t): [LimitedAccount, LimitStop] => [
      AccountLimits.accountOf(t),
      new LimitStop(t.readString(Resources.seenAtColumn), t.readNullableString(Resources.resetsAtColumn), AccountLimits.refusedOf(t))
    ]));
  }

  public async resetOfAsync(account: LimitedAccount, transaction?: SqlTransaction): Promise<string | null> {
    const row = await this.rowOfAsync(account, transaction);
    return row?.readNullableString(Resources.resetsAtColumn) ?? null;
  }

  public async isOutAsync(account: LimitedAccount, now: number, usage: PlanUsage | null, transaction?: SqlTransaction): Promise<boolean> {
    const row = await this.rowOfAsync(account, transaction);
    const seenAt = row?.readString(Resources.seenAtColumn) ?? null;
    const later = Object.isNull(usage) || (!Object.isNull(seenAt) && Date.parse(usage.readAt) <= Date.parse(seenAt)) ? null : usage;
    if (later?.usedUp === true)
      return true;
    if (Object.isUndefined(row))
      return false;
    const resetsAt = row.readNullableString(Resources.resetsAtColumn);
    return Object.isNull(resetsAt) ? Object.isNull(later) : Date.parse(resetsAt) > now;
  }

  private async rowOfAsync(account: LimitedAccount, transaction: SqlTransaction | undefined): Promise<DataRecord | undefined> {
    const rows = await (transaction ?? this.context.database.connection)
      .queryAsync(new SqlQuery(Resources.selectAccountLimit, [account.providerId, account.pool ?? String.empty]));
    return rows[0];
  }

  private static refusedOf(row: DataRecord): RefusedWindow | null {
    const stored = row.readNullableString(Resources.refusedWindowColumn);
    const name = Object.values(PlanWindowName).find(t => t === stored);
    return Object.isUndefined(name) ? null : new RefusedWindow(name, row.readInteger(Resources.refusedPercentColumn));
  }

  private static accountOf(row: DataRecord): LimitedAccount {
    const pool = row.readString(Resources.poolColumn);
    return new LimitedAccount(row.readString(Resources.providerIdColumn), pool === String.empty ? null : pool);
  }
}
