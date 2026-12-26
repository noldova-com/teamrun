/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import type { IOwedComparisonRow } from "../../interfaces/i-owed-comparison-row.js";
import { Resources } from "../../resources.js";

export class OwedComparisonsMigration extends SqlMigration {
  public constructor() {
    super(Resources.owedComparisonsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<IOwedComparisonRow>(Resources.owedComparisonsTable,
      table => {
        table.addColumn(t => t.replyId, Resources.textColumnType);
        table.addColumn(t => t.comparison, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.replyId));
  }
}
