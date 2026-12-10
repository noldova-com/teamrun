/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DataException, DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { DataDirectory, ModuleDatabase } from "@noldova/desktop.runtime";
import { ConversationsService, DatabaseContext } from "@noldova/teamrun.core";
import { ConversationIdParams } from "@noldova/teamrun.protocol";
import { HostedMigrations, ModuleDatabaseConnection, ModuleDatabaseProvider, Resources } from "@noldova/teamrun.runtime";
import { StressChatSeeder } from "@noldova/teamrun.runtime/development";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingOutput } from "../fixtures/recording-output.fixture.js";
import { SeededChat } from "../fixtures/seeded-chat.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class ModuleDatabaseConnectionTests {
  @TestMethod
  public async writesAndReadsTheModulesDatabaseWithForeignKeysAndSecureDeleteOn(): Promise<void> {
    using database = new MemoryModuleDatabase();
    await using connection = new ModuleDatabaseProvider(database).openConnection(new DataSource("teamrun", "/module"));

    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT, size REAL)"));
    const first = await connection.insertAsync(new SqlQuery("INSERT INTO notes (text, size) VALUES (?, ?)", ["one", 1.5]));
    const second = await connection.insertAsync(new SqlQuery("INSERT INTO notes (text, size) VALUES (?, ?)", [null, 2]));
    const changed = await connection.executeAsync(new SqlQuery("UPDATE notes SET size = size + 1"));
    const rows = await connection.queryAsync(new SqlQuery("SELECT id, text, size FROM notes ORDER BY id"));

    Assert.areEqual(JSON.stringify([Resources.foreignKeysStatement, Resources.secureDeleteStatement]), JSON.stringify(database.statements.slice(0, 2)));
    Assert.isInstanceOf(connection.dialect, SQLiteDialect);
    Assert.areEqual(1, first);
    Assert.areEqual(2, second);
    Assert.areEqual(2, changed);
    Assert.areEqual("one", rows[0]?.readString("text"));
    Assert.areEqual(2.5, rows[0]?.readValue("size"));
    Assert.isNull(rows[1]?.readNullableString("text"));
  }

  @TestMethod
  public async commitsAndRollsBackThroughTheModulesDatabase(): Promise<void> {
    using database = new MemoryModuleDatabase();
    await using connection = new ModuleDatabaseConnection(new DataSource("teamrun", "/module"), database);
    await connection.executeAsync(new SqlQuery("CREATE TABLE notes (id INTEGER PRIMARY KEY)"));

    await connection.runInTransactionAsync(async t => t.insertAsync(new SqlQuery("INSERT INTO notes (id) VALUES (1)")));
    await Assert.throwsAsync(async () => connection.runInTransactionAsync(async t => {
      await t.insertAsync(new SqlQuery("INSERT INTO notes (id) VALUES (2)"));
      throw new Error("The test rolls back.");
    }), Error);
    const rows = await connection.queryAsync(new SqlQuery("SELECT id FROM notes"));

    Assert.areEqual(1, rows.length);
    Assert.areEqual(1, rows[0]?.readInteger("id"));
  }

  @TestMethod
  public async refusesABinaryValueAndAnyWorkOnceClosed(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const connection = new ModuleDatabaseConnection(new DataSource("teamrun", "/module"), database);

    await Assert.throwsAsync(async () => connection.queryAsync(new SqlQuery("SELECT x'00' AS bytes")), DataException);
    await connection.closeAsync();

    Assert.isFalse(connection.isOpen);
    await Assert.throwsAsync(async () => connection.executeAsync(new SqlQuery("SELECT 1")), DataException);
    await Assert.throwsAsync(async () => connection.insertAsync(new SqlQuery("SELECT 1")), DataException);
    await Assert.throwsAsync(async () => connection.queryAsync(new SqlQuery("SELECT 1")), DataException);
  }

  @TestMethod
  public async aChatDeletedThroughTheModulesDatabaseLeavesNoneOfItsTextInTheFileAndGivesItsSpaceBack(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    await new StressChatSeeder(directory, new RecordingOutput()).seedAsync(200);
    const [chat] = (await SeededChat.readAsync(directory)).conversations;
    Assert.isDefined(chat);
    const moduleFolder = directory.locateModuleFolder("teamrun");
    const file = join(moduleFolder, Resources.formatDatabaseFileName("teamrun"));
    const log = new RecordingOutput();
    using database = await ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all, new Date(), new RecordingOutput());
    await using context = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("teamrun", moduleFolder)), moduleFolder, log);
    context.reclaimSpace();
    await context.whenReclaimedAsync();
    const before = statSync(file).size;
    Assert.isTrue(readFileSync(file).includes("TURN-00001"));

    await new ConversationsService(context).deleteAsync(new ConversationIdParams(chat.id));
    await context.whenReclaimedAsync();

    const wal = `${file}-wal`;
    Assert.isFalse(readFileSync(file).includes("TURN-0"));
    Assert.isTrue(!existsSync(wal) || statSync(wal).size === 0);
    Assert.isTrue(statSync(file).size * 2 < before, `${statSync(file).size} of ${before} bytes`);
    Assert.areEqual("", log.text);
  }
}
