/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MigrationBuilder, type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { HistoryIndexesMigration, MessageFactsMigration, MigrationCatalog, Resources } from "@noldova/teamrun.core";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class HistoryIndexesMigrationTests {
  private static readonly selectIndexes: string = "SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name";
  private static readonly insertMessage: string =
    "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, 'c1', ?, 'Completed', ?, 't', 't')";

  @TestMethod
  public createsItsIndexesAfterTheCoalescedChanges(): void {
    const migration = new HistoryIndexesMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261213120000_HistoryIndexes", migration.id);
    Assert.isTrue(migration.id > Resources.coalescedChangesMigrationId);
    Assert.areEqual(Resources.createHistoryIndexes.join("|"), builder.toOperations().map(t => t.render(new SQLiteDialect())).join("|"));
  }

  @TestMethod
  public async upgradesADatabaseWithAMessageWhoseJsonIsNotValidAddingOnlyItsIndexes(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    let before: readonly string[] = [];
    {
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path,
        MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof HistoryIndexesMigration)));
      const connection = legacy.database.connection;
      await connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', 't', 't')"));
      await connection.executeAsync(new SqlQuery(HistoryIndexesMigrationTests.insertMessage, ["m1", 0, "{\"attachments\":[{\"path\":\"/a.txt\"}]}"]));
      await connection.executeAsync(new SqlQuery(HistoryIndexesMigrationTests.insertMessage, ["m2", 1, "not json"]));
      before = await HistoryIndexesMigrationTests.listIndexesAsync(connection);
    }

    await using current = await LegacyDatabaseContext.openAsync(directory.path,
      MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof MessageFactsMigration)));

    const added = (await HistoryIndexesMigrationTests.listIndexesAsync(current.database.connection)).filter(t => !before.includes(t));
    Assert.areEqual(["IX_approvals_id_unsent", "IX_approvals_status_pending", "IX_branchPushes_host_path_branch", "IX_chatWakes_chatId",
      "IX_messageContentUses_contentId", "IX_messages_chatId_sequence_attachments", "IX_messages_chatId_sequence_open",
      "IX_messages_chatId_sequence_runningSubAgents", "IX_messages_chatId_teammateId_usage", "IX_messages_chatId_updatedAt", "IX_pullRequestPushes_pushId"].join(), added.join());
  }

  private static async listIndexesAsync(connection: SqlConnection): Promise<readonly string[]> {
    return (await connection.queryAsync(new SqlQuery(HistoryIndexesMigrationTests.selectIndexes))).map(t => t.readString("name"));
  }
}
