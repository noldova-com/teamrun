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
  MessageContentsMigration,
  MessageFactsMigration,
  MigrationCatalog,
  NodeTypeColorsMigration,
  NodeTypesMigration,
  OpenReplyStepsMigration,
  OrganizationChatTitlesMigration,
  PlanRepliesIndexMigration,
  OrganizationMessagesDropMigration,
  OrganizationsMigration,
  OwedReclaimsMigration,
  OwedRemovalsMigration,
  PlacementNameOrderMigration,
  RemovedApiKeyDigestsMigration,
  ReplyPanelIndexesMigration,
  BranchPushesMigration,
  PersonFlagsMigration,
  Resources,
  SessionRemindersMigration,
  TeammatePlacementsMigration,
  ProviderUpdatesMigration,
  UniqueIndexNamesMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheProviderUpdates(): void {
    Assert.areEqual(60, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), TeammatePlacementsMigration);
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
