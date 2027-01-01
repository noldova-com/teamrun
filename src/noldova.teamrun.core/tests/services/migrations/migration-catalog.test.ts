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
  MessageLightsMigration,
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
  WorkResultsMigration,
  WorksMigration,
  WrittenFoldersMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheMessageLights(): void {
    Assert.areEqual(80, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), MessageLightsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), WorkResultsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), WorksMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), AutomationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), WorkChecksMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), AccountOrdersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), ArchivedChatsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), RefusedWindowsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), HeldRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), IssueDecisionsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), PushTextsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), FreedOrganizationChatsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), SpaceMovesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), TeammateIssuesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), OwedComparisonsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), ChatInheritancesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), OrganizationChatRespondersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), NotPutBackMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), WrittenFoldersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), KeptRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-31), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-32), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-33), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-34), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-35), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-36), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-37), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-38), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-39), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-40), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-41), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-42), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-43), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-44), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-45), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-46), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-47), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-48), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-49), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-50), TeammatePlacementsMigration);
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
