/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";


export class RunOutputsMigration extends SqlMigration {
  public constructor() {
    super(Resources.runOutputsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<{ readonly chatId: string; readonly messageId: string; readonly site: string; readonly block: number; readonly updatedAt: string }>(
      Resources.runOutputsTable,
      table => {
        table.addColumn(t => t.chatId, "TEXT");
        table.addColumn(t => t.messageId, "TEXT");
        table.addColumn(t => t.site, "TEXT");
        table.addColumn(t => t.block, "INTEGER");
        table.addColumn(Resources.jsonColumn, "TEXT");
        table.addColumn(t => t.updatedAt, "TEXT");
      },
      constraints => constraints.addPrimaryKey(t => t.messageId, t => t.site, t => t.block)
        .addForeignKey<{ readonly id: string }>(t => t.chatId, Resources.conversationsTable, t => t.id));
    builder.createIndex<{ readonly chatId: string }>(Resources.runOutputsTable, t => t.chatId);
  }
}
