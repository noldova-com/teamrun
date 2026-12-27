/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { NodeProcessStarter, ProcessCommand, ProcessTerminator } from "@noldova/teamrun.providers";

import { ProgramRecorder } from "./program-recorder.fixture.js";

@TestClass
export class ProgramRecorderTests {
  private static readonly MISSING: string = "The step did not come.";

  @TestMethod
  public async failsAWaitAtOnceWhenAProgramEndsWithAnErrorWithoutBeingAskedTo(): Promise<void> {
    const programs = new ProgramRecorder();
    const command = new ProcessCommand(process.execPath, ["-e", "console.error('no room'); process.exitCode = 3"]);
    ProgramRecorderTests.start(programs, command);

    const error = await Assert.throwsAsync(() => programs.untilAsync(() => false, ProgramRecorderTests.MISSING), Error);

    Assert.areEqual(`${ProgramRecorderTests.MISSING} ${[command.executable, ...command.arguments].join(" ")}: The program ended first, with exit code 3. Its errors: no room`, error.message);
    await programs.closedAsync();
  }

  @TestMethod
  public async failsAWaitAtOnceWhenAProgramCannotStart(): Promise<void> {
    const programs = new ProgramRecorder();
    const started = ProgramRecorderTests.start(programs, new ProcessCommand("teamrun-missing-program", []));
    started.on("error", () => undefined);

    const error = await Assert.throwsAsync(() => programs.untilAsync(() => false, ProgramRecorderTests.MISSING), Error);

    Assert.isTrue(error.message.startsWith(`${ProgramRecorderTests.MISSING} teamrun-missing-program: The program could not start: `), error.message);
  }

  @TestMethod
  public async failsAWaitForOneProgramAtOnceWhenItEndsWellBeforeTheStep(): Promise<void> {
    const programs = new ProgramRecorder();
    const command = new ProcessCommand(process.execPath, ["-e", ""]);
    ProgramRecorderTests.start(programs, command);

    const error = await Assert.throwsAsync(() => programs.untilFromOneAsync(() => false, ProgramRecorderTests.MISSING), Error);

    Assert.areEqual(`${ProgramRecorderTests.MISSING} ${[command.executable, ...command.arguments].join(" ")}: The program ended first, with exit code 0. It wrote no errors.`, error.message);
    await programs.closedAsync();
  }

  @TestMethod
  public async goesOnWaitingAfterAProgramThatEndedWellAndOneThatWasAskedToStop(): Promise<void> {
    const programs = new ProgramRecorder();
    ProgramRecorderTests.start(programs, new ProcessCommand(process.execPath, ["-e", ""]));
    const stopped = ProgramRecorderTests.start(programs, new ProcessCommand(process.execPath, ["-e", "setInterval(() => undefined, 1000)"]));
    await programs.untilAsync(() => programs.started.length === 2, "The programs did not start.");
    await stopped.stopAsync();
    let asked = 0;

    await programs.untilAsync(() => programs.ended.length === 2 && ++asked === 3, ProgramRecorderTests.MISSING);

    Assert.areEqual(3, asked);
    await programs.closedAsync();
  }

  @TestMethod
  public async tellsAStartedProgramThatHasExitedFromOneThatStillRuns(): Promise<void> {
    const programs = new ProgramRecorder();
    const stopped = ProgramRecorderTests.start(programs, new ProcessCommand(process.execPath, ["-e", "setInterval(() => undefined, 1000)"]));
    await programs.untilAsync(() => programs.started.length === 1, "The program did not start.");
    const before = programs.started.map(t => t.hasExited);

    await stopped.stopAsync();

    Assert.areEqual("false,true", [...before, ...programs.started.map(t => t.hasExited)].join(","));
    await programs.closedAsync();
  }

  @TestMethod
  public async namesAWaitThatTheEndOfAFailedRunCutsOffAndHowEachProgramEnded(): Promise<void> {
    const url = new URL("./program-recorder.fixture.js", import.meta.url).href;
    const script = `import { setImmediate } from "node:timers/promises";
      import { NodeProcessStarter, ProcessCommand, ProcessTerminator } from "@noldova/teamrun.providers";
      import { ProgramRecorder } from ${JSON.stringify(url)};
      const programs = new ProgramRecorder();
      const starter = programs.wrap(new NodeProcessStarter(new ProcessTerminator(process.platform)));
      starter.start(new ProcessCommand(process.execPath, ["-e", "console.error('no room'); process.exitCode = 3"]), process.env, null);
      starter.start(new ProcessCommand(process.execPath, ["-e", ""]), process.env, null);
      await programs.endedAt(2);
      await setImmediate();
      void programs.reachAsync(() => false, "The step did not come.");
      process.exit(1);`;
    const run = spawn(process.execPath, ["--input-type=module", "-e", script], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    let errors = String.empty;
    run.stderr.setEncoding("utf8").on("data", (text: string) => errors += text);

    const [code] = await once(run, "close");

    Assert.areEqual(1, code);
    Assert.areEqual(`A test still waited: ${ProgramRecorderTests.MISSING} ${process.execPath} -e console.error('no room'); process.exitCode = 3: The program ended first, with exit code 3. `
      + `Its errors: no room ${process.execPath} -e : The program ended first, with exit code 0. It wrote no errors.\n`, errors);
  }

  private static start(programs: ProgramRecorder, command: ProcessCommand): ReturnType<NodeProcessStarter["start"]> {
    return programs.wrap(new NodeProcessStarter(new ProcessTerminator(process.platform))).start(command, process.env, null);
  }
}
