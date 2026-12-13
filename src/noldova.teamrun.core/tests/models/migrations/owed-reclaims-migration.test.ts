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
import { MessageTextMigration, OwedReclaimsMigration, Resources } from "@noldova/teamrun.core";

@TestClass
export class OwedReclaimsMigrationTests {
  @TestMethod
  public createsTheTableOfOwedReclaimWorkKeyedByItsKindWithAGenerationEachOweRaisesAfterTheListedApprovalsIndex(): void {
    const migration = new OwedReclaimsMigration();
    const builder = new MigrationBuilder();
    new MessageTextMigration().apply(builder);
    migration.apply(builder);
    const database = new DatabaseSync(":memory:");
    let columns = "";
    let owed = "";
    let indexed = "";
    let position = "";
    try {
      database.exec("CREATE TABLE messages (id TEXT PRIMARY KEY, status TEXT NOT NULL, json TEXT NOT NULL)");
      for (const operation of builder.toOperations())
        database.exec(operation.render(new SQLiteDialect()));
      for (const work of [Resources.vacuumWork, Resources.mergeWork, Resources.vacuumWork])
        database.prepare(Resources.oweReclaim).run(work);
      database.exec(Resources.oweReclaims);
      database.prepare(Resources.oweIndex).get();
      database.prepare(Resources.advanceIndex).run(7);
      position = `${Object.values(database.prepare(Resources.selectOwedIndex).get() ?? {}).join(" ")}`;
      database.prepare(Resources.oweIndex).get();
      position += ` ${Object.values(database.prepare(Resources.selectOwedIndex).get() ?? {}).join(" ")}`;
      database.prepare(Resources.forgetReclaim).run(Resources.indexWork, 2);
      database.prepare(Resources.forgetReclaim).run(Resources.mergeWork, 2);
      database.prepare(Resources.forgetReclaim).run(Resources.vacuumWork, 2);
      columns = database.prepare(`SELECT name FROM pragma_table_info('${Resources.owedReclaimsTable}')`).all().map(t => String(t["name"])).join(",");
      database.exec("INSERT INTO messageText (rowid, text) VALUES (1, 'a stale entry')");
      database.prepare("INSERT INTO messages (id, status, json) VALUES ('m1', 'Completed', ?)").run(JSON.stringify({ details: [{ kind: "Text", text: "Saved" }] }));
      indexed = database.prepare("SELECT rowid, text FROM messageText").all().map(t => `${String(t["rowid"])} ${String(t["text"])}`).join(",");
      owed = database.prepare(Resources.selectOwedReclaims).all().map(t => `${String(t[Resources.workColumn])} ${String(t[Resources.generationColumn])}`).join(",");
    }
    finally {
      database.close();
    }

    Assert.areEqual("20261213100000_OwedReclaims", migration.id);
    Assert.isTrue(migration.id > Resources.listedApprovalsIndexMigrationId);
    Assert.areEqual(`${Resources.workColumn},${Resources.generationColumn},${Resources.positionColumn}`, columns);
    Assert.areEqual("1 7 2 0", position);
    Assert.areEqual(`${Resources.vacuumWork} 3`, owed);
    Assert.areEqual("1 Saved", indexed);
  }
}
