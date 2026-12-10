/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import {
  ApiKeysMigration,
  ClearedPlansMigration,
  InitialMigration,
  MigrationCatalog,
  NodeTypesMigration,
  OrganizationMessagesDropMigration,
  OrganizationsMigration,
  PlacementNameOrderMigration,
  Resources,
  TeammatePlacementsMigration,
  UniqueIndexNamesMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithThePlacementNameOrderThenTheApiKeys(): void {
    Assert.areEqual(38, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), TeammatePlacementsMigration);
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
