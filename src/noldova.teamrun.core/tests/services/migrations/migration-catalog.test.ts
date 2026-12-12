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
  ListedApprovalsIndexMigration,
  MigrationCatalog,
  NodeTypesMigration,
  OrganizationChatTitlesMigration,
  PlanRepliesIndexMigration,
  OrganizationMessagesDropMigration,
  OrganizationsMigration,
  PlacementNameOrderMigration,
  RemovedApiKeyDigestsMigration,
  ReplyPanelIndexesMigration,
  Resources,
  TeammatePlacementsMigration,
  UniqueIndexNamesMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheRemovedApiKeyDigests(): void {
    Assert.areEqual(44, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), TeammatePlacementsMigration);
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
