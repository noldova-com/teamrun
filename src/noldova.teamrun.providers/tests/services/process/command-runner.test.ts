/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpathSync } from "node:fs";
import { PassThrough } from "node:stream";

import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CommandRunner, NodeProcessStarter, ProcessCommand, ProcessSecret, ProcessTerminator, StartedProcess } from "@noldova/teamrun.providers";

import { FloodedOutput } from "../../fixtures/flooded-output.fixture.js";
import { GivenProcessStarter } from "../../fixtures/given-process-starter.fixture.js";
import { HeldDelayTimer } from "../../fixtures/held-delay-timer.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class CommandRunnerTests {
  private static readonly runner: CommandRunner = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)));

  @TestMethod
  public async capturesOutputAndExitCode(): Promise<void> {
    const command = new ProcessCommand(process.execPath, ["-e", "process.stdout.write('out'); process.stderr.write('err'); process.exit(3)"]);

    const result = await CommandRunnerTests.runner.run(command, process.env, 10_000);

    Assert.areEqual(3, result.exitCode);
    Assert.areEqual("out", result.stdout);
    Assert.areEqual("err", result.stderr);
    Assert.isFalse(result.timedOut);
  }

  @TestMethod
  public async keepsEachOutputUpToItsCapOf512KOrTheOneItIsGiven(): Promise<void> {
    const command = new ProcessCommand(process.execPath, ["-e", "process.stdout.write('o'.repeat(600 * 1024)); process.stderr.write('e'.repeat(600 * 1024))"]);
    const raised = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)), 1024 * 1024);

    const capped = await CommandRunnerTests.runner.run(command, process.env, 10_000);
    const whole = await raised.run(command, process.env, 10_000);

    Assert.areEqual(JSON.stringify([512 * 1024, 512 * 1024, 600 * 1024, 600 * 1024, true, true, false]),
      JSON.stringify([capped.stdout.length, capped.stderr.length, whole.stdout.length, whole.stderr.length, whole.succeeded, capped.isCut, whole.isCut]));
  }

  @TestMethod
  public async runsAProgramThatClosesItsInputBeforeTheRunnerEndsIt(): Promise<void> {
    const command = new ProcessCommand(process.execPath, ["-e", "process.stdin.destroy(); process.stdout.write('closed')"]);

    const result = await CommandRunnerTests.runner.run(command, process.env, 10_000);

    Assert.areEqual(JSON.stringify([0, "closed"]), JSON.stringify([result.exitCode, result.stdout]));
  }

  @TestMethod
  public tellsWhetherItsStarterRefusesEveryProgramForNow(): void {
    const paused = new CommandRunner(Object.assign(new NodeProcessStarter(new ProcessTerminator(process.platform)), { isPaused: true }));

    Assert.areEqual("false,true", [CommandRunnerTests.runner.isPaused, paused.isPaused].join());
  }

  @TestMethod
  public async startsTheCommandInTheFolderItIsGivenAndInThisProcesssOwnOtherwise(): Promise<void> {
    using directory = new TemporaryDirectory();
    const command = new ProcessCommand(process.execPath, ["-e", "process.stdout.write(process.cwd())"]);

    const given = await CommandRunnerTests.runner.run(command, process.env, 10_000, null, directory.path);
    const own = await CommandRunnerTests.runner.run(command, process.env, 10_000);

    Assert.areEqual(JSON.stringify([realpathSync(directory.path), realpathSync(process.cwd())]),
      JSON.stringify([realpathSync(given.stdout), realpathSync(own.stdout)]));
  }

  @TestMethod
  public async endsACommandWhoseSecretIsStillBeingWrittenAtItsTimeoutAsATimedOutRunWithoutACancel(): Promise<void> {
    const secret = new ProcessSecret("k".repeat(8_000_000));
    const command = new ProcessCommand(process.execPath, ["-e", "setTimeout(() => undefined, 30000);"]).withSecret(secret);

    const result = await CommandRunnerTests.runner.run(command, process.env, 200);

    Assert.isTrue(secret.isSpent);
    Assert.isTrue(result.timedOut);
    Assert.isFalse(result.succeeded);
  }

  @TestMethod
  public async terminatesACommandThatExceedsTheTimeout(): Promise<void> {
    const command = new ProcessCommand(process.execPath, ["-e", "setTimeout(() => {}, 60000)"]);

    const result = await CommandRunnerTests.runner.run(command, process.env, 100);

    Assert.isTrue(result.timedOut);
    Assert.isFalse(result.succeeded);
  }

  @TestMethod
  public async measuresTheTimeoutOnTheTimerItIsGivenAndDropsItWhenTheCommandEnds(): Promise<void> {
    const timer = new HeldDelayTimer(1);
    const runner = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)), undefined, timer);

    const result = await runner.run(new ProcessCommand(process.execPath, ["-e", "process.stdout.write('done')"]), process.env, 1);

    Assert.areEqual("done", result.stdout);
    Assert.isFalse(result.timedOut);
    Assert.areEqual("1|1", `${timer.requested.join(",")}|${timer.aborted.join(",")}`);
  }

  @TestMethod
  public async letsACommandWithNoTimeLimitRunToItsEnd(): Promise<void> {
    const command = new ProcessCommand(process.execPath, ["-e", "setTimeout(() => process.stdout.write('done'), 300)"]);

    const result = await CommandRunnerTests.runner.run(command, process.env, null);

    Assert.areEqual("done", result.stdout);
    Assert.isTrue(result.succeeded);
    Assert.isFalse(result.timedOut);
  }

  @TestMethod
  public async stopsACommandWhenCancelledAndOneCancelledBeforeItRuns(): Promise<void> {
    const command = new ProcessCommand(process.execPath, ["-e", "setTimeout(() => {}, 60000)"]);
    const controller = new AbortController();
    const cancelled = new AbortController();
    cancelled.abort();

    const running = CommandRunnerTests.runner.run(command, process.env, 60_000, controller.signal);
    controller.abort();
    const results = await Promise.all([running, CommandRunnerTests.runner.run(command, process.env, 60_000, cancelled.signal)]);

    Assert.isTrue(results.every(t => !t.succeeded && !t.timedOut));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async stopsACommandThatFloodsItsOutputWhenCancelledAndAtItsTimeout(isCancelled: boolean): Promise<void> {
    const started = new StartedProcess();
    const output = new FloodedOutput();
    const errors = new PassThrough();
    const controller = new AbortController();
    const running = new CommandRunner(new GivenProcessStarter(started)).run(new ProcessCommand("flood", []), {}, isCancelled ? 60_000 : 1, controller.signal);
    output.once("end", () => started.end(null, "SIGTERM"));

    started.attach(42, new PassThrough(), output, errors, () => {
      output.end();
      errors.end();
      return Promise.resolve();
    });
    if (isCancelled)
      setImmediate(() => controller.abort());
    const result = await running;

    Assert.isTrue(output.pieces < FloodedOutput.MOST, "The command was stopped only once its flood was over.");
    Assert.areEqual(JSON.stringify([!isCancelled, "SIGTERM"]), JSON.stringify([result.timedOut, result.signal]));
  }

  @TestMethod
  public async rejectsAMissingExecutableAndAnInvalidTimeout(): Promise<void> {
    const command = new ProcessCommand("teamrun-no-such-executable", []);

    await Assert.throwsAsync(() => CommandRunnerTests.runner.run(command, process.env, 1000), Error);
    Assert.throws(() => CommandRunnerTests.runner.run(command, process.env, 0), ArgumentOutOfRangeException);
  }
}
