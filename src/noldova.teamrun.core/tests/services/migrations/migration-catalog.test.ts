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
  OwedRemovalsMigration,
  PlacementNameOrderMigration,
  RemovedApiKeyDigestsMigration,
  ReplyPanelIndexesMigration,
  BranchPushesMigration,
  PersonFlagsMigration,
  Resources,
  SessionRemindersMigration,
  TeammatePlacementsMigration,
  UniqueIndexNamesMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheSessionReminders(): void {
    Assert.areEqual(59, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), SessionRemindersMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), OwedRemovalsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-28), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-29), TeammatePlacementsMigration);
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
