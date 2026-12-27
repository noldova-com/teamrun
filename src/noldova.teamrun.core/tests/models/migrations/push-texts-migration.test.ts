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
import { PushTextsMigration } from "@noldova/teamrun.core";

@TestClass
export class PushTextsMigrationTests {
  @TestMethod
  public createsTheTableAndTheColumnForTheCommitBefore(): void {
    const migration = new PushTextsMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);

    Assert.areEqual("20261227080000_PushTexts", migration.id);
    Assert.areEqual("CREATE TABLE pushTexts (pushId TEXT NOT NULL PRIMARY KEY REFERENCES branchPushes (id) ON DELETE CASCADE, numbers TEXT NOT NULL),"
      + "ALTER TABLE branchPushes ADD COLUMN previousCommitId TEXT",
      builder.toOperations().map(t => t.render(new SQLiteDialect())).join());
  }
}
