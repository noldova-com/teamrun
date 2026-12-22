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
  PlacementNameOrderMigration,
  RemovedApiKeyDigestsMigration,
  ReplyPanelIndexesMigration,
  BranchPushesMigration,
  PersonFlagsMigration,
  Resources,
  TeammatePlacementsMigration,
  UniqueIndexNamesMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheMessageContents(): void {
    Assert.areEqual(57, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), MessageContentsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), MessageFactsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), LimitPoolsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), DraftWritesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), BranchPushesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), PersonFlagsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-22), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-23), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-24), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-25), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-26), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-27), TeammatePlacementsMigration);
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
