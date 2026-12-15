/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SQLInputValue, SQLOutputValue, StatementResultingChanges } from "node:sqlite";

import "@noldova/context.core";
import type { IModuleDatabase } from "@noldova/desktop.runtime";

import { RecordedStatement } from "../../models/query-plans/recorded-statement.js";

export class StatementRecorder implements IModuleDatabase {
  private readonly database: IModuleDatabase;
  private readonly recorded: Map<string, RecordedStatement> = new Map();
  private path: string = String.empty;

  public constructor(database: IModuleDatabase) {
    this.database = database;
  }

  public get statements(): readonly RecordedStatement[] {
    return [...this.recorded.values()];
  }

  public startPath(name: string): void {
    this.path = name;
  }

  public read(statement: string, ...values: SQLInputValue[]): Record<string, SQLOutputValue> | undefined {
    this.record(statement);
    return this.database.read(statement, ...values);
  }

  public readAll(statement: string, ...values: SQLInputValue[]): Record<string, SQLOutputValue>[] {
    this.record(statement);
    return this.database.readAll(statement, ...values);
  }

  public run(statement: string, ...values: SQLInputValue[]): StatementResultingChanges {
    this.record(statement);
    return this.database.run(statement, ...values);
  }

  public transaction<T>(action: () => T & ([T] extends [PromiseLike<unknown>] ? never : unknown)): T {
    return this.database.transaction(action);
  }

  public reclaimSpaceAsync(): Promise<void> {
    return this.database.reclaimSpaceAsync();
  }

  private record(statement: string): void {
    if (!this.recorded.has(statement))
      this.recorded.set(statement, new RecordedStatement(this.path, statement));
  }
}
