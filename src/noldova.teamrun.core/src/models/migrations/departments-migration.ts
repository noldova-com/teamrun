/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";
import type { Department, DepartmentMember, Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";

export class DepartmentsMigration extends SqlMigration {
  public constructor() {
    super(Resources.departmentsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.createTable<Department>(Resources.departmentsTable,
      table => {
        table.addColumn(t => t.id, "TEXT");
        table.addColumn(t => t.parentId, "TEXT").makeNullable();
        table.addColumn(Resources.jsonColumn, "TEXT");
        table.addColumn(t => t.createdAt, "TEXT");
        table.addColumn(t => t.updatedAt, "TEXT");
      },
      constraints => constraints.addPrimaryKey(t => t.id)
        .addForeignKey<Department>(t => t.parentId, Resources.departmentsTable, t => t.id));
    builder.createIndex<Department>(Resources.departmentsTable, t => t.parentId);
    builder.createTable<DepartmentMember>(Resources.departmentMembersTable,
      table => {
        table.addColumn(t => t.teammateId, "TEXT");
        table.addColumn(t => t.departmentId, "TEXT");
      },
      constraints => constraints.addPrimaryKey(t => t.teammateId)
        .addForeignKey<Teammate>(t => t.teammateId, Resources.teammatesTable, t => t.id)
        .addForeignKey<Department>(t => t.departmentId, Resources.departmentsTable, t => t.id));
    builder.createIndex<DepartmentMember>(Resources.departmentMembersTable, t => t.departmentId);
  }
}
