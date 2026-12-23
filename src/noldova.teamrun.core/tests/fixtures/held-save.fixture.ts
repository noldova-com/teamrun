/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlConnection } from "@noldova/context.data.sql";

import { ChangeSignal } from "./change-signal.fixture.js";

export class HeldSave implements Disposable {
  public readonly reached: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly gate: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly connection: SqlConnection;
  private readonly runInTransactionAsync: SqlConnection["runInTransactionAsync"];
  private isHolding: boolean = false;

  public refusals: number = 0;
  public cut: Error | null = null;

  public constructor(connection: SqlConnection, start: string) {
    this.connection = connection;
    this.runInTransactionAsync = connection.runInTransactionAsync;
    const run = connection.runInTransactionAsync.bind(connection);
    connection.runInTransactionAsync = async work => {
      if (this.isHolding && this.refusals > 0) {
        this.refusals--;
        ChangeSignal.notify();
        throw new RangeError("The disk is full.");
      }
      let isOwn = false;
      const result = await run(transaction => {
        const executeAsync = transaction.executeAsync.bind(transaction);
        transaction.executeAsync = statement => {
          isOwn ||= statement.text.startsWith(start);
          return executeAsync(statement);
        };
        return work(transaction);
      });
      if (this.isHolding && !Object.isNull(this.cut))
        throw this.cut;
      if (isOwn && !this.isHolding) {
        this.isHolding = true;
        this.reached.resolve();
        await this.gate.promise;
      }
      return result;
    };
  }

  public release(): void {
    this.gate.resolve();
  }

  public fail(error: Error): void {
    this.gate.reject(error);
  }

  public [Symbol.dispose](): void {
    this.connection.runInTransactionAsync = this.runInTransactionAsync;
    this.release();
  }
}
