/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlQuery } from "@noldova/context.data.sql";

import "@noldova/context.core";

export class OpenDatabaseCall {
  private readonly name: string;
  private readonly statements: Set<OpenDatabaseCall> = new Set();

  public stage: string | null = null;

  public constructor(name: string) {
    this.name = name;
  }

  public static of(query: SqlQuery): OpenDatabaseCall {
    return new OpenDatabaseCall(query.text.replaceAll(/\s+/gu, " ").trim());
  }

  public async runAsync<T>(query: SqlQuery, work: () => Promise<T>): Promise<T> {
    const statement = OpenDatabaseCall.of(query);
    this.statements.add(statement);
    try {
      return await work();
    }
    finally {
      this.statements.delete(statement);
    }
  }

  public describe(): string {
    if (this.statements.size > 0)
      return `${this.name} (running ${[...this.statements].map(t => t.describe()).join(", ")})`;
    return Object.isNull(this.stage) ? this.name : `${this.name} (${this.stage})`;
  }
}
