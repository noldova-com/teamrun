/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";
import { Assert, Category, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type ITimer, McpEndpoint, NodeTimer, SessionTokens, type TaskEnd, TurnOutcome, TurnRequest, type TurnResult, TurnTools, type TurnWake, WakeTurn } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { AuthStatus, BackgroundTaskStatus, DetailKind, Provider, RequestedSettings } from "@noldova/teamrun.protocol";
import { AcpAdapter, AcpTasks, CommandRunner, type GrokAdapter, GrokAgent, GrokHome, GrokImageReader, type IProcessTree, NodeProcessStarter, ProcessCommand, ProcessTree, ProviderTimings, Resources, TaskException } from "@noldova/teamrun.providers";

import { FakeTaskTree } from "../../fixtures/fake-task-tree.fixture.js";
import { GrokTestHost } from "../../fixtures/grok-test-host.fixture.js";
import { LimitWaits } from "../../fixtures/limit-waits.fixture.js";
import { RecordedMcpServers } from "../../fixtures/recorded-mcp-servers.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { MovedHomeStarter } from "../../fixtures/moved-home-starter.fixture.js";
import { RefusedStopStarter } from "../../fixtures/refused-stop-starter.fixture.js";
import { SettledProcessTree } from "../../fixtures/settled-process-tree.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";

const command = "Write-Output 'background wait started'; Start-Sleep -Seconds 60; Write-Output 'background wait done'";

class AdoptingEndpoint extends McpEndpoint {
  public readonly adoptions: (string | null)[] = [];
  private readonly registry: SessionTokens;

  public constructor(tokens: SessionTokens, session: string) {
    super("http://127.0.0.1:4711/mcp", tokens, session);
    this.registry = tokens;
  }

  public override adopt(token: string): boolean {
    const moved = super.adopt(token);
    this.adoptions.push(moved ? this.registry.find(token) : null);
    return moved;
  }
}

class TreeWatchingListener extends RecordingTurnListener {
  public readonly runningAtEnd: number[] = [];
  public readonly ended: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  public tree: readonly number[] = [];

  public static runs(processId: number): boolean {
    return FakeTaskTree.runs(processId);
  }

  public override async onTaskEndedAsync(end: TaskEnd): Promise<void> {
    this.runningAtEnd.push(this.tree.filter(t => TreeWatchingListener.runs(t)).length);
    await super.onTaskEndedAsync(end);
    this.ended.resolve();
  }
}

class HeldTaskEndListener extends RecordingTurnListener {
  public heldEnd: Promise<void> | null = null;

  public override async onTaskEndedAsync(end: TaskEnd): Promise<void> {
    await super.onTaskEndedAsync(end);
    const held = this.heldEnd;
    this.heldEnd = null;
    if (!Object.isNull(held))
      await held;
  }
}

class TreeEndTimer implements ITimer {
  private static readonly POLL_INTERVAL: number = 10;
  private readonly listener: TreeWatchingListener;
  private readonly timer: ITimer = new NodeTimer();

  public constructor(listener: TreeWatchingListener) {
    this.listener = listener;
  }

  public now(): number {
    return this.timer.now();
  }

  public async delayAsync(_milliseconds: number, signal: AbortSignal): Promise<void> {
    while (!signal.aborted && this.listener.tree.some(t => TreeWatchingListener.runs(t)))
      await Wait.delay(TreeEndTimer.POLL_INTERVAL);
    signal.throwIfAborted();
  }
}

@Category("ProcessListing")

