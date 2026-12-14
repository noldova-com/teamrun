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
  HistoryIndexesMigration,
  InitialMigration,
  InstructionEditsMigration,
  ListedApprovalsIndexMigration,
  MessageChangeIdsMigration,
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
  Resources,
  TeammatePlacementsMigration,
  UniqueIndexNamesMigration
} from "@noldova/teamrun.core";

@TestClass
export class MigrationCatalogTests {
  @TestMethod
  public startsWithTheInitialSchemaAndEndsWithTheNewestMigrationsUpToTheMessageChangeIds(): void {
    Assert.areEqual(51, MigrationCatalog.all.length);
    Assert.isInstanceOf(MigrationCatalog.all.at(-1), MessageChangeIdsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-2), OpenReplyStepsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-3), HistoryIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-4), CoalescedChangesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-5), OwedReclaimsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-6), InstructionEditsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-7), NodeTypeColorsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-8), RemovedApiKeyDigestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-9), ListedApprovalsIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-10), CreatedPullRequestsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-11), PlanRepliesIndexMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-12), OrganizationChatTitlesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-13), ReplyPanelIndexesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-14), ApiKeysMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-15), PlacementNameOrderMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-16), ClearedPlansMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-17), NodeTypesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-18), UniqueIndexNamesMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-19), OrganizationsMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-20), OrganizationMessagesDropMigration);
    Assert.isInstanceOf(MigrationCatalog.all.at(-21), TeammatePlacementsMigration);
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
