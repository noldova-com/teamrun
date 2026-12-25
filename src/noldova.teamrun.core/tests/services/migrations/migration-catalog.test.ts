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
  NotPutBackMigration,
  OrganizationChatRespondersMigration,
  OpenReplyStepsMigration,
  OrganizationChatTitlesMigration,
  PlanRepliesIndexMigration,
  OrganizationMessagesDropMigration,
  OrganizationsMigration,
  OwedReclaimsMigration,
  KeptRepliesMigration,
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
  UniqueIndexNamesMigration,
  WrittenFoldersMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheOrganizationChatsTeammates(): void {
    Assert.areEqual(64, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), OrganizationChatRespondersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), NotPutBackMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), WrittenFoldersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), KeptRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-31), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-32), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-33), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-34), TeammatePlacementsMigration);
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
