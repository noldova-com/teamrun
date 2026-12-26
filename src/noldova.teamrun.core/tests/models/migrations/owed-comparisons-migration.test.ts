/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import { MigrationBuilder } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { OwedComparisonsMigration, Resources } from "@noldova/teamrun.core";

@TestClass
export class OwedComparisonsMigrationTests {
  @TestMethod
  public createsTheTableOfTheStoppedRepliesComparisonsOneRowForEachReply(): void {
    const migration = new OwedComparisonsMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);
    using database = new DatabaseSync(":memory:");
    for (const operation of builder.toOperations())
      database.exec(operation.render(new SQLiteDialect()));
    for (const [id, comparison] of [["r3", "{}"], ["r1", "{}"], ["r1", "[]"], ["r2", "{}"]])
      database.prepare(Resources.oweComparison).run(String(id), String(comparison));
    database.prepare(Resources.deleteOwedComparison).run("r2");
    const owed = database.prepare(Resources.selectOwedComparisons).all().map(t => Object.values(t).join(" ")).join();
    database.prepare(Resources.deleteOwedComparisons).run();

    Assert.areEqual("20261226190000_OwedComparisons", migration.id);
    Assert.areEqual("r1 [],r3 {}", owed);
    Assert.areEqual(0, database.prepare(Resources.selectOwedComparisons).all().length);
  }
}
