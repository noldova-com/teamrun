/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChangeOperation } from "@noldova/context.data";
import { MigrationBuilder, type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChangeEntity, CoalescedChangesMigration, MigrationCatalog, Resources } from "@noldova/teamrun.core";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class CoalescedChangesMigrationTests {
  private static readonly insertChange: string = "INSERT INTO __changes (entity, entityId, operation, payload, createdAt) VALUES (?, ?, ?, ?, 't')";
  private static readonly selectChanges: string = "SELECT sequence, entity || ':' || entityId || ':' || operation || ':' || payload AS change FROM __changes ORDER BY sequence";

  @TestMethod
  public deletesEachEntitysSupersededUpdatesCoalescesLaterOnesAndOwesAVacuumAfterTheOwedReclaims(): void {
    const migration = new CoalescedChangesMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261213110000_CoalescedChanges", migration.id);
    Assert.isTrue(migration.id > Resources.owedReclaimsMigrationId);
    Assert.areEqual([Resources.fastSecureDelete, Resources.deleteSupersededChangeUpdates, Resources.oweVacuum, Resources.fullSecureDelete, Resources.createChangeUpdatesCoalesce].join("|"),
      builder.toOperations().map(t => t.render(new SQLiteDialect())).join("|"));
  }

  @TestMethod
  public async keepsOnlyEachEntitysLatestUpdateWithEveryInsertAndDeleteWhenItUpgradesADatabase(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await CoalescedChangesMigrationTests.openBeforeAsync(directory.path);
      const connection = legacy.database.connection;
      for (const change of ["Message m1 Insert a", "Message m1 Update b", "Message m2 Update c", "Message m1 Update d", "Chat m1 Update e", "Message m2 Update f",
        "Message m3 Update g", "Message m3 Delete h"])
        await connection.executeAsync(new SqlQuery(CoalescedChangesMigrationTests.insertChange, change.split(" ")));
    }

    await using current = await TestDatabase.migrateAsync(directory.path);

    Assert.areEqual("1 Message:m1:Insert:a,4 Message:m1:Update:d,5 Chat:m1:Update:e,6 Message:m2:Update:f,7 Message:m3:Update:g,8 Message:m3:Delete:h",
      await CoalescedChangesMigrationTests.listAsync(current.database.connection));
    Assert.areEqual(`${Resources.vacuumWork},${Resources.changesWork}`, (await current.database.connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims))).map(t => t.readString(Resources.workColumn)).join(","));
  }

  @TestMethod
  public async owesNoVacuumWhenItDeletesNothing(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await CoalescedChangesMigrationTests.openBeforeAsync(directory.path);
      await legacy.database.connection.executeAsync(new SqlQuery(CoalescedChangesMigrationTests.insertChange, "Chat m1 Update a".split(" ")));
    }

    await using current = await TestDatabase.migrateAsync(directory.path);

    Assert.areEqual("1 Chat:m1:Update:a", await CoalescedChangesMigrationTests.listAsync(current.database.connection));
    Assert.areEqual(0, (await current.database.connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims))).length);
  }

  @TestMethod
  public async keepsAnEntitysLatestUpdateAloneAtASequenceAfterEveryEarlierChangeAsTheFeedAppendsMore(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using current = await TestDatabase.migrateAsync(directory.path);
    const feed = current.database.changeFeed;

    await feed.appendAsync(ChangeEntity.Message, "m1", ChangeOperation.Insert, "a");
    await feed.appendAsync(ChangeEntity.Message, "m1", ChangeOperation.Update, "b");
    await feed.appendAsync(ChangeEntity.Message, "m2", ChangeOperation.Update, "c");
    await feed.appendAsync(ChangeEntity.Chat, "m1", ChangeOperation.Update, "d");
    await feed.appendAsync(ChangeEntity.Message, "m1", ChangeOperation.Update, "e");
    await feed.appendAsync(ChangeEntity.Message, "m1", ChangeOperation.Update, "f");

    Assert.areEqual("1 Message:m1:Insert:a,3 Message:m2:Update:c,4 Chat:m1:Update:d,6 Message:m1:Update:f",
      await CoalescedChangesMigrationTests.listAsync(current.database.connection));
    Assert.areEqual("f", (await feed.readAfterAsync(4)).map(t => t.payload).join(","));
  }

  private static async openBeforeAsync(directory: string): Promise<LegacyDatabaseContext> {
    const before = MigrationCatalog.all.findIndex(t => t instanceof CoalescedChangesMigration);
    return LegacyDatabaseContext.openAsync(directory, MigrationCatalog.all.slice(0, before));
  }

  private static async listAsync(connection: SqlConnection): Promise<string> {
    return (await connection.queryAsync(new SqlQuery(CoalescedChangesMigrationTests.selectChanges)))
      .map(t => `${t.readInteger("sequence")} ${t.readString("change")}`).join(",");
  }
}
