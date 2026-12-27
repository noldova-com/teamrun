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
  SpaceMovesMigration,
  TeammateIssuesMigration,
  TeammatePlacementsMigration,
  ProviderUpdatesMigration,
  UniqueIndexNamesMigration,
  WrittenFoldersMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheSpaceMoves(): void {
    Assert.areEqual(68, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), SpaceMovesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), TeammateIssuesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), OwedComparisonsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), ChatInheritancesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), OrganizationChatRespondersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), NotPutBackMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), WrittenFoldersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), KeptRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-31), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-32), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-33), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-34), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-35), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-36), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-37), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-38), TeammatePlacementsMigration);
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
