/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlConnection, SqlTransaction } from "@noldova/context.data.sql";

import { UnflushedTransaction } from "../unflushed-transaction.js";

export abstract class SpaceMove {
  protected readonly connection: SqlConnection;

  public constructor(connection: SqlConnection) {
    this.connection = connection;
  }

  public abstract moveNextAsync(): Promise<boolean>;

  protected writeAsync(action: (transaction: SqlTransaction) => Promise<void>): Promise<void> {
    return UnflushedTransaction.runAsync(this.connection, action);
  }
}
