/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { PassThrough } from "node:stream";
import { setImmediate } from "node:timers/promises";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProgramOutput, Resources } from "@noldova/teamrun.core";

import { TestProgram } from "../../fixtures/test-program.fixture.js";

@TestClass
export class ProgramOutputTests {
  private static readonly LENGTH: number = 3_000_000;
  private static readonly SCRIPT: string = `const { spawn } = require("node:child_process");
const holder = spawn(process.execPath, ["-e", "setTimeout(() => undefined, 90000)"], { detached: true, stdio: ["ignore", "inherit", "ignore"], windowsHide: true });
holder.unref();
holder.once("spawn", () => process.stdout.write(holder.pid + " " + "x".repeat(${String(ProgramOutputTests.LENGTH)}) + " END"));`;
  private static readonly WRITES: number = 200;
  private static readonly NEXT_OUTPUT_LIMIT: number = 5000;

  @TestMethod
  public async readsAllThatAnEndedProgramWroteWhileAProgramItLeftHoldsItsOutput(): Promise<void> {
    const program = spawn(process.execPath, ["-e", ProgramOutputTests.SCRIPT], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    let output = String.empty;
    program.stdout.setEncoding("utf8").on("data", (text: string) => output += text);
    await once(program, "exit");

    await ProgramOutput.readRestAsync(program.stdout);

    const [holder, body, end] = output.split(" ");
    const isHeld = TestProgram.runs(TestProgram.idOf(holder)) && !program.stdout.readableEnded;
    TestProgram.end(TestProgram.idOf(holder));
    program.stdout.destroy();
    Assert.areEqual(JSON.stringify([ProgramOutputTests.LENGTH, "END", true]), JSON.stringify([body?.length, end, isHeld]));
  }

  @TestMethod
  public async readsAllThatAnEndedProgramWroteWhileAProgramItLeftWritesToItsOutputWithoutAPause(): Promise<void> {
    const flood = "const { writeSync } = require('node:fs'); const end = Date.now() + 15000; while (Date.now() < end) try { writeSync(1, 'y'.repeat(500)); } "
      + "catch (error) { if (error.code !== 'EAGAIN') process.exit(); }";
    const script = ProgramOutputTests.SCRIPT.replace("\"setTimeout(() => undefined, 90000)\"", JSON.stringify(flood));
    const program = spawn(process.execPath, ["-e", script], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    let output = String.empty;
    program.stdout.setEncoding("utf8").on("data", (text: string) => output += text.replaceAll("y", String.empty));
    try {
      await once(program, "exit");

      await ProgramOutput.readRestAsync(program.stdout);

      const [, body, end] = output.split(" ");
      await once(program.stdout, "data", { signal: AbortSignal.timeout(ProgramOutputTests.NEXT_OUTPUT_LIMIT) });
      Assert.areEqual(JSON.stringify([ProgramOutputTests.LENGTH, "END"]), JSON.stringify([body?.length, end]));
    }
    finally {
      program.stdout.destroy();
      program.kill();
    }
  }

  @TestMethod
  public async readsTheLastOutputThatWaitedInThePipeWhileItsReaderWasPaused(): Promise<void> {
    const program = spawn(process.execPath, ["-e", "process.stdout.write('first', () => process.stdout.write('x'.repeat(4000) + 'END'))"],
      { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    let output = String.empty;
    program.stdout.setEncoding("utf8").on("data", (text: string) => {
      output += text;
      program.stdout.pause();
    });
    await once(program, "exit");
    program.stdout.removeAllListeners("data").on("data", (text: string) => output += text);

    await ProgramOutput.readRestAsync(program.stdout);

    Assert.areEqual(`first${"x".repeat(4000)}END`, output);
  }

  @TestMethod
  public async stopsReadingAWriterThatWritesInEveryPassOfTheEventLoop(): Promise<void> {
    const output = new PassThrough();
    let isDone = false;
    let passes = 0;
    const writing = (async (): Promise<void> => {
      while (!isDone && passes < ProgramOutputTests.WRITES) {
        output.write("y");
        passes++;
        await setImmediate();
      }
    })();

    await ProgramOutput.readRestAsync(output);
    isDone = true;
    await writing;

    Assert.isTrue(passes >= Resources.programOutputPasses && passes <= Resources.programOutputPasses + 3, String(passes));
  }

  @TestMethod
  public async returnsForAnOutputThatHasEndedOrWasClosed(): Promise<void> {
    const ended = new PassThrough();
    ended.end("last");
    const closed = new PassThrough();
    closed.destroy();

    await ProgramOutput.readRestAsync(ended);
    await ProgramOutput.readRestAsync(closed);

    Assert.areEqual("true true", `${ended.readableEnded} ${closed.destroyed}`);
  }
}
