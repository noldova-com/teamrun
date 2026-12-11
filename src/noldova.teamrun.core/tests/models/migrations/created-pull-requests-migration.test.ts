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
import { CreatedPullRequestsMigration } from "@noldova/teamrun.core";

@TestClass
export class CreatedPullRequestsMigrationTests {
  @TestMethod
  public keepsEachPullRequestOncePerChatAndPageTiedToItsChat(): void {
    const migration = new CreatedPullRequestsMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);
    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));

    Assert.areEqual("20261212090000_CreatedPullRequests", migration.id);
    Assert.areEqual(1, statements.length);
    Assert.isTrue(statements[0]?.includes("CREATE TABLE \"createdPullRequests\"") ?? false);
    Assert.isTrue(statements[0]?.includes("PRIMARY KEY (\"chatId\", \"url\")") ?? false);
    Assert.isTrue(statements[0]?.includes("REFERENCES \"chats\" (\"id\")") ?? false);
  }
}
