/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PassThrough } from "node:stream";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { StartedProcess } from "@noldova/teamrun.providers";

import { OpenPrograms } from "./open-programs.fixture.js";

@TestClass
export class OpenProgramsTests {
  @TestMethod
  public async namesEachProgramItStillWaitsForAndWhetherItRuns(): Promise<void> {
    const open = new OpenPrograms(20);
    const closed = OpenProgramsTests.started(11);
    const running = OpenProgramsTests.started(12);
    const stopped = OpenProgramsTests.started(13);
    const unstarted = new StartedProcess();
    for (const [program, name] of [[closed, "closed"], [running, "running"], [stopped, "stopped"], [unstarted, "unstarted"]] as const)
      open.add(program, name, ["app-server"]);
    closed.emit("close", 0, null);
    stopped.kill();

    const error = await Assert.throwsAsync(() => open.closedAsync(), Error);

    Assert.areEqual("The clean-up waited 20 ms for programs to close: running app-server (process 12, still running, never stopped); "
      + "stopped app-server (process 13, still running after its stop); unstarted app-server (process undefined, never started)", error.message);
  }

  @TestMethod
  public async saysThatAProgramEndedWhenOnlyItsOutputIsStillOpen(): Promise<void> {
    const open = new OpenPrograms(20);
    const program = OpenProgramsTests.started(14);
    program.stdout.resume();
    open.add(program, "codex", []);
    program.end(1, null);

    const error = await Assert.throwsAsync(() => open.closedAsync(), Error);

    Assert.areEqual("The clean-up waited 20 ms for programs to close: codex (process 14, ended with 1, its output still open)", error.message);
  }

  @TestMethod
  public async namesTheOpenProgramsWhenTheStopsDoNotEndAndPassesOnTheirOwnFailure(): Promise<void> {
    const open = new OpenPrograms(20);
    const failure = new Error("The stop failed");

    const failed = await Assert.throwsAsync(() => open.stoppedAsync(Promise.reject(failure)), Error);
    const idle = await Assert.throwsAsync(() => open.stoppedAsync(Promise.withResolvers<void>().promise), Error);
    open.add(OpenProgramsTests.started(15), "codex", ["app-server"]);
    const held = await Assert.throwsAsync(() => open.stoppedAsync(Promise.withResolvers<void>().promise), Error);

    Assert.isTrue(failure === failed);
    Assert.areEqual("The clean-up's stops didn't end within 20 ms; open programs: none", idle.message);
    Assert.areEqual("The clean-up's stops didn't end within 20 ms; open programs: codex app-server (process 15, still running, never stopped)", held.message);
  }

  @TestMethod
  public async endsOnceEveryProgramHasClosed(): Promise<void> {
    const open = new OpenPrograms();
    const program = OpenProgramsTests.started(16);
    open.add(program, "codex", []);
    const closed = open.closedAsync();
    program.end(0, null);

    await closed;

    Assert.areEqual(3, await open.stoppedAsync(Promise.resolve(3)));
  }

  private static started(processId: number): StartedProcess {
    const program = new StartedProcess();
    program.attachInput(processId, new PassThrough(), () => Promise.resolve());
    return program;
  }
}
