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
import { type DatabaseContext, MessageChangeIdsMigration, MigrationCatalog, Resources } from "@noldova/teamrun.core";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class MessageChangeIdsMigrationTests {
  @TestMethod
  public cutsTheMessagesCopiesAndOwesAVacuumAfterTheOpenReplySteps(): void {
    const migration = new MessageChangeIdsMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261214180000_MessageChangeIds", migration.id);
    Assert.isTrue(migration.id > Resources.openReplyStepsMigrationId);
    Assert.areEqual([Resources.fastSecureDelete, Resources.cutMessageChanges, Resources.oweVacuum, Resources.fullSecureDelete].join("|"),
      builder.toOperations().map(t => t.render(new SQLiteDialect())).join("|"));
  }

  @TestMethod
  public async cutsOnlyTheCopiesOfMessagesStillStoredLeavingEveryOtherChangeAndEveryMessageAsItIs(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await MessageChangeIdsMigrationTests.openBeforeAsync(directory.path);
      const connection = legacy.database.connection;
      await connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', 't', 't')"));
      await connection.executeAsync(new SqlQuery(
        "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES ('m1', 'c1', 0, 'Completed', '{\"text\":\"new\"}', 't', 't')"));
      for (const change of ["Message m1 Insert old", "Message m1 Update new", "Message gone Insert last", "Message m1 Delete kept", "Chat m1 Update chat"])
        await connection.executeAsync(new SqlQuery("INSERT INTO __changes (entity, entityId, operation, payload, createdAt) VALUES (?, ?, ?, ?, 't')", change.split(" ")));
    }

    await using current = await TestDatabase.openAsync(directory.path);

    Assert.areEqual("1 Message:m1:Insert:{\"id\":\"m1\"},2 Message:m1:Update:{\"id\":\"m1\"},3 Message:gone:Insert:last,4 Message:m1:Delete:kept,5 Chat:m1:Update:chat",
      await MessageChangeIdsMigrationTests.readFeedAsync(current));
    const [message] = await current.database.connection.queryAsync(new SqlQuery("SELECT json FROM messages"));
    Assert.areEqual("{\"text\":\"new\"}", message?.readString("json"));
    Assert.areEqual(Resources.vacuumWork, await MessageChangeIdsMigrationTests.readOwedAsync(current));
  }

  @TestMethod
  public async owesNothingWhenNoStoredMessageHasACopy(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await MessageChangeIdsMigrationTests.openBeforeAsync(directory.path);
      await legacy.database.connection.executeAsync(new SqlQuery(
        "INSERT INTO __changes (entity, entityId, operation, payload, createdAt) VALUES ('Message', 'gone', 'Insert', 'last', 't')"));
    }

    await using current = await TestDatabase.openAsync(directory.path);

    Assert.areEqual("1 Message:gone:Insert:last", await MessageChangeIdsMigrationTests.readFeedAsync(current));
    Assert.areEqual("", await MessageChangeIdsMigrationTests.readOwedAsync(current));
  }

  private static async openBeforeAsync(directory: string): Promise<LegacyDatabaseContext> {
    return LegacyDatabaseContext.openAsync(directory, MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof MessageChangeIdsMigration)));
  }

  private static async readFeedAsync(context: DatabaseContext): Promise<string> {
    return (await context.database.connection.queryAsync(new SqlQuery(
      "SELECT sequence || ' ' || entity || ':' || entityId || ':' || operation || ':' || payload AS change FROM __changes ORDER BY sequence")))
      .map(t => t.readString("change")).join();
  }

  private static async readOwedAsync(context: DatabaseContext): Promise<string> {
    return (await context.database.connection.queryAsync(new SqlQuery(Resources.selectOwedReclaims))).map(t => t.readString(Resources.workColumn)).join();
  }
}
