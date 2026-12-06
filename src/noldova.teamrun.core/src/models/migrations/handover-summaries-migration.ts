/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";

export class HandoverSummariesMigration extends SqlMigration {
  public constructor() {
    super(Resources.handoverSummariesMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<{ readonly chatId: string; readonly teammateId: string; readonly through: number; readonly text: string }>(
      Resources.handoverSummariesTable,
      table => {
        table.addColumn(t => t.chatId, Resources.textColumnType);
        table.addColumn(t => t.teammateId, Resources.textColumnType);
        table.addColumn(t => t.through, Resources.integerColumnType);
        table.addColumn(t => t.text, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.chatId, t => t.teammateId)
        .addForeignKey<{ readonly id: string }>(t => t.chatId, Resources.conversationsTable, t => t.id));
  }
}
