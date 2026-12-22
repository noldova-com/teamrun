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
import { MessageFactsMigration, MigrationCatalog, ReplyPanelIndexesMigration, Resources } from "@noldova/teamrun.core";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class ReplyPanelIndexesMigrationTests {
  private static readonly indexes: readonly string[] = ["IX_messages_chatId_sequence_subAgents", "IX_messages_chatId_sequence_written"];
  private static readonly selectIndexes: string = "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'messages' ORDER BY name";

  @TestMethod
  public indexesAChatsSubAgentAndWrittenRepliesBySequence(): void {
    const migration = new ReplyPanelIndexesMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261210210000_ReplyPanelIndexes", migration.id);
    Assert.areEqual([Resources.createSubAgentRepliesIndex, Resources.createWrittenRepliesIndex].join(),
      builder.toOperations().map(t => t.render(new SQLiteDialect())).join());
  }

  @TestMethod
  public async upgradesADatabaseFromTheMigrationBeforeWithBothIndexes(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path,
        MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof ReplyPanelIndexesMigration)));
      const before = await ReplyPanelIndexesMigrationTests.listIndexesAsync(legacy.database.connection);
      Assert.isFalse(ReplyPanelIndexesMigrationTests.indexes.some(t => before.includes(t)));
    }
    await using current = await LegacyDatabaseContext.openAsync(directory.path,
      MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof MessageFactsMigration)));

    const after = await ReplyPanelIndexesMigrationTests.listIndexesAsync(current.database.connection);
    Assert.isTrue(ReplyPanelIndexesMigrationTests.indexes.every(t => after.includes(t)), after.join());
  }

  private static async listIndexesAsync(connection: SqlConnection): Promise<readonly string[]> {
    return (await connection.queryAsync(new SqlQuery(ReplyPanelIndexesMigrationTests.selectIndexes))).map(t => t.readString("name"));
  }
}
