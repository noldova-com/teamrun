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
  IssueDecisionsMigration,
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
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheOrdersOfAccounts(): void {
    Assert.areEqual(72, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), AccountOrdersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), IssueDecisionsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), PushTextsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), FreedOrganizationChatsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), SpaceMovesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), TeammateIssuesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), OwedComparisonsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), ChatInheritancesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), OrganizationChatRespondersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), NotPutBackMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), WrittenFoldersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), KeptRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-31), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-32), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-33), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-34), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-35), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-36), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-37), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-38), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-39), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-40), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-41), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-42), TeammatePlacementsMigration);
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
