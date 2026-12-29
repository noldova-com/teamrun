/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MigrationBuilder } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ArchivedChatsMigration } from "@noldova/teamrun.core";

@TestClass
export class ArchivedChatsMigrationTests {
  @TestMethod
  public addsTheColumnAndAnIndexForTheListedAndTheArchivedChats(): void {
    const migration = new ArchivedChatsMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);

    Assert.areEqual("20261229150000_ArchivedChats", migration.id);
    Assert.areEqual(["ALTER TABLE chats ADD COLUMN archivedAt TEXT",
      "CREATE INDEX IX_chats_projectId_updatedAt_id_listed ON chats (projectId, updatedAt, id) WHERE archivedAt IS NULL",
      "CREATE INDEX IX_chats_archivedAt_id ON chats (archivedAt, id) WHERE archivedAt IS NOT NULL"].join("\n"),
      builder.toOperations().map(t => t.render(new SQLiteDialect())).join("\n"));
  }
}
