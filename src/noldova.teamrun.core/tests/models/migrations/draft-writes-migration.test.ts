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
import { DraftWritesMigration, MigrationCatalog } from "@noldova/teamrun.core";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class DraftWritesMigrationTests {
  @TestMethod
  public async addsOnlyATableKeyedByAnExistingChatAndItsWindow(): Promise<void> {
    const migration = new DraftWritesMigration();
    Assert.areEqual("20261216020000_DraftWrites", migration.id);
    const builder = new MigrationBuilder();
    migration.apply(builder);
    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));
    Assert.areEqual(1, statements.length);
    Assert.isTrue(statements[0]?.startsWith("CREATE TABLE \"draftWrites\"") ?? false);
    Assert.isTrue(statements[0]?.includes("PRIMARY KEY (\"chatId\", \"windowKey\")") ?? false);
    Assert.isTrue(statements[0]?.includes("FOREIGN KEY (\"chatId\") REFERENCES \"chats\" (\"id\")") ?? false);
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openAsync(directory.path);
    await Assert.throwsAsync(() => context.database.connection.executeAsync(
      new SqlQuery("INSERT INTO draftWrites (chatId, windowKey, json) VALUES ('none', 'main', '{}')")), Error);
  }

  @TestMethod
  public async upgradesADatabaseThatHasEveryOtherMigrationAndKeepsItsDraft(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const others = MigrationCatalog.all.filter(t => !(t instanceof DraftWritesMigration));
    {
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path, others);
      const connection = legacy.database.connection;
      await connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', 't', 't')"));
      await connection.executeAsync(new SqlQuery("INSERT INTO drafts (chatId, json, revision, updatedAt) VALUES ('c1', 'kept', 1, 't')"));
    }

    await using current = await TestDatabase.openAsync(directory.path);

    Assert.areEqual([...others, new DraftWritesMigration()].map(t => t.id).join(","), (await current.database.getAppliedMigrationsAsync()).join(","));
    Assert.areEqual("kept", (await current.database.connection.queryAsync(new SqlQuery("SELECT json FROM drafts"))).map(t => t.readString("json")).join(","));
    Assert.areEqual(0, (await current.database.connection.queryAsync(new SqlQuery("SELECT chatId FROM draftWrites"))).length);
  }
}
