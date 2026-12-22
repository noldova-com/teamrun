/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { MigrationBuilder, SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { InstructionEditsMigration, Resources } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class InstructionEditsMigrationTests {
  private static readonly selectColumns: string = "SELECT name FROM pragma_table_info('instructionEdits') ORDER BY cid";

  @TestMethod
  public addsTheTableOfThePersonsEditsAfterTheListedApprovalsIndex(): void {
    const migration = new InstructionEditsMigration();
    const builder = new MigrationBuilder();
    migration.apply(builder);

    Assert.areEqual("20261213090000_InstructionEdits", migration.id);
    Assert.isTrue(migration.id > Resources.listedApprovalsIndexMigrationId);
    Assert.areEqual(1, builder.toOperations().length);
  }

  @TestMethod
  public async opensADatabaseWithAnEmptyTableKeyedByTheInstruction(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using current = await TestDatabase.migrateAsync(directory.path);
    const connection = current.database.connection;

    const columns = await connection.queryAsync(new SqlQuery(InstructionEditsMigrationTests.selectColumns));
    await connection.executeAsync(new SqlQuery(Resources.upsertInstructionEdit, ["Plan", "A.", "B.", "t1"]));
    await connection.executeAsync(new SqlQuery(Resources.upsertInstructionEdit, ["Plan", "C.", "D.", "t2"]));

    Assert.areEqual("key,text,baseText,editedAt", columns.map(t => t.readString("name")).join(","));
    Assert.areEqual("Plan:C.:D.:t2", (await current.instructionEdits.readAllAsync()).map(t => [t.key, t.text, t.baseText, t.editedAt].join(":")).join(","));
  }
}
