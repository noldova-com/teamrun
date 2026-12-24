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
import { NodeTimer, UnflushedTransaction } from "@noldova/teamrun.core";

import { PendingSave } from "../models/pending-save.js";
import { Resources } from "../resources.js";
import { DiskWaits } from "./disk-waits.js";
import { ModuleDatabaseSession } from "./module-database-session.js";
import { ModuleDatabaseTransaction } from "./module-database-transaction.js";

export class ModuleDatabaseConnection extends SqlConnection {
  private readonly sqliteDialect: SqlDialect = new SQLiteDialect();
  private readonly saves: IBackgroundSaves | undefined;
  private readonly statements: ModuleDatabaseSession;
  private readonly waits: DiskWaits;
  private readonly flushes: WeakMap<SqlTransaction, Promise<void> | undefined> = new WeakMap();

  public constructor(dataSource: DataSource, database: IModuleDatabase, waits: DiskWaits = new DiskWaits(new NodeTimer())) {
    database.run(Resources.foreignKeysStatement);
    database.run(Resources.secureDeleteStatement);
    const statements = new ModuleDatabaseSession(database);
    super(dataSource, statements);

    this.saves = database.backgroundSaves;
    this.statements = statements;
    this.waits = waits;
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
    const save = await super.runInTransactionAsync(async t => new PendingSave(await action(t), () => this.flushes.get(t)));
    await this.settleAsync(save.findFlush());
    return save.result;
  }

  protected override async beginTransactionCoreAsync(): Promise<SqlTransaction> {
    await this.readyAsync();
    await this.statements.executeAsync(new SqlQuery(this.sqliteDialect.formatBeginTransaction()));
    return new ModuleDatabaseTransaction(this.statements, t => this.startFlush(t));
  }

  private startFlush(transaction: SqlTransaction): void {
    const saved = this.saves?.savedAsync();
    if (!UnflushedTransaction.isMarked(transaction))
      this.flushes.set(transaction, saved);
    else if (UnflushedTransaction.isFollowed(transaction))
      this.settleAsync(saved).catch(() => undefined);
  }

  private async saveAsync(run: () => Promise<number>): Promise<number> {
    const save = await this.runExclusiveAsync(async () => {
      this.throwIfClosed();
      await this.readyAsync();
      const before = this.statements.changeCount;
      const answer = await run();
      const saved = this.statements.changeCount === before ? undefined : this.saves?.savedAsync();
      return new PendingSave(answer, () => saved);
    });
    await this.settleAsync(save.findFlush());
    return save.result;
  }

  private async readyAsync(): Promise<void> {
    if (!Object.isUndefined(this.saves))
      await this.waits.followAsync(this.saves.readyAsync());
  }

  private async settleAsync(saved: Promise<void> | undefined): Promise<void> {
    if (!Object.isUndefined(saved))
      await this.waits.followAsync(this.finishAsync(saved));
  }

  private async finishAsync(saved: Promise<void>): Promise<void> {
    try {
      await saved;
    }
    catch {
      await this.waits.flushAgainAsync(() => this.runExclusiveAsync(async () => this.saves?.savedAsync()));
    }
  }
}
