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
  ChatInheritancesMigration,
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
  NotPutBackMigration,
  OrganizationChatRespondersMigration,
  OpenReplyStepsMigration,
  OrganizationChatTitlesMigration,
  PlanRepliesIndexMigration,
  OrganizationMessagesDropMigration,
  OrganizationsMigration,
  OwedReclaimsMigration,
  KeptRepliesMigration,
  OwedComparisonsMigration,
  OwedRemovalsMigration,
  PlacementNameOrderMigration,
  RemovedApiKeyDigestsMigration,
  ReplyPanelIndexesMigration,
  BranchPushesMigration,
  PersonFlagsMigration,
  Resources,
  SessionRemindersMigration,
  TeammateIssuesMigration,
  TeammatePlacementsMigration,
  ProviderUpdatesMigration,
  UniqueIndexNamesMigration,
  WrittenFoldersMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheTeammatesIssues(): void {
    Assert.areEqual(67, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), TeammateIssuesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), OwedComparisonsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), ChatInheritancesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), OrganizationChatRespondersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), NotPutBackMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), WrittenFoldersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), KeptRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-31), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-32), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-33), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-34), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-35), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-36), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-37), TeammatePlacementsMigration);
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
