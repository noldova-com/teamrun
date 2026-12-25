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

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { StartedProcess } from "@noldova/teamrun.providers";

import { CleanUp } from "./clean-up.fixture.js";
import { OpenPrograms } from "./open-programs.fixture.js";
import { TestProgram } from "./test-program.fixture.js";
import { Wait } from "./wait.fixture.js";

@TestClass
export class OpenProgramsTests {
  @TestMethod
  public async namesEachProgramItStillWaitsForAndWhetherItsProcessRuns(): Promise<void> {
    const open = new OpenPrograms(20);
    const closed = OpenProgramsTests.started(process.pid);
    const running = OpenProgramsTests.started(process.pid);
    const stopped = OpenProgramsTests.started(process.pid);
    const killed = OpenProgramsTests.started(process.pid);
    const unstarted = new StartedProcess();
    for (const [program, name] of [[closed, "closed"], [running, "running"], [stopped, "stopped"], [killed, "killed"], [unstarted, "unstarted"]] as const)
      open.add(program, name, ["app-server"]);
    closed.emit("close", 0, null);
    await stopped.stopAsync();
    killed.kill();

    const error = await Assert.throwsAsync(() => open.closedAsync(), Error);

    Assert.areEqual(`The clean-up waited 20 ms for programs to close: running app-server (process ${process.pid} is still running, not asked to stop); `
      + `stopped app-server (process ${process.pid} was asked to stop and hasn't ended); killed app-server (process ${process.pid} was asked to stop `
      + "and hasn't ended); unstarted app-server (no process number, not asked to stop)", error.message);
  }

  @TestMethod
  public async saysThatAProgramEndedWhileAProgramItStartedHoldsItsOutputOpen(): Promise<void> {
    const open = new OpenPrograms(20);
    const script = "const held = require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => undefined, 60000)'], "
      + "{ detached: true, stdio: 'inherit' }); held.unref(); process.stdout.write(String(held.pid)); process.stdin.destroy();";
    const program = spawn(process.execPath, ["-e", script], { windowsHide: true });
    open.add(program, "codex", []);
    const closed = once(program, "close");
    program.stderr.resume();
    const [holder] = await once(program.stdout, "data");
    const processId = Number(program.pid);

    await CleanUp.runAsync(async () => {
      await Wait.reachAsync(() => !Object.isNull(program.exitCode), "The program didn't end.");
      const error = await Assert.throwsAsync(() => open.closedAsync(), Error);
      Assert.areEqual(`The clean-up waited 20 ms for programs to close: codex (process ${processId} ended with 0, its output is still open)`, error.message);
    }, () => TestProgram.end(TestProgram.idOf(String(holder)), "SIGKILL"), () => closed);
  }

  @TestMethod
  public async saysThatAProgramEndedWhenOnlyItsOutputIsStillOpen(): Promise<void> {
    const open = new OpenPrograms(20);
    const program = new StartedProcess();
    const output = new PassThrough();
    program.attach(14, new PassThrough(), output, new PassThrough(), () => Promise.resolve());
    program.stdout.on("data", () => program.stdout.pause());
    open.add(program, "codex", []);
    program.end(1, null);
    output.write("read ");
    output.write("left");

    const error = await Assert.throwsAsync(() => open.closedAsync(), Error);

    Assert.areEqual("The clean-up waited 20 ms for programs to close: codex (process 14 ended with 1, its output is still open)", error.message);
  }

  @TestMethod
  public async namesTheOpenProgramsWhenTheStopsDoNotEndAndPassesOnTheirOwnFailure(): Promise<void> {
    const open = new OpenPrograms(20);
    const failure = new Error("The stop failed");

    const failed = await Assert.throwsAsync(() => open.stoppedAsync(CleanUp.stops([Promise.resolve()], [Promise.reject(failure)])), Error);
    const idle = await Assert.throwsAsync(() => open.stoppedAsync(CleanUp.stops([Promise.withResolvers<void>().promise])), Error);
    open.add(OpenProgramsTests.started(process.pid), "codex", ["app-server"]);
    const held = await Assert.throwsAsync(() => open.stoppedAsync(CleanUp.stops([Promise.withResolvers<void>().promise])), Error);

    Assert.areEqual("The stop of client 1 failed: Error: The stop failed", failed.message);
    Assert.isTrue(failure === failed.cause);
    Assert.areEqual("The stop of adapter 1 didn't end within 20 ms; open programs: none", idle.message);
    Assert.areEqual("The stop of adapter 1 didn't end within 20 ms; open programs: codex app-server "
      + `(process ${process.pid} is still running, not asked to stop)`, held.message);
  }

  @TestMethod
  @TestData(["started 900\r\n", "session 30\r\n"], "\"started 900\\r\\nsession 30\\r\\n\"")
  @TestData([], "nothing")
  public async tellsHowLongAListingIsOpenAndWhatItWroteSoFar(chunks: readonly string[], written: string): Promise<void> {
    const open = new OpenPrograms(20);
    const program = new StartedProcess();
    const output = new PassThrough();
    program.attach(process.pid, new PassThrough(), output, new PassThrough(), () => Promise.resolve());
    open.add(program, "powershell.exe", [], true);
    for (const chunk of chunks) {
      const seen = once(program.stdout, "data");
      output.write(chunk);
      await seen;
    }

    const error = await Assert.throwsAsync(() => open.stoppedAsync(CleanUp.stops([Promise.withResolvers<void>().promise])), Error);

    Assert.areEqual("The stop of adapter 1 didn't end within 20 ms; open programs: powershell.exe "
      + `(process ${process.pid} is still running, not asked to stop, open for # ms, wrote ${written})`, error.message.replace(/open for \d+ ms/u, "open for # ms"));
  }

  @TestMethod
  public async waitsForTheProgramsOnlyShortlyOnceTheStopsRanOutOfTime(): Promise<void> {
    const open = new OpenPrograms(1_500);
    open.add(OpenProgramsTests.started(process.pid), "codex", []);

    await Assert.throwsAsync(() => open.stoppedAsync(CleanUp.stops([Promise.withResolvers<void>().promise])), Error);
    const error = await Assert.throwsAsync(() => open.closedAsync(), Error);

    Assert.areEqual(`The clean-up waited 1000 ms for programs to close: codex (process ${process.pid} is still running, not asked to stop)`, error.message);
  }

  @TestMethod
  public async endsOnceEveryProgramHasClosed(): Promise<void> {
    const open = new OpenPrograms();
    const program = OpenProgramsTests.started(16);
    open.add(program, "codex", []);
    const closed = open.closedAsync();
    program.end(0, null);

    await closed;
    await open.stoppedAsync(CleanUp.stops([Promise.resolve()]));

    Assert.isTrue(program.hasExited);
  }

  private static started(processId: number): StartedProcess {
    const program = new StartedProcess();
    program.attachInput(processId, new PassThrough(), () => Promise.resolve());
    return program;
  }
}
