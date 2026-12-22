/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type DatabaseContext, MigrationCatalog } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "./temporary-data-directory.fixture.js";
import { TestDatabase } from "./test-database.fixture.js";

@TestClass
export class TestDatabaseTests {
  private static readonly SETTINGS: readonly string[] = ["application_id", "auto_vacuum", "encoding", "foreign_keys", "journal_mode", "page_size", "secure_delete", "synchronous",
    "user_version"];
  private static readonly SYNCHRONOUS_NORMAL: number = 1;
  private static readonly SYNCHRONOUS_FULL: number = 2;

  @TestMethod
  public async opensTheDataDirectorysDatabaseMigratedWithoutWaitingOnTheDiskAtEachCommit(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openAsync(directory.path);

    const rows = await context.database.connection.queryAsync(new SqlQuery("PRAGMA synchronous"));

    Assert.areEqual(TestDatabaseTests.SYNCHRONOUS_NORMAL, rows[0]?.readInteger("synchronous"));
    Assert.areEqual(join(directory.path, TestDatabase.FILE_NAME), context.database.connection.dataSource.location);
    Assert.areEqual(MigrationCatalog.all.map(t => t.id).join(","), (await context.database.getAppliedMigrationsAsync()).join(","));
  }

  @TestMethod
  public async opensAMigratedCopyThatWaitsOnTheDiskAtEachCommitWhenAsked(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openFlushedAsync(directory.path);

    const rows = await context.database.connection.queryAsync(new SqlQuery("PRAGMA synchronous"));

    Assert.areEqual(TestDatabaseTests.SYNCHRONOUS_FULL, rows[0]?.readInteger("synchronous"));
    Assert.areEqual(MigrationCatalog.all.map(t => t.id).join(","), (await context.database.getAppliedMigrationsAsync()).join(","));
  }

  @TestMethod
  public async opensACopyThatIsTheSameAsADatabaseItsMigrationsCreate(): Promise<void> {
    using copied = new TemporaryDataDirectory();
    using created = new TemporaryDataDirectory();
    await using copy = await TestDatabase.openAsync(copied.path);
    await using fresh = await TestDatabase.migrateAsync(created.path);

    Assert.areEqual(await TestDatabaseTests.describeAsync(fresh), await TestDatabaseTests.describeAsync(copy));
  }

  @TestMethod
  public async givesEachTestACopyOfItsOwnAndOpensAnExistingFileAsItIs(): Promise<void> {
    using first = new TemporaryDataDirectory();
    using second = new TemporaryDataDirectory();
    {
      await using context = await TestDatabase.openAsync(first.path);
      await context.database.connection.executeAsync(new SqlQuery("CREATE TABLE mine (name TEXT)"));
    }
    await using reopened = await TestDatabase.openAsync(first.path);
    await using other = await TestDatabase.openAsync(second.path);

    Assert.isTrue((await TestDatabaseTests.describeAsync(reopened)).includes("CREATE TABLE mine"));
    Assert.isFalse((await TestDatabaseTests.describeAsync(other)).includes("CREATE TABLE mine"));
  }

  @TestMethod
  public async opensAMigratedDatabaseInMemoryThatWritesNoFile(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await TestDatabase.openAsync(directory.path, null, TestDatabase.IN_MEMORY);

    Assert.areEqual(MigrationCatalog.all.map(t => t.id).join(","), (await context.database.getAppliedMigrationsAsync()).join(","));
    Assert.isFalse(existsSync(join(directory.path, TestDatabase.FILE_NAME)));
  }

  private static async describeAsync(context: DatabaseContext): Promise<string> {
    const connection = context.database.connection;
    const lines: string[] = [];
    for (const name of TestDatabaseTests.SETTINGS)
      lines.push(...(await connection.queryAsync(new SqlQuery(`SELECT '${name} ' || ${name} AS line FROM pragma_${name}`))).map(t => t.readString("line")));
    lines.push(...(await connection.queryAsync(new SqlQuery("SELECT type || ' ' || name || ' ' || COALESCE(sql, '') AS line FROM sqlite_schema ORDER BY type, name")))
      .map(t => t.readString("line")));
    for (const table of await connection.queryAsync(new SqlQuery("SELECT name FROM pragma_table_list WHERE schema = 'main' AND type IN ('table', 'virtual') ORDER BY name"))) {
      const name = table.readString("name");
      const [rows] = await connection.queryAsync(new SqlQuery(`SELECT COUNT(*) AS total FROM "${name}"`));
      lines.push(`${name} holds ${rows?.readInteger("total") ?? -1}`);
    }
    lines.push(...await context.database.getAppliedMigrationsAsync());
    return lines.join("\n");
  }
}
