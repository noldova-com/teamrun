/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DataRecord } from "@noldova/context.data";
import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";

import { Resources } from "../resources.js";
import { StepPace } from "./step-pace.js";

export class SearchIndexRebuild {
  private readonly connection: SqlConnection;
  private readonly pace: StepPace;

  public constructor(connection: SqlConnection, pace: StepPace = new StepPace()) {
    this.connection = connection;
    this.pace = pace;
  }

  public static async isOwedAsync(transaction: SqlTransaction): Promise<boolean> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectOwedIndex))).length > 0;
  }

  public async runAsync(signal: AbortSignal): Promise<boolean> {
    let bytes = Resources.firstIndexStepBytes;
    while (!signal.aborted) {
      const budget = bytes;
      const started = performance.now();
      if (!await this.connection.runInTransactionAsync(t => SearchIndexRebuild.stepAsync(t, budget)))
        return true;
      const elapsed = performance.now() - started;
      bytes = StepPace.next(bytes, Resources.firstIndexStepBytes, Resources.indexStepBytes, elapsed);
      await this.pace.restAsync(elapsed, signal);
    }
    return false;
  }

  private static async stepAsync(transaction: SqlTransaction, budget: number): Promise<boolean> {
    const [owed] = await transaction.queryAsync(new SqlQuery(Resources.selectOwedIndex));
    if (Object.isUndefined(owed))
      return false;
    const position = owed.readInteger(Resources.positionColumn);
    const limit = Resources.indexStepRows;
    const end = SearchIndexRebuild.endOf(await transaction.queryAsync(new SqlQuery(Resources.selectIndexStepRows, [position, limit, position, limit, limit])), budget);
    if (Object.isNull(end)) {
      await transaction.executeAsync(new SqlQuery(Resources.forgetReclaim, [Resources.indexWork, owed.readInteger(Resources.generationColumn)]));
      return false;
    }
    await transaction.executeAsync(new SqlQuery(Resources.clearMessageTextRange, [position, end]));
    await transaction.executeAsync(new SqlQuery(Resources.indexMessageTextRange, [position, end]));
    await transaction.executeAsync(new SqlQuery(Resources.advanceIndex, [end]));
    return true;
  }

  private static endOf(rows: readonly DataRecord[], budget: number): number | null {
    let end: number | null = null;
    let bytes = 0;
    for (const row of rows) {
      bytes += row.readInteger(Resources.bytesColumn);
      if (!Object.isNull(end) && bytes > budget)
        break;
      end = row.readInteger(Resources.idColumn);
    }
    return end;
  }
}
