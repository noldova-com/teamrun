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
import { AccountOrdersMigration } from "@noldova/teamrun.core";

@TestClass
export class AccountOrdersMigrationTests {
  @TestMethod
  public createsTheTable(): void {
    const migration = new AccountOrdersMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);

    Assert.areEqual("20261228180000_AccountOrders", migration.id);
    Assert.areEqual('CREATE TABLE "accountOrders" ("kind" TEXT NOT NULL, "json" TEXT NOT NULL, CONSTRAINT "PK_accountOrders" PRIMARY KEY ("kind"))',
      builder.toOperations().map(t => t.render(new SQLiteDialect())).join());
  }
}
