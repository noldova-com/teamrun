/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MigrationBuilder, type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClosedReplyIndexesMigration, MigrationCatalog, Resources } from "@noldova/teamrun.core";
import { MessageStatus } from "@noldova/teamrun.protocol";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class ClosedReplyIndexesMigrationTests {
  private static readonly selectIndexes: string = "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name";
  private static readonly insertMessage: string =
    "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, 'c1', ?, ?, ?, 't', 't')";

  @TestMethod
  public replacesTheThreeIndexesAfterTheHistoryIndexes(): void {
    const migration = new ClosedReplyIndexesMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261214100000_ClosedReplyIndexes", migration.id);
    Assert.isTrue(migration.id > Resources.historyIndexesMigrationId);
    Assert.areEqual(Resources.narrowHistoryIndexes.join("|"), builder.toOperations().map(t => t.render(new SQLiteDialect())).join("|"));
  }

  @TestMethod
  public async upgradesADatabaseWithRepliesLeftOpenAndAMessageWhoseJsonIsNotValidChangingOnlyTheThreeIndexes(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const agents = JSON.stringify([{ sequence: 0, kind: "SubAgent", text: "Explore", payload: { status: "Running" }, createdAt: "t" }]);
    let before: ReadonlyMap<string, string> = new Map();
    {
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path,
        MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof ClosedReplyIndexesMigration)));
      const connection = legacy.database.connection;
      await connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', 't', 't')"));
      for (const [index, status] of Object.values(MessageStatus).entries())
        await connection.executeAsync(new SqlQuery(ClosedReplyIndexesMigrationTests.insertMessage, [`m${index}`, index, status,
          `{"id":"m${index}","chatId":"c1","sequence":${index},"status":"${status}","details":${agents},"attachments":[{"path":"/m${index}.txt"}]}`]));
      await connection.executeAsync(new SqlQuery(ClosedReplyIndexesMigrationTests.insertMessage, ["broken", 99, MessageStatus.Failed, "not json"]));
      before = await ClosedReplyIndexesMigrationTests.listIndexesAsync(connection);
    }

    await using current = await TestDatabase.openAsync(directory.path);
    const connection = current.database.connection;

    const after = await ClosedReplyIndexesMigrationTests.listIndexesAsync(connection);
    Assert.areEqual([...before.keys()].join(), [...after.keys()].join());
    Assert.areEqual("IX_messages_chatId_sequence_attachments,IX_messages_chatId_sequence_runningSubAgents,IX_messages_chatId_teammateId_usage",
      [...after.keys()].filter(t => before.get(t) !== after.get(t)).join());
    const refused = await Assert.throwsAsync(() => connection.queryAsync(new SqlQuery(Resources.selectAttachmentPaths)), Error);
    Assert.areEqual("malformed JSON", refused.message);
    await connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = 'broken'"));
    Assert.areEqual(Object.values(MessageStatus).map((_, index) => `/m${index}.txt`).join(),
      (await connection.queryAsync(new SqlQuery(Resources.selectAttachmentPaths))).map(t => t.readString("path")).sort().join());
    Assert.areEqual(Object.values(MessageStatus).map((_, index) => `m${index}`).join(),
      (await connection.queryAsync(new SqlQuery(Resources.selectRepliesWithRunningSubAgents))).map(t => JsonReader.parse(t.readString("json")).readString("id")).join());
  }

  private static async listIndexesAsync(connection: SqlConnection): Promise<ReadonlyMap<string, string>> {
    return new Map((await connection.queryAsync(new SqlQuery(ClosedReplyIndexesMigrationTests.selectIndexes))).map(t => [t.readString("name"), t.readString("sql")]));
  }
}
