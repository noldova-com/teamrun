/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlQuery, SqlTransaction } from "@noldova/context.data.sql";

import { StatementTrap } from "./statement-trap.fixture.js";

export class FailedCommit implements Disposable {
  public static readonly MESSAGE: string = "The commit failed on purpose.";
  private readonly executeAsync: SqlTransaction["executeAsync"];
  private readonly start: string;
  private readonly onHit: () => void;
  private readonly words: readonly string[];
  private hit: boolean = false;

  public constructor(start: string, onHit: () => void, words: readonly string[] = []) {
    this.start = start;
    this.onHit = onHit;
    this.words = words;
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
    if (this.hit || !StatementTrap.matches(statement, this.start, this.words))
      return;
    this.hit = true;
    transaction.commitAsync = this.refuseAsync.bind(this);
  }

  private async refuseAsync(): Promise<void> {
    this.onHit();
    throw new Error(FailedCommit.MESSAGE);
  }
}
