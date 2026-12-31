/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod, Timeout } from "@noldova/context.testing";
import { TurnOutcome, WakeTurn } from "@noldova/teamrun.core";
import { AgentSdkQueryFactory, ClaudeAdapter, ProcessCommand, Resources } from "@noldova/teamrun.providers";

import { ClaudeTestHost } from "../../fixtures/claude-test-host.fixture.js";
import { FakeClaudeQuery, type FakeQueryStep } from "../../fixtures/fake-claude-query.fixture.js";
import { GateStep } from "../../fixtures/gate-step.fixture.js";
import { ListedTurnListener } from "../../fixtures/listed-turn-listener.fixture.js";
import { LocalChatServer } from "../../fixtures/local-chat-server.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { ScriptedMessagesServer } from "../../fixtures/scripted-messages-server.fixture.js";
import { SdkMessages } from "../../fixtures/sdk-messages.fixture.js";
import { StampedStep } from "../../fixtures/stamped-step.fixture.js";
import { SteeredClaude } from "../../fixtures/steered-claude.fixture.js";
import { SwitchedClaude } from "../../fixtures/switched-claude.fixture.js";
import { ToolAskStep } from "../../fixtures/tool-ask-step.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { WaitForCloseStep } from "../../fixtures/wait-for-close-step.fixture.js";
import { WaitForInputStep } from "../../fixtures/wait-for-input-step.fixture.js";
import { WatchingProcessStarter } from "../../fixtures/watching-process-starter.fixture.js";

