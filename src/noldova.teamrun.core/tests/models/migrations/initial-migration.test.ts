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
import { InitialMigration, Resources } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class InitialMigrationTests {
  private static readonly SELECT_NAMES: string = "SELECT name FROM sqlite_master WHERE type = ? ORDER BY name";

  @TestMethod
  public carriesTheInitialId(): void {
    Assert.areEqual(Resources.initialMigrationId, new InitialMigration().id);
  }

  @TestMethod
  public declaresEveryRecordTableWithItsIndexes(): void {
    const builder = new MigrationBuilder();
    new InitialMigration().apply(builder);
    const dialect = new SQLiteDialect();
    const statements = builder.toOperations().map(t => t.render(dialect));

    Assert.areEqual(11, statements.length);
    Assert.areEqual(
      "CREATE TABLE \"projects\" (\"id\" TEXT NOT NULL, \"rootPath\" TEXT NOT NULL, \"json\" TEXT NOT NULL, \"createdAt\" TEXT NOT NULL, \"updatedAt\" TEXT NOT NULL, CONSTRAINT \"PK_projects\" PRIMARY KEY (\"id\"))",
      statements[0]);
    Assert.areEqual("CREATE UNIQUE INDEX \"UX_projects_rootPath\" ON \"projects\" (\"rootPath\")", statements[1]);
    Assert.isTrue(statements.some(t => t.endsWith("CONSTRAINT \"PK_messages\" PRIMARY KEY (\"id\"), CONSTRAINT \"FK_messages_conversationId\" FOREIGN KEY (\"conversationId\") REFERENCES \"conversations\" (\"id\"))")));
    Assert.isTrue(statements.some(t => t === "CREATE UNIQUE INDEX \"UX_messages_conversationId_sequence\" ON \"messages\" (\"conversationId\", \"sequence\")"));
  }

  @TestMethod
  public async createsTheSchemaInTheContext(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.migrateAsync(directory.path);

    const tables = await InitialMigrationTests.namesAsync(context.database.connection, "table");
    const indexes = await InitialMigrationTests.namesAsync(context.database.connection, "index");

    Assert.areEqual([
      "__changes", "__migrations", "accountLimits", "accountOrders", "acpAgents", "apiKeys", "approvals", "automationRuns", "automations", "backgroundTasks",
      "branchPushes", "chatTeammates", "chatWakes", "chats",
      "clearedPlans", "createdPullRequests", "departments", "draftWrites", "drafts", "earlierIssues", "earlierPushes", "handoverSummaries", "instructionEdits",
      "issueDecisions",
      "issueNames",
      "keptReplies",
      "messageContentUses", "messageContents", "messageFacts", "messageLights", "messageText", "messageText_config",
      "messageText_content", "messageText_data", "messageText_docsize", "messageText_idx", "messages", "notPutBack", "openReplySteps", "organizations",
      "owedComparisons", "owedPushes",
      "owedReclaims", "owedRemovals", "personFlags", "preferences", "projects", "providerUpdates",
      "providers", "pullRequestPushes", "pullRequestTexts", "pushTexts", "readingPositions", "removedApiKeyDigests", "runOutputs", "seenPrivateFolders", "sessionReminders", "settledIssues", "sharedMcpServers", "spaceMoves", "sqlite_sequence", "sustainAttempts", "teammatePlacements", "teammatePullRequests",
      "teammates", "trustedCommands", "waitingMessages", "workChecks", "workMessages", "workResults", "works"
    ].join(","), tables.join(","));
    Assert.areEqual(41, indexes.filter(t => t.startsWith("IX_")).length);
    Assert.areEqual("UX_messageLights_messageId,UX_messages_chatId_sequence,UX_projects_rootPath,UX_sharedMcpServers_name,UX_teammates_name",
      indexes.filter(t => t.startsWith("UX_")).join(","));
    const orphan = "INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c', 'missing', '{}', 't', 't')";
    await Assert.throwsAsync(() => context.database.connection.executeAsync(new SqlQuery(orphan)), Error);
  }

  private static async namesAsync(connection: SqlConnection, type: string): Promise<readonly string[]> {
    return (await connection.queryAsync(new SqlQuery(InitialMigrationTests.SELECT_NAMES, [type]))).map(t => t.readString("name"));
  }
}
