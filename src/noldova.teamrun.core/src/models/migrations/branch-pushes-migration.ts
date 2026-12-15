/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";
import type { Chat, TeammatePullRequest } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import type { BranchPush } from "../branch-push.js";

export class BranchPushesMigration extends SqlMigration {
  public constructor() {
    super(Resources.branchPushesMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<BranchPush>(Resources.branchPushesTable, table => {
      table.addColumn(t => t.id, Resources.textColumnType);
      table.addColumn(t => t.chatId, Resources.textColumnType).makeNullable();
      table.addColumn(t => t.teammateId, Resources.textColumnType).makeNullable();
      table.addColumn(t => t.host, Resources.textColumnType);
      table.addColumn(t => t.path, Resources.textColumnType);
      table.addColumn(t => t.branch, Resources.textColumnType);
      table.addColumn(t => t.commitId, Resources.textColumnType);
      table.addColumn(t => t.gitFolder, Resources.textColumnType);
      table.addColumn(t => t.folder, Resources.textColumnType);
      table.addColumn(t => t.pushedAt, Resources.textColumnType);
      table.addColumn(t => t.isHome, Resources.integerColumnType);
      table.addColumn(t => t.isStart, Resources.integerColumnType);
      table.addColumn(Resources.isSharedColumn, Resources.integerColumnType);
    }, constraints => constraints.addPrimaryKey(t => t.id).addForeignKey<Chat>(t => t.chatId, Resources.chatsTable, t => t.id));
    builder.createTable<TeammatePullRequest>(Resources.teammatePullRequestsTable, table => {
      table.addColumn(t => t.teammateId, Resources.textColumnType);
      table.addColumn(t => t.url, Resources.textColumnType);
      table.addColumn(Resources.jsonColumn, Resources.textColumnType);
      table.addColumn(t => t.createdAt, Resources.textColumnType);
      table.addColumn(Resources.isMatchedColumn, Resources.integerColumnType);
    }, constraints => constraints.addPrimaryKey(t => t.teammateId, t => t.url));
    builder.createTable(Resources.earlierPushesTable, table => {
      table.addColumn(Resources.positionColumn, Resources.textColumnType);
    }, constraints => constraints.addPrimaryKey(Resources.positionColumn));
    builder.createTable(Resources.owedPushesTable, table => {
      table.addColumn(Resources.messageIdColumn, Resources.textColumnType);
    }, constraints => constraints.addPrimaryKey(Resources.messageIdColumn));
    for (const statement of Resources.createBranchPushes)
      builder.executeSql(statement);
  }
}
