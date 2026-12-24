/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { LoggedSave, SaveStep } from "@noldova/teamrun.runtime";

@TestClass
export class LoggedSaveTests {
  @TestMethod
  @TestData("UPDATE messages SET json = ? WHERE id = 'from Ann'", "UPDATE messages")
  @TestData("  INSERT OR IGNORE INTO chats (title) VALUES (?)", "INSERT chats")
  @TestData("SELECT count(*) AS count FROM owedReclaims WHERE work = 'x'", "SELECT owedReclaims")
  @TestData("DELETE FROM drafts", "DELETE drafts")
  @TestData("VACUUM INTO '/Users/ann/copy'", "VACUUM")
  @TestData("COMMIT", "a change")
  public namesOnlyTheVerbAndTheTableOfTheStatementItRanLast(statement: string, expected: string): void {
    const save = new LoggedSave(0);
    const unnamed = save.name;

    save.run(statement);

    Assert.areEqual(["a change", expected].join(), [unnamed, save.name].join());
  }

  @TestMethod
  public keepsTheNameOfItsLastChangeThroughLaterReadsAndTheEndOfItsTransaction(): void {
    const save = new LoggedSave(0);
    const names: string[] = [];

    for (const statement of ["BEGIN IMMEDIATE", "SELECT id FROM chats", "INSERT INTO teammates (id) VALUES (?)", "UPDATE chats SET title = ?",
      "SELECT id FROM messages", "COMMIT"]) {
      save.run(statement);
      names.push(save.name);
    }

    Assert.areEqual(["a change", "SELECT chats", "INSERT teammates", "UPDATE chats", "UPDATE chats", "UPDATE chats"].join(), names.join());
  }

  @TestMethod
  public measuresItselfAndItsStepsAndKeepsTheLongestStepItLeft(): void {
    const save = new LoggedSave(100);

    save.enter(SaveStep.Write, 150);
    save.enter(SaveStep.Flush, 170);

    Assert.areEqual([SaveStep.Flush, SaveStep.Turn, 50, 200, 130].join(),
      [save.step, save.longestStep, save.longestMilliseconds, save.measure(300), save.measureStep(300)].join());
  }
}
