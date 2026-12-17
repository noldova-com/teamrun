/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";

export class DraftWritesMigration extends SqlMigration {
  public constructor() {
    super(Resources.draftWritesMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<{ readonly chatId: string; readonly windowKey: string }>(Resources.draftWritesTable,
      table => {
        table.addColumn(t => t.chatId, Resources.textColumnType);
        table.addColumn(t => t.windowKey, Resources.textColumnType);
        table.addColumn(Resources.jsonColumn, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.chatId, t => t.windowKey)
        .addForeignKey<{ readonly id: string }>(t => t.chatId, Resources.chatsTable, t => t.id));
  }
}
