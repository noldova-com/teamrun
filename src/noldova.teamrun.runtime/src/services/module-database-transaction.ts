/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlTransaction } from "@noldova/context.data.sql";

import type { ModuleDatabaseSession } from "./module-database-session.js";

export class ModuleDatabaseTransaction extends SqlTransaction {
  private readonly statements: ModuleDatabaseSession;
  private readonly onChangeCommitted: (transaction: SqlTransaction) => void;
  private readonly before: number;

  public constructor(statements: ModuleDatabaseSession, onChangeCommitted: (transaction: SqlTransaction) => void) {
    super(statements);

    this.statements = statements;
    this.onChangeCommitted = onChangeCommitted;
    this.before = statements.changeCount;
  }

  protected override async commitCoreAsync(): Promise<void> {
    const hasChanged = this.statements.changeCount !== this.before;
    await super.commitCoreAsync();
    if (hasChanged)
      this.onChangeCommitted(this);
  }
}
