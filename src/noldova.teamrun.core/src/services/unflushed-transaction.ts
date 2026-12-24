/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlConnection, SqlTransaction } from "@noldova/context.data.sql";

export class UnflushedTransaction {
  private static readonly marked: WeakSet<SqlTransaction> = new WeakSet();
  private static readonly followed: WeakSet<SqlTransaction> = new WeakSet();

  public static runAsync<T>(connection: SqlConnection, action: (transaction: SqlTransaction) => Promise<T>): Promise<T> {
    return connection.runInTransactionAsync(t => {
      UnflushedTransaction.mark(t);
      return action(t);
    });
  }

  public static runFollowedAsync<T>(connection: SqlConnection, action: (transaction: SqlTransaction) => Promise<T>): Promise<T> {
    return UnflushedTransaction.runAsync(connection, t => {
      UnflushedTransaction.followed.add(t);
      return action(t);
    });
  }

  public static mark(transaction: SqlTransaction): void {
    UnflushedTransaction.marked.add(transaction);
  }

  public static isMarked(transaction: SqlTransaction): boolean {
    return UnflushedTransaction.marked.has(transaction);
  }

  public static isFollowed(transaction: SqlTransaction): boolean {
    return UnflushedTransaction.followed.has(transaction);
  }
}
