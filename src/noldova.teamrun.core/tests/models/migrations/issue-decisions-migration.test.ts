/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MigrationBuilder } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { IssueDecisionsMigration } from "@noldova/teamrun.core";

@TestClass
export class IssueDecisionsMigrationTests {
  @TestMethod
  public createsTheTable(): void {
    const migration = new IssueDecisionsMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);

    Assert.areEqual("20261227100000_IssueDecisions", migration.id);
    Assert.areEqual("CREATE TABLE issueDecisions (issue TEXT NOT NULL PRIMARY KEY, teammateId TEXT NOT NULL, host TEXT NOT NULL, path TEXT NOT NULL, "
      + "number INTEGER NOT NULL, isGiven INTEGER NOT NULL, decidedAt TEXT NOT NULL)", builder.toOperations().map(t => t.render(new SQLiteDialect())).join());
  }
}
