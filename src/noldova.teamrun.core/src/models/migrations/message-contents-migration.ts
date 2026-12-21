/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";

export class MessageContentsMigration extends SqlMigration {
  public constructor() {
    super(Resources.messageContentsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.executeSql(Resources.createMessageContents);
    builder.executeSql(Resources.createMessageContentUses);
    builder.executeSql(Resources.createMessageContentUsesIndex);
    builder.executeSql(Resources.createDeletedMessageContentUses);
    builder.executeSql(Resources.createUnusedMessageContents);
    builder.executeSql(Resources.addStoredLength);
    for (const statement of Resources.replaceMessageTextUpdate)
      builder.executeSql(statement);
    builder.executeSql(Resources.oweCompaction);
  }
}
