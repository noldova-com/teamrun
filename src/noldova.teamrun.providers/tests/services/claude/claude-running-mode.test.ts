/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod, Timeout } from "@noldova/context.testing";
import { TimeoutException, TurnOutcome, WakeTurn } from "@noldova/teamrun.core";
import { DetailKind } from "@noldova/teamrun.protocol";
import { AgentSdkQueryFactory, ClaudeAdapter, ClaudeChat, CommandRunner, ProcessCommand, ProviderTimings, Resources } from "@noldova/teamrun.providers";

import { AdapterEnding } from "../../fixtures/adapter-ending.fixture.js";
import { ClaudeTestHost } from "../../fixtures/claude-test-host.fixture.js";
import { FakeClaudeQuery, type FakeQueryStep } from "../../fixtures/fake-claude-query.fixture.js";
import { GateStep } from "../../fixtures/gate-step.fixture.js";
import { LocalChatServer } from "../../fixtures/local-chat-server.fixture.js";
import { ProviderSandbox } from "../../fixtures/provider-sandbox.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { ScriptedMessagesServer } from "../../fixtures/scripted-messages-server.fixture.js";
import { SdkMessages } from "../../fixtures/sdk-messages.fixture.js";
import { StampedStep } from "../../fixtures/stamped-step.fixture.js";
import { SteeredClaude } from "../../fixtures/steered-claude.fixture.js";
import { SwitchedClaude } from "../../fixtures/switched-claude.fixture.js";
import { ToolAskStep } from "../../fixtures/tool-ask-step.fixture.js";
import { UntimedVersionReader } from "../../fixtures/untimed-version-reader.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { WaitForCloseStep } from "../../fixtures/wait-for-close-step.fixture.js";
import { WaitForInputStep } from "../../fixtures/wait-for-input-step.fixture.js";
import { WatchingProcessStarter } from "../../fixtures/watching-process-starter.fixture.js";

@TestClass
export class ClaudeRunningModeTests {
  private static readonly askLimit: number = 5000;
  private static readonly outputTokens: number = 32_768;

