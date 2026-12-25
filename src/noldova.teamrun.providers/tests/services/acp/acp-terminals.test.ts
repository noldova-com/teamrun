/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PassThrough } from "node:stream";
import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { LeftWork, type TaskEnd, type TaskStart } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { BackgroundTaskStatus } from "@noldova/teamrun.protocol";
import { AcpRequestException, AcpTerminals, type IProcessTree, Resources, StartedProcess } from "@noldova/teamrun.providers";

import { HeldProcessStarter } from "../../fixtures/held-process-starter.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { SettledProcessTree } from "../../fixtures/settled-process-tree.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

class HeldTaskListener extends RecordingTurnListener {
  public heldStart: Promise<void> | null = null;

  public override async onTaskStartedAsync(start: TaskStart): Promise<void> {
    await super.onTaskStartedAsync(start);
    if (!Object.isNull(this.heldStart))
      await this.heldStart;
  }

  public override async onTaskEndedAsync(end: TaskEnd): Promise<void> {
    await super.onTaskEndedAsync(end);
    throw new Error("Ended unread");
  }
}

@TestClass
export class AcpTerminalsTests {
  @TestMethod
  public async answersWithTheExitAndTheWholeOutputWhileAProgramTheCommandLeftHoldsItsOutput(): Promise<void> {
    const starter = new HeldProcessStarter();
    const tree = new SettledProcessTree();
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", starter, new ManualTimer(), process.cwd(), () => ({}), null, tree, "linux");
    let stops = 0;
    const left = new LeftWork(new Promise(() => undefined), () => {
      stops++;
      return Promise.resolve([]);
    }, () => undefined);
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
    const created = await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: "node" }));
    const terminal = { sessionId: "s", terminalId: JsonReader.fromValue(created).readNonBlankString("terminalId") };

    starter.end(3, "last", String.empty, left);
    const exit = await terminals.request("r", "terminal/wait_for_exit", JsonReader.fromValue(terminal));
    const shown = JsonReader.fromValue(await terminals.request("r", "terminal/output", JsonReader.fromValue(terminal)));

    Assert.areEqual(JSON.stringify({ exitCode: 3, signal: null }), JSON.stringify(exit));
    Assert.areEqual("last", shown.readString("output"));
    await terminals.request("r", "terminal/release", JsonReader.fromValue(terminal));
    const released = stops;
    await terminals.stopAll();
    terminals.endAll();
    Assert.areEqual("[0,1,[]]", JSON.stringify([released, stops, tree.asked]));
  }

  @TestMethod
  public async stopsAllWhenWhatACommandLeftCannotBeListedOrEndedAndAsksForThatOnce(): Promise<void> {
    const starter = new HeldProcessStarter();
    const tree = new SettledProcessTree();
    let asked = 0;
    const left = new LeftWork(new Promise(() => undefined), () => {
      asked++;
      return Promise.reject(new Error("The programs can't be listed."));
    }, () => undefined);
    const listener = new RecordingTurnListener();
    listener.taskStartFailure = new Error("The chat is gone.");
    const terminals = new AcpTerminals(listener, "Agent", starter, new ManualTimer(), process.cwd(), () => ({}), null, tree, "linux");
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
    const created = await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: "node" }));
    const terminalId = JsonReader.fromValue(created).readNonBlankString("terminalId");
    starter.end(0, String.empty, String.empty, left);
    await terminals.request("r", "terminal/wait_for_exit", JsonReader.fromValue({ sessionId: "s", terminalId }));

    await terminals.stopAll();
    await terminals.stopAll();

    Assert.areEqual(1, asked);
    Assert.areEqual(1, listener.taskStarts.length);
  }

  @TestMethod
  public async listsWhatACommandLeftAsARowOfItsOwnThatGoesOnAfterASessionWhoseOutputItDoesNotHold(): Promise<void> {
    const starter = new HeldProcessStarter();
    const listener = new RecordingTurnListener();
    const timer = new ManualTimer();
    const terminals = new AcpTerminals(listener, "Agent", starter, timer, process.cwd(), () => ({}), null, new SettledProcessTree(), "linux");
    const ended = Promise.withResolvers<boolean>();
    let stops = 0;
    const left = new LeftWork(ended.promise, () => {
      stops++;
      ended.resolve(true);
      return Promise.resolve([]);
    }, write => write("late"));
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
    const created = await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: "node" }));
    const terminalId = JsonReader.fromValue(created).readNonBlankString("terminalId");
    const launched = new Date(timer.now()).toISOString();
    await Wait.until(() => !Object.isUndefined(starter.started.pid), "The command didn't start.");
    timer.advance(60_000);
    starter.output.end();
    starter.errors.end();
    await Promise.all([starter.started.stdout, starter.started.stderr].map(t => t.readableEnded ? null : once(t, "end")));
    starter.started.end(0, null, Promise.resolve(left));
    await terminals.request("r", "terminal/wait_for_exit", JsonReader.fromValue({ sessionId: "s", terminalId }));
    await Wait.until(() => listener.taskStarts.length === 1, "What the command left wasn't listed.");
    const [start] = listener.taskStarts;
    Assert.isDefined(start);
    await terminals.stopAll();
    const afterSession = stops;
    await start.stop();
    await Wait.until(() => listener.taskEnds.length === 1, "The end of what the command left wasn't reported.");

    Assert.areEqual(JSON.stringify([`${terminalId}:left`, "node", launched, true]), JSON.stringify([start.taskId, start.command, start.leftSince, start.isLeft]));
    Assert.areEqual(JSON.stringify([{ taskId: `${terminalId}:left`, text: "late" }]), JSON.stringify(listener.taskOutputs));
    Assert.areEqual(JSON.stringify([0, 1]), JSON.stringify([afterSession, stops]));
    Assert.areEqual(BackgroundTaskStatus.Stopped, listener.taskEnds.map(t => t.status).join());
  }

  @TestMethod
  public async endsWhatACommandLeftByTheTimeItEndedWhenItEndsWhileAStopLooksForIt(): Promise<void> {
    const timer = new ManualTimer();
    const started = new StartedProcess();
    const bounds: number[] = [];
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(),
      endOwnTree: () => {
        started.end(0, null);
        timer.advance(60_000);
        return Promise.resolve(false);
      },
      endLeftovers: (_processId, _launched, exited) => { bounds.push(exited); return Promise.resolve(); } };
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: () => started, readEnvironmentAsync: own => Promise.resolve(own) }, timer,
      process.cwd(), () => ({}), null, tree, "linux");
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
    await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: "node" }));
    started.attach(7, new PassThrough(), new PassThrough(), new PassThrough(), () => Promise.resolve());

    await terminals.stopAll();

    Assert.areNotEqual(timer.now(), started.endedAt);
    Assert.areEqual(JSON.stringify([started.endedAt]), JSON.stringify(bounds));
  }

  @TestMethod
  public async showsOutputThatArrivesWhileItsStartIsShownAfterItAndFailsTheChannelWhenItsEndCannotBeShown(): Promise<void> {
    const listener = new HeldTaskListener();
    const held = Promise.withResolvers<void>();
    listener.heldStart = held.promise;
    const started = new StartedProcess();
    const output = new PassThrough();
    const errors = new PassThrough();
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endOwnTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(),
      endLeftovers: () => Promise.resolve() };
    const terminals = new AcpTerminals(listener, "Agent", { start: () => started, readEnvironmentAsync: own => Promise.resolve(own) }, new ManualTimer(), process.cwd(), () => ({}), null, tree,
      "linux");
    let settled = 0;
    const failures: unknown[] = [];
    terminals.begin("s", () => settled++, t => failures.push(t), () => Promise.resolve(true));
    const created = await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: "node" }));
    const terminalId = JsonReader.fromValue(created).readNonBlankString("terminalId");
    started.attach(7, new PassThrough(), output, errors, () => Promise.resolve());

    const following = terminals.noteAsync("session/update", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call_update", status: "completed",
      content: [{ type: "terminal", terminalId }] } }));
    await Wait.until(() => listener.taskStarts.length === 1, "The task did not start.");
    const seen = once(started.stdout, "data");
    output.write("late");
    await seen;
    const whileHeld = listener.taskOutputs.length;
    held.resolve();
    await following;
    output.end();
    errors.end();
    started.end(1, null);
    await Wait.until(() => failures.length === 1, "The channel was not failed.");

    Assert.areEqual(0, whileHeld);
    Assert.areEqual(JSON.stringify([[terminalId, "late"]]), JSON.stringify(listener.taskOutputs.map(t => [t.taskId, t.text])));
    Assert.areEqual(JSON.stringify([terminalId]), JSON.stringify(listener.taskEnds.map(t => t.taskId)));
    const [failure] = failures;
    Assert.isInstanceOf(failure, Error);
    Assert.areEqual("Ended unread", failure.message);
    Assert.areEqual(1, settled);
    Assert.isTrue(terminals.isIdle);
  }

  @TestMethod
  public async killsATerminalByEndingTheTreeItStartedFromItsSpawnAnswersOnceItHasExitedAndNeitherSweepsNorStopsItAfter(): Promise<void> {
    const timer = new ManualTimer();
    const started = new StartedProcess();
    const asked: (readonly [number, number])[] = [];
    const after: string[] = [];
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(),
      endOwnTree: (processId, startedBy) => { asked.push([processId, startedBy]); return Promise.resolve(true); },
      endLeftovers: () => { after.push("leftovers"); return Promise.resolve(); } };
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: () => started, readEnvironmentAsync: own => Promise.resolve(own) }, timer, process.cwd(),
      () => ({}), null, tree, "linux");
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
    const created = await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: "node" }));
    const terminalId = JsonReader.fromValue(created).readNonBlankString("terminalId");
    timer.advance(5);
    const spawned = timer.now();
    started.attach(7, new PassThrough(), new PassThrough(), new PassThrough(), () => { after.push("stop"); return Promise.resolve(); });
    timer.advance(5);

    let answered = false;
    const killing = terminals.request("r", "terminal/kill", JsonReader.fromValue({ sessionId: "s", terminalId })).finally(() => { answered = true; });
    await Wait.until(() => asked.length === 1, "The tree was not ended.");
    await new Promise(resolve => setImmediate(resolve));
    const beforeExit = answered;
    started.end(null, "SIGTERM");
    const killed = await killing;

    Assert.areEqual(JSON.stringify([false, {}, [[7, spawned]], []]), JSON.stringify([beforeExit, killed, asked, after]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async stopsATerminalOnWindowsWithoutWaitingForTheListOfItsTreeAndStillLooksForWhatItLeft(ends: boolean): Promise<void> {
    const started = new StartedProcess();
    const listing = Promise.withResolvers<boolean>();
    const tree = new SettledProcessTree();
    tree.endOwnTree = () => {
      tree.asked.push("endOwnTree");
      return listing.promise;
    };
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: () => started, readEnvironmentAsync: own => Promise.resolve(own) }, new ManualTimer(),
      process.cwd(), () => ({}), null, tree, "win32");
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
    await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: process.execPath }));
    started.attach(7, new PassThrough(), new PassThrough(), new PassThrough(), () => {
      tree.asked.push("stop");
      started.end(null, "SIGTERM");
      return Promise.resolve();
    });

    await terminals.stopAll();
    const stopped = [...tree.asked];
    listing.resolve(ends);
    await new Promise(resolve => setImmediate(resolve));

    Assert.areEqual(JSON.stringify([["endOwnTree", "stop"], ["endOwnTree", "stop", ...ends ? [] : ["endLeftovers"]]]), JSON.stringify([stopped, tree.asked]));
  }

  @TestMethod
  public async settlesAStopWhoseTreeCannotBeListed(): Promise<void> {
    const started = new StartedProcess();
    const tree = new SettledProcessTree();
    tree.endOwnTree = () => {
      tree.asked.push("endOwnTree");
      return Promise.reject(new Error("The programs can't be listed."));
    };
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: () => started, readEnvironmentAsync: own => Promise.resolve(own) }, new ManualTimer(),
      process.cwd(), () => ({}), null, tree, "linux");
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
    await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: process.execPath }));
    started.attach(7, new PassThrough(), new PassThrough(), new PassThrough(), () => Promise.resolve());

    await terminals.stopAll();
    terminals.endAll();
    await new Promise(resolve => setImmediate(resolve));

    Assert.areEqual(JSON.stringify(["endOwnTree", "endOwnTree"]), JSON.stringify(tree.asked));
  }

  @TestMethod
  public async stopsATerminalWhoseProcessHasNotStartedOnceItStarts(): Promise<void> {
    const started = new StartedProcess();
    const tree = new SettledProcessTree();
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: () => started, readEnvironmentAsync: own => Promise.resolve(own) }, new ManualTimer(),
      process.cwd(), () => ({}), null, tree, "win32");
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
    await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: process.execPath }));

    const stopping = terminals.stopAll();
    started.attach(7, new PassThrough(), new PassThrough(), new PassThrough(), () => {
      tree.asked.push("stop");
      started.end(null, "SIGTERM");
      return Promise.resolve();
    });
    await stopping;

    Assert.areEqual(JSON.stringify(["stop"]), JSON.stringify(tree.asked));
  }

  @TestMethod
  public async answersAKillOnceItsExitWaitHasPassedWhenTheEndedProcessShowsNoExit(): Promise<void> {
    const timer = new ManualTimer();
    const started = new StartedProcess();
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endOwnTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(),
      endLeftovers: () => Promise.resolve() };
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: () => started, readEnvironmentAsync: own => Promise.resolve(own) }, timer,
      process.cwd(), () => ({}), null, tree, "linux");
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
    const created = await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: "node" }));
    const terminalId = JsonReader.fromValue(created).readNonBlankString("terminalId");
    started.attach(7, new PassThrough(), new PassThrough(), new PassThrough(), () => Promise.resolve());

    let answered = false;
    const killing = terminals.request("r", "terminal/kill", JsonReader.fromValue({ sessionId: "s", terminalId })).finally(() => { answered = true; });
    await Wait.until(() => timer.pendingWithin(Resources.acpTerminalExitWait) === 1, "The kill did not wait for the exit.");
    timer.advance(Resources.acpTerminalExitWait - 1);
    await new Promise(resolve => setImmediate(resolve));
    const beforeWait = answered;
    timer.advance(1);
    const killed = await killing;

    Assert.areEqual(JSON.stringify([false, {}]), JSON.stringify([beforeWait, killed]));
  }

  @TestMethod
  public async showsWhyATerminalsCommandFailedToStartAndEndsItWithNoExitCodeThoughTheProcessGaveOne(): Promise<void> {
    const started = new StartedProcess();
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endOwnTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(),
      endLeftovers: () => Promise.resolve() };
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: () => started, readEnvironmentAsync: own => Promise.resolve(own) }, new ManualTimer(),
      process.cwd(), () => ({}), null, tree, "linux");
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
    const created = await terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: "node" }));
    const terminalId = JsonReader.fromValue(created).readNonBlankString("terminalId");

    started.fail(new Error("spawn node EACCES"));
    started.end(-4092, null);
    const exited = await terminals.request("r", "terminal/wait_for_exit", JsonReader.fromValue({ sessionId: "s", terminalId }));
    const output = await terminals.request("r", "terminal/output", JsonReader.fromValue({ sessionId: "s", terminalId }));

    Assert.areEqual(JSON.stringify([{ exitCode: null, signal: null }, `spawn node EACCES${Resources.lineSeparator}`]),
      JSON.stringify([exited, JsonReader.fromValue(output).readString("output")]));
  }

  @TestMethod
  public async runsACommandNamedWithoutAFolderOnWindowsOnlyFromTheTurnsPathAndRefusesOneOnlyTheChatsFolderHolds(): Promise<void> {
    using directory = new TemporaryDirectory();
    const bin = directory.resolve("bin");
    mkdirSync(bin);
    writeFileSync(directory.resolve("git.exe"), "");
    writeFileSync(path.join(bin, "git.exe"), "");
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endOwnTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(),
      endLeftovers: () => Promise.resolve() };
    const starts: string[] = [];
    const terminalsWith = (folders: string): AcpTerminals => {
      const made = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: command => { starts.push(command.executable); return new StartedProcess(); },
        readEnvironmentAsync: own => Promise.resolve(own) }, new ManualTimer(), directory.path, () => ({ PATH: folders, PATHEXT: ".exe" }), null, tree, "win32");
      made.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
      return made;
    };
    const create = { sessionId: "s", command: "git", args: ["status"], env: [{ name: "PATH", value: directory.path }] };

    await terminalsWith(bin).request("r", "terminal/create", JsonReader.fromValue(create));
    const refused = await Assert.throwsAsync(() => terminalsWith(".").request("r", "terminal/create", JsonReader.fromValue(create)), AcpRequestException);

    Assert.areEqual(JSON.stringify([[`${path.join(bin, "git")}.exe`], -32602, Resources.formatCommandNotOnPath("git")]),
      JSON.stringify([starts, refused.code, refused.message]));
  }

  @TestMethod
  public async startsNothingForACreateItsAuthorizeDeclines(): Promise<void> {
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endOwnTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(),
      endLeftovers: () => Promise.resolve() };
    let starts = 0;
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: () => {
      starts++;
      return new StartedProcess();
    }, readEnvironmentAsync: own => Promise.resolve(own) }, new ManualTimer(), process.cwd(), () => ({}), null, tree, "linux");
    const asked: string[] = [];
    terminals.begin("s", () => undefined, () => undefined, (launch, id) => {
      asked.push(`${id}|${launch.commandLine}|${launch.directory}|${launch.folder}`);
      return Promise.resolve(false);
    });

    const create = JsonReader.fromValue({ sessionId: "s", command: "node", args: ["-v"] });
    const refused = await Assert.throwsAsync(() => terminals.request("r7", "terminal/create", create), AcpRequestException);

    Assert.areEqual(JSON.stringify([[`r7|node -v|${process.cwd()}|${process.cwd()}`], 0, -32602, Resources.formatAcpTerminalRefused("Agent", "node -v")]),
      JSON.stringify([asked, starts, refused.code, refused.message]));
  }

  @TestMethod
  public async answersARequestWithAMalformedFieldAsInvalidParams(): Promise<void> {
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endOwnTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(),
      endLeftovers: () => Promise.resolve() };
    const terminals = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: () => new StartedProcess(), readEnvironmentAsync: own => Promise.resolve(own) },
      new ManualTimer(), process.cwd(), () => ({}), null, tree, "linux");
    terminals.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));

    const refused = await Promise.all([{ sessionId: 7, command: "node" }, { sessionId: "s", command: 7 }, { sessionId: "s", terminalId: [] }].map((params, index) =>
      Assert.throwsAsync(() => terminals.request("r", index === 2 ? "terminal/output" : "terminal/create", JsonReader.fromValue(params)),
        AcpRequestException)));

    Assert.areEqual(JSON.stringify([-32602, -32602, -32602]), JSON.stringify(refused.map(t => t.code)));
  }

  @TestMethod
  public async refusesAFolderInsideTheChatsFolderThatLinksOutsideItAndTakesOneNotMadeYetByItsPath(): Promise<void> {
    using directory = new TemporaryDirectory();
    using outside = new TemporaryDirectory();
    const inner = directory.resolve("inner");
    const link = directory.resolve("link");
    const missing = directory.resolve("missing");
    mkdirSync(inner);
    symlinkSync(outside.path, link, "junction");
    const tree: IProcessTree = { endTree: () => Promise.resolve(true), endOwnTree: () => Promise.resolve(true), endDescendants: () => Promise.resolve(),
      endLeftovers: () => Promise.resolve() };
    const starts: string[] = [];
    const terminalsIn = (folder: string): AcpTerminals => {
      const made = new AcpTerminals(new RecordingTurnListener(), "Agent", { start: (_command, _environment, cwd) => { starts.push(cwd ?? ""); return new StartedProcess(); },
        readEnvironmentAsync: own => Promise.resolve(own) }, new ManualTimer(), folder, () => ({}), null, tree, "linux");
      made.begin("s", () => undefined, () => undefined, () => Promise.resolve(true));
      return made;
    };
    const create = (terminals: AcpTerminals, cwd: string): Promise<JsonValue> =>
      terminals.request("r", "terminal/create", JsonReader.fromValue({ sessionId: "s", command: "node", cwd }));

    await create(terminalsIn(directory.path), inner);
    await create(terminalsIn(directory.path), missing);
    const refused = await Assert.throwsAsync(() => create(terminalsIn(directory.path), link), AcpRequestException);
    const away = await Assert.throwsAsync(() => create(terminalsIn(missing), outside.path), AcpRequestException);

    Assert.areEqual(JSON.stringify([[inner, missing], -32602, Resources.formatAcpTerminalOutside("Agent", link), -32602]),
      JSON.stringify([starts, refused.code, refused.message, away.code]));
   }
}
