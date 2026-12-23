/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";
import type { Chat, PersonFlag } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";

export class PersonFlagsMigration extends SqlMigration {
  public constructor() {
    super(Resources.personFlagsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<PersonFlag>(Resources.personFlagsTable, table => {
      table.addColumn(t => t.id, Resources.textColumnType);
      table.addColumn(t => t.chatId, Resources.textColumnType);
      table.addColumn(t => t.messageId, Resources.textColumnType);
      table.addColumn(Resources.jsonColumn, Resources.textColumnType);
    }, constraints => constraints.addPrimaryKey(t => t.id).addForeignKey<Chat>(t => t.chatId, Resources.chatsTable, t => t.id));
  }
}
