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
import { OwedRemovalsMigration, Resources } from "@noldova/teamrun.core";

@TestClass
export class OwedRemovalsMigrationTests {
  @TestMethod
  public keepsEachOwedFileOnceByKindAndNameAndForgetsOnlyTheOnesNamed(): void {
    const builder = new MigrationBuilder();
    const migration = new OwedRemovalsMigration();
    migration.apply(builder);
    const database = new DatabaseSync(":memory:");
    let first = "";
    let left = "";
    try {
      for (const operation of builder.toOperations())
        database.exec(operation.render(new SQLiteDialect()));
      database.prepare(Resources.oweRemovals).run("Project", "/work", JSON.stringify(["p1"]));
      database.prepare(Resources.oweRemovals).run("Scratch", null, JSON.stringify(["c2", "c1"]));
      database.prepare(Resources.oweRemovals).run("Scratch", null, JSON.stringify(["c1", "p1"]));
      first = database.prepare(Resources.selectOwedRemovals).all("Scratch").map(t => String(t["name"])).join();
      database.prepare(Resources.settleRemovals).run("Scratch", JSON.stringify(["c1", "p1"]));
      left = ["Scratch", "Project"].flatMap(t => database.prepare(Resources.selectOwedRemovals).all(t)).map(t => `${String(t["name"])} ${String(t["path"])}`).join();
    }
    finally {
      database.close();
    }

    Assert.areEqual("20261222200000_OwedRemovals", migration.id);
    Assert.areEqual("c2,c1,p1", first);
    Assert.areEqual("c2 null,p1 /work", left);
  }
}
