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
import { ListedApprovalsIndexMigration, MigrationCatalog, Resources } from "@noldova/teamrun.core";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class ListedApprovalsIndexMigrationTests {
  private static readonly index: string = "IX_approvals_messageId_listed";
  private static readonly selectIndexes: string = "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'approvals' ORDER BY name";

  @TestMethod
  public indexesTheApprovalsAChatListsAfterTheCreatedPullRequests(): void {
    const migration = new ListedApprovalsIndexMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261212100000_ListedApprovalsIndex", migration.id);
    Assert.isTrue(migration.id > Resources.createdPullRequestsMigrationId);
    Assert.areEqual(Resources.createListedApprovalsIndex, builder.toOperations().map(t => t.render(new SQLiteDialect())).join());
  }

  @TestMethod
  public async upgradesADatabaseFromTheMigrationBeforeWithTheIndex(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path,
        MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof ListedApprovalsIndexMigration)));
      const before = await ListedApprovalsIndexMigrationTests.listIndexesAsync(legacy.database.connection);
      Assert.isFalse(before.includes(ListedApprovalsIndexMigrationTests.index), before.join());
    }
    await using current = await TestDatabase.openAsync(directory.path);

    const after = await ListedApprovalsIndexMigrationTests.listIndexesAsync(current.database.connection);
    Assert.isTrue(after.includes(ListedApprovalsIndexMigrationTests.index), after.join());
  }

  @TestMethod
  public async listsAChatsApprovalsThroughTheIndexWithoutWalkingTheChatsMessages(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using current = await TestDatabase.openAsync(directory.path);

    const plan = (await current.database.connection.queryAsync(new SqlQuery(`EXPLAIN QUERY PLAN ${Resources.selectListedApprovalsByChat}`, ["c", ""])))
      .map(t => t.readString("detail"));

    Assert.isTrue(plan.some(t => t.startsWith(`SCAN a USING INDEX ${ListedApprovalsIndexMigrationTests.index}`)), plan.join("; "));
    Assert.isFalse(plan.some(t => t.includes("(chatId=?)")), plan.join("; "));
  }

  private static async listIndexesAsync(connection: SqlConnection): Promise<readonly string[]> {
    return (await connection.queryAsync(new SqlQuery(ListedApprovalsIndexMigrationTests.selectIndexes))).map(t => t.readString("name"));
  }
}
