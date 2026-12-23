/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import { MigrationBuilder } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { KeptRepliesMigration, Resources } from "@noldova/teamrun.core";

@TestClass
export class KeptRepliesMigrationTests {
  @TestMethod
  public createsTheTableOfTheRepliesThatWaitForAnUpdateOneRowForEach(): void {
    const migration = new KeptRepliesMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);
    using database = new DatabaseSync(":memory:");
    for (const operation of builder.toOperations())
      database.exec(operation.render(new SQLiteDialect()));
    database.prepare(Resources.keepReply).run("r1", 0, 1, "r1", "{}");
    database.prepare(Resources.keepReply).run("r1", 2, 3, "r0", "[]");
    database.prepare(Resources.keepReply).run("r2", 0, 1, "r2", "{}");
    database.prepare(Resources.deleteKeptReply).run("r2");

    Assert.areEqual("20261222230000_KeptReplies", migration.id);
    Assert.isTrue(migration.id > Resources.messageContentsMigrationId);
    Assert.areEqual("r1 2 3 r0 []", database.prepare(Resources.selectKeptReplies).all().map(t => Object.values(t).join(" ")).join());
  }
}