@TestClass
export class ClaudeRunningModeTests {
  private static readonly outputTokens: number = 32_768;
  private static readonly firstCommand: string = "node -p 11";
  private static readonly secondCommand: string = "node -p 22";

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
    const listener = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);

    const running = adapter.runTurn(host.createRequest("Start", null, null, null, null, null, started), listener, new AbortController().signal);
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
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.claudeDenyDecision;
    const modes = new SwitchedClaude(listener);

    const running = adapter.runTurn(host.createRequest("Start", null, null, null, null, null, started), listener, new AbortController().signal);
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
  public async asksThePersonAgainOnceAutoFollowsBypass(): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    ClaudeRunningModeTests.query(host, [gate, ClaudeRunningModeTests.askOf("mode")]);
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.claudeDenyDecision;
    const modes = new SwitchedClaude(listener);

    const running = adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
    await modes.offeredAsync();
    await modes.chooseAsync(Resources.bypassPermissionMode);
    const taken = await modes.chooseAsync(Resources.autoPermissionMode);
    gate.open();
    await running;
    await adapter.shutdown();

    Assert.isFalse(taken);
    Assert.areEqual(1, listener.asks.length);
  }

  @TestMethod
  public async goesBackToBypassItselfInASessionThatStartedInIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = ClaudeRunningModeTests.query(host, [gate]);
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);

    const running = adapter.runTurn(host.createRequest("Start", null, null, null, null, null, Resources.bypassPermissionMode), listener,
      new AbortController().signal);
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
  public async allowsInBypassOnlyWhatItsModeAsksAndLeavesEveryOtherKindToThePerson(type: string | null, isRule: boolean, needsPerson: boolean,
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
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.claudeDenyDecision;
    const modes = new SwitchedClaude(listener);

    const running = adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
    await modes.offeredAsync();
    await modes.chooseAsync(Resources.bypassPermissionMode);
    gate.open();
    await running;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([asks ? 1 : 0, asks ? "deny" : "allow"]), JSON.stringify([listener.asks.length, step.result?.behavior]));
    Assert.areEqual(asks ? "false" : "", listener.asks.map(t => String(t.followsMode)).join());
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
  @TestData(false)
  @TestData(true)
  public async asksThePersonAgainOnceAStricterModeFollowsBypassEvenWhenClaudeCodeRefusesIt(refuses: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = ClaudeRunningModeTests.query(host, [gate, ClaudeRunningModeTests.askOf("mode")]);
    if (refuses)
      query.permissionModeFailures.set(Resources.defaultPermissionMode, new Error("Fixture refuses"));
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.defaultDecision = Resources.claudeAllowDecision;
    const modes = new SwitchedClaude(listener);

    const running = adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
    await modes.offeredAsync();
    await modes.chooseAsync(Resources.bypassPermissionMode);
    const taken = await modes.chooseAsync(Resources.defaultPermissionMode).catch(() => false);
    gate.open();
    await running;
    await adapter.shutdown();

    Assert.areEqual(!refuses, taken);
    Assert.areEqual(1, listener.asks.length);
  }

  @TestMethod
  public async takesNoModeForAReplyThatEndedWhileClaudeCodeWasAsked(): Promise<void> {
    using host = new ClaudeTestHost();
    const gate = new GateStep();
    const query = ClaudeRunningModeTests.query(host, [gate]);
    query.permissionModeGate = new GateStep();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const modes = new SwitchedClaude(listener);

    const running = adapter.runTurn(host.createRequest("Start"), listener, new AbortController().signal);
    await modes.offeredAsync();
    const choosing = modes.chooseAsync(Resources.acceptEditsPermissionMode);
    await query.permissionModeAsked.promise;
    gate.open();
    await running;
    query.permissionModeGate.open();
    const taken = await choosing;
    await adapter.shutdown();

    Assert.isFalse(taken);
  }

  @TestMethod
  public async offersTheChangeInAReplyClaudeCodeStartsOnItsOwn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-woken", "none", null, []),
      SdkMessages.taskStarted("s-woken", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-woken", "Started")),
      SdkMessages.taskNotification("s-woken", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      gate,
      SdkMessages.success("s-woken", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const follower = new RecordingTurnListener();
    const modes = new SwitchedClaude(follower);
    listener.wakeTurn = new WakeTurn({}, false, undefined, Resources.defaultPermissionMode);
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(host.createRequest("Start", null, null, null, null, null, Resources.defaultPermissionMode), listener, new AbortController().signal);
    await modes.offeredAsync();
    const taken = await modes.chooseAsync(Resources.acceptEditsPermissionMode);
    gate.open();
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.isTrue(taken);
    Assert.areEqual(Resources.acceptEditsPermissionMode, query.permissionModes.at(-1));
    Assert.areEqual("open,none", modes.offers.join());
  }

  @TestMethod
  @Timeout(180_000)
  @TestData(Resources.defaultPermissionMode, Resources.acceptEditsPermissionMode, "Write", 1)
  @TestData(Resources.acceptEditsPermissionMode, Resources.defaultPermissionMode, "Write", 2)
  @TestData(Resources.defaultPermissionMode, Resources.bypassPermissionMode, "Bash", 1)
  @TestData(Resources.defaultPermissionMode, Resources.defaultPermissionMode, "Bash", 2)
  public async decidesTheNextRequestOfARealClaudeCodeByTheModeChosenWhileOneIsOpenAsync(started: string, chosen: string, next: string,
    asks: number): Promise<void> {
    using host = new ClaudeTestHost();
    await using model = await ScriptedMessagesServer.start();
    const written = host.directory.resolve("second.txt");
    const home = host.directory.resolve("home");
    mkdirSync(home);
    const second = next === "Write" ? { file_path: written, content: "second" }
      : { command: ClaudeRunningModeTests.secondCommand, description: "second.txt" };
    model.answer = (tools, conversation) => {
      if (!tools.includes("Bash"))
        return [{ type: "text", text: "Title" }];
      if (!conversation.includes("toolu_"))
        return [model.toolUse("Bash", { command: ClaudeRunningModeTests.firstCommand, description: "First" })];
      return conversation.includes("second.txt") ? [{ type: "text", text: "Done." }] : [model.toolUse(next, second)];
    };
    const listener = new ListedTurnListener([`Bash: ${ClaudeRunningModeTests.firstCommand}`, `Bash: ${ClaudeRunningModeTests.secondCommand}`,
      `Write: ${written}`]);
    const held = Promise.withResolvers<string>();
    listener.heldDecision = held.promise;
    const modes = new SwitchedClaude(listener);
    const exits: Promise<unknown>[] = [];
    const starter = new WatchingProcessStarter((_, process) => exits.push(process.hasExited ? Promise.resolve() : once(process, Resources.exitEvent)));
    const adapter = new ClaudeAdapter(new ProcessCommand(ClaudeRunningModeTests.realClaude(), []),
      { ...process.env, HOME: home, USERPROFILE: home }, "0.0.1-test", new AgentSdkQueryFactory(starter), host.runner, host.versionReader, host.timings);
    const request = host.createRequest("Hello", host.createProvider().withServerAddress(model.address), null, LocalChatServer.MODEL, null, null, started,
      ClaudeRunningModeTests.outputTokens);

    const running = Wait.namedAsync("The real Claude Code's turn did not end.", () => adapter.runTurn(request, listener, new AbortController().signal));
    await Wait.untilOrSettled(() => listener.asks.length === 1, running);
    const taken = await modes.chooseAsync(chosen);
    held.resolve(Resources.claudeAllowDecision);
    const result = await running;
    await adapter.shutdown();
    await Promise.all(exits);

    Assert.areEqual(TurnOutcome.Completed, result.outcome, String(result.error));
    Assert.isTrue(taken);
    Assert.areEqual(String.empty, listener.refused.join("|"));
    Assert.areEqual(asks, listener.asks.length, listener.asks.map(t => t.summary).join("|"));
  }

  private static query(host: ClaudeTestHost, steps: readonly FakeQueryStep[]): FakeClaudeQuery {
    const query = new FakeClaudeQuery([...SteeredClaude.begin(), ...SteeredClaude.says("Working", [0]), ...steps, SteeredClaude.ends("Done", [0]),
      new WaitForCloseStep()]);
    host.factory.next = query;
    return query;
  }

  private static askOf(type: string | null): ToolAskStep {
    const step = new ToolAskStep("Bash", { command: "npm test" });
    if (!Object.isNull(type))
      step.decisionReasonType = type;
    return step;
  }

  private static realClaude(): string {
    const folder = dirname(createRequire(import.meta.url).resolve(`@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/package.json`));
    return join(folder, process.platform === "win32" ? "claude.exe" : "claude");
  }
}
