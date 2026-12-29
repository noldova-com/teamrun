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
import { AutomationsMigration } from "@noldova/teamrun.core";

@TestClass
export class AutomationsMigrationTests {
  @TestMethod
  public addsTheTwoTablesAndChangesNoOther(): void {
    const migration = new AutomationsMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);

    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));
    Assert.areEqual("20261229050000_Automations", migration.id);
    Assert.areEqual(3, statements.length);
    Assert.isTrue(statements.every(t => /^CREATE (?:TABLE|INDEX) /u.test(t) && /automation(?:s|Runs)/u.test(t)), statements.join("; "));
  }
}
