/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";
import type { Chat, CreatedPullRequest } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";

export class CreatedPullRequestsMigration extends SqlMigration {
  public constructor() {
    super(Resources.createdPullRequestsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<CreatedPullRequest>(Resources.createdPullRequestsTable, table => {
      table.addColumn(t => t.chatId, Resources.textColumnType);
      table.addColumn(t => t.url, Resources.textColumnType);
      table.addColumn(Resources.jsonColumn, Resources.textColumnType);
      table.addColumn(t => t.createdAt, Resources.textColumnType);
    }, constraints => constraints.addPrimaryKey(t => t.chatId, t => t.url)
      .addForeignKey<Chat>(t => t.chatId, Resources.chatsTable, t => t.id));
  }
}
