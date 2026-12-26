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
import { Resources, SpaceMovesMigration } from "@noldova/teamrun.core";

@TestClass
export class SpaceMovesMigrationTests {
  @TestMethod
  public owesTheChangeRecordsMoveFromTheFirstRecord(): void {
    const builder = new MigrationBuilder();
    const migration = new SpaceMovesMigration();
    migration.apply(builder);
    const database = new DatabaseSync(":memory:");
    let rows = "";
    try {
      for (const operation of builder.toOperations())
        database.exec(operation.render(new SQLiteDialect()));
      rows = database.prepare("SELECT name, value FROM spaceMoves").all().map(t => `${String(t["name"])} ${String(t["value"])}`).join();
    }
    finally {
      database.close();
    }

    Assert.areEqual("20261226200000_SpaceMoves", migration.id);
    Assert.areEqual(`${Resources.changeMove} 0`, rows);
  }
}
