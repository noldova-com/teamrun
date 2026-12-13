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
  CoalescedChangesMigration,
  CreatedPullRequestsMigration,
  InitialMigration,
  InstructionEditsMigration,
  ListedApprovalsIndexMigration,
  MigrationCatalog,
  NodeTypeColorsMigration,
  NodeTypesMigration,
  OrganizationChatTitlesMigration,
  PlanRepliesIndexMigration,
  OrganizationMessagesDropMigration,
  OrganizationsMigration,
  OwedReclaimsMigration,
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
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheCoalescedChanges(): void {
    Assert.areEqual(48, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), TeammatePlacementsMigration);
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
