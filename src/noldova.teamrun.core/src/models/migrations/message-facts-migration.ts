/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";
import type { MessageFacts } from "../message-facts.js";

export class MessageFactsMigration extends SqlMigration {
  public constructor() {
    super(Resources.messageFactsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<MessageFacts>(Resources.messageFactsTable, table => {
      table.addColumn(t => t.messageId, Resources.textColumnType);
      table.addColumn(t => t.chatId, Resources.textColumnType);
      table.addColumn(t => t.sequence, Resources.integerColumnType);
      table.addColumn(t => t.teammateId, Resources.textColumnType).makeNullable();
      table.addColumn(t => t.endedAt, Resources.textColumnType).makeNullable();
      table.addColumn(t => t.isFinished, Resources.integerColumnType);
      table.addColumn(t => t.hasUsage, Resources.integerColumnType);
      table.addColumn(t => t.hasAttachments, Resources.integerColumnType);
      table.addColumn(t => t.hasPlan, Resources.integerColumnType);
      table.addColumn(t => t.hasSubAgent, Resources.integerColumnType);
      table.addColumn(t => t.hasRunningSubAgent, Resources.integerColumnType);
      table.addColumn(t => t.hasWrites, Resources.integerColumnType);
    }, constraints => constraints.addPrimaryKey(t => t.messageId));
    builder.executeSql(Resources.joinAllOpenReplySteps);
    builder.executeSql(Resources.fillMessageFacts);
    for (const statement of Resources.replaceMessageIndexes)
      builder.executeSql(statement);
  }
}
