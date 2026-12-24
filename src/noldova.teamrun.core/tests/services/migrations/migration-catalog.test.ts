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
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheWrittenFolders(): void {
    Assert.areEqual(62, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), WrittenFoldersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), KeptRepliesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), ProviderUpdatesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-30), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-31), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-32), TeammatePlacementsMigration);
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
