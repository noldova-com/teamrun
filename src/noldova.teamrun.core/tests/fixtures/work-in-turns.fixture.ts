/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DataRecord } from "@noldova/context.data";
import type { SqlConnection, SqlQuery, SqlTransaction } from "@noldova/context.data.sql";
import { Resources } from "@noldova/teamrun.core";

export class WorkInTurns {
  private statements: number = 0;
  private characters: number = 0;
  private isEnded: boolean = false;
  public mostStatements: number = 0;
  public mostCharacters: number = 0;
  public allCharacters: number = 0;

  public constructor(connection: SqlConnection) {
    this.watch(connection);
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    connection.runInTransactionAsync = work => runInTransactionAsync(t => {
      this.watch(t);
      return work(t);
    });
    this.look();
  }

  public end(): void {
    this.note();
    this.isEnded = true;
  }

  private watch(source: SqlConnection | SqlTransaction): void {
    const queryAsync = source.queryAsync.bind(source);
    const executeAsync = source.executeAsync.bind(source);
    source.queryAsync = async query => this.read(await queryAsync(query));
    source.executeAsync = (query: SqlQuery) => {
      this.statements++;
      return executeAsync(query);
    };
  }

  private read(records: readonly DataRecord[]): readonly DataRecord[] {
    this.statements++;
    for (const record of records.filter(t => t.hasField(Resources.jsonColumn)))
      this.characters += record.readString(Resources.jsonColumn).length;
    return records;
  }

  private look(): void {
    this.note();
    if (!this.isEnded)
      setImmediate(() => this.look());
  }

  private note(): void {
    this.mostStatements = Math.max(this.mostStatements, this.statements);
    this.mostCharacters = Math.max(this.mostCharacters, this.characters);
    this.allCharacters += this.characters;
    this.statements = 0;
    this.characters = 0;
  }
}
