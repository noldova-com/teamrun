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
import { MessageTextMigration, MigrationCatalog } from "@noldova/teamrun.core";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class MessageTextMigrationTests {
  private static readonly insertMessage: string =
    "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, 'c1', ?, ?, ?, 't', 't')";

  @TestMethod
  public async indexesTheTextDetailsOfTheSettledMessagesSavedBeforeAndAfterItSkippingJsonItCantRead(): Promise<void> {
    const migration = new MessageTextMigration();
    Assert.areEqual("20261108000000_MessageText", migration.id);
    using directory = new TemporaryDataDirectory();
    await using legacy = await LegacyDatabaseContext.openAsync(directory.path,
      MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof MessageTextMigration)));
    const connection = legacy.database.connection;
    const saveAsync = async (id: string, sequence: number, status: MessageStatus, text: string): Promise<void> => {
      const message = new Message(id, "c1", sequence, MessageAuthor.User, null, status,
        [new MessageDetail(0, DetailKind.Text, text, null, "t"), new MessageDetail(1, DetailKind.Reasoning, "a hidden saved thought", null, "t")], null, "t", null,
        status === MessageStatus.Running ? null : "t");
      await connection.executeAsync(new SqlQuery(MessageTextMigrationTests.insertMessage, [id, sequence, status, JSON.stringify(message.toJson())]));
    };
    await connection.executeAsync(new SqlQuery("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c1', NULL, '{}', 't', 't')"));
    await saveAsync("m1", 0, MessageStatus.Completed, "Saved before the index");
    await saveAsync("m3", 2, MessageStatus.Running, "Saved while still running");
    await connection.executeAsync(new SqlQuery(MessageTextMigrationTests.insertMessage, ["m0", 5, MessageStatus.Completed, "not json"]));
    const builder = new MigrationBuilder();

    migration.apply(builder);
    for (const operation of builder.toOperations())
      await connection.executeAsync(new SqlQuery(operation.render(new SQLiteDialect())));
    await saveAsync("m2", 1, MessageStatus.Completed, "Saved after the index");
    const matching = async (phrase: string): Promise<string> => (await connection.queryAsync(new SqlQuery("SELECT m.id FROM messageText t JOIN messages m ON m.rowid = t.rowid "
      + "WHERE messageText MATCH ? ORDER BY m.id", [phrase]))).map(t => t.readString("id")).join(",");

    Assert.areEqual(6, builder.toOperations().length);
    Assert.areEqual(JSON.stringify(["m1,m2", "m1", "", "", ""]), JSON.stringify([await matching("\"saved\""), await matching("\"BEFORE\""), await matching("\"thought\""),
      await matching("\"not json\""), await matching("\"running\"")]));
  }
}
