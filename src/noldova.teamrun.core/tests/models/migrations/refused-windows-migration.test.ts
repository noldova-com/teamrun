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
import { RefusedWindowsMigration } from "@noldova/teamrun.core";

@TestClass
export class RefusedWindowsMigrationTests {
  @TestMethod
  public addsTheColumns(): void {
    const migration = new RefusedWindowsMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);

    Assert.areEqual("20261229040000_RefusedWindows", migration.id);
    Assert.areEqual("ALTER TABLE accountLimits ADD COLUMN refusedWindow TEXT;ALTER TABLE accountLimits ADD COLUMN refusedPercent INTEGER",
      builder.toOperations().map(t => t.render(new SQLiteDialect())).join(";"));
  }
}
