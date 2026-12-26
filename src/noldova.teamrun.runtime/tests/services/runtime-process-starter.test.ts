/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { join } from "node:path";
import { PassThrough } from "node:stream";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type LeftProgram, LeftProgramEnd, SecretInput, UpdatePreparingException } from "@noldova/desktop.runtime";
import { AcpClient, AgentSdkQueryFactory, ProcessCommand, ProcessOrigin, ProcessSecret, ProviderTimings, Resources as ProvidersResources }
  from "@noldova/teamrun.providers";
import { ProcessNotStartedException, RuntimeProcessStarter } from "@noldova/teamrun.runtime";

import { FakeOwnedProcess } from "../fixtures/fake-owned-process.fixture.js";
import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";

@TestClass
export class RuntimeProcessStarterTests {
  private static readonly TIMINGS: ProviderTimings = new ProviderTimings(2000, 2000, 2000, 2000, 100, 100, 100, 250, 100, 1, 10);

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async tellsWhichProvidersProgramAnUpdateBeingPreparedRefused(updating: boolean): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    context.startProcess = () => Promise.reject(updating ? new UpdatePreparingException("noldova.teamrun", "tool") : new Error("gone"));
    const refused: string[] = [];
    const starter = new RuntimeProcessStarter(context, "/work", "linux", t => refused.push(`${t?.kind} ${t?.providerId}`));

    const child = starter.start(new ProcessCommand("tool", []).withOrigin(new ProcessOrigin("claude", "p1")), {}, null);
    await once(child, "error");

