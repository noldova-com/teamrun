/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";
import type { ProviderUpdateRecord } from "../provider-update-record.js";

export class ProviderUpdatesMigration extends SqlMigration {
  public constructor() {
    super(Resources.providerUpdatesMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<ProviderUpdateRecord>(Resources.providerUpdatesTable, table => {
      table.addColumn(t => t.kind, Resources.textColumnType);
      table.addColumn(Resources.jsonColumn, Resources.textColumnType);
    }, constraints => constraints.addPrimaryKey(t => t.kind));
  }
}
