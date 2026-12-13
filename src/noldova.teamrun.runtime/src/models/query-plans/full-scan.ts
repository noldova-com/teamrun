/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { RecordedStatement } from "./recorded-statement.js";

export class FullScan {
  public readonly statement: RecordedStatement;
  public readonly table: string;
  public readonly step: string;

  public constructor(statement: RecordedStatement, table: string, step: string) {
    this.statement = statement;
    this.table = table;
    this.step = step;
  }

  public toString(): string {
    return `${this.statement.path} reads all of ${this.table}: ${this.step}\n  ${this.statement.text}`;
  }
}
