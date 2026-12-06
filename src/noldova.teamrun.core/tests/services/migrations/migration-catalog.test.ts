/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClearedPlansMigration, InitialMigration, MigrationCatalog, NodeTypesMigration, OrganizationMessagesDropMigration, OrganizationsMigration, PlacementNameOrderMigration, Resources, TeammatePlacementsMigration, UniqueIndexNamesMigration } from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithThePlacementsTheOrganizationMessagesDropTheOrganizationsTheUniqueIndexNamesTheNodeTypesTheClearedPlansThenThePlacementNameOrder(): void {
    Assert.areEqual(37, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), TeammatePlacementsMigration);
    Assert.isInstanceOf(MigrationCatalog.all[0], InitialMigration);
    Assert.areEqual(Resources.initialMigrationId, MigrationCatalog.all[0]?.id);
  }

  @TestMethod
  public listsTheMigrationsInTheOrderOfTheirIdsSoANewOneNeedsTheHighestId(): void {
    const ids = MigrationCatalog.all.map(t => t.id);
    Assert.areEqual(ids.length, new Set(ids).size);
    Assert.areEqual(ids.join(","), [...ids].sort((a, b) => a.localeCompare(b)).join(","));
  }
}
