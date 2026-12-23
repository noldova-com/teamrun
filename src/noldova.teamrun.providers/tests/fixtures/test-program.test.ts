/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";

import { TemporaryDirectory } from "./temporary-directory.fixture.js";
import { TestProgram } from "./test-program.fixture.js";

@TestClass
export class TestProgramTests {
  @TestMethod
  @TestData("")
  @TestData("0")
  @TestData("1")
  @TestData("-7")
  @TestData("7.5")
  @TestData("undefined")
  public refusesAFileThatHoldsNoIdOfAProgram(text: string): void {
    using directory = new TemporaryDirectory();
    writeFileSync(directory.resolve("id"), `${text}\n`);

    Assert.throws(() => TestProgram.readIds(directory.resolve("id")), RangeError);
  }

  @TestMethod
  public readsAnIdOnceItsLineIsWrittenWhole(): void {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("id");
    const read = [TestProgram.readIds(path)];
    for (const text of ["", "41", "4172\n", "4172\n53"]) {
      writeFileSync(path, text);
      read.push(TestProgram.readIds(path));
    }

    Assert.areEqual(JSON.stringify([[], [], [], [4172], [4172]]), JSON.stringify(read));
  }

  @TestMethod
  @TestData(0)
  @TestData(1)
  @TestData(-7)
  @TestData(Number.NaN)
  public asksForNoSignalToANumberThatIsNoProgramsId(processId: number): void {
    const asked: number[] = [];
    const kill = process.kill;
    process.kill = id => {
      asked.push(id);
      return true;
    };
    try {
      Assert.throws(() => TestProgram.end(processId), RangeError);
      Assert.throws(() => TestProgram.runs(processId), RangeError);
    }
    finally {
      process.kill = kill;
    }

    Assert.areEqual(0, asked.length);
  }

  @TestMethod
  public async endsTheProgramWhoseIdItIsGiven(): Promise<void> {
    const program = spawn(process.execPath, ["-e", "setTimeout(() => undefined, 60000)"], { stdio: "ignore", windowsHide: true });
    await once(program, "spawn");
    const ended = once(program, "exit");
    const processId = TestProgram.idOf(String(program.pid));
    const wasRunning = TestProgram.runs(processId);

    const wasEnded = TestProgram.end(processId);
    await ended;

    Assert.isTrue(wasRunning && wasEnded && !TestProgram.runs(processId));
    Assert.isFalse(TestProgram.end(processId));
  }
}
