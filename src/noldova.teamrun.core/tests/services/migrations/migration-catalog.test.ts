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
  DraftWritesMigration,
  HistoryIndexesMigration,
  InitialMigration,
  InstructionEditsMigration,
  LimitPoolsMigration,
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
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheLimitPools(): void {
    Assert.areEqual(55, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), TeammatePlacementsMigration);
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
