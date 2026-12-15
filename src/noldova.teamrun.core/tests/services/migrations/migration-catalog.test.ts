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
  HistoryIndexesMigration,
  InitialMigration,
  InstructionEditsMigration,
  ListedApprovalsIndexMigration,
  MessageChangeIdsMigration,
  MigrationCatalog,
  NodeTypeColorsMigration,
  NodeTypesMigration,
  OpenReplyStepsMigration,
  OrganizationChatTitlesMigration,
  PlanRepliesIndexMigration,
  OrganizationMessagesDropMigration,
  OrganizationsMigration,
  OwedReclaimsMigration,
  PlacementNameOrderMigration,
  RemovedApiKeyDigestsMigration,
  ReplyPanelIndexesMigration,
  BranchPushesMigration,
  PersonFlagsMigration,
  Resources,
  TeammatePlacementsMigration,
  UniqueIndexNamesMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheMessageChangeIds(): void {
    Assert.areEqual(53, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), TeammatePlacementsMigration);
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
