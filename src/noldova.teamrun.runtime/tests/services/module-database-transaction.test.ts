/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ModuleDatabaseSession, ModuleDatabaseTransaction } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";

@TestClass
export class ModuleDatabaseTransactionTests {
  @TestMethod
  public async saysOnceAChangeIsCommittedAndNothingForAReadOrARollback(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const session = new ModuleDatabaseSession(database);
    await session.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));
    const said: string[] = [];
    const beginAsync = async (name: string): Promise<ModuleDatabaseTransaction> => {
      await session.executeAsync(new SqlQuery("BEGIN"));
      return new ModuleDatabaseTransaction(session, () => said.push(`${name} after ${database.statements.at(-1)}`));
    };

    const change = await beginAsync("change");
    await change.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (1)"));
    const early = said.length;
    await change.commitAsync();
    const read = await beginAsync("read");
    await read.queryAsync(new SqlQuery("SELECT id FROM notes"));
    await read.commitAsync();
    const undone = await beginAsync("undone");
    await undone.executeAsync(new SqlQuery("INSERT INTO notes (id) VALUES (2)"));
    await undone.rollbackAsync();

    Assert.areEqual(0, early);
    Assert.areEqual("change after COMMIT", said.join());
  }
}
