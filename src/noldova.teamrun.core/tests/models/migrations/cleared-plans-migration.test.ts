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
import { ClearedPlansMigration } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class ClearedPlansMigrationTests {
  @TestMethod
  public async keysOneClearedPlanToAReplyAndAnExistingChat(): Promise<void> {
    const migration = new ClearedPlansMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);
    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openAsync(directory.path);
    const insert = (chatId: string): Promise<number> => context.database.connection.executeAsync(new SqlQuery(
      "INSERT INTO clearedPlans (messageId, chatId, planSequence, clearedAt) VALUES ('reply-1', ?, 0, 't')", [chatId]));

    Assert.areEqual("20261205090000_ClearedPlans", migration.id);
    Assert.areEqual(2, statements.length);
    Assert.isTrue(statements[0]?.includes("PRIMARY KEY (\"messageId\")") ?? false);
    Assert.isTrue(statements[0]?.includes("FOREIGN KEY (\"chatId\") REFERENCES \"chats\" (\"id\")") ?? false);
    Assert.isTrue(statements[0]?.includes("\"planSequence\" INTEGER NOT NULL") ?? false);
    Assert.areEqual("CREATE INDEX \"IX_clearedPlans_chatId\" ON \"clearedPlans\" (\"chatId\")", statements[1]);
    await Assert.throwsAsync(() => insert("missing"), Error);
  }
}
