/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync, type SQLInputValue, type SQLOutputValue, type StatementResultingChanges } from "node:sqlite";

import type { IModuleDatabase, Migration } from "@noldova/desktop.runtime";

import { MemoryBackgroundSaves } from "./memory-background-saves.fixture.js";

class StatementWaiter {
  public readonly statement: string;
  public readonly resolve: () => void;

  public constructor(statement: string, resolve: () => void) {
    this.statement = statement;
    this.resolve = resolve;
  }
}

export class MemoryModuleDatabase implements IModuleDatabase, Disposable {
  private readonly connection: DatabaseSync;

  public readonly statements: string[] = [];
  public readonly backgroundSaves: MemoryBackgroundSaves = new MemoryBackgroundSaves(() => this.connection.isTransaction);
  private readonly waiters: StatementWaiter[] = [];
  private readonly emptyWaiters: StatementWaiter[] = [];
  public failsCommit: boolean = false;
  public restoredFrom: Date | null = null;
  public checkedBackupAt: Date | null = null;

  public constructor(migrations: readonly Migration[] = [], location: string = ":memory:") {
    this.connection = new DatabaseSync(location);
    for (const migration of migrations)
      for (const statement of migration.statements)
        this.connection.exec(statement);
  }

  public read(statement: string, ...values: SQLInputValue[]): Record<string, SQLOutputValue> | undefined {
    return this.connection.prepare(statement).get(...values);
  }

  public readAll(statement: string, ...values: SQLInputValue[]): Record<string, SQLOutputValue>[] {
    return this.connection.prepare(statement).all(...values);
  }

  public run(statement: string, ...values: SQLInputValue[]): StatementResultingChanges {
    this.statements.push(statement);
    for (const waiter of this.waiters.filter(t => t.statement === statement)) {
      this.waiters.splice(this.waiters.indexOf(waiter), 1);
      waiter.resolve();
    }
    if (this.failsCommit && statement === "COMMIT")
      throw new Error("The disk is full.");
    const changes = this.connection.prepare(statement).run(...values);
    for (const waiter of this.emptyWaiters.filter(t => this.isEmpty(t.statement))) {
      this.emptyWaiters.splice(this.emptyWaiters.indexOf(waiter), 1);
      waiter.resolve();
    }
    return changes;
  }

  public whenEmptyAsync(table: string): Promise<void> {
    return this.isEmpty(table) ? Promise.resolve() : new Promise(resolve => this.emptyWaiters.push(new StatementWaiter(table, resolve)));
  }

  private isEmpty(table: string): boolean {
    return Object.isUndefined(this.read(`SELECT 1 FROM ${table}`));
  }

  public whenRunAsync(statement: string): Promise<void> {
    return this.statements.includes(statement) ? Promise.resolve() : new Promise(resolve => this.waiters.push(new StatementWaiter(statement, resolve)));
  }

  public transaction<T>(action: () => T): T {
    this.connection.exec("BEGIN");
    try {
      const result = action();
      this.connection.exec("COMMIT");
      return result;
    }
    catch (error) {
      this.connection.exec("ROLLBACK");
      throw error;
    }
  }

  public findCheckedBackupAsync(): Promise<Date | null> {
    return Promise.resolve(this.checkedBackupAt);
  }

  public settleRestored(): void {
    this.statements.push("settled");
    this.restoredFrom = null;
  }

  public async reclaimSpaceAsync(): Promise<void> {
    this.connection.exec("PRAGMA incremental_vacuum");
  }

  public [Symbol.dispose](): void {
    this.connection.close();
  }
}
