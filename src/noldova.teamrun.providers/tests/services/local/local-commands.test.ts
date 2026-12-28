/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { once } from "node:events";
import { PassThrough } from "node:stream";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { LeftWork, SharedMcpSelection, SharedMcpValues, TurnOutcome, type TurnResult, TurnTools, WakeReach, WakeTurn } from "@noldova/teamrun.core";
import { BackgroundTaskStatus, type Provider } from "@noldova/teamrun.protocol";
import { Resources } from "@noldova/teamrun.providers";

import { HeldOutput } from "../../fixtures/held-output.fixture.js";
import { HttpMcpServer } from "../../fixtures/http-mcp-server.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { SettledProcessTree } from "../../fixtures/settled-process-tree.fixture.js";
import { SharedChat } from "../../fixtures/shared-chat.fixture.js";
import { StdioMcpServer } from "../../fixtures/stdio-mcp-server.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import type { ILocalChatServerAnswer } from "../../interfaces/i-local-chat-server-answer.js";

@TestClass
export class LocalCommandsTests {
  private static readonly LIMIT: number = 120_000;
  private static readonly STOP_LIMIT: number = 5000;

  @TestMethod
  public async goesOnInTheBackgroundPastItsLimitAndTellsTheModelTheEndInANewReplyAsync(): Promise<void> {
    await using chat = await SharedChat.startWithCommandLimitAsync(LocalCommandsTests.LIMIT, LocalCommandsTests.run("begun", "finished"), { text: "Waiting." }, { text: "It finished." });
    const wake = new WakeTurn({ WAKE: "1" });
    chat.listener.wakeTurns.push(wake);

    const replying = chat.runAsync([], { mode: "allow-all" });
    await Wait.untilOrSettled(() => chat.listener.movables.length === 1, replying);
    const early = chat.timer.pendingWithin(LocalCommandsTests.LIMIT - 1);
    chat.timer.advance(LocalCommandsTests.LIMIT);
    const first = await replying;
    const running = chat.listener.taskStarts.length;
    LocalCommandsTests.release(chat);
    await LocalCommandsTests.endedAsync(chat);
    const woken = await LocalCommandsTests.followAsync(wake);

    Assert.areEqual(0, early);
    const told = chat.toldAt(1);
    Assert.areEqual(TurnOutcome.Completed, first.outcome);
    Assert.areEqual(1, running);
    Assert.isTrue(told.includes("It goes on in the background as command 1."), told);
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, first.nativeSessionId]), JSON.stringify([woken.outcome, woken.nativeSessionId]));
    const prompt = chat.toldAt(2);
    Assert.isTrue(prompt.startsWith("[TeamRun] A command you started in the background has ended."), prompt);
    Assert.isTrue(prompt.includes("finished\n[exit code 0]"), prompt);
    Assert.areEqual(JSON.stringify([[BackgroundTaskStatus.Completed, 0]]), JSON.stringify(chat.listener.taskEnds.map(t => [t.status, t.exitCode])));
    Assert.isTrue(chat.listener.taskOutputs.map(t => t.text).join(String.empty).includes("begun"));
    Assert.areEqual(JSON.stringify([chat.listener.taskStarts[0]?.taskId]), JSON.stringify(chat.listener.owedTasks));
    Assert.areEqual(JSON.stringify([true]), JSON.stringify(chat.listener.wakes.map(t => t.waitsItsTurn)));
  }

  @TestMethod
  public async tellsTheModelTheResultWhileAProgramTheCommandLeftHoldsItsOutputAsync(): Promise<void> {
    using held = new HeldOutput();
    const start = process.platform === "win32" ? "& " : String.empty;
    await using chat = await SharedChat.startWithTreeAsync(new SettledProcessTree(),
      SharedChat.call("run_command", { command: `${start}"${process.execPath}" "${held.script}"` }), { text: "Done." });

    const result = await chat.runAsync([], { mode: "allow-all" });

    const told = chat.toldAt(1);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.isTrue(told.replaceAll("\r", String.empty).endsWith(`${HeldOutput.END}\n[exit code 0]`), told.slice(-200));
    Assert.isTrue(held.isHeld);
  }

  @TestMethod
  public async waitsAsLongAsTheModelAsksForACommandsResultAsync(): Promise<void> {
    await using chat = await SharedChat.startWithCommandLimitAsync(LocalCommandsTests.LIMIT, LocalCommandsTests.run("begun", "finished", { wait_seconds: 600 }));

    const running = chat.runAsync([], { mode: "allow-all" });
    await Wait.untilOrSettled(() => chat.listener.movables.length === 1, running);
    const waits = [chat.timer.pendingWithin(599_999), chat.timer.pendingWithin(600_000)];
    LocalCommandsTests.release(chat);
    await running;

    Assert.areEqual(JSON.stringify([0, 1]), JSON.stringify(waits));
    Assert.areEqual("begun\nfinished\n[exit code 0]", chat.toldAt(1).replaceAll("\r", String.empty));
    Assert.areEqual(JSON.stringify([false]), JSON.stringify(chat.listener.settledAfter.map(t => JsonReader.fromValue(t?.payload ?? {}).toJson()["isError"])));
    Assert.areEqual(0, chat.listener.taskStarts.length);
    Assert.areEqual(JSON.stringify([1, 1]), JSON.stringify([chat.listener.movables.length, chat.listener.settledCommands.length]));
  }

  @TestMethod
  public async readsABackgroundCommandsNewOutputAndWaitsForItsEndWithoutWakingAfterAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }),
      SharedChat.call("read_command", { command_id: "1" }), SharedChat.call("read_command", { command_id: "1", wait_seconds: 60 }),
      SharedChat.call("read_command", { command_id: 1 }), { text: "Done." }, SharedChat.call("read_command", { command_id: "1" }), { text: "Done again." });
    chat.server.countTokens = () => {
      if (chat.server.bodies.length === 3)
        chat.starter.signal("go");
      return 10;
    };

    const first = await chat.runAsync([], { mode: "allow-all" });
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });

    Assert.isTrue(chat.toldAt(1).startsWith("Running in the background as command 1."), chat.toldAt(1));
    Assert.isTrue(/\[still running after \d+ s\]$/u.test(chat.toldAt(2)), chat.toldAt(2));
    Assert.isTrue(chat.toldAt(3).includes("finished"), chat.toldAt(3));
    Assert.isTrue(chat.toldAt(3).includes("[exit code 0]"), chat.toldAt(3));
    Assert.areEqual(JSON.stringify(["[exit code 0]", "[exit code 0]"]), JSON.stringify([4, 6].map(t => chat.toldAt(t))));
    Assert.areEqual(0, chat.listener.wakes.length);
  }

  @TestMethod
  public async stopsABackgroundCommandTheModelOrThePersonStopsAndStartsNoReplyForItAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(LocalCommandsTests.run("begun", "finished", { background: true }), SharedChat.call("stop_command", { command_id: "1" }),
      LocalCommandsTests.run("again", "finished", { background: true }), { text: "Done." });

    await chat.runAsync([], { mode: "allow-all" });
    await chat.listener.taskStarts[1]?.stop();
    await chat.listener.taskStarts[1]?.stop();
    await Wait.reachAsync(() => chat.listener.taskEnds.length === 2, "The commands didn't end.");

    Assert.isTrue(chat.toldAt(2).endsWith("[stopped]"), chat.toldAt(2));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped, BackgroundTaskStatus.Stopped]), JSON.stringify(chat.listener.taskEnds.map(t => t.status)));
    Assert.areEqual(0, chat.listener.wakes.length);
  }

  @TestMethod
  public async movesARunningCommandToTheBackgroundWhenThePersonAsksAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(SharedChat.call("run_command",
      { command: "wait say; echo begun; wait go" }), { text: "Moved." });

    const running = chat.runAsync([], { mode: "allow-all" });
    await Wait.untilOrSettled(() => chat.listener.movables.length === 1, running);
    const output = chat.starter.processes[0]?.stdout;
    const written = Object.isUndefined(output) ? Promise.resolve([]) : once(output, "data");
    chat.starter.signal("say");
    await written;
    const moved = await chat.listener.movables[0]?.move();
    await running;

    Assert.isTrue(moved === true);
    Assert.isTrue(chat.toldAt(1).includes("as command 1."), chat.toldAt(1));
    Assert.isTrue(chat.toldAt(1).includes("begun"), chat.toldAt(1));
    Assert.isTrue(chat.listener.taskOutputs[0]?.text.includes("begun") === true);
    Assert.areEqual(JSON.stringify([1, 1]), JSON.stringify([chat.listener.taskStarts.length, chat.listener.settledCommands.length]));
    Assert.areEqual(JSON.stringify([false]), JSON.stringify(chat.listener.settledAfter.map(t => JsonReader.fromValue(t?.payload ?? {}).hasField("isError"))));
  }

  @TestMethod
  public async tellsTheModelWithItsNextStepOfACommandThatEndedDuringTheReplyAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Looking.", ...SharedChat.call("list_files", { path: "." }) },
      { text: "Done." });
    const held = Promise.withResolvers<void>();
    chat.listener.heldDetail = held.promise;
    chat.listener.heldDetailText = "Looking.";

    const running = chat.runAsync([], { mode: "allow-all" });
    await chat.listener.textAsync("Looking.");
    chat.starter.signal("go");
    await LocalCommandsTests.endedAsync(chat);
    held.resolve();
    await running;

    Assert.isTrue(chat.toldAt(2).includes("[TeamRun] A command you started in the background has ended."), chat.toldAt(2));
    Assert.areEqual(JSON.stringify([0, 1]), JSON.stringify([chat.listener.wakes.length, chat.listener.droppedTasks.length]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async tellsTheModelWithTheNextMessageWhenNoReplyCouldStartAsync(fails: boolean): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." }, { text: "Done." });
    if (fails)
      chat.listener.wakeFailures.push(new Error("The chat is gone."));

    const first = await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await LocalCommandsTests.endedAsync(chat);
    await Wait.reachAsync(() => chat.listener.wakes.length === 1, "No reply was asked for.");
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });

    Assert.isTrue(chat.toldAt(2).startsWith("[TeamRun]"), chat.toldAt(2));
    Assert.isTrue(chat.toldAt(2).endsWith("\n\nGo."), chat.toldAt(2));
  }

  @TestMethod
  public async startsNoReplyForACommandThatEndedDuringAStoppedReplyAndTellsItWithTheNextMessageAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Looking." }, { text: "Done." });
    const held = Promise.withResolvers<void>();
    chat.listener.heldDetail = held.promise;
    chat.listener.heldDetailText = "Looking.";
    const stop = new AbortController();

    const running = chat.runAsync([], { mode: "allow-all", signal: stop.signal });
    await chat.listener.textAsync("Looking.");
    chat.starter.signal("go");
    await LocalCommandsTests.endedAsync(chat);
    stop.abort();
    held.resolve();
    const stopped = await running;
    const dropped = chat.listener.droppedTasks.length;
    await chat.runAsync([], { mode: "allow-all", resume: stopped.nativeSessionId });

    Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome);
    Assert.areEqual(JSON.stringify([1, 1, 0]), JSON.stringify([dropped, chat.listener.droppedTasks.length, chat.listener.wakes.length]));
    Assert.isTrue(chat.toldAt(2).startsWith("[TeamRun]"), chat.toldAt(2));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async saysWhetherTheReplyBeforeAnEndWasStoppedSoAWaitingMessageGoesFirstAsync(stopped: boolean): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("one", "first", { background: true }),
      SharedChat.call("run_command", { command: "wait later; echo second", background: true }), { text: "Looking." }, { text: "Done." });
    const held = Promise.withResolvers<void>();
    chat.listener.heldDetail = held.promise;
    chat.listener.heldDetailText = "Looking.";
    const stop = new AbortController();

    const running = chat.runAsync([], { mode: "allow-all", signal: stop.signal });
    await chat.listener.textAsync("Looking.");
    if (stopped)
      stop.abort();
    held.resolve();
    const first = await running;
    chat.starter.signal("go");
    await Wait.reachAsync(() => chat.listener.droppedTasks.length === 1, "The refused reply's end wasn't kept.");
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });
    const told = chat.toldAt(3);
    chat.starter.signal("later");
    await Wait.reachAsync(() => chat.listener.wakes.length === 2, "No reply was asked for the second command.");

    Assert.areEqual(stopped ? TurnOutcome.Interrupted : TurnOutcome.Completed, first.outcome);
    Assert.areEqual(JSON.stringify([stopped, false]), JSON.stringify(chat.listener.wakes.map(t => t.followsStop)));
    Assert.areEqual(JSON.stringify(chat.listener.taskStarts.map(t => [t.taskId])), JSON.stringify(chat.listener.wakes.map(t => t.endedTaskIds)));
    Assert.isTrue(told.includes("first\n[exit code 0]"), told);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async tellsAnEndAgainWithTheNextMessageWhenTheTurnToldItFailedBeforeItsFirstAnswerAsync(woken: boolean): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." }, { error: "The model stopped." },
      { text: "Done." }, { text: "Done again." });
    const wake = new WakeTurn({});
    if (woken)
      chat.listener.wakeTurns.push(wake);

    const first = await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await Wait.reachAsync(() => chat.listener.wakes.length === 1, "No reply was asked for.");
    const again = { mode: "allow-all", resume: first.nativeSessionId };
    const failed = woken ? await LocalCommandsTests.followAsync(wake) : await chat.runAsync([], again);
    await chat.runAsync([], again);
    await chat.runAsync([], again);

    Assert.areEqual(TurnOutcome.Failed, failed.outcome);
    Assert.areEqual(JSON.stringify([true, true, false]), JSON.stringify([2, 3, 4].map(t => chat.toldAt(t).startsWith("[TeamRun]"))));
    Assert.areEqual(1, chat.listener.wakes.length);
  }

  @TestMethod
  public async asksForEachEndedCommandOnlyOnceWhileNoReplyCanStartAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("one", "first", { background: true }),
      SharedChat.call("run_command", { command: "wait later; echo second", background: true }), { text: "Waiting." }, { text: "Done." });

    const first = await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await Wait.reachAsync(() => chat.listener.wakes.length === 1, "No reply was asked for.");
    chat.starter.signal("later");
    await Wait.reachAsync(() => chat.listener.wakes.length === 2, "No reply was asked for the second command.");
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });

    Assert.areEqual(JSON.stringify(chat.listener.taskStarts.map(t => t.taskId)), JSON.stringify(chat.listener.wakes.map(t => t.taskId)));
    Assert.areEqual(JSON.stringify([true, true]), JSON.stringify(["first", "second"].map(t => chat.toldAt(3).includes(`${t}\n[exit code 0]`))));
  }

  @TestMethod
  public async runsNoReplyForAnEndTheMessageBeforeItTookOrOneStoppedBeforeItStartedAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." }, { text: "Taken." });
    const taken = new WakeTurn({});
    chat.listener.wakeTurns.push(taken);

    const first = await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await LocalCommandsTests.endedAsync(chat);
    await Wait.reachAsync(() => chat.listener.wakes.length === 1, "No reply was asked for.");
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });
    const listener = new RecordingTurnListener();
    const woken = await taken.follow(listener, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Completed, woken.outcome);
    Assert.areEqual(JSON.stringify(["The reply before this one already took the command's result, so there was nothing left to do here."]),
      JSON.stringify(listener.details.map(t => t.text)));
    Assert.areEqual(3, chat.server.bodies.length);
  }

  @TestMethod
  public async startsOneReplyForBothEndsOnceTheAppLetsItAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("one", "first", { background: true }), LocalCommandsTests.play("two", "second", { background: true }),
      { text: "Waiting." }, { text: "Both ended." });
    const held = Promise.withResolvers<WakeTurn | null>();
    const wake = new WakeTurn({});
    chat.listener.heldWake = held.promise;

    await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await Wait.reachAsync(() => chat.listener.taskEnds.length === 2, "The commands didn't end.");
    const asked = chat.server.bodies.length;
    held.resolve(wake);
    const woken = await LocalCommandsTests.followAsync(wake);

    Assert.areEqual(3, asked);
    Assert.areEqual(TurnOutcome.Completed, woken.outcome);
    Assert.areEqual(JSON.stringify([true, true]), JSON.stringify(["first", "second"].map(t => chat.toldAt(3).includes(`${t}\n[exit code 0]`))));
    Assert.areEqual(JSON.stringify([4, 1]), JSON.stringify([chat.server.bodies.length, chat.listener.wakes.length]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async startsNoReplyForEitherEndWhenTheOneReplyForBothCantRunAsync(stopped: boolean): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("one", "first", { background: true }), LocalCommandsTests.play("two", "second", { background: true }),
      { text: "Waiting." }, { text: "Done." });
    const held = Promise.withResolvers<WakeTurn | null>();
    chat.listener.heldWake = held.promise;
    const wake = new WakeTurn({});
    wake.cancel();

    const first = await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await Wait.reachAsync(() => chat.listener.taskEnds.length === 2, "The commands didn't end.");
    held.resolve(stopped ? wake : null);
    await Wait.reachAsync(() => chat.listener.droppedTasks.length === 2, "An end wasn't let go.");
    const dropped = [...chat.listener.droppedTasks];
    const named = chat.listener.wakes.flatMap(t => t.endedTaskIds);
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });

    Assert.areEqual(JSON.stringify([...chat.listener.owedTasks].sort()), JSON.stringify(dropped.sort()));
    Assert.areEqual(2, chat.listener.droppedTasks.length);
    Assert.areEqual(stopped ? 1 : named.length, stopped ? chat.listener.wakes.length : new Set(named).size);
    Assert.isTrue(stopped || named.length === 2, named.join(","));
    Assert.areEqual(JSON.stringify([true, true]), JSON.stringify(["first", "second"].map(t => chat.toldAt(3).includes(`${t}\n[exit code 0]`))));
  }

  @TestMethod
  public async namesEveryCommandThatEndedDuringTheReplySoTheAppCanBringThemAllElsewhereAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("one", "first", { background: true }), LocalCommandsTests.play("two", "second", { background: true }),
      { text: "Looking." });
    const held = Promise.withResolvers<void>();
    chat.listener.heldDetail = held.promise;
    chat.listener.heldDetailText = "Looking.";

    const running = chat.runAsync([], { mode: "allow-all" });
    await chat.listener.textAsync("Looking.");
    chat.starter.signal("go");
    await Wait.reachAsync(() => chat.listener.taskEnds.length === 2, "The commands didn't end.");
    held.resolve();
    await running;
    await Wait.reachAsync(() => chat.listener.droppedTasks.length === 2, "An end wasn't let go.");

    const started = chat.listener.taskStarts.map(t => `${t.taskId} ${t.command}`).sort();
    Assert.areEqual(JSON.stringify([started]), JSON.stringify(chat.listener.wakes.map(t => t.endedTaskIds.map(u => `${u} ${String(t.endedTaskNames.get(u))}`).sort())));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async asksForAReplyForAnEndDuringATurnThoughTheOneAskedForBeforeCouldntRunAsync(stopped: boolean): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("one", "first", { background: true }),
      SharedChat.call("run_command", { command: "wait later; echo second", background: true }), { text: "Waiting." }, { text: "Looking." });
    const asked = Promise.withResolvers<WakeTurn | null>();
    chat.listener.heldWake = asked.promise;
    const wake = new WakeTurn({});
    wake.cancel();

    const first = await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await Wait.reachAsync(() => chat.listener.wakes.length === 1, "No reply was asked for.");
    const held = Promise.withResolvers<void>();
    chat.listener.heldDetail = held.promise;
    chat.listener.heldDetailText = "Looking.";
    const running = chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });
    await chat.listener.textAsync("Looking.");
    chat.starter.signal("later");
    await Wait.reachAsync(() => chat.listener.taskEnds.length === 2, "The second command didn't end.");
    asked.resolve(stopped ? wake : null);
    await Wait.reachAsync(() => chat.listener.droppedTasks.length > 0, "The first end wasn't let go.");
    held.resolve();
    await running;

    Assert.areEqual(JSON.stringify(chat.listener.taskStarts.map(t => t.taskId)), JSON.stringify(chat.listener.wakes.map(t => t.taskId)));
  }

  @TestMethod
  public async letsAnEndGoOnlyOnceWhenATurnTookItBeforeItsOwnReplyWasRefusedAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("one", "first", { background: true }), { text: "Waiting." },
      SharedChat.call("run_command", { command: "wait later" }), { text: "Done." });
    const asked = Promise.withResolvers<WakeTurn | null>();
    chat.listener.heldWake = asked.promise;

    const first = await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await Wait.reachAsync(() => chat.listener.wakes.length === 1, "No reply was asked for.");
    const running = chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });
    await Wait.untilOrSettled(() => chat.listener.movables.length === 1, running);
    const taken = chat.listener.droppedTasks.length;
    asked.resolve(null);
    chat.starter.signal("later");
    await running;

    Assert.areEqual(JSON.stringify([1, 1, 1]), JSON.stringify([taken, chat.listener.droppedTasks.length, chat.listener.wakes.length]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async tellsTheOutputAgainWhoseReadGotNoResultAsync(ended: boolean): Promise<void> {
    const read = { name: "read_command", arguments: { command_id: "1", ...ended ? { wait_seconds: 60 } : {} } };
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." },
      { calls: [read] }, { text: "Done." });
    chat.listener.refusedResult = "read_command";
    chat.server.countTokens = () => {
      if (ended && chat.server.bodies.length === 3)
        chat.starter.signal("go");
      return 10;
    };

    const first = await chat.runAsync([], { mode: "allow-all" });
    await Wait.reachAsync(() => chat.listener.taskOutputs.some(t => t.text.includes("begun")), "The command wrote nothing.");
    const again = { mode: "allow-all", resume: first.nativeSessionId };
    const failed = await chat.runAsync([], again);
    chat.starter.signal("go");
    await LocalCommandsTests.endedAsync(chat);
    await chat.runAsync([], again);

    Assert.areEqual(TurnOutcome.Failed, failed.outcome);
    Assert.isTrue(/\nbegun\r?\nfinished\n\[exit code 0\]/u.test(chat.toldAt(3)), chat.toldAt(3));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async tellsTheOutputOnceThatTheModelReadBeforeItsStepFailedAsync(ended: boolean): Promise<void> {
    const read = { name: "read_command", arguments: { command_id: "1", ...ended ? { wait_seconds: 60 } : {} } };
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." },
      { calls: [read, { name: "run_command", arguments: { command: "echo refused" } }] }, { text: "Done." });
    chat.listener.refusedDetail = "run_command: echo refused";
    chat.server.countTokens = () => {
      if (ended && chat.server.bodies.length === 3)
        chat.starter.signal("go");
      return 10;
    };

    const first = await chat.runAsync([], { mode: "allow-all" });
    await Wait.reachAsync(() => chat.listener.taskOutputs.some(t => t.text.includes("begun")), "The command wrote nothing.");
    const again = { mode: "allow-all", resume: first.nativeSessionId };
    const failed = await chat.runAsync([], again);
    chat.starter.signal("go");
    await LocalCommandsTests.endedAsync(chat);
    await chat.runAsync([], again);

    Assert.areEqual(TurnOutcome.Failed, failed.outcome);
    const told = chat.server.messages(3).map(t => String(t["content"]));
    Assert.areEqual(JSON.stringify([1, 1, 1]),
      JSON.stringify(["begun", "finished", "[exit code 0]"].map(t => told.join("\n").split(/\r?\n/u).filter(u => u === t).length)));
    Assert.isTrue(told.some(t => t.startsWith("begun")) && !chat.toldAt(3).includes("\nbegun"), told.join("\n--\n"));
  }

  @TestMethod
  public async endsWhatABackgroundCommandStartedWhenTheChatClosesButNotWhenARewindLeavesItsSessionAsync(): Promise<void> {
    const command = process.platform === "win32"
      ? "$p = Start-Process ping -ArgumentList '-n 600 127.0.0.1' -PassThru -NoNewWindow; Set-Content written $p.Id; Move-Item written child; Start-Sleep 600"
      : "sleep 600 & echo $! > written; mv written child; wait";
    await using chat = await SharedChat.startAsync(SharedChat.call("run_command", { command, background: true }), { text: "Waiting." });

    const result = await chat.runAsync([], { mode: "allow-all" });
    const started = await LocalCommandsTests.childAsync(chat);
    const ran = StdioMcpServer.isRunning(started);
    await chat.adapter.leaveSessionsAsync([String(result.nativeSessionId)]);
    const outlivesARewind = StdioMcpServer.isRunning(started) && chat.listener.taskEnds.length === 0;
    await chat.adapter.closeSessions([String(result.nativeSessionId)]);

    Assert.isTrue(ran && outlivesARewind);
    await Wait.reachAsync(() => !StdioMcpServer.isRunning(started), "What the command started still runs.");
    await LocalCommandsTests.endedAsync(chat);
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped]), JSON.stringify(chat.listener.taskEnds.map(t => t.status)));
  }

  @TestMethod
  public async waitsFiveSecondsAtMostForACommandThatOutlastsItsStopAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("run_command", { command: "stay", background: true }), { text: "Waiting." });
    const held = Promise.withResolvers<void>();
    chat.starter.endsCommands = true;
    chat.starter.heldCommands = held.promise;

    try {
      const result = await chat.runAsync([], { mode: "allow-all" });
      const begun = chat.timer.begun;
      const closing = chat.adapter.closeSessions([String(result.nativeSessionId)]);
      await Wait.reachAsync(() => chat.timer.begun > begun, "The stop waited for nothing.");
      Assert.areEqual(JSON.stringify([0, 1]), JSON.stringify([LocalCommandsTests.STOP_LIMIT - 1, LocalCommandsTests.STOP_LIMIT].map(t => chat.timer.pendingWithin(t))));
      chat.timer.advance(LocalCommandsTests.STOP_LIMIT);
      await closing;
      await LocalCommandsTests.endedAsync(chat);
      Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped]), JSON.stringify(chat.listener.taskEnds.map(t => t.status)));
    }
    finally {
      held.resolve();
    }
  }

  @TestMethod
  @TestData(null)
  @TestData("[]")
  public async keepsAnEndedCommandForTheNextMessageWhenTheSessionIsGoneAsync(left: string | null): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." },
      { text: "Done." }, { text: "Fine." });
    const wake = new WakeTurn({});
    chat.listener.wakeTurns.push(wake);
    const first = await chat.runAsync([], { mode: "allow-all" });
    const file = join(chat.models.path, "local-sessions", `${String(first.nativeSessionId)}.json`);
    if (Object.isNull(left))
      rmSync(file);
    else
      writeFileSync(file, left);
    chat.starter.signal("go");
    await LocalCommandsTests.endedAsync(chat);
    const listener = new RecordingTurnListener();

    const woken = await wake.follow(listener, new AbortController().signal);
    const asked = chat.server.bodies.length;
    const kept = existsSync(file) ? readFileSync(file, "utf8") : null;
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId, freshPrompt: "The whole chat." });
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId, freshPrompt: "The whole chat again." });

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, false, 2, left]), JSON.stringify([woken.outcome, woken.isSent, asked, kept]));
    Assert.isTrue(listener.texts.join().endsWith("The model learns what the command gave with your next message, together with the whole chat."), listener.texts.join());
    const told = chat.server.messages(2).map(t => String(t["content"]));
    Assert.areEqual(1, told.length);
    Assert.isTrue(told[0]?.includes("finished\n[exit code 0]") === true && told[0].endsWith("The whole chat."), told[0]);
    Assert.areEqual("Go.", chat.toldAt(3));
    Assert.areEqual(3, chat.server.messages(3).length);
    Assert.areEqual(1, chat.listener.wakes.length);
  }

  @TestMethod
  public async endsAReplyStoppedBeforeItStartsAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." });
    const wake = new WakeTurn({});
    chat.listener.wakeTurns.push(wake);

    await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await LocalCommandsTests.endedAsync(chat);
    wake.cancel();
    const woken = await LocalCommandsTests.followAsync(wake);

    Assert.areEqual(TurnOutcome.Interrupted, woken.outcome);
    Assert.areEqual(2, chat.server.bodies.length);
  }

  @TestMethod
  public async stopsAReplyForAnEndedCommandWhileItRunsAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." },
      SharedChat.call("read_command", { command_id: "2", wait_seconds: 600 }), { text: "Unasked." });
    const wake = new WakeTurn({});
    chat.listener.wakeTurns.push(wake);
    const listener = new RecordingTurnListener();
    const held = Promise.withResolvers<void>();
    chat.server.countTokens = () => {
      if (chat.server.bodies.length === 3)
        held.resolve();
      return 10;
    };

    await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    const stop = new AbortController();
    const following = wake.follow(listener, stop.signal);
    await held.promise;
    stop.abort();
    const woken = await following;

    Assert.areEqual(TurnOutcome.Interrupted, woken.outcome);
    Assert.areEqual(3, chat.server.bodies.length);
  }

  @TestMethod
  public async failsAReplyWhoseReachCantBeReadAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." });
    const wake = new WakeTurn({}, false, undefined, null, () => Promise.reject(new Error("database is locked")));
    chat.listener.wakeTurns.push(wake);

    const first = await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    const woken = await LocalCommandsTests.followAsync(wake);
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "database is locked"]), JSON.stringify([woken.outcome, woken.error]));
    Assert.isTrue(chat.toldAt(2).startsWith("[TeamRun]"), chat.toldAt(2));
    Assert.areEqual(1, chat.listener.wakes.length);
  }

  @TestMethod
  public async givesAReplyOnlyTheServersTheTeammateStillReachesAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using wiki = await HttpMcpServer.startAsync();
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." }, { text: "Done." });
    const wake = new WakeTurn({}, false, undefined, "allow-all", () => Promise.resolve(new WakeReach(false, null, [web.definitionOf("web")])));
    wake.selectServersWith(() => Promise.resolve(new SharedMcpSelection([web.definitionOf("web")], [])));
    chat.listener.wakeTurns.push(wake);

    await chat.runAsync([web.definitionOf("web"), wiki.definitionOf("wiki")], { mode: "allow-all" });
    await wake.useToolsAsync(new TurnTools({ listToolsAsync: () => Promise.resolve([{ name: "teamrun_read" }]), callToolAsync: () => Promise.resolve({}) }, []));
    chat.starter.signal("go");
    await LocalCommandsTests.followAsync(wake);

    Assert.areEqual(JSON.stringify(["web"]),
      JSON.stringify([...new Set(chat.server.toolNames(2).filter(t => t.startsWith("mcp__")).map(t => t.split("__")[1]))]));
    Assert.isTrue(chat.server.toolNames(2).includes("teamrun_read"));
  }

  @TestMethod
  @TestData(true, false)
  @TestData(true, true)
  @TestData(false, false)
  @TestData(false, true)
  public async sendsAReplysServerOnlyTheValuePickedWithItNowAsync(replaced: boolean, between: boolean): Promise<void> {
    await using first = await HttpMcpServer.startAsync();
    await using second = await HttpMcpServer.startAsync();
    const now = replaced ? second : first;
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." },
      ...between ? [{ text: "Nothing shared." }] : [], SharedChat.call("mcp__web__count"), { text: "Done." });
    const wake = new WakeTurn({}, false, undefined, "allow-all", () => Promise.resolve(new WakeReach(false, null, [now.definitionOf("web")])));
    wake.selectServersWith(() => Promise.resolve(new SharedMcpSelection([now.definitionOf("web")], [],
      new SharedMcpValues(new Map([["web", new Map([["SHARED_TOKEN", "dummy-new"]])]])))));
    chat.listener.wakeTurns.push(wake);

    const started = await chat.runAsync([first.definitionOf("web")], { mode: "allow-all", token: "dummy-old" });
    if (between)
      await chat.runAsync([], { mode: "allow-all", resume: started.nativeSessionId, token: "dummy-between" });
    const before = first.callers.length;
    chat.starter.signal("go");
    const woken = await LocalCommandsTests.followAsync(wake);

    Assert.areEqual(TurnOutcome.Completed, woken.outcome);
    Assert.areEqual(JSON.stringify(["Bearer dummy-old blue"]), JSON.stringify([...new Set(first.callers.slice(0, before))]));
    Assert.areEqual(1, now.countOf("tools/call"));
    const called = now.callers[now.requests.indexOf("tools/call")];
    Assert.areEqual("Bearer dummy-new blue", called);
    Assert.isFalse(second.callers.some(t => t.includes("dummy-old") || t.includes("dummy-between")), second.callers.join());
  }

  @TestMethod
  public async onlyReadsInAReplyForAChatSwitchedToReadOnlyAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." }, { text: "Done." });
    const wake = new WakeTurn({}, false, undefined, "allow-all", () => Promise.resolve(new WakeReach(true, null, [])));
    chat.listener.wakeTurns.push(wake);

    await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await LocalCommandsTests.followAsync(wake);

    Assert.areEqual(JSON.stringify(["list_files", "read_file", "update_plan", "ask_person"]), JSON.stringify(chat.server.toolNames(2)));
  }

  @TestMethod
  public async plansFirstInAReplyForAChatSwitchedToPlanFirstAndThenWorksInItsModeAsync(): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." },
      SharedChat.call("submit_plan", { plan: "# Tidy up" }), { text: "Done." });
    const wake = new WakeTurn({}, true, undefined, "allow-all", () => Promise.resolve(new WakeReach(true, null, [])));
    chat.listener.wakeTurns.push(wake);
    const listener = new RecordingTurnListener();
    listener.decisions.push("approve-plan");

    await chat.runAsync([], { mode: "allow-all" });
    chat.starter.signal("go");
    await wake.follow(listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([false, true]), JSON.stringify([2, 3].map(t => chat.server.toolNames(t).includes("run_command"))));
    Assert.areEqual(JSON.stringify(["allow-all"]), JSON.stringify(listener.leftPlans));
  }

  @TestMethod
  public async servesAReplyThatPlannedFirstTheServersPickedForItsAccountOnceItsPlanIsApprovedAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background: true }), { text: "Waiting." },
      SharedChat.call("submit_plan", { plan: "# Tidy up" }), { text: "Done." });
    const accounts: (Provider | null)[] = [];
    const wake = new WakeTurn({}, true, undefined, "allow-all");
    wake.selectServersWith(account => {
      accounts.push(account);
      return Promise.resolve(new SharedMcpSelection([web.definitionOf("web")], []));
    });
    chat.listener.wakeTurns.push(wake);
    const listener = new RecordingTurnListener();
    const decision = Promise.withResolvers<string>();
    listener.heldDecisions.push(decision.promise);

    await chat.runAsync([web.definitionOf("web")], { mode: "allow-all" });
    chat.timer.advance(Resources.idleLimit);
    chat.starter.signal("go");
    const running = wake.follow(listener, new AbortController().signal);
    await Wait.untilOrSettled(() => listener.asks.length === 1, running);
    const connections = [web.countOf("initialize")];
    decision.resolve("approve-plan");
    await running;
    connections.push(web.countOf("initialize"));

    Assert.areEqual(JSON.stringify([1, 2]), JSON.stringify(connections));
    Assert.areEqual(JSON.stringify([false, true]), JSON.stringify([2, 3].map(t => chat.server.toolNames(t).includes("mcp__web__count"))));
    Assert.areEqual(JSON.stringify(["p1"]), JSON.stringify(accounts.map(t => t?.id)));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async servesAReplyTheServersPickedForItWhetherTheOneBeforeItLeftItsPlanOrStillPlannedAsync(approved: boolean): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    const start = LocalCommandsTests.play("begun", "finished", { background: true });
    const plan = SharedChat.call("submit_plan", { plan: "# Tidy up" });
    await using chat = await LocalCommandsTests.playedAsync(...approved ? [plan, start, { text: "Waiting." }] : [start, { text: "Waiting." }, { text: "Planning." }],
      { text: "Done." });
    chat.listener.decisions.push("approve-plan");
    const wake = new WakeTurn({}, false, undefined, "allow-all", () => Promise.resolve(new WakeReach(false, null, [web.definitionOf("web")])));
    const shared = [web.definitionOf("web")];
    wake.selectServersWith(() => Promise.resolve(new SharedMcpSelection(shared, [])));
    chat.listener.wakeTurns.push(wake);

    if (approved)
      await chat.runAsync([], { mode: "allow-all", planFirst: true, plannedServers: shared });
    else {
      const first = await chat.runAsync(shared, { mode: "allow-all" });
      await chat.runAsync([], { mode: "allow-all", planFirst: true, resume: first.nativeSessionId });
    }
    chat.starter.signal("go");
    await LocalCommandsTests.followAsync(wake);

    Assert.isTrue(chat.server.toolNames(3).includes("mcp__web__count"), chat.server.toolNames(3).join());
  }

  @TestMethod
  public async stopsTheCommandAReplyWaitsForWithTheReplyAndLeavesBackgroundOnesAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(LocalCommandsTests.run("begun", "finished", { background: true }), LocalCommandsTests.run("held", "finished"));
    const stop = new AbortController();

    const running = chat.runAsync([], { mode: "allow-all", signal: stop.signal });
    await Wait.untilOrSettled(() => chat.listener.movables.length === 1, running);
    stop.abort();
    const result = await running;

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual(JSON.stringify([false, true]), JSON.stringify(chat.starter.processes.slice(0, 2).map(t => t.hasExited)));
    await chat.adapter.closeSessions([String(result.nativeSessionId)]);
    Assert.areEqual(JSON.stringify([true, true]), JSON.stringify(chat.starter.processes.slice(0, 2).map(t => t.hasExited)));
    Assert.areEqual(0, chat.listener.wakes.length);
  }

  @TestMethod
  public async saysWhenACommandFailsOrIsUnknownAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("run_command", { command: "exit 3", background: true }),
      SharedChat.call("read_command", { command_id: "1", wait_seconds: 60 }), SharedChat.call("stop_command", { command_id: "7" }), { text: "Done." });

    await chat.runAsync([], { mode: "allow-all" });

    Assert.areEqual("[exit code 3]", chat.toldAt(2));
    Assert.areEqual("There's no background command 7 in this chat.", chat.toldAt(3));
    await Wait.reachAsync(() => chat.listener.taskEnds.length === 1, "The command's end wasn't reported.");
    Assert.areEqual(JSON.stringify([[BackgroundTaskStatus.Failed, 3]]), JSON.stringify(chat.listener.taskEnds.map(t => [t.status, t.exitCode])));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async saysWhyACommandCouldntStartAsync(background: boolean): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("run_command", { command: "echo unseen", background }),
      SharedChat.call("read_command", { command_id: "1", wait_seconds: 60 }), SharedChat.call("read_command"), { text: "Done." });
    chat.directory[Symbol.dispose]();

    await chat.runAsync([], { mode: "allow-all" });

    const told = chat.toldAt(background ? 2 : 1);
    Assert.isTrue(told.includes("ENOENT"), told);
    Assert.isFalse(told.includes("[exit code"), told);
    Assert.isFalse(chat.toldAt(3).includes("ENOENT"), chat.toldAt(3));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async startsNothingWhenTheModelsWaitIsNoNumberAsync(background: boolean): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("run_command", { command: "echo unseen", background, wait_seconds: "soon" }), { text: "Done." });

    const result = await chat.runAsync([], { mode: "allow-all" });

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([0, 0, 0]), JSON.stringify([chat.starter.started.length, chat.listener.taskStarts.length, chat.listener.movables.length]));
    Assert.isTrue(chat.toldAt(1).includes("wait_seconds"), chat.toldAt(1));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async stopsACommandWhoseStartInTheBackgroundCouldntBeToldAsync(background: boolean): Promise<void> {
    await using chat = await LocalCommandsTests.playedAsync(LocalCommandsTests.play("begun", "finished", { background }), { text: "Done." });
    chat.listener.taskStartFailure = new Error("The chat is gone.");

    const running = chat.runAsync([], { mode: "allow-all" });
    if (!background) {
      await Wait.untilOrSettled(() => chat.listener.movables.length === 1, running);
      await chat.listener.movables[0]?.move();
    }
    await running;

    Assert.areEqual("The chat is gone.", chat.toldAt(1));
    Assert.areEqual(JSON.stringify([true]), JSON.stringify(chat.starter.processes.slice(0, 1).map(t => t.hasExited)));
    Assert.areEqual(background ? 0 : 1, chat.listener.settledCommands.length);
    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([chat.listener.taskEnds.length, chat.listener.wakes.length]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async listsWhatACommandLeftAndEndsItWithTheChatOnlyWhileItHoldsTheOutputAsync(holdsOutput: boolean): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("run_command", { command: "npm start", background: true }), { text: "Waiting." });
    let stops = 0;
    chat.starter.endsCommands = true;
    chat.starter.heldOutput = holdsOutput ? new PassThrough() : null;
    chat.starter.commandLeft = new LeftWork(new Promise(() => undefined), () => {
      stops++;
      return Promise.reject(new Error("The programs can't be listed."));
    }, () => undefined);

    const result = await chat.runAsync([], { mode: "allow-all" });
    await LocalCommandsTests.endedAsync(chat);
    await Wait.until(() => chat.listener.taskStarts.length === 2, "What the command left wasn't listed.");
    const early = stops;
    await chat.adapter.closeSessions([String(result.nativeSessionId)]);

    const [command, left] = chat.listener.taskStarts;
    Assert.areEqual(JSON.stringify([`${command?.taskId}:left`, "npm start", true]), JSON.stringify([left?.taskId, left?.command, left?.isLeft]));
    Assert.areEqual(JSON.stringify([0, holdsOutput ? 1 : 0]), JSON.stringify([early, stops]));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Completed]), JSON.stringify(chat.listener.taskEnds.map(t => t.status)));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async closesAChatWhoseCommandLeftNothingThoughItsOutputIsHeldOrSomethingThatCouldntBeListedAsync(leaves: boolean): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("run_command", { command: "npm start", background: true }), { text: "Waiting." });
    const held = Promise.withResolvers<void>();
    let stops = 0;
    chat.starter.endsCommands = true;
    chat.starter.heldCommands = held.promise;
    chat.starter.heldOutput = new PassThrough();
    chat.starter.commandLeft = leaves ? new LeftWork(new Promise(() => undefined), () => {
      stops++;
      return Promise.resolve([]);
    }, () => undefined) : null;

    const result = await chat.runAsync([], { mode: "allow-all" });
    chat.listener.taskStartFailure = new Error("The chat is gone.");
    held.resolve();
    await LocalCommandsTests.endedAsync(chat);
    await chat.adapter.closeSessions([String(result.nativeSessionId)]);

    Assert.areEqual(JSON.stringify(leaves ? [2, 1] : [1, 0]), JSON.stringify([chat.listener.taskStarts.length, stops]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async endsTheTreeOfACommandOnlyWhileItsShellRunsAndByTheTimeItStartedAsync(exited: boolean): Promise<void> {
    const tree = new SettledProcessTree();
    await using chat = await SharedChat.startWithTreeAsync(tree, LocalCommandsTests.run("begun", "finished", { background: true }), { text: "Waiting." });

    await chat.runAsync([], { mode: "allow-all" });
    const shell = chat.starter.processes[0];
    await chat.starter.untilAsync(0, () => !Object.isUndefined(shell?.pid), "The shell didn't start.");
    const started = Date.now();
    await Wait.until(() => Date.now() > started, "The clock stood still.");
    const ending = exited ? shell?.stopAsync() : null;
    if (exited)
      shell?.end(0, null);
    await chat.listener.taskStarts[0]?.stop();
    await ending;

    Assert.areEqual(JSON.stringify([...exited ? [] : ["endOwnTree"], "endLeftovers"]), JSON.stringify(tree.asked));
    Assert.isTrue(tree.startedBy.every(t => t <= started));
  }

  @TestMethod
  @TestData("win32", ["endOwnTree", "stop"], ["endOwnTree", "stop", "endLeftovers"])
  @TestData("linux", ["endOwnTree"], ["endOwnTree", "endLeftovers", "stop"])
  public async stopsACommandWithoutWaitingForTheListOfItsTreeOnlyOnWindowsAsync(platform: string, held: readonly string[], listed: readonly string[]): Promise<void> {
    const tree = new SettledProcessTree();
    const listing = Promise.withResolvers<boolean>();
    tree.endOwnTree = () => {
      tree.asked.push("endOwnTree");
      return listing.promise;
    };
    await using chat = await SharedChat.startOnAsync(platform, tree, SharedChat.call("run_command", { command: "stay", background: true }), { text: "Waiting." });
    chat.starter.endsCommands = true;
    chat.starter.heldCommands = Promise.withResolvers<void>().promise;

    await chat.runAsync([], { mode: "allow-all" });
    const [shell] = chat.starter.processes;
    Assert.isDefined(shell);
    shell.attachInput(7, new PassThrough(), () => {
      tree.asked.push("stop");
      shell.end(null, "SIGTERM");
      return Promise.resolve();
    });
    const stopping = chat.listener.taskStarts[0]?.stop();
    if (platform === "win32")
      await stopping;
    const whileHeld = [...tree.asked];
    listing.resolve(true);
    await stopping;
    await Wait.reachAsync(() => tree.asked.length === listed.length, "The stop didn't look for what the command left.");

    Assert.areEqual(JSON.stringify([held, listed]), JSON.stringify([whileHeld, tree.asked]));
  }

  @TestMethod
  public async stopsACommandOnWindowsThoughTheListOfItsTreeFailsAsync(): Promise<void> {
    const tree = new SettledProcessTree();
    tree.endOwnTree = () => Promise.reject(new Error("The list failed."));
    await using chat = await SharedChat.startOnAsync("win32", tree, SharedChat.call("run_command", { command: "stay", background: true }), { text: "Waiting." });
    chat.starter.endsCommands = true;
    chat.starter.heldCommands = Promise.withResolvers<void>().promise;

    await chat.runAsync([], { mode: "allow-all" });
    const [shell] = chat.starter.processes;
    Assert.isDefined(shell);
    shell.attachInput(7, new PassThrough(), () => {
      tree.asked.push("stop");
      shell.end(null, "SIGTERM");
      return Promise.resolve();
    });
    await chat.listener.taskStarts[0]?.stop();

    Assert.areEqual(JSON.stringify(["stop"]), JSON.stringify(tree.asked));
  }

  @TestMethod
  public async tellsEveryEndWithItsIdAndExitCodeInASmallContextAsync(): Promise<void> {
    const ids = Array.from({ length: 20 }, (_, index) => String(index + 1));
    await using chat = await SharedChat.startAsync(
      { calls: ids.map(t => ({ name: "run_command", arguments: { command: `echo ${t} ${"y".repeat(300)}`, background: true } })) }, { text: "Waiting." },
      SharedChat.call("read_file", { path: "big.txt" }), ...Array.from({ length: 12 }, (_, index) => SharedChat.call("read_command", { command_id: String(index + 90) })),
      { text: "Done." });
    chat.server.tell("GET", "/props", { default_generation_settings: { n_ctx: 6000 } });
    writeFileSync(chat.directory.resolve("big.txt"), "z".repeat(50_000));
    const held = Promise.withResolvers<void>();
    chat.starter.endsCommands = true;
    chat.starter.commandOutput = "x".repeat(15_000);
    chat.starter.heldCommands = held.promise;

    const first = await chat.runAsync([], { mode: "allow-all" });
    held.resolve();
    await chat.listener.untilAsync(() => chat.listener.taskEnds.length === ids.length);
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });

    const told = Array.from({ length: 14 }, (_, index) => chat.toldAt(index + 2));
    const labels = told.map(t => [...t.matchAll(/^Command (\d+): /gmu)].map(u => String(u[1])));
    Assert.areEqual(JSON.stringify(ids), JSON.stringify(labels.flat()));
    Assert.isTrue((labels[0]?.length ?? 0) < ids.length);
    Assert.areEqual(JSON.stringify(labels.map(t => t.length)), JSON.stringify(told.map(t => t.split("[exit code 0]").length - 1)));
    Assert.isTrue(told[1]?.includes("characters are left out here") === true, told[1]);
  }

  @TestMethod
  public async tellsAnEndWholeBesideALongResultAndTheNoteOfThePlanModeAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("run_command", { command: "echo done", background: true }),
      { text: "Looking.", ...SharedChat.call("read_file", { path: "big.txt" }) }, { text: "Done." });
    chat.server.tell("GET", "/props", { default_generation_settings: { n_ctx: 6000 } });
    writeFileSync(chat.directory.resolve("big.txt"), "z".repeat(50_000));
    const ending = Promise.withResolvers<void>();
    chat.starter.endsCommands = true;
    chat.starter.commandOutput = "x".repeat(15_000);
    chat.starter.heldCommands = ending.promise;
    const held = Promise.withResolvers<void>();
    chat.listener.heldDetail = held.promise;
    chat.listener.heldDetailText = "Looking.";

    const running = chat.runAsync([], { mode: "allow-all" });
    await chat.listener.textAsync("Looking.");
    ending.resolve();
    await chat.listener.untilAsync(() => chat.listener.taskEnds.length === 1);
    await chat.adapter.plansFirst([String(chat.listener.starts[0]?.nativeSessionId)]);
    held.resolve();
    await running;

    const told = chat.toldAt(2);
    Assert.isTrue(told.includes("characters are left out here"), told);
    Assert.isTrue(told.includes("[TeamRun] A command you started in the background has ended.\n\nCommand 1: echo done\n"), told);
    Assert.isTrue(told.includes("[exit code 0]\n\n[TeamRun] You're in plan mode"), told);
  }

  @TestMethod
  public async forgetsTheOldestToldCommandsAndNeverUsesAnIdAgainAsync(): Promise<void> {
    const count = 25;
    const start = { name: "run_command", arguments: { command: "echo done", background: true } };
    await using chat = await SharedChat.startAsync({ calls: Array.from({ length: count }, () => start) }, { text: "Waiting." }, SharedChat.call("read_command", { command_id: "1" }),
      SharedChat.call("read_command", { command_id: String(count) }), { calls: [start] }, { text: "Done." });
    chat.starter.endsCommands = true;

    const first = await chat.runAsync([], { mode: "allow-all" });
    await chat.listener.untilAsync(() => chat.listener.taskEnds.length === count);
    await chat.runAsync([], { mode: "allow-all", resume: first.nativeSessionId });

    Assert.isTrue(chat.toldAt(3).startsWith("There's no background command 1 in this chat."), chat.toldAt(3));
    Assert.isTrue(chat.toldAt(4).startsWith("[exit code 0]"), chat.toldAt(4));
    Assert.isTrue(chat.toldAt(5).startsWith(`Running in the background as command ${String(count + 1)}.`), chat.toldAt(5));
  }

  @TestMethod
  public async keepsTheCommandThatEndedLastThoughItStartedFirstAsync(): Promise<void> {
    const count = 21;
    const start = { name: "run_command", arguments: { command: "echo done", background: true } };
    await using chat = await SharedChat.startAsync({ calls: [start] }, { calls: Array.from({ length: count }, () => start) }, { text: "Waiting." }, { text: "Seen." },
      SharedChat.call("read_command", { command_id: "2" }), SharedChat.call("read_command", { command_id: "1" }), { text: "Done." });
    const held = Promise.withResolvers<void>();
    chat.starter.endsCommands = true;
    chat.starter.heldCommands = held.promise;
    chat.server.countTokens = () => {
      if (chat.server.bodies.length === 2)
        chat.starter.heldCommands = Promise.resolve();
      return 10;
    };

    const first = await chat.runAsync([], { mode: "allow-all" });
    await chat.listener.untilAsync(() => chat.listener.taskEnds.length === count);
    const again = { mode: "allow-all", resume: first.nativeSessionId };
    await chat.runAsync([], again);
    held.resolve();
    await chat.listener.untilAsync(() => chat.listener.taskEnds.length === count + 1);
    await chat.runAsync([], again);

    Assert.isTrue(chat.toldAt(5).startsWith("There's no background command 2 in this chat."), chat.toldAt(5));
    Assert.areEqual("[exit code 0]", chat.toldAt(6));
  }

  private static run(first: string, last: string, options: Readonly<Record<string, unknown>> = {}): ILocalChatServerAnswer {
    return SharedChat.call("run_command", { command: `echo ${first}; ${LocalCommandsTests.waitFor("go")}; echo ${last}`, ...options });
  }

  private static async playedAsync(...answers: readonly ILocalChatServerAnswer[]): Promise<SharedChat> {
    const chat = await SharedChat.startAsync(...answers);
    chat.starter.playsCommands = true;
    return chat;
  }

  private static play(first: string, last: string, options: Readonly<Record<string, unknown>> = {}): ILocalChatServerAnswer {
    return SharedChat.call("run_command", { command: `echo ${first}; wait go; echo ${last}`, ...options });
  }

  private static waitFor(file: string): string {
    return process.platform === "win32" ? `while (-not (Test-Path ${file})) { Start-Sleep -Milliseconds 50 }`
      : `while [ ! -f ${file} ]; do sleep 0.05; done`;
  }

  private static async childAsync(chat: SharedChat): Promise<number> {
    const file = chat.directory.resolve("child");
    await chat.starter.untilAsync(0, () => existsSync(file) && Number(readFileSync(file, "utf8")) > 0, "The command started nothing.");
    return Number(readFileSync(file, "utf8"));
  }

  private static release(chat: SharedChat): void {
    writeFileSync(chat.directory.resolve("go"), String.empty);
  }

  private static endedAsync(chat: SharedChat): Promise<void> {
    return Wait.reachAsync(() => chat.listener.taskEnds.length > 0, "The command didn't end.");
  }

  private static followAsync(wake: WakeTurn): Promise<TurnResult> {
    return wake.follow(new RecordingTurnListener(), new AbortController().signal);
  }
}
