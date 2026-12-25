/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";
import type { NotPutBackNotice } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";

export class NotPutBackMigration extends SqlMigration {
  public constructor() {
    super(Resources.notPutBackMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<NotPutBackNotice>(Resources.notPutBackTable, table => {
      table.addColumn(t => t.identity, Resources.textColumnType);
      table.addColumn(t => t.folder, Resources.textColumnType);
      table.addColumn(Resources.jsonColumn, Resources.textColumnType);
      table.addColumn(t => t.version, Resources.textColumnType);
      table.addColumn(Resources.seenPathColumn, Resources.textColumnType);
      table.addColumn(Resources.seenMarkColumn, Resources.textColumnType);
    }, constraints => constraints.addPrimaryKey(t => t.identity, t => t.folder));
  }
}
