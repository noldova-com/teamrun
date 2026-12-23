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
import { StartedProcess } from "@noldova/teamrun.providers";

import { FloodedOutput } from "../../fixtures/flooded-output.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class StartedProcessTests {
  private static readonly WRITES: number = 1000;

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
  public async keepsAFloodInOrderAndTakesNoMoreOfItThanItsReaderDoes(): Promise<void> {
    const started = new StartedProcess();
    const output = new FloodedOutput();
    const errors = new PassThrough();
    started.attach(42, new PassThrough(), output, errors, () => Promise.resolve());
    const turns = started.stdout.writableHighWaterMark + started.stdout.readableHighWaterMark;
    for (let turn = 0; turn < turns; turn++)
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

    Assert.isTrue(untaken < turns / 2, `${untaken} pieces were taken without a reader.`);
    Assert.areEqual(Array.from({ length: output.pieces }, (_, index) => `${index} `).join(""), read);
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
