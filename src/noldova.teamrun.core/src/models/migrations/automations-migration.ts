/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";

export class AutomationsMigration extends SqlMigration {
  public constructor() {
    super(Resources.automationsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<{ readonly id: string; readonly updatedAt: string }>(
      Resources.automationsTable,
      table => {
        table.addColumn(t => t.id, Resources.textColumnType);
        table.addColumn(Resources.jsonColumn, Resources.textColumnType);
        table.addColumn(t => t.updatedAt, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.id));
    builder.createTable<{ readonly id: string; readonly automationId: string; readonly updatedAt: string }>(
      Resources.automationRunsTable,
      table => {
        table.addColumn(t => t.id, Resources.textColumnType);
        table.addColumn(t => t.automationId, Resources.textColumnType);
        table.addColumn(Resources.jsonColumn, Resources.textColumnType);
        table.addColumn(t => t.updatedAt, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.id));
    builder.createIndex<{ readonly automationId: string }>(Resources.automationRunsTable, t => t.automationId);
  }
}
