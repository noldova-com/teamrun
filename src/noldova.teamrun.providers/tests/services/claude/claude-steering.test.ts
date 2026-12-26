/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { renameSync, writeFileSync } from "node:fs";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources, SteerOutcome, TurnOutcome, WakeTurn } from "@noldova/teamrun.core";
import { DetailKind, MessageAttachment, Resources as ProtocolResources, SteerHold } from "@noldova/teamrun.protocol";
import { InvalidOperationException, Resources } from "@noldova/teamrun.providers";

import { GateStep } from "../../fixtures/gate-step.fixture.js";
import { MessageStateStep } from "../../fixtures/message-state-step.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { SdkMessages } from "../../fixtures/sdk-messages.fixture.js";
import { SteeredClaude } from "../../fixtures/steered-claude.fixture.js";
import { SteeredTool } from "../../fixtures/steered-tool.fixture.js";
import { ToolAskStep } from "../../fixtures/tool-ask-step.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { WaitForCloseStep } from "../../fixtures/wait-for-close-step.fixture.js";
import { WaitForInputStep } from "../../fixtures/wait-for-input-step.fixture.js";
import { WaitForInterruptStep } from "../../fixtures/wait-for-interrupt-step.fixture.js";

@TestClass
export class ClaudeSteeringTests {
  @TestMethod
  @TestData("mcp__slow__wait")
  @TestData("WebSearch")
  @TestData("WebFetch")
  public async handsAMessageAtOnceDuringAnMcpOrWebToolAndGoesOnInTheSameReply(tool: string): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", tool)]),
      new WaitForInputStep(),
      new MessageStateStep("queued"),
      SteeredClaude.returns("tu-1"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 1]),
      new MessageStateStep("completed"),
      SteeredClaude.ends("42", [0, 1]),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const taken = await claude.steerAsync();
    const result = await claude.endAsync();

    Assert.areEqual(true, taken);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("none,now", claude.priorities());
    Assert.areEqual(JSON.stringify({ kind: "human" }), JSON.stringify(claude.query.inputs[1]?.origin));
    Assert.areEqual(1, listener.starts.length);
    Assert.isTrue(listener.texts.includes("42"));
    Assert.areEqual(0, claude.query.takenBack.length);
    Assert.areEqual(JSON.stringify([SteerHold.Tool, SteeredClaude.open, SteerHold.Tool, null]), JSON.stringify(claude.offers));
  }

  @TestMethod
  @TestData("Bash", "local_bash")
  @TestData("Agent", "local_agent")
  public async waitsForACommandOrSubAgentToBeReportedThenMovesItForTheMessage(tool: string, taskType: string): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", tool)]),
      new WaitForInputStep(),
      new MessageStateStep("queued"),
      SteeredClaude.reports("tu-1", taskType),
      new WaitForInputStep(),
      new MessageStateStep("cancelled", 1),
      SdkMessages.taskUpdated(SteeredClaude.session, "task-tu-1", true),
      SteeredClaude.returns("tu-1"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 2]),
      new MessageStateStep("completed"),
      SteeredClaude.ends("42", [0, 2]),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const taken = await claude.steerAsync();
    const result = await claude.endAsync();

    Assert.areEqual(true, taken);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("none,next,now", claude.priorities());
    Assert.areEqual(claude.query.inputs[1]?.uuid, claude.query.takenBack.join());
    Assert.areNotEqual(claude.query.inputs[1]?.uuid, claude.query.inputs[2]?.uuid);
    Assert.areEqual(1, listener.starts.length);
  }

  @TestMethod
  public async movesACommandAndAnMcpToolThatRunTogetherOnlyOnceTheCommandIsReported(): Promise<void> {
    const gate = new GateStep();
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash"), new SteeredTool("tu-2", "mcp__slow__wait")]),
      new WaitForInputStep(),
      gate,
      SteeredClaude.reports("tu-1"),
      new WaitForInputStep(),
      SdkMessages.taskUpdated(SteeredClaude.session, "task-tu-1", true),
      SteeredClaude.returns("tu-1"),
      SteeredClaude.reports("tu-2", "mcp_task"),
      SteeredClaude.returns("tu-2"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("Both go on", [0, 2]),
      SteeredClaude.ends("Both go on", [0, 2]),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);

    const steered = claude.steerAsync();
    await claude.sentAsync(2);
    await claude.passAsync(Resources.claudeSteerSettleTime);
    const beforeReport = claude.query.takenBack.length;
    gate.open();
    const taken = await steered;
    const result = await claude.endAsync();

    Assert.areEqual(0, beforeReport);
    Assert.areEqual(true, taken);
    Assert.areEqual("none,next,now", claude.priorities());
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("task-tu-1,task-tu-2", listener.taskStarts.map(t => t.taskId).join());
    Assert.areEqual(0, listener.taskEnds.length);
  }

  @TestMethod
  public async keepsOneContinuingReplyWithTheCutTextWhenTheToolEndsBeforeTheMessageArrives(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebSearch")]),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1", "Found"),
      new MessageStateStep("queued"),
      ...SteeredClaude.says("The search says", [0]),
      SteeredClaude.ends("The search says", [0], 20),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42, and the search says yes", [1]),
      new MessageStateStep("completed"),
      SteeredClaude.ends("42, and the search says yes", [1], 50),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const taken = await claude.steerAsync();
    const result = await claude.endAsync();

    Assert.areEqual(true, taken);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("none,now", claude.priorities());
    Assert.areEqual("The search says|42, and the search says yes", listener.texts.filter(t => t.includes("search says")).join("|"));
    Assert.areEqual("20,50", listener.usages.map(t => t.outputTokens).join());
    Assert.areEqual(1, listener.starts.length);
    Assert.areEqual(0, listener.wakes.length);
  }

  @TestMethod
  public async endsTheReplyWithItsOwnResultWhenClaudeCodeDropsTheMessageAfterIt(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebSearch")]),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1", "Found"),
      ...SteeredClaude.says("The search says yes", [0]),
      SteeredClaude.ends("The search says yes", [0]),
      new MessageStateStep("cancelled"),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const taken = await claude.steerAsync();
    const result = await claude.endAsync();

    Assert.areEqual(false, taken);
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, null]), JSON.stringify([result.outcome, result.error]));
    Assert.isTrue(listener.texts.includes("The search says yes"));
  }

  @TestMethod
  public async holdsAMessageWhileAPermissionWaitsAndTakesBackOneNotYetRead(): Promise<void> {
    const ask = new ToolAskStep("Bash", { command: "npm test" }, "tu-1", undefined, true);
    const done = new GateStep();
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      new WaitForInputStep(),
      ask,
      done,
      SteeredClaude.returns("tu-1", "Passed"),
      ...SteeredClaude.says("Done", [0]),
      SteeredClaude.ends("Done", [0]),
      new WaitForCloseStep()
    ]);
    const decision = Promise.withResolvers<string>();
    const listener = new RecordingTurnListener();
    listener.heldDecision = decision.promise;
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);

    const answer = await claude.steerAsync();
    await claude.offeredAsync(SteerHold.Question);
    decision.resolve("allow");
    await ask.answered;
    await claude.offeredAsync(SteeredClaude.open);
    done.open();
    const result = await claude.endAsync();

    Assert.areEqual<unknown>(SteerOutcome.Held, answer);
    Assert.areEqual("none,next", claude.priorities());
    Assert.areEqual(1, claude.query.takenBack.length);
    Assert.areEqual("allow", ask.result?.behavior);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([SteerHold.Tool, SteeredClaude.open, SteerHold.Question, SteeredClaude.open, SteerHold.Tool, null]),
      JSON.stringify(claude.offers));
  }

  @TestMethod
  public async offersNoSteerOnAClaudeCodeThatCannotReadAMessageDuringItsReply(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin("2.1.285"),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebSearch")]),
      SteeredClaude.returns("tu-1", "Found"),
      ...SteeredClaude.says("Done", [0]),
      SteeredClaude.ends("Done", [0]),
      new WaitForCloseStep()
    ]);
    claude.start(new RecordingTurnListener());

    const result = await claude.endAsync();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([SteerHold.ReplyEnd, null]), JSON.stringify(claude.offers));
    Assert.areEqual(1, claude.query.inputs.length);
  }

  @TestMethod
  public async takesBackAMessageNotYetReadWhenThePersonStopsTheReply(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      new WaitForInputStep(),
      new WaitForInterruptStep(),
      SdkMessages.failure(SteeredClaude.session, "error_during_execution", ["Interrupted"]),
      new WaitForCloseStep()
    ]);
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);

    const steered = claude.steerAsync();
    await claude.sentAsync(2);
    claude.stop.abort();
    const answer = await steered;
    const result = await claude.endAsync();

    Assert.areEqual<unknown>(SteerOutcome.Held, answer);
    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual(claude.query.inputs[1]?.uuid, claude.query.takenBack.join());
    Assert.areEqual(2, claude.query.inputs.length);
  }

  @TestMethod
  public async holdsAMessageClaudeCodeCancelsAsThePersonStopsTheReply(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebFetch")]),
      new WaitForInputStep(),
      new WaitForInterruptStep(),
      new MessageStateStep("cancelled"),
      SdkMessages.failure(SteeredClaude.session, "error_during_execution", ["Interrupted"]),
      new WaitForCloseStep()
    ]);
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const steered = claude.steerAsync();
    await claude.sentAsync(2);
    claude.stop.abort();

    Assert.areEqual<unknown>(SteerOutcome.Held, await steered);
    Assert.areEqual(TurnOutcome.Interrupted, (await claude.endAsync()).outcome);
    Assert.areEqual(0, claude.query.takenBack.length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async recallsAMessageStillUnreadOnceItsReplyIsOverAndNeverSendsItTwice(isReturned: boolean): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebFetch")]),
      new WaitForInputStep(),
      new WaitForInterruptStep(),
      SdkMessages.failure(SteeredClaude.session, "error_during_execution", ["Interrupted"]),
      new WaitForCloseStep()
    ]);
    claude.query.takeBack = Promise.resolve(isReturned);
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const steered = claude.steerAsync().catch((error: unknown) => error);
    await claude.sentAsync(2);
    claude.stop.abort();
    await claude.endAsync();
    await Wait.until(() => claude.query.takenBack.length === 1, "The message was not recalled.");
    await claude.passAsync(Resources.claudeSteerReadLimit);
    await claude.passAsync(Resources.claudeSteerReadLimit);
    const answer = await steered;

    Assert.areEqual(isReturned, answer === SteerOutcome.Held);
    Assert.areEqual(!isReturned, answer instanceof InvalidOperationException);
    Assert.areEqual(2, claude.query.inputs.length);
  }

  @TestMethod
  public async countsAMessageClaudeReadsRightAfterItsReplyWasStoppedAsTaken(): Promise<void> {
    const read = new GateStep();
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebFetch")]),
      new WaitForInputStep(),
      new WaitForInterruptStep(),
      SdkMessages.failure(SteeredClaude.session, "error_during_execution", ["Interrupted"]),
      read,
      new MessageStateStep("started"),
      new WaitForCloseStep()
    ]);
    claude.query.takeBack = Promise.resolve(false);
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const steered = claude.steerAsync();
    await claude.sentAsync(2);
    claude.stop.abort();
    await claude.endAsync();
    await Wait.until(() => claude.query.takenBack.length === 1, "The message was not recalled.");
    await claude.passAsync(0);
    read.open();
    const taken = await steered;
    await claude.passAsync(Resources.claudeSteerReadLimit);

    Assert.areEqual(true, taken);
    Assert.areEqual(2, claude.query.inputs.length);
  }

  @TestMethod
  public async sendsNothingMoreWhenItsChatClosesWhileAMessageIsTakenBack(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      new WaitForInputStep(),
      SteeredClaude.reports("tu-1"),
      new WaitForCloseStep()
    ]);
    const answer = Promise.withResolvers<boolean>();
    claude.query.takeBack = answer.promise;
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);

    const steered = claude.steerAsync().catch((error: unknown) => error);
    await Wait.until(() => claude.query.takenBack.length === 1, "The message was not taken back.");
    await claude.adapter.shutdown();
    answer.resolve(true);
    const failure = await steered;
    await claude.endAsync().catch(() => null);
    await claude.passAsync(0);

    Assert.isTrue(failure instanceof InvalidOperationException);
    Assert.areEqual("none,next", claude.priorities());
  }

  @TestMethod
  public async leavesItUnknownWhetherClaudeReadAMessageWhenItsChatClosesFirst(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebFetch")]),
      new WaitForInputStep(),
      new WaitForCloseStep()
    ]);
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const steered = claude.steerAsync().catch((error: unknown) => error);
    await claude.sentAsync(2);
    await claude.adapter.shutdown();
    const answer = await steered;
    await claude.endAsync().catch(() => null);

    Assert.areEqual(Resources.claudeSteerUnanswered, answer instanceof InvalidOperationException ? answer.message : JSON.stringify(answer));
  }

  @TestMethod
  @TestData("refused")
  @TestData("failed")
  @TestData("missing")
  @TestData("silent")
  public async leavesAMessageWithClaudeCodeWhenItCannotBeTakenBack(kind: string): Promise<void> {
    const read = new GateStep();
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      new WaitForInputStep(),
      SteeredClaude.reports("tu-1"),
      read,
      SteeredClaude.returns("tu-1", "Done"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 1]),
      SteeredClaude.ends("42", [0, 1]),
      new WaitForCloseStep()
    ]);
    if (kind === "refused")
      claude.query.takeBack = Promise.resolve(false);
    else if (kind === "failed") {
      claude.query.takeBack = Promise.reject(new Error("closed"));
      claude.query.takeBack.catch(() => undefined);
    }
    else if (kind === "silent")
      claude.query.takeBack = new Promise(() => undefined);
    else
      Object.assign(claude.query, { cancelAsyncMessage: undefined });
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);

    const steered = claude.steerAsync();
    await read.reached;
    if (kind === "silent")
      await claude.passAsync(claude.host.timings.requestTimeout);
    await claude.passAsync(Resources.claudeSteerReadLimit);
    read.open();

    Assert.areEqual(true, await steered);
    Assert.areEqual(TurnOutcome.Completed, (await claude.endAsync()).outcome);
    Assert.areEqual("none,next", claude.priorities());
    Assert.areEqual(kind === "missing" ? 0 : 1, claude.query.takenBack.length);
  }

  @TestMethod
  public async sendsAgainWhenClaudeCodeDropsAMessageItSaysItCannotGiveBack(): Promise<void> {
    const dropped = new GateStep();
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      new WaitForInputStep(),
      SteeredClaude.reports("tu-1"),
      new MessageStateStep("cancelled"),
      dropped,
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 2]),
      SteeredClaude.ends("42", [0, 2]),
      new WaitForCloseStep()
    ]);
    const answer = Promise.withResolvers<boolean>();
    claude.query.takeBack = answer.promise;
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);

    const steered = claude.steerAsync();
    await dropped.reached;
    answer.resolve(false);
    dropped.open();

    Assert.areEqual(true, await steered);
    Assert.areEqual(TurnOutcome.Completed, (await claude.endAsync()).outcome);
    Assert.areEqual("none,next,now", claude.priorities());
  }

  @TestMethod
  public async givesAMessageBackWhenItStaysUnreadForFiveSecondsAndOffersAgainAtTheNextTool(): Promise<void> {
    const next = new GateStep();
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Read")]),
      new WaitForInputStep(),
      next,
      SteeredClaude.returns("tu-1", "Read"),
      ...SteeredClaude.uses([new SteeredTool("tu-2", "Read")]),
      SteeredClaude.returns("tu-2", "Read"),
      ...SteeredClaude.says("Done", [0]),
      SteeredClaude.ends("Done", [0]),
      new WaitForCloseStep()
    ]);
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);

    const steered = claude.steerAsync();
    await claude.sentAsync(2);
    await claude.passAsync(Resources.claudeSteerReadLimit);
    const answer = await steered;
    const held = claude.offers.at(-1);
    next.open();
    const result = await claude.endAsync();

    Assert.areEqual<unknown>(SteerOutcome.Held, answer);
    Assert.areEqual(SteerHold.Tool, held);
    Assert.areEqual(2, claude.offers.filter(t => t === SteeredClaude.open).length);
    Assert.areEqual(1, claude.query.takenBack.length);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
  }

  @TestMethod
  public async holdsASecondMessageWhileTheFirstIsOnItsWayAndOffersAgainAfterIt(): Promise<void> {
    const read = new GateStep();
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebFetch")]),
      new WaitForInputStep(),
      read,
      new MessageStateStep("started"),
      new WaitForCloseStep()
    ]);
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const first = claude.steerAsync();
    const second = await claude.steerAsync("Then stop");
    read.open();

    Assert.areEqual(true, await first);
    Assert.areEqual<unknown>(SteerOutcome.Held, second);
    Assert.areEqual(2, claude.query.inputs.length);
    Assert.areEqual(JSON.stringify([SteerHold.Tool, SteeredClaude.open, SteeredClaude.open]), JSON.stringify(claude.offers));
    await claude.adapter.shutdown();
    await claude.endAsync().catch(() => null);
  }

  @TestMethod
  public async refusesACommandAndAMessageWhosePictureIsGone(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebFetch")]),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);
    const gone = new MessageAttachment("gone.png", "image/png", 1, claude.host.directory.resolve("gone.png"));

    const command = await claude.steerAsync(" /review");
    const picture = await claude.steerAsync("Look", true, [gone]);

    Assert.areEqual(JSON.stringify([false, false]), JSON.stringify([command, picture]));
    Assert.areEqual(1, claude.query.inputs.length);
    await claude.adapter.shutdown();
    await claude.endAsync().catch(() => null);
  }

  @TestMethod
  public async handsTextThePersonDidNotWriteAloneOnlyAfterTheToolAndNeverAsThePersons(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      new WaitForInputStep(),
      SteeredClaude.reports("tu-1"),
      SteeredClaude.returns("tu-1", "Done"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 1]),
      SteeredClaude.ends("42", [0, 1]),
      new WaitForCloseStep()
    ]);
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);

    const taken = await claude.steerAsync("Yes, and the flag", false);
    const result = await claude.endAsync();

    Assert.areEqual(true, taken);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("none,next", claude.priorities());
    Assert.isTrue(Object.isUndefined(claude.query.inputs[1]?.origin));
    Assert.areEqual(0, claude.query.takenBack.length);
  }

  @TestMethod
  public async leavesANoteUntilTheCommandEndsWithoutMovingItOrHoldingAMessageBack(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      SteeredClaude.reports("tu-1"),
      new WaitForInputStep(),
      new MessageStateStep("queued"),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 2]),
      SteeredClaude.ends("42", [0, 2]),
      new WaitForCloseStep()
    ]);
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);

    const note = claude.steerAsync("1 message is waiting", false, [], true);
    await claude.sentAsync(2);
    await claude.passAsync(2 * Resources.claudeSteerReadLimit);
    const during = `${claude.query.takenBack.length}:${claude.query.backgroundedTools.length}:${claude.offers.at(-1)}`;
    const messages = await Promise.all([claude.steerAsync("And 17 + 25?"), claude.steerAsync("And 1 + 1?")]);
    const taken = await note;
    const result = await claude.endAsync();

    Assert.areEqual(`0:0:${SteeredClaude.open}`, during);
    Assert.areEqual<unknown>(SteerOutcome.Held, taken);
    Assert.areEqual(JSON.stringify([true, SteerOutcome.Held]), JSON.stringify(messages));
    Assert.areEqual(1, claude.query.takenBack.length);
    Assert.areEqual("none,next,now", claude.priorities());
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
  }

  @TestMethod
  public async takesANoteBackThatIsUnreadAtTheTurnsEndInsteadOfGoingOnForIt(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1", "Done"),
      SteeredClaude.ends("Done", [0]),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);

    const taken = await claude.steerAsync("1 message is waiting", false, [], true);
    const result = await claude.endAsync();

    Assert.areEqual<unknown>(SteerOutcome.Held, taken);
    Assert.areEqual(1, claude.query.takenBack.length);
    Assert.areEqual("none,next", claude.priorities());
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(1, listener.starts.length);
  }

  @TestMethod
  @TestData("Bash", "Task", "tu-1,tu-2", false)
  @TestData("Bash", "Task", "tu-1,tu-2", true)
  @TestData("Bash", "WebFetch", "", false)
  public async movesTheRunningCommandsOnceClaudeQueuedATeammatesMessageUnlessAnotherToolRuns(first: string, second: string, moved: string,
    isRefused: boolean): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", first), new SteeredTool("tu-2", second)]),
      SteeredClaude.reports("tu-1"),
      new WaitForInputStep(),
      new MessageStateStep("queued"),
      SteeredClaude.reports("tu-2", "local_agent"),
      SteeredClaude.returns("tu-1"),
      SteeredClaude.returns("tu-2"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 1]),
      SteeredClaude.ends("42", [0, 1]),
      new WaitForCloseStep()
    ]);
    claude.query.backgroundFailure = isRefused ? new Error("not now") : null;
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);

    const taken = await claude.steerAsync("Stop the build", false);
    await claude.endAsync();

    Assert.areEqual(true, taken);
    Assert.areEqual("none,next", claude.priorities());
    Assert.areEqual(moved, claude.query.backgroundedTools.join());
  }

  @TestMethod
  public async handsAMessageToAReplyClaudeStartedItself(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      SteeredClaude.reports("server", "local_bash", true),
      ...SteeredClaude.says("Started", [0]),
      SteeredClaude.ends("Started", [0]),
      SdkMessages.taskNotification(SteeredClaude.session, "task-server", "completed", "missing.output"),
      SdkMessages.messageStart(SteeredClaude.session, "33333333-3333-3333-3333-333333333333"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-1", "WebFetch", {})], "claude-opus-5"),
      SdkMessages.messageStop(SteeredClaude.session, "33333333-3333-3333-3333-333333333333"),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [1]),
      SteeredClaude.ends("42", [1]),
      new WaitForCloseStep()
    ]);
    const first = new RecordingTurnListener();
    const reply = claude.follow(new RecordingTurnListener());
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);
    claude.start(first);
    await claude.endAsync();
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const taken = await claude.steerAsync();
    const result = await woken;

    Assert.areEqual(true, taken);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("none,now", claude.priorities());
    Assert.isTrue(reply.texts.includes("42"));
    Assert.isNull(claude.offers.at(-1));
  }

  @TestMethod
  public async saysAWebCallThatMovedStillRunsAndKeepsItsChatOpen(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebSearch")]),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1", "Still running", { [Resources.claudeDetachedCallField]: true }),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 1]),
      SteeredClaude.ends("42", [0, 1]),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    await claude.steerAsync();
    await claude.endAsync();
    await claude.passAsync(claude.host.timings.idleLimit);

    const note = listener.details.find(t => t.text === "Still running");
    Assert.areEqual(JSON.stringify({ toolUseId: "tu-1", isError: false, [ProtocolResources.detachedField]: true }), JSON.stringify(note?.payload));
    Assert.areEqual(0, claude.query.closeCount);
  }

  @TestMethod
  @TestData("Bash", "local_bash")
  @TestData("mcp__slow__wait", "mcp_task")
  public async saysACommandOrMcpToolThatMovedStillRunsUntilItsTaskEnds(tool: string, taskType: string): Promise<void> {
    const isMcp = taskType === "mcp_task";
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", tool)]),
      ...isMcp ? [] : [SteeredClaude.reports("tu-1", taskType)],
      new WaitForInputStep(),
      isMcp ? SteeredClaude.reports("tu-1", taskType) : SdkMessages.taskUpdated(SteeredClaude.session, "task-tu-1", true),
      SteeredClaude.returns("tu-1", "Moved", isMcp ? [] : { [Resources.claudeMovedCommandField]: true }),
      new MessageStateStep("started"),
      SdkMessages.taskNotification(SteeredClaude.session, "task-tu-1", "completed", "missing.output"),
      ...SteeredClaude.says("42", [0, 1]),
      SteeredClaude.ends("42", [0, 1]),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    await claude.steerAsync();
    await claude.endAsync();

    const moved = listener.details.filter(t => t.text === "Moved");
    Assert.areEqual(JSON.stringify([true, false].map(t => ({ toolUseId: "tu-1", isError: false, [ProtocolResources.detachedField]: t }))),
      JSON.stringify(moved.map(t => t.payload)));
    Assert.areEqual(1, new Set(moved.map(t => t.providerItemId)).size);
  }

  @TestMethod
  @TestData("terminal_run", "npm test")
  @TestData("terminal_write", CoreResources.maskedSecret)
  public async saysATerminalStepThatMovedStillRunsUntilItsTaskEndsAndKeepsItsKeysHidden(tool: string, command: string): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", `mcp__teamrun__${tool}`, { terminal_id: "t1", ...tool === "terminal_run" ? { command: "npm test" } : { keys: "typed" } })]),
      new WaitForInputStep(),
      SteeredClaude.reports("tu-1", "mcp_task"),
      SteeredClaude.returns("tu-1", "Moved", []),
      new MessageStateStep("started"),
      SdkMessages.taskNotification(SteeredClaude.session, "task-tu-1", "completed", "missing.output"),
      ...SteeredClaude.says("42", [0, 1]),
      SteeredClaude.ends("42", [0, 1]),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    await claude.steerAsync();
    await claude.endAsync();

    const steps = listener.details.filter(t => t.kind === DetailKind.Command);
    Assert.areEqual(JSON.stringify([["inProgress", null], ["completed", true], ["completed", false]].map(t => [command, ...t])),
      JSON.stringify(steps.map(t => JsonReader.fromValue(t.payload).toJson()).map(t => [t["command"], t["status"], t[ProtocolResources.detachedField] ?? null])));
    Assert.areEqual(1, new Set(steps.map(t => t.providerItemId)).size);
    Assert.isFalse(listener.details.some(t => /Moved|typed/u.test(JSON.stringify([t.text, t.payload]))));
  }

  @TestMethod
  public async saysACommandThatMovedAndEndedBeforeItsResultNoLongerRuns(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      SteeredClaude.reports("tu-1"),
      new WaitForInputStep(),
      SdkMessages.taskUpdated(SteeredClaude.session, "task-tu-1", true),
      SdkMessages.taskNotification(SteeredClaude.session, "task-tu-1", "completed", "missing.output"),
      SteeredClaude.returns("tu-1", "Moved", { [Resources.claudeMovedCommandField]: true }),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 1]),
      SteeredClaude.ends("42", [0, 1]),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    await claude.steerAsync();
    await claude.endAsync();

    Assert.areEqual(JSON.stringify([{ toolUseId: "tu-1", isError: false, [ProtocolResources.detachedField]: false }]),
      JSON.stringify(listener.details.filter(t => t.text === "Moved").map(t => t.payload)));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async saysASubAgentMovedOnlyWhenItWasNotStartedInTheBackground(isLaunchedThere: boolean): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Agent")]),
      SteeredClaude.reports("tu-1", "local_agent", isLaunchedThere),
      new WaitForInputStep(),
      SdkMessages.taskUpdated(SteeredClaude.session, "task-tu-1", true),
      SteeredClaude.returns("tu-1", "Launched", { status: "async_launched", agentId: "task-tu-1" }),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 1]),
      SteeredClaude.ends("42", [0, 1]),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    claude.start(listener);
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    await claude.steerAsync();
    await claude.endAsync();

    Assert.areEqual(JSON.stringify([{ toolUseId: "tu-1", isError: false, ...isLaunchedThere ? {} : { [ProtocolResources.detachedField]: true } }]),
      JSON.stringify(listener.details.filter(t => t.text === "Launched").map(t => t.payload)));
  }

  @TestMethod
  @TestData("cancelled")
  @TestData("idle")
  @TestData("close")
  public async endsAReplyClaudeStartedItselfWithItsOwnResultWhenTheMessageIsNotRead(end: string): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      SteeredClaude.reports("server", "local_bash", true),
      ...SteeredClaude.says("Started", [0]),
      SteeredClaude.ends("Started", [0]),
      SdkMessages.taskNotification(SteeredClaude.session, "task-server", "completed", "missing.output"),
      SdkMessages.messageStart(SteeredClaude.session, "33333333-3333-3333-3333-333333333333"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-1", "WebFetch", {})], "claude-opus-5"),
      SdkMessages.messageStop(SteeredClaude.session, "33333333-3333-3333-3333-333333333333"),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1", "Found"),
      ...SteeredClaude.wakes("The page says yes"),
      ...end === "cancelled" ? [new MessageStateStep("cancelled"), new WaitForCloseStep()]
        : end === "idle" ? [SdkMessages.sessionState(SteeredClaude.session, "idle"), new WaitForCloseStep()] : []
    ]);
    const first = new RecordingTurnListener();
    const reply = claude.follow(new RecordingTurnListener());
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);
    claude.start(first);
    await claude.endAsync();
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    void claude.steerAsync().catch(() => null);
    const result = await woken;

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, null]), JSON.stringify([result.outcome, result.error]));
    Assert.isTrue(reply.texts.includes("The page says yes"));
  }

  @TestMethod
  public async goesOnInAReplyClaudeStartedItselfWhenTheMessageIsReadAfterItsFirstResult(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      SteeredClaude.reports("server", "local_bash", true),
      ...SteeredClaude.says("Started", [0]),
      SteeredClaude.ends("Started", [0]),
      SdkMessages.taskNotification(SteeredClaude.session, "task-server", "completed", "missing.output"),
      SdkMessages.messageStart(SteeredClaude.session, "33333333-3333-3333-3333-333333333333"),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-1", "Bash", {})], "claude-opus-5"),
      SdkMessages.messageStop(SteeredClaude.session, "33333333-3333-3333-3333-333333333333"),
      new WaitForInputStep(),
      SteeredClaude.reports("tu-1"),
      new WaitForInputStep(),
      SdkMessages.taskUpdated(SteeredClaude.session, "task-tu-1", true),
      SteeredClaude.returns("tu-1", "Moved", { [Resources.claudeMovedCommandField]: true }),
      ...SteeredClaude.wakes("The build goes on"),
      new MessageStateStep("started"),
      SdkMessages.taskNotification(SteeredClaude.session, "task-tu-1", "completed", "missing.output"),
      ...SteeredClaude.says("42", [2]),
      SteeredClaude.ends("42", [2]),
      new WaitForCloseStep()
    ]);
    const first = new RecordingTurnListener();
    const reply = claude.follow(new RecordingTurnListener());
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(reply, new AbortController().signal);
    claude.start(first);
    await claude.endAsync();
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    const taken = await claude.steerAsync();
    const result = await woken;

    Assert.areEqual(true, taken);
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, null]), JSON.stringify([result.outcome, result.error]));
    Assert.areEqual("none,next,now", claude.priorities());
    Assert.areEqual("The build goes on,42", reply.texts.filter(t => t === "The build goes on" || t === "42").join());
    Assert.areEqual(JSON.stringify([true, false].map(t => ({ toolUseId: "tu-1", isError: false, [ProtocolResources.detachedField]: t }))),
      JSON.stringify(reply.details.filter(t => t.text === "Moved").map(t => t.payload)));
  }

  @TestMethod
  public async keepsItsChatOpenForWebCallsThatMovedPastAnotherWakeUntilClaudeCodeIsIdle(): Promise<void> {
    const idle = new GateStep();
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      SteeredClaude.reports("server", "local_bash", true),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebSearch"), new SteeredTool("tu-2", "WebSearch")]),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1", "Still running", { [Resources.claudeDetachedCallField]: true }),
      SteeredClaude.returns("tu-2", "Still running", { [Resources.claudeDetachedCallField]: true }),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 1]),
      SteeredClaude.ends("42", [0, 1]),
      SdkMessages.taskNotification(SteeredClaude.session, "task-server", "completed", "missing.output"),
      ...SteeredClaude.wakes("The server ended"),
      idle,
      SdkMessages.sessionState(SteeredClaude.session, "idle"),
      new WaitForCloseStep()
    ]);
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    claude.start(first);
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);
    await claude.steerAsync();
    await claude.endAsync();
    await woken;
    await idle.reached;

    await claude.passAsync(claude.host.timings.idleLimit);
    const closedWhileRunning = claude.query.closeCount;
    idle.open();
    await claude.passAsync(0);
    await claude.passAsync(claude.host.timings.idleLimit);

    Assert.areEqual(0, closedWhileRunning);
    Assert.areEqual(1, claude.query.closeCount);
  }

  @TestMethod
  public async waitsNoLongerForAWebCallThatMovedOnceThePersonStopsTheReply(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "WebSearch")]),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1", "Still running", { [Resources.claudeDetachedCallField]: true }),
      new MessageStateStep("started"),
      new WaitForInterruptStep(),
      SdkMessages.failure(SteeredClaude.session, "error_during_execution", ["Interrupted"]),
      new WaitForCloseStep()
    ]);
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);
    await claude.passAsync(Resources.claudeSteerSettleTime);

    await claude.steerAsync();
    claude.stop.abort();
    const result = await claude.endAsync();
    await claude.passAsync(0);
    await claude.passAsync(claude.host.timings.idleLimit);

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual(1, claude.query.closeCount);
  }

  @TestMethod
  public async sendsAMessageAgainWithThePictureItReadFirstWhenTheFileIsGoneSince(): Promise<void> {
    await using claude = new SteeredClaude([
      ...SteeredClaude.begin(),
      ...SteeredClaude.uses([new SteeredTool("tu-1", "Bash")]),
      new WaitForInputStep(),
      SteeredClaude.reports("tu-1"),
      new WaitForInputStep(),
      SteeredClaude.returns("tu-1"),
      new MessageStateStep("started"),
      ...SteeredClaude.says("42", [0, 2]),
      SteeredClaude.ends("42", [0, 2]),
      new WaitForCloseStep()
    ]);
    const path = claude.host.directory.resolve("map.png");
    writeFileSync(path, "map");
    claude.start(new RecordingTurnListener());
    await claude.offeredAsync(SteeredClaude.open);
    const takeBack = Promise.withResolvers<boolean>();
    claude.query.takeBack = takeBack.promise;

    const steered = claude.steerAsync("Look", true, [new MessageAttachment("map.png", "image/png", 3, path)]);
    await claude.sentAsync(2);
    renameSync(path, `${path}.gone`);
    takeBack.resolve(true);

    Assert.areEqual(true, await steered);
    Assert.areEqual(TurnOutcome.Completed, (await claude.endAsync()).outcome);
    Assert.areEqual("none,next,now", claude.priorities());
    Assert.areEqual(JSON.stringify(claude.query.inputs[1]?.message), JSON.stringify(claude.query.inputs[2]?.message));
  }
}
