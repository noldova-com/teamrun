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

import { FloodedOutput } from "../../fixtures/flooded-output.fixture.js";
import { TestProgram } from "../../fixtures/test-program.fixture.js";

@TestClass
export class ProgramOutputTests {
  private static readonly LENGTH: number = 3_000_000;
  private static readonly WRITES: number = 200;
  private static readonly PIECE_COST: number = 1;

  @TestMethod
  public async readsAllThatAnEndedProgramWroteWhileAProgramItLeftHoldsItsOutput(): Promise<void> {
    const script = ProgramOutputTests.scriptOf("setTimeout(() => undefined, 90000)");
    const program = spawn(process.execPath, ["-e", script], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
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
    const flood = "const { writeSync } = require('node:fs'); process.stdin.resume().once('end', () => { const end = Date.now() + 15000; "
      + "while (Date.now() < end) try { writeSync(1, 'y'.repeat(500)); } catch (error) { if (error.code !== 'EAGAIN') process.exit(); } process.exit(); });";
    const flooded = Promise.withResolvers<undefined>();
    const program = spawn(process.execPath, ["-e", ProgramOutputTests.scriptOf(flood)], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    let output = String.empty;
    program.stdout.setEncoding("utf8").on("data", (text: string) => {
      output += text.replaceAll("y", String.empty);
      if (text.includes("y"))
        flooded.resolve(undefined);
      const start = performance.now();
      while (performance.now() - start < ProgramOutputTests.PIECE_COST);
    });
    ProgramOutput.pace(program.stdout);
    try {
      await once(program, "exit");
      await flooded.promise;

      await ProgramOutput.readRestAsync(program.stdout);

      const [, body, end] = output.split(" ");
      const next = program.stdout.readableEnded ? "ended"
        : await Promise.race([once(program.stdout, "data").then(() => "output"), once(program.stdout, "end").then(() => "end")]);
      Assert.areEqual(JSON.stringify([ProgramOutputTests.LENGTH, "END", "output"]), JSON.stringify([body?.length, end, next]));
    }
    finally {
      program.stdout.destroy();
      program.kill();
    }
  }

  @TestMethod
  public async givesTheEventLoopItsTurnAfterEachPieceOfAFloodAndKeepsTheirOrder(): Promise<void> {
    const flood = new FloodedOutput();
    const turns: number[] = [];
    let output = String.empty;
    flood.setEncoding("utf8").on("data", (text: string) => {
      output += text;
      void setImmediate().then(() => {
        turns.push(flood.pieces);
        if (turns.length === ProgramOutputTests.WRITES)
          flood.end();
      });
    });
    ProgramOutput.pace(flood);

    await once(flood, "end");

    Assert.isTrue(turns.length >= ProgramOutputTests.WRITES && turns.every((t, index) => t <= (index + 1) * 3),
      `${turns.length} turns came in ${flood.pieces} pieces, the first after ${String(turns[0])}.`);
    Assert.areEqual(Array.from({ length: flood.pieces }, (_, index) => `${index} `).join(String.empty), output);
  }

  @TestMethod
  public async runsATimerWhileAFloodGoesOn(): Promise<void> {
    const flood = new FloodedOutput();
    flood.resume();
    ProgramOutput.pace(flood);
    setTimeout(() => flood.end(), 1);

    await once(flood, "end");

    Assert.isTrue(flood.pieces < FloodedOutput.MOST, "The timer ran only once the flood was over.");
  }

  @TestMethod
  public async waitsWithTheNextPieceUntilItsReaderIsReady(): Promise<void> {
    const flood = new FloodedOutput();
    const ready = Promise.withResolvers<void>();
    ProgramOutput.pace(flood, () => ready.promise);
    for (let turn = 0; turn < ProgramOutputTests.WRITES; turn++)
      await setImmediate();
    const before = flood.pieces;
    ready.resolve();
    await setImmediate();
    await setImmediate();
    const after = flood.pieces;
    flood.destroy();

    Assert.isTrue(before <= 2 && after > before, `${before} ${after}`);
  }

  @TestMethod
  public async readsEachOfManySmallPiecesThatWaitedInTheStreamOfAPacedOutput(): Promise<void> {
    const output = new PassThrough();
    let read = String.empty;
    output.setEncoding("utf8").on("data", (text: string) => read += text);
    ProgramOutput.pace(output);
    const pieces = Array.from({ length: Resources.programOutputPasses * 20 }, (_, index) => `${index} `);
    for (const piece of pieces)
      output.write(piece);

    await ProgramOutput.readRestAsync(output);

    Assert.areEqual(pieces.join(String.empty), read);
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

  private static scriptOf(holder: string): string {
    return `const { spawn } = require("node:child_process");
const holder = spawn(process.execPath, ["-e", ${JSON.stringify(holder)}], { detached: true, stdio: ["pipe", "inherit", "ignore"], windowsHide: true });
holder.unref();
holder.stdin.unref();
holder.once("spawn", () => process.stdout.write(holder.pid + " " + "x".repeat(${String(ProgramOutputTests.LENGTH)}) + " END"));`;
  }
}
