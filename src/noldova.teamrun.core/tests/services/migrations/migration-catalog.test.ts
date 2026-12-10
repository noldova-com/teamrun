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
  ReplyPanelIndexesMigration,
  Resources,
  TeammatePlacementsMigration,
  UniqueIndexNamesMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithThePlacementNameOrderThenTheApiKeysThenTheReplyPanelIndexes(): void {
    Assert.areEqual(39, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), TeammatePlacementsMigration);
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
