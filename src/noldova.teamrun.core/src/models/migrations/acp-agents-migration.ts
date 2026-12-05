/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";

export class AcpAgentsMigration extends SqlMigration {
  public constructor() {
    super(Resources.acpAgentsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<{ readonly kind: string; readonly name: string; readonly createdAt: string; readonly updatedAt: string }>(Resources.acpAgentsTable,
      table => {
        table.addColumn(t => t.kind, Resources.textColumnType);
        table.addColumn(t => t.name, Resources.textColumnType);
        table.addColumn(Resources.jsonColumn, Resources.textColumnType);
        table.addColumn(t => t.createdAt, Resources.textColumnType);
        table.addColumn(t => t.updatedAt, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.kind));
  }
}
