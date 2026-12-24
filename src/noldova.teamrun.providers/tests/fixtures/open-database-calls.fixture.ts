/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlConnection, SqlTransaction } from "@noldova/context.data.sql";

import { OpenDatabaseCall } from "./open-database-call.fixture.js";

export class OpenDatabaseCalls {
  private static readonly WAITING: string = "not begun";
  private static readonly WORKING: string = "begun, no statement runs";
  private static readonly ENDING: string = "its work is done, it still ends";

  private readonly open: Set<OpenDatabaseCall> = new Set();

  public constructor(connection: SqlConnection) {
    const queryAsync = connection.queryAsync.bind(connection);
    const executeAsync = connection.executeAsync.bind(connection);
    const insertAsync = connection.insertAsync.bind(connection);
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    const closeAsync = connection.closeAsync.bind(connection);
    connection.queryAsync = query => this.keepAsync(OpenDatabaseCall.of(query), () => queryAsync(query));
    connection.executeAsync = query => this.keepAsync(OpenDatabaseCall.of(query), () => executeAsync(query));
    connection.insertAsync = query => this.keepAsync(OpenDatabaseCall.of(query), () => insertAsync(query));
    connection.closeAsync = () => this.keepAsync(new OpenDatabaseCall("close"), closeAsync);
    connection.runInTransactionAsync = action => {
      const call = new OpenDatabaseCall("transaction");
      call.stage = OpenDatabaseCalls.WAITING;
      return this.keepAsync(call, () => runInTransactionAsync(async transaction => {
        call.stage = OpenDatabaseCalls.WORKING;
        OpenDatabaseCalls.watchStatements(transaction, call);
        try {
          return await action(transaction);
        }
        finally {
          call.stage = OpenDatabaseCalls.ENDING;
        }
      }));
    };
  }

  public describe(): string {
    return this.open.size === 0 ? "no database call is open" : `open database calls: ${[...this.open].map(t => t.describe()).join("; ")}`;
  }

  private static watchStatements(transaction: SqlTransaction, call: OpenDatabaseCall): void {
    const queryAsync = transaction.queryAsync.bind(transaction);
    const executeAsync = transaction.executeAsync.bind(transaction);
    const insertAsync = transaction.insertAsync.bind(transaction);
    transaction.queryAsync = query => call.runAsync(query, () => queryAsync(query));
    transaction.executeAsync = query => call.runAsync(query, () => executeAsync(query));
    transaction.insertAsync = query => call.runAsync(query, () => insertAsync(query));
  }

  private async keepAsync<T>(call: OpenDatabaseCall, work: () => Promise<T>): Promise<T> {
    this.open.add(call);
    try {
      return await work();
    }
    finally {
      this.open.delete(call);
    }
  }
}
