/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlQuery, SqlTransaction } from "@noldova/context.data.sql";

export class FailedCommit implements Disposable {
  public static readonly MESSAGE: string = "The commit failed on purpose.";
  private readonly executeAsync: SqlTransaction["executeAsync"];
  private readonly start: string;
  private readonly onHit: () => void;
  private hit: boolean = false;

  public constructor(start: string, onHit: () => void) {
    this.start = start;
    this.onHit = onHit;
    this.executeAsync = SqlTransaction.prototype.executeAsync;
    const executeAsync = this.executeAsync;
    const fail = this.fail.bind(this);
    SqlTransaction.prototype.executeAsync = async function (this: SqlTransaction, statement: SqlQuery) {
      fail(this, statement);
      return executeAsync.call(this, statement);
    };
  }

  public get isHit(): boolean {
    return this.hit;
  }

  public [Symbol.dispose](): void {
    SqlTransaction.prototype.executeAsync = this.executeAsync;
  }

  private fail(transaction: SqlTransaction, statement: SqlQuery): void {
    if (this.hit || !statement.text.startsWith(this.start))
      return;
    this.hit = true;
    this.onHit();
    transaction.commitAsync = FailedCommit.refuseAsync;
  }

  private static async refuseAsync(): Promise<void> {
    throw new Error(FailedCommit.MESSAGE);
  }
}
