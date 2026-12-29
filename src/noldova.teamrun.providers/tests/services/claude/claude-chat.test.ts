/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { McpServerConfig, PermissionMode, SDKTaskStartedMessage, SlashCommand } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources, SessionTokens, TimeoutException, TurnOutcome, type TurnResult, TurnRequest, TurnSteer, TurnTools, WakeReach,
  WakeTurn } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { BackgroundTaskStatus, DetailKind, ErrorCode, InstructionKey, ReplyAction, RequestedSettings, Resources as ProtocolResources, SharedMcpServerDefinition, SharedMcpTransport, SubAgent,
  SubAgentStatus } from "@noldova/teamrun.protocol";
import { ClaudeAdapter, ClaudeChat, ClaudeLaunch, ClaudeTurn, DeltaStream, InvalidOperationException, ProviderTimings, Resources } from "@noldova/teamrun.providers";
import { ServiceException } from "@noldova/teamrun.services";

import { ClaudeCompactionRecording } from "../../fixtures/claude-compaction.recording.js";
import { ClaudeTestHost } from "../../fixtures/claude-test-host.fixture.js";
import { EmptyMcpToolHost } from "../../fixtures/empty-mcp-tool-host.fixture.js";
import { FailureStep } from "../../fixtures/failure-step.fixture.js";
import { FakeClaudeQuery, type FakeQueryStep } from "../../fixtures/fake-claude-query.fixture.js";
import { GateStep } from "../../fixtures/gate-step.fixture.js";
import { HeldAnswer } from "../../fixtures/held-answer.fixture.js";
import { HeldSecretWait } from "../../fixtures/held-secret-wait.fixture.js";
import { IdleLimit } from "../../fixtures/idle-limit.fixture.js";
import { LimitWaits } from "../../fixtures/limit-waits.fixture.js";
import { MessageStateStep } from "../../fixtures/message-state-step.fixture.js";
import { NamedApiKeys } from "../../fixtures/named-api-keys.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { RecordingMcpEndpoint } from "../../fixtures/recording-mcp-endpoint.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { RestartAnswer } from "../../fixtures/restart-answer.fixture.js";
import { SdkMessages } from "../../fixtures/sdk-messages.fixture.js";
import { StampedStep } from "../../fixtures/stamped-step.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { ToolAskStep } from "../../fixtures/tool-ask-step.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { WaitForCloseStep } from "../../fixtures/wait-for-close-step.fixture.js";
import { WaitForInputStep } from "../../fixtures/wait-for-input-step.fixture.js";
import { WaitForInterruptStep } from "../../fixtures/wait-for-interrupt-step.fixture.js";
import { WaitForStopStep } from "../../fixtures/wait-for-stop-step.fixture.js";

@TestClass
export class ClaudeChatTests {
  @TestMethod
  public async keepsATaskRunningPastItsReplyAndRunsTheNextMessageOnTheSameQuery(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1", "none", null, []),
      SdkMessages.taskStarted("s-1", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Started")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-1", "Started")),
      new WaitForInputStep(),
      SdkMessages.init("s-1", "none", null, []),
      new StampedStep(SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Still up")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-1", "Still up")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();

    try {
      const started = await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, started.outcome);
      Assert.areEqual("s-1", started.nativeSessionId);
      Assert.areEqual("server", first.taskStarts.map(t => t.taskId).join(","));
      Assert.areEqual(0, first.taskEnds.length);
      Assert.areEqual(0, query.closeCount);
      Assert.areEqual(1, adapter.activeRunCount);
      Assert.isTrue(host.factory.lastOptions?.perTaskStopAffordance ?? false);

      const next = await adapter.runTurn(host.createRequest("Check", null, "s-1"), second, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, next.outcome);
      Assert.areEqual(1, host.factory.queries.length);
      Assert.areEqual("Start,Check", host.factory.promptTexts.join(","));
      Assert.isTrue(second.starts[0]?.resumedNativeSession ?? false);
      Assert.areEqual(1, second.starts.length);
      Assert.areEqual("Still up", second.texts.join("|"));
      Assert.isTrue(first.texts.includes("Started"));
      Assert.isFalse(first.texts.includes("Still up"));
      Assert.areEqual(0, first.taskEnds.length);

      await adapter.shutdown();

