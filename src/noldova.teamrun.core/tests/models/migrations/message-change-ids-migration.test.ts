/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MigrationBuilder, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type DatabaseContext, MessageChangeIdsMigration, MigrationCatalog, PersonFlagsMigration, Resources } from "@noldova/teamrun.core";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class MessageChangeIdsMigrationTests {
  @TestMethod
  public onlyOwesTheCutAfterThePersonFlags(): void {
    const migration = new MessageChangeIdsMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261215190000_MessageChangeIds", migration.id);
    Assert.isTrue(migration.id > Resources.personFlagsMigrationId);
    Assert.areEqual(Resources.oweMessageChanges, builder.toOperations().map(t => t.render(new SQLiteDialect())).join("|"));
  }

  @TestMethod
  @TestData("Message m1 Insert copy", Resources.changesWork)
  @TestData("Message m1 Update copy", Resources.changesWork)
  @TestData("Message m1 Insert {\"id\":\"m1\"}", "")
  @TestData("Message m1 Delete copy", "")
  @TestData("Chat m1 Update copy", "")
  public async opensWithEveryChangeAsItWasAndOwesTheCutOnlyForAMessagesCopy(change: string, owed: string): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await MessageChangeIdsMigrationTests.openBeforeAsync(directory.path);
      await legacy.database.connection.executeAsync(new SqlQuery(
        "INSERT INTO __changes (entity, entityId, operation, payload, createdAt) VALUES (?, ?, ?, ?, 't')", change.split(" ")));
    }

    await using current = await TestDatabase.migrateAsync(directory.path);

    Assert.areEqual(change, await MessageChangeIdsMigrationTests.readFeedAsync(current));
    Assert.areEqual(owed, await MessageChangeIdsMigrationTests.readOwedAsync(current));
  }

  @TestMethod
  public async opensADatabaseThatAlreadyKeepsPersonFlags(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const flags = new SqlQuery("SELECT name FROM sqlite_schema WHERE name = 'personFlags'");
    let before = 0;
    {
      await using legacy = await MessageChangeIdsMigrationTests.openBeforeAsync(directory.path);
      before = (await legacy.database.connection.queryAsync(flags)).length;
    }

    await using current = await TestDatabase.migrateAsync(directory.path);

    Assert.areEqual(1, before);
    Assert.areEqual(1, (await current.database.connection.queryAsync(flags)).length);
    Assert.areEqual("", await MessageChangeIdsMigrationTests.readOwedAsync(current));
  }

  private static async openBeforeAsync(directory: string): Promise<LegacyDatabaseContext> {
    const released = MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof PersonFlagsMigration) + 1);
    return LegacyDatabaseContext.openAsync(directory, released.filter(t => !(t instanceof MessageChangeIdsMigration)));
  }

  private static async readFeedAsync(context: DatabaseContext): Promise<string> {
    return (await context.database.connection.queryAsync(new SqlQuery(
      "SELECT entity || ' ' || entityId || ' ' || operation || ' ' || payload AS change FROM __changes ORDER BY sequence")))
      .map(t => t.readString("change")).join();
  }

  private static async readOwedAsync(context: DatabaseContext): Promise<string> {
    return (await context.database.connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims))).map(t => t.readString(Resources.workColumn)).join();
  }
}
