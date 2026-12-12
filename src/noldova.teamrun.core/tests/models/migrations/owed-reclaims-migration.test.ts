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
import { OwedReclaimsMigration, Resources } from "@noldova/teamrun.core";

@TestClass
export class OwedReclaimsMigrationTests {
  @TestMethod
  public createsTheTableOfOwedReclaimWorkKeyedByItsKindWithAGenerationEachOweRaisesAfterTheListedApprovalsIndex(): void {
    const migration = new OwedReclaimsMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);
    const database = new DatabaseSync(":memory:");
    let columns = "";
    let owed = "";
    try {
      for (const operation of builder.toOperations())
        database.exec(operation.render(new SQLiteDialect()));
      for (const work of [Resources.vacuumWork, Resources.mergeWork, Resources.vacuumWork])
        database.prepare(Resources.oweReclaim).run(work);
      database.exec(Resources.oweReclaims);
      database.prepare(Resources.forgetReclaim).run(Resources.mergeWork, 2);
      database.prepare(Resources.forgetReclaim).run(Resources.vacuumWork, 2);
      columns = database.prepare(`SELECT name FROM pragma_table_info('${Resources.owedReclaimsTable}')`).all().map(t => String(t["name"])).join(",");
      owed = database.prepare(Resources.selectOwedReclaims).all().map(t => `${String(t[Resources.workColumn])} ${String(t[Resources.generationColumn])}`).join(",");
    }
    finally {
      database.close();
    }

    Assert.areEqual("20261212105000_OwedReclaims", migration.id);
    Assert.isTrue(migration.id > Resources.listedApprovalsIndexMigrationId);
    Assert.areEqual(`${Resources.workColumn},${Resources.generationColumn}`, columns);
    Assert.areEqual(`${Resources.vacuumWork} 3`, owed);
  }
}
