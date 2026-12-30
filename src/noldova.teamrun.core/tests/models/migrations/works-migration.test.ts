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
import { WorksMigration } from "@noldova/teamrun.core";

@TestClass
export class WorksMigrationTests {
  @TestMethod
  public addsTheTwoTablesAndChangesNoOther(): void {
    const migration = new WorksMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);

    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));
    Assert.areEqual("20261230020000_Works", migration.id);
    Assert.areEqual(5, statements.length);
    Assert.isTrue(statements.every(t => /^CREATE (?:TABLE (?:works|workMessages) |INDEX \w+ ON (?:works|workMessages) )/u.test(t)), statements.join("; "));
  }
}
