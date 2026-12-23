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
import { SustainAttemptsMigration } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class SustainAttemptsMigrationTests {
  @TestMethod
  public async keysEachAttemptByItsChainTeammateAndAccountAndIndexesItsChat(): Promise<void> {
    const migration = new SustainAttemptsMigration();
    Assert.areEqual("20261112010000_SustainAttempts", migration.id);
    const builder = new MigrationBuilder();
    migration.apply(builder);
    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));
    Assert.areEqual(2, statements.length);
    Assert.isTrue(statements[0]?.includes("PRIMARY KEY (\"chainId\", \"teammateId\", \"providerId\")") ?? false);
    Assert.isTrue(statements[0]?.includes("FOREIGN KEY (\"chatId\") REFERENCES \"chats\" (\"id\")") ?? false);
    Assert.isTrue(statements[1]?.includes("\"IX_sustainAttempts_chatId\" ON \"sustainAttempts\" (\"chatId\")") ?? false);
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.migrateAsync(directory.path);
    await Assert.throwsAsync(() => context.database.connection.executeAsync(
      new SqlQuery("INSERT INTO sustainAttempts (chainId, teammateId, providerId, pool, chatId, reason) VALUES ('c', 't', 'p', '', 'none', 'limit')")), Error);
  }
}
