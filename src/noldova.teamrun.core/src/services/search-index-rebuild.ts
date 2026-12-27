/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";

import { Resources } from "../resources.js";
import { SteppedWork } from "./stepped-work.js";

export class SearchIndexRebuild extends SteppedWork {
  public static async isOwedAsync(source: SqlConnection | SqlTransaction): Promise<boolean> {
    return (await source.queryAsync(new SqlQuery(Resources.selectOwedIndex))).length > 0;
  }

  protected override async stepAsync(transaction: SqlTransaction, budget: number): Promise<boolean> {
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
}
