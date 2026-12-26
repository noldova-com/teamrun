/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { PassThrough, Writable } from "node:stream";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { LeftWork } from "@noldova/teamrun.core";
import { StartedProcess } from "@noldova/teamrun.providers";

import { FloodedOutput } from "../../fixtures/flooded-output.fixture.js";
import { PipeDouble } from "../../fixtures/pipe-double.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class StartedProcessTests {
  private static readonly WRITES: number = 1000;
  private static readonly PIECE_LENGTH: number = 1000;
  private static readonly TURNS: number = 100;

  @TestMethod
  public async passesInputAndOutputThroughOnceAttachedAndClosesAfterTheEnd(): Promise<void> {
    const started = new StartedProcess();
    const input = new PassThrough();
    const output = new PassThrough();
    const events: string[] = [];
    started.on("spawn", () => events.push("spawn"));
    started.on("exit", (code: number | null, signal: string | null) => events.push(`exit ${code} ${signal}`));
    let read = "";
    started.stdout.setEncoding("utf8");
    started.stdout.on("data", (chunk: string) => read += chunk);
    started.stdin.write("before start");

    started.attach(42, input, output, new PassThrough(), () => Promise.resolve());
    input.setEncoding("utf8");
    const [written] = await once(input, "data");
    output.end("answer");
    await once(started.stdout, "end");
    const closed = once(started, "close");
    started.end(0, null);
    const [code, signal] = await closed;

    Assert.areEqual("before start", written);
    Assert.areEqual("answer", read);
    Assert.areEqual("spawn,exit 0 null", events.join(","));
    Assert.areEqual(0, code);
    Assert.isNull(signal);
    Assert.areEqual(42, started.pid);
    Assert.areEqual(0, started.exitCode);
    Assert.isNull(started.signalCode);
    Assert.isTrue(started.hasExited);
    Assert.isTrue(started.stdin.destroyed);
  }

  @TestMethod
  public async closesWithAllThatItWroteWhileAnotherProgramHoldsItsOutputAndGoesOnTakingWhatThatOneWrites(): Promise<void> {
    const started = new StartedProcess();
    const output = new PassThrough();
    const errors = new PassThrough();
    started.attach(42, new PassThrough(), output, errors, () => Promise.resolve());
    let read = 0;
    let isWhole = false;
    started.stdout.on("data", (chunk: Buffer) => {
      read += chunk.length;
      isWhole = chunk.toString().endsWith("END");
    });
    started.stderr.resume();
    output.write("x".repeat(100_000));
    const readBefore = read;

    const closed = once(started, "close");
    started.end(1, null);
    for (let index = 1; index < 50; index++)
      output.write("x".repeat(100_000));
    output.write("END");
    const [code] = await closed;
    const isHeld = !output.readableEnded && !errors.readableEnded;
    if (!output.write("y".repeat(1_000_000)))
      await once(output, "drain");

    Assert.areEqual(JSON.stringify([1, 100_000, 5_000_003, true, true]), JSON.stringify([code, readBefore, read, isWhole, isHeld]));
  }

  @TestMethod
  @TestData("stdout")
  @TestData("stderr")
  public async closesWithItsLastOutputWhileAnotherProgramWritesToItInEveryPassOfTheEventLoop(held: string): Promise<void> {
    const started = new StartedProcess();
    const pipes = { stdout: new PassThrough(), stderr: new PassThrough() };
    const pipe = held === "stdout" ? pipes.stdout : pipes.stderr;
    started.attach(42, new PassThrough(), pipes.stdout, pipes.stderr, () => Promise.resolve());
    let read = "";
    for (const stream of [started.stdout, started.stderr])
      stream.on("data", (chunk: Buffer) => read += chunk.toString());
    let isClosed = false;
    let written = 0;
    const write = (): void => {
      pipe.write("y");
      written++;
      if (!isClosed && written < StartedProcessTests.WRITES)
        setImmediate(write);
    };

    const closed = once(started, "close").then(() => { isClosed = true; });
    pipe.write("END");
    started.end(0, null);
    write();
    await closed;
    const writtenAtClose = written;
    Assert.isTrue(writtenAtClose < StartedProcessTests.WRITES, "The output was read until the other program stopped writing.");
    await Wait.until(() => written > writtenAtClose, "The other program could not write on.");

    Assert.isTrue(read.startsWith("END") && started.isOutputHeld);
  }

  @TestMethod
  @TestData(false, 0)
  @TestData(true, 1)
  public async letsTheProcessEndWhileAnotherProgramHoldsItsOutput(isHeld: boolean, releases: number): Promise<void> {
    const started = new StartedProcess();
    const errors = new PipeDouble();
    started.attach(42, new PassThrough(), new PassThrough().end(), errors, () => Promise.resolve());
    started.stdout.resume();
    started.stderr.resume();
    if (!isHeld)
      errors.push(null);

    const closed = once(started, "close");
    started.end(0, null);
    await closed;

    Assert.areEqual(isHeld, started.isOutputHeld);
    Assert.areEqual(releases, errors.releases);
  }

  @TestMethod
  public async passesOnWhatIsWrittenAfterItsCloseAndTellsWhatItLeft(): Promise<void> {
    const started = new StartedProcess();
    const output = new PassThrough();
    const left = new LeftWork(Promise.resolve(true), () => Promise.resolve([]), () => undefined);
    const read: string[] = [];
    started.attach(42, new PassThrough(), output, new PassThrough(), () => Promise.resolve());
    const closed = once(started, "close");
    started.end(0, null, Promise.resolve(left));
    await closed;

    started.onLateOutput(t => read.push(t));
    const early = read.length;
    output.write("first");
    await Wait.until(() => read.length === 1, "The late output wasn't passed on.");

    Assert.areEqual(0, early);
    Assert.areEqual("first", read.join());
    Assert.areEqual(left, await started.left);
  }

  @TestMethod
  public async keepsWhatIsWrittenAfterItsCloseUntilItsReaderComes(): Promise<void> {
    const started = new StartedProcess();
    const output = new PassThrough();
    const read: string[] = [];
    started.attach(42, new PassThrough(), output, new PassThrough(), () => Promise.resolve());
    const closed = once(started, "close");
    started.end(0, null);
    await closed;
    const taken = once(output, "data");
    output.write("kept");
    await taken;

    started.onLateOutput(t => read.push(t));

    Assert.areEqual("kept", read.join());
    Assert.isNull(await started.left);
  }

  @TestMethod
  public async leavesNothingWhenItCouldNotStart(): Promise<void> {
    const started = new StartedProcess();
    started.on("error", () => undefined);

    started.fail(new Error("gone"));

    Assert.isNull(await started.left);
  }

  @TestMethod
  public async keepsAFloodInOrderAndTakesNoMoreOfItThanItsReaderDoes(): Promise<void> {
    const started = new StartedProcess();
    const output = new FloodedOutput(StartedProcessTests.PIECE_LENGTH);
    const errors = new PassThrough();
    started.attach(42, new PassThrough(), output, errors, () => Promise.resolve());
    await Wait.until(() => started.stdout.writableNeedDrain, "The output's buffers didn't fill.");
    const full = output.pieces;
    for (let turn = 0; turn < StartedProcessTests.TURNS; turn++)
      await new Promise(resolve => setImmediate(resolve));
    const untaken = output.pieces;
    let read = "";
    started.stdout.on("data", (chunk: Buffer) => read += chunk.toString());
    await Wait.until(() => output.pieces > untaken, "The output was not read on.");
    output.end();
    errors.end();
    await once(output, "end");

    const closed = once(started, "close");
    started.end(0, null);
    await closed;

    Assert.isTrue(untaken - full <= 1, `${untaken - full} pieces were taken without a reader once the buffers were full.`);
    Assert.areEqual(Array.from({ length: output.pieces }, (_, index) => output.textOf(index)).join(""), read);
  }

  @TestMethod
  public async givesTheRestOfALineAndOfAnErrorBeforeItsExitWhenItEndsInTheSameTurn(): Promise<void> {
    const started = new StartedProcess();
    const output = new PassThrough();
    const errors = new PassThrough();
    started.attach(42, new PassThrough(), output, errors, () => Promise.resolve());
    const read = { stdout: "", stderr: "" };
    started.stdout.on("data", (chunk: Buffer) => read.stdout += chunk.toString());
    started.stderr.on("data", (chunk: Buffer) => read.stderr += chunk.toString());
    const atExit = once(started, "exit").then(() => JSON.stringify(read));

    output.write("{\"answer\":");
    output.write("42}\n");
    errors.write("the last ");
    errors.write("error\n");
    started.end(1, null);
    const hasExited = started.hasExited;

    Assert.areEqual(JSON.stringify({ stdout: "{\"answer\":42}\n", stderr: "the last error\n" }), await atExit);
    Assert.isTrue(hasExited);
  }

  @TestMethod
  @TestData("stdout")
  @TestData("stderr")
  public async keepsTheTailForAPausedReaderAndNothingAnotherProgramWritesAfterTheClose(held: string): Promise<void> {
    const started = new StartedProcess();
    const pipes = { stdout: new PassThrough(), stderr: new PassThrough() };
    const pipe = held === "stdout" ? pipes.stdout : pipes.stderr;
    started.attach(42, new PassThrough(), pipes.stdout, pipes.stderr, () => Promise.resolve());
    const stream = held === "stdout" ? started.stdout : started.stderr;
    let read = "";
    stream.on("data", (chunk: Buffer) => read += chunk.toString());
    stream.once("data", () => stream.pause());
    const closed = once(started, "close");

    pipe.write("first ");
    const isPaused = stream.isPaused();
    pipe.write("tail");
    started.end(0, null);
    await closed;
    const readAtClose = read;
    const isEnded = stream.writableEnded;
    pipe.write(" later");
    const ended = once(stream, "end");
    stream.resume();

    Assert.areEqual(JSON.stringify([true, "first ", true]), JSON.stringify([isPaused, readAtClose, isEnded]));
    await ended;
    Assert.areEqual("first tail", read);
  }

  @TestMethod
  public async exitsWhileAReaderPausesAndClosesOnceItHasReadOn(): Promise<void> {
    const started = new StartedProcess();
    const output = new PassThrough();
    started.attach(42, new PassThrough(), output, new PassThrough(), () => Promise.resolve());
    const events: string[] = [];
    started.stdout.on("data", (chunk: Buffer) => {
      events.push(chunk.toString());
      started.stdout.pause();
    });
    started.on("exit", () => events.push("exit"));
    started.on("close", () => events.push("close"));
    const exited = once(started, "exit");
    const closed = once(started, "close");

    started.stdout.resume();
    started.end(0, null);
    output.write("one ");
    output.write("two");
    await exited;
    await new Promise(resolve => setImmediate(resolve));
    events.push("read on");
    started.stdout.on("pause", () => setImmediate(() => started.stdout.resume()));
    started.stdout.resume();
    await closed;

    Assert.areEqual("one ,exit,read on,two,close", events.join(","));
  }

  @TestMethod
  public async exitsAndClosesWhenItsReaderDestroyedAnOutput(): Promise<void> {
    const started = new StartedProcess();
    const output = new PassThrough();
    started.attach(42, new PassThrough(), output, new PassThrough(), () => Promise.resolve());
    const events: string[] = [];
    started.on("exit", () => events.push("exit"));
    const closed = once(started, "close");
    started.stdout.resume();
    output.write("unread");
    started.stdout.destroy();

    started.end(0, null);
    await closed;

    Assert.areEqual("exit", events.join(","));
  }

  @TestMethod
  public async closesOnceTheReaderHasTakenOutputThatHadEndedBefore(): Promise<void> {
    const started = new StartedProcess();
    const output = new PassThrough();
    const errors = new PassThrough();
    started.attach(42, new PassThrough(), output, errors, () => Promise.resolve());
    let read = "";
    started.stdout.on("data", (chunk: Buffer) => read += chunk.toString());
    started.stderr.resume();
    output.end("last");
    errors.end();
    await once(output, "end");

    const closed = once(started, "close");
    started.end(0, null);
    await closed;

    Assert.areEqual("last", read);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async closesOnlyOnceTheStopAskedForBeforeTheEndHasFinished(fails: boolean): Promise<void> {
    const started = new StartedProcess();
    const stopping = Promise.withResolvers<void>();
    started.attach(42, new PassThrough(), new PassThrough(), new PassThrough(), () => stopping.promise);
    let isClosed = false;
    const closed = once(started, "close").then(() => { isClosed = true; });

    started.kill();
    started.end(1, null);
    await new Promise(resolve => setImmediate(resolve));
    const wasClosedEarly = isClosed;
    if (fails)
      stopping.reject(new Error("taskkill failed"));
    else
      stopping.resolve();
    await closed;

    Assert.areEqual(JSON.stringify([false, true]), JSON.stringify([wasClosedEarly, isClosed]));
  }

  @TestMethod
  public async closesOnlyOnceEachOfTwoStopsAskedForBeforeTheEndHasFinished(): Promise<void> {
    const started = new StartedProcess();
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<void>();
    const stops = [first, second];
    started.attach(42, new PassThrough(), new PassThrough(), new PassThrough(), () => stops.shift()?.promise ?? Promise.resolve());
    let isClosed = false;
    const closed = once(started, "close").then(() => { isClosed = true; });

    started.kill();
    started.kill();
    started.end(1, null);
    second.resolve();
    await new Promise(resolve => setImmediate(resolve));
    const wasClosedEarly = isClosed;
    first.resolve();
    await closed;

    Assert.areEqual(JSON.stringify([0, false, true]), JSON.stringify([stops.length, wasClosedEarly, isClosed]));
  }

  @TestMethod
  public async stopsOnceStartedWhenAskedBeforeAndNotAgainAfterTheEnd(): Promise<void> {
    const started = new StartedProcess();
    let stops = 0;
    const stopped = started.stopAsync();

    started.attach(7, new PassThrough(), new PassThrough(), new PassThrough(), () => {
      stops++;
      return Promise.resolve();
    });
    await stopped;
    const stopsBeforeKill = stops;
    const killed = started.kill("SIGKILL");
    started.end(null, "SIGTERM");
    await started.stopAsync();

    Assert.areEqual(1, stopsBeforeKill);
    Assert.isTrue(killed);
    Assert.isTrue(started.killed);
    Assert.areEqual(2, stops);
    Assert.isNull(started.exitCode);
    Assert.areEqual("SIGTERM", started.signalCode);
  }

  @TestMethod
  public async passesAFailedStopToItsWaiterAndKillIgnoresIt(): Promise<void> {
    const started = new StartedProcess();
    const stopped = started.stopAsync();

    started.attach(7, new PassThrough(), new PassThrough(), new PassThrough(), () => Promise.reject(new Error("The fixture cannot stop.")));

    await Assert.throwsAsync(() => stopped, Error);
    Assert.isTrue(started.kill());
    await new Promise(resolve => setImmediate(resolve));
    Assert.isFalse(started.hasExited);
  }

  @TestMethod
  public async reportsAStartThatFailedEndsAWaitingStopAndClosesWithItsOutputEnded(): Promise<void> {
    const started = new StartedProcess();
    const errors: string[] = [];
    started.on("error", (error: Error) => errors.push(error.message));
    const stopped = started.stopAsync();
    started.stdout.resume();

    started.fail(new Error("not found"));
    await stopped;
    started.fail(new Error("again"));
    const closed = once(started, "close");
    started.end(-2, null);
    await closed;

    Assert.areEqual("not found,again", errors.join(","));
    Assert.isUndefined(started.pid);
    Assert.areEqual(-2, started.exitCode);
  }

  @TestMethod
  public async knowsWhenItEndedBeforeItsLastOutputIsReadAndItsExitIsTold(): Promise<void> {
    const started = new StartedProcess();
    started.attach(42, new PassThrough(), new PassThrough(), new PassThrough(), () => Promise.resolve());
    const exited = once(started, "exit");
    const running = started.endedAt;
    const before = Date.now();

    started.end(0, null);
    const endedAt = started.endedAt;
    const after = Date.now();
    let now = after;
    while (now === after)
      now = Date.now();
    await exited;

    Assert.isNull(running);
    Assert.isNotNull(endedAt);
    Assert.isTrue(before <= endedAt && endedAt <= after);
    Assert.areEqual(endedAt, started.endedAt);
  }

  @TestMethod
  public async hasEndedAfterAStartThatFailedAndEndedWithoutAnExitCodeSoAStopAfterItReturns(): Promise<void> {
    const started = new StartedProcess();
    const events: string[] = [];
    const closed = Promise.withResolvers<void>();
    started.on("error", (error: Error) => events.push(`error ${error.message}`));
    started.on("close", (code: number | null, signal: string | null) => {
      events.push(`close ${code} ${signal}`);
      closed.resolve();
    });

    started.fail(new Error("refused"));
    started.end(null, null);
    await closed.promise;

    Assert.areEqual("error refused,close null null", events.join(","));
    Assert.isTrue(started.hasExited);
    await started.stopAsync();
  }

  @TestMethod
  public async destroysItsInputWithTheErrorOfTheProgramsInput(): Promise<void> {
    const started = new StartedProcess();
    const input = new PassThrough();
    started.attach(1, input, new PassThrough(), new PassThrough(), () => Promise.resolve());
    const failed = once(started.stdin, "error");

    input.emit("error", new Error("The fixture input closed."));
    const [error] = await failed;

    Assert.areEqual("The fixture input closed.", (error as Error).message);
    Assert.isTrue(started.stdin.destroyed);
  }

  @TestMethod
  public async outlivesAWriteThatTheProgramsClosedInputRefusesWhenNoConsumerListensForItsError(): Promise<void> {
    const started = new StartedProcess();
    const input = new Writable({ write: (_chunk, _encoding, callback) => callback(Object.assign(new Error("write EPIPE"), { code: "EPIPE" })) });
    started.attach(1, input, new PassThrough(), new PassThrough(), () => Promise.resolve());
    const closed = new Promise(resolve => started.stdin.once("close", resolve));

    started.stdin.write("ping\n");
    await closed;

    Assert.isTrue(started.stdin.destroyed);
    Assert.areEqual("write EPIPE", started.stdin.errored?.message);
  }
}
