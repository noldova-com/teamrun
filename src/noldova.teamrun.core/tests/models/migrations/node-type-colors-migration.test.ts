/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChangeOperation } from "@noldova/context.data";
import { MigrationBuilder, SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChangeEntity, MigrationCatalog, NodeTypeColorsMigration, OrganizationService, Resources } from "@noldova/teamrun.core";
import { Department, NodeType, Organization, OrganizationParent } from "@noldova/teamrun.protocol";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class NodeTypeColorsMigrationTests {
  @TestMethod
  public runsTheNodeTypeColorStatementsAfterTheListedApprovalsIndex(): void {
    const migration = new NodeTypeColorsMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261212220000_NodeTypeColors", migration.id);
    Assert.isTrue(migration.id > Resources.listedApprovalsIndexMigrationId);
    Assert.areEqual(Resources.addNodeTypeColors.join(";"), builder.toOperations().map(t => t.render(new SQLiteDialect())).join(";"));
  }

  @TestMethod
  public async givesEachTypeWithNoColorAFreePaletteColorInTypeOrderThenTheRestOfThePaletteAndKeepsSetColors(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const mixed = NodeTypeColorsMigrationTests.organization("mixed", 0, [
      NodeTypeColorsMigrationTests.type("a", null), NodeTypeColorsMigrationTests.type("b", "blue"),
      NodeTypeColorsMigrationTests.type("c", null), NodeTypeColorsMigrationTests.type("d", "#123456")]);
    const many = NodeTypeColorsMigrationTests.organization("many", 1, Array.from({ length: 10 }, (_, i) => NodeTypeColorsMigrationTests.type(`t${i}`, null)));
    const colored = NodeTypeColorsMigrationTests.organization("colored", 2, [NodeTypeColorsMigrationTests.type("e", "red")]);
    const bare = NodeTypeColorsMigrationTests.organization("bare", 3, []);
    const art = JSON.stringify(new Department("d1", "Art", "a", OrganizationParent.person, null, 0, "c", "u").toJson());
    {
      const before = MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof NodeTypeColorsMigration));
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path, before);
      for (const organization of [mixed, many, colored, bare]) {
        const json = JSON.stringify(organization.toJson());
        await legacy.database.connection.executeAsync(new SqlQuery("INSERT INTO organizations (id, json, createdAt, updatedAt) VALUES (?, ?, 'c', 'u')",
          [organization.id, json]));
        await legacy.database.changeFeed.appendAsync(ChangeEntity.Organization, organization.id, ChangeOperation.Insert, json);
      }
      await legacy.database.connection.executeAsync(new SqlQuery(
        "INSERT INTO departments (id, organizationId, parentId, json, createdAt, updatedAt) VALUES ('d1', 'mixed', NULL, ?, 'c', 'u')", [art]));
      await legacy.database.changeFeed.appendAsync(ChangeEntity.Department, "d1", ChangeOperation.Insert, art);
    }
    await using current = await TestDatabase.migrateAsync(directory.path);
    const organizations = await new OrganizationService(current).listAsync();
    const changes = (await current.database.changeFeed.readAfterAsync(0))
      .filter(t => t.entity === ChangeEntity.Organization || t.entity === ChangeEntity.Department);
    const colorsOf = (organization: Organization): string => organization.nodeTypes.map(t => `${t.id}:${String(t.color)}`).join(",");
    const recolored = (organization: Organization, colors: readonly string[]): string => JSON.stringify(new Organization(organization.id, organization.name,
      null, organization.order, "c", "u", organization.nodeTypes.map((t, i) => NodeTypeColorsMigrationTests.type(t.id, colors[i] ?? "")), [], []).toJson());
    const palette = ["blue", "teal", "green", "amber", "orange", "red", "magenta", "purple", "blue", "teal"];

    Assert.areEqual(MigrationCatalog.all.length, (await current.database.getAppliedMigrationsAsync()).length);
    Assert.areEqual("a:teal,b:blue,c:green,d:#123456|t0:blue,t1:teal,t2:green,t3:amber,t4:orange,t5:red,t6:magenta,t7:purple,t8:blue,t9:teal|e:red|",
      ["mixed", "many", "colored", "bare"].map(id => organizations.find(t => t.id === id)).map(t => Object.isUndefined(t) ? "?" : colorsOf(t)).join("|"));
    Assert.areEqual([
      recolored(mixed, ["teal", "blue", "green", "#123456"]),
      recolored(many, palette),
      JSON.stringify(colored.toJson()),
      JSON.stringify(bare.toJson()),
      art].join("|"), changes.map(t => t.payload).join("|"));
  }

  private static type(id: string, color: string | null): NodeType {
    return new NodeType(id, id.toUpperCase(), null, color, "c", "u");
  }

  private static organization(id: string, order: number, types: readonly NodeType[]): Organization {
    return new Organization(id, id, null, order, "c", "u", types, [], []);
  }
}
