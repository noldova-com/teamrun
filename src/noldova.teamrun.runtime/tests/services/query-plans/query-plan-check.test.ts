/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { HostedMigrations } from "@noldova/teamrun.runtime";
import { QueryPlanCheck, RecordedStatement } from "@noldova/teamrun.runtime/development";

import { MemoryModuleDatabase } from "../../fixtures/memory-module-database.fixture.js";

@TestClass
export class QueryPlanCheckTests {
  @TestMethod
  @TestData("SELECT json FROM messages WHERE json LIKE ?", "messages")
  @TestData("SELECT m.json FROM messages AS m JOIN chats c ON c.id = m.chatId WHERE m.createdAt > ?", "messages")
  @TestData("SELECT count(*) FROM \"messages\" \"row\"", "messages")
  @TestData("SELECT c.id FROM chats c JOIN (SELECT chatId FROM approvals WHERE status = ?) a ON a.chatId = c.id", "approvals")
  @TestData("SELECT rowid FROM messageText ORDER BY rowid DESC", "messageText")
  @TestData("DELETE FROM __changes WHERE entity = ?", "__changes")
  @TestData("SELECT p.id FROM chats c LEFT JOIN pages p ON p.updatedAt = c.updatedAt", "pages")
  @TestData("SELECT json FROM approvals WHERE status = 'Approved' AND rowid > COALESCE((SELECT rowid FROM approvals WHERE id = ?), 0) ORDER BY rowid", "approvals")
  @TestData("SELECT MAX(createdAt) FROM messages", "messages")
  public findsAStatementThatReadsALargeTableWholeUnderAnyName(text: string, table: string): void {
    using database = new MemoryModuleDatabase(HostedMigrations.all);

    const scans = new QueryPlanCheck(database).findFullScans([new RecordedStatement("Opening a chat", text)]);

    Assert.areEqual(table, scans.map(t => t.table).join());
    Assert.areEqual(`Opening a chat reads all of ${table}: ${scans[0]?.step}\n  ${text}`, scans.join());
  }

  @TestMethod
  @TestData("SELECT json FROM messages WHERE chatId = ? ORDER BY sequence")
  @TestData("SELECT m.json FROM (SELECT rowid FROM messageText WHERE messageText MATCH ?) t JOIN messages m ON m.rowid = t.rowid")
  @TestData("SELECT a.value FROM messages m, json_each(m.json, '$.attachments') a WHERE m.id = ?")
  @TestData("SELECT json FROM teammates ORDER BY createdAt")
  @TestData("UPDATE messages SET json = ? WHERE id = ?")
  @TestData("SELECT json FROM messages WHERE rowid > ? AND rowid <= ?")
  @TestData("SELECT json FROM messages WHERE rowid = ?")
  @TestData("PRAGMA foreign_keys = ON")
  @TestData("COMMIT")
  public passesAStatementThatFindsItsRowsOrReadsOnlyASmallTable(text: string): void {
    using database = new MemoryModuleDatabase(HostedMigrations.all);

    const scans = new QueryPlanCheck(database).findFullScans([new RecordedStatement("Opening a chat", text)]);

    Assert.areEqual("", scans.join());
  }
}
