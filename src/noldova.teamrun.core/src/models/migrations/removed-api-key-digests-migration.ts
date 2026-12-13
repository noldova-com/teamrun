/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";
import type { RemovedApiKeyDigest } from "../removed-api-key-digest.js";

export class RemovedApiKeyDigestsMigration extends SqlMigration {
  public constructor() {
    super(Resources.removedApiKeyDigestsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<RemovedApiKeyDigest>(Resources.removedApiKeyDigestsTable, table => {
      table.addColumn(t => t.id, Resources.textColumnType);
      table.addColumn(t => t.vendor, Resources.textColumnType);
      table.addColumn(Resources.jsonColumn, Resources.textColumnType);
      table.addColumn(t => t.removedAt, Resources.textColumnType);
    }, constraints => constraints.addPrimaryKey(t => t.id));
  }
}
