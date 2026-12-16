/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataException } from "@noldova/context.data";
import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";

import { Resources } from "../resources.js";

export class UnflushedTransaction {
  public static runAsync<T>(connection: SqlConnection, action: (transaction: SqlTransaction) => Promise<T>): Promise<T> {
    return connection.runInTransactionAsync(t => UnflushedTransaction.runInTurnAsync(t, action));
  }

  private static async runInTurnAsync<T>(transaction: SqlTransaction, action: (transaction: SqlTransaction) => Promise<T>): Promise<T> {
    await transaction.executeAsync(new SqlQuery(Resources.commitStatement));
    try {
      await transaction.executeAsync(new SqlQuery(Resources.commitWithoutFlush));
      await transaction.executeAsync(new SqlQuery(Resources.beginStatement));
      const result = await action(transaction);
      if (transaction.isRollbackOnly)
        throw new DataException(Resources.unflushedStepFailed);
      await transaction.executeAsync(new SqlQuery(Resources.commitStatement));
      return result;
    }
    catch (error) {
      await transaction.executeAsync(new SqlQuery(Resources.savepointStatement));
      await transaction.executeAsync(new SqlQuery(Resources.rollbackStatement));
      throw error;
    }
    finally {
      await transaction.executeAsync(new SqlQuery(Resources.commitWithFlush));
      await transaction.executeAsync(new SqlQuery(Resources.beginEmptyStatement));
    }
  }
}
