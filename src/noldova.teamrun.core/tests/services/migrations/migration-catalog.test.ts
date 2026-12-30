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
  WrittenFoldersMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheAutomations(): void {
    Assert.areEqual(77, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), AutomationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), WorkChecksMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), AccountOrdersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), ArchivedChatsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), RefusedWindowsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), HeldRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), IssueDecisionsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), PushTextsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), FreedOrganizationChatsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), SpaceMovesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), TeammateIssuesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), OwedComparisonsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), ChatInheritancesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), OrganizationChatRespondersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), NotPutBackMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), WrittenFoldersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), KeptRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-31), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-32), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-33), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-34), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-35), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-36), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-37), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-38), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-39), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-40), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-41), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-42), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-43), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-44), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-45), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-46), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-47), TeammatePlacementsMigration);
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
