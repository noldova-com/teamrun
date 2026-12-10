/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DataSource } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { ModuleDatabaseConnection, ModuleDatabaseProvider, Resources } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";

@TestClass
export class ModuleDatabaseProviderTests {
  @TestMethod
  public async opensAConnectionToTheModulesDatabaseForTheDataSource(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const provider = new ModuleDatabaseProvider(database);

    await using connection = provider.openConnection(new DataSource("teamrun", "/module"));
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));
    await connection.insertAsync(new SqlQuery("INSERT INTO notes (id) VALUES (7)"));
    const rows = await connection.queryAsync(new SqlQuery("SELECT id FROM notes"));

    Assert.isInstanceOf(connection, ModuleDatabaseConnection);
    Assert.areEqual(JSON.stringify([Resources.foreignKeysStatement, Resources.secureDeleteStatement]), JSON.stringify(database.statements.slice(0, 2)));
    Assert.areEqual(7, rows[0]?.readInteger("id"));
  }

  @TestMethod
  public async opensASeparateConnectionEachTime(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const provider = new ModuleDatabaseProvider(database);

    await using first = provider.openConnection(new DataSource("teamrun", "/module"));
    await using second = provider.openConnection(new DataSource("teamrun", "/module"));

    Assert.areNotEqual(first, second);
    Assert.isTrue(first.isOpen);
    Assert.isTrue(second.isOpen);
  }
}
