/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";
import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";
import type { OpenReplyStep } from "../open-reply-step.js";

export class OpenReplyStepsMigration extends SqlMigration {
  public constructor() {
    super(Resources.openReplyStepsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<OpenReplyStep>(Resources.openReplyStepsTable,
      table => {
        table.addColumn(t => t.messageId, Resources.textColumnType);
        table.addColumn(t => t.position, Resources.integerColumnType);
        table.addColumn(t => t.json, Resources.textColumnType);
        table.addColumn(t => t.updatedAt, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.messageId, t => t.position)
        .addForeignKey<Message>(t => t.messageId, Resources.messagesTable, t => t.id));
  }
}