@TestClass
export class AcpTasksTests {
  @TestMethod
  public async leavesOtherSessionsAndMessagesThatAreNoTasksToTheTurn(): Promise<void> {
    const listener = new RecordingTurnListener();
    const tasks = new AcpTasks(listener, "s", "Agent", new ManualTimer(), () => Promise.resolve(), () => undefined,
      () => listener, () => Promise.resolve(), 1000);
    const started = { sessionUpdate: "task_backgrounded", task_id: "t", tool_call_id: "c", command: "npm start" };

    const handled = [
      await tasks.handleAsync("_x.ai/task_backgrounded", JsonReader.fromValue({ update: started })),
      await tasks.handleAsync("_x.ai/task_backgrounded", JsonReader.fromValue({ sessionId: "other", update: started })),
      await tasks.handleAsync("_x.ai/task_backgrounded", JsonReader.fromValue({ sessionId: "s" })),
      await tasks.handleAsync("session/update", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "agent_message_chunk" } })),
      await tasks.handleAsync("session/update", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call_update", toolCallId: "c" } })),
      await tasks.handleAsync("_x.ai/session_notification", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call_update", toolCallId: "c" } }))
    ];

    Assert.areEqual(JSON.stringify([false, false, false, false, false, false]), JSON.stringify(handled));
    Assert.isTrue(tasks.isIdle);
    Assert.areEqual(0, listener.taskStarts.length);
  }

  @TestMethod
  public async startsATaskOnceAndShowsOnlyTheOutputItsToolCallAdds(): Promise<void> {
    const listener = new RecordingTurnListener();
    const tasks = new AcpTasks(listener, "s", "Agent", new ManualTimer(), () => Promise.resolve(), () => undefined,
      () => listener, () => Promise.resolve(), 1000);
    const outputAsync = (text: JsonObject[] | null, status: string | null = null, toolCallId: string = "c"): Promise<boolean> => tasks.handleAsync("session/update",
      JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call_update", toolCallId, ...Object.isNull(text) ? {} : { content: text },
        ...Object.isNull(status) ? {} : { status } } }));
    const text = (value: string): JsonObject => ({ type: "content", content: { type: "text", text: value } });

    await AcpTasksTests.startAsync(tasks, "t", "c");
    await AcpTasksTests.startAsync(tasks, "t", "c");
    const handled = [
      await outputAsync([text("one")]),
      await outputAsync([text("one")]),
      await outputAsync([text("one"), text(" two")]),
      await outputAsync([text("new")]),
      await outputAsync([{ type: "diff" }, { type: "content", content: { type: "image" } }]),
      await outputAsync(null),
      await outputAsync([text("done")], "completed"),
      await outputAsync([text("x")], null, "unknown")
    ];

    Assert.areEqual(JSON.stringify([true, true, true, true, true, true, false, false]), JSON.stringify(handled));
    Assert.areEqual(JSON.stringify([["t", "npm start"]]), JSON.stringify(listener.taskStarts.map(t => [t.taskId, t.command])));
    Assert.areEqual(JSON.stringify(["one", " two", "new"]), JSON.stringify(listener.taskOutputs.map(t => t.text)));
    Assert.isFalse(tasks.isIdle);
  }

  @TestMethod
  public async endsATaskWithTheRestOfItsSnapshotAndSaysWhenATurnFollows(): Promise<void> {
    const listener = new RecordingTurnListener();
    const wakes: TurnWake[] = [];
    const tasks = new AcpTasks(listener, "s", "Agent", new ManualTimer(), () => Promise.resolve(), t => wakes.push(t),
      () => listener, () => Promise.resolve(), 1000);

    await AcpTasksTests.startAsync(tasks, "done", "c");
    await AcpTasksTests.startAsync(tasks, "failed", null);
    await AcpTasksTests.startAsync(tasks, "unknown", null);
    await AcpTasksTests.completeAsync(tasks, { task_id: "done", output: "all", exit_code: 0, explicitly_killed: false }, true);
    await AcpTasksTests.completeAsync(tasks, { task_id: "failed", exit_code: 1 }, false);
    await AcpTasksTests.completeAsync(tasks, { task_id: "unknown", output: "" });
    await AcpTasksTests.completeAsync(tasks, { task_id: "late", command: "npm test" }, true);
    await AcpTasksTests.completeAsync(tasks, { task_id: "gone" }, true);
    const output = await tasks.handleAsync("session/update", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call_update", toolCallId: "c",
      content: [{ type: "content", content: { type: "text", text: "after" } }] } }));

    Assert.areEqual(JSON.stringify([["done", "all"]]), JSON.stringify(listener.taskOutputs.map(t => [t.taskId, t.text])));
    Assert.areEqual(JSON.stringify([["done", BackgroundTaskStatus.Completed, 0], ["failed", BackgroundTaskStatus.Failed, 1], ["unknown", BackgroundTaskStatus.Failed, null]]),
      JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status, t.exitCode])));
    Assert.areEqual(JSON.stringify([["done", "npm start"], ["late", "npm test"], ["gone", null]]), JSON.stringify(wakes.map(t => [t.taskId, t.command])));
    Assert.isFalse(output);
    Assert.isTrue(tasks.isIdle);
  }

  @TestMethod
  public async saysAWakeIsOwedBeforeItEndsATaskOnlyWhenGrokSaysItsTurnFollows(): Promise<void> {
    const listener = new RecordingTurnListener();
    const tasks = new AcpTasks(listener, "s", "Agent", new ManualTimer(), () => Promise.resolve(), () => undefined,
      () => listener, () => Promise.resolve(), 1000);

    await AcpTasksTests.startAsync(tasks, "quiet", null);
    await AcpTasksTests.startAsync(tasks, "waking", null);
    await AcpTasksTests.completeAsync(tasks, { task_id: "quiet", exit_code: 0 }, false);
    await AcpTasksTests.completeAsync(tasks, { task_id: "waking", exit_code: 0 }, true);

    Assert.areEqual(JSON.stringify([[1], ["waking"]]), JSON.stringify([listener.owedWakes, listener.owedTasks]));
    Assert.areEqual(2, listener.taskEnds.length);
  }

  @TestMethod
  public async stopsATaskGrokListsAsRunningThroughItsProcessTreeAndShowsItStoppedWhenItEnds(): Promise<void> {
    const listener = new RecordingTurnListener();
    const ended: number[][] = [];
    const timer = new ManualTimer();
    const tasks = new AcpTasks(listener, "s", "Agent", timer, (t, u) => { ended.push([t, u]); return Promise.resolve(); }, () => undefined,
      () => listener, () => Promise.resolve(), 1000);
    const stop = (index: number): Promise<string | null> => (listener.taskStarts[index]?.stop() ?? Promise.resolve()).then(() => null,
      (error: unknown) => error instanceof TaskException ? error.message : String(error));

    await AcpTasksTests.startAsync(tasks, "a", "c");
    await AcpTasksTests.startAsync(tasks, "b", "d");
    await AcpTasksTests.startAsync(tasks, "c", "e");
    const unlisted = await stop(0);
    timer.advance(500);
    await AcpTasksTests.startedAsync(tasks, "c", { type: "BackgroundTaskStarted", pid: 41 });
    timer.advance(500);
    await AcpTasksTests.startedAsync(tasks, "e", { type: "BackgroundTaskStarted", pid: 43 });
    await AcpTasksTests.startedAsync(tasks, "d", { type: "Bash", pid: 42 });
    await tasks.handleAsync("session/update", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call_update", toolCallId: "d", status: "completed",
      rawOutput: null } }));
    await tasks.handleAsync("session/update", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call_update", toolCallId: "d", status: "completed" } }));
    await AcpTasksTests.startedAsync(tasks, "d", { type: "BackgroundTaskStarted", pid: "42" });
    const listed = await tasks.handleAsync("x.ai/session_notification", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "background_tasks", tasks: [
      { task_id: "a", status: "running" }, { task_id: "b", status: "running" }, { task_id: "c", status: "completed" }] } }));
    const unknown = await stop(1);
    const gone = await stop(2);
    const stopped = await stop(0);
    await AcpTasksTests.completeAsync(tasks, { task_id: "a", exit_code: null, explicitly_killed: false });

    Assert.isTrue(listed);
    Assert.areEqual("Agent no longer lists this task as running, so TeamRun stopped nothing.", unlisted);
    Assert.areEqual("Agent named no process for this task, so TeamRun can't stop it.", unknown);
    Assert.areEqual("Agent no longer lists this task as running, so TeamRun stopped nothing.", gone);
    Assert.isNull(stopped);
    Assert.areEqual(JSON.stringify([[41, timer.now() - 500]]), JSON.stringify(ended));
    Assert.areEqual(JSON.stringify([["a", BackgroundTaskStatus.Stopped, null]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status, t.exitCode])));
  }

  @TestMethod
  public async endsOnlyOnceATaskThatGrokCompletesWhileTheTurnEndsTheTasksBeforeIt(): Promise<void> {
    const listener = new HeldTaskEndListener();
    const tasks = new AcpTasks(listener, "s", "Agent", new ManualTimer(), () => Promise.resolve(), () => undefined,
      () => listener, () => Promise.resolve(), 1000);
    await AcpTasksTests.startAsync(tasks, "first", "c");
    await AcpTasksTests.startAsync(tasks, "second", "d");
    const held = Promise.withResolvers<void>();
    listener.heldEnd = held.promise;

    const ending = tasks.endAllAsync();
    await Wait.until(() => listener.taskEnds.length === 1, "The first task did not end.");
    await AcpTasksTests.completeAsync(tasks, { task_id: "second", exit_code: 0 });
    held.resolve();
    await ending;

    Assert.areEqual(JSON.stringify([["first", BackgroundTaskStatus.Ended], ["second", BackgroundTaskStatus.Completed]]),
      JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status])));
    Assert.isTrue(tasks.isIdle);
  }

  @TestMethod
  public async keepsATaskWhoseTreeCouldNotBeEndedAsGrokEndsItAndEndsTheRestStoppedOrEnded(): Promise<void> {
    const listener = new RecordingTurnListener();
    const tasks = new AcpTasks(listener, "s", "Agent", new ManualTimer(), t => t === 41 ? Promise.reject(new Error("Not under the agent")) : Promise.resolve(),
      () => undefined,
      () => listener, () => Promise.resolve(), 1000);

    await AcpTasksTests.startAsync(tasks, "refused", "c");
    await AcpTasksTests.startAsync(tasks, "stopped", "d");
    await AcpTasksTests.startAsync(tasks, "unknown", "e");
    await AcpTasksTests.startedAsync(tasks, "c", { type: "BackgroundTaskStarted", pid: 41 });
    await AcpTasksTests.startedAsync(tasks, "d", { type: "BackgroundTaskStarted", pid: 42 });
    await tasks.handleAsync("_x.ai/session_notification", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "background_tasks", tasks: [
      { task_id: "refused", status: "running" }, { task_id: "stopped", status: "running" }, { task_id: "unknown", status: "running" }] } }));
    const refused = await listener.taskStarts[0]!.stop().then(() => null, (error: unknown) => (error as Error).message);
    await AcpTasksTests.completeAsync(tasks, { task_id: "refused", exit_code: 1 });
    await AcpTasksTests.startAsync(tasks, "again", "f");
    await AcpTasksTests.startedAsync(tasks, "f", { type: "BackgroundTaskStarted", pid: 41 });
    await tasks.stopAll();
    await tasks.endAllAsync();

    Assert.areEqual("Not under the agent", refused);
    Assert.areEqual(JSON.stringify([["refused", BackgroundTaskStatus.Failed], ["stopped", BackgroundTaskStatus.Stopped], ["unknown", BackgroundTaskStatus.Ended],
      ["again", BackgroundTaskStatus.Ended]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status])));
    Assert.isTrue(tasks.isIdle);
  }

  @TestMethod
  public async offersACommandGrokRunsOnceAndWithdrawsItWhenItEndsOrGrokMovesItOrStops(): Promise<void> {
    const listener = new RecordingTurnListener();
    const tasks = AcpTasksTests.movable(listener, new ManualTimer(), []);

    const handled = [
      await AcpTasksTests.commandAsync(tasks, "done", { status: "pending", rawOutput: { type: "Bash" } }),
      await AcpTasksTests.commandAsync(tasks, "done", { status: "in_progress" }),
      await AcpTasksTests.commandAsync(tasks, "other", { status: "in_progress", rawOutput: { type: "ReadFile" } }),
      await AcpTasksTests.commandAsync(tasks, "text", { status: "in_progress", rawOutput: "Bash" }),
      await AcpTasksTests.commandAsync(tasks, "done", { status: "in_progress", rawOutput: { type: "Bash" } }),
      await AcpTasksTests.commandAsync(tasks, "done", { status: "in_progress", rawOutput: { type: "Bash", output_for_prompt: "more" } })
    ];
    const offered = listener.movables.map(t => t.toolUseId);
    for (const id of ["failed", "moved", "left"])
      await AcpTasksTests.commandAsync(tasks, id, { status: "in_progress", rawOutput: { type: "Bash" } });
    await AcpTasksTests.commandAsync(tasks, "done", { status: "completed" });
    await AcpTasksTests.commandAsync(tasks, "done", { status: "completed" });
    await AcpTasksTests.commandAsync(tasks, "failed", { status: "failed" });
    await AcpTasksTests.startAsync(tasks, "moved", "moved");
    const settled = [...listener.settledCommands];
    await tasks.endAllAsync();
    const late = await Promise.all(listener.movables.map(t => t.move()));

    Assert.areEqual("false,false,false,false,false,false", handled.join(","));
    Assert.areEqual("done", offered.join(","));
    Assert.areEqual("done,failed,moved,left", listener.movables.map(t => t.toolUseId).join(","));
    Assert.areEqual("done,failed,moved", settled.join(","));
    Assert.areEqual("done,failed,moved,left", listener.settledCommands.join(","));
    Assert.areEqual("false,false,true,false", late.join(","));
  }

  @TestMethod
  public async countsAMoveOnlyOnceGrokSaysItMovedTheCommandWhateverItsEmptyAnswerSays(): Promise<void> {
    const listener = new RecordingTurnListener();
    const timer = new ManualTimer();
    const requested: string[] = [];
    const tasks = AcpTasksTests.movable(listener, timer, requested);
    await AcpTasksTests.commandAsync(tasks, "c", { status: "in_progress", rawOutput: { type: "Bash" } });
    await AcpTasksTests.commandAsync(tasks, "d", { status: "in_progress", rawOutput: { type: "Bash" } });
    let moved: boolean | null = null;

    const waiting = timer.delayed;
    const moving = listener.movables[0]!.move().then(t => moved = t);
    await waiting;
    const answered = moved;
    await AcpTasksTests.startAsync(tasks, "task", "c");
    await moving;
    const waitingLate = timer.delayed;
    const ending = listener.movables[1]!.move();
    await waitingLate;
    await AcpTasksTests.commandAsync(tasks, "d", { status: "completed" });
    const ended = await ending;

    Assert.isNull(answered);
    Assert.areEqual("true false", `${moved} ${ended}`);
    Assert.areEqual("c,d", requested.join(","));
    Assert.areEqual(JSON.stringify([["task", "npm start"]]), JSON.stringify(listener.taskStarts.map(t => [t.taskId, t.command])));
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async failsAMoveGrokRefusesOrNeverConfirmsAndKeepsTheCommandsOffer(): Promise<void> {
    const listener = new RecordingTurnListener();
    const timer = new ManualTimer();
    const refusals = [new Error("Unknown method")];
    const tasks = new AcpTasks(listener, "s", "Agent", timer, () => Promise.resolve(), () => undefined, () => listener, () => {
      const refusal = refusals.pop();
      return Object.isUndefined(refusal) ? Promise.resolve() : Promise.reject(refusal);
    }, 1000);
    await AcpTasksTests.commandAsync(tasks, "c", { status: "in_progress", rawOutput: { type: "Bash" } });
    const { move } = listener.movables[0]!;

    const refused = await Assert.throwsAsync(() => move(), Error);
    const waiting = timer.delayed;
    const unconfirmed = Assert.throwsAsync(() => move(), TaskException);
    await waiting;
    timer.advance(1000);
    const silent = await unconfirmed;
    const settled = listener.settledCommands.length;
    const waitingAgain = timer.delayed;
    const again = move();
    await waitingAgain;
    await AcpTasksTests.startAsync(tasks, "task", "c");

    Assert.areEqual("Unknown method", refused.message);
    Assert.areEqual("Agent didn't confirm that it moved the command.", silent.message);
    Assert.areEqual(0, settled);
    Assert.isTrue(await again);
  }

  @TestMethod
  @TestData("", ["_x.ai/terminal/background"])
  @TestData("plain", ["_x.ai/terminal/background", "x.ai/terminal/background"])
  public async movesARunningGrokCommandSoTheReplyEndsWhileItRunsOnAsATask(mode: string, methods: readonly string[]): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const turn = AcpTasksTests.adapter(host, host.elapsedIdleTimer, { ...host.environment, TEAMRUN_FAKE_ACP_MOVE: mode })
      .runTurn(host.request("movable"), listener, new AbortController().signal);
    await host.programs.untilAsync(() => listener.movables.length === 1, "Grok's command was not offered.");
    const [command] = listener.movables;
    Assert.isDefined(command);
    const step = listener.details.findLast(t => t.kind === DetailKind.Command);

    const moved = await command.move();
    const result = await turn;
    const during = [listener.taskStarts.map(t => t.taskId), listener.taskEnds.length];
    AcpTasksTests.endTask(host, { willWake: false });
    await host.programs.endedAt(1);

    Assert.isTrue(moved);
    Assert.areEqual(command.toolUseId, JsonReader.fromValue(step?.payload ?? null).readString("toolCallId"));
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([["CALL"], 0]), JSON.stringify(during));
    Assert.areEqual(command.toolUseId, listener.settledCommands.join(","));
    Assert.areEqual(JSON.stringify(methods.map(t => `${t} ${JSON.stringify({ sessionId: "grok-session", terminalId: command.toolUseId })}`)),
      JSON.stringify(readFileSync(host.directory.resolve("command-moves.txt"), "utf8").trimEnd().split("\n")));
    Assert.areEqual(JSON.stringify([["CALL", BackgroundTaskStatus.Completed, 0]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status, t.exitCode])));
  }

  @TestMethod
  public async stopsACommandGrokMovedToTheBackground(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const turn = AcpTasksTests.treeAdapter(host).runTurn(host.request("movable"), listener, new AbortController().signal);
    await host.programs.untilAsync(() => listener.movables.length === 1, "Grok's command was not offered.");
    const moved = await listener.movables[0]?.move();
    await turn;
    const tree = await AcpTasksTests.tree(host);
    await listener.taskStarts[0]?.stop();
    await host.programs.endedAt(1);
    await host.programs.untilAsync(() => tree.every(t => !AcpTasksTests.runs(t)), `On the moved command's stop, its tree ${tree.join(", ")} still ran.`);

    Assert.isTrue(moved === true);
    Assert.areEqual(JSON.stringify([["CALL", BackgroundTaskStatus.Stopped, null]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status, t.exitCode])));
  }

  @TestMethod
  public async movesItsProcesssKeptTokenToTheWakesToolsSoTheWakeReachesTeamRunOverHttpUntilTheProcessCloses(): Promise<void> {
    await using host = new GrokTestHost();
    const tokens = new SessionTokens();
    tokens.open("turn", "c1/t1");
    tokens.open("wake", "c1/t1");
    const toolHost = { listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) };
    const approvedTools: readonly string[] = [];
    const wakeEndpoint = new AdoptingEndpoint(tokens, "wake");
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    const capabilities = { agentCapabilities: { loadSession: true, promptCapabilities: { image: false }, mcpCapabilities: { http: true, sse: true } } };
    const environment = { ...host.environment, TEAMRUN_FAKE_ACP_CAPABILITIES: JSON.stringify(capabilities) };
    const profile = host.directory.resolve("profile");
    const adapter = new AcpAdapter(new GrokAgent(host.command, environment, profile), host.info, host.programs.wrap(new NodeProcessStarter(host.terminator)), host.timings,
      host.timer, new GrokImageReader(new GrokHome(environment, profile)), null,
      new ProcessTree(process.platform, new CommandRunner(host.programs.wrap(host.starter)), process.env, Resources.processListTimeout, host.timer,
        host.timings.stopGrace), host.elapsedIdleTimer);
    const turnTools = new TurnTools(toolHost, approvedTools, new McpEndpoint("http://127.0.0.1:4711/mcp", tokens, "turn"));
    turnTools.markListed();

    const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "background", new RequestedSettings("grok", null, null), null, [], null, null, {},
      false, turnTools), listener, new AbortController().signal);
    tokens.close("turn");
    const token = RecordedMcpServers.bearerOf(readFileSync(host.directory.resolve("mcp-servers.txt"), "utf8").trimEnd());
    const between = tokens.find(token);
    await listener.wakeTurn.useToolsAsync(new TurnTools(toolHost, approvedTools, wakeEndpoint));
    AcpTasksTests.endTask(host, {});
    const wake = await woken;
    await host.programs.endedAt(1);
    await host.programs.untilAsync(() => Object.isNull(tokens.find(token)), "The task's token was not withdrawn.");

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(TurnOutcome.Completed, wake.outcome);
    Assert.areEqual(43, token.length);
    Assert.isNull(between);
    Assert.areEqual("wake", wakeEndpoint.adoptions.join(","));
    Assert.isFalse(tokens.adopt(token, "wake"));
  }

  @TestMethod
  public async followsTheRecordedTaskShowsTheTurnGrokStartsWhenItEndsInItsOwnReplyAndThenClosesGrok(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);

    const result = await AcpTasksTests.adapter(host).runTurn(host.request("background"), listener, new AbortController().signal);
    const during = JSON.stringify([listener.taskOutputs.map(t => t.text), listener.taskEnds.length, host.programs.ended.length]);
    await listener.wakeTurn.useToolsAsync(new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) },
      []));
    AcpTasksTests.endTask(host, {});
    const wake = await woken;
    await host.programs.endedAt(1);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([["background wait started", "\r\n"], 0, 0]), during);
    Assert.areEqual(JSON.stringify([["TASK", command]]), JSON.stringify(listener.taskStarts.map(t => [t.taskId, t.command])));
    Assert.areEqual(JSON.stringify(["background wait started", "\r\n", "background wait done", "\r\n"]), JSON.stringify(listener.taskOutputs.map(t => t.text)));
    Assert.isTrue(listener.taskOutputs.every(t => t.taskId === "TASK"));
    Assert.areEqual(JSON.stringify([["TASK", BackgroundTaskStatus.Completed, 0]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status, t.exitCode])));
    Assert.areEqual(JSON.stringify([["TASK", command, null]]), JSON.stringify(listener.wakes.map(t => [t.taskId, t.command, t.description])));
    Assert.areEqual(TurnOutcome.Completed, wake.outcome);
    Assert.areEqual("grok-session", wake.nativeSessionId);
    Assert.isTrue(reply.starts[0]?.resumedNativeSession ?? false);
    Assert.isTrue(reply.texts.some(t => t.includes("finished")));
    Assert.isFalse(listener.texts.some(t => t.includes("finished")));
  }

  @TestMethod
  @TestData(JSON.stringify({ exitCode: 2, willWake: false }), BackgroundTaskStatus.Failed, 2)
  @TestData(JSON.stringify({ exitCode: null, killed: true, willWake: false }), BackgroundTaskStatus.Stopped, null)
  public async endsTheTaskAsItsSnapshotSaysAndClosesGrokWhenNoTurnFollows(end: string, status: BackgroundTaskStatus, exitCode: number | null): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();

    await AcpTasksTests.adapter(host).runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, JSON.parse(end) as object);
    await host.programs.endedAt(1);

    Assert.areEqual(JSON.stringify([["TASK", status, exitCode]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status, t.exitCode])));
    Assert.areEqual(0, listener.wakes.length);
  }

  @TestMethod
  public async endsTheTaskAndLetsGrokGoWhenGrokRefusesToStopOnceNoTaskRuns(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const starter = new RefusedStopStarter({ TEAMRUN_FAKE_ACP_STAY_OPEN: "1" }, true);

    await host.createAdapter(host.environment, host.command, host.terminator, host.timings, starter).runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { willWake: false });
    await host.programs.endedAt(1);

    Assert.areEqual(JSON.stringify([["TASK", BackgroundTaskStatus.Completed, 0]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status, t.exitCode])));
    Assert.isFalse(AcpTasksTests.runs(host.programs.started[0]?.processId ?? 0));
  }

  @TestMethod
  public async keepsGrokAfterItsTaskEndsForTheIdleLimitAndThenClosesIt(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const adapter = AcpTasksTests.adapter(host, host.idleTimer);

    await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.silenceLimit]), "The silence limit did not start for the task.");
    host.idleTimer.advance(host.timings.silenceLimit - 1);
    AcpTasksTests.endTask(host, {});
    await host.programs.untilAsync(() => listener.taskEnds.length === 1 && LimitWaits.are(host.idleTimer, [host.timings.idleLimit]),
      "The idle limit did not start once the task ended.");
    const kept = host.programs.ended.length;
    host.idleTimer.advance(host.timings.idleLimit);
    await host.programs.untilAsync(() => host.programs.ended.length === 1, "Grok did not close once the idle limit passed.");

    Assert.areEqual(JSON.stringify([0, [BackgroundTaskStatus.Completed]]), JSON.stringify([kept, listener.taskEnds.map(t => t.status)]));
  }

  @TestMethod
  public async startsNoIdleLimitWhenAKeptGroksTaskEndsOnlyOnceShutdownHasClosedIt(): Promise<void> {
    await using host = new GrokTestHost();
    const ended = Promise.withResolvers<boolean>();
    const processTree: IProcessTree = {
      endTree: () => ended.promise,
      endOwnTree: () => Promise.resolve(true),
      endDescendants: () => {
        ended.resolve(false);
        return Promise.resolve();
      },
      endLeftovers: () => Promise.resolve()
    };
    const listener = new RecordingTurnListener();
    const adapter = host.createAdapter(host.environment, host.command, host.terminator, host.timings, new NodeProcessStarter(host.terminator), processTree,
      host.timer, null, host.idleTimer);
    await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    await AcpTasksTests.tree(host);
    await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.silenceLimit]), "The silence limit did not start for the task.");

    await adapter.shutdown();
    await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The task did not end.");
    await new Promise(resolve => setImmediate(resolve));

    Assert.areEqual(JSON.stringify([1, 0]), JSON.stringify([host.programs.ended.length, host.idleTimer.pending]));
  }

  @TestMethod
  public async keepsNoIsolatedSessionAndClosesItsGrokOnceTheTaskItStartedEnds(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const adapter = AcpTasksTests.adapter(host, host.idleTimer);
    const request = new TurnRequest(null, host.directory.path, "background", new RequestedSettings("grok", null, null), null, [], null, null, {}, false, null, [],
      null, undefined, undefined, null, true);

    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The isolated turn's task did not start.");
    const during = [host.programs.ended.length, host.idleTimer.pending];
    AcpTasksTests.endTask(host, { willWake: false });
    await host.programs.endedAt(1);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify(during));
    Assert.areEqual(0, host.idleTimer.pending);
  }

  @TestMethod
  public async stopsTheTaskOfAKeptGrokThatFallsSilentForTheSilenceLimitAndClosesGrok(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const adapter = AcpTasksTests.adapter(host, host.idleTimer);

    await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.silenceLimit]), "The silence limit did not start for the task.");
    host.idleTimer.advance(host.timings.silenceLimit);
    await host.programs.endedAt(1);
    await Wait.reachAsync(() => listener.taskEnds.length > 0, "The task did not end.");

    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped]), JSON.stringify(listener.taskEnds.map(t => t.status)));
    Assert.areEqual(1, host.programs.started.length);
  }

  @TestMethod
  public async endsTheTaskOfAKeptGrokThatSendsAnInvalidFrameWithoutWaitingForTheSilenceLimit(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const adapter = AcpTasksTests.adapter(host, host.idleTimer);

    await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    await host.programs.untilAsync(() => LimitWaits.are(host.idleTimer, [host.timings.silenceLimit]), "The silence limit did not start for the task.");
    try {
      AcpTasksTests.endTask(host, { invalid: true });
      await host.programs.endedAt(1);
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The task did not end after Grok's invalid frame.");

      Assert.areEqual(1, host.programs.started.length);
    }
    finally {
      for (const tree of readdirSync(host.directory.path).filter(t => t.startsWith("task-tree-")))
        FakeTaskTree.endAll(host.directory.resolve(tree));
    }
  }

  @TestMethod
  @TestData("background", TurnOutcome.Completed, false)
  @TestData("background-held", TurnOutcome.Interrupted, true)
  public async saysTheTurnGrokStartsFollowsAStopAndStillShowsItInItsOwnReplyWhenItGetsOne(prompt: string, outcome: TurnOutcome, isStopped: boolean): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const stopping = new AbortController();
    listener.wakeTurn = new WakeTurn({});
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);

    const adapter = host.createAdapter(host.environment, host.command, host.terminator, host.answeredCancelTimings);
    const running = adapter.runTurn(host.request(prompt), listener, stopping.signal);
    await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
    if (isStopped)
      stopping.abort();
    const result = await running;
    AcpTasksTests.endTask(host, {});
    const wake = await woken;
    await host.programs.endedAt(1);

    Assert.areEqual(outcome, result.outcome);
    Assert.areEqual(JSON.stringify([["TASK", isStopped]]), JSON.stringify(listener.wakes.map(t => [t.taskId, t.followsStop])));
    Assert.areEqual(TurnOutcome.Completed, wake.outcome);
    Assert.isTrue(reply.texts.some(t => t.includes("finished")));
    Assert.isFalse(listener.texts.some(t => t.includes("finished")));
  }

  @TestMethod
  public async cancelsTheTurnGrokStartsWhenNoReplyTakesItAndShowsItNowhere(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();

    await AcpTasksTests.adapter(host).runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, {});
    await host.programs.endedAt(1);

    Assert.areEqual(JSON.stringify({ starts: 1, ends: [BackgroundTaskStatus.Completed], wakes: 1, finished: false, started: 1, ended: 1 }), JSON.stringify({
      starts: listener.taskStarts.length, ends: listener.taskEnds.map(t => t.status), wakes: listener.wakes.length,
      finished: listener.texts.some(t => t.includes("finished")), started: host.programs.started.length, ended: host.programs.ended.length
    }));
  }

  @TestMethod
  public async interruptsTheTurnGrokStartsWhenItsReplyIsStopped(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const stopping = new AbortController();
    listener.wakeTurn = new WakeTurn({});
    const woken = listener.wakeTurn.follow(reply, stopping.signal);

    await AcpTasksTests.adapter(host).runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "hold" });
    await host.programs.untilAsync(() => reply.texts.some(t => t.includes("finished")), "The reply listener did not see a text with 'finished'.");
    stopping.abort();
    const wake = await woken;
    await host.programs.endedAt(1);

    Assert.areEqual(TurnOutcome.Interrupted, wake.outcome);
    Assert.isTrue(reply.texts.some(t => t.includes("wake cancelled")));
  }

  @TestMethod
  @TestData("refusal", TurnOutcome.Completed)
  @TestData("max_tokens", TurnOutcome.Failed)
  public async endsTheTurnGrokStartsAsItsStopReasonSays(reason: string, outcome: TurnOutcome): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    await AcpTasksTests.adapter(host).runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: reason });
    const wake = await woken;

    Assert.areEqual(outcome, wake.outcome);
    Assert.areEqual(outcome === TurnOutcome.Failed, wake.error?.includes("max_tokens") ?? false);
  }

  @TestMethod
  public async asksTheReplyOfTheTurnGrokStartsForItsApprovals(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    listener.wakeTurn = new WakeTurn({});
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);

    await AcpTasksTests.adapter(host).runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    const wake = await woken;

    Assert.areEqual(TurnOutcome.Completed, wake.outcome);
    Assert.areEqual(0, listener.asks.length);
    Assert.areEqual(1, reply.asks.length);
    Assert.isTrue(reply.texts.some(t => t.includes("\"yes\"")));
  }

  @TestMethod
  @TestData(null, "", "[\"mode=default\"]", false)
  @TestData("ask", "", "[\"mode=ask\"]", true)
  @TestData("bypassPermissions", "", "[\"mode=default\"]", false)
  @TestData("bypassPermissions", "bypassPermissions", "[\"mode=default\"]", false)
  public async switchesTheTurnGrokStartsToTheModeTheChatHoldsWhenItStartsAndSaysItsFirstStepsMayHaveRunInTheSessionsMode(mode: string | null, launched: string,
    sets: string, earlier: boolean): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    listener.wakeTurn = new WakeTurn({}, false, () => false, mode);
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);

    await AcpTasksTests.adapter(host).runTurn(host.request("background", null, null, null, null, launched === "" ? null : launched), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    const wake = await woken;

    Assert.areEqual(TurnOutcome.Completed, wake.outcome);
    Assert.isTrue(reply.texts.some(t => t.includes(`"sets":${sets}`)));
    Assert.isFalse(reply.texts.some(t => t.startsWith(Resources.formatWakeStoppedForLaunchMode(Resources.grokDisplayName))));
    Assert.areEqual(earlier, reply.texts.includes(Resources.formatWakeBeganInEarlierMode(Resources.grokDisplayName)));
  }

  @TestMethod
  @TestData("default", false)
  @TestData(null, false)
  @TestData("bypassPermissions", true)
  public async stopsTheTurnGrokStartsBeforeAnyToolWhenGrokWasStartedToApproveItsOwnToolsAndTheChatNowAsksForLess(mode: string | null,
    planFirst: boolean): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    listener.wakeTurn = new WakeTurn({}, planFirst, () => false, mode);
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);

    await AcpTasksTests.adapter(host).runTurn(host.request("background", null, null, null, null, "bypassPermissions"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    await woken;

    Assert.areEqual(0, reply.asks.length);
    Assert.isTrue(reply.texts.includes(Resources.formatWakeStoppedForLaunchMode(Resources.grokDisplayName)));
    Assert.isTrue(reply.texts.some(t => t.includes(`"outcome":"${Resources.acpCancelled}"`) && t.includes("\"sets\":[]")));
  }

  @TestMethod
  public async switchesTheTurnGrokStartsToItsPlanModeWhenTheChatPlansFirstNow(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    listener.wakeTurn = new WakeTurn({}, true, () => false, "default");
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);

    await AcpTasksTests.adapter(host).runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    await woken;

    Assert.isTrue(reply.texts.some(t => t.includes(`"sets":["mode=${Resources.grokPlanMode}"]`)));
  }

  @TestMethod
  public async saysOnlyTheFirstOfTwoTurnsGrokStartsInTheSameModeMayHaveBegunInAnEarlierMode(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    second.decisions.push("yes");
    const firstTurn = new WakeTurn({}, false, () => false, "ask");
    const secondTurn = new WakeTurn({}, false, () => false, "ask");
    listener.wakeTurns.push(firstTurn, secondTurn);
    const firstWoken = firstTurn.follow(first, new AbortController().signal);
    const secondWoken = secondTurn.follow(second, new AbortController().signal);

    await AcpTasksTests.adapter(host).runTurn(host.request("background-and-sub-agent"), listener, new AbortController().signal);
    writeFileSync(host.directory.resolve("sub-agent-end.json"), "{}");
    renameSync(host.directory.resolve("sub-agent-end.json"), host.directory.resolve("sub-agent-end.txt"));
    const firstWake = await firstWoken;
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    const secondWake = await secondWoken;

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify([firstWake.outcome, secondWake.outcome]));
    Assert.isTrue(first.texts.includes(Resources.formatWakeBeganInEarlierMode(Resources.grokDisplayName)));
    Assert.isTrue(second.texts.some(t => t.includes("\"sets\":[\"mode=ask\",\"mode=ask\"]")));
    Assert.isFalse(second.texts.includes(Resources.formatWakeBeganInEarlierMode(Resources.grokDisplayName)));
  }

  @TestMethod
  public async saysNoEarlierModeOnATurnGrokStartsInTheDefaultModeItLeftAnApprovedPlanFor(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    listener.decisions.push(Resources.acpApprovePlanOption);
    listener.wakeTurn = new WakeTurn({}, false, () => false, null);
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);
    const asked = host.request("plan-then-background");

    await AcpTasksTests.adapter(host).runTurn(asked.withRequested(asked.requested.withPlanFirst(true)), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, {});
    const wake = await woken;

    Assert.areEqual(JSON.stringify([1, TurnOutcome.Completed]), JSON.stringify([listener.asks.length, wake.outcome]));
    Assert.isFalse(reply.texts.includes(Resources.formatWakeBeganInEarlierMode(Resources.grokDisplayName)));
  }

  @TestMethod
  public async tellsTheReplyOfTheTurnGrokStartsThatItKeepsItsModeWhenGrokRefusesTheSwitch(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    listener.wakeTurn = new WakeTurn({}, false, () => false, "ask");
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);

    await AcpTasksTests.adapter(host, host.elapsedIdleTimer, { ...host.environment, TEAMRUN_FAKE_ACP_SET_MODE: "fail" }).runTurn(host.request("background"), listener,
      new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    const wake = await woken;

    Assert.areEqual(TurnOutcome.Completed, wake.outcome);
    Assert.areEqual(0, reply.asks.length);
    Assert.isTrue(reply.texts.some(t => t.startsWith(Resources.formatWakeStoppedForMode(Resources.grokDisplayName, "")) && t.includes("Mode refused")));
    Assert.isTrue(reply.texts.some(t => t.includes(`"outcome":"${Resources.acpCancelled}"`)));
  }

  @TestMethod
  public async stopsTheTurnGrokStartsWhenPlanFirstIsTurnedOnWhileGrokConfirmsTheChatsEarlierModeAndOnlyThen(): Promise<void> {
    const seen: string[] = [];
    for (const raises of [true, false]) {
      await using host = new GrokTestHost();
      const listener = new RecordingTurnListener();
      const reply = new RecordingTurnListener();
      reply.decisions.push("yes");
      let plansFirstNow = false;
      listener.wakeTurn = new WakeTurn({}, false, () => false, "ask", undefined, () => Promise.resolve(plansFirstNow));
      const woken = listener.wakeTurn.follow(reply, new AbortController().signal);
      const adapter = AcpTasksTests.adapter(host, host.elapsedIdleTimer, { ...host.environment, TEAMRUN_FAKE_ACP_SET_MODE: "hold" });

      await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
      AcpTasksTests.endTask(host, { wakeReason: "approve" });
      await host.programs.untilAsync(() => existsSync(host.directory.resolve("mode-held.txt")), "Grok did not hold the mode switch.");
      plansFirstNow = raises;
      writeFileSync(host.directory.resolve("mode-released.txt"), "");
      await woken;

      seen.push(`${String(reply.asks.length)} ${String(reply.texts.includes(Resources.formatWakeStoppedForPlanFirst(Resources.grokDisplayName)))}`);
    }

    Assert.areEqual("0 true,1 false", seen.join(","));
  }

  @TestMethod
  public async stopsTheTurnGrokStartsWhenItsPlanFirstCantBeReadOnceGrokConfirmsTheSwitchAndSaysSo(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    listener.wakeTurn = new WakeTurn({}, false, () => false, "ask", undefined, () => Promise.reject(new Error("The database is locked.")));
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);
    const adapter = AcpTasksTests.adapter(host, host.elapsedIdleTimer, { ...host.environment, TEAMRUN_FAKE_ACP_SET_MODE: "hold" });

    await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    await host.programs.untilAsync(() => existsSync(host.directory.resolve("mode-held.txt")), "Grok did not hold the mode switch.");
    writeFileSync(host.directory.resolve("mode-released.txt"), "");
    await woken;

    Assert.areEqual(0, reply.asks.length);
    Assert.isTrue(reply.texts.includes(Resources.formatWakeStoppedForPlanFirstUnread(Resources.grokDisplayName, "The database is locked.")));
  }

  @TestMethod
  public async stopsTheTurnGrokStartsInAModeThatOnlyReadsWhenItsSessionOffersNoHookForTeamRunToCheckItsTools(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    listener.wakeTurn = new WakeTurn({}, false, () => false, "ask");
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);
    const capabilities = { agentCapabilities: { loadSession: true, promptCapabilities: { image: false },
      _meta: { "x.ai/hooks": { blockingEvents: ["PreToolUse", "Stop", "SubagentStop"], decisions: ["block"] } } } };
    const environment = { ...host.environment, TEAMRUN_FAKE_ACP_CAPABILITIES: JSON.stringify(capabilities) };

    const started = await AcpTasksTests.adapter(host, host.elapsedIdleTimer, environment).runTurn(host.request("background"), listener,
      new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    const stopped = Resources.formatWakeStoppedForUncheckedMode(Resources.grokDisplayName, Resources.grokAskModeName);
    await host.programs.untilAsync(() => reply.texts.includes(stopped), `The woken reply was not stopped: ${reply.texts.join(" | ")}`);
    await woken;

    Assert.areEqual(TurnOutcome.Completed, started.outcome);
    Assert.areEqual(0, reply.asks.length);
    Assert.isTrue(reply.texts.includes(Resources.formatWakeStoppedForUncheckedMode(Resources.grokDisplayName, Resources.grokAskModeName)));
    Assert.isTrue(reply.texts.some(t => t.includes(`"outcome":"${Resources.acpCancelled}"`) && t.includes("\"sets\":[]")));
  }

  @TestMethod
  public async stopsTheTurnGrokStartsInAModeThatAsksWhenASettingGrokReadAsItsSessionOpenedLetsItRunCommandsWithoutAsking(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    listener.wakeTurn = new WakeTurn({}, false, () => false, "default");
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);
    const file = host.directory.resolve("person", ".claude", "settings.json");
    mkdirSync(host.directory.resolve("person", ".claude"));
    writeFileSync(file, '{"permissions":{"defaultMode":"auto"}}');

    const started = await AcpTasksTests.adapter(host, host.elapsedIdleTimer, host.environment).runTurn(host.request("background", null, null, null, null, "ask"), listener,
      new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    const stopped = Resources.formatWakeStoppedForInheritedMode(file);
    await host.programs.untilAsync(() => reply.texts.includes(stopped), `The woken reply was not stopped: ${reply.texts.join(" | ")}`);
    await woken;

    Assert.areEqual(TurnOutcome.Completed, started.outcome);
    Assert.areEqual(0, reply.asks.length);
    Assert.isTrue(reply.texts.some(t => t.includes(`"outcome":"${Resources.acpCancelled}"`) && t.includes("\"sets\":[\"mode=ask\"]")));
  }

  @TestMethod
  public async stopsTheTurnAKeptGrokStartsInAModeThatAsksAfterTheSettingItsSessionOpenedWithWasCorrected(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = AcpTasksTests.adapter(host, host.idleTimer);
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    listener.wakeTurn = new WakeTurn({}, false, () => false, "default");
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);
    const file = host.directory.resolve("person", ".claude", "settings.json");
    mkdirSync(host.directory.resolve("person", ".claude"));
    writeFileSync(file, '{"permissions":{"defaultMode":"auto"}}');

    const opened = await adapter.runTurn(host.request("complete", null, null, null, null, "ask"), new RecordingTurnListener(), new AbortController().signal);
    writeFileSync(file, '{"permissions":{"defaultMode":"default"}}');
    const started = await adapter.runTurn(host.request("background", opened.nativeSessionId, null, null, null, "ask"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    await woken;

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, 1]), JSON.stringify([opened.outcome, started.outcome, host.programs.started.length]));
    Assert.isTrue(reply.texts.includes(`TeamRun stopped this reply: earlier in this session, ${file} could let Grok run commands without asking. `
      + "TeamRun checks the settings again on your next message."), reply.texts.join(" | "));
    Assert.areEqual(0, reply.asks.length);
  }

  @TestMethod
  public async checksTheSettingsAgainWithTheEnvironmentOfTheSecondGrokThatAFailedResumeStarts(): Promise<void> {
    const answers: string[] = [];
    for (const mode of ["default", "ask"]) {
      await using host = new GrokTestHost();
      const home = host.directory.resolve("moved");
      const file = host.directory.resolve("moved", ".claude", "settings.json");
      mkdirSync(host.directory.resolve("moved", ".claude"), { recursive: true });
      writeFileSync(file, '{"permissions":{"defaultMode":"auto"}}');
      const adapter = host.createAdapter(host.environment, host.command, host.terminator, host.timings, new MovedHomeStarter(host.directory.resolve("crashed.txt"), home),
        new SettledProcessTree(), host.timer, null, host.elapsedIdleTimer);
      const listener = new RecordingTurnListener();
      const reply = new RecordingTurnListener();
      listener.wakeTurn = new WakeTurn({}, false, () => false, "default");
      const woken = listener.wakeTurn.follow(reply, new AbortController().signal);

      const turn = await adapter.runTurn(host.request("background", "crash-once", null, null, null, mode), listener, new AbortController().signal);
      if (turn.outcome === TurnOutcome.Completed) {
        AcpTasksTests.endTask(host, { wakeReason: "approve" });
        await woken;
      }
      const refused = Resources.formatMessageNotSent(Resources.formatGrokInheritedMode(file, Resources.grokDefaultModeName));
      answers.push(`${turn.outcome} ${String(turn.error === refused)} ${String(listener.starts.length)} ${String(host.programs.started.length)} `
        + String(reply.texts.includes(Resources.formatWakeStoppedForInheritedMode(file))));
    }

    Assert.areEqual(`${TurnOutcome.Failed} true 0 2 false|${TurnOutcome.Completed} false 1 2 true`, answers.join("|"));
  }

  @TestMethod
  public async startsAFreshGrokForTheNextMessageAfterGrokRefusedTheSwitchOfATurnItStartedOnceItsOwnTurnEnded(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = AcpTasksTests.adapter(host, host.idleTimer, { ...host.environment, TEAMRUN_FAKE_ACP_SET_MODE: "fail-ask" });
    const groks = (): number[] => host.programs.started.filter(t => t.arguments.some(a => a.endsWith("fake-acp-agent.fixture.js"))).map(t => t.processId);
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    listener.wakeTurn = new WakeTurn({}, false, () => false, "ask");
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);

    const started = await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    await woken;
    const first = groks()[0] ?? 0;
    await host.programs.untilAsync(() => host.programs.ended.includes(first), "The Grok whose wake was stopped did not close.");
    const next = await adapter.runTurn(host.request("complete", started.nativeSessionId), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 2]), JSON.stringify([next.outcome, groks().length]));
    Assert.isTrue(reply.texts.some(t => t.startsWith(Resources.formatWakeStoppedForMode(Resources.grokDisplayName, ""))));
  }

  @TestMethod
  public async logsTheKeptModeNoteTheReplyOfTheTurnGrokStartsCouldNotTakeAndStillEndsIt(): Promise<void> {
    await using host = new GrokTestHost();
    const log = new RecordingLog();
    const listener = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    reply.refusedDetail = Resources.formatWakeStoppedForMode(Resources.grokDisplayName, "");
    listener.wakeTurn = new WakeTurn({}, false, () => false, "ask");
    const woken = listener.wakeTurn.follow(reply, new AbortController().signal);

    await AcpTasksTests.adapter(host, host.elapsedIdleTimer, { ...host.environment, TEAMRUN_FAKE_ACP_SET_MODE: "fail" }, log).runTurn(host.request("background"),
      listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { wakeReason: "approve" });
    const wake = await woken;

    Assert.areEqual(TurnOutcome.Completed, wake.outcome);
    Assert.isTrue(log.lines.includes(Resources.formatWakeModeNoteLost(Resources.grokKindId, "The listener refused the detail.")));
  }

  @TestMethod
  public async closesGrokWhenTheTurnItSaidItWouldStartDoesNotStartInTime(): Promise<void> {
    await using host = new GrokTestHost();
    const timings = new ProviderTimings(2000, 2000, 10_000, 2000, 100, 100, 100, host.timings.killWait, 100, 1, 10, 50);
    const listener = new RecordingTurnListener();

    await host.createAdapter(host.environment, host.command, host.terminator, timings).runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { woken: false });
    await host.programs.endedAt(1);

    Assert.areEqual(1, listener.taskEnds.length);
    Assert.areEqual(0, listener.wakes.length);
  }

  @TestMethod
  @TestData(false, BackgroundTaskStatus.Completed)
  @TestData(true, BackgroundTaskStatus.Ended)
  public async keepsFollowingTheTaskAfterAStoppedTurnUnlessGrokHadToBeStopped(ignore: boolean, status: BackgroundTaskStatus): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_ACP_IGNORE_CANCEL: ignore ? "1" : "0" }, host.command, host.terminator,
      ignore ? host.ignoredCancelTimings : host.answeredCancelTimings);
    const controller = new AbortController();
    const listener = new RecordingTurnListener();

    const run = adapter.runTurn(host.request("background-held"), listener, controller.signal);
    await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
    const written = AcpTasksTests.writtenTree(host).length;
    controller.abort();
    const result = await run;
    const ended = listener.taskEnds.length;
    AcpTasksTests.endTask(host, { willWake: false });
    await host.programs.endedAt(1);
    await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The listener did not see a task end.");

    Assert.areEqual(2, written);
    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual(ignore ? 1 : 0, ended);
    Assert.areEqual(JSON.stringify([status]), JSON.stringify(listener.taskEnds.map(t => t.status)));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async endsTheTasksProcessTreeBeforeShowingItEndedWhenGrokHadToBeStopped(leavesItsChild: boolean): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_ACP_IGNORE_CANCEL: "1", TEAMRUN_FAKE_ACP_TASK_LEAVES: leavesItsChild ? "1" : "0" },
      host.command, host.terminator, host.ignoredCancelTimings, new NodeProcessStarter(host.terminator), host.realTree(undefined, host.ignoredCancelTimings));
    const controller = new AbortController();
    const listener = new TreeWatchingListener();

    const run = adapter.runTurn(host.request("background-held"), listener, controller.signal);
    try {
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      listener.tree = await AcpTasksTests.tree(host);
      controller.abort();
      await run;

      Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Ended]), JSON.stringify(listener.taskEnds.map(t => t.status)));
      Assert.areEqual(JSON.stringify([0]), JSON.stringify(listener.runningAtEnd));
    }
    finally {
      for (const tree of readdirSync(host.directory.path).filter(t => t.startsWith("task-tree-")))
        FakeTaskTree.endAll(host.directory.resolve(tree));
    }
  }

  @TestMethod
  public async endsTheTasksProcessTreeBeforeShowingItEndedWhenGrokExitsByItself(): Promise<void> {
    await using host = new GrokTestHost();
    const starter = new NodeProcessStarter(host.terminator);
    const listener = new TreeWatchingListener();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_ACP_TASK_OUTLIVES: "1" }, host.command, host.terminator, host.timings, starter,
      new ProcessTree(process.platform, new CommandRunner(starter), process.env, Resources.processListTimeout, new TreeEndTimer(listener),
        host.timings.stopGrace));

    await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    listener.tree = await AcpTasksTests.tree(host);
    try {
      AcpTasksTests.endTask(host, { exit: true });
      await host.programs.endedAt(1);
      await listener.ended.promise;

      Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Ended]), JSON.stringify(listener.taskEnds.map(t => t.status)));
      Assert.areEqual(JSON.stringify([0]), JSON.stringify(listener.runningAtEnd));
    }
    finally {
      for (const tree of readdirSync(host.directory.path).filter(t => t.startsWith("task-tree-")))
        FakeTaskTree.endAll(host.directory.resolve(tree));
    }
  }

  @TestMethod
  public async endsAProcessGrokStartsAsItClosesOnceGrokHasExited(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_ACP_CLOSE_CHILD: "1" }, host.command, host.terminator, host.closingTimings,
      new NodeProcessStarter(host.terminator), host.realTree(undefined, host.closingTimings));

    const result = await adapter.runTurn(host.request("complete"), new RecordingTurnListener(), new AbortController().signal);
    await host.programs.endedAt(1);
    await adapter.shutdown();
    const child = Number(readFileSync(host.directory.resolve("close-child.txt"), "utf8"));
    try {
      await host.programs.untilAsync(() => !TreeWatchingListener.runs(child), "The child process still ran.");

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
    }
    finally {
      FakeTaskTree.endAll(host.directory.resolve("close-child-tree.txt"));
    }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async letsAnAgentSeeItsInputCloseBeforeItEndsAlsoOneStartedThroughABatchFile(throughFile: boolean): Promise<void> {
    await using host = new GrokTestHost();
    const windows = process.platform === "win32";
    const file = host.directory.resolve(windows ? "agent.cmd" : "agent.sh");
    const line = [host.command.executable, ...host.command.arguments].map(t => `"${t}"`).join(" ");
    writeFileSync(file, windows ? `@${line} %*\r\n` : `#!/bin/sh\nexec ${line} "$@"\n`);
    chmodSync(file, 0o755);
    const started = windows ? new ProcessCommand(String(process.env["COMSPEC"]), ["/d", "/c", file]) : new ProcessCommand(file, []);
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_ACP_NOTES_CLOSE: "1" }, throughFile ? started : host.command, host.terminator,
      host.closingTimings, new NodeProcessStarter(host.terminator), host.realTree(undefined, host.closingTimings));

    const result = await adapter.runTurn(host.request("complete"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.isTrue(existsSync(host.directory.resolve("input-closed.txt")));
  }

  @TestMethod
  public async showsATaskStoppedWhoseStopFindsItsProcessGoneOnceTeamRunIsStoppingGrok(): Promise<void> {
    await using host = new GrokTestHost();
    const ended = Promise.withResolvers<boolean>();
    const processTree: IProcessTree = {
      endTree: () => ended.promise,
      endOwnTree: () => Promise.resolve(true),
      endDescendants: () => {
        ended.resolve(false);
        return Promise.resolve();
      },
      endLeftovers: () => Promise.resolve()
    };
    const listener = new RecordingTurnListener();
    const adapter = host.createAdapter(host.environment, host.command, host.terminator, host.timings, new NodeProcessStarter(host.terminator), processTree);

    await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    await AcpTasksTests.tree(host);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([["TASK", BackgroundTaskStatus.Stopped]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status])));
  }

  @TestMethod
  public async runsANewTurnOnANewGrokWhileTheFirstFollowsItsTaskAndClosesEachWhenItIsDone(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = AcpTasksTests.adapter(host);
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();

    const started = await adapter.runTurn(host.request("background"), first, new AbortController().signal);
    const next = await adapter.runTurn(host.request("complete", started.nativeSessionId), second, new AbortController().signal);
    await host.programs.endedAt(1);
    const during = JSON.stringify([host.programs.started.length, host.programs.ended.length, first.taskEnds.length]);
    AcpTasksTests.endTask(host, { willWake: false });
    await host.programs.endedAt(2);

    Assert.areEqual(TurnOutcome.Completed, next.outcome);
    Assert.areEqual(JSON.stringify([2, 1, 0]), during);
    Assert.areEqual(JSON.stringify(host.programs.started.map(t => t.processId).reverse()), JSON.stringify(host.programs.ended));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Completed]), JSON.stringify(first.taskEnds.map(t => t.status)));
    Assert.areEqual(0, second.taskStarts.length);
  }

  @TestMethod
  public async resumesTheSessionOnTheNewerKeptGrokAndClosesTheOlderOnceItsTaskEnds(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = AcpTasksTests.adapter(host, host.idleTimer);

    const started = await adapter.runTurn(host.request("background"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.runTurn(host.request("complete", started.nativeSessionId), new RecordingTurnListener(), new AbortController().signal);
    const older = host.programs.started.slice(0, 1).map(t => t.processId);
    AcpTasksTests.endTask(host, { willWake: false });
    await host.programs.endedAt(1);
    const third = await adapter.runTurn(host.request("complete", started.nativeSessionId), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 2, older]), JSON.stringify([third.outcome, host.programs.started.length, host.programs.ended]));
  }

  @TestMethod
  public async closesADeletedChatsIdleGrokNowItsBusyGrokOnceItsTaskEndsAndItsRunningGrokOnceItsTurnEnds(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = AcpTasksTests.adapter(host, host.idleTimer);
    const listener = new RecordingTurnListener();
    const groks = (): number[] => host.programs.started.filter(t => t.arguments.some(a => a.endsWith("fake-acp-agent.fixture.js"))).map(t => t.processId);
    const turn = async (prompt: string, resume: string | null = null): Promise<readonly [number, TurnResult]> => {
      const before = groks().length;
      const result = await adapter.runTurn(host.request(prompt, resume), new RecordingTurnListener(), new AbortController().signal);
      return [groks()[before] ?? 0, result];
    };
    const closed = (processId: number): boolean => host.programs.ended.includes(processId);

    const [idleGrok, idle] = await turn("complete");
    const [busyGrok, busy] = await turn("background");
    const [otherGrok] = await turn("complete", "other-session");
    const before = groks().length;
    const running = adapter.runTurn(host.request("released"), listener, new AbortController().signal);
    await host.programs.untilAsync(() => listener.starts.length === 1, "The running turn did not start.");
    const runningGrok = groks()[before] ?? 0;
    await adapter.closeSessions([String(idle.nativeSessionId), String(busy.nativeSessionId), String(listener.starts[0]?.nativeSessionId), "missing"]);
    await host.programs.untilAsync(() => closed(idleGrok), "The deleted chat's idle Grok did not close.");
    const whileWorking = [closed(busyGrok), closed(runningGrok)];
    AcpTasksTests.endTask(host, { willWake: false });
    await host.programs.untilAsync(() => closed(busyGrok), "The deleted chat's busy Grok did not close once its task ended.");
    writeFileSync(host.directory.resolve("prompt-released.txt"), "");
    const result = await running;
    await host.programs.untilAsync(() => closed(runningGrok), "The deleted chat's running Grok did not close once its turn ended.");

    Assert.areEqual(JSON.stringify([[false, false], false, TurnOutcome.Completed]), JSON.stringify([whileWorking, closed(otherGrok), result.outcome]));
  }

  @TestMethod
  public async closesEachKeptGrokForAnUpdateABusyOneOnceItsTaskEndsAndARunningOneOnceItsTurnEnds(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = AcpTasksTests.adapter(host, host.idleTimer);
    const groks = (): number[] => host.programs.started.filter(t => t.arguments.some(a => a.endsWith("fake-acp-agent.fixture.js"))).map(t => t.processId);
    const closed = (): boolean[] => groks().map(t => host.programs.ended.includes(t));
    const listener = new RecordingTurnListener();
    await adapter.runTurn(host.request("complete", "other-session"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.runTurn(host.request("background"), new RecordingTurnListener(), new AbortController().signal);
    const running = adapter.runTurn(host.request("released"), listener, new AbortController().signal);
    await host.programs.untilAsync(() => listener.starts.length === 1, "The running turn did not start.");

    await adapter.retireProgramsAsync();
    await host.programs.untilAsync(() => closed()[0] === true, "The idle Grok did not close.");
    const whileWorking = closed();
    AcpTasksTests.endTask(host, { willWake: false });
    await host.programs.untilAsync(() => closed()[1] === true, "The busy Grok did not close once its task ended.");
    writeFileSync(host.directory.resolve("prompt-released.txt"), "");
    const result = await running;
    await host.programs.untilAsync(() => closed()[2] === true, "The running Grok did not close once its turn ended.");

    Assert.areEqual(JSON.stringify([[true, false, false], TurnOutcome.Completed]), JSON.stringify([whileWorking, result.outcome]));
  }

  @TestMethod
  public async retiresTheOlderKeptGrokWhenATurnOnItsOwnGrokFailsAndResumesTheSessionOnANewOne(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = AcpTasksTests.adapter(host, host.idleTimer);

    const started = await adapter.runTurn(host.request("background"), new RecordingTurnListener(), new AbortController().signal);
    const failed = await adapter.runTurn(host.request("reject", started.nativeSessionId), new RecordingTurnListener(), new AbortController().signal);
    AcpTasksTests.endTask(host, { willWake: false });
    await host.programs.endedAt(2);
    const third = await adapter.runTurn(host.request("complete", started.nativeSessionId), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, TurnOutcome.Completed, 3]), JSON.stringify([failed.outcome, third.outcome, host.programs.started.length]));
  }

  @TestMethod
  public async keepsFollowingTheTaskOfATurnWhoseFirstGrokExitedDuringTheResume(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();

    const result = await AcpTasksTests.adapter(host).runTurn(host.request("background", "crash-once", null, null, "background"), listener, new AbortController().signal);
    const during = JSON.stringify([listener.taskStarts.length, listener.taskEnds.length, host.programs.ended.length]);
    AcpTasksTests.endTask(host, { willWake: false });
    await host.programs.endedAt(2);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([1, 0, 1]), during);
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Completed]), JSON.stringify(listener.taskEnds.map(t => t.status)));
  }

  @TestMethod
  public async endsTheRunningTaskWhenGrokExits(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();

    await AcpTasksTests.adapter(host).runTurn(host.request("background"), listener, new AbortController().signal);
    AcpTasksTests.endTask(host, { exit: true });
    await host.programs.endedAt(1);
    await host.programs.reachAsync(() => listener.taskEnds.length === 1, "The listener did not see a task end.");

    Assert.areEqual(JSON.stringify([["TASK", BackgroundTaskStatus.Ended, null]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status, t.exitCode])));
  }

  @TestMethod
  public async stopsTheTaskAndEndsTheTurnsGrokStartsOrWillStartWhenTheAdapterShutsDown(): Promise<void> {
    await using host = new GrokTestHost();
    const adapter = AcpTasksTests.treeAdapter(host);
    const running = new RecordingTurnListener();
    await adapter.runTurn(host.request("background"), running, new AbortController().signal);
    const tree = await AcpTasksTests.tree(host);
    await adapter.shutdown();
    await host.programs.untilAsync(() => tree.every(t => !AcpTasksTests.runs(t)), `On shutdown, the task's tree ${tree.join(", ")} still ran.`);
    await using expectingHost = new GrokTestHost();
    const expecting = new RecordingTurnListener();
    const expectingAdapter = AcpTasksTests.adapter(expectingHost);
    await expectingAdapter.runTurn(expectingHost.request("background"), expecting, new AbortController().signal);
    AcpTasksTests.endTask(expectingHost, { woken: false });
    await host.programs.untilAsync(() => expecting.taskEnds.length === 1, "The expecting listener did not see a task end.");
    await expectingAdapter.shutdown();
    await using wakingHost = new GrokTestHost();
    const waking = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    waking.wakeTurn = new WakeTurn({});
    const woken = waking.wakeTurn.follow(reply, new AbortController().signal);
    const wakingAdapter = AcpTasksTests.adapter(wakingHost);
    await wakingAdapter.runTurn(wakingHost.request("background"), waking, new AbortController().signal);
    AcpTasksTests.endTask(wakingHost, { wakeReason: "hold" });
    await host.programs.untilAsync(() => reply.texts.some(t => t.includes("finished")), "The reply listener did not see a text with 'finished'.");
    await wakingAdapter.shutdown();

    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped]), JSON.stringify(running.taskEnds.map(t => t.status)));
    Assert.areEqual(JSON.stringify([0, 1, expecting.owedTasks]), JSON.stringify([expecting.wakes.length, expecting.droppedWakes, expecting.droppedTasks]));
    Assert.areEqual(1, expectingHost.programs.ended.length);
    Assert.areEqual(TurnOutcome.Interrupted, (await woken).outcome);
  }

  @TestMethod
  public async endsTheTasksProcessTreeOnItsStopShowsItStoppedAndThenClosesGrok(): Promise<void> {
    await using host = new GrokTestHost();
    const listener = new RecordingTurnListener();

    await AcpTasksTests.treeAdapter(host).runTurn(host.request("background"), listener, new AbortController().signal);
    const tree = await AcpTasksTests.tree(host);
    const running = tree.every(t => AcpTasksTests.runs(t));
    await listener.taskStarts[0]?.stop();
    await host.programs.endedAt(1);
    await host.programs.untilAsync(() => tree.every(t => !AcpTasksTests.runs(t)), `On the task's stop, its tree ${tree.join(", ")} still ran.`);

    Assert.isTrue(running);
    Assert.areEqual(JSON.stringify([["TASK", BackgroundTaskStatus.Stopped, null]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status, t.exitCode])));
    Assert.areEqual(1, listener.wakes.length);
  }

  @TestMethod
  public async refusesToStopATaskWhoseProcessNoLongerRunsUnderGrokAndEndsNothing(): Promise<void> {
    await using host = new GrokTestHost();
    const checked: number[][] = [];
    const processTree: IProcessTree = {
      endTree: (processId, startedBy, ancestorId) => { checked.push([processId, startedBy, ancestorId]); return Promise.resolve(false); },
      endOwnTree: () => Promise.resolve(true),
      endDescendants: () => Promise.resolve(),
      endLeftovers: () => Promise.resolve()
    };
    const listener = new RecordingTurnListener();
    const adapter = host.createAdapter(host.environment, host.command, host.terminator, host.timings, new NodeProcessStarter(host.terminator), processTree);

    const before = Date.now();
    await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    const after = Date.now();
    const [task] = await AcpTasksTests.tree(host);
    if (task === undefined)
      throw new Error("Grok's task wrote no process tree.");
    const stop = await listener.taskStarts[0]?.stop().then(() => null, (error: unknown) => error instanceof TaskException ? error.message : String(error));
    const [, checkedStart = -1, checkedAncestor] = checked[0] ?? [];

    Assert.areEqual("TeamRun couldn't confirm that this task's process still runs under Grok, so it stopped nothing.", stop);
    Assert.areEqual(JSON.stringify([task]), JSON.stringify(checked.map(t => t[0])));
    Assert.isTrue(checkedStart >= before && checkedStart <= after);
    Assert.isTrue(host.programs.started.some(t => t.processId === checkedAncestor));
    Assert.areEqual(0, listener.taskEnds.length);
    Assert.isTrue(AcpTasksTests.runs(task));
  }

  @TestMethod
  public async shutsDownWithinTheInterruptTimeoutAndTheKillWaitWhenATasksStopAndEndingWhatGrokStartedDoNotEndAndShowsTheTaskStopped(): Promise<void> {
    await using host = new GrokTestHost();
    const swept: string[] = [];
    const processTree: IProcessTree = {
      endTree: () => new Promise<boolean>(() => undefined),
      endOwnTree: () => Promise.resolve(true),
      endDescendants: () => { swept.push("descendants"); return new Promise<void>(() => undefined); },
      endLeftovers: () => { swept.push("leftovers"); return new Promise<void>(() => undefined); }
    };
    const listener = new RecordingTurnListener();
    const adapter = host.createAdapter(host.environment, host.command, host.terminator, new ProviderTimings(2000, 2000, 10_000, 2000, 100, 100, 150, 1, 100, 1, 10),
      new NodeProcessStarter(host.terminator), processTree, host.holding(150));

    await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    await AcpTasksTests.tree(host);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([["TASK", BackgroundTaskStatus.Stopped]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status])));
    Assert.areEqual(JSON.stringify(["descendants", "leftovers"]), JSON.stringify(swept));
    Assert.areEqual(host.programs.started.length, host.programs.ended.length);
  }

  @TestMethod
  public async listsNoProcessesWhenItStopsAGrokThatSentNoPromptAsASignInCheckOrAModelListDoesButDoesForATurn(): Promise<void> {
    await using host = new GrokTestHost();
    const swept: string[] = [];
    const processTree: IProcessTree = {
      endTree: () => Promise.resolve(true),
      endOwnTree: () => Promise.resolve(true),
      endDescendants: () => { swept.push("descendants"); return Promise.resolve(); },
      endLeftovers: () => { swept.push("leftovers"); return Promise.resolve(); }
    };
    const adapter = host.createAdapter(host.environment, host.command, host.terminator, host.timings, new NodeProcessStarter(host.terminator), processTree);
    const provider = new Provider("g1", "grok", "Work", host.directory.resolve("added"), AuthStatus.Unknown, null, null, null, null, "t");

    await adapter.checkSignIn(provider);
    await adapter.listModels(provider);
    const before = [...swept];
    await adapter.runTurn(host.request("complete"), new RecordingTurnListener(), new AbortController().signal);
    await host.programs.untilAsync(() => swept.length === 2, "Grok's processes were not swept once it closed.");

    Assert.areEqual(JSON.stringify([]), JSON.stringify(before));
    Assert.areEqual(JSON.stringify(["descendants", "leftovers"]), JSON.stringify(swept));
  }

  @TestMethod
  public async endsWhatGrokStartedWhenATurnThatOpenedItsSessionWithMcpServersIsStoppedBeforeItsPrompt(): Promise<void> {
    await using host = new GrokTestHost();
    const swept: string[] = [];
    const processTree: IProcessTree = {
      endTree: () => Promise.resolve(true),
      endOwnTree: () => Promise.resolve(true),
      endDescendants: () => { swept.push("descendants"); return Promise.resolve(); },
      endLeftovers: () => { swept.push("leftovers"); return Promise.resolve(); }
    };
    const capabilities = { agentCapabilities: { loadSession: true, promptCapabilities: { image: false }, mcpCapabilities: { http: true, sse: true } } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_ACP_CAPABILITIES: JSON.stringify(capabilities) }, host.command, host.terminator, host.timings,
      new NodeProcessStarter(host.terminator), processTree);
    const tokens = new SessionTokens();
    tokens.open("turn", "c1/t1");
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, [],
      new McpEndpoint("http://127.0.0.1:4711/mcp", tokens, "turn"));

    const stop = new AbortController();

    const running = adapter.runTurn(new TurnRequest(null, host.directory.path, "complete", new RequestedSettings("grok", null, null), null, [], null, null, {},
      false, tools), new RecordingTurnListener(), stop.signal);
    await host.programs.untilAsync(() => host.timer.requested.includes(Resources.teamRunToolsWait), "The adapter did not wait for the TeamRun tools.");
    stop.abort();
    const result = await running;
    const servers = readFileSync(host.directory.resolve("mcp-servers.txt"), "utf8");

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.isTrue(servers.includes("http://127.0.0.1:4711/mcp"));
    Assert.areEqual(JSON.stringify(["descendants", "leftovers"]), JSON.stringify(swept));
  }

  @TestMethod
  public async stopsGrokAndShowsTheTaskStoppedWhenWhatGrokStartedCannotBeListed(): Promise<void> {
    await using host = new GrokTestHost();
    const swept: number[] = [];
    const processTree: IProcessTree = {
      endTree: () => new Promise<boolean>(() => undefined),
      endOwnTree: () => Promise.resolve(true),
      endDescendants: processId => { swept.push(processId); return Promise.reject(new Error("The listing failed.")); },
      endLeftovers: processId => { swept.push(processId); return Promise.reject(new Error("The listing failed.")); }
    };
    const listener = new RecordingTurnListener();
    const adapter = host.createAdapter(host.environment, host.command, host.terminator, host.timings, new NodeProcessStarter(host.terminator), processTree);

    await adapter.runTurn(host.request("background"), listener, new AbortController().signal);
    await AcpTasksTests.tree(host);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([["TASK", BackgroundTaskStatus.Stopped]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status])));
    const [agent] = host.programs.started;
    Assert.isDefined(agent);
    Assert.areEqual(JSON.stringify([agent.processId, agent.processId]), JSON.stringify(swept));
    Assert.areEqual(host.programs.started.length, host.programs.ended.length);
  }

  private static movable(listener: RecordingTurnListener, timer: ManualTimer, requested: string[]): AcpTasks {
    return new AcpTasks(listener, "s", "Agent", timer, () => Promise.resolve(), () => undefined, () => listener, t => {
      requested.push(t);
      return Promise.resolve();
    }, 1000);
  }

  private static async commandAsync(tasks: AcpTasks, toolCallId: string, update: JsonObject): Promise<boolean> {
    const params = JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call_update", toolCallId, ...update } });
    const isHandled = await tasks.handleAsync("session/update", params);
    tasks.noteReported("session/update", params);
    return isHandled;
  }

  private static async startedAsync(tasks: AcpTasks, toolCallId: string, rawOutput: JsonObject): Promise<void> {
    await tasks.handleAsync("session/update", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call_update", toolCallId, status: "completed", rawOutput } }));
  }

  private static async startAsync(tasks: AcpTasks, taskId: string, toolCallId: string | null): Promise<void> {
    await tasks.handleAsync("x.ai/task_backgrounded", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_backgrounded", task_id: taskId,
      command: "npm start", ...Object.isNull(toolCallId) ? {} : { tool_call_id: toolCallId } } }));
  }

  private static async completeAsync(tasks: AcpTasks, snapshot: JsonObject, willWake: boolean | null = null): Promise<void> {
    await tasks.handleAsync("_x.ai/task_completed", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_completed", task_snapshot: snapshot,
      ...Object.isNull(willWake) ? {} : { will_wake: willWake } } }));
  }

  private static adapter(host: GrokTestHost, idleTimer: ITimer = host.elapsedIdleTimer, environment: NodeJS.ProcessEnv = host.environment,
    log: RecordingLog | null = null): GrokAdapter {
    return host.createAdapter(environment, host.command, host.terminator, host.timings, new NodeProcessStarter(host.terminator), new SettledProcessTree(),
      host.timer, log, idleTimer);
  }

  private static treeAdapter(host: GrokTestHost): GrokAdapter {
    return host.createAdapter(host.environment, host.command, host.terminator, host.timings, new NodeProcessStarter(host.terminator), host.realTree(), host.holding());
  }

  private static async tree(host: GrokTestHost): Promise<number[]> {
    await host.programs.untilAsync(() => AcpTasksTests.writtenTree(host).length === 2, "The task tree did not get both processes.");
    return AcpTasksTests.writtenTree(host);
  }

  private static writtenTree(host: GrokTestHost): number[] {
    return readdirSync(host.directory.path).filter(t => t.startsWith("task-tree-")).flatMap(t => FakeTaskTree.read(host.directory.resolve(t)));
  }

  private static runs(processId: number): boolean {
    try {
      process.kill(processId, 0);
      return true;
    }
    catch {
      return false;
    }
  }

  private static endTask(host: GrokTestHost, end: object): void {
    writeFileSync(host.directory.resolve("task-end.json"), JSON.stringify(end));
    renameSync(host.directory.resolve("task-end.json"), host.directory.resolve("task-end.txt"));
  }
}
