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

import { SaveStep } from "../enums/save-step.js";
import type { LoggedSave } from "../models/logged-save.js";
import { PendingSave } from "../models/pending-save.js";
import { Resources } from "../resources.js";
import { DiskWaits } from "./disk-waits.js";
import { HeldRuntime } from "./held-runtime.js";
import { ModuleDatabaseSession } from "./module-database-session.js";
import { ModuleDatabaseTransaction } from "./module-database-transaction.js";
import { SaveLog } from "./save-log.js";

export class ModuleDatabaseConnection extends SqlConnection {
  private readonly sqliteDialect: SqlDialect = new SQLiteDialect();
  private readonly saves: IBackgroundSaves | undefined;
  private readonly statements: ModuleDatabaseSession;
  private readonly waits: DiskWaits;
  private readonly log: SaveLog;
  private readonly flushes: WeakMap<SqlTransaction, Promise<void> | undefined> = new WeakMap();
  private asking: LoggedSave | null = null;

  public constructor(dataSource: DataSource, database: IModuleDatabase, waits: DiskWaits = new DiskWaits(new NodeTimer()),
    log: SaveLog = new SaveLog(), held: HeldRuntime = new HeldRuntime()) {
    database.run(Resources.foreignKeysStatement);
    database.run(Resources.secureDeleteStatement);
    const statements = new ModuleDatabaseSession(database, log, held);
    super(dataSource, statements);

    this.saves = database.backgroundSaves;
    this.statements = statements;
    this.waits = waits;
    this.log = log;
  }

  public override get dialect(): SqlDialect {
    return this.sqliteDialect;
  }

  public override executeAsync(query: SqlQuery): Promise<number> {
    return this.saveAsync(query, () => this.statements.executeAsync(query));
  }

  public override insertAsync(query: SqlQuery): Promise<number> {
    return this.saveAsync(query, () => this.statements.insertAsync(query));
  }

  public override async runInTransactionAsync<T>(action: (transaction: SqlTransaction) => Promise<T>): Promise<T> {
    return this.log.followAsync(null, async logged => {
      const save = await this.askAsync(logged, () => super.runInTransactionAsync(async t => new PendingSave(await action(t), () => this.flushes.get(t))));
      await this.settleAsync(logged, save.findFlush());
      return save.result;
    });
  }

  protected override async runExclusiveAsync<T>(operation: () => Promise<T>): Promise<T> {
    const save = this.asking;
    return super.runExclusiveAsync(() => this.log.holdAsync(save, operation));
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
      this.log.followAsync(this.log.statement, t => this.settleAsync(t, saved)).catch(() => undefined);
  }

  private askAsync<T>(save: LoggedSave, ask: () => Promise<T>): Promise<T> {
    this.asking = save;
    try {
      return ask();
    }
    finally {
      this.asking = null;
    }
  }

  private saveAsync(query: SqlQuery, run: () => Promise<number>): Promise<number> {
    return this.log.followAsync(query.text, async logged => {
      const save = await this.askAsync(logged, () => this.writeAsync(run));
      await this.settleAsync(logged, save.findFlush());
      return save.result;
    });
  }

  private writeAsync(run: () => Promise<number>): Promise<PendingSave<number>> {
    return this.runExclusiveAsync(async () => {
      this.throwIfClosed();
      await this.readyAsync();
      const before = this.statements.changeCount;
      const answer = await run();
      const saved = this.statements.changeCount === before ? undefined : this.saves?.savedAsync();
      return new PendingSave(answer, () => saved);
    });
  }

  private async readyAsync(): Promise<void> {
    if (!Object.isUndefined(this.saves)) {
      this.log.enter(SaveStep.LogRestart);
      await this.waits.followAsync(this.saves.readyAsync());
      this.log.enter(SaveStep.Write);
    }
  }

  private async settleAsync(save: LoggedSave, saved: Promise<void> | undefined): Promise<void> {
    if (Object.isUndefined(saved))
      return;
    this.log.enter(SaveStep.Flush, save);
    await this.waits.followAsync(this.finishAsync(saved));
  }

  private async finishAsync(saved: Promise<void>): Promise<void> {
    try {
      await saved;
    }
    catch (error) {
      this.log.noteFailure(error);
      await this.waits.flushAgainAsync(() => this.flushAsync());
    }
  }

  private async flushAsync(): Promise<void> {
    try {
      await this.runExclusiveAsync(async () => this.saves?.savedAsync());
      this.log.noteFlushed();
    }
    catch (error) {
      this.log.noteFailure(error);
      throw error;
    }
  }
}
