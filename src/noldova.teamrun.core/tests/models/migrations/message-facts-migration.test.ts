/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlConnection, type SqlMigration, SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessageFactsMigration, MigrationCatalog, Resources } from "@noldova/teamrun.core";
import { MessageStatus } from "@noldova/teamrun.protocol";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { StoppedFactsMigration } from "../../fixtures/stopped-facts-migration.fixture.js";
import { StoredFacts } from "../../fixtures/stored-facts.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";
import { ToldReplies } from "../../fixtures/told-replies.fixture.js";

@TestClass
export class MessageFactsMigrationTests {
  private static readonly released: readonly SqlMigration[] =
    MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof MessageFactsMigration));
  private static readonly insertMessage: string =
    "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, 'c1', ?, ?, ?, 't', 't')";

  @TestMethod
  public async saysWhatTheJsonSaysOfEveryMessageA0033DatabaseHolds(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    {
      await using released = await MessageFactsMigrationTests.openReleasedAsync(directory.path);
      const other = "SELECT json_extract(json, '$.author') FROM messages INDEXED BY IX_messages_chatId_sequence_plans "
        + `WHERE ${Resources.formatHasPlanDetail(null)}`;

      Assert.areEqual(0, await MessageFactsMigrationTests.countJsonReadsAsync(released.database.connection, Resources.selectFactsOfIndexes));
      Assert.isTrue(await MessageFactsMigrationTests.countJsonReadsAsync(released.database.connection, other) > 0);
    }

    await using current = await TestDatabase.openAsync(directory.path);
    const connection = current.database.connection;
    const saved = await StoredFacts.readSavedAsync(connection);

    Assert.areEqual(await StoredFacts.readToldByIndexesAsync(connection), saved);
    Assert.areEqual(14, saved.split("\n").length);
    Assert.isTrue(saved.includes("r7 [\"c1\",7,null,null,0,0,0,1,1,1,0] no entry"), saved);
    Assert.isTrue(saved.includes("r8 [\"c1\",8,null,null,0,0,0,0,1,1,0] no entry"), saved);
  }

  @TestMethod
  public async leavesTheOldStateWhenItStopsInTheMiddle(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    let before = "";
    {
      await using released = await MessageFactsMigrationTests.openReleasedAsync(directory.path);
      before = await MessageFactsMigrationTests.readStateAsync(released.database.connection);
    }

    await Assert.throwsAsync(() => LegacyDatabaseContext.openAsync(directory.path, [...MessageFactsMigrationTests.released, new StoppedFactsMigration()]), Error);
    let after = "";
    {
      await using reopened = await LegacyDatabaseContext.openAsync(directory.path, MessageFactsMigrationTests.released);
      after = await MessageFactsMigrationTests.readStateAsync(reopened.database.connection);
    }
    await using current = await TestDatabase.openAsync(directory.path);

    Assert.areEqual(before, after);
    Assert.areEqual(await StoredFacts.readToldByIndexesAsync(current.database.connection), await StoredFacts.readSavedAsync(current.database.connection));
  }

  @TestMethod
  public async leavesNoIndexOfMessagesThatReadsTheirJson(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openAsync(directory.path);

    const reading = await context.database.connection.queryAsync(new SqlQuery(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'messages' AND sql LIKE '%json%'"));

    Assert.areEqual("", reading.map(t => t.readString("name")).join());
  }

  private static async openReleasedAsync(directory: string): Promise<LegacyDatabaseContext> {
    Assert.areEqual("20261219000000_LimitPools", MessageFactsMigrationTests.released.at(-1)?.id);
    const context = await LegacyDatabaseContext.openAsync(directory, MessageFactsMigrationTests.released);
    const connection = context.database.connection;
    const { answer, plan, working } = ToldReplies;
    await connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', 't', 't')"));
    for (const message of [...ToldReplies.all("c1"), ToldReplies.reply("c1", 7, MessageStatus.Running, [answer]),
      ToldReplies.reply("c1", 8, MessageStatus.Running, [answer, working]), ToldReplies.reply("c1", 9, MessageStatus.Running, [answer])])
      await MessageFactsMigrationTests.saveAsync(connection, message.id, message.sequence, message.status, JSON.stringify(message.toJson()));
    await MessageFactsMigrationTests.saveAsync(connection, "cut", 10, MessageStatus.Completed, "{\"id\":\"cut\",\"details\":[{\"kind\":\"Plan\"");
    await MessageFactsMigrationTests.saveAsync(connection, "empty", 11, MessageStatus.Failed, "{}");
    await MessageFactsMigrationTests.saveAsync(connection, "odd", 12, MessageStatus.Completed, "{\"author\":\"Provider\",\"details\":[1,null,\"a\"]}");
    await MessageFactsMigrationTests.saveAsync(connection, "bad", 13, MessageStatus.Running, "not json");
    await MessageFactsMigrationTests.addStepAsync(connection, "r7", 1, JSON.stringify(plan.toJson()));
    await MessageFactsMigrationTests.addStepAsync(connection, "r7", 2, JSON.stringify(working.toJson()));
    await MessageFactsMigrationTests.addStepAsync(connection, "r9", 1, "{\"kind\":\"Plan\"");
    return context;
  }

  private static async countJsonReadsAsync(connection: SqlConnection, statement: string): Promise<number> {
    const [table] = await connection.queryAsync(new SqlQuery("SELECT m.rootpage, c.cid FROM sqlite_master m, pragma_table_info('messages') c "
      + "WHERE m.type = 'table' AND m.name = 'messages' AND c.name = 'json'"));
    const page = table?.readInteger("rootpage") ?? -1;
    const column = table?.readInteger("cid") ?? -1;
    const program = (await connection.queryAsync(new SqlQuery(`EXPLAIN ${statement}`)))
      .map(t => ({ code: t.readString("opcode"), cursor: t.readInteger("p1"), place: t.readInteger("p2") }));
    const cursors = program.filter(t => t.code === "OpenRead" && t.place === page).map(t => t.cursor);
    Assert.isTrue(page > 0 && column > 0 && program.length > 0, statement);
    return program.filter(t => t.code === "Column" && cursors.includes(t.cursor) && t.place === column).length;
  }

  private static async saveAsync(connection: SqlConnection, id: string, sequence: number, status: MessageStatus, json: string): Promise<void> {
    await connection.executeAsync(new SqlQuery(MessageFactsMigrationTests.insertMessage, [id, sequence, status, json]));
  }

  private static async addStepAsync(connection: SqlConnection, id: string, position: number, json: string): Promise<void> {
    await connection.executeAsync(new SqlQuery(Resources.upsertOpenReplyStep, [position, json, "t", id]));
  }

  private static async readStateAsync(connection: SqlConnection): Promise<string> {
    return (await connection.queryAsync(new SqlQuery("SELECT coalesce(sql, name) AS line FROM sqlite_master UNION ALL SELECT id FROM __migrations "
      + "UNION ALL SELECT id || status || json || updatedAt FROM messages UNION ALL SELECT messageId || position || json FROM openReplySteps "
      + "UNION ALL SELECT rowid || coalesce(text, '-') FROM messageText"))).map(t => t.readString("line")).join("\n");
  }
}
