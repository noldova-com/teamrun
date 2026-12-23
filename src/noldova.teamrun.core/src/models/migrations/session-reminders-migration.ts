/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";

export class SessionRemindersMigration extends SqlMigration {
  public constructor() {
    super(Resources.sessionRemindersMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<{ readonly id: string; readonly chatId: string; readonly teammateId: string; readonly updatedAt: string }>(
      Resources.sessionRemindersTable,
      table => {
        table.addColumn(t => t.id, Resources.textColumnType);
        table.addColumn(t => t.chatId, Resources.textColumnType);
        table.addColumn(t => t.teammateId, Resources.textColumnType).makeNullable();
        table.addColumn(Resources.jsonColumn, Resources.textColumnType);
        table.addColumn(t => t.updatedAt, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.id)
        .addForeignKey<{ readonly id: string }>(t => t.chatId, Resources.chatsTable, t => t.id));
    builder.createIndex<{ readonly chatId: string }>(Resources.sessionRemindersTable, t => t.chatId);
  }
}
