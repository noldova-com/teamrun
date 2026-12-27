/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SQLInputValue, SQLOutputValue } from "node:sqlite";

import { MemoryModuleDatabase } from "./memory-module-database.fixture.js";

export class ReadingModuleDatabase extends MemoryModuleDatabase {
  public readonly background: string[] = [];
  public readonly own: string[] = [];

  public override readAll(statement: string, ...values: SQLInputValue[]): Record<string, SQLOutputValue>[] {
    this.own.push(statement);
    return super.readAll(statement, ...values);
  }

  public readAllAsync(statement: string, values: readonly SQLInputValue[] = []): Promise<Record<string, SQLOutputValue>[]> {
    this.background.push(statement);
    return Promise.resolve(super.readAll(statement, ...values));
  }
}
