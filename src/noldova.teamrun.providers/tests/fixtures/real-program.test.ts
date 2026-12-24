/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { PassThrough } from "node:stream";
import { setImmediate } from "node:timers/promises";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { StartedProcess } from "@noldova/teamrun.providers";

import { RealProgram } from "./real-program.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";
import { Wait } from "./wait.fixture.js";

@TestClass
export class RealProgramTests {
  private static readonly MISSING: string = "The program did not write its file.";

  @TestMethod
  @TestData("setInterval(() => undefined, 1000)")
  @TestData("process.exitCode = 3")
  public async waitsUntilTheProgramDidItsStepAlsoWhenItEndsRightAfterIt(after: string): Promise<void> {
    using directory = new TemporaryDirectory();
    const file = directory.resolve("step");
    const script = `process.stdin.once("data", () => { require("node:fs").writeFileSync(process.argv[1], "done"); process.stdin.destroy(); ${after}; })`;
    const child = spawn(process.execPath, ["-e", script, file], { windowsHide: true });
    const exited = once(child, "exit");
    const program = new RealProgram(child);

    const reached = program.untilAsync(() => existsSync(file), RealProgramTests.MISSING);
    const wasThere = existsSync(file);
    child.stdin.write("go");
    await reached;
    child.kill();
    await exited;
    await Wait.reachAsync(() => program.state.includes("ended first"), "The program's end was not seen.");
    await program.untilAsync(() => existsSync(file), RealProgramTests.MISSING);

    Assert.isTrue(!wasThere && existsSync(file));
  }

  @TestMethod
  @TestData("console.error('no room'); process.exitCode = 4", "exit code 4. Its errors: no room")
  @TestData("process.exitCode = 0", "exit code 0. It wrote no errors.")
  public async failsWithTheExitCodeAndTheErrorsOnceTheProgramEndsFirst(script: string, ending: string): Promise<void> {
    const program = new RealProgram(spawn(process.execPath, ["-e", script], { windowsHide: true }));

    const error = await Assert.throwsAsync(() => program.untilAsync(() => false, RealProgramTests.MISSING), Error);

    Assert.areEqual(`${RealProgramTests.MISSING} The program ended first, with ${ending}`, error.message);
  }

  @TestMethod
  public async failsAnOpenResultAtOnceWhenTheProgramEndsWell(): Promise<void> {
    const program = new RealProgram(spawn(process.execPath, ["-e", "console.error('bye')"], { windowsHide: true }));

    const error = await Assert.throwsAsync(() => program.resultAsync(new Promise<void>(() => undefined), RealProgramTests.MISSING, () => false), Error);

    Assert.areEqual(`${RealProgramTests.MISSING} The program ended first, with exit code 0. Its errors: bye`, error.message);
  }

  @TestMethod
  public async givesAResultThatComesAfterTheTestStoppedTheProgram(): Promise<void> {
    const started = new StartedProcess();
    const program = new RealProgram(started);
    const work = Promise.withResolvers<string>();
    let isStopped = false;

    const result = program.resultAsync(work.promise, RealProgramTests.MISSING, () => isStopped);
    isStopped = true;
    started.end(null, "SIGKILL");
    await Wait.reachAsync(() => program.hasEnded, "The program's end was not seen.");
    work.resolve("done");

    Assert.areEqual("done", await result);
  }

  @TestMethod
  public async passesOnTheFailureOfAResultWhoseProgramStillRuns(): Promise<void> {
    const program = new RealProgram(new StartedProcess());

    const error = await Assert.throwsAsync(() => program.resultAsync(Promise.reject(new Error("refused")), RealProgramTests.MISSING, () => false), Error);

    Assert.areEqual("refused", error.message);
  }

  @TestMethod
  public async namesTheSignalThatEndedAProgramWithoutAnErrorPipe(): Promise<void> {
    const started = new StartedProcess();
    const program = new RealProgram(started);
    started.end(null, "SIGKILL");

    const error = await Assert.throwsAsync(() => program.untilAsync(() => false, RealProgramTests.MISSING), Error);

    Assert.areEqual(`${RealProgramTests.MISSING} The program ended first, with signal SIGKILL. It wrote no errors.`, error.message);
  }

  @TestMethod
  public async readsTheLastOutputBeforeTheEndCounts(): Promise<void> {
    const stdout = new PassThrough();
    const child = Object.assign(new ChildProcess(), { stdout, stderr: new PassThrough() });
    const program = new RealProgram(child);
    let output = "";
    stdout.on("data", (chunk: Buffer) => output += String(chunk));

    child.emit("exit", 0, null);
    const written = RealProgramTests.writeAsync(stdout, "ready");
    while (!program.hasReached(() => output === "ready", RealProgramTests.MISSING))
      await setImmediate();
    await written;

    Assert.areEqual("ready", output);
  }

  @TestMethod
  public async readsTheLastErrorsBeforeTheEndCounts(): Promise<void> {
    const stderr = new PassThrough();
    const child = Object.assign(new ChildProcess(), { stderr });
    const program = new RealProgram(child);

    child.emit("exit", 4, null);
    const written = RealProgramTests.writeAsync(stderr, "no room");
    const error = await Assert.throwsAsync(() => program.untilAsync(() => false, RealProgramTests.MISSING), Error);
    await written;

    Assert.areEqual(`${RealProgramTests.MISSING} The program ended first, with exit code 4. Its errors: no room`, error.message);
  }

  @TestMethod
  public async failsOnceTheProgramCouldNotStart(): Promise<void> {
    const program = new RealProgram(spawn("teamrun-no-such-program", [], { windowsHide: true }));

    const error = await Assert.throwsAsync(() => program.untilAsync(() => false, RealProgramTests.MISSING), Error);

    Assert.areEqual(`${RealProgramTests.MISSING} The program could not start: spawn teamrun-no-such-program ENOENT`, error.message);
  }

  @TestMethod
  @TestData(1, "The step did not come. The program still runs. Its errors: no room\n")
  @TestData(0, "")
  public async namesAWaitThatTheEndOfAFailedRunCutsOffAndItsProgram(code: number, told: string): Promise<void> {
    const url = new URL("./real-program.fixture.js", import.meta.url).href;
    const script = `import { spawn } from "node:child_process"; import { once } from "node:events"; import { RealProgram } from ${JSON.stringify(url)};
      const child = spawn(process.execPath, ["-e", "console.error('no room'); process.stdin.resume()"]);
      void new RealProgram(child).untilAsync(() => false, "The step did not come.");
      await once(child.stderr, "data"); process.exit(${String(code)});`;
    const run = spawn(process.execPath, ["--input-type=module", "-e", script], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    let errors = "";
    run.stderr.setEncoding("utf8").on("data", (text: string) => errors += text);

    const [ended] = await once(run, "close");

    Assert.areEqual(JSON.stringify([code, told.length === 0 ? "" : `A test still waited: ${told}`]), JSON.stringify([ended, errors]));
  }

  private static async writeAsync(stream: PassThrough, text: string): Promise<void> {
    for (const letter of text) {
      stream.write(letter);
      await setImmediate();
    }
  }
}
