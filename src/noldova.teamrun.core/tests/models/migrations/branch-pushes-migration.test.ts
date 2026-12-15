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
import { BranchPushesMigration } from "@noldova/teamrun.core";

@TestClass
export class BranchPushesMigrationTests {
  @TestMethod
  public createsTheTablesAndOwesTheReadingOfEarlierPushes(): void {
    const migration = new BranchPushesMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);
    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));

    Assert.areEqual("20261215100000_BranchPushes", migration.id);
    Assert.areEqual(9, statements.length);
    Assert.isTrue(statements[0]?.includes("CREATE TABLE \"branchPushes\"") ?? false);
    Assert.isTrue(statements[1]?.includes("CREATE TABLE \"teammatePullRequests\"") ?? false);
    Assert.isTrue(statements[3]?.includes("CREATE TABLE \"owedPushes\"") ?? false);
    Assert.areEqual("INSERT INTO earlierPushes (position) VALUES ('')", statements[8]);
  }
}
