/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, realpathSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { PassThrough } from "node:stream";

import { DataDirectory, OwnershipLock, ProcessSupervisor, ShellDatabase, ShellMigrations } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type IProcessStarter, type ProcessCommand, StartedProcess } from "@noldova/teamrun.providers";
import { RuntimeCommandStarter, RuntimeProcessStarter } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingOutput } from "../fixtures/recording-output.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class RuntimeCommandStarterTests {
  @TestMethod
  public async runsTheCommandThroughThePersonsShellInTheWorkFolder(): Promise<void> {
    const starter = new RecordingStarter();
    const cases: [NodeJS.ProcessEnv, string][] = [
      [{ ComSpec: "C:\\Windows\\System32\\cmd.exe" }, "win32"],
      [{ ComSpec: " " }, "win32"],
      [{ SHELL: "/bin/zsh" }, "darwin"],
      [{}, "linux"]
    ];

    for (const [environment, platform] of cases)
      (await new RuntimeCommandStarter(starter, environment, platform).prepareAsync("npm test")).start("/work", () => undefined, new AbortController().signal);

    Assert.areEqual(JSON.stringify([
      ["C:\\Windows\\System32\\cmd.exe", ["/d", "/s", "/c", "\"npm test\""], true, "/work"],
      ["cmd.exe", ["/d", "/s", "/c", "\"npm test\""], true, "/work"],
      ["/bin/zsh", ["-c", "npm test"], false, "/work"],
      ["/bin/sh", ["-c", "npm test"], false, "/work"]
    ]), JSON.stringify(starter.calls.map(t => [t.command.executable, t.command.arguments, t.command.isVerbatim, t.directory])));
    Assert.areEqual(JSON.stringify(["/work", "/work", "/work", "/work"]), JSON.stringify(starter.calls.map(t => t.expectedFolder)));
    Assert.isTrue(starter.owns[3] === cases[3]?.[0]);
  }

  @TestMethod
  public async runsTheCommandWithThePersonsCurrentEnvironmentAndShellNotTheRuntimes(): Promise<void> {
    const starter = new RecordingStarter({ SHELL: "/bin/fish", PATH: "/person/bin" });
    const own: NodeJS.ProcessEnv = { SHELL: "/bin/zsh", PATH: "/runtime/bin" };

    (await new RuntimeCommandStarter(starter, own, "linux").prepareAsync("npm test")).start("/work", () => undefined, new AbortController().signal);

    Assert.isTrue(starter.owns[0] === own);
    Assert.areEqual("/bin/fish", starter.calls[0]?.command.executable);
    Assert.areEqual(JSON.stringify({ SHELL: "/bin/fish", PATH: "/person/bin" }), JSON.stringify(starter.calls[0]?.environment));
  }

  @TestMethod
  public async runsACommandWithItsQuotesAndOperatorsAsWrittenThroughDesktopCore(): Promise<void> {
    using directory = new TemporaryDirectory();
    using shellFolder = new TemporaryDirectory();
    using lock = OwnershipLock.acquire(new DataDirectory(shellFolder.path));
    using shell = await ShellDatabase.openAsync(lock, ShellMigrations.all, new Date(), new RecordingOutput());
    using database = new MemoryModuleDatabase();
    const supervisor = ProcessSupervisor.create(shell, process.platform, process.env, new RecordingOutput());
    const context = new RecordingPartContext(directory.path, database, directory.path);
    context.startProcess = request => supervisor.startAsync("teamrun", request);
    const output: string[] = [];
    try {
      const prepared = await new RuntimeCommandStarter(new RuntimeProcessStarter(context, directory.path, process.platform)).prepareAsync(
        `"${process.execPath}" -e "console.log(JSON.stringify(process.argv.slice(1)))" "a b" "x&y" plain`);
      const running = prepared.start(realpathSync.native(directory.path), text => output.push(text), new AbortController().signal);
      const exit = await running.exited;

      Assert.areEqual(JSON.stringify({ code: 0, signal: null, error: null }), JSON.stringify(exit));
      Assert.areEqual(JSON.stringify(["a b", "x&y", "plain"]), output.join("").trim());
      Assert.areEqual(process.platform === "win32", context.requests[0]?.isVerbatim);
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  @TestMethod
  public async runsEveryLineOfATwoLineCommandOutsideWindowsAndRefusesItOnWindowsWhereCmdRunsOnlyTheFirst(): Promise<void> {
    using directory = new TemporaryDirectory();
    using shellFolder = new TemporaryDirectory();
    using lock = OwnershipLock.acquire(new DataDirectory(shellFolder.path));
    using shell = await ShellDatabase.openAsync(lock, ShellMigrations.all, new Date(), new RecordingOutput());
    using database = new MemoryModuleDatabase();
    const supervisor = ProcessSupervisor.create(shell, process.platform, process.env, new RecordingOutput());
    const context = new RecordingPartContext(directory.path, database, directory.path);
    context.startProcess = request => supervisor.startAsync("teamrun", request);
    const output: string[] = [];
    try {
      const commands = new RuntimeCommandStarter(new RuntimeProcessStarter(context, directory.path, process.platform));
      const refusal = commands.refusalOf("echo one\necho two");
      const prepared = await commands.prepareAsync("echo one\necho two");
      const exit = await prepared.start(realpathSync.native(directory.path), text => output.push(text), new AbortController().signal).exited;

      const isWindows = process.platform === "win32";
      Assert.areEqual(isWindows ? "On Windows, cmd.exe runs only a command's first line; join its commands with && on one line." : null, refusal);
      Assert.areEqual(JSON.stringify({ code: 0, signal: null, error: null }), JSON.stringify(exit));
      Assert.areEqual(JSON.stringify(isWindows ? ["one"] : ["one", "two"]), JSON.stringify(output.join("").trim().split(/\r?\n/)));
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  @TestMethod
  public async startsNoCommandThroughDesktopCoreInAFolderThatNoLongerResolvesToItself(): Promise<void> {
    using directory = new TemporaryDirectory();
    using shellFolder = new TemporaryDirectory();
    using lock = OwnershipLock.acquire(new DataDirectory(shellFolder.path));
    using shell = await ShellDatabase.openAsync(lock, ShellMigrations.all, new Date(), new RecordingOutput());
    using database = new MemoryModuleDatabase();
    const supervisor = ProcessSupervisor.create(shell, process.platform, process.env, new RecordingOutput());
    const context = new RecordingPartContext(directory.path, database, directory.path);
    context.startProcess = request => supervisor.startAsync("teamrun", request);
    const root = realpathSync.native(directory.path);
    const approved = join(root, "approved");
    const link = join(root, "link");
    mkdirSync(approved);
    symlinkSync(approved, link, "junction");
    const output: string[] = [];
    try {
      const prepared = await new RuntimeCommandStarter(new RuntimeProcessStarter(context, root, process.platform)).prepareAsync("echo ran");
      const exit = await prepared.start(link, text => output.push(text), new AbortController().signal).exited;

      Assert.areEqual(JSON.stringify([link, link]), JSON.stringify([context.requests[0]?.workingFolder, context.requests[0]?.expectedFolder]));
      Assert.areEqual(JSON.stringify([null, null]), JSON.stringify([exit.code, exit.signal]));
      Assert.isTrue(exit.error?.includes(realpathSync.native(approved)) === true, String(exit.error));
      Assert.areEqual(String.empty, output.join(String.empty));
      Assert.areEqual(0, supervisor.programs.length);
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  @TestMethod
  public refusesALineBreakOnlyOnWindows(): void {
    const starter = new RecordingStarter();
    const refusal = "On Windows, cmd.exe runs only a command's first line; join its commands with && on one line.";
    const cases: [string, string, string | null][] = [
      ["win32", "npm ci\nnpm test", refusal],
      ["win32", "npm ci\r\nnpm test", refusal],
      ["win32", "npm ci\rnpm test", refusal],
      ["win32", "npm ci && npm test", null],
      ["darwin", "npm ci\nnpm test", null],
      ["linux", "npm ci\nnpm test", null]
    ];

    Assert.areEqual(JSON.stringify(cases.map(t => t[2])),
      JSON.stringify(cases.map(([platform, command]) => new RuntimeCommandStarter(starter, {}, platform).refusalOf(command))));
    Assert.areEqual(0, starter.calls.length);
  }

  @TestMethod
  public async passesBothOutputsOnAndEndsWithTheProgramsCodeOrSignal(): Promise<void> {
    const starter = new RecordingStarter();
    const output: string[] = [];
    const commands = new RuntimeCommandStarter(starter, {}, "linux");
    const failed = (await commands.prepareAsync("npm test")).start("/work", text => output.push(text), new AbortController().signal);
    const stopped = (await commands.prepareAsync("npm start")).start("/work", () => undefined, new AbortController().signal);
    const [first, second] = starter.started;
    Assert.isDefined(first);
    Assert.isDefined(second);

    first.stdout.write("one\n");
    first.stderr.write("two\n");
    first.end(1, null);
    second.end(null, "SIGTERM");

    Assert.areEqual(JSON.stringify({ code: 1, signal: null, error: null }), JSON.stringify(await failed.exited));
    Assert.areEqual(JSON.stringify({ code: null, signal: "SIGTERM", error: null }), JSON.stringify(await stopped.exited));
    Assert.areEqual("one\ntwo\n", output.join(""));
  }

  @TestMethod
  public async endsWithTheErrorOfAProgramThatCouldNotStartAndSettlesAStopAskedBeforeIt(): Promise<void> {
    const starter = new RecordingStarter();
    const prepared = await new RuntimeCommandStarter(starter, {}, "linux").prepareAsync("npm test");
    const running = prepared.start("/work", () => undefined, new AbortController().signal);

    const [started] = starter.started;
    Assert.isDefined(started);
    const stopping = running.stopAsync();
    started.fail(new Error("spawn /bin/sh ENOENT"));
    await stopping;

    Assert.areEqual(JSON.stringify({ code: null, signal: null, error: "spawn /bin/sh ENOENT" }), JSON.stringify(await running.exited));
  }

  @TestMethod
  public async endsWithTheErrorOfAStartRefusedAtOnceAndSettlesAStopAfterIt(): Promise<void> {
    const starter = new RecordingStarter();
    starter.startRefusal = new Error("The module is stopping.");
    const prepared = await new RuntimeCommandStarter(starter, {}, "linux").prepareAsync("npm test");
    const running = prepared.start("/work", () => undefined, new AbortController().signal);

    const exit = await running.exited;
    await running.stopAsync();

    Assert.areEqual(JSON.stringify({ code: null, signal: null, error: "The module is stopping." }), JSON.stringify(exit));
    Assert.areEqual(1, starter.calls.length);
  }

  @TestMethod
  public async cancelsTheStartWithItsSignalOnlyUntilTheProgramSpawnsOrFails(): Promise<void> {
    const starter = new RecordingStarter();
    const commands = new RuntimeCommandStarter(starter, {}, "linux");
    const early = new AbortController();
    const spawned = new AbortController();
    const failed = new AbortController();
    const before = new AbortController();
    before.abort(new Error("The reply ended."));
    for (const signal of [early.signal, spawned.signal, failed.signal, before.signal])
      (await commands.prepareAsync("npm test")).start("/work", () => undefined, signal);
    const [, second, third] = starter.started;
    Assert.isDefined(second);
    Assert.isDefined(third);

    second.attach(7, new PassThrough(), new PassThrough(), new PassThrough(), () => Promise.resolve());
    third.fail(new Error("spawn /bin/sh ENOENT"));
    early.abort(new Error("The chat's mode changed."));
    spawned.abort();
    failed.abort();

    Assert.areEqual(JSON.stringify(["The chat's mode changed.", "open", "open", "The reply ended."]),
      JSON.stringify(starter.signals.map(t => t?.aborted === true && t.reason instanceof Error ? t.reason.message : "open")));
  }

  @TestMethod
  public async refusesToPrepareACommandWhoseEnvironmentCantBeReadAndStartsNothing(): Promise<void> {
    const results: string[] = [];
    for (const reason of [new Error("The environment could not be read."), "not an error"]) {
      const starter = new RecordingStarter({}, reason);
      const refused = await new RuntimeCommandStarter(starter, {}, "linux").prepareAsync("npm test").then(() => "prepared", (error: unknown) => String(error));

      results.push(refused, String(starter.calls.length));
    }

    Assert.areEqual(JSON.stringify(["Error: The environment could not be read.", "0", "not an error", "0"]), JSON.stringify(results));
  }
}

class RecordingStarter implements IProcessStarter {
  public readonly calls: { command: ProcessCommand; environment: NodeJS.ProcessEnv; directory: string | null; expectedFolder: string | null }[] = [];
  public readonly signals: (AbortSignal | null)[] = [];
  public readonly started: StartedProcess[] = [];
  public readonly owns: NodeJS.ProcessEnv[] = [];
  public startRefusal: Error | null = null;
  private readonly person: NodeJS.ProcessEnv | null;
  private readonly refusal: unknown;

  public constructor(person: NodeJS.ProcessEnv | null = null, refusal: unknown = null) {
    this.person = person;
    this.refusal = refusal;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null, signal: AbortSignal | null = null,
    expectedFolder: string | null = null): StartedProcess {
    const started = new StartedProcess();
    this.calls.push({ command, environment, directory, expectedFolder });
    this.signals.push(signal);
    this.started.push(started);
    const refusal = this.startRefusal;
    if (!Object.isNull(refusal))
      void Promise.resolve().then(() => {
        started.fail(refusal);
        started.end(null, null);
      });
    return started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    this.owns.push(own);
    if (!Object.isNull(this.refusal))
      return Promise.reject(this.refusal);
    return Promise.resolve(this.person ?? { ...own });
  }
}
