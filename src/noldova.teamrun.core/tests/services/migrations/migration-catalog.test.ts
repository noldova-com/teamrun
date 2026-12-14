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
  ClosedReplyIndexesMigration,
  CoalescedChangesMigration,
  CreatedPullRequestsMigration,
  HistoryIndexesMigration,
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
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheClosedReplyIndexes(): void {
    Assert.areEqual(50, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), ClosedReplyIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), TeammatePlacementsMigration);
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
