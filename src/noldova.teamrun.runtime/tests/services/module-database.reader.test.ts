/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataException, DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FakeModuleDatabase } from "@noldova/desktop.runtime/testing";
import { ConnectionReader, DatabaseContext } from "@noldova/teamrun.core";
import { ModuleDatabaseProvider, ModuleDatabaseReader, Resources } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class ModuleDatabaseReaderTests {
  @TestMethod
  public async asksTheModulesDatabaseWithTheValuesAndTheSignal(): Promise<void> {
    await using host = ModuleDatabaseReaderTests.open();
    const database = new FakeModuleDatabase();
    database.answer("readAllAsync", () => Promise.resolve([{ word: "seven", size: 2, note: null }]));
    const { signal } = new AbortController();

    const [row] = await new ModuleDatabaseReader(database, new ConnectionReader(host)).readAsync(new SqlQuery("SELECT ? AS word", ["seven"]), signal);

    const [call] = database.callsOf("readAllAsync");
    Assert.areEqual("SELECT ? AS word [\"seven\"]", `${call?.[0]} ${JSON.stringify(call?.[1])}`);
    Assert.areEqual(signal, call?.[2]);
    Assert.areEqual("seven 2 null", `${row?.readString("word")} ${row?.readInteger("size")} ${row?.readNullableString("note")}`);
  }

  @TestMethod
  public async refusesABinaryValue(): Promise<void> {
    await using host = ModuleDatabaseReaderTests.open();
    const database = new FakeModuleDatabase();
    database.answer("readAllAsync", () => Promise.resolve([{ bytes: new Uint8Array(1) }]));

    const refused = await Assert.throwsAsync(() => new ModuleDatabaseReader(database, new ConnectionReader(host)).readAsync(new SqlQuery("SELECT x'00' AS bytes")), DataException);

    Assert.areEqual(Resources.unsupportedValue, refused.message);
  }

  @TestMethod
  public async readsOnTheConnectionWhenTheModulesDatabaseHasNoThread(): Promise<void> {
    using database = new MemoryModuleDatabase();
    await using host = ModuleDatabaseReaderTests.open(database);

    const [row] = await new ModuleDatabaseReader(database, new ConnectionReader(host)).readAsync(new SqlQuery("SELECT ? AS word", ["seven"]));

    Assert.areEqual("seven", row?.readString("word"));
  }

  private static open(database: MemoryModuleDatabase = new MemoryModuleDatabase()): DatabaseContext {
    using folder = new TemporaryDirectory();
    return DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", folder.path)), folder.path);
  }
}