      Assert.areEqual("server", query.stoppedTasks.join(","));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Ended]]), JSON.stringify(first.taskEnds.map(end => [end.taskId, end.status])));
      Assert.areEqual(0, second.taskEnds.length);
      Assert.areEqual(1, query.closeCount);
      Assert.areEqual(0, adapter.activeRunCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async letsAPromptRunBeforeItsFirstTurn(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);

    Assert.isFalse(await chat.refusesPromptAsync("s-cron", "Check the runs."));
  }

  @TestMethod
  public async interruptsTheTurnButLeavesTheChatsTasksRunning(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-2", "none", null, []),
      SdkMessages.taskStarted("s-2", "server", undefined, true, "npm start"),
      new WaitForInterruptStep(),
      SdkMessages.failure("s-2", "error_during_execution", ["Interrupted"]),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const controller = new AbortController();

    try {
      const running = adapter.runTurn(host.createRequest("Start"), listener, controller.signal);
      await Wait.until(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      controller.abort();
      const result = await running;

      Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
      Assert.areEqual(1, query.interruptCount);
      Assert.areEqual(0, query.stoppedTasks.length);
      Assert.areEqual(0, listener.taskEnds.length);
      Assert.areEqual(0, query.closeCount);
      Assert.isFalse(query.options?.abortController?.signal.aborted ?? true);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async offersNoSteerOnAnOldClaudeCodeSoAMessageSentWhileItRepliesWaitsAndNeverReachesOrStopsTheRunningQuery(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-9", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Working")], "claude-opus-5")),
      gate,
      new StampedStep(SdkMessages.success("s-9", "Working")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    listener.onSteerable = t => offers.push(t);

    try {
      const running = adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
      await Wait.until(() => listener.texts.join("").includes("Working"), "The listener did not see 'Working'.");
      gate.open();
      const result = await running;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("null,null", offers.map(t => String(t)).join());
      Assert.areEqual(1, query.inputs.length);
      Assert.areEqual(0, query.interruptCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async waitsForNothingWhenItsQueryStillAnswersAfterTheChatIsClosed(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([
      SdkMessages.init("s-797", "none", null, []),
      SdkMessages.success("s-797", "Done"),
      new WaitForCloseStep(),
      SdkMessages.sessionState("s-797", "idle")
    ]);
    const result = await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
    await Wait.until(() => host.idleTimer.pendingWithin(host.timings.idleLimit) === 1, "The chat did not wait for its idle limit.");

    await adapter.shutdown();
    await new Promise(resolve => setImmediate(resolve));

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(0, host.idleTimer.pending);
  }

  @TestMethod
  public async closesTheQueryOnceNoTurnAndNoTaskIsLeft(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-3", "none", null, []),
      SdkMessages.backgroundTasks("s-3", [["server", false], ["agent", false]]),
      SdkMessages.taskStarted("s-3", "server", undefined, true, "npm start"),
      SdkMessages.success("s-3", "Started"),
      SdkMessages.taskNotification("s-3", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.backgroundTasks("s-3", [["agent", false]]),
      gate,
      SdkMessages.backgroundTasks("s-3", [["watcher", true]]),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    try {
      const result = await adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
      await Wait.until(() => listener.taskEnds.length === 1, "The listener did not see a task end.");

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(BackgroundTaskStatus.Completed, listener.taskEnds[0]?.status);
      Assert.areEqual(0, query.closeCount);
      Assert.areEqual(1, adapter.activeRunCount);

      gate.open();
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");

      Assert.areEqual(0, adapter.activeRunCount);
      Assert.areEqual(0, query.stoppedTasks.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async showsATurnClaudeStartsItselfAsAWakeReplyMarkedWithTheTaskThatEnded(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "npm start" });
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-4", "none", null, []),
      SdkMessages.backgroundTasks("s-4", [["agent", false]]),
      SdkMessages.taskStarted("s-4", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Started")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-4", "Started")),
      SdkMessages.taskNotification("s-4", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      ask,
      SdkMessages.success("s-4", "Restarted"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.defaultDecision = "allow";
    first.wakeTurn = new WakeTurn({ [ProtocolResources.senderTokenVariable]: "wake-token" });
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      const result = await woken;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(JSON.stringify([["server", "npm start"]]), JSON.stringify(first.wakes.map(t => [t.taskId, t.command])));
      Assert.areEqual(1, reply.starts.length);
      Assert.areEqual("The server stopped", reply.texts.join("|"));
      Assert.isFalse(first.texts.includes("The server stopped"));
      Assert.areEqual("allow", ask.result?.behavior);
      Assert.areEqual(1, reply.asks.length);
      Assert.areEqual(0, first.asks.length);
      Assert.areEqual(JSON.stringify([{ env: { [ProtocolResources.senderTokenVariable]: "wake-token" } }]), JSON.stringify(query.flagSettings));
      Assert.areEqual(0, query.closeCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async marksAWakeReplyWithNoTaskWhenTwoTasksEndBeforeIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-16", "none", null, []),
      SdkMessages.taskStarted("s-16", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-16", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-16", "Started")),
      SdkMessages.taskNotification("s-16", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.taskNotification("s-16", "tests", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Both ended")], "claude-opus-5"),
      SdkMessages.success("s-16", "Both ended"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      await woken;

      Assert.areEqual(JSON.stringify([[null, null]]), JSON.stringify(first.wakes.map(t => [t.taskId, t.command])));
      Assert.areEqual("server,tests", first.wakes.flatMap(t => t.endedTaskIds).join());
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async saysThatAReplyAndAWakeReachedTheChatsStepLimit(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, undefined, () => 2);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1864", "none", null, []),
      new StampedStep(SdkMessages.messageStart("s-1864", "11111111-1111-1111-1111-111111111111")),
      SdkMessages.taskStarted("s-1864", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-1864", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.failure("s-1864", "error_max_turns", ["Reached maximum number of turns (2)"])),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.messageStart("s-1864", "33333333-3333-3333-3333-333333333333")),
      new StampedStep(SdkMessages.failure("s-1864", "error_max_turns", ["Reached maximum number of turns (2)"])),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    try {
      const result = await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      const wake = await woken;

      const reached = [TurnOutcome.Failed, Resources.formatStepLimitReached(Resources.claudeDisplayName, 2), ReplyAction.RaiseStepLimit];
      Assert.areEqual(JSON.stringify([reached, reached]), JSON.stringify([result, wake].map(t => [t.outcome, t.error, t.action])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async wakesForATaskThatEndsAfterItsReplysLastRequestOnceClaudeStartsNoTurnOfItsOwn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const output = host.directory.resolve("check.output");
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-523", "none", null, []),
      new StampedStep(SdkMessages.messageStart("s-523", "11111111-1111-1111-1111-111111111111")),
      SdkMessages.taskStarted("s-523", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-523", "check", "completed", output),
      new StampedStep(SdkMessages.success("s-523", "Check is running")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.messageStart("s-523", "33333333-3333-3333-3333-333333333333")),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The check passed")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-523", "The check passed")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      const result = await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      const wake = await woken;

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify([result.outcome, wake.outcome]));
      Assert.areEqual(JSON.stringify([["check", "npm run check"]]), JSON.stringify(first.wakes.map(t => [t.taskId, t.command])));
      Assert.areEqual(2, query.inputs.length);
      const prompt = JSON.stringify(ClaudeChatTests.taskEnded("`npm run check`", "completed", output)).slice(1, -1);
      Assert.isTrue(JSON.stringify(query.inputs.at(-1)?.message.content).includes(prompt), JSON.stringify(query.inputs.at(-1)));
      Assert.areEqual("The check passed", reply.texts.join("|"));
      Assert.isFalse(first.texts.includes("The check passed"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("Task {task} {status}; see {output file}.")
  @TestData(null)
  public async sendsTheEndedTaskPromptAsItIsWhenItWakesRatherThanAsItsReplyStartedWithIt(edit: string | null): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const output = host.directory.resolve("check.output");
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-523", "none", null, []),
      new StampedStep(SdkMessages.messageStart("s-523", "11111111-1111-1111-1111-111111111111")),
      SdkMessages.taskStarted("s-523", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-523", "check", "completed", output),
      new StampedStep(SdkMessages.success("s-523", "Check is running")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.messageStart("s-523", "33333333-3333-3333-3333-333333333333")),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The check passed")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-523", "The check passed")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const now = new Map<string, string>(Object.isNull(edit) ? [] : [[InstructionKey.ClaudeTaskEnded, edit]]);
    first.wakeTurn = new WakeTurn({}, false, undefined, null, undefined, undefined, () => Promise.resolve(now));
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      const asked = host.createRequest("Check");
      const edits = new Map([[InstructionKey.ClaudeTaskEnded, "An earlier edit: {task} {status} {output file}."]]);
      const request = new TurnRequest(null, asked.workingDirectory, asked.prompt, asked.requested, null, [], null, null, {}, false, null, [], null, undefined,
        undefined, null, false, null, false, null, [], null, true, edits);
      const result = await adapter.runTurn(request, first, new AbortController().signal);
      const wake = await woken;

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify([result.outcome, wake.outcome]));
      Assert.areEqual(JSON.stringify([["check", "npm run check"]]), JSON.stringify(first.wakes.map(t => [t.taskId, t.command])));
      Assert.areEqual(2, query.inputs.length);
      const prompt = JSON.stringify(CoreResources.formatInstruction(InstructionKey.ClaudeTaskEnded, now, new Map([[CoreResources.taskVariable, "`npm run check`"],
        [CoreResources.statusVariable, "completed"], [CoreResources.outputFileVariable, output]]))).slice(1, -1);
      Assert.isTrue(JSON.stringify(query.inputs.at(-1)?.message.content).includes(prompt), JSON.stringify(query.inputs.at(-1)));
      Assert.areEqual("The check passed", reply.texts.join("|"));
      Assert.isFalse(first.texts.includes("The check passed"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(0)
  @TestData(1)
  @TestData(2)
  public async wakesOnceForTwoTasksThatEndWithinASecondAfterItsReplysLastRequestAndNamesBoth(agents: number): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const check = host.directory.resolve("check.output");
    const lint = host.directory.resolve("lint.output");
    const agentIds = ["check", "lint"].slice(0, agents);
    const tools = agentIds.map(id => SdkMessages.toolUse("toolu_" + id, "Agent", { description: "Run " + id, prompt: id, run_in_background: true }));
    const start = (id: string): SDKTaskStartedMessage => agentIds.includes(id) ? SdkMessages.taskStarted("s-526", id, "toolu_" + id, true, "Run " + id, "local_agent")
      : SdkMessages.taskStarted("s-526", id, undefined, true, "npm run " + id);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-526", "none", null, []),
      new StampedStep(SdkMessages.messageStart("s-526", "11111111-1111-1111-1111-111111111111")),
      ...tools.length === 0 ? [] : [new StampedStep(SdkMessages.assistant("22222222-2222-2222-2222-222222222222", tools, "claude-opus-5"))],
      start("check"),
      start("lint"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Both are running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-526", "check", "completed", check),
      SdkMessages.taskNotification("s-526", "lint", "failed", lint),
      new StampedStep(SdkMessages.success("s-526", "Both are running")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.messageStart("s-526", "33333333-3333-3333-3333-333333333333")),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Read both")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-526", "Read both")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      const wake = await woken;

      Assert.areEqual(TurnOutcome.Completed, wake.outcome);
      Assert.areEqual(JSON.stringify([[null, null]]), JSON.stringify(first.wakes.map(t => [t.taskId, t.command])));
      Assert.areEqual("check,lint", first.wakes.flatMap(t => t.endedTaskIds).join());
      Assert.areEqual(agentIds.join(), first.wakes.flatMap(t => t.endedSubAgentIds).join());
      Assert.areEqual(agents === 2, first.wakes.every(t => t.isSubAgent));
      for (const id of ["check", "lint"])
        Assert.areEqual(agentIds.includes(id) ? "Run " + id : "npm run " + id, first.wakes[0]?.endedTaskNames.get(id));
      Assert.areEqual(2, query.inputs.length);
      const prompt = JSON.stringify([ClaudeChatTests.taskEnded("`npm run check`", "completed", check),
        ClaudeChatTests.taskEnded("`npm run lint`", "failed", lint)].join(Resources.lineSeparator)).slice(1, -1);
      if (agents === 0)
        Assert.isTrue(JSON.stringify(query.inputs.at(-1)?.message.content).includes(prompt), JSON.stringify(query.inputs.at(-1)));
      Assert.areEqual("Read both", reply.texts.join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async interruptsAStoppedWakeForATaskThatEndedAfterItsReplysLastRequestThoughClaudeCodeReportedIdleBeforeIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-538", "none", null, []),
      new StampedStep(SdkMessages.messageStart("s-538", "11111111-1111-1111-1111-111111111111")),
      SdkMessages.taskStarted("s-538", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("It is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-538", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-538", "It is running")),
      SdkMessages.sessionState("s-538", "idle"),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.messageStart("s-538", "33333333-3333-3333-3333-333333333333")),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Reading")], "claude-opus-5")),
      new WaitForInterruptStep(),
      new StampedStep(SdkMessages.failure("s-538", "error_during_execution", ["Interrupted"])),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const stop = new AbortController();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, stop.signal);

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      await Wait.until(() => reply.texts.includes("Reading"), "The wake did not take its frame.");
      stop.abort();
      const wake = await woken;

      Assert.areEqual(TurnOutcome.Interrupted, wake.outcome);
      Assert.areEqual(1, query.interruptCount);
      Assert.areEqual(2, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async logsAWakeThatFailsForATaskThatEndedAfterItsReplysLastRequestAndClosesAtTheIdleLimit(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-529", "none", null, []),
      SdkMessages.taskStarted("s-529", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-529", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-529", "Check is running")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const failed = Promise.reject(new Error("The wake failed"));
    failed.catch(() => undefined);
    first.heldWake = failed;

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      const line = Resources.formatClaudeUnreadTaskWakeFailed("s-529", "The wake failed");
      await Wait.until(() => log.lines.includes(line), "The failed wake was not logged.");
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");

      Assert.areEqual(1, first.wakes.length);
      Assert.areEqual(1, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async leavesClaudeCodesOwnWakeRunningWhenTheWakeAskedForATaskThatEndedAfterItsReplysLastRequestFailsAfterItStarts(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const gate = new GateStep();
    const finish = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-531", "none", null, []),
      SdkMessages.taskStarted("s-531", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-531", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-531", "Check is running")),
      gate,
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The check passed")], "claude-opus-5"),
      finish,
      SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("and the logs are clean")], "claude-opus-5"),
      SdkMessages.success("s-531", "The check passed"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const held = Promise.withResolvers<WakeTurn | null>();
    first.heldWake = held.promise;
    first.wakeTurn = new WakeTurn({});
    const ownReply = new RecordingTurnListener();
    const ownEnd = first.wakeTurn.follow(ownReply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      await Wait.until(() => first.wakes.length === 1, "The chat did not ask for a wake.");
      first.heldWake = null;
      gate.open();
      await Wait.until(() => ownReply.texts.includes("The check passed"), "Claude Code's own turn did not get a wake reply.");
      held.reject(new Error("The wake failed"));
      const line = Resources.formatClaudeUnreadTaskWakeFailed("s-531", "The wake failed");
      await Wait.until(() => log.lines.includes(line), "The failed wake was not logged.");
      finish.open();
      const own = await ownEnd;

      Assert.areEqual(TurnOutcome.Completed, own.outcome);
      Assert.areEqual("The check passed|and the logs are clean", ownReply.texts.join("|"));
      Assert.areEqual(2, first.wakes.length);
      Assert.areEqual(1, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsAndLogsTheWakeForATaskThatEndedAfterItsReplysLastRequestWhenItFailsToOpen(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-532", "none", null, []),
      SdkMessages.taskStarted("s-532", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-532", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-532", "Check is running")),
      new WaitForCloseStep()
    ]);
    query.flagSettingsFailure = new Error("not in streaming mode");
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.refusedDetail = Resources.formatClaudeSenderRefused("not in streaming mode");
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      const ended = await woken;
      const line = Resources.formatClaudeUnreadTaskWakeFailed("s-532", "The listener refused the detail.");
      await Wait.until(() => log.lines.includes(line), "The failed wake was not logged.");
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");

      Assert.areEqual(TurnOutcome.Failed, ended.outcome);
      Assert.areEqual(1, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsAndLogsTheWakeWhoseEditsCannotBeReadAndWakesTheSameChatAgain(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-533", "none", null, []),
      SdkMessages.taskStarted("s-533", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-533", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-533", "Check is running")),
      new WaitForInputStep(),
      SdkMessages.taskStarted("s-533", "lint", undefined, true, "npm run lint"),
      new StampedStep(SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Lint is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-533", "lint", "completed", host.directory.resolve("lint.output")),
      new StampedStep(SdkMessages.success("s-533", "Lint is running")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.messageStart("s-533", "33333333-3333-3333-3333-333333333333")),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The lint passed")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-533", "The lint passed")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const nextReply = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({}, false, undefined, null, undefined, undefined, () => Promise.reject(new Error("database is locked")));
    second.wakeTurn = new WakeTurn({});
    const failed = first.wakeTurn.follow(reply, new AbortController().signal);
    const woken = second.wakeTurn.follow(nextReply, new AbortController().signal);

    try {
      const result = await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      const ended = await failed;
      const line = Resources.formatClaudeUnreadTaskWakeFailed("s-533", "database is locked");
      await Wait.until(() => log.lines.includes(line), "The failed wake was not logged.");
      const asked = host.createRequest("Lint");
      const again = await adapter.runTurn(new TurnRequest(null, asked.workingDirectory, asked.prompt, asked.requested, result.nativeSessionId), second,
        new AbortController().signal);
      const wake = await woken;
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Failed, TurnOutcome.Completed, TurnOutcome.Completed]),
        JSON.stringify([result.outcome, ended.outcome, again.outcome, wake.outcome]));
      Assert.areEqual(0, reply.texts.length);
      Assert.areEqual("The lint passed", nextReply.texts.join("|"));
      Assert.areEqual(3, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsUnsentTheWakeForATaskThatEndedAfterItsReplysLastRequestWhenClaudeCodeStartsItsOwnTurnFirst(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const finish = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-530", "none", null, []),
      SdkMessages.taskStarted("s-530", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-530", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-530", "Check is running")),
      gate,
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The check passed")], "claude-opus-5"),
      finish,
      SdkMessages.success("s-530", "The check passed"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const held = Promise.withResolvers<WakeTurn | null>();
    first.heldWake = held.promise;
    const asked = new WakeTurn({});
    const askedReply = new RecordingTurnListener();
    const askedEnd = asked.follow(askedReply, new AbortController().signal);
    first.wakeTurn = new WakeTurn({});
    const ownReply = new RecordingTurnListener();
    const ownEnd = first.wakeTurn.follow(ownReply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      await Wait.until(() => first.wakes.length === 1, "The chat did not ask for a wake.");
      first.heldWake = null;
      gate.open();
      await Wait.until(() => ownReply.texts.includes("The check passed"), "Claude Code's own turn did not get a wake reply.");
      held.resolve(asked);
      const ended = await askedEnd;
      finish.open();
      const own = await ownEnd;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, TurnOutcome.Completed]), JSON.stringify([ended.outcome, own.outcome]));
      Assert.areEqual(JSON.stringify(["", "The check passed"]), JSON.stringify([askedReply.texts.join("|"), ownReply.texts.join("|")]));
      Assert.areEqual(2, first.wakes.length);
      Assert.areEqual(1, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async failsTheWakeForATaskThatEndedAfterItsReplysLastRequestWithoutSendingItsPromptWhenTheStoredKeysCantBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keys = ClaudeChatTests.keysFailingAfterTheFirstRead();
    const adapter = ClaudeChatTests.keyedAdapter(host, data, keys);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-533", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111",
        [SdkMessages.toolUse("tool-1", "Bash", { command: "npm run check", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskNotification("s-533", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-533", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-533", "Read")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      const wake = await woken;

      Assert.areEqual(`${TurnOutcome.Failed} ${ClaudeChatTests.unreadableRefusal()}`, `${wake.outcome} ${String(wake.error)}`);
      Assert.areEqual(1, query.inputs.length);
      Assert.areEqual(2, keys.vendorsRead.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsTheWakeForATaskThatEndedAfterItsReplysLastRequestWithoutSendingItsPromptAndAbortsTheQueryWhenClaudeWontLeaveBypass(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const exiting = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-534", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111",
        [SdkMessages.toolUse("tool-1", "Bash", { command: "npm run check", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskNotification("s-534", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-534", "Started")),
      exiting,
      new WaitForCloseStep()
    ]);
    query.permissionModeFailures.set(Resources.acceptEditsPermissionMode, new Error("Mode refused"));
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const follower = new RecordingTurnListener();
    const woken = first.wakeTurn.follow(follower, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Check", null, null, null, null, null, Resources.bypassPermissionMode), first, new AbortController().signal);
      const wake = await woken;

      Assert.areEqual(TurnOutcome.Interrupted, wake.outcome);
      Assert.areEqual(JSON.stringify([1, true]), JSON.stringify([query.inputs.length, host.factory.lastOptions?.abortController?.signal.aborted ?? false]));
      Assert.areEqual(JSON.stringify([Resources.formatClaudeWakeModeRefused(Resources.claudeAcceptEditsModeName, "Mode refused")]),
        JSON.stringify(follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
    }
    finally {
      exiting.open();
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsAReplyOnANewQueryWhenItsWakeIsRefusedWhileTheReplyReadsTheStoredKeysAfterChoosingTheWakesQuery(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keys = new NamedApiKeys();
    const adapter = ClaudeChatTests.keyedAdapter(host, data, keys);
    const exiting = new GateStep();
    const switching = new GateStep();
    const reading = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-537", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111",
        [SdkMessages.toolUse("tool-1", "Bash", { command: "npm run check", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskNotification("s-537", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-537", "Started")),
      exiting,
      new WaitForCloseStep()
    ]);
    query.permissionModeFailures.set(Resources.acceptEditsPermissionMode, new Error("Mode refused"));
    query.permissionModeGate = switching;
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    const fresh = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-537", "none", null, []), SdkMessages.success("s-537", "Fresh"),
      new WaitForCloseStep()]);

    try {
      await adapter.runTurn(host.createRequest("Check", null, null, null, null, null, Resources.bypassPermissionMode), first, new AbortController().signal);
      await Wait.until(() => query.permissionModeAsks === 1, "The wake never asked Claude Code to switch its mode.");
      keys.holding = reading;
      host.factory.next = fresh;
      const replying = adapter.runTurn(host.createRequest("Again", null, "s-537", null, null, null, Resources.bypassPermissionMode),
        new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => keys.held === 1, "The reply never read the stored keys.");
      switching.open();
      const wake = await woken;
      reading.open();
      exiting.open();
      const result = await replying;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, TurnOutcome.Completed, 2, 1, 1, "s-537"]), JSON.stringify([wake.outcome, result.outcome,
        host.factory.queries.length, query.inputs.length, fresh.inputs.length, String(host.factory.lastOptions?.resume)]));
    }
    finally {
      switching.open();
      reading.open();
      exiting.open();
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async startsAReplyInTheModeAnAbortedWakesQueryHeldOnANewQueryOnceTheAbortedOneExitsOrItsWaitEndsRatherThanSendingItToTheAbortedOne(
    exits: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const exiting = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-535", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111",
        [SdkMessages.toolUse("tool-1", "Bash", { command: "npm run check", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskNotification("s-535", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-535", "Started")),
      exiting,
      new WaitForCloseStep()
    ]);
    query.permissionModeFailures.set(Resources.acceptEditsPermissionMode, new Error("Mode refused"));
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    const fresh = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-535", "none", null, []), SdkMessages.success("s-535", "Fresh"),
      new WaitForCloseStep()]);

    try {
      await adapter.runTurn(host.createRequest("Check", null, null, null, null, null, Resources.bypassPermissionMode), first, new AbortController().signal);
      await woken;
      host.factory.next = fresh;
      const next = new RecordingTurnListener();
      const replying = adapter.runTurn(host.createRequest("Again", null, "s-535", null, null, null, Resources.bypassPermissionMode), next,
        new AbortController().signal);
      if (exits)
        exiting.open();
      const result = await replying;

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 2, 1, 1, "s-535"]),
        JSON.stringify([result.outcome, host.factory.queries.length, query.inputs.length, fresh.inputs.length, String(host.factory.lastOptions?.resume)]));
    }
    finally {
      exiting.open();
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData(true, "Run the checks")
  @TestData(false, "check")
  public async logsAndNamesATaskWakenAfterItsReplysLastRequestByItsDescriptionOrElseItsId(started: boolean, shown: string): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const output = host.directory.resolve("check.output");
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-526", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111",
        [SdkMessages.toolUse("tool-1", "Bash", { command: "npm run check", run_in_background: true })], "claude-opus-5")),
      ...started ? [SdkMessages.taskStarted("s-526", "check", "tool-1", true, "Run the checks")] : [],
      SdkMessages.taskNotification("s-526", "check", "completed", output),
      new StampedStep(SdkMessages.success("s-526", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-526", "Read")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      await woken;
      const prompt = JSON.stringify(ClaudeChatTests.taskEnded(shown, "completed", output)).slice(1, -1);

      Assert.isTrue(JSON.stringify(query.inputs.at(-1)?.message.content).includes(prompt), JSON.stringify(query.inputs.at(-1)));
      Assert.isTrue(log.lines.includes(Resources.formatClaudeUnreadTaskWake("s-526", "check")), log.lines.join("\n"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsTheWakeForATaskThatEndedAfterItsReplysLastRequestWithANoteWhenItMovedToAnotherAccountAndSendsClaudeNothing(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-533", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111",
        [SdkMessages.toolUse("tool-1", "Bash", { command: "npm run check", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskStarted("s-533", "check", "tool-1", true, "Run the checks"),
      SdkMessages.taskNotification("s-533", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-533", "Started")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const follower = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({}, false, undefined, null, () => Promise.resolve(new WakeReach(false, host.createProvider(), [])));
    const woken = first.wakeTurn.follow(follower, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      const ended = await woken;

      Assert.areEqual(TurnOutcome.Completed, ended.outcome);
      Assert.areEqual(CoreResources.wakeExceedsLaunch, follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
      Assert.isTrue(log.lines.includes(Resources.formatClaudeWakeExceedsLaunch("s-533")), log.lines.join("\n"));
      Assert.areEqual(1, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsUnsentTheWakeForATaskThatEndedAfterItsReplysLastRequestWhenATurnTakesTheChatFirst(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-527", "none", null, []),
      SdkMessages.taskStarted("s-527", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-527", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-527", "Check is running")),
      new WaitForInputStep(),
      gate,
      new StampedStep(SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Next")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-527", "Next")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const held = Promise.withResolvers<WakeTurn | null>();
    first.heldWake = held.promise;
    const wake = new WakeTurn({});
    const woken = wake.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      await Wait.until(() => first.wakes.length === 1, "The chat did not ask for a wake.");
      const next = adapter.runTurn(host.createRequest("Next", null, "s-527"), second, new AbortController().signal);
      await Wait.until(() => query.inputs.length === 2, "The next turn did not reach the chat.");
      held.resolve(wake);
      const ended = await woken;
      gate.open();
      const result = await next;

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Interrupted]), JSON.stringify([result.outcome, ended.outcome]));
      Assert.areEqual(JSON.stringify(["Next", ""]), JSON.stringify([second.texts.join("|"), reply.texts.join("|")]));
      Assert.areEqual(2, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsUnsentTheWakeForATaskThatEndedAfterItsReplysLastRequestWhenATurnTakesTheChatWhileItsReachIsRead(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-528", "none", null, []),
      SdkMessages.taskStarted("s-528", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-528", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-528", "Check is running")),
      new WaitForInputStep(),
      gate,
      new StampedStep(SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Next")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-528", "Next")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const held = Promise.withResolvers<WakeTurn | null>();
    first.heldWake = held.promise;
    const asked = Promise.withResolvers<void>();
    const read = Promise.withResolvers<WakeReach | null>();
    const wake = new WakeTurn({}, false, undefined, null, () => {
      asked.resolve();
      return read.promise;
    });
    const woken = wake.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      await Wait.until(() => first.wakes.length === 1, "The chat did not ask for a wake.");
      held.resolve(wake);
      await asked.promise;
      const next = adapter.runTurn(host.createRequest("Next", null, "s-528"), second, new AbortController().signal);
      await Wait.until(() => query.inputs.length === 2, "The next turn did not reach the chat.");
      read.resolve(new WakeReach(false, null, []));
      const ended = await woken;
      gate.open();
      const result = await next;

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Interrupted]), JSON.stringify([result.outcome, ended.outcome]));
      Assert.areEqual(JSON.stringify(["Next", ""]), JSON.stringify([second.texts.join("|"), reply.texts.join("|")]));
      Assert.areEqual(2, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async closesAtTheIdleLimitAfterTheWakeGraceWhenALaterRequestOfTheReplyReadTheTasksEnd(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-528", "none", null, []),
      SdkMessages.taskStarted("s-528", "check", undefined, true, "npm run check"),
      SdkMessages.taskNotification("s-528", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.messageStart("s-528", "11111111-1111-1111-1111-111111111111")),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("The check passed")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-528", "The check passed")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The task did not end.");
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");

      Assert.areEqual(JSON.stringify([0, 1]), JSON.stringify([first.wakes.length, query.inputs.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async closesAtTheIdleLimitWhenNoReplyTakesTheWakeForATaskThatEndedAfterItsReplysLastRequest(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-525", "none", null, []),
      SdkMessages.taskStarted("s-525", "check", undefined, true, "npm run check"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Check is running")], "claude-opus-5")),
      SdkMessages.taskNotification("s-525", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-525", "Check is running")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Check"), first, new AbortController().signal);
      await Wait.until(() => first.wakes.length === 1, "No wake was asked for.");
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");

      Assert.areEqual(JSON.stringify([["check", "npm run check"]]), JSON.stringify(first.wakes.map(t => [t.taskId, t.command])));
      Assert.areEqual(1, query.inputs.length);
      Assert.areEqual(0, adapter.activeRunCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async wakesForATaskThatEndsAfterAWakeReplysLastRequestOnceThatWakeEnds(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const output = host.directory.resolve("probe.output");
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-524", "none", null, []),
      SdkMessages.taskStarted("s-524", "check", undefined, true, "npm run check"),
      SdkMessages.taskStarted("s-524", "probe", undefined, true, "npm run probe"),
      new StampedStep(SdkMessages.success("s-524", "Started")),
      SdkMessages.taskNotification("s-524", "check", "completed", host.directory.resolve("check.output")),
      SdkMessages.messageStart("s-524", "33333333-3333-3333-3333-333333333333"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The check passed")], "claude-opus-5"),
      SdkMessages.taskNotification("s-524", "probe", "failed", output),
      SdkMessages.success("s-524", "The check passed"),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.messageStart("s-524", "44444444-4444-4444-4444-444444444444")),
      new StampedStep(SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("The probe failed")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-524", "The probe failed")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const checked = new RecordingTurnListener();
    const probed = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    checked.wakeTurn = new WakeTurn({});
    const woken = [first.wakeTurn.follow(checked, new AbortController().signal), checked.wakeTurn.follow(probed, new AbortController().signal)];

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      const results = await Promise.all(woken);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify(results.map(t => t.outcome)));
      Assert.areEqual(JSON.stringify([[["check", "npm run check"]], [["probe", "npm run probe"]]]),
        JSON.stringify([first.wakes, checked.wakes].map(t => t.map(u => [u.taskId, u.command]))));
      const prompt = JSON.stringify(ClaudeChatTests.taskEnded("`npm run probe`", "failed", output)).slice(1, -1);
      Assert.isTrue(JSON.stringify(query.inputs.at(-1)?.message.content).includes(prompt), JSON.stringify(query.inputs.at(-1)));
      Assert.areEqual(JSON.stringify(["The check passed", "The probe failed"]), JSON.stringify([checked.texts.join("|"), probed.texts.join("|")]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async marksALaterWakeReplyWithNoTaskWhenATaskEndedBeforeAReplysLaterRequest(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-17", "none", null, []),
      SdkMessages.taskStarted("s-17", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Waiting")], "claude-opus-5")),
      SdkMessages.taskNotification("s-17", "tests", "completed", host.directory.resolve("missing.output")),
      new StampedStep(SdkMessages.messageStart("s-17", "22222222-2222-2222-2222-222222222222")),
      SdkMessages.success("s-17", "The tests pass"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Checking again")], "claude-opus-5"),
      SdkMessages.success("s-17", "Checked"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await woken;

      Assert.areEqual(JSON.stringify([[null, null, false]]), JSON.stringify(first.wakes.map(t => [t.taskId, t.command, t.followsStop])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async answersTheWaitingMessageNextWhenABackgroundCommandEndsRightAfterAStop(isSentBefore: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const cut = new GateStep();
    const own = [SdkMessages.messageStart("s-1904", "22222222-2222-2222-2222-222222222222"), cut,
      SdkMessages.failure("s-1904", "error_during_execution", ["Interrupted"])];
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1904", "none", null, [], "2.1.354"),
      new MessageStateStep("started"),
      SdkMessages.taskStarted("s-1904", "server", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.messageStart("s-1904", "11111111-1111-1111-1111-111111111111")),
      new WaitForInterruptStep(),
      new StampedStep(SdkMessages.failure("s-1904", "error_during_execution", ["Interrupted"])),
      SdkMessages.sessionState("s-1904", "idle"),
      SdkMessages.taskNotification("s-1904", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.sessionState("s-1904", "running"),
      ...isSentBefore ? [new WaitForInputStep(), new MessageStateStep("queued"), ...own]
        : [...own, SdkMessages.sessionState("s-1904", "idle"), new WaitForInputStep(), new MessageStateStep("queued")],
      new MessageStateStep("started"),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("42")], "claude-opus-5")),
      new MessageStateStep("completed"),
      new StampedStep(SdkMessages.success("s-1904", "42")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const stopped = new RecordingTurnListener();
    const next = new RecordingTurnListener();
    const stop = new AbortController();
    const answer = Promise.withResolvers<null>();
    if (isSentBefore)
      stopped.heldWake = next.heldWake = answer.promise;

    try {
      const first = adapter.runTurn(host.createRequest("Watch the files"), stopped, stop.signal);
      await Wait.until(() => stopped.starts.length === 1, "The first reply didn't start.");
      stop.abort();
      const ended = await first;
      if (!isSentBefore)
        await cut.reached;
      const second = adapter.runTurn(host.createRequest("What is 17 + 25?", null, "s-1904"), next, new AbortController().signal);
      await Wait.until(() => query.interruptCount === 2, "Claude Code's own turn wasn't interrupted.");
      answer.resolve(null);
      cut.open();
      const result = await second;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, TurnOutcome.Completed, null, ["42"], 2]),
        JSON.stringify([ended.outcome, result.outcome, result.error, next.texts, query.interruptCount]));
      Assert.areEqual(JSON.stringify([["server", isSentBefore, true]]),
        JSON.stringify([...stopped.wakes, ...next.wakes].map(t => [t.taskId, t.precedesReply, t.followsStop])));
    }
    finally {
      answer.resolve(null);
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData("2.1.246", true)
  @TestData("2.2.0", false)
  public async answersTheFirstMessageAfterARestartAndGivesClaudeCodesOwnTurnAWakeReplyOnlyWhenItSaysSomething(version: string, says: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const said = SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Two background tasks didn't finish.")], "claude-opus-5");
    const own = says ? [said] : [];
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-949", "none", null, [], version),
      ...own,
      SdkMessages.success("s-949", String.empty),
      new StampedStep(SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Carrying on.")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-949", "Carrying on.")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const woken = new RecordingTurnListener();
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const wake = listener.wakeTurn.follow(woken, new AbortController().signal);

    try {
      const result = await adapter.runTurn(host.createRequest("TeamRun restarted. Carry on.", null, "s-949"), listener, new AbortController().signal);
      const ended = says ? (await wake).outcome : null;

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, ["Carrying on."], says ? [true] : [], says ? TurnOutcome.Completed : null,
        says ? ["Two background tasks didn't finish."] : []]),
        JSON.stringify([result.outcome, listener.texts, listener.wakes.map(t => t.precedesReply), ended, woken.texts]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(1)
  @TestData(2)
  @TestData(6)
  public async answersTheFirstMessageAfterARestartThatStoppedCommandsAndOpensNoReplyForTheirNotices(commands: number): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const notices = Array.from({ length: commands }, (_, i) => SdkMessages.taskNotification("s-2029", `command-${i}`, "stopped", "missing.output"));
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      ...notices,
      SdkMessages.sessionState("s-2029", "running"),
      new MessageStateStep("queued"),
      ...notices.flatMap(() => [SdkMessages.init("s-2029", "none", "high", [], "2.1.354"), SdkMessages.success("s-2029", String.empty)]),
      SdkMessages.init("s-2029", "none", "high", [], "2.1.354"),
      ...ClaudeChatTests.taken("The answer"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});

    try {
      const result = await adapter.runTurn(host.createRequest("Carry on.", null, "s-2029"), listener, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, null, ["The answer"], 0, commands, 0]),
        JSON.stringify([result.outcome, result.error, listener.texts, listener.wakes.length, listener.droppedWakes, query.interruptCount]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async leavesTheWaitingMessagesTurnAloneWhenClaudeCodesOwnTurnFailedAtOnceAndItsReplyCannotOpen(isWoken: boolean): Promise<void> {
    const query = ClaudeChatTests.restarted([
      SdkMessages.failure("s-1496", "error_during_execution", ["The provider is overloaded"]),
      ...ClaudeChatTests.taken("The answer")
    ]);
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, () => Promise.reject(new Error("The masks can't be read")));
    query.prompt = chat.input;
    chat.attach(query, "acceptEdits");
    const listener = new RecordingTurnListener();
    listener.wakeTurn = isWoken ? new WakeTurn({}) : null;
    const wake = listener.wakeTurn?.follow(new RecordingTurnListener(), new AbortController().signal);
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks);

    await chat.run(turn, SdkMessages.user("11111111-1111-1111-1111-111111111111", "hello"), {}, () => undefined);
    const woken = await wake;
    chat.close();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, ["The answer"], 1, 0, isWoken ? TurnOutcome.Failed : null]),
      JSON.stringify([turn.outcome, listener.texts, listener.wakes.length, query.interruptCount, woken?.outcome ?? null]));
  }

  @TestMethod
  public async leavesTheWaitingMessagesTurnAloneWhenTheReplyToClaudeCodesFailedOwnTurnIsStoppedWhileItOpens(): Promise<void> {
    const masks = new GateStep();
    const query = ClaudeChatTests.restarted([
      SdkMessages.failure("s-1496", "error_during_execution", ["The provider is overloaded"]),
      ...ClaudeChatTests.taken("The answer")
    ]);
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, () => {
      masks.arrive();
      return masks.opened;
    });
    query.prompt = chat.input;
    chat.attach(query, "acceptEdits");
    const listener = new RecordingTurnListener();
    const follower = new AbortController();
    listener.wakeTurn = new WakeTurn({});
    const wake = listener.wakeTurn.follow(new RecordingTurnListener(), follower.signal);
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks);

    const running = chat.run(turn, SdkMessages.user("11111111-1111-1111-1111-111111111111", "hello"), {}, () => undefined);
    await masks.reached;
    follower.abort();
    masks.open();
    await running;
    const woken = await wake;
    chat.close();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, ["The answer"], 1, 0, TurnOutcome.Interrupted]),
      JSON.stringify([turn.outcome, listener.texts, listener.wakes.length, query.interruptCount, woken.outcome]));
  }

  @TestMethod
  public async answersAMessageClaudeCodeTakesOnlyAfterAnEmptyTurnOfItsOwnWentIdle(): Promise<void> {
    const gate = new GateStep();
    const query = ClaudeChatTests.restarted([
      SdkMessages.success("s-1496", String.empty),
      SdkMessages.sessionState("s-1496", "idle"),
      gate,
      SdkMessages.sessionState("s-1496", "running"),
      ...ClaudeChatTests.taken("The answer")
    ]);
    query.settingsGate = gate;

    const { result, listener, interrupts } = await ClaudeChatTests.answerAfterRestart(query, async () => {
      await Wait.until(() => query.settingsCount === 1, "Claude Code wasn't asked whether it read the message.");
      gate.open();
    });

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, ["The answer"], 0, 0]),
      JSON.stringify([result.outcome, listener.texts, listener.wakes.length, interrupts]));
  }

  @TestMethod
  public async answersAMessageClaudeCodeQueuesDuringAnEmptyTurnOfItsOwn(): Promise<void> {
    const query = ClaudeChatTests.restarted([
      new MessageStateStep("queued"),
      SdkMessages.success("s-1496", String.empty),
      ...ClaudeChatTests.taken("The answer")
    ]);

    const { result, listener, interrupts } = await ClaudeChatTests.answerAfterRestart(query);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, ["The answer"], 0, 0]),
      JSON.stringify([result.outcome, listener.texts, listener.wakes.length, interrupts]));
  }

  @TestMethod
  public async endsAMessageClaudeCodeTakesIntoItsOwnTurnOnceThatTurnGoesIdle(): Promise<void> {
    const query = ClaudeChatTests.restarted([
      new MessageStateStep("queued"),
      new MessageStateStep("started"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Both are done")], "claude-opus-5"),
      new MessageStateStep("completed"),
      SdkMessages.success("s-1496", "Both are done"),
      SdkMessages.sessionState("s-1496", "idle")
    ]);

    const { result, listener } = await ClaudeChatTests.answerAfterRestart(query);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, [Resources.claudeAnsweredInOwnTurn], 0]),
      JSON.stringify([result.outcome, listener.texts, query.settingsCount]));
  }

  @TestMethod
  @TestData("cancelled")
  @TestData("discarded")
  @TestData("refused")
  public async failsAMessageClaudeCodeDropsBeforeItTakesIt(state: string): Promise<void> {
    const query = ClaudeChatTests.restarted([SdkMessages.success("s-1496", String.empty), new MessageStateStep(state)]);

    const { result } = await ClaudeChatTests.answerAfterRestart(query);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.claudeMessageDropped]), JSON.stringify([result.outcome, result.error]));
  }

  @TestMethod
  @TestData(Resources.claudeMessageStatesVersion)
  @TestData(Resources.claudeStampingVersion)
  public async failsAMessageClaudeCodeDropsWithTheTurnThatTookItOnceItGoesIdle(version: string): Promise<void> {
    const query = ClaudeChatTests.restarted([
      new MessageStateStep("started"),
      new MessageStateStep("cancelled"),
      SdkMessages.success("s-1496", String.empty),
      SdkMessages.sessionState("s-1496", "idle")
    ], version);

    const { result } = await ClaudeChatTests.answerAfterRestart(query);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.claudeMessageDropped]), JSON.stringify([result.outcome, result.error]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async failsAMessageClaudeCodeNeverTakesOnceItStaysIdle(refusesToAnswer: boolean): Promise<void> {
    const query = ClaudeChatTests.restarted([
      SdkMessages.success("s-1496", String.empty),
      SdkMessages.sessionState("s-1496", "idle"),
      SdkMessages.sessionState("s-1496", "idle")
    ]);
    query.settingsFailure = refusesToAnswer ? new Error("Unknown request") : null;

    const { result, listener } = await ClaudeChatTests.answerAfterRestart(query);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.claudeMessageNotTaken, []]),
      JSON.stringify([result.outcome, result.error, listener.texts]));
  }

  @TestMethod
  @TestData("idle write queued check running started")
  @TestData("idle write queued check started running")
  @TestData("idle queued write check running started")
  @TestData("idle queued check running started")
  @TestData("idle queued check started running")
  @TestData("queued idle check running started")
  @TestData("queued started idle check running")
  @TestData("queued started running")
  @TestData("started idle check running")
  public async answersAMessageHeldForATurnOfClaudeCodesOwnWithItsOwnReplyWhateverTheOrderOfTheStates(order: string): Promise<void> {
    const check = new GateStep();
    const { result, first, second, query, wasPending } = await ClaudeChatTests.answerAfterOwnTurn(order, check, [
      SdkMessages.init("s-1724", "none", "high", [], "2.1.352"),
      new StampedStep(SdkMessages.messageStart("s-1724", "33333333-3333-3333-3333-333333333333")),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The answer")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-1724", "The answer")),
      new MessageStateStep("completed"),
      SdkMessages.sessionState("s-1724", "idle"),
      new WaitForCloseStep()
    ]);

    Assert.areEqual(JSON.stringify([true, TurnOutcome.Completed, null, ["The answer"], 1, 0, 2]),
      JSON.stringify([wasPending, result.outcome, result.error, second.texts, first.wakes.length, second.wakes.length, query.inputs.length]));
  }

  @TestMethod
  @TestData("idle write queued check running started", 0)
  @TestData("idle queued check running started", 0)
  @TestData("idle queued check started running", 0)
  @TestData("queued idle check running started", 0)
  @TestData("queued started idle check running", 1)
  public async interruptsAMessageStoppedWhileClaudeCodeHasItQueuedOnceItIsStarted(order: string, atOnce: number): Promise<void> {
    const stop = new AbortController();
    let before = -1;
    const { result, first, second, interrupts } = await ClaudeChatTests.answerAfterOwnTurn(order, new GateStep(), [
      new StampedStep(SdkMessages.failure("s-1724", "error_during_execution", ["Interrupted"])),
      new MessageStateStep("completed"),
      SdkMessages.sessionState("s-1724", "idle"),
      new WaitForCloseStep()
    ], asked => {
      stop.abort();
      before = asked.interruptCount;
    }, stop.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, null, [], 1, 0, atOnce, 1]),
      JSON.stringify([result.outcome, result.error, second.texts, first.wakes.length, second.wakes.length, before, interrupts]));
  }

  @TestMethod
  public async endsAMessageClaudeCodeDropsBeforeItRunsItWheneverItGoesIdle(): Promise<void> {
    const orders = ["idle drop", "drop idle", "queued idle drop", "queued drop idle", "idle queued drop", "idle write queued drop",
      "started idle drop", "started drop idle", "queued started idle drop", "queued started drop idle", "idle queued started drop"];
    for (const drop of Resources.claudeMessageDroppedStates)
      for (const order of orders) {
        const { result, second } = await ClaudeChatTests.answerAfterOwnTurn(order.replace("drop", drop), new GateStep(), [new WaitForCloseStep()]);

        Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.claudeMessageDropped, [], 0]),
          JSON.stringify([result.outcome, result.error, second.texts, second.wakes.length]), `${order}, ${drop}`);
      }
  }

  @TestMethod
  public async endsAMessageClaudeCodeDropsWhileItRunsItOnlyOnceThatRunEnds(): Promise<void> {
    for (const drop of Resources.claudeMessageDroppedStates) {
      const { result, second, wasPending } = await ClaudeChatTests.answerAfterOwnTurn(`queued started running ${drop} check idle`, new GateStep(),
        [new WaitForCloseStep()]);

      Assert.areEqual(JSON.stringify([true, TurnOutcome.Failed, Resources.claudeMessageDropped, []]),
        JSON.stringify([wasPending, result.outcome, result.error, second.texts]), drop);
    }
  }

  @TestMethod
  public async interruptsAMessageStoppedBeforeClaudeCodeRunsItAlsoWhenClaudeCodeDropsIt(): Promise<void> {
    for (const order of ["idle queued check cancelled", "queued started idle check cancelled", "queued started check cancelled idle"]) {
      const stop = new AbortController();

      const { result, second } = await ClaudeChatTests.answerAfterOwnTurn(order, new GateStep(), [new WaitForCloseStep()], () => stop.abort(), stop.signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, null, []]), JSON.stringify([result.outcome, result.error, second.texts]), order);
    }
  }

  @TestMethod
  @TestData("idle queued check cancelled", true, Resources.claudeMessageDropped)
  @TestData("idle queued check", false, Resources.claudeNoResult)
  @TestData("queued started running idle", true, Resources.claudeNoResult)
  @TestData("queued running started idle", true, Resources.claudeNoResult)
  @TestData("queued started idle completed", true, Resources.claudeNoResult)
  @TestData("queued started completed idle", true, Resources.claudeNoResult)
  @TestData("idle check", true, Resources.claudeMessageNotTaken)
  public async failsAMessageHeldForATurnOfClaudeCodesOwnThatClaudeCodeNeverAnswers(order: string, staysOpen: boolean, error: string): Promise<void> {
    const { result, first, second } = await ClaudeChatTests.answerAfterOwnTurn(order, new GateStep(), staysOpen ? [new WaitForCloseStep()] : []);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, error, [], 1, 0]),
      JSON.stringify([result.outcome, result.error, second.texts, first.wakes.length, second.wakes.length]));
  }

  @TestMethod
  public async endsAMessageClaudeCodeFoldedIntoItsNextOwnTurnAtTheIdleAfterThatTurn(): Promise<void> {
    const { result, second } = await ClaudeChatTests.answerAfterOwnTurn("queued started", new GateStep(), [
      { ...SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("Its own")], "claude-opus-5"),
        user_message_uuid: "99999999-9999-9999-9999-999999999999" },
      SdkMessages.sessionState("s-1724", "idle"),
      new WaitForCloseStep()
    ]);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, null, [Resources.claudeAnsweredInOwnTurn]]),
      JSON.stringify([result.outcome, result.error, second.texts]));
  }

  @TestMethod
  public async failsAMessageClaudeCodeNeverTookWhenItExits(): Promise<void> {
    const gate = new GateStep();
    const query = ClaudeChatTests.restarted([SdkMessages.success("s-1496", String.empty), SdkMessages.sessionState("s-1496", "idle")], Resources.claudeStampingVersion, false);
    query.settingsGate = gate;

    const { result } = await ClaudeChatTests.answerAfterRestart(query);
    gate.open();

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.claudeNoResult]), JSON.stringify([result.outcome, result.error]));
  }

  @TestMethod
  @TestData(true, true, TurnOutcome.Failed, Resources.claudeMessageUnclear, null)
  @TestData(true, false, TurnOutcome.Failed, Resources.claudeMessageUnclear, null)
  @TestData(false, true, TurnOutcome.Completed, null, null)
  @TestData(false, false, TurnOutcome.Completed, null, Resources.claudeAnsweredInOwnTurn)
  public async judgesAnEmptyTurnByItsCauseWhenClaudeCodeDoesNotSayWhatItTook(taskEnded: boolean, hasResult: boolean, outcome: TurnOutcome, error: string | null,
    note: string | null): Promise<void> {
    const query = ClaudeChatTests.restarted([
      ...hasResult ? [SdkMessages.success("s-1496", String.empty)] : [],
      SdkMessages.sessionState("s-1496", "idle")
    ], "2.1.205", true, taskEnded);

    const { result, listener } = await ClaudeChatTests.answerAfterRestart(query);

    Assert.areEqual(JSON.stringify([outcome, error, Object.isNull(note) ? [] : [note]]), JSON.stringify([result.outcome, result.error, listener.texts]));
  }

  @TestMethod
  public async answersAMessageAfterAnEmptyTurnOfItsOwnWhenClaudeCodeSaysWhatItTookButStampsNothing(): Promise<void> {
    const query = ClaudeChatTests.restarted([
      new MessageStateStep("queued"),
      SdkMessages.success("s-1496", String.empty),
      new MessageStateStep("started"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The answer")], "claude-opus-5"),
      SdkMessages.success("s-1496", "The answer")
    ], Resources.claudeMessageStatesVersion);

    const { result, listener, interrupts } = await ClaudeChatTests.answerAfterRestart(query);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, ["The answer"], 0, 0]),
      JSON.stringify([result.outcome, listener.texts, listener.wakes.length, interrupts]));
  }

  @TestMethod
  public async interruptsAMessageStoppedBeforeClaudeCodeTookItOnceItsOwnTurnBegins(): Promise<void> {
    const gate = new GateStep();
    const stop = new AbortController();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1496", "none", "high", [], Resources.claudeMessageStatesVersion),
      SdkMessages.sessionState("s-1496", "idle"),
      gate,
      SdkMessages.sessionState("s-1496", "running"),
      new MessageStateStep("started"),
      new StampedStep(SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Starting")], "claude-opus-5")),
      new StampedStep(SdkMessages.failure("s-1496", "error_during_execution", ["Interrupted"])),
      new WaitForCloseStep()
    ]);
    query.settingsGate = gate;

    const { result, interrupts } = await ClaudeChatTests.answerAfterRestart(query, async () => {
      await Wait.until(() => query.settingsCount === 1, "Claude Code wasn't asked whether it read the message.");
      stop.abort();
      gate.open();
    }, stop.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, 1]), JSON.stringify([result.outcome, interrupts]));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async leavesTheTurnClaudeCodeStartedItselfRunningWhenTheWaitingMessageIsStoppedBeforeItsFirstFrame(knowsVersion: boolean): Promise<void> {
    const gate = new GateStep();
    const ended = new GateStep();
    const stop = new AbortController();
    const init = SdkMessages.init("s-1496", "none", "high", [], Resources.claudeStampingVersion);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.taskNotification("s-1496", "tests", "stopped", "missing.output"),
      SdkMessages.sessionState("s-1496", "running"),
      ...knowsVersion ? [init, gate] : [gate, init],
      SdkMessages.success("s-1496", String.empty),
      ended,
      new MessageStateStep("queued"),
      new MessageStateStep("started"),
      new StampedStep(SdkMessages.failure("s-1496", "error_during_execution", ["Interrupted"])),
      new WaitForCloseStep()
    ]);
    let duringItsOwn = -1;

    const { result, listener, interrupts } = await ClaudeChatTests.answerAfterRestart(query, async () => {
      await gate.reached;
      stop.abort();
      gate.open();
      await ended.reached;
      duringItsOwn = query.interruptCount;
      ended.open();
    }, stop.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, 0, 0, 1]), JSON.stringify([result.outcome, listener.wakes.length, duringItsOwn, interrupts]));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async interruptsNothingWhenAStoppedMessagesFirstFrameIsItsResult(hasOwnTurn: boolean): Promise<void> {
    const gate = new GateStep();
    const stop = new AbortController();
    const query = ClaudeChatTests.restarted([
      gate,
      ...hasOwnTurn ? [SdkMessages.success("s-1496", String.empty)] : [],
      new StampedStep(SdkMessages.failure("s-1496", "error_during_execution", ["Interrupted"]))
    ]);

    const { result, listener, interrupts } = await ClaudeChatTests.answerAfterRestart(query, async () => {
      await gate.reached;
      stop.abort();
      gate.open();
    }, stop.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, 0, 0]), JSON.stringify([result.outcome, listener.wakes.length, interrupts]));
  }

  @TestMethod
  public async endsAStoppedMessageClaudeCodeNeverTakesInterruptedOnceItStaysIdle(): Promise<void> {
    const gate = new GateStep();
    const stop = new AbortController();
    const query = ClaudeChatTests.restarted([gate, SdkMessages.success("s-1496", String.empty), SdkMessages.sessionState("s-1496", "idle")]);

    const { result, interrupts } = await ClaudeChatTests.answerAfterRestart(query, async () => {
      await gate.reached;
      stop.abort();
      gate.open();
    }, stop.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, null, 0]), JSON.stringify([result.outcome, result.error, interrupts]));
  }

  @TestMethod
  @TestData("idle", 1, true)
  @TestData("silent", 1, true)
  @TestData("answering", 1, false)
  @TestData("stopped", 2, true)
  @TestData("ended", 2, true)
  public async abortsClaudeCodeForAStoppedMessageUnlessItRunsATurnWithAStopOfItsOwn(state: string, waits: number, aborts: boolean): Promise<void> {
    const gate = new GateStep();
    const later = new GateStep();
    const answers = state !== "idle" && state !== "silent";
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      ...state === "idle" ? [] : [SdkMessages.sessionState("s-1496", "running")],
      ...answers ? [SdkMessages.init("s-1496", "none", "high", [], Resources.claudeStampingVersion),
        SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Its own")], "claude-opus-5")] : [],
      gate,
      ...state === "ended" ? [SdkMessages.success("s-1496", "Its own"), later] : []
    ]);
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    query.prompt = chat.input;
    chat.attach(query, "acceptEdits");
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const stopsWake = new AbortController();
    const wake = listener.wakeTurn.follow(new RecordingTurnListener(), stopsWake.signal);
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks);
    let waited = 0;
    const running = chat.run(turn, SdkMessages.user("11111111-1111-1111-1111-111111111111", "hello"), {}, () => waited += 1);
    await gate.reached;

    chat.interrupt(turn);
    if (state === "stopped")
      stopsWake.abort();
    if (state === "ended") {
      gate.open();
      await later.reached;
    }
    chat.abortStopped(turn);
    const seen = JSON.stringify([waited, chat.abort.signal.aborted]);
    gate.open();
    later.open();
    await running;
    if (answers)
      await wake;

    Assert.areEqual(JSON.stringify([waits, aborts]), seen);
    Assert.areEqual(TurnOutcome.Interrupted, turn.outcome);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async endsAStoppedMessageWhenClaudeCodeStallsBeforeAnyFrameNamesTheTurnItRuns(ranItsOwn: boolean): Promise<void> {
    const gate = new GateStep();
    const stop = new AbortController();
    const query = ClaudeChatTests.restarted([
      ...ranItsOwn ? [SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Its own")], "claude-opus-5")] : [],
      gate,
      ...ranItsOwn ? [SdkMessages.success("s-1496", "Its own")] : []
    ]);

    const { result, listener, interrupts } = await ClaudeChatTests.answerAfterRestart(query, async () => {
      await gate.reached;
      stop.abort();
      gate.open();
    }, stop.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, ranItsOwn ? 1 : 0, 0, true]),
      JSON.stringify([result.outcome, listener.wakes.length, interrupts, query.options?.abortController?.signal.aborted]));
  }

  @TestMethod
  public async failsAReplyWhoseNoteAboutClaudeCodesOwnTurnCannotBeSaved(): Promise<void> {
    const query = ClaudeChatTests.restarted([SdkMessages.sessionState("s-1496", "idle"), SdkMessages.sessionState("s-1496", "idle")], "2.1.205", true, false);
    const refusing = new RecordingTurnListener();
    refusing.refusedDetail = Resources.claudeAnsweredInOwnTurn;

    const { result } = await ClaudeChatTests.answerAfterRestart(query, undefined, undefined, refusing);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "The listener refused the detail."]), JSON.stringify([result.outcome, result.error]));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async failsAMessageWhoseOwnTurnGoesIdleWithoutAResult(answers: boolean): Promise<void> {
    const query = ClaudeChatTests.restarted([
      new MessageStateStep("started"),
      ...answers ? [new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Half")], "claude-opus-5"))] : [],
      SdkMessages.sessionState("s-1496", "idle")
    ]);

    const { result, listener } = await ClaudeChatTests.answerAfterRestart(query);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.claudeNoResult, answers ? ["Half"] : []]), JSON.stringify([result.outcome, result.error, listener.texts]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async sendsAMessageAfterATurnNobodyWantedOnceClaudeCodeGoesIdleWithoutItsResult(comesAfterIdle: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const began = new GateStep();
    const idle = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1496", "none", "high", [], Resources.claudeStampingVersion),
      new StampedStep(SdkMessages.success("s-1496", "First answer")),
      SdkMessages.sessionState("s-1496", "running"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Its own")], "claude-opus-5"),
      began,
      SdkMessages.sessionState("s-1496", "idle"),
      idle,
      new WaitForInputStep(),
      SdkMessages.sessionState("s-1496", "running"),
      ...ClaudeChatTests.taken("The answer"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const second = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("First"), new RecordingTurnListener(), new AbortController().signal);
      await began.reached;
      if (comesAfterIdle) {
        began.open();
        await idle.reached;
      }
      const inputs = query.inputs.length;
      const next = adapter.runTurn(host.createRequest("Second", null, "s-1496"), second, new AbortController().signal);
      await Wait.until(() => second.starts.length === 1, "The second message did not reach the chat.");
      const held = comesAfterIdle ? inputs : query.inputs.length;
      began.open();
      idle.open();

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, ["The answer"], 1, 2]), JSON.stringify([(await next).outcome, second.texts, held, query.inputs.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async givesTheNextReplyItsOwnAnswerAfterATurnThatWentIdleWithoutAResultFromAClaudeCodeThatStampsNothing(drops: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.sessionState("s-1496", "running"),
      SdkMessages.init("s-1496", "none", "high", [], Resources.claudeMessageStatesVersion),
      new MessageStateStep("started"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Half")], "claude-opus-5"),
      ...drops ? [new MessageStateStep("cancelled")] : [],
      SdkMessages.sessionState("s-1496", "idle"),
      new WaitForInputStep(),
      SdkMessages.sessionState("s-1496", "running"),
      new MessageStateStep("started"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The answer")], "claude-opus-5"),
      SdkMessages.success("s-1496", "The answer"),
      new MessageStateStep("completed"),
      SdkMessages.sessionState("s-1496", "idle"),
      new WaitForCloseStep()
    ]);
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();

    try {
      const failed = await adapter.runTurn(host.createRequest("First"), first, new AbortController().signal);
      const result = await adapter.runTurn(host.createRequest("Second", null, "s-1496"), second, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Failed, drops ? Resources.claudeMessageDropped : Resources.claudeNoResult, ["Half"]]),
        JSON.stringify([failed.outcome, failed.error, first.texts]));
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, ["The answer"], 0]), JSON.stringify([result.outcome, second.texts, first.wakes.length + second.wakes.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(true, 0)
  @TestData(false, 1)
  public async interruptsAStartedTurnOnlyWhenNoTaskHadEndedBeforeItWhenClaudeCodeDoesNotSayWhatItTook(taskEnded: boolean, expected: number): Promise<void> {
    const started = new GateStep();
    const seen = new GateStep();
    const stop = new AbortController();
    const query = ClaudeChatTests.restarted([
      SdkMessages.messageStart("s-1496", "22222222-2222-2222-2222-222222222222"),
      started,
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Its own")], "claude-opus-5"),
      seen,
      SdkMessages.failure("s-1496", "error_during_execution", ["Interrupted"])
    ], "2.1.205", true, taskEnded);
    let interrupts = -1;

    const { result } = await ClaudeChatTests.answerAfterRestart(query, async () => {
      await started.reached;
      stop.abort();
      started.open();
      await seen.reached;
      interrupts = query.interruptCount;
      seen.open();
    }, stop.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, expected]), JSON.stringify([result.outcome, interrupts]));
  }

  @TestMethod
  public async leavesATurnAlreadyRunningWhenAStoppedMessageCameRunningWhenClaudeCodeDoesNotSayWhatItTook(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const began = new GateStep();
    const sent = new GateStep();
    const worked = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.sessionState("s-1496", "running"),
      SdkMessages.init("s-1496", "none", "high", [], "2.1.205"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("First answer")], "claude-opus-5"),
      SdkMessages.success("s-1496", "First answer"),
      SdkMessages.sessionState("s-1496", "idle"),
      SdkMessages.sessionState("s-1496", "running"),
      began,
      new WaitForInputStep(),
      sent,
      SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("Its own")], "claude-opus-5"),
      worked,
      SdkMessages.success("s-1496", "Its own"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("First"), new RecordingTurnListener(), new AbortController().signal);
      await began.reached;
      began.open();
      const next = adapter.runTurn(host.createRequest("Second", null, "s-1496"), new RecordingTurnListener(), stop.signal);
      await sent.reached;
      stop.abort();
      sent.open();
      await worked.reached;
      const interrupts = query.interruptCount;
      worked.open();

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 0]), JSON.stringify([(await next).outcome, interrupts]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async failsAMessageWhoseTurnShowedSomethingAndGoesIdleWithoutAResultWhenClaudeCodeDoesNotSayWhatItTook(taskEnded: boolean): Promise<void> {
    const query = ClaudeChatTests.restarted([
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Half")], "claude-opus-5"),
      SdkMessages.sessionState("s-1496", "idle")
    ], "2.1.205", true, taskEnded);

    const { result, listener } = await ClaudeChatTests.answerAfterRestart(query);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.claudeNoResult, ["Half"]]), JSON.stringify([result.outcome, result.error, listener.texts]));
  }

  @TestMethod
  public async endsAStoppedMessageWhenClaudeCodeNeverSaysWhetherItReadIt(): Promise<void> {
    const query = ClaudeChatTests.restarted([SdkMessages.success("s-1496", String.empty), SdkMessages.sessionState("s-1496", "idle")]);
    query.settingsGate = new GateStep();
    const stop = new AbortController();

    const { result, listener, interrupts } = await ClaudeChatTests.answerAfterRestart(query, async () => {
      await Wait.until(() => query.settingsCount === 1, "Claude Code wasn't asked whether it read the message.");
      stop.abort();
    }, stop.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, 0, 0]), JSON.stringify([result.outcome, listener.wakes.length, interrupts]));
  }

  @TestMethod
  public async notesOnceThatClaudeCodeAnsweredInItsOwnTurnWhenItGoesIdleAgainWhileTheNoteIsBeingSaved(): Promise<void> {
    const noted = new GateStep();
    const ended = new GateStep();
    const query = ClaudeChatTests.restarted([
      SdkMessages.sessionState("s-1496", "idle"),
      noted,
      SdkMessages.sessionState("s-1496", "running"),
      { ...SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Its own")], "claude-opus-5"),
        user_message_uuid: "99999999-9999-9999-9999-999999999999" },
      new MessageStateStep("started"),
      SdkMessages.sessionState("s-1496", "idle"),
      ended
    ], "2.1.205", true, false);
    const note = Promise.withResolvers<void>();
    const listener = new RecordingTurnListener();
    listener.heldDetail = note.promise;
    listener.heldDetailText = Resources.claudeAnsweredInOwnTurn;

    const { result } = await ClaudeChatTests.answerAfterRestart(query, async () => {
      await listener.textAsync(Resources.claudeAnsweredInOwnTurn);
      noted.open();
      await ended.reached;
      note.resolve();
      ended.open();
    }, undefined, listener);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, [Resources.claudeAnsweredInOwnTurn], 1]), JSON.stringify([result.outcome, listener.texts, listener.wakes.length]));
  }

  @TestMethod
  @TestData(true, Resources.claudeStampingVersion)
  @TestData(false, Resources.claudeStampingVersion)
  @TestData(true, "2.1.205")
  @TestData(false, "2.1.205")
  public async sendsNothingForAHeldMessageStoppedWhileItsTurnIsBeingPrepared(answers: boolean, version: string): Promise<void> {
    const answer = Promise.withResolvers<void>();
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const began = new GateStep();
    const first = SdkMessages.success("s-1496", "First answer");
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1496", "none", "high", [], version),
      version === Resources.claudeStampingVersion ? new StampedStep(first) : first,
      SdkMessages.sessionState("s-1496", "running"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Its own")], "claude-opus-5"),
      began,
      SdkMessages.sessionState("s-1496", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const second = new RecordingTurnListener();
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("First"), new RecordingTurnListener(), new AbortController().signal);
      await began.reached;
      const next = adapter.runTurn(host.createRequest("Second", null, "s-1496"), second, stop.signal);
      await Wait.until(() => second.starts.length === 1, "The second message did not reach the chat.");
      const apply = query.applyFlagSettings.bind(query);
      let earlier = 0;
      query.applyFlagSettings = settings => {
        earlier = query.interruptCount;
        stop.abort();
        return answers ? apply(settings) : answer.promise;
      };
      began.open();

      const stopped = await next;
      const interrupts = query.interruptCount - earlier;
      const isEnded = query.options?.abortController?.signal.aborted;
      if (!answers)
        answer.reject(new Error("The process ended."));
      const third = new FakeClaudeQuery([
        new WaitForInputStep(),
        SdkMessages.init("s-1496", "none", "high", [], Resources.claudeStampingVersion),
        new StampedStep(SdkMessages.success("s-1496", "Third answer")),
        new WaitForCloseStep()
      ]);
      host.factory.next = third;
      const after = answers ? null : await adapter.runTurn(host.createRequest("Third", null, "s-1496"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, 1, !answers, answers ? null : TurnOutcome.Completed, 0, 0]),
        JSON.stringify([stopped.outcome, query.inputs.length, isEnded, after?.outcome ?? null, second.details.length, interrupts]));
    }
    finally {
      answer.resolve();
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async sendsNothingForAMessageStoppedBeforeOrAsItsReplyStartsAndAnswersTheNextInTheSameChat(isEarly: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1529", "none", "high", [], Resources.claudeStampingVersion),
      new StampedStep(SdkMessages.success("s-1529", "First answer")),
      SdkMessages.sessionState("s-1529", "idle"),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-1529", "Third answer")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const stop = new AbortController();
    const second = new RecordingTurnListener();
    const onStarted = second.onStartedAsync.bind(second);
    second.onStartedAsync = start => {
      stop.abort();
      return onStarted(start);
    };

    try {
      await adapter.runTurn(host.createRequest("First"), new RecordingTurnListener(), new AbortController().signal);
      if (isEarly)
        stop.abort();
      const stopped = await adapter.runTurn(host.createRequest("Second", null, "s-1529"), second, stop.signal);
      const sent = query.inputs.length;
      const third = await adapter.runTurn(host.createRequest("Third", null, "s-1529"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, isEarly ? 0 : 1, 1, 0, TurnOutcome.Completed, 2]),
        JSON.stringify([stopped.outcome, second.starts.length, sent, query.interruptCount, third.outcome, query.inputs.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async interruptsANewClaudeCodeOnceForAReplyStoppedAsItStartsAndThenClosesItsSession(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1217", "none", "high", [], Resources.claudeStampingVersion),
      new MessageStateStep("started"),
      new WaitForInterruptStep(),
      new StampedStep(SdkMessages.success("s-1217", "Stopped")),
      SdkMessages.sessionState("s-1217", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const stop = new AbortController();
    const listener = new RecordingTurnListener();
    const onStarted = listener.onStartedAsync.bind(listener);
    listener.onStartedAsync = start => {
      stop.abort();
      return onStarted(start);
    };

    try {
      const result = await adapter.runTurn(host.createRequest("Edit it"), listener, stop.signal);
      const state = [result.outcome, query.interruptCount, query.options?.abortController?.signal.aborted];
      await adapter.closeSessions(["s-1217"]);
      await Wait.until(() => query.closeCount === 1, "The stopped reply's query was not closed.");

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 1, false]), JSON.stringify(state));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async closesEachKeptClaudeCodeNowAndTheBusyOneAfterItsTurnForAnUpdate(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const idle = new FakeClaudeQuery([SdkMessages.init("s-1112", "none", null, []), SdkMessages.success("s-1112", "Done"), new WaitForCloseStep()]);
    const busy = new FakeClaudeQuery([SdkMessages.init("s-1113", "none", null, []), gate, SdkMessages.success("s-1113", "Done"), new WaitForCloseStep()]);
    host.factory.next = idle;
    host.factory.queued.push(busy);
    const listener = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      const running = adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
      await Wait.until(() => listener.starts.length === 1, "The busy turn did not start.");

      await adapter.retireProgramsAsync(false);
      const whileBusy = [idle.closeCount, busy.closeCount];
      gate.open();
      const result = await running;
      await Wait.until(() => busy.closeCount === 1, "The busy query was not closed after its turn.");

      Assert.areEqual(JSON.stringify([[1, 0], TurnOutcome.Completed]), JSON.stringify([whileBusy, result.outcome]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false, "win32")
  @TestData(true, "darwin")
  @TestData(true, "linux")
  public async keepsTheCommandsOfAChatThroughAnUpdateAndStartsTheNewVersionOnceTheyEnded(replacesFiles: boolean, platform: string): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, null, undefined, platform);
    const old = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-2272", "none", null, []),
      SdkMessages.taskStarted("s-2272", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-2272", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-2272", "Still up")),
      new WaitForInputStep(),
      SdkMessages.taskNotification("s-2272", "server", "completed", host.directory.resolve("missing.output")),
      new StampedStep(SdkMessages.success("s-2272", "Ended")),
      new WaitForCloseStep()
    ]);
    const updated = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-2272", "none", null, []),
      new StampedStep(SdkMessages.success("s-2272", "New version")), new WaitForCloseStep()]);
    host.factory.next = old;
    host.factory.queued.push(updated);
    const listener = new RecordingTurnListener();
    const send = (text: string, resume: string | null = "s-2272"): Promise<TurnResult> =>
      adapter.runTurn(host.createRequest(text, null, resume), listener, new AbortController().signal);

    try {
      await send("Start", null);
      await adapter.retireProgramsAsync(replacesFiles);
      await send("Is it up?");
      Assert.areEqual(JSON.stringify([0, 2, 0]), JSON.stringify([old.closeCount, old.inputs.length, listener.taskEnds.length]));

      await send("Stop it");
      await Wait.until(() => old.closeCount === 1, "The old version was not closed once its command had ended.");
      await send("Next");

      Assert.areEqual(JSON.stringify([3, 1, 2]), JSON.stringify([old.inputs.length, updated.inputs.length, host.factory.queries.length]));
      Assert.areEqual("null", listener.taskEnds.map(t => String(t.reason)).join("|"));
      Assert.areEqual(0, listener.details.filter(t => t.kind === DetailKind.Note).length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async namesWhyAChatThatNoTurnMayTakeEndedWithItsCommands(isUpdate: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, null, undefined, "win32");
    const old = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-2273", "none", null, []),
      SdkMessages.taskStarted("s-2273", "server", undefined, true, "npm start"), new StampedStep(SdkMessages.success("s-2273", "Started")), new WaitForCloseStep()]);
    const fresh = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-2273", "none", null, []),
      new StampedStep(SdkMessages.success("s-2273", "Fresh")), new WaitForCloseStep()]);
    host.factory.next = old;
    host.factory.queued.push(fresh);
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      if (isUpdate)
        await adapter.retireProgramsAsync(true);
      await adapter.closeSessions(["s-2273"]);
      const whileRunning = old.closeCount;
      await adapter.runTurn(host.createRequest("Next", null, "s-2273"), second, new AbortController().signal);

      const causes = [isUpdate ? Resources.claudeUpdateCause : Resources.claudeClosedCause];
      Assert.areEqual(JSON.stringify([0, 1, 1]), JSON.stringify([whileRunning, old.closeCount, fresh.inputs.length]));
      Assert.areEqual(Resources.formatClaudeChatEndedForChange(causes), second.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
      Assert.areEqual(Resources.formatClaudeStartedAgain(causes), first.taskEnds.map(t => t.reason).join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public marksATurnItDoesNotHoldAsInterrupted(): void {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    const listener = new RecordingTurnListener();
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1));

    chat.interrupt(turn);

    Assert.isTrue(turn.isInterrupted);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async endsAMessageStoppedWhileAnOpenClaudeCodeAppliesItsSettings(answers: boolean): Promise<void> {
    const answer = Promise.withResolvers<void>();
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1496", "none", "high", [], Resources.claudeStampingVersion),
      new StampedStep(SdkMessages.success("s-1496", "First answer")),
      SdkMessages.sessionState("s-1496", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("First"), new RecordingTurnListener(), new AbortController().signal);
      const asked = Promise.withResolvers<void>();
      query.applyFlagSettings = () => {
        asked.resolve();
        return answer.promise;
      };
      const next = adapter.runTurn(host.createRequest("Second", null, "s-1496"), new RecordingTurnListener(), stop.signal);
      await asked.promise;
      stop.abort();
      if (answers)
        answer.resolve();

      const stopped = await next;
      const isEnded = query.options?.abortController?.signal.aborted;
      const third = new FakeClaudeQuery([
        new WaitForInputStep(),
        SdkMessages.init("s-1496", "none", "high", [], Resources.claudeStampingVersion),
        new StampedStep(SdkMessages.success("s-1496", "Third answer")),
        new WaitForCloseStep()
      ]);
      host.factory.next = third;
      const after = answers ? null : await adapter.runTurn(host.createRequest("Third", null, "s-1496"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, 1, !answers, answers ? null : TurnOutcome.Completed]),
        JSON.stringify([stopped.outcome, query.inputs.length, isEnded, after?.outcome ?? null]));
    }
    finally {
      answer.resolve();
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async failsAMessageAnEmptyTurnAlreadyRunningWhenItCameEndsWhenClaudeCodeDoesNotSayWhatItTook(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const began = new GateStep();
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.sessionState("s-1496", "running"),
      SdkMessages.init("s-1496", "none", "high", [], "2.1.205"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("First answer")], "claude-opus-5"),
      SdkMessages.success("s-1496", "First answer"),
      SdkMessages.sessionState("s-1496", "idle"),
      SdkMessages.sessionState("s-1496", "running"),
      began,
      new WaitForInputStep(),
      SdkMessages.success("s-1496", String.empty),
      new WaitForCloseStep()
    ]);

    try {
      await adapter.runTurn(host.createRequest("First"), new RecordingTurnListener(), new AbortController().signal);
      await began.reached;
      began.open();
      const result = await adapter.runTurn(host.createRequest("Second", null, "s-1496"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.claudeMessageUnclear]), JSON.stringify([result.outcome, result.error]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async leavesTheNextReplyOpenWhenTheLastOnesNoteIsSavedAfterItsResult(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const result = new GateStep();
    const answer = new GateStep();
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.sessionState("s-1496", "running"),
      SdkMessages.init("s-1496", "none", "high", [], "2.1.205"),
      SdkMessages.sessionState("s-1496", "idle"),
      result,
      SdkMessages.success("s-1496", "Late"),
      new WaitForInputStep(),
      answer,
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The answer")], "claude-opus-5"),
      SdkMessages.success("s-1496", "The answer"),
      new WaitForCloseStep()
    ]);
    const note = Promise.withResolvers<void>();
    const first = new RecordingTurnListener();
    first.heldDetail = note.promise;
    first.heldDetailText = Resources.claudeAnsweredInOwnTurn;
    const second = new RecordingTurnListener();

    try {
      const ending = adapter.runTurn(host.createRequest("First"), first, new AbortController().signal);
      await first.textAsync(Resources.claudeAnsweredInOwnTurn);
      result.open();
      const ended = await ending;
      const next = adapter.runTurn(host.createRequest("Second", null, "s-1496"), second, new AbortController().signal);
      await answer.reached;
      note.resolve();
      await note.promise;
      answer.open();

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, ["The answer"]]), JSON.stringify([ended.outcome, (await next).outcome, second.texts]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsTheWaitingReplyWithTheResultThatNamesNoTurnFromAClaudeCodeOlderThanTheFirstThatNamesThem(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      new MessageStateStep("started"),
      SdkMessages.init("s-950", "none", null, [], "2.1.245"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Done.")], "claude-opus-5"),
      SdkMessages.success("s-950", "Done."),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    try {
      const result = await adapter.runTurn(host.createRequest("Finish it."), listener, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, ["Done."], 0]), JSON.stringify([result.outcome, listener.texts, listener.wakes.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsNoWakeForTheCompactionSummaryClaudeCodeSendsBeforeAReplysFirstFrame(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-531", "none", null, []),
      new StampedStep(SdkMessages.success("s-531", "First")),
      new WaitForInputStep(),
      ...ClaudeCompactionRecording.atReplyStart,
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("First"), first, new AbortController().signal);
      const result = await adapter.runTurn(host.createRequest("Second", null, "s-531"), second, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(0, first.wakes.length + second.wakes.length);
      Assert.areEqual(JSON.stringify(["Claude Code compacted its context.", "eight. It is the number of bits in a byte."]), JSON.stringify(second.texts));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async endsAWakeClaudeCodeRanNoTurnForOnceTheWaitingReplysFirstFrameComesAndKeepsThatReplyWhenItsNoteFails(noteFails: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const other = { ...SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Other")], "claude-opus-5"),
      user_message_uuid: "99999999-9999-9999-9999-999999999999" };
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-533", "none", null, []),
      new StampedStep(SdkMessages.success("s-533", "First")),
      new WaitForInputStep(),
      other,
      new StampedStep(SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Second")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-533", "Second")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const woken = new RecordingTurnListener();
    woken.refusedDetail = noteFails ? Resources.claudeWakeRanNoTurn : null;
    const second = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});
    const wake = second.wakeTurn.follow(woken, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("First"), first, new AbortController().signal);
      const result = await adapter.runTurn(host.createRequest("Second", null, "s-533"), second, new AbortController().signal);
      const ended = await wake;

      Assert.areEqual(1, second.wakes.length);
      Assert.areEqual(JSON.stringify(noteFails ? ["Other"] : ["Other", Resources.claudeWakeRanNoTurn]), JSON.stringify(woken.texts));
      Assert.areEqual(noteFails ? TurnOutcome.Failed : TurnOutcome.Completed, ended.outcome);
      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("Second", second.texts.join("|"));
      const logged = noteFails ? [Resources.formatClaudeWakeNoteFailed("s-533", "The listener refused the detail.")] : [];
      Assert.areEqual(JSON.stringify(logged), JSON.stringify(log.lines));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsAWakeClaudeCodeLeavesUnfinishedWhenItGoesIdleAndThenSendsTheMessageItHeld(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-534", "none", null, []),
      new StampedStep(SdkMessages.success("s-534", "First")),
      SdkMessages.sessionState("s-534", "running"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Checking")], "claude-opus-5"),
      gate,
      SdkMessages.sessionState("s-534", "idle"),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Second")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-534", "Second")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const woken = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const wake = first.wakeTurn.follow(woken, new AbortController().signal);
    const second = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("First"), first, new AbortController().signal);
      await Wait.until(() => woken.texts.includes("Checking"), "The wake did not take its frame.");
      const next = adapter.runTurn(host.createRequest("Second", null, "s-534"), second, new AbortController().signal);
      await Wait.until(() => second.starts.length === 1, "The second listener did not see a turn start.");
      const held = query.inputs.length;
      gate.open();
      const ended = await wake;
      const result = await next;

      Assert.areEqual(1, held);
      Assert.areEqual(TurnOutcome.Completed, ended.outcome);
      Assert.areEqual(JSON.stringify(["Checking", Resources.claudeWakeWentIdle]), JSON.stringify(woken.texts));
      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("Second", second.texts.join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsAWakeStoppedWhileClaudeCodeReportsItIdleAtOnceAsInterrupted(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-535", "none", null, []),
      new StampedStep(SdkMessages.success("s-535", "First")),
      SdkMessages.sessionState("s-535", "idle"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Checking")], "claude-opus-5"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const woken = new RecordingTurnListener();
    const stop = new AbortController();
    first.wakeTurn = new WakeTurn({});
    const wake = first.wakeTurn.follow(woken, stop.signal);

    try {
      await adapter.runTurn(host.createRequest("First"), first, new AbortController().signal);
      await Wait.until(() => woken.texts.includes("Checking"), "The wake did not take its frame.");
      stop.abort();
      const ended = await wake;

      Assert.areEqual(TurnOutcome.Interrupted, ended.outcome);
      Assert.areEqual(0, query.interruptCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async interruptsAStoppedIdleCompactionWakeClaudeCodeRunsThoughItLastReportedIdleBeforeTheCompactionWent(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-537", "none", null, []),
      new StampedStep(SdkMessages.cached("s-537", "Done", 4000, 0)),
      SdkMessages.sessionState("s-537", "idle"),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Compacting")], "claude-opus-5")),
      new WaitForInterruptStep(),
      new StampedStep(SdkMessages.failure("s-537", "error_during_execution", ["Interrupted"])),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const woken = new RecordingTurnListener();
    const stop = new AbortController();
    first.wakeTurn = new WakeTurn({});
    const wake = first.wakeTurn.follow(woken, stop.signal);

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      host.idleTimer.advance(Resources.idleCompactionDelay);
      await Wait.until(() => woken.texts.includes("Compacting"), "The compaction wake did not take its frame.");
      stop.abort();
      const ended = await wake;

      Assert.areEqual(TurnOutcome.Interrupted, ended.outcome);
      Assert.areEqual(1, query.interruptCount);
      Assert.areEqual(1, first.wakes.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async endsAnIdleCompactionWakeClaudeCodeHasNotStartedAtTheWakeGraceOrAtOnceWhenStoppedAndDropsItsLateFrames(stopped: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-536", "none", null, []),
      new StampedStep(SdkMessages.cached("s-536", "Done", 4000, 0)),
      new WaitForInputStep(),
      gate,
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Compacting")], "claude-opus-5"),
      SdkMessages.success("s-536", "Compacted"),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const woken = new RecordingTurnListener();
    const stop = new AbortController();
    first.wakeTurn = new WakeTurn({});
    const wake = first.wakeTurn.follow(woken, stop.signal);

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      host.idleTimer.advance(Resources.idleCompactionDelay);
      await Wait.until(() => query.inputs.length === 2, "The compaction was not sent.");
      if (stopped)
        stop.abort();
      else
        host.idleTimer.advance(host.timings.wakeGrace);
      const ended = await wake;
      gate.open();
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the wake.");

      Assert.areEqual(stopped ? TurnOutcome.Interrupted : TurnOutcome.Completed, ended.outcome);
      Assert.areEqual(JSON.stringify(stopped ? [] : [Resources.claudeWakeUnanswered]), JSON.stringify(woken.texts));
      Assert.areEqual(1, first.wakes.length);
      Assert.areEqual(1, query.interruptCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async deniesTheToolsOfATurnClaudeStartsItselfWhenNoWakeReplyTakesIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "npm start" });
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-6", "none", null, []),
      SdkMessages.backgroundTasks("s-6", [["agent", false]]),
      SdkMessages.taskStarted("s-6", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Started")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-6", "Started")),
      SdkMessages.taskNotification("s-6", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.status("s-6"),
      ask,
      SdkMessages.success("s-6", "Restarted"),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Second")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-6", "Second")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The first listener did not see a task end.");
      const next = await adapter.runTurn(host.createRequest("Next", null, "s-6"), second, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, next.outcome);
      Assert.areEqual(1, first.wakes.length);
      Assert.areEqual("deny", ask.result?.behavior);
      Assert.areEqual(0, first.asks.length + second.asks.length);
      Assert.isTrue(first.texts.includes("Started"));
      Assert.isFalse(first.texts.includes("The server stopped"));
      Assert.areEqual("Second", second.texts.join("|"));
      Assert.areEqual(1, host.factory.queries.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async interruptsATurnClaudeStartsItselfWhenNoWakeReplyTakesItAndFollowsNoTaskItStarts(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-6", "none", null, []),
      SdkMessages.taskStarted("s-6", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Started")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-6", "Started")),
      SdkMessages.taskNotification("s-6", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Restarting the server")], "claude-opus-5"),
      SdkMessages.taskStarted("s-6", "again", undefined, true, "npm start again"),
      new WaitForInterruptStep(),
      SdkMessages.success("s-6", "Interrupted"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      await Wait.until(() => query.interruptCount === 1, "The query was not interrupted.");

      Assert.areEqual(1, first.wakes.length);
      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(first.taskStarts.map(t => t.taskId)));
      Assert.isFalse(first.texts.includes("Restarting the server"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async failsAWakeReplyWhoseQueryFailsAndStartsNoneForFramesOutsideATurn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-10", "none", null, []),
      SdkMessages.taskStarted("s-10", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-10", "Started")),
      SdkMessages.toolProgress("s-10", "tool-1"),
      SdkMessages.taskStarted("s-10", "watcher", undefined, true, "npm run watch"),
      gate,
      { ...SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("Woke")], "claude-opus-5"),
        user_message_uuid: "55555555-5555-5555-5555-555555555555" },
      SdkMessages.status("s-10"),
      SdkMessages.user(undefined, [SdkMessages.toolResult("tool-1", "ok")]),
      new FailureStep(new Error("Claude stopped"))
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      await Wait.until(() => first.taskStarts.length === 2, "The first listener did not see 2 task starts.");

      Assert.areEqual(0, first.wakes.length);

      gate.open();
      const result = await woken;

      Assert.areEqual(TurnOutcome.Failed, result.outcome);
      Assert.isTrue(result.error?.includes("Claude stopped") ?? false);
      Assert.areEqual(JSON.stringify([[null, null]]), JSON.stringify(first.wakes.map(t => [t.taskId, t.command])));
      Assert.isTrue(reply.texts.includes("Woke"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsAWakeReplyWhoseListenerFailsToTakeItsLastTextWhenTheQueryFails(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-63", "none", null, []),
      new StampedStep(SdkMessages.success("s-63", "Started")),
      SdkMessages.textDelta("s-63", "33333333-3333-3333-3333-333333333333", 0, "Restarting"),
      new FailureStep(new Error("Claude stopped"))
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.onDetailAsync = detail => {
      reply.details.push(detail);
      return Promise.reject(new Error("The text wasn't kept"));
    };
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      const result = await woken;

      Assert.areEqual(TurnOutcome.Failed, result.outcome);
      Assert.isTrue(result.error?.includes("Claude stopped") ?? false, result.error ?? String.empty);
      Assert.areEqual(1, first.wakes.length);
      Assert.areEqual("Restarting", reply.texts.join("|"));
      Assert.isTrue(log.lines.includes(Resources.formatClaudeChatCloseFailed("s-63", "The text wasn't kept")), JSON.stringify(log.lines));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async interruptsAWakeReplyItsFollowerStopsWhenTheQueryRefusesItsSenderToken(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-11", "none", null, []),
      SdkMessages.taskStarted("s-11", "tests", undefined, true, "npm test"),
      SdkMessages.success("s-11", "Started"),
      SdkMessages.taskNotification("s-11", "tests", "failed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Fixing")], "claude-opus-5"),
      new WaitForInterruptStep(),
      SdkMessages.failure("s-11", "error_during_execution", ["Interrupted"]),
      new WaitForCloseStep()
    ]);
    query.flagSettingsFailure = new Error("not in streaming mode");
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const follower = new AbortController();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, follower.signal);

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => reply.texts.includes("Fixing"), "The reply listener did not see 'Fixing'.");
      follower.abort();
      const result = await woken;

      Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
      Assert.areEqual(1, query.interruptCount);
      Assert.areEqual(0, query.flagSettings.length);
      Assert.areEqual(DetailKind.Note, reply.details[0]?.kind);
      Assert.areEqual(Resources.formatClaudeSenderRefused("not in streaming mode"), reply.details[0]?.text);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async runsAWakeClaudeStartsAheadOfAPushedTurnWithItsApprovalsAndGivesTheTurnBackItsTokenAndTasks(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "cat test.log" });
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-13", "none", null, []),
      SdkMessages.taskStarted("s-13", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-13", "Started")),
      SdkMessages.sessionState("s-13", "idle"),
      new WaitForInputStep(),
      SdkMessages.taskNotification("s-13", "tests", "failed", host.directory.resolve("missing.output")),
      SdkMessages.sessionState("s-13", "running"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Reading the log")], "claude-opus-5"),
      ask,
      SdkMessages.success("s-13", "Read"),
      new StampedStep(SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("Checked")], "claude-opus-5")),
      SdkMessages.taskStarted("s-13", "watch", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-13", "Checked")),
      SdkMessages.sessionState("s-13", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.defaultDecision = "allow";
    second.wakeTurn = new WakeTurn({ [ProtocolResources.senderTokenVariable]: "wake-token" });
    const woken = second.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(ClaudeChatTests.request(host, "Test", null, "token-one"), first, new AbortController().signal);
      const next = await adapter.runTurn(ClaudeChatTests.request(host, "Check the logs", "s-13", "token-two"), second, new AbortController().signal);
      const result = await woken;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(TurnOutcome.Completed, next.outcome);
      Assert.areEqual("allow", ask.result?.behavior);
      Assert.areEqual(1, reply.asks.length);
      Assert.areEqual(0, second.asks.length);
      Assert.areEqual("Reading the log", reply.texts.join("|"));
      Assert.areEqual("Checked", second.texts.join("|"));
      Assert.areEqual(JSON.stringify(["token-two", "wake-token", "token-two"]),
        JSON.stringify(query.flagSettings.map(t => t.env?.[ProtocolResources.senderTokenVariable])));
      Assert.areEqual(JSON.stringify(["watch"]), JSON.stringify(second.taskStarts.map(t => t.taskId)));
      Assert.areEqual(0, reply.taskStarts.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async holdsATurnSentDuringAWakeUntilTheWakeEndsAndNotesItsRefusedToken(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-15", "none", null, []),
      SdkMessages.taskStarted("s-15", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-15", "Started")),
      SdkMessages.taskNotification("s-15", "tests", "failed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Fixing")], "claude-opus-5"),
      gate,
      SdkMessages.success("s-15", "Fixed"),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("Checked")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-15", "Checked")),
      new WaitForCloseStep()
    ]);
    query.flagSettingsFailure = new Error("not in streaming mode");
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({ [ProtocolResources.senderTokenVariable]: "wake-token" });
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(ClaudeChatTests.request(host, "Test", null, "token-one"), first, new AbortController().signal);
      await Wait.until(() => reply.texts.includes("Fixing"), "The reply listener did not see 'Fixing'.");
      const next = adapter.runTurn(ClaudeChatTests.request(host, "Check the logs", "s-15", "token-two"), second, new AbortController().signal);
      await Wait.until(() => second.starts.length === 1, "The second listener did not see a turn start.");

      Assert.areEqual(1, query.inputs.length);

      gate.open();
      const result = await woken;
      const checked = await next;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(TurnOutcome.Completed, checked.outcome);
      Assert.areEqual(1, host.factory.queries.length);
      Assert.areEqual(JSON.stringify([Resources.formatClaudeSenderRefused("not in streaming mode"), "Fixing"]), JSON.stringify(reply.texts));
      Assert.areEqual(JSON.stringify([Resources.formatClaudeSenderRefused("not in streaming mode"), "Checked"]), JSON.stringify(second.texts));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async asksWhetherAHeldMessageMayGoRightBeforeItGoes(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-15", "none", null, []),
      SdkMessages.taskStarted("s-15", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-15", "Started")),
      SdkMessages.taskNotification("s-15", "tests", "failed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Fixing")], "claude-opus-5"),
      gate,
      SdkMessages.success("s-15", "Fixed"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);
    const plain = host.createRequest("Check the logs", null, "s-15");
    let asked = 0;

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => reply.texts.includes("Fixing"), "The reply listener did not see 'Fixing'.");
      const next = Assert.throwsAsync(() => adapter.runTurn(new TurnRequest(null, plain.workingDirectory, plain.prompt, plain.requested, "s-15", [], null, null,
        {}, false, null, [], null, undefined, undefined, null, false, null, false, null, [], null, true, undefined, undefined, null, false, false, () => {
          asked += 1;
          return asked === 1 ? Promise.resolve() : Promise.reject(new Error("It may no longer go."));
        }), second, new AbortController().signal), Error);
      await Wait.until(() => second.starts.length === 1, "The second listener did not see a turn start.");
      gate.open();
      await woken;

      Assert.areEqual("It may no longer go. 2 1", `${(await next).message} ${asked} ${query.inputs.length}`);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsATurnStoppedWhileItWaitsForAWakeWithoutSendingIt(): Promise<void> {
    await ClaudeChatTests.stopDuringAWake(false);
  }

  @TestMethod
  public async endsATurnStoppedBeforeItReachesAChatThatRunsAWakeWithoutSendingIt(): Promise<void> {
    await ClaudeChatTests.stopDuringAWake(true);
  }

  @TestMethod
  public async endsASentTurnClaudeCodeAnswersInsideItsOwnTurnOnceItGoesIdle(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-19", "none", null, []),
      SdkMessages.taskStarted("s-19", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-19", "Started")),
      SdkMessages.sessionState("s-19", "idle"),
      SdkMessages.taskNotification("s-19", "tests", "completed", host.directory.resolve("missing.output")),
      new WaitForInputStep(),
      SdkMessages.sessionState("s-19", "running"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The tests pass, and the logs are clean")], "claude-opus-5"),
      SdkMessages.success("s-19", "Answered"),
      SdkMessages.sessionState("s-19", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});
    const woken = second.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The first listener did not see a task end.");
      const next = await adapter.runTurn(host.createRequest("Check the logs", null, "s-19"), second, new AbortController().signal);
      const result = await woken;

      Assert.areEqual(TurnOutcome.Completed, next.outcome);
      Assert.areEqual(JSON.stringify([Resources.claudeAnsweredInOwnTurn]), JSON.stringify(second.texts));
      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("The tests pass, and the logs are clean", reply.texts.join("|"));
      Assert.areEqual(Resources.enabledValue, host.factory.lastOptions?.env?.[Resources.claudeSessionStateEventsVariable]);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async givesAMessageClaudeCodeSendsAfterItAnsweredASentTurnInsideItsOwnTurnToANewWakeNotTheEndedTurn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-19", "none", null, []),
      SdkMessages.taskStarted("s-19", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-19", "Started")),
      SdkMessages.sessionState("s-19", "idle"),
      SdkMessages.taskNotification("s-19", "tests", "completed", host.directory.resolve("missing.output")),
      new WaitForInputStep(),
      SdkMessages.sessionState("s-19", "running"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The tests pass")], "claude-opus-5"),
      SdkMessages.success("s-19", "Answered"),
      SdkMessages.sessionState("s-19", "idle"),
      SdkMessages.sessionState("s-19", "running"),
      SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("One more thing")], "claude-opus-5"),
      SdkMessages.success("s-19", "Late"),
      SdkMessages.sessionState("s-19", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const late = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});
    reply.wakeTurn = new WakeTurn({});
    const woken = second.wakeTurn.follow(reply, new AbortController().signal);
    const wokenLate = reply.wakeTurn.follow(late, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The first listener did not see a task end.");
      const next = await adapter.runTurn(host.createRequest("Check the logs", null, "s-19"), second, new AbortController().signal);
      await woken;
      const result = await wokenLate;

      Assert.areEqual(TurnOutcome.Completed, next.outcome);
      Assert.areEqual(JSON.stringify([Resources.claudeAnsweredInOwnTurn]), JSON.stringify(second.texts));
      Assert.areEqual("The tests pass", reply.texts.join("|"));
      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("One more thing", late.texts.join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsATurnStoppedWhileClaudeCodeAnswersItInsideItsOwnTurnInterruptedOnceItGoesIdleAndLeavesTheWakeReplyRunning(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-22", "none", null, []),
      SdkMessages.taskStarted("s-22", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-22", "Started")),
      SdkMessages.sessionState("s-22", "idle"),
      SdkMessages.taskNotification("s-22", "tests", "completed", host.directory.resolve("missing.output")),
      new WaitForInputStep(),
      SdkMessages.sessionState("s-22", "running"),
      SdkMessages.assistant("66666666-6666-6666-6666-666666666666", [SdkMessages.text("The tests pass")], "claude-opus-5"),
      gate,
      SdkMessages.assistant("77777777-7777-7777-7777-777777777777", [SdkMessages.text("and the logs are clean")], "claude-opus-5"),
      SdkMessages.success("s-22", "Answered"),
      SdkMessages.sessionState("s-22", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});
    const woken = second.wakeTurn.follow(reply, new AbortController().signal);
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The first listener did not see a task end.");
      const next = adapter.runTurn(host.createRequest("Check the logs", null, "s-22"), second, stop.signal);
      await Wait.until(() => reply.texts.includes("The tests pass"), "The reply listener did not see 'The tests pass'.");
      stop.abort();

      Assert.areEqual(0, query.interruptCount);

      gate.open();
      const result = await woken;
      const stopped = await next;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("The tests pass|and the logs are clean", reply.texts.join("|"));
      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome);
      Assert.isNull(stopped.error);
      Assert.areEqual(JSON.stringify([Resources.claudeAnsweredInOwnTurn]), JSON.stringify(second.texts));
      Assert.areEqual(0, query.interruptCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsATurnStoppedAfterClaudeCodeAnsweredItInsideItsOwnTurnInterruptedOnceItGoesIdle(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-23", "none", null, []),
      SdkMessages.taskStarted("s-23", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-23", "Started")),
      SdkMessages.sessionState("s-23", "idle"),
      SdkMessages.taskNotification("s-23", "tests", "completed", host.directory.resolve("missing.output")),
      new WaitForInputStep(),
      SdkMessages.sessionState("s-23", "running"),
      SdkMessages.assistant("88888888-8888-8888-8888-888888888888", [SdkMessages.text("The tests pass, and the logs are clean")], "claude-opus-5"),
      SdkMessages.success("s-23", "Answered"),
      gate,
      SdkMessages.sessionState("s-23", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});
    const woken = second.wakeTurn.follow(reply, new AbortController().signal);
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The first listener did not see a task end.");
      const next = adapter.runTurn(host.createRequest("Check the logs", null, "s-23"), second, stop.signal);
      const result = await woken;
      stop.abort();
      gate.open();
      const stopped = await next;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome);
      Assert.areEqual(JSON.stringify([Resources.claudeAnsweredInOwnTurn]), JSON.stringify(second.texts));
      Assert.areEqual(0, query.interruptCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async leavesASecondWakeRunningAfterAStopOfATurnClaudeCodeAnsweredInsideItsOwnTurnAndEndsTheTurnInterruptedOnceItGoesIdle(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-24", "none", null, []),
      SdkMessages.taskStarted("s-24", "tests", undefined, true, "npm test"),
      SdkMessages.taskStarted("s-24", "lint", undefined, true, "npm run lint"),
      new StampedStep(SdkMessages.success("s-24", "Started")),
      SdkMessages.sessionState("s-24", "idle"),
      SdkMessages.taskNotification("s-24", "tests", "completed", host.directory.resolve("missing.output")),
      new WaitForInputStep(),
      SdkMessages.sessionState("s-24", "running"),
      SdkMessages.assistant("99999999-9999-9999-9999-999999999999", [SdkMessages.text("The tests pass, and the logs are clean")], "claude-opus-5"),
      SdkMessages.success("s-24", "Answered"),
      gate,
      SdkMessages.taskNotification("s-24", "lint", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", [SdkMessages.text("The lint passes")], "claude-opus-5"),
      SdkMessages.success("s-24", "Linted"),
      SdkMessages.sessionState("s-24", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const lint = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});
    reply.wakeTurn = new WakeTurn({});
    const woken = second.wakeTurn.follow(reply, new AbortController().signal);
    const linted = reply.wakeTurn.follow(lint, new AbortController().signal);
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The first listener did not see a task end.");
      const next = adapter.runTurn(host.createRequest("Check the logs", null, "s-24"), second, stop.signal);
      const result = await woken;
      stop.abort();
      gate.open();
      const lintResult = await linted;
      const stopped = await next;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(TurnOutcome.Completed, lintResult.outcome);
      Assert.areEqual("The lint passes", lint.texts.join("|"));
      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome);
      Assert.areEqual(JSON.stringify([Resources.claudeAnsweredInOwnTurn]), JSON.stringify(second.texts));
      Assert.areEqual(0, query.interruptCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async interruptsATurnStoppedAfterAWakesResultOnlyOnceItsOwnReplyBegins(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-25", "none", null, []),
      SdkMessages.taskStarted("s-25", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-25", "Started")),
      SdkMessages.sessionState("s-25", "idle"),
      SdkMessages.taskNotification("s-25", "tests", "completed", host.directory.resolve("missing.output")),
      new WaitForInputStep(),
      SdkMessages.sessionState("s-25", "running"),
      SdkMessages.assistant("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", [SdkMessages.text("The tests pass")], "claude-opus-5"),
      SdkMessages.success("s-25", "Answered"),
      gate,
      new StampedStep(SdkMessages.assistant("cccccccc-cccc-cccc-cccc-cccccccccccc", [SdkMessages.text("Reading the logs")], "claude-opus-5")),
      new WaitForInterruptStep(),
      new StampedStep(SdkMessages.failure("s-25", "error_during_execution", ["Interrupted"])),
      SdkMessages.sessionState("s-25", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});
    const woken = second.wakeTurn.follow(reply, new AbortController().signal);
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The first listener did not see a task end.");
      const next = adapter.runTurn(host.createRequest("Check the logs", null, "s-25"), second, stop.signal);
      const result = await woken;
      stop.abort();

      Assert.areEqual(0, query.interruptCount);

      gate.open();
      const stopped = await next;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome);
      Assert.isFalse(second.texts.includes(Resources.claudeAnsweredInOwnTurn));
      Assert.areEqual(1, query.interruptCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async interruptsATurnStoppedOnceClaudeCodeRunsItAndBeforeItsFirstFrame(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-26", "none", null, []),
      SdkMessages.sessionState("s-26", "running"),
      SdkMessages.taskStarted("s-26", "server", undefined, true, "npm start"),
      new WaitForInterruptStep(),
      new StampedStep(SdkMessages.failure("s-26", "error_during_execution", ["Interrupted"])),
      SdkMessages.sessionState("s-26", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const stop = new AbortController();

    try {
      const running = adapter.runTurn(host.createRequest("Start"), listener, stop.signal);
      await Wait.until(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      stop.abort();

      Assert.areEqual(1, query.interruptCount);

      const result = await running;

      Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
      Assert.isFalse(listener.texts.includes(Resources.claudeAnsweredInOwnTurn));
      Assert.areEqual(1, query.interruptCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsASentTurnClaudeCodeFoldsIntoATurnItStartedBeforeTheSendOnceItGoesIdle(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-21", "none", null, []),
      SdkMessages.taskStarted("s-21", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-21", "Started")),
      SdkMessages.sessionState("s-21", "idle"),
      SdkMessages.taskNotification("s-21", "tests", "completed", host.directory.resolve("missing.output")),
      SdkMessages.sessionState("s-21", "running"),
      new WaitForInputStep(),
      SdkMessages.assistant("55555555-5555-5555-5555-555555555555", [SdkMessages.text("The tests pass, and the logs are clean")], "claude-opus-5"),
      SdkMessages.success("s-21", "Answered"),
      SdkMessages.sessionState("s-21", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});
    const woken = second.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The first listener did not see a task end.");
      const next = await adapter.runTurn(host.createRequest("Check the logs", null, "s-21"), second, new AbortController().signal);
      const result = await woken;

      Assert.areEqual(TurnOutcome.Completed, next.outcome);
      Assert.areEqual(JSON.stringify([Resources.claudeAnsweredInOwnTurn]), JSON.stringify(second.texts));
      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("The tests pass, and the logs are clean", reply.texts.join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsASentTurnRunningThroughTheIdleOfTheTurnBeforeIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-20", "none", null, []),
      SdkMessages.taskStarted("s-20", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-20", "Started")),
      new WaitForInputStep(),
      SdkMessages.sessionState("s-20", "idle"),
      SdkMessages.sessionState("s-20", "running"),
      new StampedStep(SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("Second")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-20", "Second")),
      SdkMessages.sessionState("s-20", "idle"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const second = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      const next = await adapter.runTurn(host.createRequest("Next", null, "s-20"), second, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, next.outcome);
      Assert.areEqual("Second", second.texts.join("|"));
      Assert.areEqual(0, second.wakes.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsAPushedTurnOnlyOnceItsReplyBeginsWhileAWakeRunsAheadOfIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-14", "none", null, []),
      SdkMessages.taskStarted("s-14", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-14", "Started")),
      new WaitForInputStep(),
      SdkMessages.taskNotification("s-14", "tests", "failed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Reading the log")], "claude-opus-5"),
      gate,
      SdkMessages.success("s-14", "Read"),
      new StampedStep(SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("Checking")], "claude-opus-5")),
      new WaitForInterruptStep(),
      new StampedStep(SdkMessages.failure("s-14", "error_during_execution", ["Interrupted"])),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});
    const woken = second.wakeTurn.follow(reply, new AbortController().signal);
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("Test"), new RecordingTurnListener(), new AbortController().signal);
      const next = adapter.runTurn(host.createRequest("Check the logs", null, "s-14"), second, stop.signal);
      await Wait.until(() => reply.texts.includes("Reading the log"), "The reply listener did not see 'Reading the log'.");
      stop.abort();

      Assert.areEqual(0, query.interruptCount);

      gate.open();
      const result = await woken;
      const stopped = await next;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome);
      Assert.areEqual(1, query.interruptCount);
      Assert.areEqual("Checking", second.texts[0]);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsTheChatOpenWhenAFrameThatNamesNoTurnComesAfterTwoTurnsWentIdleWithoutAResultAndTakesItForATurnOfClaudeCodesOwn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-220", "none", null, []),
      SdkMessages.sessionState("s-220", "running"),
      new StampedStep(SdkMessages.assistant("22022022-0220-2202-2022-022022022022", [SdkMessages.text("First")], "claude-opus-5")),
      SdkMessages.sessionState("s-220", "idle"),
      new WaitForInputStep(),
      SdkMessages.sessionState("s-220", "running"),
      SdkMessages.sessionState("s-220", "idle"),
      SdkMessages.assistant("22022022-0220-2202-2022-022022022023", [SdkMessages.text("Late")], "claude-opus-5"),
      SdkMessages.success("s-220", "Late"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("First"), first, new AbortController().signal);
      const next = await adapter.runTurn(host.createRequest("Second", null, "s-220"), second, new AbortController().signal);
      await Wait.until(() => second.wakes.length === 1, "The late frame opened no turn of its own.");

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, ["First"], [Resources.claudeAnsweredInOwnTurn], 0, 1]),
        JSON.stringify([next.outcome, first.texts, second.texts, query.closeCount, host.factory.queries.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async preparesNoTurnBeforeAQueryIsAttached(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);

    Assert.isFalse(await chat.prepare({}, new RecordingTurnListener()));
  }

  @TestMethod
  public async renewsItsTokenWithEveryServerTheQueryHas(): Promise<void> {
    const tokens = new SessionTokens();
    const endpoint = new RecordingMcpEndpoint(tokens, "turn");
    const old = endpoint.issueKept();
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, t => t.revokeToken(endpoint), ClaudeChatTests.unrefreshed, undefined, undefined, undefined, old);
    const query = new FakeClaudeQuery([]);
    const docs: McpServerConfig = { type: "http", url: "https://docs.example/mcp" };
    chat.attach(query, "acceptEdits");
    await chat.setServersAsync(query, { docs, teamrun: { type: "http", url: endpoint.url, headers: { Authorization: `Bearer ${old}` } } });

    const isRenewed = await chat.renewAsync(ClaudeChatTests.toolsOf(endpoint), new AbortController().signal);

    const renewed = endpoint.lastIssued;
    const held = [endpoint.isLive(old), endpoint.isLive(renewed)];
    const isAdopted = chat.adopts(ClaudeChatTests.toolsOf(endpoint));
    chat.close();
    Assert.areEqual(JSON.stringify([true, false, true, true, false]), JSON.stringify([isRenewed, ...held, isAdopted, endpoint.isLive(renewed)]));
    Assert.areEqual(JSON.stringify({ docs, teamrun: { type: "http", url: endpoint.url, headers: { Authorization: `Bearer ${renewed}` },
      timeout: Resources.claudeToolTimeout } }), JSON.stringify(query.servers.at(-1)));
  }

  @TestMethod
  @TestData("refused")
  @TestData("failed")
  @TestData("unanswered")
  @TestData("closed")
  @TestData("stopped")
  public async keepsItsTokenWhenClaudeCodeDoesNotTakeANewOne(how: string): Promise<void> {
    const timer = new ManualTimer();
    const log = new RecordingLog();
    const tokens = new SessionTokens();
    const endpoint = new RecordingMcpEndpoint(tokens, "turn");
    const old = endpoint.issueKept();
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed, undefined, undefined, undefined, old, log, 100, null, timer);
    const query = new FakeClaudeQuery([]);
    query.serversErrors = { teamrun: "Connection refused." };
    query.serversFailure = how === "failed" ? new Error("The servers weren't set.") : null;
    query.serversHang = how !== "refused";
    chat.attach(query, "acceptEdits");
    const stop = new AbortController();

    const renewing = chat.renewAsync(ClaudeChatTests.toolsOf(endpoint), stop.signal);
    if (how === "unanswered")
      timer.advance(100);
    if (how === "closed")
      chat.giveUpUnsent();
    if (how === "stopped")
      stop.abort();
    const isRenewed = await renewing;

    const reasons = new Map([["refused", "Connection refused."], ["failed", "The servers weren't set."],
      ["unanswered", Resources.formatClaudeServersTimedOut(100)]]);
    const reason = reasons.get(how);
    Assert.areEqual(JSON.stringify([false, true, false, 0]),
      JSON.stringify([isRenewed, endpoint.isLive(old), endpoint.isLive(endpoint.lastIssued), timer.pending]));
    Assert.areEqual(JSON.stringify(Object.isUndefined(reason) ? [] : [Resources.formatClaudeServerNotSet("teamrun", reason)]), JSON.stringify(log.lines));
  }

  @TestMethod
  public async renewsNoTokenBeforeAQueryIsAttachedOrWithoutOneOrForToolsWithoutAnEndpoint(): Promise<void> {
    const endpoint = new RecordingMcpEndpoint(new SessionTokens(), "turn");
    const unattached = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed, undefined, undefined, undefined, endpoint.issueKept());
    const tokenless = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    const unserved = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed, undefined, undefined, undefined, endpoint.issueKept());
    tokenless.attach(new FakeClaudeQuery([]), "acceptEdits");
    unserved.attach(new FakeClaudeQuery([]), "acceptEdits");
    const signal = new AbortController().signal;

    const renewed = [await unattached.renewAsync(ClaudeChatTests.toolsOf(endpoint), signal),
      await tokenless.renewAsync(ClaudeChatTests.toolsOf(endpoint), signal),
      await unserved.renewAsync(ClaudeChatTests.toolsOf(null), signal)];
    tokenless.revokeToken(endpoint);

    Assert.areEqual("false,false,false", renewed.join(","));
    Assert.areEqual(2, endpoint.issued.length);
  }

  @TestMethod
  public async deniesAToolCallNoTurnOwnsOnceItHasWaitedTheToolGateLimitForTheWakeToBeDecided(): Promise<void> {
    const timer = new ManualTimer();
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed, undefined, undefined, undefined, null, null, undefined, null,
      timer);
    let settled = false;
    const admitted = chat.admitsToolAsync(false, new AbortController().signal).finally(() => {
      settled = true;
    });

    timer.advance(Resources.claudeToolGateLimit - 1);
    await new Promise(resolve => setImmediate(resolve));
    const early = settled;
    timer.advance(1);

    Assert.isFalse(early);
    Assert.isFalse(await admitted);
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async stopsWaitingForTheWakeDecisionAndDeniesTheCallWhenClaudeCodeCancelsTheToolHook(): Promise<void> {
    const timer = new ManualTimer();
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed, undefined, undefined, undefined, null, null, undefined, null,
      timer);
    const hook = new AbortController();
    const admitted = chat.admitsToolAsync(false, hook.signal);

    hook.abort();

    Assert.isFalse(await admitted);
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async namesAModeItHasNoNameForByItsIdWhenSwitchingToItTimesOut(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed, undefined, undefined, undefined, null, null, 20);
    const query = new FakeClaudeQuery([]);
    query.permissionModeHangs.add("dontAsk");
    chat.attach(query, "acceptEdits");

    const error = await Assert.throwsAsync(() => chat.setPermissionMode("dontAsk"), TimeoutException);

    Assert.areEqual(Resources.formatClaudeModeSwitchTimedOut("dontAsk", 20), error.message);
  }

  @TestMethod
  public async refusesToRunATurnBeforeAQueryIsAttached(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    const listener = new RecordingTurnListener();

    const error = await Assert.throwsAsync(() => chat.run(new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks),
      SdkMessages.user("11111111-1111-1111-1111-111111111111", "hello"), {}, () => undefined), InvalidOperationException);

    Assert.areEqual(Resources.claudeChatNotStarted, error.message);
  }

  @TestMethod
  public async refusesToRunATurnWhoseMessageHasNoId(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    const query = new FakeClaudeQuery([]);
    chat.attach(query, "acceptEdits");
    const listener = new RecordingTurnListener();

    const error = await Assert.throwsAsync(() => chat.run(new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks),
      SdkMessages.user(undefined, "hello"), {}, () => undefined), InvalidOperationException);

    Assert.areEqual(JSON.stringify([Resources.claudeMessageWithoutId, 0]), JSON.stringify([error.message, query.inputs.length]));
  }

  @TestMethod
  public async listsNoCommandsBeforeAQueryIsAttachedAndAsksTheQueryOnceAfter(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    const query = new FakeClaudeQuery([]);
    query.commands = [{ name: "review", description: "Review", argumentHint: "" }];
    const signal = new AbortController().signal;
    const before = await chat.listedCommands(signal);
    chat.attach(query, "acceptEdits");

    Assert.areEqual(JSON.stringify([[], ["review"], ["review"], 1]),
      JSON.stringify([before, await chat.listedCommands(signal), await chat.listedCommands(signal), query.commandReads]));
  }

  @TestMethod
  public async keepsTheListTheSessionGaveWhileClaudeCodesOwnListWasStillComing(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    const query = new FakeClaudeQuery([SdkMessages.commandsChanged("s-1", [{ name: "deploy", description: "Deploy", argumentHint: "" }]),
      SdkMessages.success("s-1", "done")]);
    const pending = Promise.withResolvers<SlashCommand[]>();
    query.commandsPending = pending;
    chat.attach(query, "acceptEdits");
    const signal = new AbortController().signal;
    const listing = chat.listedCommands(signal);
    const listener = new RecordingTurnListener();
    await chat.run(new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks), SdkMessages.user("11111111-1111-1111-1111-111111111111", "hello"), {},
      () => undefined);
    pending.resolve([{ name: "review", description: "Review", argumentHint: "" }]);

    Assert.areEqual(JSON.stringify([["deploy"], ["deploy"], 1]), JSON.stringify([await listing, await chat.listedCommands(signal), query.commandReads]));
  }

  @TestMethod
  public async keepsEachCommandsAliasesWhenTheSessionsInitNamesItWithoutThem(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    const query = new FakeClaudeQuery([{ ...SdkMessages.init("s-1", "none", null, []), slash_commands: ["usage", "/deploy"] }, SdkMessages.success("s-1", "done")]);
    query.commands = [{ name: "usage", description: "Usage", argumentHint: "", aliases: ["cost", "/stats"] }, { name: "review", description: "Review", argumentHint: "" }];
    chat.attach(query, "acceptEdits");
    const signal = new AbortController().signal;
    const before = await chat.listedCommands(signal);
    const listener = new RecordingTurnListener();
    await chat.run(new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks), SdkMessages.user("11111111-1111-1111-1111-111111111111", "hello"), {},
      () => undefined);

    Assert.areEqual(JSON.stringify([["usage", "cost", "stats", "review"], ["usage", "cost", "stats", "deploy"]]),
      JSON.stringify([before, await chat.listedCommands(signal)]));
  }

  @TestMethod
  public async endsInTheModeClaudeReportsLastWhenAnOldReportIsReadAfterASwitch(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    const asked = new GateStep();
    const old = new GateStep();
    const last = new GateStep();
    const query = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), asked, SdkMessages.modeStatus("s-1", "default"), old,
      SdkMessages.modeStatus("s-1", "plan"), SdkMessages.status("s-1", null), last, SdkMessages.success("s-1", "done")]);
    chat.attach(query, "acceptEdits");
    const listener = new RecordingTurnListener();
    const running = chat.run(new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks),
      SdkMessages.user("11111111-1111-1111-1111-111111111111", "hello"), {}, () => undefined);
    const modes: (string | null)[] = [];

    await asked.reached;
    modes.push(chat.workingMode);
    await chat.returnToPlan();
    for (const gate of [asked, old, last]) {
      await gate.reached;
      modes.push(chat.workingMode);
      gate.open();
    }
    await running;

    Assert.areEqual(JSON.stringify([["acceptEdits", "plan", "default", "plan"], true]), JSON.stringify([modes, chat.isPlanning]));
  }

  @TestMethod
  @TestData("plan", true, null)
  @TestData("default", true, "Mode refused")
  @TestData("plan", false, null)
  @TestData("default", false, "Mode refused")
  public async runsOnAfterARefusedSwitchOnlyWhenNoModeClaudeReportedAllowsMore(reported: PermissionMode, hangs: boolean,
    refusal: string | null): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 20, () => undefined, ClaudeChatTests.unrefreshed);
    const query = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.modeStatus("s-1", reported), SdkMessages.success("s-1", "done")]);
    chat.attach(query, "acceptEdits");
    if (hangs) {
      query.permissionModeHangs.add("plan");
      await Assert.throwsAsync(() => chat.returnToPlan(), TimeoutException);
    }
    const listener = new RecordingTurnListener();
    await chat.run(new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks),
      SdkMessages.user("11111111-1111-1111-1111-111111111111", "hello"), {}, () => undefined);
    query.permissionModeFailures.set("acceptEdits", new Error("Mode refused"));

    const given = await chat.ensureMode("acceptEdits", listener);

    Assert.areEqual(JSON.stringify([refusal, hangs ? null : reported]), JSON.stringify([given, chat.workingMode]));
  }

  @TestMethod
  public async countsTheModeOfAPlanClaudeLeftByItselfAsUnknownUntilItIsReported(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    const query = new FakeClaudeQuery([]);
    chat.attach(query, "plan");
    query.permissionModeFailures.set("plan", new Error("Mode refused"));

    const left = await chat.leaveReturnedPlan("plan");
    const refusal = await chat.ensureMode("plan", new RecordingTurnListener());

    Assert.areEqual(JSON.stringify([null, null, "Mode refused"]), JSON.stringify([left, chat.workingMode, refusal]));
  }

  @TestMethod
  public async returnsToPlanOnlyOnceAQueryIsAttachedAndKeepsItsModeWhenClaudeRefuses(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    const query = new FakeClaudeQuery([]);
    await chat.returnToPlan();
    chat.attach(query, "acceptEdits");
    query.permissionModeFailures.set("plan", new Error("Mode refused"));

    const refused = await chat.returnToPlan().then(() => null, (error: unknown) => error instanceof Error ? error.message : null);
    const kept = chat.isPlanning;
    query.permissionModeFailures.clear();
    await chat.returnToPlan();

    Assert.areEqual(JSON.stringify(["Mode refused", false, true, ["plan"]]), JSON.stringify([refused, kept, chat.isPlanning, query.permissionModes]));
  }

  @TestMethod
  public async failsATurnThatReachesAChatWhoseQueryHasEnded(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    chat.attach(new FakeClaudeQuery([SdkMessages.init("s-12", "none", null, [])]), "acceptEdits");
    const first = new RecordingTurnListener();
    const ended = new ClaudeTurn(first, null, new DeltaStream(first, 1), null, chat.tasks);
    await chat.run(ended, SdkMessages.user("11111111-1111-1111-1111-111111111111", "First"), {}, () => undefined);
    const late = new RecordingTurnListener();
    const turn = new ClaudeTurn(late, "s-12", new DeltaStream(late, 1), null, chat.tasks);

    await chat.run(turn, SdkMessages.user("22222222-2222-2222-2222-222222222222", "Late"), {}, () => undefined);

    Assert.isTrue(chat.isClosed);
    Assert.areEqual(TurnOutcome.Failed, turn.toResult().outcome);
    Assert.isTrue(turn.toResult().error?.includes(Resources.claudeNoResult) ?? false);
    Assert.areEqual(1, late.starts.length);
  }

  @TestMethod
  public async closesAChatWhoseQueryRefusesTheInterruptWhenItStops(): Promise<void> {
    const query = new FakeClaudeQuery([new WaitForCloseStep()]);
    query.interruptFailure = new Error("Interrupt refused");
    let closed = 0;
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => { closed += 1; }, ClaudeChatTests.unrefreshed);
    chat.attach(query, "acceptEdits");

    await chat.stop();

    Assert.isTrue(chat.isClosed);
    Assert.isTrue(chat.abort.signal.aborted);
    Assert.areEqual(1, closed);
    Assert.areEqual(1, query.closeCount);
  }

  @TestMethod
  public async endsEveryTaskAndClosesAStoppedChatWhoseListenerFailsToTakeATasksEnd(): Promise<void> {
    const query = new FakeClaudeQuery([new WaitForCloseStep()]);
    const log = new RecordingLog();
    let closed = 0;
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => { closed += 1; }, ClaudeChatTests.unrefreshed, undefined, undefined, undefined, null, log);
    chat.attach(query, "acceptEdits");
    const listener = new RecordingTurnListener();
    listener.onTaskEndedAsync = end => {
      listener.taskEnds.push(end);
      return end.taskId === "server" ? Promise.reject(new Error("The task end wasn't kept")) : Promise.resolve();
    };
    await chat.tasks.handleStartedAsync(SdkMessages.taskStarted("s-60", "server", undefined, true, "npm start"), query, listener);
    await chat.tasks.handleStartedAsync(SdkMessages.taskStarted("s-60", "watcher", undefined, true, "npm run watch"), query, listener);

    await chat.stop();

    Assert.isTrue(chat.abort.signal.aborted);
    Assert.areEqual(1, closed);
    Assert.areEqual(1, query.closeCount);
    Assert.areEqual(1, query.interruptCount);
    Assert.areEqual(JSON.stringify(["server", "watcher"]), JSON.stringify(listener.taskEnds.map(t => t.taskId)));
    Assert.areEqual(JSON.stringify([Resources.formatClaudeTaskEndUnrecorded("server", "The task end wasn't kept")]), JSON.stringify(log.lines));
  }

  @TestMethod
  public async passesOnTheFailureToTakeTheLastTextOfATurnWhoseQueryEndsWithoutAResult(): Promise<void> {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed);
    chat.attach(new FakeClaudeQuery([
      SdkMessages.init("s-70", "none", null, []),
      SdkMessages.textDelta("s-70", "33333333-3333-3333-3333-333333333333", 0, "Partial")
    ]), "acceptEdits");
    const listener = new RecordingTurnListener();
    listener.onDetailAsync = detail => {
      listener.details.push(detail);
      return Promise.reject(new Error("The text wasn't kept"));
    };
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks);

    const failure = await Assert.throwsAsync(() => chat.run(turn, SdkMessages.user("11111111-1111-1111-1111-111111111111", "Hi"), {}, () => undefined), Error);

    Assert.areEqual("The text wasn't kept", failure.message);
    Assert.areEqual("Partial", listener.texts.join("|"));
    Assert.isTrue(chat.isClosed);
    Assert.isFalse(chat.isBusy);
  }

  @TestMethod
  public async settlesTheTurnOfAnEndedQueryWhoseListenerFailsToTakeASubAgentsStop(): Promise<void> {
    const log = new RecordingLog();
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, ClaudeChatTests.unrefreshed, undefined, undefined, undefined, null, log);
    chat.attach(new FakeClaudeQuery([
      SdkMessages.init("s-61", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent", { description: "Explore the parser", prompt: "Find it" })],
        "claude-opus-5")
    ]), "acceptEdits");
    const listener = new RecordingTurnListener();
    const record = listener.onDetailAsync.bind(listener);
    listener.onDetailAsync = async detail => {
      await record(detail);
      if (detail.kind === DetailKind.SubAgent && SubAgent.fromJson(detail.payload).status === SubAgentStatus.Stopped)
        throw new Error("The stop wasn't kept");
    };
    const turn = new ClaudeTurn(listener, null, new DeltaStream(listener, 1), null, chat.tasks, undefined, chat.plan, chat.subAgents);

    await chat.run(turn, SdkMessages.user("22222222-2222-2222-2222-222222222222", "Explore"), {}, () => undefined);

    Assert.isTrue(chat.isClosed);
    Assert.areEqual(TurnOutcome.Failed, turn.toResult().outcome);
    Assert.areEqual(Resources.claudeNoResult, turn.toResult().error);
    Assert.areEqual(JSON.stringify(["Running", "Stopped"]),
      JSON.stringify(listener.details.filter(t => t.kind === DetailKind.SubAgent).map(t => SubAgent.fromJson(t.payload).status)));
    Assert.areEqual(JSON.stringify([Resources.formatClaudeChatCloseFailed("s-61", "The stop wasn't kept")]), JSON.stringify(log.lines));
  }

  @TestMethod
  public async givesEachTurnOnTheOpenQueryItsOwnSenderToken(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-7", "none", null, []),
      SdkMessages.taskStarted("s-7", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-7", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-7", "Second")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const request = (prompt: string, resume: string | null, token: string): TurnRequest => new TurnRequest(null, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, [], null, null, { [ProtocolResources.senderTokenVariable]: token });

    try {
      await adapter.runTurn(request("Start", null, "token-one"), new RecordingTurnListener(), new AbortController().signal);
      const next = await adapter.runTurn(request("Next", "s-7", "token-two"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, next.outcome);
      Assert.areEqual(1, host.factory.queries.length);
      Assert.areEqual("token-one", host.factory.lastOptions?.env?.[ProtocolResources.senderTokenVariable]);
      Assert.areEqual(JSON.stringify([{ env: { [ProtocolResources.senderTokenVariable]: "token-two" } }]), JSON.stringify(query.flagSettings));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async forksTheOpenQuerysSessionOnANewQueryAtTheKeptTurn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const open = new FakeClaudeQuery([
      SdkMessages.init("s-7", "none", null, []),
      SdkMessages.taskStarted("s-7", "server", undefined, true, "npm start"),
      SdkMessages.success("s-7", "Started"),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-9", "none", null, []), SdkMessages.success("s-9", "Forked")]));
    const base = host.createRequest("Again", null, "s-7");

    try {
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      const result = await adapter.runTurn(new TurnRequest(base.provider, base.workingDirectory, base.prompt, base.requested, "s-7", [], null, null, {}, false, null,
        [], "entry-1"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("s-9", result.nativeSessionId);
      Assert.areEqual(2, host.factory.queries.length);
      Assert.areEqual(JSON.stringify(["s-7", "entry-1", true]),
        JSON.stringify([host.factory.optionsList[1]?.resume, host.factory.optionsList[1]?.resumeSessionAt, host.factory.optionsList[1]?.forkSession]));
      Assert.areEqual(0, open.closeCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async resumesTheSessionOnANewQueryWhenTheOpenOneRefusesTheNextSenderToken(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const open = new FakeClaudeQuery([
      SdkMessages.init("s-8", "none", null, []),
      SdkMessages.taskStarted("s-8", "server", undefined, true, "npm start"),
      SdkMessages.success("s-8", "Started"),
      new WaitForCloseStep()
    ]);
    open.flagSettingsFailure = new Error("not in streaming mode");
    host.factory.next = open;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-8", "none", null, []), SdkMessages.success("s-8", "Again")]));

    try {
      const started = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("Start"), started, new AbortController().signal);
      const result = await adapter.runTurn(host.createRequest("Again", null, "s-8"), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => open.closeCount === 1, "The open query was not closed.");

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(2, host.factory.queries.length);
      Assert.areEqual("s-8", host.factory.optionsList[1]?.resume);
      Assert.areEqual("server", open.stoppedTasks.join(","));
      Assert.areEqual(Resources.formatClaudeStartedAgain([Resources.claudeConnectionCause]), started.taskEnds.map(t => t.reason).join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsTheQueryOpenForTheWakeGraceAfterATaskEnds(): Promise<void> {
    using host = new ClaudeTestHost();
    const t = host.timings;
    const adapter = host.createAdapter(host.environment, host.command, new ProviderTimings(t.versionTimeout, t.signInCheckTimeout, t.initializeTimeout,
      t.requestTimeout, t.interruptTimeout, t.interruptGrace, t.stopGrace, t.killWait, t.abortGrace, t.streamInterval, t.resumeRetryDelay, 60_000));
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-9", "none", null, []),
      SdkMessages.taskStarted("s-9", "tests", undefined, true, "npm test"),
      SdkMessages.success("s-9", "Started"),
      SdkMessages.taskNotification("s-9", "tests", "completed", host.directory.resolve("missing.output")),
      gate,
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The tests passed")], "claude-opus-5"),
      SdkMessages.success("s-9", "Done"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The first listener did not see a task end.");

      Assert.areEqual(0, query.closeCount);
      Assert.areEqual(1, adapter.activeRunCount);

      gate.open();
      await woken;
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");

      Assert.areEqual("The tests passed", reply.texts.join("|"));
      Assert.areEqual(0, adapter.activeRunCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsTheOpenQueryAndResumesItsSessionOnAnotherWhenTheSettingsChange(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const open = new FakeClaudeQuery([
      SdkMessages.init("s-5", "none", null, []),
      SdkMessages.taskStarted("s-5", "server", undefined, true, "npm start"),
      SdkMessages.success("s-5", "Started"),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-5", "none", null, []), SdkMessages.success("s-5", "On opus")]));
    const first = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      const result = await adapter.runTurn(host.createRequest("Again", null, "s-5", "opus"), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => open.closeCount === 1, "The open query was not closed.");

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(2, host.factory.queries.length);
      Assert.areEqual("s-5", host.factory.optionsList[1]?.resume);
      Assert.areEqual("opus", host.factory.optionsList[1]?.model);
      Assert.areEqual("server", open.stoppedTasks.join(","));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Ended]]), JSON.stringify(first.taskEnds.map(end => [end.taskId, end.status])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsTheOpenQueryAndResumesItsSessionOnAnotherInFastModeWhenOnlyTheSpeedChanges(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([]);
    host.factory.next.models = [{ value: "opus", displayName: "Opus", description: "Fast", supportsFastMode: true }];
    const open = new FakeClaudeQuery([SdkMessages.init("s-speed", "none", null, []), SdkMessages.success("s-speed", "Standard"), new WaitForCloseStep()]);
    host.factory.queued.push(open, new FakeClaudeQuery([SdkMessages.init("s-speed", "none", null, []), SdkMessages.success("s-speed", "Fast")]));

    try {
      await adapter.listModels(null);
      const first = await adapter.runTurn(host.createRequest("Start", null, null, "opus", null, "standard"), new RecordingTurnListener(), new AbortController().signal);
      const result = await adapter.runTurn(host.createRequest("Again", null, first.nativeSessionId, "opus", null, "fast"), new RecordingTurnListener(),
        new AbortController().signal);
      await Wait.until(() => open.closeCount === 1, "The open query was not closed.");

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(3, host.factory.queries.length);
      Assert.areEqual(JSON.stringify([[null, "opus", { fastMode: false, spinnerTipsOverride: { excludeDefault: true, tips: ["TeamRun"] } }],
        ["s-speed", "opus", { fastMode: true, spinnerTipsOverride: { excludeDefault: true, tips: ["TeamRun"] } }]]),
        JSON.stringify(host.factory.optionsList.slice(1).map(t => [t.resume ?? null, t.model, t.settings])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async closesTheKeptQueriesOfTheProviderThatSignsOutAndKeepsTheOthers(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const signedOut = new FakeClaudeQuery([SdkMessages.init("s-11", "none", null, []), SdkMessages.success("s-11", "Done"), new WaitForCloseStep()]);
    const other = new FakeClaudeQuery([SdkMessages.init("s-12", "none", null, []), SdkMessages.success("s-12", "Done"), new WaitForCloseStep()]);
    host.factory.next = signedOut;
    host.factory.queued.push(other);

    try {
      await adapter.runTurn(host.createRequest("Start", provider), new RecordingTurnListener(), new AbortController().signal);
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      const before = [signedOut.closeCount, other.closeCount];
      await adapter.signOut(provider);
      await Wait.until(() => signedOut.closeCount === 1, "The signed-out provider's kept query was not closed.");

      Assert.areEqual(JSON.stringify([[0, 0], 0, 1]), JSON.stringify([before, other.closeCount, adapter.activeRunCount]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async closesTheBusyQueryOfTheProviderThatSignsOutWhenItsTurnEnds(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const gate = new GateStep();
    const busy = new FakeClaudeQuery([SdkMessages.init("s-41", "none", null, []), gate, SdkMessages.success("s-41", "Done"), new WaitForCloseStep()]);
    host.factory.next = busy;
    const listener = new RecordingTurnListener();

    try {
      const running = adapter.runTurn(host.createRequest("Start", provider), listener, new AbortController().signal);
      await Wait.until(() => listener.starts.length === 1, "The busy turn did not start.");
      await adapter.signOut(provider);
      const whileBusy = busy.closeCount;
      gate.open();
      const result = await running;
      await Wait.until(() => busy.closeCount === 1, "The busy query was not closed after its turn.");

      Assert.areEqual(JSON.stringify([0, TurnOutcome.Completed, 0]), JSON.stringify([whileBusy, result.outcome, adapter.activeRunCount]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsANewQueryForTheNextTurnOfAChatRetiredBySignOutWhileItsTaskStillRuns(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const gate = new GateStep();
    const busy = new FakeClaudeQuery([SdkMessages.init("s-42", "none", null, []), SdkMessages.taskStarted("s-42", "server", undefined, true, "npm start"), gate,
      SdkMessages.success("s-42", "Started"), new WaitForInputStep(), SdkMessages.success("s-42", "Reused"), new WaitForCloseStep()]);
    const fresh = new FakeClaudeQuery([SdkMessages.init("s-42", "none", null, []), SdkMessages.success("s-42", "Fresh"), new WaitForCloseStep()]);
    host.factory.next = busy;
    const listener = new RecordingTurnListener();

    try {
      const running = adapter.runTurn(host.createRequest("Start", provider), listener, new AbortController().signal);
      await Wait.until(() => listener.starts.length === 1, "The busy turn did not start.");
      await adapter.signOut(provider);
      gate.open();
      const first = await running;
      const keptForTask = busy.closeCount;
      host.factory.next = fresh;
      const told = new RecordingTurnListener();
      const next = await adapter.runTurn(host.createRequest("Next", provider, "s-42"), told, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 0, TurnOutcome.Completed, 1, 2]),
        JSON.stringify([first.outcome, keptForTask, next.outcome, busy.closeCount, host.factory.queries.length]));
      Assert.areEqual(JSON.stringify(["", Resources.claudeChatEndedForSignOut]),
        JSON.stringify([listener, told].map(t => t.details.filter(u => u.kind === DetailKind.Note).map(u => u.text).join("|"))));
      Assert.areEqual(Resources.formatClaudeStartedAgain([Resources.claudeSignOutCause]), listener.taskEnds.map(t => t.reason).join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async closesADeletedChatsIdleQueryNowAndItsBusyQueryWhenItsTurnEnds(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const idle = new FakeClaudeQuery([SdkMessages.init("s-31", "none", null, []), SdkMessages.success("s-31", "Done"), new WaitForCloseStep()]);
    const busy = new FakeClaudeQuery([SdkMessages.init("s-32", "none", null, []), gate, SdkMessages.success("s-32", "Done"), new WaitForCloseStep()]);
    const kept = new FakeClaudeQuery([SdkMessages.init("s-33", "none", null, []), SdkMessages.success("s-33", "Done"), new WaitForCloseStep()]);
    host.factory.next = idle;
    host.factory.queued.push(kept, busy);
    const listener = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      const running = adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
      await Wait.until(() => listener.starts.length === 1, "The busy turn did not start.");
      await adapter.closeSessions(["s-31", "s-32", "s-missing"]);
      await Wait.until(() => idle.closeCount === 1, "The idle query was not closed.");
      const whileBusy = busy.closeCount;
      gate.open();
      const result = await running;
      await Wait.until(() => busy.closeCount === 1, "The busy query was not closed after its turn.");

      Assert.areEqual(JSON.stringify([0, TurnOutcome.Completed, 0, 1]), JSON.stringify([whileBusy, result.outcome, kept.closeCount, adapter.activeRunCount]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async resumesTheOpenQuerysSessionOnAnotherWhenItsSharedServersChange(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const open = new FakeClaudeQuery([
      SdkMessages.init("s-6", "none", null, []),
      SdkMessages.taskStarted("s-6", "server", undefined, true, "npm start"),
      SdkMessages.success("s-6", "Started"),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    const searching = new FakeClaudeQuery([SdkMessages.init("s-6", "none", null, []), SdkMessages.success("s-6", "With search")]);
    host.factory.queued.push(searching);
    const search = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null);

    try {
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      const again = host.createRequest("Again", null, "s-6");
      const result = await adapter.runTurn(new TurnRequest(again.provider, again.workingDirectory, again.prompt, again.requested, "s-6", [], null, null, {}, false,
        null, [search]), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => open.closeCount === 1, "The open query was not closed.");

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(2, host.factory.queries.length);
      Assert.areEqual("s-6", host.factory.optionsList[1]?.resume);
      Assert.areEqual(JSON.stringify([["search"]]), JSON.stringify(searching.servers.map(t => Object.keys(t))));
      Assert.areEqual(JSON.stringify([]), JSON.stringify(open.servers));
    }
    finally { await adapter.shutdown(); }
  }

  private static restarted(steps: readonly FakeQueryStep[], version: string = Resources.claudeStampingVersion, staysOpen: boolean = true,
    taskEnded: boolean = true): FakeClaudeQuery {
    return new FakeClaudeQuery([
      new WaitForInputStep(),
      ...taskEnded ? [SdkMessages.taskNotification("s-1496", "tests", "stopped", "missing.output")] : [],
      SdkMessages.sessionState("s-1496", "running"),
      SdkMessages.init("s-1496", "none", "high", [], version),
      ...steps,
      ...staysOpen ? [new WaitForCloseStep()] : []
    ]);
  }

  private static taken(answer: string): readonly FakeQueryStep[] {
    return [
      new MessageStateStep("queued"),
      new MessageStateStep("started"),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text(answer)], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-1496", answer)),
      new MessageStateStep("completed"),
      SdkMessages.sessionState("s-1496", "idle")
    ];
  }

  private static async answerAfterRestart(query: FakeClaudeQuery, meanwhile: () => Promise<void> = () => Promise.resolve(),
    signal: AbortSignal = new AbortController().signal, listener: RecordingTurnListener = new RecordingTurnListener()): Promise<RestartAnswer> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = query;
    listener.wakeTurn = new WakeTurn({});
    const wake = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    try {
      const running = adapter.runTurn(host.createRequest("Carry on.", null, "s-1496"), listener, signal);
      await meanwhile();
      const result = await running;
      if (listener.wakes.length > 0)
        await wake;
      return new RestartAnswer(result, listener, query.interruptCount);
    }
    finally { await adapter.shutdown(); }
  }

  private static async answerAfterOwnTurn(order: string, check: GateStep, answer: readonly FakeQueryStep[],
    meanwhile: (query: FakeClaudeQuery) => void = () => undefined, signal: AbortSignal = new AbortController().signal): Promise<HeldAnswer> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ending = new GateStep();
    const write = new GateStep();
    const states = order.split(" ").map(t => t === "check" ? check : t === "write" ? write
      : t === "idle" || t === "running" ? SdkMessages.sessionState("s-1724", t) : new MessageStateStep(t));
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.sessionState("s-1724", "running"),
      SdkMessages.init("s-1724", "none", "high", [], "2.1.352"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Started")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-1724", "Started")),
      SdkMessages.sessionState("s-1724", "idle"),
      SdkMessages.sessionState("s-1724", "running"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("The tests pass")], "claude-opus-5"),
      ending,
      SdkMessages.success("s-1724", "The tests pass"),
      new WaitForInputStep(),
      ...states,
      ...answer
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const own = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(own, new AbortController().signal);
    second.wakeTurn = new WakeTurn({});
    void second.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    const checks: Promise<void>[] = [];
    const checkTaken: (this: ClaudeChat, ...values: unknown[]) => Promise<void> = Reflect.get(ClaudeChat.prototype, "checkTakenAsync");
    Reflect.set(ClaudeChat.prototype, "checkTakenAsync", function (this: ClaudeChat, ...values: unknown[]): Promise<void> {
      const taken = checkTaken.apply(this, values);
      checks.push(taken);
      return taken;
    });

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      await Wait.until(() => own.texts.includes("The tests pass"), "Claude Code's own turn did not get a wake reply.");
      let isPending = true;
      const running = adapter.runTurn(host.createRequest("Go on", null, "s-1724"), second, signal).finally(() => isPending = false);
      const asked = query.settingsCount;
      if (order.includes("write"))
        query.writeGate = new GateStep();
      ending.open();
      await woken;
      if (order.includes("write")) {
        await write.reached;
        Assert.areEqual("1,0", [checks.length, query.settingsCount - asked].join(), `${order}: the check before the message is written`);
        query.writeGate?.open();
        write.open();
      }
      if (order.includes("check")) {
        await check.reached;
        await Promise.all(checks);
        Assert.areEqual(checks.length, query.settingsCount - asked, `${order}: the check's question to Claude Code`);
      }
      const wasPending = isPending;
      meanwhile(query);
      check.open();
      const result = await Wait.within(running, 10_000, () => `${order}: the reply stayed open.`);
      return new HeldAnswer(result, first, second, query, query.interruptCount, wasPending);
    }
    finally {
      Reflect.set(ClaudeChat.prototype, "checkTakenAsync", checkTaken);
      query.writeGate?.open();
      write.open();
      check.open();
      await adapter.shutdown();
    }
  }

  private static async stopDuringAWake(stoppedFirst: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-18", "none", null, []),
      SdkMessages.taskStarted("s-18", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-18", "Started")),
      SdkMessages.taskNotification("s-18", "tests", "failed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Fixing")], "claude-opus-5"),
      gate,
      SdkMessages.success("s-18", "Fixed"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => reply.texts.includes("Fixing"), "The reply listener did not see 'Fixing'.");
      const onStarted = second.onStartedAsync.bind(second);
      second.onStartedAsync = start => {
        if (stoppedFirst)
          stop.abort();
        return onStarted(start);
      };
      const next = adapter.runTurn(host.createRequest("Check the logs", null, "s-18"), second, stop.signal);
      await Wait.until(() => second.starts.length === 1, "The second listener did not see a turn start.");
      stop.abort();
      const stopped = await next;

      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome);
      Assert.areEqual(1, query.inputs.length);
      Assert.areEqual(0, query.interruptCount);

      gate.open();
      const result = await woken;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(1, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async followsABackgroundSubAgentPastItsReplyDeniesWhatItAsksWithNoReplyRunningAndStopsItWhenTheQueryEnds(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "npm test" }, "toolu_b", "task-a");
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-30", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", prompt: "Find it", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskStarted("s-30", "task-a", "toolu_a", true, "Explore the parser", "local_agent"),
      new StampedStep(SdkMessages.success("s-30", "Started")),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.toolUse("toolu_b", "Bash", { command: "npm test" })], "claude-haiku-5", "toolu_a"),
      ask,
      SdkMessages.taskProgress("s-30", "task-a", 3, 1200, 4000, "Running the tests")
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.heldDecisions.push(ClaudeChatTests.closed());

    try {
      const result = await adapter.runTurn(host.createRequest("Explore"), first, new AbortController().signal);
      await Wait.until(() => first.details.some(t => t.kind === DetailKind.SubAgent && SubAgent.fromJson(t.payload).status === SubAgentStatus.Stopped), "The first listener did not see the sub-agent stop.");
      const agents = first.details.filter(t => t.kind === DetailKind.SubAgent).map(t => SubAgent.fromJson(t.payload));
      const note = first.details.find(t => t.kind === DetailKind.Note);

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(`deny|${Resources.claudeSubAgentUnasked}`, `${ask.result?.behavior}|${ask.result?.behavior === "deny" ? ask.result.message : null}`);
      Assert.areEqual("Explore the parser", first.asks.map(t => (t.payload as Record<string, unknown>)["subAgent"]).join(","));
      Assert.areEqual(`${Resources.formatClaudeSubAgentUnasked("Bash")}|11111111-1111-1111-1111-111111111111:0:toolu_b|11111111-1111-1111-1111-111111111111:0`,
        `${note?.text}|${note?.providerItemId}|${note?.parentItemId}`);
      Assert.areEqual("11111111-1111-1111-1111-111111111111:0", first.details.find(t => t.providerItemId === "22222222-2222-2222-2222-222222222222:0")?.parentItemId);
      Assert.areEqual(JSON.stringify(["Running", "Running", "Running", "Stopped"]), JSON.stringify(agents.map(t => t.status)));
      Assert.areEqual("claude-haiku-5|3|Running the tests", `${agents.at(-1)?.model}|${agents.at(-1)?.toolUses}|${agents.at(-1)?.summary}`);
      Assert.areEqual(0, first.wakes.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async asksWhatAContinuedSubAgentAsksInTheReplyThatContinuedItAfterThatReplyEnded(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "npm test" }, "toolu_b", "task-a");
    const unknown = new ToolAskStep("Bash", { command: "npm test" }, "toolu_c", "task-unknown");
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-2799", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", prompt: "Find it" })], "claude-opus-5")),
      SdkMessages.taskStarted("s-2799", "task-a", "toolu_a", false, "Explore the parser", "local_agent"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("toolu_a", "Found it")], null,
        { status: "completed", agentId: "task-a" }),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("toolu_send", "SendMessage",
        { to: "task-a", message: "Now run the tests" })], "claude-opus-5")),
      SdkMessages.taskStarted("s-2799", "task-a", "toolu_send", true, "Explore the parser", "local_agent"),
      new StampedStep(SdkMessages.success("s-2799", "Asked it for more")),
      SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.toolUse("toolu_b", "Bash", { command: "npm test" })],
        "claude-haiku-5", "toolu_a"),
      ask,
      unknown,
      SdkMessages.taskNotification("s-2799", "task-a", "completed", host.directory.resolve("missing.output")),
      new WaitForCloseStep()
    ]);
    const first = new RecordingTurnListener();
    first.defaultDecision = "allow";

    try {
      const result = await adapter.runTurn(host.createRequest("Explore"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 2, "The continued sub-agent did not end.");
      const statuses = first.details.filter(t => t.kind === DetailKind.SubAgent).map(t => SubAgent.fromJson(t.payload).status);

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("allow", ask.result?.behavior);
      Assert.areEqual(`deny|${Resources.claudeSubAgentUnasked}`,
        `${unknown.result?.behavior}|${unknown.result?.behavior === "deny" ? unknown.result.message : null}`);
      Assert.areEqual("Explore the parser", first.asks.map(t => (t.payload as Record<string, unknown>)["subAgent"]).join(","));
      Assert.areEqual("Running,Completed,Running,Running,Completed", statuses.join(","));
      Assert.areEqual("11111111-1111-1111-1111-111111111111:0",
        first.details.find(t => t.providerItemId === "44444444-4444-4444-4444-444444444444:0")?.parentItemId);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async showsAndAsksForASubAgentOfAnEarlierQueryThatIsGivenMoreWork(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "npm test" }, "toolu_b", "task-a");
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-2799", "none", null, []),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("toolu_send", "SendMessage",
        { to: "task-a", message: "Now run the tests" })], "claude-opus-5")),
      SdkMessages.taskStarted("s-2799", "task-a", "toolu_send", true, "Explore the parser", "local_agent"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("toolu_send", "Resuming agent")], null, { success: true }),
      new StampedStep(SdkMessages.success("s-2799", "Asked it for more")),
      { ...SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.toolUse("toolu_b", "Bash", { command: "npm test" })],
        "claude-haiku-5", "toolu_a"), agent_id: "task-a" },
      ask,
      { ...SdkMessages.user("55555555-5555-5555-5555-555555555555", [SdkMessages.toolResult("toolu_b", "All pass")], "toolu_a"), agent_id: "task-a" },
      SdkMessages.taskNotification("s-2799", "task-a", "completed", host.directory.resolve("missing.output")),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    listener.defaultDecision = "allow";

    try {
      const result = await adapter.runTurn(host.createRequest("Ask it for more"), listener, new AbortController().signal);
      await Wait.until(() => listener.taskEnds.length === 1, "The continued sub-agent did not end.");
      const agents = listener.details.filter(t => t.kind === DetailKind.SubAgent);
      const steps = ["44444444-4444-4444-4444-444444444444:0", "55555555-5555-5555-5555-555555555555:0"];

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("allow", ask.result?.behavior);
      Assert.areEqual("Explore the parser", listener.asks.map(t => (t.payload as Record<string, unknown>)["subAgent"]).join());
      Assert.areEqual("Running,Running,Completed", agents.map(t => SubAgent.fromJson(t.payload).status).join());
      Assert.areEqual("task-a,task-a,task-a", agents.map(t => t.providerItemId).join());
      Assert.areEqual("task-a,task-a", steps.map(t => listener.details.find(d => d.providerItemId === t)?.parentItemId).join());
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async dropsTheWakeOfATaskWhoseEndIsStillBeingSavedWhenItsChatCloses(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const saving = new GateStep();
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-1340", "none", null, []),
      SdkMessages.taskStarted("s-1340", "server", undefined, true, "npm start"),
      SdkMessages.success("s-1340", "Started"),
      SdkMessages.taskNotification("s-1340", "server", "completed", host.directory.resolve("missing.output")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.onTaskEndedAsync = () => saving.opened;
    try {
      await adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
      await Wait.until(() => listener.owedTasks.length === 1, "The task's end did not arrive.");

      const stopping = adapter.shutdown();
      await Wait.until(() => query.closeCount === 1, "The chat did not close.");
      const before = listener.droppedTasks.length;
      saving.open();
      await stopping;
      await Wait.until(() => listener.droppedTasks.length === 1, "The task's wake was not dropped.");

      Assert.areEqual(JSON.stringify([["server"], 0, ["server"], 0, 0]),
        JSON.stringify([listener.owedTasks, before, listener.droppedTasks, listener.wakes.length, host.idleTimer.pending]));
    }
    finally {
      saving.open();
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async asksWhatABackgroundSubAgentAsksAfterItsReplyEndedInThatReplyWhileItStillTakesApprovals(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "npm test" }, "toolu_b", "task-a");
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-31", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", prompt: "Find it", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskStarted("s-31", "task-a", "toolu_a", true, "Explore the parser", "local_agent"),
      new StampedStep(SdkMessages.success("s-31", "Started")),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.toolUse("toolu_b", "Bash", { command: "npm test" })], "claude-haiku-5", "toolu_a"),
      ask
    ]);
    const first = new RecordingTurnListener();
    first.defaultDecision = "allow";

    try {
      const result = await adapter.runTurn(host.createRequest("Explore"), first, new AbortController().signal);
      await Wait.until(() => !Object.isNull(ask.result), "The question got no result.");

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("allow", ask.result?.behavior);
      Assert.areEqual("Explore the parser", first.asks.map(t => (t.payload as Record<string, unknown>)["subAgent"]).join(","));
      Assert.isFalse(first.details.some(t => t.kind === DetailKind.Note && t.providerItemId?.endsWith(":toolu_b") === true));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async asksWhatABackgroundSubAgentAsksThroughItsReplyThenThroughTheReplyRunningAndMarksADenialInItsOwnResult(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const early = new ToolAskStep("Read", { file_path: "parser.ts" }, "toolu_r", "task-a");
    const ask = new ToolAskStep("Bash", { command: "npm test" }, "toolu_b", "task-a");
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-32", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", prompt: "Find it", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskStarted("s-32", "task-a", "toolu_a", true, "Explore the parser", "local_agent"),
      SdkMessages.taskStarted("s-32", "server", undefined, true, "npm start"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.toolUse("toolu_r", "Read", { file_path: "parser.ts" })], "claude-haiku-5", "toolu_a"),
      early,
      new StampedStep(SdkMessages.success("s-32", "Started")),
      SdkMessages.taskNotification("s-32", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.toolUse("toolu_b", "Bash", { command: "npm test" })], "claude-haiku-5", "toolu_a"),
      ask,
      SdkMessages.user("55555555-5555-5555-5555-555555555555", [SdkMessages.toolResult("toolu_b", Resources.claudeDenied, true)], "toolu_a"),
      SdkMessages.success("s-32", "Restarted"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.heldDecisions.push(Promise.resolve("allow"), ClaudeChatTests.closed());
    const reply = new RecordingTurnListener();
    reply.defaultDecision = "deny";
    first.wakeTurn = new WakeTurn({ [ProtocolResources.senderTokenVariable]: "wake-token" });
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Explore"), first, new AbortController().signal);
      await woken;
      const results = (listener: RecordingTurnListener) => listener.details.map(t => JSON.stringify(t.payload)).filter(t => t.startsWith("{\"toolUseId\":\"toolu_b\""));

      Assert.areEqual(`deny|${Resources.claudeDenied}`, `${ask.result?.behavior}|${ask.result?.behavior === "deny" ? ask.result.message : null}`);
      Assert.areEqual("allow", early.result?.behavior);
      Assert.areEqual(JSON.stringify(["Explore the parser", "Explore the parser"]), JSON.stringify(first.asks.map(t => (t.payload as Record<string, unknown>)["subAgent"])));
      Assert.areEqual(1, reply.asks.length);
      Assert.areEqual("Explore the parser", (reply.asks[0]?.payload as Record<string, unknown> | undefined)?.["subAgent"]);
      Assert.areEqual("{\"toolUseId\":\"toolu_b\",\"isError\":true,\"denied\":true}", results(first).join(","));
      Assert.areEqual(0, results(reply).length);
      Assert.isFalse([...first.details, ...reply.details].some(t => t.kind === DetailKind.Note && t.providerItemId?.endsWith(":toolu_b") === true));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async asksASubAgentsWaitingRequestAgainThroughTheReplyRunningWhenItsOwnReplyClosesFirst(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "npm test" }, "toolu_b", "task-a", true);
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-33", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", prompt: "Find it", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskStarted("s-33", "task-a", "toolu_a", true, "Explore the parser", "local_agent"),
      SdkMessages.taskStarted("s-33", "server", undefined, true, "npm start"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.toolUse("toolu_b", "Bash", { command: "npm test" })], "claude-haiku-5", "toolu_a"),
      ask,
      new StampedStep(SdkMessages.success("s-33", "Started")),
      SdkMessages.taskNotification("s-33", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      gate,
      SdkMessages.success("s-33", "Restarted"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const held = Promise.withResolvers<string>();
    first.heldDecision = held.promise;
    const reply = new RecordingTurnListener();
    reply.defaultDecision = "allow";
    first.wakeTurn = new WakeTurn({ [ProtocolResources.senderTokenVariable]: "wake-token" });
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Explore"), first, new AbortController().signal);
      await Wait.until(() => reply.texts.includes("The server stopped"), "The reply listener did not see 'The server stopped'.");
      held.reject(ClaudeChatTests.closedRun());
      await ask.answered;
      gate.open();
      await woken;

      Assert.areEqual("allow", ask.result?.behavior);
      Assert.areEqual(JSON.stringify([["Explore the parser"], ["Explore the parser"]]),
        JSON.stringify([first, reply].map(t => t.asks.map(u => (u.payload as Record<string, unknown>)["subAgent"]))));
      Assert.isFalse(first.details.some(t => t.kind === DetailKind.Note && t.providerItemId?.endsWith(":toolu_b") === true));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async deniesASubAgentsWaitingRequestWithARowNoteWhenItsReplyClosesFirstAndNoReplyRuns(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "npm test" }, "toolu_b", "task-a", true);
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-34", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", prompt: "Find it", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskStarted("s-34", "task-a", "toolu_a", true, "Explore the parser", "local_agent"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.toolUse("toolu_b", "Bash", { command: "npm test" })], "claude-haiku-5", "toolu_a"),
      ask,
      new StampedStep(SdkMessages.success("s-34", "Started")),
      gate
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const held = Promise.withResolvers<string>();
    first.heldDecision = held.promise;

    try {
      const result = await adapter.runTurn(host.createRequest("Explore"), first, new AbortController().signal);
      held.reject(ClaudeChatTests.closedRun());
      await ask.answered;
      const note = first.details.find(t => t.kind === DetailKind.Note);
      gate.open();

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(`deny|${Resources.claudeSubAgentUnasked}`, `${ask.result?.behavior}|${ask.result?.behavior === "deny" ? ask.result.message : null}`);
      Assert.areEqual(1, first.asks.length);
      Assert.areEqual(`${Resources.formatClaudeSubAgentUnasked("Bash")}|11111111-1111-1111-1111-111111111111:0:toolu_b|11111111-1111-1111-1111-111111111111:0`,
        `${note?.text}|${note?.providerItemId}|${note?.parentItemId}`);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async deniesASubAgentsRequestWithARowNoteWhenStopClosesItsReplyBeforeItsResult(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "npm test" }, "toolu_b", "task-a", true);
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-36", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", prompt: "Find it", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskStarted("s-36", "task-a", "toolu_a", true, "Explore the parser", "local_agent"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.toolUse("toolu_b", "Bash", { command: "npm test" })], "claude-haiku-5", "toolu_a"),
      ask,
      gate,
      new StampedStep(SdkMessages.success("s-36", "Started"))
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const held = Promise.withResolvers<string>();
    first.heldDecision = held.promise;

    try {
      const running = adapter.runTurn(host.createRequest("Explore"), first, new AbortController().signal);
      await Wait.until(() => first.asks.length === 1, "The first listener did not see a question.");
      held.reject(ClaudeChatTests.closedRun());
      await ask.answered;
      const note = first.details.find(t => t.kind === DetailKind.Note);
      gate.open();
      await running;

      Assert.areEqual(`deny|${Resources.claudeSubAgentUnasked}`, `${ask.result?.behavior}|${ask.result?.behavior === "deny" ? ask.result.message : null}`);
      Assert.areEqual(1, first.asks.length);
      Assert.areEqual("11111111-1111-1111-1111-111111111111:0:toolu_b", note?.providerItemId);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async deniesASubAgentsRequestWithARowNoteWhenTheReplyItWasAskedAgainInClosesToo(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ask = new ToolAskStep("Bash", { command: "npm test" }, "toolu_b", "task-a", true);
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-37", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", prompt: "Find it", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskStarted("s-37", "task-a", "toolu_a", true, "Explore the parser", "local_agent"),
      SdkMessages.taskStarted("s-37", "server", undefined, true, "npm start"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.toolUse("toolu_b", "Bash", { command: "npm test" })], "claude-haiku-5", "toolu_a"),
      ask,
      new StampedStep(SdkMessages.success("s-37", "Started")),
      SdkMessages.taskNotification("s-37", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      gate,
      SdkMessages.success("s-37", "Restarted"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const held = Promise.withResolvers<string>();
    first.heldDecision = held.promise;
    const reply = new RecordingTurnListener();
    reply.decisionFailure = ClaudeChatTests.closedRun();
    first.wakeTurn = new WakeTurn({ [ProtocolResources.senderTokenVariable]: "wake-token" });
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Explore"), first, new AbortController().signal);
      await Wait.until(() => reply.texts.includes("The server stopped"), "The reply listener did not see 'The server stopped'.");
      held.reject(ClaudeChatTests.closedRun());
      await ask.answered;
      gate.open();
      await woken;

      Assert.areEqual(`deny|${Resources.claudeSubAgentUnasked}`, `${ask.result?.behavior}|${ask.result?.behavior === "deny" ? ask.result.message : null}`);
      Assert.areEqual("1|1", `${first.asks.length}|${reply.asks.length}`);
      Assert.isTrue(first.details.some(t => t.kind === DetailKind.Note && t.providerItemId === "11111111-1111-1111-1111-111111111111:0:toolu_b"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async passesOnTheRejectionOfTheMainAgentsOwnRequestAndOfASubAgentsRequestThatTheSdkWithdrewOrNoClosedReplyRejected(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const own = new ToolAskStep("Write", { file_path: "a.ts" }, "toolu_w", undefined, true);
    const withdrawn = new ToolAskStep("Bash", { command: "npm test" }, "toolu_b", "task-a", true);
    const failed = new ToolAskStep("Bash", { command: "npm run build" }, "toolu_c", "task-a", true);
    const thrown = new ToolAskStep("Bash", { command: "npm start" }, "toolu_d", "task-a", true);
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-35", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", prompt: "Find it", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskStarted("s-35", "task-a", "toolu_a", true, "Explore the parser", "local_agent"),
      own,
      withdrawn,
      failed,
      thrown,
      gate,
      new StampedStep(SdkMessages.success("s-35", "Done"))
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const holds = [0, 1, 2, 3].map(() => Promise.withResolvers<string>());
    first.heldDecisions.push(...holds.map(t => t.promise));

    try {
      const running = adapter.runTurn(host.createRequest("Explore"), first, new AbortController().signal);
      await Wait.until(() => first.asks.length === 4, "The first listener did not see 4 questions.");
      withdrawn.controller.abort();
      const failures = new Map<string, unknown>([["a.ts", ClaudeChatTests.closedRun()], ["npm test", ClaudeChatTests.closedRun()],
        ["npm run build", new Error("The payload could not be read.")], ["npm start", { reason: "refused" }]]);
      first.asks.forEach((t, i) => {
        const input = (t.payload as Record<string, Record<string, unknown>>)["input"];
        holds[i]!.reject(failures.get(String(input?.["file_path"] ?? input?.["command"])));
      });
      const outcomes = await Promise.allSettled([own.answered, withdrawn.answered, failed.answered, thrown.answered]);
      gate.open();
      await running;

      Assert.areEqual("rejected|rejected|rejected|rejected", outcomes.map(t => t.status).join("|"));
      Assert.areEqual(4, first.asks.length);
      Assert.isFalse(first.details.some(t => t.kind === DetailKind.Note));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async wakesWithTheSubAgentThatEndedAfterItsReplyAndKeepsItsLaterFramesWithItsOwnTurn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-31", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("toolu_a", "Agent",
        { description: "Explore the parser", prompt: "Find it" })], "claude-opus-5")),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("toolu_a", "Launched")], null, { status: "async_launched", agentId: "agent-a" }),
      new StampedStep(SdkMessages.success("s-31", "Started")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("toolu_b", "Grep", { pattern: "parse" })], "claude-haiku-5", "toolu_a"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("toolu_b", "parser.ts")], "toolu_a"),
      SdkMessages.taskNotification("s-31", "agent-a", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("55555555-5555-5555-5555-555555555555", [SdkMessages.text("The explore finished")], "claude-opus-5"),
      SdkMessages.success("s-31", "Finished"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({ [ProtocolResources.senderTokenVariable]: "wake-token" });
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Explore"), first, new AbortController().signal);
      await woken;
      const agents = first.details.filter(t => t.kind === DetailKind.SubAgent).map(t => SubAgent.fromJson(t.payload));

      Assert.areEqual(JSON.stringify([["agent-a", "Explore the parser"]]), JSON.stringify(first.wakes.map(t => [t.taskId, t.command])));
      Assert.areEqual(JSON.stringify(["33333333-3333-3333-3333-333333333333:0", "44444444-4444-4444-4444-444444444444:0"]),
        JSON.stringify(first.details.filter(t => t.parentItemId === "11111111-1111-1111-1111-111111111111:0").map(t => t.providerItemId)));
      Assert.areEqual("Completed|true|Task completed", `${agents.at(-1)?.status}|${agents.at(-1)?.isBackground}|${agents.at(-1)?.summary}`);
      Assert.areEqual("The explore finished", reply.texts.join("|"));
      Assert.isFalse(reply.details.some(t => t.parentItemId !== null));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsTheWorkAndClosesAChatHeldOnlyByItWhenItIsSilentForTheSilenceLimit(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-40", "none", null, []),
      SdkMessages.taskStarted("s-40", "server", undefined, true, "npm start"),
      SdkMessages.success("s-40", "Started"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
      await Wait.until(() => LimitWaits.are(host.idleTimer, [host.timings.silenceLimit]), "The held chat did not start its silence limit.");
      host.idleTimer.advance(host.timings.silenceLimit - 1);
      const held = [query.closeCount, query.stoppedTasks.length, listener.taskEnds.length, adapter.activeRunCount];
      host.idleTimer.advance(1);
      await Wait.until(() => query.closeCount === 1, "The silent chat was not closed.");

      Assert.areEqual(14_400_000, host.timings.silenceLimit);
      Assert.areEqual(JSON.stringify([0, 0, 0, 1]), JSON.stringify(held));
      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(query.stoppedTasks));
      Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Ended]]), JSON.stringify(listener.taskEnds.map(t => [t.taskId, t.status])));
      Assert.areEqual(0, adapter.activeRunCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsAChatHeldByItsWorkOpenWhileTheWorkReportsWithinTheSilenceLimit(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-41", "none", null, []),
      SdkMessages.taskStarted("s-41", "server", undefined, true, "npm start"),
      SdkMessages.success("s-41", "Started"),
      gate,
      SdkMessages.taskProgress("s-41", "server", 1, 10, 100),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;

    try {
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => host.idleTimer.begun === 1, "The held chat did not start its silence limit.");
      host.idleTimer.advance(host.timings.silenceLimit - 1);
      gate.open();
      await Wait.until(() => host.idleTimer.begun === 3, "The work's report did not start the silence limit again.");
      host.idleTimer.advance(host.timings.silenceLimit - 1);
      const reported = [query.closeCount, host.idleTimer.pending];
      host.idleTimer.advance(1);
      await Wait.until(() => query.closeCount === 1, "The chat was not closed once its work fell silent.");

      Assert.areEqual(JSON.stringify([0, 1]), JSON.stringify(reported));
      Assert.areEqual(JSON.stringify(["server"]), JSON.stringify(query.stoppedTasks));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsTheSilenceLimitAgainAfterATurnOnTheHeldChat(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-42", "none", null, []),
      SdkMessages.taskStarted("s-42", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-42", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-42", "Second")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;

    try {
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => LimitWaits.are(host.idleTimer, [host.timings.silenceLimit]), "The held chat did not start its silence limit.");
      host.idleTimer.advance(host.timings.silenceLimit - 1);
      const next = await adapter.runTurn(host.createRequest("Next", null, "s-42"), new RecordingTurnListener(), new AbortController().signal);
      host.idleTimer.advance(1);
      const after = [query.closeCount, host.idleTimer.pending, host.factory.queries.length];
      host.idleTimer.advance(host.timings.silenceLimit - 1);
      await Wait.until(() => query.closeCount === 1, "The chat was not closed once its work fell silent after the turn.");

      Assert.areEqual(TurnOutcome.Completed, next.outcome);
      Assert.areEqual(JSON.stringify([0, 1, 1]), JSON.stringify(after));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsAnIdleChatOpenForTheIdleLimitForItsNextTurnAndResumesTheSessionOnANewQueryOnceItCloses(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-44", "none", null, []),
      new StampedStep(SdkMessages.success("s-44", "First")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-44", "Second")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-44", "none", null, []), SdkMessages.success("s-44", "Third")]));

    try {
      await adapter.runTurn(host.createRequest("First"), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => LimitWaits.are(host.idleTimer, [host.timings.idleLimit]), "The idle chat did not start its idle limit.");
      host.idleTimer.advance(host.timings.idleLimit - 1);
      const second = await adapter.runTurn(host.createRequest("Second", null, "s-44"), new RecordingTurnListener(), new AbortController().signal);
      const kept = [query.closeCount, host.factory.queries.length];
      await Wait.until(() => LimitWaits.are(host.idleTimer, [host.timings.idleLimit]), "The chat did not start its idle limit again after its turn.");
      host.idleTimer.advance(host.timings.idleLimit - 1);
      const before = query.closeCount;
      host.idleTimer.advance(1);
      await Wait.until(() => query.closeCount === 1, "The idle chat was not closed.");
      const third = await adapter.runTurn(host.createRequest("Third", null, "s-44"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(1_800_000, host.timings.idleLimit);
      Assert.areEqual(JSON.stringify([0, 1, 0]), JSON.stringify([...kept, before]));
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify([second.outcome, third.outcome]));
      Assert.areEqual(JSON.stringify([undefined, "s-44"]), JSON.stringify(host.factory.optionsList.map(t => t.resume)));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsNoWakeTurnForATaskThatEndsWhileTheChatIsStoppingForOtherSettings(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-216", "none", null, []),
      SdkMessages.taskStarted("s-216", "server", undefined, true, "npm start"),
      SdkMessages.success("s-216", "Started"),
      new WaitForStopStep(),
      SdkMessages.taskNotification("s-216", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("21621621-6216-2162-1621-621621621621", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-216", "Noted"),
      new WaitForCloseStep()
    ]);
    query.stopTaskGate = new GateStep();
    host.factory.next = query;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-216", "none", null, []), SdkMessages.success("s-216", "Again")]));
    const first = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
      const result = await adapter.runTurn(host.createRequest("Again", null, "s-216", "sonnet"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(JSON.stringify(["server", 1, 0, 1, first.owedTasks]),
        JSON.stringify([query.stoppedTasks.join(","), query.closeCount, first.wakes.length, first.droppedWakes, first.droppedTasks]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsAWakeTheListenerGivesOnlyOnceTheChatHasBegunStoppingWithoutStartingIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-held-wake", "none", null, []),
      SdkMessages.taskStarted("s-held-wake", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Started")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-held-wake", "Started")),
      SdkMessages.taskNotification("s-held-wake", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-held-wake", "Noted"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const held = Promise.withResolvers<WakeTurn | null>();
    first.heldWake = held.promise;
    const wake = new WakeTurn({});
    const woken = wake.follow(reply, new AbortController().signal);

    await adapter.runTurn(host.createRequest("Start"), first, new AbortController().signal);
    await Wait.until(() => first.wakes.length === 1, "The chat did not ask for a wake.");
    const stopping = adapter.shutdown();
    await Wait.until(() => query.interruptCount === 1, "The chat did not begin stopping.");
    held.resolve(wake);
    const result = await woken;
    await stopping;

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, 0, [], 1]), JSON.stringify([result.outcome, reply.starts.length, reply.texts, query.closeCount]));
  }

  @TestMethod
  public async resumesTheSessionOnANewQueryOnceAChatClosingForSilenceHasClosed(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const stopping = new GateStep();
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-43", "none", null, []),
      SdkMessages.taskStarted("s-43", "server", undefined, true, "npm start"),
      SdkMessages.success("s-43", "Started"),
      new WaitForCloseStep()
    ]);
    query.stopTaskGate = stopping;
    host.factory.next = query;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-43", "none", null, []), SdkMessages.success("s-43", "Again")]));
    const listener = new RecordingTurnListener();

    try {
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => LimitWaits.are(host.idleTimer, [host.timings.silenceLimit]), "The held chat did not start its silence limit.");
      host.idleTimer.advance(host.timings.silenceLimit);
      await Wait.until(() => query.stoppedTasks.length === 1, "The silent chat did not stop its work.");
      const again = adapter.runTurn(host.createRequest("Again", null, "s-43"), listener, new AbortController().signal);
      await Wait.until(() => listener.starts.length === 1, "The next turn did not start.");
      const closedFirst = query.closeCount;
      stopping.open();
      const result = await again;

      Assert.areEqual(1, closedFirst);
      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("s-43", result.nativeSessionId);
      Assert.areEqual(JSON.stringify([undefined, "s-43"]), JSON.stringify(host.factory.optionsList.map(t => t.resume)));
      Assert.isFalse(listener.details.some(t => t.payload === Resources.resumeNotePayload));
    }
    finally {
      stopping.open();
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAMessageToAnOpenChatStoppedWhileTheKeyringHoldsTheStoredKeysAndSendsNothing(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keys = new NamedApiKeys();
    const adapter = ClaudeChatTests.keyedAdapter(host, data, keys);
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-1", "none", null, []), new StampedStep(SdkMessages.success("s-1", "Done")),
      new WaitForInputStep(), new WaitForCloseStep()]);
    host.factory.next = query;
    const held = new HeldSecretWait();
    const listener = new RecordingTurnListener();
    listener.secretWait = held.wait;

    try {
      await adapter.runTurn(host.createRequest("Look"), new RecordingTurnListener(), new AbortController().signal);
      keys.holding = new GateStep();
      const running = adapter.runTurn(host.createRequest("Again", null, "s-1"), listener, held.signal);
      await Wait.reachAsync(() => keys.held === 1, "The stored keys weren't read.");
      await held.tellAsync();
      held.stop();
      const ended = await Wait.namedAsync("The stopped message did not end.", () => running);

      Assert.areEqual(`${TurnOutcome.Interrupted} 1`, `${ended.outcome} ${held.told.length}`);
      Assert.areEqual("1 1", `${host.factory.optionsList.length} ${query.inputs.length}`);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async failsAnIdleCompactionWakeWithoutSendingTheCompactionWhenTheStoredKeysCantBeReadAsItBegins(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keys = ClaudeChatTests.keysFailingAfterTheFirstRead();
    const adapter = ClaudeChatTests.keyedAdapter(host, data, keys);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1", "none", null, []),
      new StampedStep(SdkMessages.cached("s-1", "Done", 4000, 0)),
      new WaitForInputStep(),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      host.idleTimer.advance(host.timings.idleLimit);
      host.idleTimer.advance(Resources.idleCompactionDelay);
      const compacted = await woken;

      Assert.areEqual(`${TurnOutcome.Failed} ${ClaudeChatTests.unreadableRefusal()}`, `${compacted.outcome} ${String(compacted.error)}`);
      Assert.areEqual(1, query.inputs.length);
      Assert.areEqual(2, keys.vendorsRead.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async compactsALargeChatOnTheHourCacheInItsLiveSessionBeforeTheCacheExpiresAndThenClosesAtTheIdleLimit(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1", "none", null, []),
      new StampedStep(SdkMessages.cached("s-1", "Done", 4000, 0)),
      new WaitForInputStep(),
      SdkMessages.init("s-1", "none", null, []),
      new StampedStep(SdkMessages.success("s-1", "Compacted")),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    try {
      const result = await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      host.idleTimer.advance(host.timings.idleLimit);
      const before = [query.closeCount, first.wakes.length, query.inputs.length].join();
      host.idleTimer.advance(Resources.idleCompactionDelay);
      const compacted = await woken;
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the compaction.");

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("0,0,1", before);
      Assert.areEqual(TurnOutcome.Completed, compacted.outcome);
      Assert.areEqual(JSON.stringify([[null, null, true]]), JSON.stringify(first.wakes.map(t => [t.taskId, t.command, t.compaction])));
      Assert.areEqual(2, query.inputs.length);
      Assert.isTrue(JSON.stringify(query.inputs.at(-1)?.message.content).includes(CoreResources.compactCommand), JSON.stringify(query.inputs.at(-1)));
      Assert.areEqual(1, host.factory.queries.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async sendsNoCompactionWhenItsIdleWakeIsStoppedWhileItReadsTheStoredKeys(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keys = new NamedApiKeys();
    const adapter = ClaudeChatTests.keyedAdapter(host, data, keys);
    const reading = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-4", "none", null, []),
      new StampedStep(SdkMessages.cached("s-4", "Done", 4000, 0)),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const stop = new AbortController();
    first.wakeTurn = new WakeTurn({});
    let ended = false;
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), stop.signal).finally(() => {
      ended = true;
    });

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      keys.holding = reading;
      host.idleTimer.advance(Resources.idleCompactionDelay);
      await Wait.until(() => keys.held === 1, "The compaction never read the stored keys.");
      stop.abort();
      reading.open();
      await Wait.until(() => ended || query.inputs.length > 1, "The stopped compaction neither ended nor sent a prompt.");
      Assert.areEqual(1, query.inputs.length, JSON.stringify(query.inputs.at(-1)));
      const compacted = await woken;

      Assert.areEqual(TurnOutcome.Interrupted, compacted.outcome);
    }
    finally {
      reading.open();
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData(0, 4000, 160_000, true)
  @TestData(4000, 0, 149_999, true)
  @TestData(4000, 0, 160_000, false)
  public async closesAtTheIdleLimitWithoutCompactingAChatOffTheHourCacheSmallOrNotAllowedTo(hourTokens: number, fiveMinuteTokens: number, context: number,
    allowed: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-2", "none", null, []),
      new StampedStep(SdkMessages.cached("s-2", "Done", hourTokens, fiveMinuteTokens)),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(context);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, allowed), first, new AbortController().signal);
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");

      Assert.areEqual(0, first.wakes.length);
      Assert.areEqual(1, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async closesWithoutCompactingWhenTheTurnsListenerRefusesTheCompaction(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-3", "none", null, []),
      new StampedStep(SdkMessages.cached("s-3", "Done", 4000, 0)),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      host.idleTimer.advance(Resources.idleCompactionDelay);
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the refused compaction.");

      Assert.areEqual(JSON.stringify([true]), JSON.stringify(first.wakes.map(t => t.compaction)));
      Assert.areEqual(1, query.inputs.length);
      Assert.areEqual(0, adapter.activeRunCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async waitsFromTheLastTurnSoANewTurnBeforeTheDeadlineDropsTheCompactionItNoLongerQualifiesFor(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-4", "none", null, []),
      new StampedStep(SdkMessages.cached("s-4", "Done", 4000, 0)),
      new WaitForInputStep(),
      SdkMessages.init("s-4", "none", null, []),
      new StampedStep(SdkMessages.cached("s-4", "Again", 0, 4000)),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const second = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true, "s-4"), second, new AbortController().signal);
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");
      host.idleTimer.advance(Resources.idleCompactionDelay);

      Assert.areEqual("0,0", [first.wakes.length, second.wakes.length].join());
      Assert.areEqual(2, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async movesTheCompactionToFiftyFourMinutesAfterALaterCompactableTurn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-7", "none", null, []),
      new StampedStep(SdkMessages.cached("s-7", "Done", 4000, 0)),
      new WaitForInputStep(),
      SdkMessages.init("s-7", "none", null, []),
      new StampedStep(SdkMessages.cached("s-7", "Again", 4000, 0)),
      new WaitForInputStep(),
      SdkMessages.init("s-7", "none", null, []),
      new StampedStep(SdkMessages.success("s-7", "Compacted")),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const half = Resources.idleCompactionDelay / 2;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const second = new RecordingTurnListener();
    second.wakeTurn = new WakeTurn({});
    const woken = second.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      host.idleTimer.advance(half);
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true, "s-7"), second, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      host.idleTimer.advance(half + 1);
      const atFirstDeadline = [first.wakes.length, second.wakes.length, query.inputs.length].join();
      host.idleTimer.advance(half);
      const compacted = await woken;

      Assert.areEqual("0,0,2", atFirstDeadline);
      Assert.areEqual(TurnOutcome.Completed, compacted.outcome);
      Assert.areEqual("0,1", [first.wakes.length, second.wakes.length].join());
      Assert.isTrue(JSON.stringify(query.inputs.at(-1)?.message.content).includes(CoreResources.compactCommand), JSON.stringify(query.inputs.at(-1)));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async neverCompactsAChatClearedSinceItsLargeTurnAndClosesAtTheIdleLimit(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-8", "none", null, []),
      new StampedStep(SdkMessages.cached("s-8", "Done", 4000, 0)),
      new WaitForInputStep(),
      SdkMessages.init("s-8", "none", null, []),
      new StampedStep(SdkMessages.cached("s-8", String.empty, 0, 0)),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const cleared = new RecordingTurnListener();
    cleared.wakeTurn = new WakeTurn({});

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      query.contextUsageResult = ClaudeChatTests.context(18_000);
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true, "s-8", "/clear"), cleared, new AbortController().signal);
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");
      host.idleTimer.advance(Resources.idleCompactionDelay);

      Assert.areEqual("0,0", [first.wakes.length, cleared.wakes.length].join());
      Assert.areEqual(2, query.inputs.length);
      Assert.isTrue(JSON.stringify(query.inputs.at(-1)?.message.content).includes("/clear"), JSON.stringify(query.inputs.at(-1)));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async closesAtTheIdleLimitWithoutCompactingAChatWhoseTasksKeptItBusyPastTheCompactionTime(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-6", "none", null, []),
      new StampedStep(SdkMessages.cached("s-6", "Done", 4000, 0)),
      SdkMessages.backgroundTasks("s-6", [["agent", false]]),
      gate,
      SdkMessages.backgroundTasks("s-6", []),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      host.idleTimer.jump(Resources.idleCompactionDelay);
      gate.open();
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await Wait.until(() => query.closeCount === 1, "The query was not closed after the idle limit.");

      Assert.areEqual(0, first.wakes.length);
      Assert.areEqual(1, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async interruptsTheCompactionTheWakesFollowerStops(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-5", "none", null, []),
      new StampedStep(SdkMessages.cached("s-5", "Done", 4000, 0)),
      new WaitForInputStep(),
      SdkMessages.init("s-5", "none", null, []),
      new WaitForInterruptStep(),
      new StampedStep(SdkMessages.failure("s-5", "error_during_execution", ["Interrupted"])),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const follower = new AbortController();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), follower.signal);

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      host.idleTimer.advance(Resources.idleCompactionDelay);
      await Wait.until(() => query.inputs.length === 2, "The compaction was not sent.");
      follower.abort();
      const result = await woken;

      Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
      Assert.areEqual(1, query.interruptCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async sendsATurnThatComesWhileTheListenerDecidesOnTheCompactionAndCompactsNothing(fails: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-62", "none", null, []),
      new StampedStep(SdkMessages.cached("s-62", "Done", 4000, 0)),
      new WaitForInputStep(),
      SdkMessages.init("s-62", "none", null, []),
      new StampedStep(SdkMessages.success("s-62", "Next")),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const decided = Promise.withResolvers<WakeTurn | null>();
    first.onWakeAsync = wake => {
      first.wakes.push(wake);
      return decided.promise;
    };
    const second = new RecordingTurnListener();

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      host.idleTimer.advance(Resources.idleCompactionDelay);
      await Wait.until(() => first.wakes.length === 1, "The compaction was not asked for.");
      const next = adapter.runTurn(ClaudeChatTests.idleRequest(host, true, "s-62", "Next"), second, new AbortController().signal);
      await Wait.until(() => second.starts.length === 1, "The next turn did not reach the chat.");
      if (fails)
        decided.reject(new Error("The wake wasn't kept"));
      else
        decided.resolve(null);
      const result = await next;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(2, query.inputs.length);
      Assert.isFalse(JSON.stringify(query.inputs.at(-1)?.message.content).includes(CoreResources.compactCommand), JSON.stringify(query.inputs.at(-1)));
      Assert.areEqual(0, query.closeCount);
      Assert.areEqual(1, host.factory.queries.length);
      Assert.areEqual(fails, log.lines.includes(Resources.formatClaudeCompactionWakeFailed("s-62", "The wake wasn't kept")));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsAWakeTheListenerGivesAfterATurnTookTheChatWithoutCompacting(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-64", "none", null, []),
      new StampedStep(SdkMessages.cached("s-64", "Done", 4000, 0)),
      new WaitForInputStep(),
      SdkMessages.init("s-64", "none", null, []),
      new StampedStep(SdkMessages.success("s-64", "Next")),
      new WaitForCloseStep()
    ]);
    query.contextUsageResult = ClaudeChatTests.context(160_000);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    const decided = Promise.withResolvers<WakeTurn | null>();
    first.onWakeAsync = wake => {
      first.wakes.push(wake);
      return decided.promise;
    };
    const wake = new WakeTurn({});
    const woken = wake.follow(new RecordingTurnListener(), new AbortController().signal);
    const second = new RecordingTurnListener();

    try {
      await adapter.runTurn(ClaudeChatTests.idleRequest(host, true), first, new AbortController().signal);
      await ClaudeChatTests.waitingToCompact(host);
      host.idleTimer.advance(Resources.idleCompactionDelay);
      await Wait.until(() => first.wakes.length === 1, "The compaction was not asked for.");
      const next = adapter.runTurn(ClaudeChatTests.idleRequest(host, true, "s-64", "Next"), second, new AbortController().signal);
      await Wait.until(() => second.starts.length === 1, "The next turn did not reach the chat.");
      decided.resolve(wake);
      const [result, compacted] = await Promise.all([next, woken]);

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(TurnOutcome.Interrupted, compacted.outcome);
      Assert.areEqual("s-64", compacted.nativeSessionId);
      Assert.areEqual(2, query.inputs.length);
      Assert.isFalse(JSON.stringify(query.inputs.at(-1)?.message.content).includes(CoreResources.compactCommand), JSON.stringify(query.inputs.at(-1)));
    }
    finally { await adapter.shutdown(); }
  }

  private static closedRun(): Error {
    return Object.assign(new Error("The message is not open."), { info: { name: ErrorCode.Conflict } });
  }

  private static closed(): Promise<string> {
    const closed = Promise.withResolvers<string>();
    void closed.promise.catch(() => undefined);
    closed.reject(ClaudeChatTests.closedRun());
    return closed.promise;
  }

  private static request(host: ClaudeTestHost, prompt: string, resume: string | null, token: string): TurnRequest {
    return new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("claude", null, null), resume, [], null, null,
      { [ProtocolResources.senderTokenVariable]: token });
  }

  private static async unrefreshed(): Promise<void> {
    await Promise.resolve();
  }

  private static keysFailingAfterTheFirstRead(): NamedApiKeys {
    const keys = new NamedApiKeys();
    keys.vendorFailure = new ServiceException(ErrorCode.Unavailable, "The API key Work couldn't be read from the secret store.", ["k1"]);
    keys.failingFrom = 1;
    return keys;
  }

  private static unreadableRefusal(): string {
    return Resources.formatClaudeStoredKeyUnreadable("The API key Work couldn't be read from the secret store.");
  }

  private static keyedAdapter(host: ClaudeTestHost, data: TemporaryDirectory, keys: NamedApiKeys): ClaudeAdapter {
    return new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, keys, data.resolve("keys", "claude"), "linux");
  }

  private static idleRequest(host: ClaudeTestHost, compactsWhenIdle: boolean, resume: string | null = null, prompt: string = "Look"): TurnRequest {
    return new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("claude", null, null, null, null, false, null), resume, [], null, null, {}, false,
      null, [], null, () => false, undefined, null, false, null, compactsWhenIdle);
  }

  private static context(totalTokens: number): unknown {
    return { totalTokens, maxTokens: 200_000, isAutoCompactEnabled: true, autoCompactThreshold: 167_000 };
  }

  private static taskEnded(shown: string, status: string, output: string): string {
    return CoreResources.formatInstruction(InstructionKey.ClaudeTaskEnded, CoreResources.noInstructionEdits,
      new Map([[CoreResources.taskVariable, shown], [CoreResources.statusVariable, status], [CoreResources.outputFileVariable, output]]));
  }

  private static waitingToCompact(host: ClaudeTestHost): Promise<void> {
    return Wait.until(() => host.idleTimer.pendingWithin(Resources.idleCompactionDelay) === 1 && host.idleTimer.pendingWithin(host.timings.idleLimit) === 0,
      "The chat did not wait to compact.");
  }

  private static toolsOf(endpoint: RecordingMcpEndpoint | null): TurnTools {
    return new TurnTools(new EmptyMcpToolHost(), [], endpoint);
  }
}
