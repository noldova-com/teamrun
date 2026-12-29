/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";

export class HeldRepliesMigration extends SqlMigration {
  public constructor() {
    super(Resources.heldRepliesMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    for (const statement of Resources.moveHeldReplies)
      builder.executeSql(statement);
  }
}
