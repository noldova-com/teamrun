/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";
import type { StoredInstructionEdit } from "../stored-instruction-edit.js";

export class InstructionEditsMigration extends SqlMigration {
  public constructor() {
    super(Resources.instructionEditsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<StoredInstructionEdit>(Resources.instructionEditsTable, table => {
      table.addColumn(t => t.key, Resources.textColumnType);
      table.addColumn(t => t.text, Resources.textColumnType);
      table.addColumn(t => t.baseText, Resources.textColumnType);
      table.addColumn(t => t.editedAt, Resources.textColumnType);
    }, constraints => constraints.addPrimaryKey(t => t.key));
  }
}
