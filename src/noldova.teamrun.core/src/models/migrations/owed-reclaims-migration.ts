/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";

export class OwedReclaimsMigration extends SqlMigration {
  public constructor() {
    super(Resources.owedReclaimsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable(Resources.owedReclaimsTable, table => {
      table.addColumn(Resources.workColumn, Resources.textColumnType);
      table.addColumn(Resources.generationColumn, Resources.integerColumnType);
      table.addColumn(Resources.positionColumn, Resources.integerColumnType).hasDefaultValue(0);
    }, constraints => constraints.addPrimaryKey(Resources.workColumn));
    for (const statement of Resources.replaceMessageTextInsert)
      builder.executeSql(statement);
  }
}
