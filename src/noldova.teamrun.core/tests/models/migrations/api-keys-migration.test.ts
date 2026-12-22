/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MigrationBuilder, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApiKeysMigration } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class ApiKeysMigrationTests {
  @TestMethod
  public async keepsEachKeyOnceByIdWithItsReferenceAndNoValueColumn(): Promise<void> {
    const migration = new ApiKeysMigration();
    Assert.areEqual("20261210090000_ApiKeys", migration.id);
    const builder = new MigrationBuilder();
    migration.apply(builder);
    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));
    Assert.areEqual(1, statements.length);
    Assert.isTrue(statements[0]?.includes("PRIMARY KEY (\"id\")") ?? false);
    Assert.isFalse(statements[0]?.includes("value") ?? true);
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.migrateAsync(directory.path);
    const insert = new SqlQuery("INSERT INTO apiKeys (id, json, reference, createdAt, updatedAt) VALUES ('k1', '{}', 'teamrun.apiKey0', 't', 't')");
    await context.database.connection.executeAsync(insert);
    await Assert.throwsAsync(() => context.database.connection.executeAsync(insert), Error);
  }
}
