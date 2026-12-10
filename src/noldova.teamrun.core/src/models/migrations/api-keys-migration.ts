/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";
import type { StoredApiKey } from "../stored-api-key.js";

export class ApiKeysMigration extends SqlMigration {
  public constructor() {
    super(Resources.apiKeysMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<StoredApiKey>(Resources.apiKeysTable, table => {
      table.addColumn(t => t.id, Resources.textColumnType);
      table.addColumn(Resources.jsonColumn, Resources.textColumnType);
      table.addColumn(t => t.reference, Resources.textColumnType);
      table.addColumn(t => t.createdAt, Resources.textColumnType);
      table.addColumn(t => t.updatedAt, Resources.textColumnType);
    }, constraints => constraints.addPrimaryKey(t => t.id));
  }
}
