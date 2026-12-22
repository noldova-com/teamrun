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
import { MessageFactsMigration, MigrationCatalog, PlanRepliesIndexMigration, Resources } from "@noldova/teamrun.core";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class PlanRepliesIndexMigrationTests {
  private static readonly index: string = "IX_messages_chatId_sequence_plans";
  private static readonly selectIndexes: string = "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'messages' ORDER BY name";

  @TestMethod
  public indexesAChatsPlanRepliesBySequenceAfterTheOrganizationChatTitles(): void {
    const migration = new PlanRepliesIndexMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261211150000_PlanRepliesIndex", migration.id);
    Assert.isTrue(migration.id > Resources.organizationChatTitlesMigrationId);
    Assert.areEqual(Resources.createPlanRepliesIndex, builder.toOperations().map(t => t.render(new SQLiteDialect())).join());
  }

  @TestMethod
  public async upgradesADatabaseFromTheMigrationBeforeWithTheIndex(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path,
        MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof PlanRepliesIndexMigration)));
      const before = await PlanRepliesIndexMigrationTests.listIndexesAsync(legacy.database.connection);
      Assert.isFalse(before.includes(PlanRepliesIndexMigrationTests.index), before.join());
    }
    await using current = await LegacyDatabaseContext.openAsync(directory.path,
      MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof MessageFactsMigration)));

    const after = await PlanRepliesIndexMigrationTests.listIndexesAsync(current.database.connection);
    Assert.isTrue(after.includes(PlanRepliesIndexMigrationTests.index), after.join());
  }

  private static async listIndexesAsync(connection: SqlConnection): Promise<readonly string[]> {
    return (await connection.queryAsync(new SqlQuery(PlanRepliesIndexMigrationTests.selectIndexes))).map(t => t.readString("name"));
  }
}
