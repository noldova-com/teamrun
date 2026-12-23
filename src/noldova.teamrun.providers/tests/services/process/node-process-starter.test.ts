/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CommandRunner, InvalidOperationException, LocalAcpCommand, NodeProcessStarter, ProcessCommand, ProcessSecret, ProcessTerminator, Resources,
  type StartedProcess } from "@noldova/teamrun.providers";

import { ControlledProcessTerminator } from "../../fixtures/controlled-process-terminator.fixture.js";
import { ElapsedTurnsDelayTimer } from "../../fixtures/elapsed-turns-delay-timer.fixture.js";
import { HeldOutput } from "../../fixtures/held-output.fixture.js";
import { RealProgram } from "../../fixtures/real-program.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { TestProgram } from "../../fixtures/test-program.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class NodeProcessStarterTests {
  @TestMethod
  public async endsWithAllThatTheProgramWroteWhileAProgramItLeftHoldsItsOutput(): Promise<void> {
    using held = new HeldOutput();

    const runner = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)), 2 * HeldOutput.LENGTH);

    const result = await runner.run(held.command, process.env, null);

    Assert.areEqual(JSON.stringify([0, HeldOutput.LENGTH + HeldOutput.END.length, true, true]),
      JSON.stringify([result.exitCode, result.stdout.length, result.stdout.endsWith(HeldOutput.END), held.isHeld]));
  }

  @TestMethod
  public async runsAWindowsBatchFileWithAQuoteAndAnAmpersandInItsArguments(): Promise<void> {
    if (process.platform !== "win32")
      return;
    using directory = new TemporaryDirectory();
    writeFileSync(directory.resolve("echo.js"), "process.stdout.write(JSON.stringify(process.argv.slice(2)));");
    writeFileSync(directory.resolve("agent.cmd"), `@echo off\r\n"${process.execPath}" "%~dp0echo.js" %*\r\n`);
    const args = ['say "hi" & exit', "plain"];
    const environment = { PATH: directory.path, PATHEXT: ".cmd", COMSPEC: process.env["COMSPEC"], SystemRoot: process.env["SystemRoot"] };
    const command = new LocalAcpCommand("agent", "Agent", "agent", args).commandFor("win32", environment);

    const result = await new CommandRunner(new NodeProcessStarter(new ProcessTerminator("win32"))).run(command, environment, 30_000);

    Assert.areEqual(JSON.stringify(args), result.stdout, result.stderr);
  }

  @TestMethod
  public async runsTheNodeOnPathFromABatchShimOnWindowsAndNotANodeCmdInTheWorkingFolder(): Promise<void> {
    if (process.platform !== "win32")
      return;
    using directory = new TemporaryDirectory();
    const bin = directory.resolve("bin");
    const work = directory.resolve("work");
    mkdirSync(bin);
    mkdirSync(work);
    writeFileSync(path.join(bin, "agent.cmd"), "@node -e \"process.stdout.write('path')\"\r\n");
    writeFileSync(path.join(work, "node.cmd"), "@echo planted\r\n");
    const inherited = Object.entries(process.env).filter(t => !["PATH", "PATHEXT", "NODEFAULTCURRENTDIRECTORYINEXEPATH"].includes(t[0].toUpperCase()));
    const environment = { ...Object.fromEntries(inherited), PATH: `${bin};${path.dirname(process.execPath)}`, PATHEXT: ".EXE;.CMD" };
    const command = new LocalAcpCommand("agent", "Agent", "agent", []).commandFor("win32", environment);

    const child = new NodeProcessStarter(new ProcessTerminator("win32")).start(command, environment, work);
    let read = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => read += chunk);
    child.stderr.resume();
    await once(child, "close");

    Assert.areEqual("path", read.trim());
  }

  @TestMethod
  public async startsAProgramInItsDirectoryWithItsEnvironmentAndStopsIt(): Promise<void> {
    using directory = new TemporaryDirectory();
    writeFileSync(directory.resolve("marker.txt"), "fixture");
    const script = "process.stdout.write(require('node:fs').existsSync('marker.txt') + '|' + process.env.TEAMRUN_STARTER_TEST + '|'); process.stdin.resume();";
    const starter = new NodeProcessStarter(new ProcessTerminator(process.platform));

    const child = starter.start(new ProcessCommand(process.execPath, ["-e", script]), { ...process.env, TEAMRUN_STARTER_TEST: "set" }, directory.path);
    const program = new RealProgram(child);
    let read = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => read += chunk);
    await once(child, "spawn");
    await program.untilAsync(() => read.endsWith("|"), "The process's output did not end with '|'.");
    const closed = once(child, "close");
    await child.stopAsync();
    await closed;

    Assert.areEqual("true|set|", read);
    Assert.isTrue((child.pid ?? 0) > 0);
    Assert.isTrue(child.hasExited);
  }

  @TestMethod
  public async killsAProgramThatOutlastsItsStopSoItsCloseAlwaysComes(): Promise<void> {
    const terminator = NodeProcessStarterTests.terminatorOf(1);
    const child = new NodeProcessStarter(terminator).start(new ProcessCommand(process.execPath, ["-e", "setTimeout(() => undefined, 60000);"]),
      NodeProcessStarterTests.minimalEnvironment(), null);
    await once(child, "spawn");
    const closed = once(child, "close");

    await child.stopAsync();

    Assert.areEqual(JSON.stringify([null, "SIGKILL"]), JSON.stringify(await closed));
    Assert.areEqual(1, terminator.calls);
  }

  @TestMethod
  public async failsAStopWhoseProgramStillRunsAfterTheKill(): Promise<void> {
    const terminator = NodeProcessStarterTests.terminatorOf(1, 2);
    terminator.resists = true;
    const child = new NodeProcessStarter(terminator).start(new ProcessCommand(process.execPath, ["-e", "setTimeout(() => undefined, 60000);"]),
      NodeProcessStarterTests.minimalEnvironment(), null);
    await once(child, "spawn");
    const closed = once(child, "close");

    const error = await Assert.throwsAsync(() => child.stopAsync(), InvalidOperationException);
    const hadExited = child.hasExited;
    TestProgram.end(Number(child.pid), "SIGKILL");
    await closed;

    Assert.areEqual(Resources.formatProcessOutlivedKill(Number(child.pid), Resources.processStopGrace), error.message);
    Assert.isFalse(hadExited);
  }

  @TestMethod
  public async writesTheCommandsSecretOnDescriptorThreeBeforeTheStartAndOutsideTheProgramsArgumentsAndEnvironment(): Promise<void> {
    const script = "const fs = require('node:fs'); const read = fs.readFileSync(3, 'utf8'); process.stdout.write([read === 'sk-fd-three\\n', "
      + "process.argv.join(' ').includes('sk-fd-three'), Object.values(process.env).some(t => String(t).includes('sk-fd-three'))].join('|'));";
    const starter = new NodeProcessStarter(new ProcessTerminator(process.platform));
    const secret = new ProcessSecret("sk-fd-three");

    const child = starter.start(new ProcessCommand(process.execPath, ["-e", script]).withSecret(secret), NodeProcessStarterTests.minimalEnvironment(), null);
    let read = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => read += chunk);
    child.stderr.resume();
    await once(child, "spawn");
    const spentAtStart = secret.isSpent;
    const [code] = await once(child, "close");

    Assert.areEqual(0, code);
    Assert.isTrue(spentAtStart);
    Assert.areEqual("true|false|false", read);
  }

  @TestMethod
  public async stopsAProgramThatClosesItsSecretUnreadAndSaysSoWithoutTheSecret(): Promise<void> {
    const script = "require('node:fs').closeSync(3); setTimeout(() => undefined, 30000);";
    const starter = new NodeProcessStarter(new ProcessTerminator(process.platform));

    const child = starter.start(new ProcessCommand(process.execPath, ["-e", script]).withSecret(new ProcessSecret("k".repeat(8_000_000))),
      NodeProcessStarterTests.minimalEnvironment(), null);
    child.stdout.resume();
    child.stderr.resume();
    const ended = await NodeProcessStarterTests.endOfAsync(child);

    Assert.areEqual(`${Resources.processSecretUndelivered}|close`, ended);
    Assert.isUndefined(child.pid);
  }

  @TestMethod
  public async keepsTheErrorOutputOfAProgramThatEndsBeforeItsSecretIsWritten(): Promise<void> {
    const script = "process.stderr.write('The program could not start.\\n'); require('node:fs').closeSync(3); process.exitCode = 2;";
    const starter = new NodeProcessStarter(new ProcessTerminator(process.platform));

    const child = starter.start(new ProcessCommand(process.execPath, ["-e", script]).withSecret(new ProcessSecret("k".repeat(8_000_000))),
      NodeProcessStarterTests.minimalEnvironment(), null);
    let errors = "";
    child.stdout.resume();
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => errors += chunk);
    const ended = await NodeProcessStarterTests.endOfAsync(child);

    Assert.areEqual(`${Resources.processSecretUndelivered}|close`, ended);
    Assert.areEqual("The program could not start.\n", errors);
  }

  @TestMethod
  public async stopsAProgramWhoseStartIsAbortedWhileItsSecretIsStillBeingWrittenAndReportsTheFailureBeforeTheClose(): Promise<void> {
    const script = "setTimeout(() => undefined, 30000);";
    const terminator = NodeProcessStarterTests.terminatorOf(1);
    const starter = new NodeProcessStarter(terminator);
    const launch = new AbortController();
    const secret = new ProcessSecret("k".repeat(8_000_000));

    const child = starter.start(new ProcessCommand(process.execPath, ["-e", script]).withSecret(secret), NodeProcessStarterTests.minimalEnvironment(), null,
      launch.signal);
    const ended = NodeProcessStarterTests.endOfAsync(child);
    await Wait.untilOrSettled(() => secret.isSpent, ended);
    launch.abort();

    Assert.areEqual(`${Resources.processSecretUndelivered}|close`, await ended);
    Assert.areEqual(1, terminator.calls);
    Assert.isUndefined(child.pid);
  }

  @TestMethod
  public async saysThatAProgramItRefusedStillRunsAndReportsItsCloseOnceItEnds(): Promise<void> {
    const terminator = NodeProcessStarterTests.terminatorOf(1, 2);
    terminator.resists = true;
    const spent = new ProcessSecret("sk-spent");
    spent.take();

    const child = new NodeProcessStarter(terminator).start(new ProcessCommand(process.execPath, ["-e", "setTimeout(() => undefined, 30000);"]).withSecret(spent),
      NodeProcessStarterTests.minimalEnvironment(), null);
    const ended = NodeProcessStarterTests.endOfAsync(child);
    const [error] = await once(child, "error");
    const processId = Number(terminator.child?.pid);
    const hadExited = child.hasExited;
    TestProgram.end(processId, "SIGKILL");
    const message = `${Resources.processSecretSpent} ${Resources.formatProcessOutlivedKill(processId, Resources.processStopGrace)}`;

    Assert.areEqual(message, error instanceof Error ? error.message : null);
    Assert.isFalse(hadExited);
    Assert.areEqual(`${message}|close`, await ended);
  }

  @TestMethod
  public async refusesASpentSecretAndAStartWhoseLaunchWasAbortedAndStopsTheProgram(): Promise<void> {
    const starter = new NodeProcessStarter(new ProcessTerminator(process.platform));
    const spent = new ProcessSecret("sk-spent");
    spent.take();
    const aborted = new AbortController();
    aborted.abort();
    const unread = new ProcessSecret("sk-aborted");
    const script = "setTimeout(() => undefined, 30000);";

    const first = starter.start(new ProcessCommand(process.execPath, ["-e", script]).withSecret(spent), NodeProcessStarterTests.minimalEnvironment(), null);
    const spentEnd = await NodeProcessStarterTests.endOfAsync(first);
    const second = starter.start(new ProcessCommand(process.execPath, ["-e", script]).withSecret(unread), NodeProcessStarterTests.minimalEnvironment(), null,
      aborted.signal);
    const abortedEnd = await NodeProcessStarterTests.endOfAsync(second);

    Assert.areEqual(`${Resources.processSecretSpent}|close`, spentEnd);
    Assert.areEqual(`${Resources.processSecretUndelivered}|close`, abortedEnd);
    Assert.isFalse(unread.isSpent);
  }

  @TestMethod
  public async reportsAProgramThatCannotStart(): Promise<void> {
    using directory = new TemporaryDirectory();
    const starter = new NodeProcessStarter(new ProcessTerminator(process.platform));

    const child = starter.start(new ProcessCommand(directory.resolve("missing-program"), []), process.env, null);
    const [error] = await once(child, "error");

    Assert.isInstanceOf(error, Error);
    Assert.isUndefined(child.pid);
  }

  private static terminatorOf(...elapsed: number[]): ControlledProcessTerminator {
    const grace = Resources.processStopGrace;
    const terminator = new ControlledProcessTerminator(process.platform, grace, new ElapsedTurnsDelayTimer(grace, [], ...elapsed));
    terminator.ignores = true;
    return terminator;
  }

  private static async endOfAsync(child: StartedProcess): Promise<string> {
    const seen: string[] = [];
    child.on("error", (error: Error) => seen.push(error.message));
    await new Promise(resolve => child.once("close", resolve));
    return [...seen, "close"].join("|");
  }

  private static minimalEnvironment(): NodeJS.ProcessEnv {
    return { PATH: process.env["PATH"], SystemRoot: process.env["SystemRoot"] };
  }
}
