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
  FreedOrganizationChatsMigration,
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
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheFreedOrganizationChats(): void {
    Assert.areEqual(69, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), FreedOrganizationChatsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), SpaceMovesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), TeammateIssuesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), OwedComparisonsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), ChatInheritancesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), OrganizationChatRespondersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), NotPutBackMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), WrittenFoldersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), KeptRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-31), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-32), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-33), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-34), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-35), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-36), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-37), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-38), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-39), TeammatePlacementsMigration);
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