  @TestMethod
  @TestData(Resources.defaultPermissionMode, Resources.acceptEditsPermissionMode, Resources.acceptEditsPermissionMode)
  @TestData(Resources.acceptEditsPermissionMode, Resources.defaultPermissionMode, Resources.defaultPermissionMode)
  @TestData(Resources.bypassPermissionMode, Resources.defaultPermissionMode, Resources.defaultPermissionMode)
  @TestData(Resources.defaultPermissionMode, Resources.bypassPermissionMode, Resources.acceptEditsPermissionMode)
  public async putsTheRunningSessionInTheChosenMode(started: string, chosen: string, sent: string): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = ClaudeRunningModeTests.query(host, [gate]);
    const adapter = host.createAdapter();
    await using ending = new AdapterEnding(adapter, () => gate.open());
    const listener = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);

    const running = ending.follow(adapter.runTurn(host.createRequest("Start", null, null, null, null, null, started), listener, new AbortController().signal));
    await modes.offeredAsync();
    const taken = await modes.chooseAsync(chosen);
    gate.open();
    const result = await running;
    const late = await modes.chooseAsync(started);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([true, false, sent, "open,none"]), JSON.stringify([taken, late, query.permissionModes.join(), modes.offers.join()]));
  }

  @TestMethod
  @TestData(Resources.defaultPermissionMode, Resources.autoPermissionMode)
  @TestData(Resources.autoPermissionMode, Resources.defaultPermissionMode)
  @TestData(Resources.autoPermissionMode, Resources.bypassPermissionMode)
  public async leavesARunningReplyInItsModeWhenEitherModeIsAuto(started: string, chosen: string): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = ClaudeRunningModeTests.query(host, [gate, ClaudeRunningModeTests.askOf("mode")]);
    const adapter = host.createAdapter();
    await using ending = new AdapterEnding(adapter, () => gate.open());
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.claudeDenyDecision;
    const modes = new SwitchedClaude(listener);

    const running = ending.follow(adapter.runTurn(host.createRequest("Start", null, null, null, null, null, started), listener, new AbortController().signal));
    await modes.offeredAsync();
    const taken = await modes.chooseAsync(chosen);
    gate.open();
    const result = await running;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.isFalse(taken);
    Assert.areEqual(0, query.permissionModes.length);
    Assert.areEqual(1, listener.asks.length);
  }

  @TestMethod
  public async goesBackToBypassItselfInASessionThatStartedInIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = ClaudeRunningModeTests.query(host, [gate]);
    const adapter = host.createAdapter();
    await using ending = new AdapterEnding(adapter, () => gate.open());
    const listener = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);

    const running = ending.follow(adapter.runTurn(host.createRequest("Start", null, null, null, null, null, Resources.bypassPermissionMode), listener,
      new AbortController().signal));
    await modes.offeredAsync();
    await modes.chooseAsync(Resources.defaultPermissionMode);
    await modes.chooseAsync(Resources.bypassPermissionMode);
    gate.open();
    await running;
    await adapter.shutdown();

    Assert.areEqual(`${Resources.defaultPermissionMode},${Resources.bypassPermissionMode}`, query.permissionModes.join());
  }

  @TestMethod
  @TestData(null, false, false, false)
  @TestData("mode", false, false, false)
  @TestData("other", false, false, false)
  @TestData("workingDir", false, false, false)
  @TestData("rule", true, false, true)
  @TestData(null, true, false, true)
  @TestData("safetyCheck", false, false, true)
  @TestData("hook", false, false, true)
  @TestData("aKindOfALaterVersion", false, false, true)
  @TestData("other", false, true, true)
  public async marksOnlyWhatItsModeAsksAsFollowingItAndLeavesEveryOtherKindToThePerson(type: string | null, isRule: boolean, needsPerson: boolean,
    asks: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const step = ClaudeRunningModeTests.askOf(type);
    if (isRule)
      step.matchedAskRule = { toolName: "Bash", ruleContent: "git push:*", source: "userSettings" };
    if (needsPerson)
      step.requiresUserInteraction = true;
    ClaudeRunningModeTests.query(host, [gate, step]);
    const adapter = host.createAdapter();
    await using ending = new AdapterEnding(adapter, () => gate.open());
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.claudeDenyDecision;
    const modes = new SwitchedClaude(listener);

    const running = ending.follow(adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal));
    await modes.offeredAsync();
    await modes.chooseAsync(Resources.bypassPermissionMode);
    gate.open();
    await running;
    await adapter.shutdown();

    Assert.areEqual(Resources.denyBehavior, step.result?.behavior);
    Assert.areEqual(String(!asks), listener.asks.map(t => String(t.followsMode)).join());
  }

  @TestMethod
  public async asksThePersonWhenClaudeCodeGivesAReasonButNotItsKind(): Promise<void> {
    using host = new ClaudeTestHost();
    const step = ClaudeRunningModeTests.askOf(null);
    step.decisionReason = "This command requires approval";
    ClaudeRunningModeTests.query(host, [step]);
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.claudeAllowDecision;

    await adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual("false", listener.asks.map(t => String(t.followsMode)).join());
  }

  @TestMethod
  @TestData("mode", true)
  @TestData("safetyCheck", false)
  public async marksARequestAsOneItsModeAsks(type: string, follows: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    ClaudeRunningModeTests.query(host, [ClaudeRunningModeTests.askOf(type)]);
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.claudeAllowDecision;

    await adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(String(follows), listener.asks.map(t => String(t.followsMode)).join());
  }

  @TestMethod
  public async saysThatAReplyKeepsItsModeWhenClaudeCodeRefusesTheChosenOne(): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = ClaudeRunningModeTests.query(host, [gate]);
    query.permissionModeFailures.set(Resources.defaultPermissionMode, new Error("Fixture refuses"));
    const adapter = host.createAdapter();
    await using ending = new AdapterEnding(adapter, () => gate.open());
    const listener = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);

    const running = ending.follow(adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal));
    await modes.offeredAsync();
    const taken = await modes.chooseAsync(Resources.defaultPermissionMode);
    gate.open();
    await running;
    await adapter.shutdown();

    Assert.isFalse(taken);
  }

  @TestMethod
  public async startsClaudeCodeAgainAfterAModeItNeverAnswered(): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = ClaudeRunningModeTests.query(host, [gate]);
    query.permissionModeGate = new GateStep();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    await using ending = new AdapterEnding(adapter, () => {
      gate.open();
      query.permissionModeGate?.open();
    });
    const listener = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);

    const running = ending.follow(adapter.runTurn(host.createRequest("Start", null, null, null, null, null, Resources.defaultPermissionMode), listener,
      new AbortController().signal));
    await modes.offeredAsync();
    await Assert.throwsAsync(() => modes.chooseAsync(Resources.acceptEditsPermissionMode), TimeoutException);
    gate.open();
    await running;
    ClaudeRunningModeTests.query(host, []);
    const next = await adapter.runTurn(host.createRequest("Again", null, SteeredClaude.session, null, null, null, Resources.defaultPermissionMode),
      new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, next.outcome);
    Assert.areEqual(2, host.factory.queries.length);
    Assert.areEqual(1, query.permissionModeAsks);
  }

  @TestMethod
  public async setsTheNextRepliesModeOnlyOnceALateAnswerToTheLastOnesChoiceIsIn(): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([...SteeredClaude.begin(), ...SteeredClaude.says("Working", [0]), gate, SteeredClaude.ends("Done", [0]),
      new WaitForInputStep(), ...SteeredClaude.says("Again", [1]), SteeredClaude.ends("Done again", [1]), new WaitForCloseStep()]);
    query.permissionModeGate = new GateStep();
    host.factory.next = query;
    const adapter = host.createAdapter();
    const settling = mock.method(ClaudeChat.prototype, "modeSettledAsync");
    await using ending = new AdapterEnding(adapter, () => {
      gate.open();
      query.permissionModeGate?.open();
      settling.mock.restore();
    });
    const listener = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);

    const running = ending.follow(adapter.runTurn(host.createRequest("Start", null, null, null, null, null, Resources.defaultPermissionMode), listener,
      new AbortController().signal));
    await modes.offeredAsync();
    const choosing = modes.chooseAsync(Resources.acceptEditsPermissionMode);
    await ClaudeRunningModeTests.modeAskedAsync(query);
    gate.open();
    await running;
    const earlier = settling.mock.callCount();
    const next = ending.follow(adapter.runTurn(host.createRequest("Again", null, SteeredClaude.session, null, null, null, Resources.defaultPermissionMode),
      new RecordingTurnListener(), new AbortController().signal));
    await Wait.until(() => settling.mock.callCount() > earlier, () => "The next reply never waits for the late answer.");
    query.permissionModeGate.open();
    const taken = await choosing;
    const result = await next;
    await adapter.shutdown();

    Assert.isFalse(taken);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(1, host.factory.queries.length);
    Assert.areEqual(`${Resources.acceptEditsPermissionMode},${Resources.defaultPermissionMode}`, query.permissionModes.join());
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async startsAReplyOfClaudeCodesOwnOnlyOnceTheLastOnesChoiceIsAnsweredAndNeverWithoutTheAnswer(answers: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 2000, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-late", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111",
        [SdkMessages.toolUse("tool-1", "Bash", { command: "npm run check", run_in_background: true })], "claude-opus-5")),
      gate,
      SdkMessages.taskNotification("s-late", "check", "completed", host.directory.resolve("check.output")),
      new StampedStep(SdkMessages.success("s-late", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-late", "Read")),
      new WaitForCloseStep()
    ]);
    query.permissionModeGate = new GateStep();
    const settling = mock.method(ClaudeChat.prototype, "modeSettledAsync");
    await using ending = new AdapterEnding(adapter, () => {
      gate.open();
      query.permissionModeGate?.open();
      settling.mock.restore();
    });
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const follower = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);
    listener.wakeTurn = new WakeTurn({}, false, undefined, Resources.defaultPermissionMode);
    const woken = ending.follow(listener.wakeTurn.follow(follower, new AbortController().signal));

    const running = ending.follow(adapter.runTurn(host.createRequest("Check", null, null, null, null, null, Resources.defaultPermissionMode), listener,
      new AbortController().signal));
    await modes.offeredAsync();
    const earlier = settling.mock.callCount();
    const choosing = modes.chooseAsync(Resources.acceptEditsPermissionMode).catch((error: unknown) => error);
    await ClaudeRunningModeTests.modeAskedAsync(query);
    gate.open();
    await running;
    await Wait.until(() => settling.mock.callCount() > earlier, () => "The woken reply never waits for the late answer.");
    const early = query.inputs.length;
    if (answers)
      query.permissionModeGate.open();
    const chosen = await choosing;
    const wake = await woken;
    await adapter.shutdown();

    Assert.areEqual(1, early);
    Assert.isTrue(answers ? chosen === false : chosen instanceof TimeoutException);
    Assert.areEqual(answers ? TurnOutcome.Completed : TurnOutcome.Interrupted, wake.outcome);
    Assert.areEqual(answers ? 2 : 1, query.inputs.length);
    Assert.areEqual(answers ? `${Resources.acceptEditsPermissionMode},${Resources.defaultPermissionMode}` : "", query.permissionModes.join());
    Assert.areEqual(answers ? "" : Resources.formatClaudeWakeModeRefused(Resources.claudeManualModeName, Resources.claudeModeUnknownCause),
      follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join());
  }

  @TestMethod
  public async takesNoModeWhileClaudeCodeIsPutBackIntoItsPlan(): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = ClaudeRunningModeTests.query(host, [gate]);
    query.permissionModeGate = new GateStep();
    const adapter = host.createAdapter();
    await using ending = new AdapterEnding(adapter, () => {
      gate.open();
      query.permissionModeGate?.open();
    });
    const listener = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);

    const running = ending.follow(adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal));
    await modes.offeredAsync();
    const planning = adapter.plansFirst([SteeredClaude.session]);
    await ClaudeRunningModeTests.modeAskedAsync(query);
    const taken = modes.chooseAsync(Resources.acceptEditsPermissionMode);
    query.permissionModeGate.open();
    await planning;
    const isTaken = await taken;
    gate.open();
    await running;
    await adapter.shutdown();

    Assert.isFalse(isTaken);
    Assert.areEqual(Resources.planPermissionMode, query.permissionModes.join());
  }

  @TestMethod
  public async asksThePersonAboutAPlanWithoutItsText(): Promise<void> {
    using host = new ClaudeTestHost();
    const steps = [new ToolAskStep("ExitPlanMode", {}), new ToolAskStep("ExitPlanMode", { plan: " " })];
    ClaudeRunningModeTests.query(host, steps);
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.claudeDenyDecision;

    await adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual("false,false", listener.asks.map(t => String(t.followsMode)).join());
  }

  @TestMethod
  public async asksThePersonWhileAReplyPlansAgainAndGoesOnInTheChosenModeAfterIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const gates = [new GateStep(), new GateStep()];
    const [planning, working] = gates;
    Assert.isDefined(planning);
    Assert.isDefined(working);
    const query = ClaudeRunningModeTests.query(host, [planning, ClaudeRunningModeTests.askOf("mode"), ...ClaudeRunningModeTests.leavesPlan(), working,
      ClaudeRunningModeTests.askOf("mode")]);
    const adapter = host.createAdapter();
    await using ending = new AdapterEnding(adapter, () => gates.forEach(t => t.open()));
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.claudeAllowDecision;
    const modes = new SwitchedClaude(listener);

    const running = ending.follow(adapter.runTurn(host.createRequest("Start", null, null, null, null, null, Resources.defaultPermissionMode), listener,
      new AbortController().signal));
    await modes.offeredAsync();
    await modes.chooseAsync(Resources.bypassPermissionMode);
    await adapter.plansFirst([SteeredClaude.session]);
    planning.open();
    await Wait.until(() => listener.leftPlans.length === 1, () => `The plan was never left: ${query.permissionModes.join()}`);
    working.open();
    await running;
    await adapter.shutdown();

    Assert.areEqual([Resources.acceptEditsPermissionMode, Resources.planPermissionMode, Resources.acceptEditsPermissionMode].join(),
      query.permissionModes.join());
    Assert.areEqual(Resources.bypassPermissionMode, listener.leftPlans.join());
    Assert.areEqual("false,false,true", listener.asks.map(t => String(t.followsMode)).join());
  }

  @TestMethod
  public async takesNoModeForAReplyThatEndedWhileClaudeCodeWasAsked(): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = ClaudeRunningModeTests.query(host, [gate]);
    query.permissionModeGate = new GateStep();
    const adapter = host.createAdapter();
    await using ending = new AdapterEnding(adapter, () => {
      gate.open();
      query.permissionModeGate?.open();
    });
    const listener = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);

    const running = ending.follow(adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal));
    await modes.offeredAsync();
    const choosing = modes.chooseAsync(Resources.acceptEditsPermissionMode);
    await ClaudeRunningModeTests.modeAskedAsync(query);
    gate.open();
    await running;
    query.permissionModeGate.open();
    const taken = await choosing;
    await adapter.shutdown();

    Assert.isFalse(taken);
  }

  @TestMethod
  public async offersTheChangeInAReplyClaudeCodeStartsOnItsOwnAndGoesOnInItAfterAPlan(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const last = new GateStep();
    await using ending = new AdapterEnding(adapter, () => {
      gate.open();
      last.open();
    });
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-woken", "none", null, []),
      SdkMessages.taskStarted("s-woken", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-woken", "Started")),
      SdkMessages.taskNotification("s-woken", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      gate,
      ...ClaudeRunningModeTests.leavesPlan(),
      last,
      SdkMessages.success("s-woken", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const follower = new RecordingTurnListener();
    follower.defaultDecision = Resources.claudeAllowDecision;
    const modes = new SwitchedClaude(follower);
    listener.wakeTurn = new WakeTurn({}, false, undefined, Resources.acceptEditsPermissionMode);
    const woken = ending.follow(listener.wakeTurn.follow(follower, new AbortController().signal));

    await adapter.runTurn(host.createRequest("Start", null, null, null, null, null, Resources.acceptEditsPermissionMode), listener,
      new AbortController().signal);
    await modes.offeredAsync();
    const taken = await modes.chooseAsync(Resources.defaultPermissionMode);
    await adapter.plansFirst(["s-woken"]);
    gate.open();
    await Wait.until(() => follower.leftPlans.length === 1, () => `The plan was never left: ${query.permissionModes.join()}`);
    last.open();
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.isTrue(taken);
    Assert.areEqual([Resources.defaultPermissionMode, Resources.planPermissionMode, Resources.defaultPermissionMode].join(), query.permissionModes.join());
    Assert.areEqual(Resources.defaultPermissionMode, follower.leftPlans.join());
    Assert.areEqual("open,none", modes.offers.join());
  }

  @TestMethod
  @Timeout(180_000)
  @TestData(Resources.defaultPermissionMode, Resources.acceptEditsPermissionMode, "Write", "true")
  @TestData(Resources.acceptEditsPermissionMode, Resources.defaultPermissionMode, "Write", "true,true")
  @TestData(Resources.defaultPermissionMode, Resources.bypassPermissionMode, "Bash", "true,true")
  public async decidesTheNextRequestOfARealClaudeCodeByTheModeChosenWhileOneIsOpen(started: string, chosen: string, next: string,
    follows: string): Promise<void> {
    using host = new ClaudeTestHost();
    using sandbox = new ProviderSandbox(host.directory);
    await using model = await ScriptedMessagesServer.start();
    const second = next === "Write" ? { file_path: host.directory.resolve("second.txt"), content: "second" }
      : { command: "node -p 22", description: "second.txt" };
    model.answer = (tools, conversation) => {
      if (!tools.includes("Bash"))
        return [{ type: "text", text: "Title" }];
      if (!conversation.includes("toolu_"))
        return [model.toolUse("Bash", { command: "node -p 11", description: "First" })];
      return conversation.includes("second.txt") ? [{ type: "text", text: "Done." }] : [model.toolUse(next, second)];
    };
    const listener = new RecordingTurnListener();
    const held = Promise.withResolvers<string>();
    listener.heldDecisions.push(held.promise);
    const modes = new SwitchedClaude(listener);
    const exits: Promise<unknown>[] = [];
    const starter = new WatchingProcessStarter((_, process) => exits.push(ending.follow(process.hasExited ? Promise.resolve()
      : once(process, Resources.exitEvent))), sandbox);
    const adapter = new ClaudeAdapter(ClaudeRunningModeTests.realClaude(), sandbox.environment, "0.0.1-test", new AgentSdkQueryFactory(starter),
      new CommandRunner(sandbox), new UntimedVersionReader(sandbox), host.timings, undefined, undefined, undefined, sandbox.homeDirectory);
    await using ending = new AdapterEnding(adapter, () => held.resolve(Resources.claudeDenyDecision));
    const request = host.createRequest("Hello", host.createProvider().withServerAddress(model.address), null, LocalChatServer.MODEL, null, null, started,
      ClaudeRunningModeTests.outputTokens);

    const running = ending.follow(Wait.namedAsync("The real Claude Code's turn did not end.",
      () => adapter.runTurn(request, listener, new AbortController().signal)));
    await Wait.untilOrSettled(() => listener.asks.length === 1, running);
    const isFirst = listener.asks[0]?.summary === "Bash: node -p 11";
    const taken = await modes.chooseAsync(chosen);
    held.resolve(isFirst ? Resources.claudeAllowDecision : Resources.claudeDenyDecision);
    const result = await running;
    await adapter.shutdown();
    await Promise.all(exits);

    Assert.areEqual(TurnOutcome.Completed, result.outcome, String(result.error));
    Assert.isTrue(isFirst, listener.asks[0]?.summary);
    Assert.isTrue(taken);
    Assert.areEqual(follows, listener.asks.map(t => String(t.followsMode)).join(), listener.asks.map(t => t.summary).join("|"));
  }

  private static modeAskedAsync(query: FakeClaudeQuery): Promise<void> {
    return Wait.within(query.permissionModeAsked.promise, ClaudeRunningModeTests.askLimit, () => "Claude Code was never asked for the mode.");
  }

  private static query(host: ClaudeTestHost, steps: readonly FakeQueryStep[]): FakeClaudeQuery {
    const query = new FakeClaudeQuery([...SteeredClaude.begin(), ...SteeredClaude.says("Working", [0]), ...steps, SteeredClaude.ends("Done", [0]),
      new WaitForCloseStep()]);
    host.factory.next = query;
    return query;
  }

  private static leavesPlan(): readonly FakeQueryStep[] {
    const plan = { plan: "# Move the cache" };
    return [SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.toolUse("tu-plan", "ExitPlanMode", plan)], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", plan, "tu-plan"),
      SdkMessages.user("55555555-5555-5555-5555-555555555555", [SdkMessages.toolResult("tu-plan", "User has approved your plan.")])];
  }

  private static askOf(type: string | null): ToolAskStep {
    const step = new ToolAskStep("Bash", { command: "npm test" });
    if (!Object.isNull(type))
      step.decisionReasonType = type;
    return step;
  }

  private static realClaude(): ProcessCommand {
    const folder = dirname(createRequire(import.meta.url).resolve(`@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/package.json`));
    return new ProcessCommand(join(folder, process.platform === "win32" ? "claude.exe" : "claude"), []);
  }
}
