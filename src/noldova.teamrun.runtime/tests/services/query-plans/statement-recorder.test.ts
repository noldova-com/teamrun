/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { StatementRecorder } from "@noldova/teamrun.runtime/development";

import { MemoryModuleDatabase } from "../../fixtures/memory-module-database.fixture.js";

@TestClass
export class StatementRecorderTests {
  @TestMethod
  public async recordsEachStatementOnceWithTheStepThatFirstRanItAndAnswersAsTheDatabaseDoes(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const recorder = new StatementRecorder(database);
    const insert = "INSERT INTO notes (text) VALUES (?)";

    recorder.startPath("Writing");
    recorder.run("CREATE TABLE notes (text TEXT NOT NULL)");
    const changes = recorder.transaction(() => Number(recorder.run(insert, "first").changes) + Number(recorder.run(insert, "second").changes));
    recorder.startPath("Reading");
    const first = recorder.read("SELECT text FROM notes ORDER BY text LIMIT 1");
    const all = recorder.readAll("SELECT text FROM notes WHERE text <> ?", "first");
    recorder.run(insert, "third");
    await recorder.reclaimSpaceAsync();

    Assert.areEqual(2, changes);
    Assert.areEqual("first", String(first?.["text"]));
    Assert.areEqual("second", all.map(t => String(t["text"])).join());
    Assert.areEqual(["Writing: CREATE TABLE notes (text TEXT NOT NULL)", `Writing: ${insert}`, "Reading: SELECT text FROM notes ORDER BY text LIMIT 1",
      "Reading: SELECT text FROM notes WHERE text <> ?"].join("\n"), recorder.statements.map(t => `${t.path}: ${t.text}`).join("\n"));
  }
}
