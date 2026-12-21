/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlConnection } from "@noldova/context.data.sql";

import { StatementTrap } from "./statement-trap.fixture.js";

export class CommitGap implements Disposable {
  private readonly connection: SqlConnection;
  private readonly runInTransactionAsync: SqlConnection["runInTransactionAsync"];
  private readonly trap: StatementTrap;
  private held: boolean = false;

  public constructor(connection: SqlConnection, start: string, gapAsync: () => Promise<void>) {
    this.connection = connection;
    this.runInTransactionAsync = connection.runInTransactionAsync;
    this.trap = new StatementTrap(connection);
    const runInTransactionAsync = this.runInTransactionAsync.bind(connection);
    const trap = this.trap;
    const hold = this.hold.bind(this);
    connection.runInTransactionAsync = async work => {
      const before = trap.countStarting(start);
      const result = await runInTransactionAsync(work);
      if (trap.countStarting(start) > before)
        await hold(gapAsync);
      return result;
    };
  }

  public get isHeld(): boolean {
    return this.held;
  }

  public [Symbol.dispose](): void {
    this.connection.runInTransactionAsync = this.runInTransactionAsync;
    this.trap[Symbol.dispose]();
  }

  private async hold(gapAsync: () => Promise<void>): Promise<void> {
    if (this.held)
      return;
    this.held = true;
    await gapAsync();
  }
}
