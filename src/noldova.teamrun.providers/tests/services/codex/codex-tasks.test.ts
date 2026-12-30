/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod, Timeout } from "@noldova/context.testing";
import { TurnOutcome, TurnRequest, type TurnResult, WakeTurn } from "@noldova/teamrun.core";
import { BackgroundTaskStatus, DetailKind, RequestedSettings } from "@noldova/teamrun.protocol";
import { AppServerException, type CodexAdapter, CodexTasks, Resources } from "@noldova/teamrun.providers";

import { CodexTestHost } from "../../fixtures/codex-test-host.fixture.js";
import { LimitWaits } from "../../fixtures/limit-waits.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { SavingTaskListener } from "../../fixtures/saving-task-listener.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { WaitingCodex } from "../../fixtures/waiting-codex.fixture.js";

@TestClass
export class CodexTasksTests {
  @TestMethod
  @TestData("queued", false)
  @TestData("queued", true)
  @TestData("refused", false)
  @TestData("refused", true)
  @TestData("completed", true)
  public async stopsACommandWhileItsListingIsBeingHandled(order: string, finishBeforePromotion: boolean): Promise<void> {
    const refuseFirst = order === "refused";
    await using host = new CodexTestHost();
    const client = host.createClient({ ...host.environment, TEAMRUN_FAKE_CODEX_LIST: "oneCommand", TEAMRUN_FAKE_CODEX_TERMINATE: refuseFirst ? "failOnce" : "" });
    await client.start();
    const listener = new RecordingTurnListener();
    const threadId = "thread-1";
    const tasks = new CodexTasks(client, threadId, listener, 5_000, () => Promise.resolve());
    await tasks.handleNotificationAsync(Resources.itemStartedNotification, JsonReader.fromValue({ threadId,
      item: { id: "server", type: "commandExecution", status: "inProgress", command: "npm run dev", processId: "p-1" } }));
    const release = Promise.withResolvers<void>();
    const held = client.runInOrderAsync(() => release.promise);
    const before = client.settledAsync();
    try {
      await tasks.handleNotificationAsync(Resources.itemStartedNotification, JsonReader.fromValue({ threadId, item: { id: "said", type: "agentMessage" } }));
      if (refuseFirst)
        tasks.interrupt(null);
      await host.programs.untilAsync(() => client.settledAsync() !== before, "The terminal list did not queue the command.");
      Assert.areEqual(0, listener.taskStarts.length);
      if (!refuseFirst)
        tasks.interrupt(null);
      if (finishBeforePromotion)
        tasks.finishTurn();
      if (order === "completed")
        await tasks.handleNotificationAsync(Resources.itemCompletedNotification, JsonReader.fromValue({ threadId,
          item: { id: "server", type: "commandExecution", status: "completed", exitCode: 0 } }));
    }
    finally {
      release.resolve();
      await held;
    }
    if (!finishBeforePromotion) {
      await client.settledAsync();
      tasks.finishTurn();
    }

    await host.programs.untilAsync(() => tasks.isIdle, () => "Stop left commands running: " + JSON.stringify(tasks.activeCommands));
    if (order === "completed") {
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Completed]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status])));
      Assert.areEqual(0, listener.owedTasks.length);
      return;
    }
    const listed = await tasks.readListedAsync(new AbortController().signal);
    Assert.areEqual(0, listed?.size);
    Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status])));
    Assert.areEqual(0, listener.owedTasks.length);
  }

  @TestMethod
  public async listsAgainForACommandStartedDuringTheFirstListing(): Promise<void> {
    await using host = new CodexTestHost();
    const client = host.createClient({ ...host.environment, TEAMRUN_FAKE_CODEX_LIST: "joined" });
    await client.start();
    const listener = new RecordingTurnListener();
    const threadId = "thread-1";
    const tasks = new CodexTasks(client, threadId, listener, 5_000, () => Promise.resolve());
    client.subscribe(tasks);
    client.subscribe({
      handleNotificationAsync: async (method: string): Promise<void> => {
        if (method === Resources.itemStartedNotification) {
          await tasks.handleNotificationAsync(Resources.itemCompletedNotification, JsonReader.fromValue({ threadId,
            item: { id: "first", type: "commandExecution", status: "completed", exitCode: 0 } }));
          tasks.finishTurn();
        }
      }
    });
    await tasks.handleNotificationAsync(Resources.itemStartedNotification, JsonReader.fromValue({ threadId,
      item: { id: "first", type: "commandExecution", status: "inProgress", command: "npm start", processId: "p-1" } }));
    await tasks.handleNotificationAsync(Resources.itemStartedNotification, JsonReader.fromValue({ threadId, item: { id: "said", type: "agentMessage" } }));

    await host.programs.untilAsync(() => listener.taskStarts.length > 0 || tasks.isIdle, "The second command was not listed.");
    Assert.areEqual(JSON.stringify(["tests"]), JSON.stringify(listener.taskStarts.map(t => t.taskId)));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsTheCommandBusyUntilItsResultIsSaved(listing: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const client = host.createClient();
    await client.start();
    const listener = new SavingTaskListener();
    const threadId = "thread-1";
    const tasks = new CodexTasks(client, threadId, listener, 5_000, () => Promise.resolve());
    const start = (id: string): Promise<void> => tasks.handleNotificationAsync(Resources.itemStartedNotification,
      JsonReader.fromValue({ threadId, item: { id, type: "commandExecution", status: "inProgress", command: "npm test", processId: "1" } }));
    await start("command");
    await tasks.handleNotificationAsync(Resources.terminalInteractionNotification, JsonReader.fromValue({ threadId, itemId: "command", processId: "1" }));
    if (listing)
      await start("pending");
    const saving = tasks.handleNotificationAsync(Resources.itemCompletedNotification,
      JsonReader.fromValue({ threadId, item: { id: "command", status: "completed", exitCode: 0 } }));
    await listener.untilAsync(() => listener.taskEnds.length === 1);
    tasks.finishTurn();
    await tasks.stopAll();
    const idle = tasks.isIdle;
    const first = Promise.race([tasks.whenIdle().then(() => "idle"), listener.saved.promise.then(() => "saved")]);
    listener.saved.resolve();
    await saving;
    await tasks.whenIdle();
    Assert.isFalse(idle);
    Assert.areEqual("saved", await first);
    Assert.isTrue(tasks.isIdle);
  }

  @TestMethod
  public async showsABackgroundTerminalAndKeepsTheThreadUntilItEndsAfterTheReply(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(host.createRequest("backgroundEnds"), listener, new AbortController().signal);
      Assert.areEqual(TurnOutcome.Completed, result.outcome);

      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The listener did not see a task end.");
      host.idleTimer.advance(host.timings.idleLimit);
      const next = new RecordingTurnListener();
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), result.nativeSessionId), next,
        new AbortController().signal);

      Assert.areEqual(JSON.stringify([["server", "npm run dev"]]), JSON.stringify(listener.taskStarts.map(start => [start.taskId, start.command])));
      Assert.areEqual("starting\ndone\n", listener.taskOutputs.filter(t => t.taskId === "server").map(t => t.text).join(""));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Completed, 0]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status, end.exitCode])));
      Assert.areEqual(JSON.stringify([result.nativeSessionId]), JSON.stringify(JSON.parse(next.details.find(t => t.kind === DetailKind.Text)!.text).unsubscribes));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async showsAndEndsABackgroundTerminalWhoseEndArrivesWithItsListing(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINAL_END: "withList" });
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("backgroundEnds"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The listener did not see a task end.");

      Assert.areEqual(JSON.stringify([["server", "npm run dev"]]), JSON.stringify(listener.taskStarts.map(start => [start.taskId, start.command])));
      Assert.areEqual(JSON.stringify([{ taskId: "server", text: "starting\ndone\n" }]), JSON.stringify(listener.taskOutputs));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Completed, 0]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status, end.exitCode])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async showsNoTaskForACommandThatEndsBeforeItsListingAnswersThoughCodexCountsTokensMeanwhile(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINAL_END: "beforeList" });
    const listener = new RecordingTurnListener();
    const unsubscribed = host.directory.resolve("profile", "unsubscribed");
    try {
      const result = await adapter.runTurn(host.createRequest("backgroundEnds", host.createProvider()), listener, new AbortController().signal);
      host.idleTimer.advance(host.timings.idleLimit);
      await host.programs.untilAsync(() => existsSync(unsubscribed), "The task output was not unsubscribed.");

      Assert.areEqual(result.nativeSessionId, readFileSync(unsubscribed, "utf8"));
      Assert.areEqual(0, listener.taskStarts.length);
      Assert.areEqual(0, listener.taskEnds.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async unsubscribesThroughAMarkerLockThatADeadServerLeftBehind(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINAL_END: "beforeList" });
    const unsubscribed = host.directory.resolve("profile", "unsubscribed");
    const lock = `${unsubscribed}.lock`;
    mkdirSync(host.directory.resolve("profile"), { recursive: true });
    writeFileSync(lock, String(spawnSync(process.execPath, ["-e", ""]).pid));
    try {
      const result = await adapter.runTurn(host.createRequest("backgroundEnds", host.createProvider()), new RecordingTurnListener(), new AbortController().signal);
      host.idleTimer.advance(host.timings.idleLimit);
      await host.programs.untilAsync(() => existsSync(unsubscribed) && !existsSync(lock), "The thread was not unsubscribed past the dead server's lock.");

      Assert.areEqual(result.nativeSessionId, readFileSync(unsubscribed, "utf8"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsTheAppServerNamingTheMarkerLockWhenARunningOwnerHoldsItPastTheWait(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINAL_END: "beforeList", TEAMRUN_FAKE_CODEX_LOCK_WAIT: "100" });
    const lock = host.directory.resolve("profile", "unsubscribed.lock");
    mkdirSync(host.directory.resolve("profile"), { recursive: true });
    writeFileSync(lock, String(process.pid));
    try {
      await adapter.runTurn(host.createRequest("backgroundEnds", host.createProvider()), new RecordingTurnListener(), new AbortController().signal);
      host.idleTimer.advance(host.timings.idleLimit);
      await host.programs.reachAsync(() => host.programs.closed.length === 1, "The app server did not end while the lock was held.");

      const closed = host.programs.closed[0];
      Assert.areEqual(`6|true|true`, `${closed?.code}|${(closed?.stderr ?? "").includes(`The fake Codex app server waited 100 ms for ${lock}`)}|${existsSync(lock)}`, JSON.stringify(host.programs.closed));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async showsACommandStillRunningWhenItsModelRoundEndsAndStreamsItsOutputWhileOnlyCommandsFollow(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("backgroundRound"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.taskOutputs.length === 2, "The listener did not see 2 task outputs.");
      const during = JSON.stringify(listener.taskStarts.map(start => [start.taskId, start.command]));
      controller.abort();
      await running;

      Assert.areEqual(JSON.stringify([["server", "npm run dev"]]), during);
      Assert.areEqual(JSON.stringify([{ taskId: "server", text: "starting\n" }, { taskId: "server", text: "ready\n" }]), JSON.stringify(listener.taskOutputs));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async showsNoTaskForACommandThatEndsInItsRoundOrStartsInTheNextOne(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("backgroundRound"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.taskStarts.length > 0, "The listener did not see a task start.");
      controller.abort();
      await running;

      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(listener.taskStarts.map(start => start.taskId)));
      Assert.areEqual(0, listener.taskEnds.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsACommandShownWhenItsModelRoundEndsThroughTheProcessItStartedWith(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("backgroundRound"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      await listener.taskStarts[0]?.stop();
      controller.abort();
      const result = await running;
      const next = new RecordingTurnListener();
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), result.nativeSessionId), next,
        new AbortController().signal);

      Assert.areEqual(JSON.stringify(["p-1"]), JSON.stringify(JSON.parse(next.details.find(t => t.kind === DetailKind.Text)!.text).terminates));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped, null]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status, end.exitCode])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsACommandShownWhenItsModelRoundEndsWhenItsItemCompletes(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("backgroundRoundEnds"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The listener did not see a task end.");
      controller.abort();
      await running;

      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(listener.taskStarts.map(start => start.taskId)));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Completed, 0]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status, end.exitCode])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsACommandShownWhenItsModelRoundEndsWhenTheAppServerExits(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("backgroundRound"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      controller.abort();
      await running;
      await adapter.runTurn(host.createRequest("exit"), new RecordingTurnListener(), new AbortController().signal);
      await host.programs.reachAsync(() => listener.taskEnds.length === 1, "The listener did not see a task end.");

      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Ended]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async showsNoTaskForACommandInItsFirstWaitWhenTheTurnIsStoppedAndCodexCountsTokensBeforeEndingIt(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("backgroundStoppedWait"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.details.length > 0, "The listener did not see a detail.");
      controller.abort();
      await running;

      Assert.areEqual(0, listener.taskStarts.length);
      Assert.areEqual(0, listener.taskEnds.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsACommandInItsFirstWaitWithTheStoppedTurnWhenCodexLeavesItRunning(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    try {
      const result = await CodexTasksTests.stopAsync(host, adapter, "firstWaitStopped", listener);
      await host.programs.untilAsync(async () => await host.readTerminatesAsync(adapter, result) === JSON.stringify(["p-1"]), "The command was not ended.");

      Assert.areEqual(JSON.stringify([0, 0, 0]), JSON.stringify([listener.taskStarts.length, listener.wakes.length, listener.owedTasks.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("firstWaitStopped", 0)
  @TestData("pollStopped", 0)
  @TestData("answerStopped", 1)
  public async wakesForACommandThatOutlivesAStoppedTurnOnlyWhenTheTurnDidntWaitOnIt(prompt: string, wakes: number): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINATE: "fail" });
    const listener = new RecordingTurnListener();
    try {
      await CodexTasksTests.stopAsync(host, adapter, prompt, listener);
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The command did not end.");
      await adapter.shutdown();

      Assert.areEqual(JSON.stringify([1, BackgroundTaskStatus.Completed]), JSON.stringify([listener.taskStarts.length, listener.taskEnds[0]?.status]));
      Assert.areEqual(JSON.stringify([wakes, wakes]), JSON.stringify([listener.wakes.length, listener.owedTasks.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async wakesNoOneForACommandOfAnEarlierReplyThatTheStoppedReplyWaitedOn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const earlier = new RecordingTurnListener();
    const stopped = new RecordingTurnListener();
    try {
      const first = await adapter.runTurn(host.createRequest("background"), earlier, new AbortController().signal);
      await host.programs.untilAsync(() => earlier.taskStarts.length === 1, "The first reply's command did not start.");
      const result = await CodexTasksTests.stopAsync(host, adapter, "earlierPollStopped", stopped, first.nativeSessionId);
      await host.programs.untilAsync(() => earlier.taskEnds.length === 1 && stopped.taskEnds.length === 1, "The commands did not end.");
      await adapter.shutdown();

      Assert.areEqual(JSON.stringify([first.nativeSessionId, TurnOutcome.Interrupted]), JSON.stringify([result.nativeSessionId, result.outcome]));
      Assert.areEqual(JSON.stringify([[], ["build"]]), JSON.stringify([earlier.owedTasks, stopped.owedTasks]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @Timeout(120_000)
  @TestData(false)
  @TestData(true)
  public async wakesNoOneForACommandAStoppedRealCodexWaitedOnAsync(isPolled: boolean): Promise<void> {
    await using codex = await WaitingCodex.startAsync(isPolled);
    const controller = new AbortController();
    const running = codex.run(controller.signal);
    await codex.untilWaitingAsync(running);
    const before = codex.isCommandRunning;
    controller.abort();
    const result = await running;
    if (isPolled) {
      codex.endCommand();
      await codex.host.programs.untilAsync(() => codex.listener.taskEnds.length === 1, "The command did not end.");
    }
    else
      await codex.host.programs.untilAsync(() => !codex.isCommandRunning, "The command still runs.");

    Assert.areEqual(JSON.stringify([true, TurnOutcome.Interrupted]), JSON.stringify([before, result.outcome]), String(result.error));
    Assert.areEqual(JSON.stringify([isPolled ? 1 : 0, 0, 0]),
      JSON.stringify([codex.listener.taskStarts.length, codex.listener.wakes.length, codex.listener.owedTasks.length]));
  }

  @TestMethod
  public async showsACommandAndStreamsItsOutputWhileTheTurnRunsOnceCodexPollsItBesideAnotherCommand(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("backgroundPolled"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.taskOutputs.length === 2, "The listener did not see 2 task outputs.");
      const during = JSON.stringify(listener.taskStarts.map(start => [start.taskId, start.command]));
      controller.abort();

      Assert.areEqual(TurnOutcome.Interrupted, (await running).outcome);
      Assert.areEqual(JSON.stringify([["server", "npm run dev"]]), during);
      Assert.areEqual(JSON.stringify([{ taskId: "server", text: "starting\n" }, { taskId: "server", text: "ready\n" }]), JSON.stringify(listener.taskOutputs));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async showsNoTaskForAForegroundCommandThatRunsBesideAPolledOne(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("backgroundPolled"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.taskStarts.length > 0, "The listener did not see a task start.");
      controller.abort();
      await running;

      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(listener.taskStarts.map(start => start.taskId)));
      Assert.areEqual(0, listener.taskEnds.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsACommandShownOnceCodexPollsItThroughItsProcess(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("backgroundPolled"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      await listener.taskStarts[0]?.stop();
      controller.abort();
      const result = await running;
      const next = new RecordingTurnListener();
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), result.nativeSessionId), next,
        new AbortController().signal);

      Assert.areEqual(JSON.stringify(["p-1"]), JSON.stringify(JSON.parse(next.details.find(t => t.kind === DetailKind.Text)!.text).terminates));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped, null]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status, end.exitCode])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsACommandShownOnceCodexPollsItWhenItsItemCompletes(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("backgroundPolledEnds"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The listener did not see a task end.");
      controller.abort();
      await running;

      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(listener.taskStarts.map(start => start.taskId)));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Completed, 0]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status, end.exitCode])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsABackgroundTerminalThroughCodexAndReleasesTheThreadOnlyAfterItsLastTurnAndTask(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const payload = async (threadId: string | null): Promise<{ unsubscribes: string[] }> => {
      const next = new RecordingTurnListener();
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), threadId), next,
        new AbortController().signal);
      return JSON.parse(next.details.find(t => t.kind === DetailKind.Text)!.text);
    };
    try {
      const result = await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      await payload(result.nativeSessionId);
      await listener.taskStarts[0]?.stop();
      await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.idleLimit, host.timings.idleLimit]), "The thread was not kept for the idle limit after its turns and task.");
      host.idleTimer.advance(host.timings.idleLimit);

      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped, null]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status, end.exitCode])));
      Assert.areEqual(JSON.stringify([result.nativeSessionId]), JSON.stringify((await payload(result.nativeSessionId)).unsubscribes));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsATerminalSilentForTheSilenceLimitThenTheIdleAppServerAndResumesTheThreadOnANewOne(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STORED: "thread-1" });
    const listener = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1 && LimitWaits.are(host.idleTimer, [host.timings.silenceLimit, host.timings.idleLimit]), "The held thread did not start its silence and idle limits.");
      host.idleTimer.advance(host.timings.silenceLimit - 1);
      const held = [listener.taskEnds.length, adapter.clientCount];
      host.idleTimer.advance(1);
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The silent terminal was not stopped.");
      await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.idleLimit]), "The app-server with no thread left did not start its idle limit.");
      host.idleTimer.advance(host.timings.idleLimit - 1);
      const kept = adapter.clientCount;
      host.idleTimer.advance(1);
      await host.programs.untilAsync(() => adapter.clientCount === 0, "The idle app-server was not stopped.");
      const next = new RecordingTurnListener();
      const resumed = await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null),
        result.nativeSessionId), next, new AbortController().signal);
      const payload = JSON.parse(next.details.find(t => t.kind === DetailKind.Text)?.text ?? "{}");

      Assert.areEqual(1_800_000, host.timings.idleLimit);
      Assert.areEqual(JSON.stringify([0, 1, 1]), JSON.stringify([...held, kept]));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status])));
      Assert.areEqual(TurnOutcome.Completed, resumed.outcome);
      Assert.areEqual(JSON.stringify([result.nativeSessionId, []]), JSON.stringify([payload.thread?.threadId, payload.unsubscribes]));
      Assert.areEqual(1, adapter.clientCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsTheThreadForTheIdleLimitAfterATurnSoTheNextTurnSkipsTheResumeAndResumesItOnceReleased(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const payload = async (threadId: string | null): Promise<{ thread: { threadId?: string }; unsubscribes: string[] }> => {
      const next = new RecordingTurnListener();
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), threadId), next,
        new AbortController().signal);
      return JSON.parse(next.details.find(t => t.kind === DetailKind.Text)?.text ?? "{}");
    };
    try {
      const first = await adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
      await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.idleLimit]), "The thread was not kept for the idle limit after its turn.");
      host.idleTimer.advance(host.timings.idleLimit - 1);
      const kept = await payload(first.nativeSessionId);
      await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [1, host.timings.idleLimit]), "The thread was not kept for the idle limit after its second turn.");
      host.idleTimer.advance(host.timings.idleLimit);
      await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.idleLimit]), "The released thread did not leave the app-server idle.");
      const resumed = await payload(first.nativeSessionId);

      Assert.areEqual(JSON.stringify([null, []]), JSON.stringify([kept.thread.threadId ?? null, kept.unsubscribes]));
      Assert.areEqual(JSON.stringify([first.nativeSessionId, [first.nativeSessionId]]), JSON.stringify([resumed.thread.threadId, resumed.unsubscribes]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async pausesTheSilenceLimitWhileANewTurnRunsOnTheThreadAndRestartsItWhenTheTurnEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const controller = new AbortController();
    try {
      const result = await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1 && LimitWaits.are(host.idleTimer, [host.timings.silenceLimit, host.timings.idleLimit]), "The held thread did not start its silence and idle limits.");
      const running = adapter.runTurn(host.createRequest("hold", null, result.nativeSessionId), new RecordingTurnListener(), controller.signal);
      await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.idleLimit]), "The new turn did not pause the silence limit.");
      host.idleTimer.advance(host.timings.silenceLimit);
      const during = listener.taskEnds.length;
      controller.abort();
      await running;
      await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.silenceLimit, host.timings.idleLimit]), "The end of the turn did not restart the silence limit beside the turn's idle limit.");
      host.idleTimer.advance(host.timings.silenceLimit - 1);
      const before = listener.taskEnds.length;
      host.idleTimer.advance(1);
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The silent terminal was not stopped after the turn.");

      Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([during, before]));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async runsATurnThatStartsWhileTheIdleAppServerStopsOnANewAppServer(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    try {
      await adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
      const idle = (): boolean => {
        host.idleTimer.advance(host.timings.idleLimit);
        return adapter.clientCount === 0;
      };
      await host.programs.untilAsync(idle, "The idle app-server was not stopped.");
      const result = await adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
      await host.programs.untilAsync(() => host.programs.ended.length === 1, "The idle app-server did not end.");

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(JSON.stringify([2, host.programs.started[0]?.processId]), JSON.stringify([host.programs.started.length, host.programs.ended[0]]));
      Assert.areEqual(1, adapter.clientCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("fail","thread/backgroundTerminals/terminate: terminate refused (code -32000)")
  @TestData("no", "Codex did not stop the command.")
  public async rejectsWithCodexsAnswerWhenTheTerminalIsNotStoppedAndEndsItWithCodex(mode: string, expected: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINATE: mode });
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      let refusal: unknown = null;
      await listener.taskStarts[0]?.stop().catch((error: unknown) => { refusal = error; });

      Assert.areEqual(expected, refusal instanceof Error ? refusal.message : null);
      Assert.areEqual(0, listener.taskEnds.length);
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Ended]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status])));
  }

  @TestMethod
  public async wakesTheTeammateWithTheResultOfACommandThatEndsAfterItsReply(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_WAKE: "prompt", TEAMRUN_FAKE_CODEX_TERMINAL_EXIT: "2" });
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);
    try {
      await adapter.runTurn(host.createRequest("backgroundEnds"), listener, new AbortController().signal);
      const reply = await host.programs.resultAsync(woken, "The command's end started no turn.");

      Assert.areEqual(TurnOutcome.Completed, reply.outcome);
      Assert.areEqual(JSON.stringify([["server", "npm run dev", ["server"]]]), JSON.stringify(listener.wakes.map(t => [t.taskId, t.command, t.endedTaskIds])));
      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(listener.owedTasks));
      Assert.isTrue(follower.texts.some(t => t.endsWith(Resources.formatCodexCommandResult("npm run dev", 2, "starting\ndone\n"))), follower.texts.join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("commandEnds", 1, 0)
  @TestData("commandEndsRead", 0, 1)
  public async wakesForACommandThatEndedDuringTheTurnOnlyWhenTheModelWasntAskedAgainAfterIt(prompt: string, wakes: number, dropped: number): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(host.createRequest(prompt), listener, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(JSON.stringify([wakes, dropped]), JSON.stringify([listener.wakes.length, listener.droppedTasks.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async wakesNoOneForACommandThePersonStops(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      await listener.taskStarts[0]?.stop();

      Assert.areEqual(1, listener.taskEnds.length);
      Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([listener.wakes.length, listener.owedTasks.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async failsATaskWhoseCommandEndsWithAnExitCodeOtherThanZero(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINAL_EXIT: "2" });
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("backgroundEnds"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The listener did not see a task end.");

      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Failed, 2]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status, end.exitCode])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsAStoppedTaskOnceWhenCodexEndsItsItemBeforeAnsweringTheStop(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINATE: "late" });
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      await listener.taskStarts[0]?.stop();

      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped, null]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status, end.exitCode])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsTheOutputAndExitCodeCodexSendsForAStoppedTaskBeforeAnsweringTheStop(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINATE: "lateOutput" });
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      await listener.taskStarts[0]?.stop();

      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped, 143]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status, end.exitCode])));
      Assert.areEqual(JSON.stringify(["server", "stopping\n"]), JSON.stringify([listener.taskOutputs.at(-1)?.taskId, listener.taskOutputs.at(-1)?.text]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async showsNoTaskAndReleasesTheThreadWhenCodexCannotListItsTerminals(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_LIST: "fail" });
    const listener = new RecordingTurnListener();
    const payload = async (threadId: string | null): Promise<{ unsubscribes: string[] }> => {
      const next = new RecordingTurnListener();
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), threadId), next,
        new AbortController().signal);
      return JSON.parse(next.details.find(t => t.kind === DetailKind.Text)!.text);
    };
    try {
      const result = await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      await payload(result.nativeSessionId);
      host.idleTimer.advance(host.timings.idleLimit);

      Assert.areEqual(0, listener.taskStarts.length);
      Assert.areEqual(result.nativeSessionId, (await payload(result.nativeSessionId)).unsubscribes[0] ?? null);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsTheOldAppServerForATaskAfterTheCodexCliChangesAndStopsItOnceTheTaskEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile });
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      host.idleTimer.advance(host.timings.idleLimit);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      host.installCodex(versionFile, "1.1.0");
      await adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
      const during = adapter.clientCount;
      await listener.taskStarts[0]?.stop();
      await host.programs.untilAsync(() => host.programs.ended.length === 1, "The task's program did not end.");

      Assert.areEqual(2, during);
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status])));
      Assert.areEqual(1, adapter.clientCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async waitsForTheOldServersTaskBeforeResumingAndReleasingTheThreadAfterAnUpdate(late: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const provider = host.createProvider();
    const environment: NodeJS.ProcessEnv = { ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile, TEAMRUN_FAKE_CODEX_STORED: "kept" };
    const adapter = host.createAdapter(environment);
    const listener = new RecordingTurnListener();
    const releaseList = host.directory.resolve("profile", "list-release");
    const signal = new AbortController().signal;
    const unsubscribes = async (): Promise<string> => {
      const last = new RecordingTurnListener();
      const resumed = await adapter.runTurn(host.createRequest("role-payload", provider, "kept"), last, signal);
      Assert.areEqual(TurnOutcome.Completed, resumed.outcome);
      Assert.areEqual("kept", resumed.nativeSessionId);
      return JSON.stringify(JSON.parse(last.details.find(t => t.kind === DetailKind.Text)?.text ?? "{}").unsubscribes);
    };
    try {
      await adapter.runTurn(host.createRequest("background", provider, "kept"), listener, signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      environment["TEAMRUN_FAKE_CODEX_LIST"] = "held";
      host.installCodex(versionFile, "1.1.0");
      const next = new RecordingTurnListener();
      const reply = adapter.runTurn(host.createRequest("complete", provider, "kept"), next, signal);
      const waits = (): boolean => next.details.some(t => t.kind === DetailKind.Note && t.text.includes("npm run dev"));
      try {
        await Wait.untilOrSettled(waits, reply);
        Assert.isTrue(waits());
        Assert.areEqual(0, next.starts.length);
        Assert.areEqual(0, listener.taskEnds.length);
      }
      finally {
        await listener.taskStarts[0]?.stop();
      }
      const result = await reply;
      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("kept", result.nativeSessionId);
      await host.programs.untilAsync(() => host.programs.ended.length === 1, "The task's program did not end.");
      await host.programs.untilAsync(() => existsSync(host.directory.resolve("profile", "list")), "The replacement server did not list terminals.");
      if (late) {
        host.idleTimer.advance(host.timings.idleLimit);
        Assert.areEqual("[]", await unsubscribes());
      }
      writeFileSync(releaseList, "");
      const idle = (): boolean => LimitWaits.are(host.idleTimer, [host.timings.idleLimit]);
      await host.programs.untilAsync(idle, "The terminal list did not finish before the last thread hold expired.");
      host.idleTimer.advance(host.timings.idleLimit);
      await host.programs.untilAsync(idle, "The released thread did not leave the replacement app-server idle.");

      Assert.areEqual(JSON.stringify(["kept"]), await unsubscribes());
      Assert.areEqual(2, host.programs.started.length);
      Assert.areEqual(1, adapter.clientCount);
    }
    finally {
      if (!existsSync(releaseList))
        writeFileSync(releaseList, "");
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async stopsARunningTaskThroughCodexBeforeShuttingItsAppServerDown(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status])));
  }

  @TestMethod
  public async asksForNoFurtherPageOnceTheListNoLongerMattersAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const client = host.createClient({ ...host.environment, TEAMRUN_FAKE_CODEX_LIST: "broken" });
    await client.start();
    const tasks = new CodexTasks(client, "thread-1", new RecordingTurnListener(), 5_000, () => Promise.resolve());

    const listed = await tasks.readListedAsync(AbortSignal.abort());

    Assert.areEqual(0, listed?.size);
    await Assert.throwsAsync(() => tasks.readListedAsync(new AbortController().signal), AppServerException);
  }

  @TestMethod
  public async stopsATaskListedWhileTheAppServerShutsDown(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_LIST: "slow" });
    const listener = new RecordingTurnListener();
    let started = -1;
    try {
      await adapter.runTurn(host.createRequest("background"), listener, new AbortController().signal);
      started = listener.taskStarts.length;
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(0, started);
    Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Stopped]]), JSON.stringify(listener.taskEnds.map(end => [end.taskId, end.status])));
  }

  @TestMethod
  public async showsNoTaskForACommandThatEndsInItsTurn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("complete"), listener, new AbortController().signal);

      Assert.areEqual(0, listener.taskStarts.length);
    }
    finally { await adapter.shutdown(); }
  }

  private static async stopAsync(host: CodexTestHost, adapter: CodexAdapter, prompt: string, listener: RecordingTurnListener,
    resume: string | null = null): Promise<TurnResult> {
    const controller = new AbortController();
    const running = adapter.runTurn(host.createRequest(prompt, null, resume), listener, controller.signal);
    await listener.textAsync("Waiting");
    controller.abort();
    return running;
  }
}
