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
import { ChangeEntity, MigrationCatalog, OrganizationService, PlacementNameOrderMigration, Resources } from "@noldova/teamrun.core";
import { Department, OrganizationParent, TeammatePlacement } from "@noldova/teamrun.protocol";

import { LegacyDatabaseContext } from "../../fixtures/legacy-database-context.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class PlacementNameOrderMigrationTests {
  private static readonly organization: string =
    '{"id":"my-organization","name":"My organization","folder":null,"order":0,"createdAt":"c","updatedAt":"c",'
    + '"nodeTypes":[{"id":"department","name":"Department","icon":null,"color":null,"createdAt":"c","updatedAt":"c"}],"departments":[],"placements":[]}';

  @TestMethod
  public runsTheNumberingStatements(): void {
    const migration = new PlacementNameOrderMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261205130000_PlacementNameOrder", migration.id);
    Assert.areEqual(Resources.numberPlacementsByName.join(";"), builder.toOperations().map(t => t.render(new SQLiteDialect())).join(";"));
  }

  @TestMethod
  public async numbersTheTeammatesUnderEachParentByNameInTheTableAndTheFeedAndLeavesAnEntryUnderAnotherParentAsItIs(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const placed = (teammateId: string, parent: OrganizationParent, order: number): string => JSON.stringify(new TeammatePlacement(teammateId, parent, order).toJson());
    const devops = OrganizationParent.department("devops");
    const seeded: readonly SeededTeammate[] = [new SeededTeammate("t1", "zed", placed("t1", OrganizationParent.person, 0)),
      new SeededTeammate("t2", "Agy", placed("t2", OrganizationParent.person, 1)), new SeededTeammate("t3", "mia", placed("t3", OrganizationParent.person, 2)),
      new SeededTeammate("t4", "Sol", placed("t4", devops, 0)), new SeededTeammate("t5", "builder", placed("t5", devops, 1)),
      new SeededTeammate("t6", "Nova", placed("t6", OrganizationParent.teammate("t4"), 0)), new SeededTeammate("t7", "Free", null)];
    const earlier = placed("t5", OrganizationParent.person, 3);
    {
      const before = MigrationCatalog.all.slice(0, MigrationCatalog.all.findIndex(t => t instanceof PlacementNameOrderMigration));
      await using legacy = await LegacyDatabaseContext.openAsync(directory.path, before);
      const execute = async (statement: string, parameters: readonly string[]): Promise<number> =>
        await legacy.database.connection.executeAsync(new SqlQuery(statement, parameters));
      await execute("INSERT INTO organizations (id, json, createdAt, updatedAt) VALUES ('my-organization', ?, 'c', 'c')", [PlacementNameOrderMigrationTests.organization]);
      await execute("INSERT INTO departments (id, organizationId, parentId, json, createdAt, updatedAt) VALUES ('devops', 'my-organization', NULL, ?, 'c', 'u')",
        [JSON.stringify(new Department("devops", "DevOps", "department", OrganizationParent.person, null, 0, "c", "u").toJson())]);
      for (const teammate of seeded) {
        await execute("INSERT INTO teammates (id, name, json, createdAt, updatedAt) VALUES (?, ?, '{}', 'c', 'u')", [teammate.id, teammate.name]);
        if (!Object.isNull(teammate.placement)) {
          await execute("INSERT INTO teammatePlacements (organizationId, teammateId, json) VALUES ('my-organization', ?, ?)", [teammate.id, teammate.placement]);
          await legacy.database.changeFeed.appendAsync(ChangeEntity.TeammatePlacement, `my-organization/${teammate.id}`, ChangeOperation.Insert,
            teammate.placement);
        }
      }
      await legacy.database.changeFeed.appendAsync(ChangeEntity.TeammatePlacement, "my-organization/t5", ChangeOperation.Update, earlier);
    }
    await using current = await TestDatabase.migrateAsync(directory.path);
    const [organization] = await new OrganizationService(current).listAsync();
    const feed = (await current.database.changeFeed.readAfterAsync(0)).filter(t => t.entity === ChangeEntity.TeammatePlacement);

    Assert.isDefined(organization);
    Assert.areEqual(MigrationCatalog.all.length, (await current.database.getAppliedMigrationsAsync()).length);
    Assert.areEqual("t2:0,t3:1,t1:2,t5:0,t4:1,t6:0", ["t2", "t3", "t1", "t5", "t4", "t6"]
      .map(t => `${t}:${String(organization.placements.find(u => u.teammateId === t)?.order)}`).join(","));
    Assert.areEqual("2,0,1,1,0,0,3", feed.map(t => /"order":(\d+)/u.exec(t.payload)?.[1] ?? "none").join(","));
  }
}

class SeededTeammate {
  public readonly id: string;
  public readonly name: string;
  public readonly placement: string | null;

  public constructor(id: string, name: string, placement: string | null) {
    this.id = id;
    this.name = name;
    this.placement = placement;
  }
}
