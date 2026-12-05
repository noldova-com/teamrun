/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";
import type { Chat } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import type { ClearedPlan } from "../cleared-plan.js";

export class ClearedPlansMigration extends SqlMigration {
  public constructor() {
    super(Resources.clearedPlansMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<ClearedPlan>(Resources.clearedPlansTable,
      table => {
        table.addColumn(t => t.messageId, Resources.textColumnType);
        table.addColumn(t => t.chatId, Resources.textColumnType);
        table.addColumn(t => t.planSequence, Resources.integerColumnType);
        table.addColumn(t => t.clearedAt, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.messageId)
        .addForeignKey<Chat>(t => t.chatId, Resources.conversationsTable, t => t.id));
    builder.createIndex<ClearedPlan>(Resources.clearedPlansTable, t => t.chatId);
  }
}
