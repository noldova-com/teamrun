/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlConnection } from "@noldova/context.data.sql";

export class SaveGap implements Disposable {
  private readonly connection: SqlConnection;
  private readonly runInTransactionAsync: SqlConnection["runInTransactionAsync"];
  private held: boolean = false;

  public constructor(connection: SqlConnection, marks: readonly string[], gapAsync: () => Promise<void>) {
    this.connection = connection;
    this.runInTransactionAsync = connection.runInTransactionAsync;
    const run = connection.runInTransactionAsync.bind(connection);
    connection.runInTransactionAsync = async work => {
      let isOwn = false;
      const result = await run(transaction => {
        const executeAsync = transaction.executeAsync.bind(transaction);
        transaction.executeAsync = statement => {
          isOwn ||= statement.parameters.some(t => typeof t === "string" && marks.every(u => t.includes(u)));
          return executeAsync(statement);
        };
        return work(transaction);
      });
      if (isOwn && !this.held) {
        this.held = true;
        await gapAsync();
      }
      return result;
    };
  }

  public get isHeld(): boolean {
    return this.held;
  }

  public [Symbol.dispose](): void {
    this.connection.runInTransactionAsync = this.runInTransactionAsync;
  }
}
