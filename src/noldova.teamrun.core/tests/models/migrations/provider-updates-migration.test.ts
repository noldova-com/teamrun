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
import { ProviderUpdatesMigration } from "@noldova/teamrun.core";

@TestClass
export class ProviderUpdatesMigrationTests {
  @TestMethod
  public createsTheTableOfTheProvidersUpdates(): void {
    const migration = new ProviderUpdatesMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);
    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));

    Assert.areEqual("20261222190000_ProviderUpdates", migration.id);
    Assert.areEqual(1, statements.length);
    Assert.isTrue(statements[0]?.includes("CREATE TABLE \"providerUpdates\"") ?? false);
  }
}
