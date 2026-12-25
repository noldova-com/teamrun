/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlConnection, type SqlQuery, SqlTransaction } from "@noldova/context.data.sql";

export class StatementTrap implements Disposable {
  public readonly statements: string[] = [];
  private readonly connection: SqlConnection;
  private readonly replace: (statement: SqlQuery, transaction: SqlTransaction | null) => SqlQuery;
  private readonly connectionExecute: SqlConnection["executeAsync"];
  private readonly connectionQuery: SqlConnection["queryAsync"];
  private readonly transactionExecute: SqlTransaction["executeAsync"];
  private readonly transactionQuery: SqlTransaction["queryAsync"];

  public constructor(connection: SqlConnection, replace: (statement: SqlQuery, transaction: SqlTransaction | null) => SqlQuery = StatementTrap.keep) {
    this.connection = connection;
    this.replace = replace;
    this.connectionExecute = connection.executeAsync;
    this.connectionQuery = connection.queryAsync;
    this.transactionExecute = SqlTransaction.prototype.executeAsync;
    this.transactionQuery = SqlTransaction.prototype.queryAsync;
    const pass = this.pass.bind(this);
    const connectionExecute = this.connectionExecute;
    const connectionQuery = this.connectionQuery;
    const transactionExecute = this.transactionExecute;
    const transactionQuery = this.transactionQuery;
    connection.executeAsync = async (statement: SqlQuery) => connectionExecute.call(connection, pass(statement, null));
    connection.queryAsync = async (statement: SqlQuery) => connectionQuery.call(connection, pass(statement, null));
    SqlTransaction.prototype.executeAsync = async function (this: SqlTransaction, statement: SqlQuery) {
      return transactionExecute.call(this, pass(statement, this));
    };
    SqlTransaction.prototype.queryAsync = async function (this: SqlTransaction, statement: SqlQuery) {
      return transactionQuery.call(this, pass(statement, this));
    };
  }

  public count(text: string): number {
    return this.statements.filter(t => t === text).length;
  }

  public countStarting(start: string): number {
    return this.statements.filter(t => t.startsWith(start)).length;
  }

  public static matches(statement: SqlQuery, start: string, words: readonly string[]): boolean {
    return statement.text.startsWith(start) && (words.length === 0 || statement.parameters.some(t => typeof t === "string" && words.every(u => t.includes(u))));
  }

  public [Symbol.dispose](): void {
    this.connection.executeAsync = this.connectionExecute;
    this.connection.queryAsync = this.connectionQuery;
    SqlTransaction.prototype.executeAsync = this.transactionExecute;
    SqlTransaction.prototype.queryAsync = this.transactionQuery;
  }

  private pass(statement: SqlQuery, transaction: SqlTransaction | null): SqlQuery {
    this.statements.push(statement.text);
    return this.replace(statement, transaction);
  }

  private static keep(statement: SqlQuery): SqlQuery {
    return statement;
  }
}
