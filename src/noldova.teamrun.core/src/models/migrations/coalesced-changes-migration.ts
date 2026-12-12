/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";

export class CoalescedChangesMigration extends SqlMigration {
  public constructor() {
    super(Resources.coalescedChangesMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.executeSql(Resources.fastSecureDelete);
    builder.executeSql(Resources.deleteSupersededChangeUpdates);
    builder.executeSql(Resources.oweVacuum);
    builder.executeSql(Resources.fullSecureDelete);
    builder.executeSql(Resources.createChangeUpdatesCoalesce);
  }
}
