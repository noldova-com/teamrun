/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Resources } from "@noldova/teamrun.core";

export class StoredText {
  public static async indexAsync(executor: SqlConnection | SqlTransaction, messageId: string): Promise<void> {
    await executor.executeAsync(new SqlQuery(Resources.removeMessageText, [messageId]));
    await executor.executeAsync(new SqlQuery(`${Resources.indexMessageText} AND m.id = ?`, [messageId]));
  }
}
