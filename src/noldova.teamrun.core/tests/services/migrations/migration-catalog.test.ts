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
  CreatedPullRequestsMigration,
  InitialMigration,
  MigrationCatalog,
  NodeTypesMigration,
  OrganizationChatTitlesMigration,
  PlanRepliesIndexMigration,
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
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheCreatedPullRequests(): void {
    Assert.areEqual(42, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), TeammatePlacementsMigration);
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
