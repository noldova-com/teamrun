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
import { WorkChecksMigration } from "@noldova/teamrun.core";

@TestClass
export class WorkChecksMigrationTests {
  @TestMethod
  public createsTheTables(): void {
    const migration = new WorkChecksMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);

    Assert.areEqual("20261229170000_WorkChecks", migration.id);
    Assert.areEqual([
      "CREATE TABLE workChecks (messageId TEXT NOT NULL PRIMARY KEY, chatId TEXT NOT NULL REFERENCES chats (id), json TEXT NOT NULL)",
      "CREATE INDEX IX_workChecks_chatId ON workChecks (chatId)",
      "CREATE TABLE trustedCommands (folder TEXT NOT NULL PRIMARY KEY, commandsKey TEXT NOT NULL)",
      "CREATE TABLE seenPrivateFolders (folder TEXT NOT NULL PRIMARY KEY)"
    ].join(";"), builder.toOperations().map(t => t.render(new SQLiteDialect())).join(";"));
  }
}
