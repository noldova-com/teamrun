/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import {
  AccountOrdersMigration,
  ApiKeysMigration,
  ArchivedChatsMigration,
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
  PushTextsMigration,
  HeldRepliesMigration,
  IssueDecisionsMigration,
  AutomationsMigration,
  RefusedWindowsMigration,
  SpaceMovesMigration,
  TeammateIssuesMigration,
  TeammatePlacementsMigration,
  ProviderUpdatesMigration,
  UniqueIndexNamesMigration,
  WorkChecksMigration,
  WorksMigration,
  WrittenFoldersMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheWorks(): void {
    Assert.areEqual(78, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), WorksMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), AutomationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), WorkChecksMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), AccountOrdersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), ArchivedChatsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), RefusedWindowsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), HeldRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), IssueDecisionsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), PushTextsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), FreedOrganizationChatsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), SpaceMovesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), TeammateIssuesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), OwedComparisonsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), ChatInheritancesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), OrganizationChatRespondersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), NotPutBackMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), WrittenFoldersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), KeptRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-31), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-32), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-33), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-34), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-35), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-36), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-37), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-38), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-39), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-40), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-41), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-42), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-43), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-44), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-45), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-46), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-47), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-48), TeammatePlacementsMigration);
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