    Assert.areEqual(updating ? "claude p1" : "", refused.join());
  }

  @TestMethod
  public saysThatItRefusesEveryProgramWhileAnUpdateIsBeingPrepared(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const starter = new RuntimeProcessStarter(context, "/work", "linux");
    const before = starter.isPaused;

    context.updates.answer("isPreparing", true);

    Assert.areEqual("false,true", [before, starter.isPaused].join());
  }

  @TestMethod
  public async startsTheProgramThroughDesktopCoreInTheWorkFolderAndStopsItThere(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const output = new PassThrough();
    const owned = new FakeOwnedProcess(42, "tool", output);
    context.startProcess = () => Promise.resolve(owned);
    const starter = new RuntimeProcessStarter(context, "/work", "linux");

    const child = starter.start(new ProcessCommand("tool", ["--flag"]), { KEPT: "1", "=C:": "C:\\", MISSING: undefined }, null);
    await once(child, "spawn");
    const read = once(child.stdout, "data");
    output.write("hello");
    const [chunk]: unknown[] = await read;
    Assert.isInstanceOf(chunk, Buffer);
    const exited = once(child, "exit");
    await child.stopAsync();
    const [code, signal]: unknown[] = await exited;

    Assert.areEqual(42, child.pid);
    Assert.areEqual("hello", chunk.toString());
    Assert.areEqual(1, owned.stops);
    Assert.isNull(code);
    Assert.areEqual("SIGTERM", signal);
    Assert.areEqual("tool", context.requests[0]?.program);
    Assert.areEqual("--flag", context.requests[0]?.arguments.join(" "));
    Assert.areEqual("/work", context.requests[0]?.workingFolder);
    Assert.isNull(context.requests[0]?.expectedFolder);
    Assert.areEqual("{\"KEPT\":\"1\"}", JSON.stringify(context.requests[0]?.environment));
    Assert.areEqual(false, context.requests[0]?.isVerbatim);
    Assert.isNull(context.requests[0]?.secretInput);
  }

  @TestMethod
  @TestData(LeftProgramEnd.Ended, true)
  @TestData(LeftProgramEnd.Lost, false)
  public async tellsWhatDesktopCoreSaysAProgramLeftAndHowThatEnded(end: LeftProgramEnd, isGone: boolean): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const output = new PassThrough();
    const program: LeftProgram = { ended: Promise.resolve(end), stopAsync: () => Promise.resolve([7]) };
    context.startProcess = () => Promise.resolve(new FakeOwnedProcess(42, "tool", output, program));
    const child = new RuntimeProcessStarter(context, "/work", "linux").start(new ProcessCommand("tool", []), {}, null);
    await once(child, "spawn");
    const closed = once(child, "close");
    await child.stopAsync();
    await closed;

    const left = await child.left;
    Assert.isNotNull(left);
    const late = Promise.withResolvers<string>();
    left.onOutput(late.resolve);
    output.write("late");

    Assert.areEqual("late", await late.promise);
    Assert.areEqual(isGone, await left.ended);
    Assert.areEqual("7", (await left.stopAsync()).join());
  }

  @TestMethod
  public async handsTheCommandsSecretToDesktopCoreAsASecretInputThatNoRequestTextShows(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    context.startProcess = () => Promise.resolve(new FakeOwnedProcess(7, "claude", new PassThrough()));
    const starter = new RuntimeProcessStarter(context, "/work", "linux");

    const secret = new ProcessSecret("sk-for-desktop");
    const launch = new AbortController();

    const child = starter.start(new ProcessCommand("claude", ["-p"]).withSecret(secret), { KEPT: "1" }, null, launch.signal);
    await once(child, "spawn");
    await child.stopAsync();

    Assert.isInstanceOf(context.requests[0]?.secretInput, SecretInput);
    Assert.isTrue(secret.isSpent);
    Assert.areEqual(launch.signal, context.requests[0]?.signal);
    Assert.isFalse(JSON.stringify(context.requests).includes("sk-for-desktop"));
    Assert.areEqual("-p", context.requests[0]?.arguments.join(" "));
  }

  @TestMethod
  public async refusesASpentSecretWithoutAskingDesktopCore(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const starter = new RuntimeProcessStarter(context, "/work", "linux");
    const secret = new ProcessSecret("sk-spent");
    secret.take();

    const child = starter.start(new ProcessCommand("claude", []).withSecret(secret), {}, null);
    const [error] = await once(child, "error");

    Assert.isInstanceOf(error, Error);
    Assert.areEqual(ProvidersResources.processSecretSpent, error.message);
    Assert.areEqual(0, context.requests.length);
  }

  @TestMethod
  public leavesTheCrashHandlerPipeOutOfAProgramsEnvironment(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const starter = new RuntimeProcessStarter(context, "/work", "linux");

    starter.start(new ProcessCommand("tool", []), { KEPT: "1", CHROME_CRASHPAD_PIPE_NAME: "pipe" }, null).on("error", () => {});

    Assert.areEqual("{\"KEPT\":\"1\"}", JSON.stringify(context.requests[0]?.environment));
  }

  @TestMethod
  public startsAProgramOnWindowsWithCmdAndNodeLookingOnlyInPathNotItsWorkingFolder(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const starter = new RuntimeProcessStarter(context, "/work", "win32");

    starter.start(new ProcessCommand("tool", []), { KEPT: "1" }, null).on("error", () => {});

    Assert.areEqual("{\"KEPT\":\"1\",\"NoDefaultCurrentDirectoryInExePath\":\"1\"}", JSON.stringify(context.requests[0]?.environment));
  }

  @TestMethod
  public async asksDesktopCoreForVerbatimArgumentsWhenTheCommandIsVerbatim(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const starter = new RuntimeProcessStarter(context, "/work", "linux");

    const child = starter.start(new ProcessCommand("cmd.exe", ["/d", "/s", "/c", "\"echo \"a b\"\""], null, true), {}, null);
    await once(child, "error");

    Assert.areEqual(true, context.requests[0]?.isVerbatim);
    Assert.areEqual("/d|/s|/c|\"echo \"a b\"\"", context.requests[0]?.arguments.join("|"));
  }

  @TestMethod
  public async readsTheCurrentEnvironmentFromDesktopCoreForEachStartInPlaceOfTheOneTeamRunStartedWith(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const starter = new RuntimeProcessStarter(context, "/work", "linux");
    const before = { SET_SINCE: "before" };
    context.environment = before;

    const first = await starter.readEnvironmentAsync({ OWN: "1" });
    first["SET_SINCE"] = "changed by a provider";
    context.environment = { SET_SINCE: "after" };
    const next = await starter.readEnvironmentAsync({ OWN: "1" });

    Assert.areEqual("{\"SET_SINCE\":\"after\"}", JSON.stringify(next));
    Assert.areEqual("before", before.SET_SINCE);
  }

  @TestMethod
  public async reportsARefusedStartAsAnErrorInItsOwnFolder(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const starter = new RuntimeProcessStarter(context, "/work", "linux");

    const refused = starter.start(new ProcessCommand("tool", []), {}, "/project");
    const [error]: unknown[] = await once(refused, "error");
    Assert.isInstanceOf(error, Error);
    context.startProcess = () => Promise.reject("not an error");
    const odd = starter.start(new ProcessCommand("tool", []), {}, null);
    const [oddError]: unknown[] = await once(odd, "error");

    Assert.areEqual("The fixture starts no programs.", error.message);
    Assert.areEqual("/project", context.requests[0]?.workingFolder);
    Assert.isInstanceOf(oddError, ProcessNotStartedException);
    Assert.areEqual("Noldova Desktop refused to start the program tool with a value that isn't an error.", oddError.message);
    Assert.areEqual("not an error", oddError.cause);
  }

  @TestMethod
  public async logsARefusedStartByItsProgramProviderAndKindButNeverItsText(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const starter = new RuntimeProcessStarter(context, "/work", "linux");
    const prompt = "Summarize the plan in secret.md";
    const provider = "0192f3a4-5b6c-7d8e-9f01-23456789abcd";

    context.startProcess = () => Promise.reject(Object.assign(new Error(prompt), { code: "ENOENT" }));
    await once(starter.start(new ProcessCommand(join("tools", "bin", "agent.exe"), [prompt], new ProcessOrigin("codex", provider)), {}, null), "error");
    context.startProcess = () => Promise.reject(prompt);
    await once(starter.start(new ProcessCommand("agent", [], new ProcessOrigin("claude", null)), {}, null), "error");
    await once(starter.start(new ProcessCommand("unzip", [prompt]), {}, null), "error");

    Assert.areEqual([
      "The provider program agent.exe of codex for the provider ending in \"23456789abcd\" could not start: Error ENOENT.",
      "The provider program agent of claude for no provider could not start: string.",
      "The program unzip could not start: string."
    ].join("\n"), context.lines.join("\n"));
    Assert.isFalse(context.lines.some(t => t.includes(prompt) || t.includes(provider)));
  }

  @TestMethod
  public async endsARefusedStartAfterItsErrorSoAStopAfterItReturns(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const starter = new RuntimeProcessStarter(new RecordingPartContext("/module", database, "/work"), "/work", "linux");
    const events: string[] = [];
    const closed = Promise.withResolvers<void>();

    const refused = starter.start(new ProcessCommand("tool", []), {}, null);
    refused.on("error", (error: Error) => events.push(`error ${error.message}`));
    refused.on("close", (code: number | null, signal: string | null) => {
      events.push(`close ${code} ${signal}`);
      closed.resolve();
    });
    await closed.promise;

    Assert.areEqual("error The fixture starts no programs.,close null null", events.join(","));
    Assert.isTrue(refused.hasExited);
    await refused.stopAsync();
  }

  @TestMethod
  public async failsTheRequestsOfAnAcpClientWhoseStartDesktopCoreRefusesAndStopsIt(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const starter = new RuntimeProcessStarter(new RecordingPartContext("/module", database, "/work"), "/work", "linux");
    const client = new AcpClient(new ProcessCommand("agent", []), {}, "/work", starter, RuntimeProcessStarterTests.TIMINGS);

    client.start();
    await Assert.throwsAsync(() => client.request("initialize", {}), Error);
    await client.stop();
  }

  @TestMethod
  public async failsAClaudeQueryWhoseStartDesktopCoreRefuses(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database, "/work");
    const starter = new RuntimeProcessStarter(context, "/work", "linux");
    const query = new AgentSdkQueryFactory(starter).start("hello", {
      env: {},
      pathToClaudeCodeExecutable: process.execPath,
      settingSources: [],
      strictMcpConfig: true,
      mcpServers: {}
    }, new ProcessOrigin("claude", "0192f3a4-5b6c-7d8e-9f01-23456789abcd"), null);

    try {
      await Assert.throwsAsync(async () => {
        for await (const message of query)
          Assert.isDefined(message);
      }, Error);
    }
    finally {
      query.close();
    }
    Assert.isTrue(context.lines.some(t => t.includes("of claude for the provider ending in \"23456789abcd\" could not start")), context.lines.join("\n"));
  }
}
