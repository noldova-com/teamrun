/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IBackgroundSaves, IModuleDatabase } from "@noldova/desktop.runtime";
import type { DataSource } from "@noldova/context.data";
import { SqlConnection, type SqlDialect, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { UnflushedTransaction } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";
import { ModuleDatabaseSession } from "./module-database-session.js";
import { ModuleDatabaseTransaction } from "./module-database-transaction.js";

export class ModuleDatabaseConnection extends SqlConnection {
  private readonly sqliteDialect: SqlDialect = new SQLiteDialect();
  private readonly saves: IBackgroundSaves | undefined;
  private readonly statements: ModuleDatabaseSession;
  private readonly onNotFlushed: (() => void) | null;
  private readonly flushes: WeakMap<SqlTransaction, Promise<void> | undefined> = new WeakMap();

  public constructor(dataSource: DataSource, database: IModuleDatabase, onNotFlushed: (() => void) | null = null) {
    database.run(Resources.foreignKeysStatement);
    database.run(Resources.secureDeleteStatement);
    const statements = new ModuleDatabaseSession(database);
    super(dataSource, statements);

    this.saves = database.backgroundSaves;
    this.statements = statements;
    this.onNotFlushed = onNotFlushed;
  }

  public override get dialect(): SqlDialect {
    return this.sqliteDialect;
  }

  public override executeAsync(query: SqlQuery): Promise<number> {
    return this.saveAsync(() => this.statements.executeAsync(query));
  }

  public override insertAsync(query: SqlQuery): Promise<number> {
    return this.saveAsync(() => this.statements.insertAsync(query));
  }

  public override async runInTransactionAsync<T>(action: (transaction: SqlTransaction) => Promise<T>): Promise<T> {
    const [result, transaction] = await super.runInTransactionAsync<[T, SqlTransaction]>(async t => [await action(t), t]);
    await this.settleAsync(this.flushes.get(transaction));
    return result;
  }

  protected override async beginTransactionCoreAsync(): Promise<SqlTransaction> {
    await this.saves?.readyAsync();
    await this.statements.executeAsync(new SqlQuery(this.sqliteDialect.formatBeginTransaction()));
    return new ModuleDatabaseTransaction(this.statements, t => this.startFlush(t));
  }

  private startFlush(transaction: SqlTransaction): void {
    const saved = this.saves?.savedAsync();
    if (!UnflushedTransaction.isMarked(transaction))
      this.flushes.set(transaction, saved);
  }

  private async saveAsync(run: () => Promise<number>): Promise<number> {
    const [result, saved] = await this.runExclusiveAsync<[number, Promise<void> | undefined]>(async () => {
      this.throwIfClosed();
      await this.saves?.readyAsync();
      const before = this.statements.changeCount;
      const answer = await run();
      return [answer, this.statements.changeCount === before ? undefined : this.saves?.savedAsync()];
    });
    await this.settleAsync(saved);
    return result;
  }

  private async settleAsync(saved: Promise<void> | undefined): Promise<void> {
    try {
      await saved;
    }
    catch {
      await this.flushAgainAsync();
    }
  }

  private async flushAgainAsync(): Promise<void> {
    try {
      await this.runExclusiveAsync(async () => this.saves?.savedAsync());
    }
    catch (error) {
      this.onNotFlushed?.();
      throw error;
    }
  }
}
