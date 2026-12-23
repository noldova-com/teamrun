/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";
import type { KeptReply } from "../kept-reply.js";

export class KeptRepliesMigration extends SqlMigration {
  public constructor() {
    super(Resources.keptRepliesMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<KeptReply>(Resources.keptRepliesTable,
      table => {
        table.addColumn(t => t.replyId, Resources.textColumnType);
        table.addColumn(t => t.hop, Resources.integerColumnType);
        table.addColumn(t => t.turns, Resources.integerColumnType);
        table.addColumn(t => t.chain, Resources.textColumnType);
        table.addColumn(t => t.senders, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.replyId));
  }
}
