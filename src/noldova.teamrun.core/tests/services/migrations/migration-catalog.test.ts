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
  WrittenFoldersMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheAutomations(): void {
    Assert.areEqual(76, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), AutomationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), AccountOrdersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), ArchivedChatsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), RefusedWindowsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), HeldRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), IssueDecisionsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), PushTextsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), FreedOrganizationChatsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), SpaceMovesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), TeammateIssuesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), OwedComparisonsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), ChatInheritancesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), OrganizationChatRespondersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), NotPutBackMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), WrittenFoldersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), KeptRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-31), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-32), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-33), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-34), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-35), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-36), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-37), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-38), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-39), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-40), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-41), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-42), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-43), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-44), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-45), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-46), TeammatePlacementsMigration);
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
