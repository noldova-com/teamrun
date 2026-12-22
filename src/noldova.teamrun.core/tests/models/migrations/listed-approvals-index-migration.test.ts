/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { DataException } from "@noldova/context.data";
import { MigrationBuilder, type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ListedApprovalsIndexMigration, MigrationCatalog, Resources } from "@noldova/teamrun.core";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class ListedApprovalsIndexMigrationTests {
  private static readonly index: string = "IX_approvals_chatId_listed";
  private static readonly selectIndexes: string = "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'approvals' ORDER BY name";
  private static readonly danglingApproval: string =
    "\"20261212100000_ListedApprovalsIndex\" leaves rows in \"approvals\" that refer to no row of \"messages\"";
  private static readonly insertChat: string = "INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES (?, NULL, '{}', 't', 't')";
  private static readonly insertMessage: string =
    "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, ?, ?, 'Completed', '{}', 't', 't')";
  private static readonly insertApproval: string = "INSERT INTO approvals (id, messageId, status, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, 't', 't')";
  private static readonly selectChats: string = "SELECT id || ':' || COALESCE(chatId, '') AS chat FROM approvals ORDER BY id";

  @TestMethod
  public addsEachApprovalsChatAndIndexesTheListedOnesAfterTheCreatedPullRequests(): void {
    const migration = new ListedApprovalsIndexMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261212100000_ListedApprovalsIndex", migration.id);
    Assert.isTrue(migration.id > Resources.createdPullRequestsMigrationId);
    Assert.areEqual([Resources.addApprovalChat, Resources.fillApprovalChats, Resources.createListedApprovalsIndex].join("|"),
      builder.toOperations().map(t => t.render(new SQLiteDialect())).join("|"));
  }

  @TestMethod
  public async fillsEachStoredApprovalsChatFromItsMessage(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await ListedApprovalsIndexMigrationTests.openBeforeAsync(directory.path);
      const connection = legacy.database.connection;
      Assert.isFalse((await ListedApprovalsIndexMigrationTests.listIndexesAsync(connection)).includes(ListedApprovalsIndexMigrationTests.index));
      await ListedApprovalsIndexMigrationTests.insertChatsAsync(connection);
      await ListedApprovalsIndexMigrationTests.insertApprovalAsync(connection, "a1", "m1", "Pending", "Command");
      await ListedApprovalsIndexMigrationTests.insertApprovalAsync(connection, "a2", "m1", "Approved", "Command");
      await ListedApprovalsIndexMigrationTests.insertApprovalAsync(connection, "a3", "m2", "Pending", "Command");
      await ListedApprovalsIndexMigrationTests.insertApprovalAsync(connection, "a5", "m1", "Cancelled", "Question");
    }
    await using current = await TestDatabase.migrateAsync(directory.path);
    const connection = current.database.connection;

    Assert.isTrue((await ListedApprovalsIndexMigrationTests.listIndexesAsync(connection)).includes(ListedApprovalsIndexMigrationTests.index));
    Assert.areEqual("a1:c1,a2:c1,a3:c2,a5:c1", await ListedApprovalsIndexMigrationTests.listChatsAsync(connection));
    Assert.areEqual([ListedApprovalsIndexMigrationTests.json("a1", "Command"), ListedApprovalsIndexMigrationTests.json("a5", "Question")].join("|"),
      await ListedApprovalsIndexMigrationTests.listAsync(connection, "c1"));
    Assert.areEqual(ListedApprovalsIndexMigrationTests.json("a3", "Command"), await ListedApprovalsIndexMigrationTests.listAsync(connection, "c2"));
  }

  @TestMethod
  public async leavesADatabaseWithAnApprovalWhoseMessageIsGoneBeforeTheMigrationLikeEveryMigrationBefore(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using legacy = await ListedApprovalsIndexMigrationTests.openBeforeAsync(directory.path);
      const connection = legacy.database.connection;
      await ListedApprovalsIndexMigrationTests.insertChatsAsync(connection);
      await connection.executeAsync(new SqlQuery("PRAGMA foreign_keys = OFF"));
      await ListedApprovalsIndexMigrationTests.insertApprovalAsync(connection, "a4", "gone", "Pending", "Command");
    }

    const error = await Assert.throwsAsync(() => TestDatabase.migrateAsync(directory.path), DataException);

    Assert.isTrue(error.message.includes(ListedApprovalsIndexMigrationTests.danglingApproval), error.message);
    await using legacy = await ListedApprovalsIndexMigrationTests.openBeforeAsync(directory.path);
    Assert.isFalse((await ListedApprovalsIndexMigrationTests.listIndexesAsync(legacy.database.connection)).includes(ListedApprovalsIndexMigrationTests.index));
  }

  @TestMethod
  public async fillingLeavesAnApprovalWhoseMessageIsGoneWithoutAChatSoNoChatListsIt(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using current = await TestDatabase.migrateAsync(directory.path);
    const connection = current.database.connection;
    await ListedApprovalsIndexMigrationTests.insertChatsAsync(connection);
    await connection.executeAsync(new SqlQuery("PRAGMA foreign_keys = OFF"));
    await ListedApprovalsIndexMigrationTests.insertApprovalAsync(connection, "a1", "m1", "Pending", "Command");
    await ListedApprovalsIndexMigrationTests.insertApprovalAsync(connection, "a4", "gone", "Pending", "Command");

    await connection.executeAsync(new SqlQuery(Resources.fillApprovalChats));

    Assert.areEqual("a1:c1,a4:", await ListedApprovalsIndexMigrationTests.listChatsAsync(connection));
    Assert.areEqual(ListedApprovalsIndexMigrationTests.json("a1", "Command"), await ListedApprovalsIndexMigrationTests.listAsync(connection, "c1"));
    Assert.areEqual(String.empty, await ListedApprovalsIndexMigrationTests.listAsync(connection, String.empty));
  }

  @TestMethod
  public async listsAChatsApprovalsByTheChatIndexWithoutAJoinOrASort(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using current = await TestDatabase.migrateAsync(directory.path);

    const plan = (await current.database.connection.queryAsync(new SqlQuery(`EXPLAIN QUERY PLAN ${Resources.selectListedApprovalsByChat}`, ["c", ""])))
      .map(t => t.readString("detail"));

    Assert.isTrue(plan.some(t => t === `SEARCH approvals USING INDEX ${ListedApprovalsIndexMigrationTests.index} (chatId=? AND rowid>?)`), plan.join("; "));
    Assert.isFalse(plan.some(t => t.includes("messages") || t.includes("TEMP B-TREE")), plan.join("; "));
  }

  private static async openBeforeAsync(directory: string): Promise<LegacyDatabaseContext> {
    const before = MigrationCatalog.all.findIndex(t => t instanceof ListedApprovalsIndexMigration);
    return LegacyDatabaseContext.openAsync(directory, MigrationCatalog.all.slice(0, before));
  }

  private static async insertChatsAsync(connection: SqlConnection): Promise<void> {
    for (const chatId of ["c1", "c2"])
      await connection.executeAsync(new SqlQuery(ListedApprovalsIndexMigrationTests.insertChat, [chatId]));
    await connection.executeAsync(new SqlQuery(ListedApprovalsIndexMigrationTests.insertMessage, ["m1", "c1", 1]));
    await connection.executeAsync(new SqlQuery(ListedApprovalsIndexMigrationTests.insertMessage, ["m2", "c2", 1]));
  }

  private static async listChatsAsync(connection: SqlConnection): Promise<string> {
    return (await connection.queryAsync(new SqlQuery(ListedApprovalsIndexMigrationTests.selectChats))).map(t => t.readString("chat")).join(",");
  }

  private static async listAsync(connection: SqlConnection, chatId: string): Promise<string> {
    return (await connection.queryAsync(new SqlQuery(Resources.selectListedApprovalsByChat, [chatId, String.empty])))
      .map(t => t.readString("json")).join("|");
  }

  private static async insertApprovalAsync(connection: SqlConnection, id: string, messageId: string, status: string, kind: string): Promise<void> {
    const json = ListedApprovalsIndexMigrationTests.json(id, kind);
    await connection.executeAsync(new SqlQuery(ListedApprovalsIndexMigrationTests.insertApproval, [id, messageId, status, json]));
  }

  private static json(id: string, kind: string): string {
    return `{"id":"${id}","kind":"${kind}"}`;
  }

  private static async listIndexesAsync(connection: SqlConnection): Promise<readonly string[]> {
    return (await connection.queryAsync(new SqlQuery(ListedApprovalsIndexMigrationTests.selectIndexes))).map(t => t.readString("name"));
  }
}
