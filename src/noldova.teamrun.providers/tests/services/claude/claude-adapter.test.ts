/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { UUID } from "node:crypto";
import { once } from "node:events";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { createRequire } from "node:module";
import { delimiter, dirname, join, relative } from "node:path";
import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";

import type {
  AccountInfo, ApiKeySource, EffortLevel, HookJSONOutput, McpSetServersResult, ModelInfo, Options, SDKAssistantMessage, SDKResultMessage, SDKSystemMessage, Settings
} from "@anthropic-ai/claude-agent-sdk";

import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod, Timeout } from "@noldova/context.testing";
import {
  CheckerReach,
  Resources as CoreResources, ForkRequest, type IProviderApiKeys, ModeCeiling, NodeTimer, SessionCarry, SessionTokens, SharedMcpFailureKind, SharedMcpValues, TimeoutException,
  SummaryTurn, TitleTurn, TurnMemory, TurnOutcome, TurnRequest, type TurnResult, TurnTools, WakeReach, WakeTurn, WorkCheckException,
  RemovedApiKeyDigest, type SignInCheck
} from "@noldova/teamrun.core";
import { ApiKeyVendor, AuthStatus, BackgroundTaskStatus, ChatMemberSettings, ClaudeKeyGate, DetailKind, ErrorCode, MessageAttachment, type OwnMcpServer, type PlanWindow,
  Provider, ProviderAbility, ProviderModel, ReplyPlan, type ReplyUsage, RequestedSettings, Resources as ProtocolResources, SharedMcpHeader, SharedMcpServerDefinition,
  SharedMcpTransport
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";
import { AgentSdkQueryFactory, ClaudeAdapter, ClaudeMemoryFolder, ClaudeProjectSetup, CommandRunner, Deadline, InvalidOperationException, ProcessCommand,
  ProviderAbilityTable, ProviderRefusedException, ProviderStoppedException, ProviderTimings, Resources, SharedMcpLaunch, StartedProcess,
  ToolsUnavailableException } from "@noldova/teamrun.providers";

import { AbortRecordingQueryFactory } from "../../fixtures/abort-recording-query-factory.fixture.js";
import { AbilityChecks } from "../../fixtures/ability-checks/ability-checks.fixture.js";
import { TurnAbilityProbes } from "../../fixtures/ability-checks/turn-ability-probes.fixture.js";
import { ClaudeModelListRecording } from "../../fixtures/claude-model-list.recording.js";
import { ClaudeTestHost } from "../../fixtures/claude-test-host.fixture.js";
import { CountingMcpServer } from "../../fixtures/counting-mcp-server.fixture.js";
import { FakeClaudeQuery, type FakeQueryStep } from "../../fixtures/fake-claude-query.fixture.js";
import { FailureStep } from "../../fixtures/failure-step.fixture.js";
import { FinishedReplies } from "../../fixtures/finished-replies.fixture.js";
import { FixedApiKeys } from "../../fixtures/fixed-api-keys.fixture.js";
import { GateStep } from "../../fixtures/gate-step.fixture.js";
import { KeyCommandRun } from "../../fixtures/key-command-run.fixture.js";
import { HeldCommand } from "../../fixtures/held-command.fixture.js";
import { HeldSecretWait } from "../../fixtures/held-secret-wait.fixture.js";
import { IdleLimit } from "../../fixtures/idle-limit.fixture.js";
import { GivenProcessStarter } from "../../fixtures/given-process-starter.fixture.js";
import { ProviderSandbox } from "../../fixtures/provider-sandbox.fixture.js";
import { UntimedVersionReader } from "../../fixtures/untimed-version-reader.fixture.js";
import { LocalChatServer } from "../../fixtures/local-chat-server.fixture.js";
import { NamedApiKeys } from "../../fixtures/named-api-keys.fixture.js";
import { ProgramRecorder } from "../../fixtures/program-recorder.fixture.js";
import { PromptHookStep } from "../../fixtures/prompt-hook-step.fixture.js";
import { RealProgram } from "../../fixtures/real-program.fixture.js";
import { RecordingModelServer } from "../../fixtures/recording-model-server.fixture.js";
import { ScriptedMessagesServer } from "../../fixtures/scripted-messages-server.fixture.js";
import { OfferedSettingsCase } from "../../fixtures/offered-settings-case.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { RecordingMcpEndpoint } from "../../fixtures/recording-mcp-endpoint.fixture.js";
import { ProcessExit } from "../../../src/models/process-exit.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { RunningProgramsStarter } from "../../fixtures/running-programs-starter.fixture.js";
import { SdkMessages } from "../../fixtures/sdk-messages.fixture.js";
import { StampedStep } from "../../fixtures/stamped-step.fixture.js";
import { SteeredClaude } from "../../fixtures/steered-claude.fixture.js";
import { SteeredTool } from "../../fixtures/steered-tool.fixture.js";
import { StampedVersionReader } from "../../fixtures/stamped-version-reader.fixture.js";
import { StepLimitRun } from "../../fixtures/step-limit-run.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { TestSteps } from "../../fixtures/test-steps.fixture.js";
import { ToolAskStep } from "../../fixtures/tool-ask-step.fixture.js";
import { TestProgram } from "../../fixtures/test-program.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { WaitForCloseStep } from "../../fixtures/wait-for-close-step.fixture.js";
import { WaitForInputStep } from "../../fixtures/wait-for-input-step.fixture.js";
import { WaitForInterruptStep } from "../../fixtures/wait-for-interrupt-step.fixture.js";
import { WatchingProcessStarter } from "../../fixtures/watching-process-starter.fixture.js";

@TestClass
export class ClaudeAdapterTests {
  private static readonly TIPS: Settings["spinnerTipsOverride"] = { excludeDefault: true, tips: ["TeamRun"] };

  @TestMethod
  public async refusesToContinueAnInterruptedReplyInAFreshSession(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const session = "gone";
    host.factory.next = new FakeClaudeQuery([SdkMessages.failure(session, "error_during_execution", ["No conversation found with session ID: gone"])]);
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("fresh", "none", null, []), SdkMessages.success("fresh", "ok")]));
    const listener = new RecordingTurnListener();
    const request = ClaudeAdapterTests.resumeRequest(host, session).continueIn(session);

    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual(session, result.nativeSessionId);
    Assert.isFalse(result.isSent);
    Assert.areEqual(0, listener.starts.length);
  }

  @TestMethod
  public async reportsTheProgramsExitDuringAReplyWhenOutputEndsFirst(): Promise<void> {
    using host = new ClaudeTestHost();
    const session = "12345678-1234-4123-8123-123456789012";
    const started = new StartedProcess();
    const output = new PassThrough();
    const errors = new PassThrough();
    started.listen(output, errors);
    createInterface({ input: started.stdin }).on("line", line => {
      const message = JsonReader.parse(line);
      if (message.readString("type") === "control_request") {
        const response = { subtype: "success", request_id: message.readString("request_id"), response: {} };
        output.write(JSON.stringify({ type: "control_response", response }) + "\n");
      }
      else if (message.readString("type") === "user")
        output.write(JSON.stringify(SdkMessages.init(session, "none", "medium", [])) + "\n");
    });
    const adapter = new ClaudeAdapter(new ProcessCommand(ClaudeTestHost.FAKE_CLAUDE_PATH, []), {}, "0.0.1-test",
      new AgentSdkQueryFactory(new GivenProcessStarter(started)), host.runner, host.versionReader, host.timings);
    const listener = new RecordingTurnListener();

    const run = adapter.runTurn(host.createRequest("Hello"), listener, new AbortController().signal);
    await Wait.untilOrSettled(() => listener.starts.length > 0, run);
    const closed = once(started, "close");
    output.end();
    started.end(0, null);
    const result = await run;
    const exits = [...listener.programExits];
    await closed;
    errors.end();
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual(session, result.nativeSessionId, result.error ?? String.empty);
    Assert.areEqual(JSON.stringify([new ProcessExit(0, null)]), JSON.stringify(exits));
    Assert.areEqual(1, listener.programExits.length);
  }

  @TestMethod
  @TestData(null)
  @TestData(143)
  @TestData(0)
  @TestData(1)
  public async reportsTheProgramsExitDuringAReply(code: number | null): Promise<void> {
    using host = new ClaudeTestHost();
    const programs = new ProgramRecorder();
    const environment = { ...process.env, TEAMRUN_FAKE_CLAUDE_TURN: "control", TEAMRUN_FAKE_CLAUDE_STDIN: host.directory.resolve("received"),
      TEAMRUN_FAKE_CLAUDE_EXIT: String(code ?? "hold") };
    const adapter = new ClaudeAdapter(new ProcessCommand(ClaudeTestHost.FAKE_CLAUDE_PATH, []), environment, "0.0.1-test",
      new AgentSdkQueryFactory(programs.wrap(new RunningProgramsStarter())), host.runner, host.versionReader, host.timings);
    const listener = new RecordingTurnListener();

    const run = adapter.runTurn(host.createRequest("Hello"), listener, new AbortController().signal);
    if (Object.isNull(code)) {
      await Wait.untilOrSettled(() => listener.starts.length > 0, run);
      const server = programs.started[0];
      Assert.isDefined(server);
      Assert.isTrue(TestProgram.end(server.processId));
    }
    const result = await run;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual("12345678-1234-4123-8123-123456789012", result.nativeSessionId);
    const expected = Object.isNull(code) ? process.platform === "win32" ? new ProcessExit(1, null) : new ProcessExit(null, "SIGTERM") : new ProcessExit(code, null);
    Assert.areEqual(JSON.stringify([expected]), JSON.stringify(listener.programExits), programs.closed.map(t => t.stderr).join("\n"));
  }

  @TestMethod
  public async readsTheFolderWithThreeToolsAndTheFileRulesOnlyForACheckersTurn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), "{}");
    const plain = host.createRequest("Read", provider);
    const seen: (Options | undefined)[] = [];
    for (const request of [TurnRequest.reading(plain.provider, plain.workingDirectory, plain.prompt, plain.requested, null, "Read"), plain]) {
      host.factory.next = new FakeClaudeQuery([...request === plain ? [] : ClaudeAdapterTests.gateSteps(), SdkMessages.init("s-read", "none", null, []),
        SdkMessages.success("s-read", "done")]);
      const { outcome } = await adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal);
      Assert.areEqual(TurnOutcome.Completed, outcome);
      seen.push(host.factory.lastOptions);
    }
    await adapter.shutdown();
    const rules = seen.map(t => (t?.disallowedTools ?? []).filter(u => u.startsWith("Read(")).join());

    Assert.areEqual(Resources.claudeSecretFileRules.join(), rules[0]);
    Assert.isTrue(["Read(**/*.env)", "Read(//**/*.env)", "Read(**/.ssh/**)"].every(t => Resources.claudeSecretFileRules.includes(t)));
    Assert.areEqual("", rules[1]);
    Assert.areEqual('[["Read","Glob","Grep"],null]', JSON.stringify(seen.map(t => t?.tools ?? null)));
    Assert.areEqual("true false", seen.map(t => t?.extraArgs?.["restricted"] === null).join(" "));
    Assert.areEqual("true false", seen.map(t => t?.strictMcpConfig).join(" "));
    Assert.areEqual("true false", seen.map(t => t?.settingSources?.length === 0).join(" "));
    Assert.areEqual("true false", seen.map(t => t?.env?.["CLAUDE_CODE_DISABLE_ATTACHMENTS"] === "1").join(" "));
  }

  private static gateSteps(changes: Partial<SDKSystemMessage> = {}): FakeQueryStep[] {
    return [new PromptHookStep("Ready to check?"), ...ClaudeAdapterTests.unblockedSteps({ num_turns: 0 }, changes)];
  }

  private static unblockedSteps(result: object, changes: Partial<SDKSystemMessage> = {}): FakeQueryStep[] {
    return [{ ...SdkMessages.init("s-read", "none", null, []), tools: ["Grep", "Read", "Glob"], permissionMode: "plan", ...changes },
      { ...SdkMessages.success("s-read", ""), ...result }, SdkMessages.sessionState("s-read", "idle")];
  }

  private static gatedQuery(...after: readonly FakeQueryStep[]): FakeClaudeQuery {
    return new FakeClaudeQuery([new WaitForInputStep(), ...ClaudeAdapterTests.gateSteps(), new WaitForInputStep(), ...after]);
  }

  private static readingOf(host: ClaudeTestHost, resume: string | null = null, confirm: (() => Promise<void>) | null = null): TurnRequest {
    const plain = host.createRequest("The change");
    return TurnRequest.reading(null, plain.workingDirectory, "The change", plain.requested, resume, "The change", confirm);
  }

  @TestMethod
  @TestData("a turn", true, { num_turns: 1 })
  @TestData("no count", true, { num_turns: undefined })
  @TestData("no blocked question", false, { num_turns: 0 })
  public async sendsNothingWhenTheFirstQuestionWasNotBlocked(what: string, isBlocked: boolean, result: object): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), ...isBlocked ? [new PromptHookStep("Ready to check?")] : [],
      ...ClaudeAdapterTests.unblockedSteps(result), new WaitForCloseStep()]);

    const error = await Assert.throwsAsync(() => adapter.runTurn(ClaudeAdapterTests.readingOf(host), new RecordingTurnListener(), new AbortController().signal),
      WorkCheckException);
    await adapter.shutdown();

    Assert.areEqual(`${what}: Claude Code didn't start the way a check needs it, so TeamRun sent it nothing. Ready to check?`,
      `${what}: ${error.message} ${host.factory.promptTexts.join()}`);
  }

  @TestMethod
  public async sendsOnlyTheFirstQuestionWhenTheChangeMayNoLongerGoOnceTheProgramHasStarted(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const started = new GateStep();
    const query = new FakeClaudeQuery([new WaitForInputStep(), started, ...ClaudeAdapterTests.gateSteps(), new WaitForCloseStep()]);
    host.factory.next = query;
    let isPrivate = false;

    const running = Assert.throwsAsync(() => adapter.runTurn(ClaudeAdapterTests.readingOf(host, null, () => isPrivate
      ? Promise.reject(new WorkCheckException("The folder is private.")) : Promise.resolve()), new RecordingTurnListener(), new AbortController().signal),
    WorkCheckException);
    await started.reached;
    isPrivate = true;
    started.open();
    const error = await running;
    await adapter.shutdown();

    Assert.areEqual("The folder is private. Ready to check?", `${error.message} ${host.factory.promptTexts.join()}`);
    Assert.isTrue(query.closeCount > 0);
  }

  @TestMethod
  public async asksAgainWhetherTheChangeMayGoWhenTheProgramStartsAgain(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = ClaudeAdapterTests.gatedQuery(new FailureStep(new Error("The program ended.")));
    host.factory.queued.push(ClaudeAdapterTests.gatedQuery(SdkMessages.init("s-read", "none", null, []), SdkMessages.success("s-read", "done")));
    const seen: string[] = [];

    const error = await Assert.throwsAsync(() => adapter.runTurn(ClaudeAdapterTests.readingOf(host, "s-read", () => {
      seen.push(host.factory.promptTexts.join());
      return seen.length === 1 ? Promise.resolve() : Promise.reject(new WorkCheckException("The folder is private."));
    }), new RecordingTurnListener(), new AbortController().signal), WorkCheckException);
    await adapter.shutdown();

    Assert.areEqual("The folder is private.", error.message);
    Assert.areEqual("Ready to check?|Ready to check?,The change,Ready to check?", seen.join("|"));
    Assert.areEqual("Ready to check?,The change,Ready to check?", host.factory.promptTexts.join());
  }

  @TestMethod
  public async asksTheCheckersQuestionOnlyAfterTheProgramToldHowItStarted(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), ...ClaudeAdapterTests.gateSteps(), new WaitForInputStep(),
      SdkMessages.init("s-read", "none", null, []), SdkMessages.success("s-read", "done")]);
    host.factory.next = query;
    const plain = host.createRequest("The change");

    const result = await adapter.runTurn(TurnRequest.reading(null, plain.workingDirectory, "The change", plain.requested, null, "The change"),
      new RecordingTurnListener(), new AbortController().signal);
    const [hook] = host.factory.lastOptions?.hooks?.UserPromptSubmit?.[0]?.hooks ?? [];
    const answers: (HookJSONOutput | undefined)[] = [];
    for (const prompt of ["Ready to check?", "The change"])
      answers.push(await hook?.({ hook_event_name: "UserPromptSubmit", prompt, session_id: "s-read", transcript_path: "", cwd: "" }, undefined,
        { signal: new AbortController().signal }));
    await adapter.shutdown();

    Assert.areEqual("Completed Ready to check?,The change", `${result.outcome} ${host.factory.promptTexts.join()}`);
    Assert.areEqual(JSON.stringify([{ decision: "block", reason: "TeamRun only reads how Claude Code started.",
      hookSpecificOutput: { hookEventName: "UserPromptSubmit", suppressOriginalPrompt: true } }, {}]), JSON.stringify(answers));
  }

  @TestMethod
  @TestData("another tool", { tools: ["Read", "Glob", "Grep", "Bash"] })
  @TestData("a tool less", { tools: ["Read", "Glob"] })
  @TestData("another mode", { permissionMode: "default" })
  @TestData("a server", { mcp_servers: [{ name: "made-up", status: "connected" }] })
  @TestData("no start", null)
  public async sendsNothingToAProgramThatStartedInAnotherWay(what: string, changes: Partial<SDKSystemMessage> | null): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery(Object.isNull(changes) ? [] : [...ClaudeAdapterTests.gateSteps(changes), new WaitForCloseStep()]);
    host.factory.next = query;
    const plain = host.createRequest("The change");

    const error = await Assert.throwsAsync(() => adapter.runTurn(TurnRequest.reading(null, plain.workingDirectory, "The change", plain.requested, null,
      "The change"), new RecordingTurnListener(), new AbortController().signal), WorkCheckException);
    await adapter.shutdown();

    Assert.areEqual(`${what}: Claude Code didn't start the way a check needs it, so TeamRun sent it nothing.`, `${what}: ${error.message}`);
    Assert.isFalse(host.factory.promptTexts.includes("The change"));
    Assert.isTrue(query.closeCount > 0);
  }

  @TestMethod
  public async waitsOnlySoLongForTheProgramToTellHowItStarted(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), new WaitForCloseStep()]);
    host.factory.next = query;
    const plain = host.createRequest("The change");

    const running = Assert.throwsAsync(() => adapter.runTurn(TurnRequest.reading(null, plain.workingDirectory, "The change", plain.requested, null,
      "The change"), new RecordingTurnListener(), new AbortController().signal), WorkCheckException);
    await Wait.until(() => host.factory.promptTexts.length === 1, "The program got no first question.");
    host.timer.advance(host.timings.initializeTimeout);
    await running;
    await adapter.shutdown();

    Assert.areEqual("Ready to check? 1", `${host.factory.promptTexts.join()} ${query.closeCount}`);
  }

  @TestMethod
  @TestData("2.1.357 (Claude Code)", "darwin", CheckerReach.None)
  @TestData("2.1.358 (Claude Code)", "darwin", CheckerReach.Folder)
  @TestData("2.2.0 (Claude Code)", "darwin", CheckerReach.Folder)
  @TestData("unknown", "darwin", CheckerReach.None)
  @TestData("2.2.0 (Claude Code)", "linux", CheckerReach.None)
  @TestData("2.2.0 (Claude Code)", "win32", CheckerReach.None)
  public async checksOnlyWithAVersionAndOnASystemThatKeepTheFileRules(version: string, platform: string, reach: CheckerReach): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CLAUDE_VERSION: version }, host.command, host.timings, undefined, null, undefined,
      platform);

    Assert.areEqual(`${version} ${platform} ${reach}`, `${version} ${platform} ${await adapter.checkerReachAsync()}`);
    await adapter.shutdown();
  }

  @TestMethod
  public async checksNothingWhereItIsNotInstalled(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(host.environment, null, host.timings, undefined, null, undefined, "darwin");

    Assert.areEqual(CheckerReach.None, await adapter.checkerReachAsync());
    await adapter.shutdown();
  }

  @TestMethod
  public async turnsItsOwnSubAgentToolsOffForATurnThatDelegatesNothingAndLeavesThemOnOtherwise(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), "{}");
    const disallowed: (string | null)[] = [];
    for (const [delegates, own] of [[false, false], [false, true], [true, true]]) {
      const plain = host.createRequest("Brief", own ? provider.withOwnMcpServers(true) : provider);
      host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-sub", "none", null, []), SdkMessages.success("s-sub", "done")]);
      await adapter.runTurn(new TurnRequest(plain.provider, plain.workingDirectory, plain.prompt, plain.requested, null, [], null, null, {}, false, null, [],
        null, undefined, undefined, null, false, null, false, null, [], null, delegates), new RecordingTurnListener(), new AbortController().signal);
      disallowed.push(host.factory.lastOptions?.disallowedTools?.join(",") ?? null);
    }
    await adapter.shutdown();

    const off = "Agent,Task,Workflow,RemoteTrigger,Skill";
    Assert.areEqual(JSON.stringify([`mcp__*,${off}`, off, ""]), JSON.stringify(disallowed));
  }

  @TestMethod
  public async offKeepsThePersonsServersAndConnectorsOutOfTheTurnAndOnPassesThePersonsServersAndAsksForTheirTools(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const off = host.createProvider();
    mkdirSync(off.profileDir, { recursive: true });
    writeFileSync(join(off.profileDir, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "docs" }, teamrun: { url: "http://127.0.0.1/mcp" }, broken: "text", list: [] } }));
    const denied = new ToolAskStep("mcp__docs__read", {}, "tu-off");
    const offQuery = new FakeClaudeQuery([SdkMessages.init("s-off", "none", null, []), denied, SdkMessages.success("s-off", "done")]);
    host.factory.next = offQuery;
    await adapter.runTurn(host.createRequest("Off", off), new RecordingTurnListener(), new AbortController().signal);
    const offOptions = host.factory.lastOptions;
    const offServers = JSON.stringify(offQuery.servers);

    const asked = new ToolAskStep("mcp__docs__read", {}, "tu-on");
    const connector = new ToolAskStep("mcp__claude_ai_Files__list", {}, "tu-connector");
    const onQuery = new FakeClaudeQuery([SdkMessages.init("s-on", "none", null, []), asked, connector, SdkMessages.success("s-on", "done")]);
    host.factory.next = onQuery;
    const listener = new RecordingTurnListener();
    await adapter.runTurn(host.createRequest("On", off.withOwnMcpServers(true)), listener, new AbortController().signal);
    const onOptions = host.factory.lastOptions;
    await adapter.shutdown();

    Assert.isTrue(offOptions?.strictMcpConfig ?? false);
    Assert.areEqual("mcp__*", offOptions?.disallowedTools?.join(","));
    Assert.areEqual("[]", offServers);
    Assert.areEqual(JSON.stringify({ behavior: "deny", message: CoreResources.claudeOtherMcpToolDenied }), JSON.stringify(denied.result));
    Assert.isFalse(onOptions?.strictMcpConfig ?? true);
    Assert.areEqual("user", onOptions?.settingSources?.join(","));
    Assert.areEqual(0, onOptions?.disallowedTools?.length);
    Assert.areEqual("{}", JSON.stringify(onOptions?.mcpServers));
    Assert.areEqual(JSON.stringify([{ docs: { command: "docs", env: { TEAMRUN_SENDER_TOKEN: "" } } }]), JSON.stringify(onQuery.servers));
    Assert.areEqual(JSON.stringify(["mcp__docs__read", "mcp__claude_ai_Files__list"]), JSON.stringify(listener.asks.map(t => t.nativeKind)));
  }

  @TestMethod
  public async carriesWhyClaudeCodeAsksInTheAsksPayloadAndNoReasonWhenItGivesNone(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const safety = new ToolAskStep("Bash", { command: "rm -rf build" }, "tu-safety");
    safety.decisionReason = "\u001b[31mThis command\u001b[0m may\n remove files";
    const ruled = new ToolAskStep("Bash", { command: "git push" }, "tu-rule");
    ruled.matchedAskRule = { source: "userSettings", toolName: "Bash", ruleContent: "git push:*" };
    const plain = new ToolAskStep("Bash", { command: "ls" }, "tu-plain");
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), safety, ruled, plain, SdkMessages.success("s-1", "done")]);
    const listener = new RecordingTurnListener();

    await adapter.runTurn(host.createRequest("Go", host.createProvider()), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([
      { tool: "Bash", input: { command: "rm -rf build" }, askReason: "Claude Code says: This command may remove files" },
      { tool: "Bash", input: { command: "git push" }, askReason: "An ask rule in your Claude Code settings matches Bash(git push:*)." },
      { tool: "Bash", input: { command: "ls" } }]), JSON.stringify(listener.asks.map(t => t.payload)));
  }

  @TestMethod
  public writesWhyClaudeCodeAsksInPlainWords(): void {
    Assert.areEqual(JSON.stringify(["An ask rule in your Claude Code settings matches Bash.",
      "An ask rule in your Claude Code settings matches Bash(rm:*). Claude Code says: Safety check", null, null]), JSON.stringify([
      ClaudeAdapter.askReasonOf(undefined, "Bash", undefined),
      ClaudeAdapter.askReasonOf("Safety check", "Bash", "rm:*"),
      ClaudeAdapter.askReasonOf(" \u001b]0;title\u0007 ", "\u001b[0m", undefined),
      ClaudeAdapter.askReasonOf(undefined, undefined, undefined)]));
  }

  @TestMethod
  public cutsTheJoinedReasonOnceAtTheSummaryLength(): void {
    const joined = `${Resources.formatClaudeAskRule(Resources.formatClaudeAskRuleContent("Bash", "rm *"))} ${Resources.formatClaudeAskReason("a".repeat(900))}`;

    const reason = ClaudeAdapter.askReasonOf("a".repeat(900), "Bash", "rm *");

    Assert.areEqual(joined.slice(0, Resources.maximumSummaryLength), reason);
  }

  @TestMethod
  public cutsBeforeACharacterTheSummaryLengthWouldSplitInTwo(): void {
    const fill = "a".repeat(Resources.maximumSummaryLength - Resources.formatClaudeAskReason(String.empty).length - 1);

    const reason = ClaudeAdapter.askReasonOf(`${fill}${String.fromCodePoint(0x1f600)}b`, undefined, undefined);

    Assert.areEqual(Resources.formatClaudeAskReason(fill), reason);
  }

  @TestMethod
  public async withTheSwitchOnStartsClaudeWithoutTheSenderTokenAndSetsItForTheFirstTurnsShell(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "docs" } } }));
    const request = (own: boolean): TurnRequest => new TurnRequest(provider.withOwnMcpServers(own), host.directory.path, "Hi", new RequestedSettings("claude", null, null),
      null, [], null, null, { [ProtocolResources.senderTokenVariable]: "sender-1" });
    const offQuery = new FakeClaudeQuery([SdkMessages.init("s-off", "none", null, []), SdkMessages.success("s-off", "done")]);
    host.factory.next = offQuery;
    await adapter.runTurn(request(false), new RecordingTurnListener(), new AbortController().signal);
    const offToken = host.factory.lastOptions?.env?.[ProtocolResources.senderTokenVariable];
    const onQuery = new FakeClaudeQuery([SdkMessages.init("s-on", "none", null, []), SdkMessages.success("s-on", "done")]);
    host.factory.next = onQuery;

    const result = await adapter.runTurn(request(true), new RecordingTurnListener(), new AbortController().signal);
    const onEnvironment = host.factory.lastOptions?.env ?? {};
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("sender-1|[]", `${offToken}|${JSON.stringify(offQuery.flagSettings)}`);
    Assert.isFalse(Object.hasOwn(onEnvironment, ProtocolResources.senderTokenVariable));
    Assert.areEqual(JSON.stringify([{ env: { [ProtocolResources.senderTokenVariable]: "sender-1" } }]), JSON.stringify(onQuery.flagSettings));
    Assert.areEqual(JSON.stringify([{ docs: { command: "docs", env: { TEAMRUN_SENDER_TOKEN: "" } } }]), JSON.stringify(onQuery.servers));
  }

  @TestMethod
  public async endsAChatTurnOnTheUsageLimitWithItsResetWhenClaudeRejectsTheAccountWhileItReplies(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-limit", "none", null, []),
      SdkMessages.assistant("66666666-6666-6666-6666-666666666666", [SdkMessages.text("Working")], "claude-opus-5"),
      SdkMessages.rateLimit("s-limit", "rejected", 1_800_000_000, "rejected"),
      SdkMessages.limited("77777777-7777-7777-7777-777777777777", "You've hit your limit"), SdkMessages.success("s-limit", "You've hit your limit")]);

    const listener = new RecordingTurnListener();
    const result = await adapter.runTurn(new TurnRequest(host.createProvider(), host.directory.path, "Hi", new RequestedSettings("claude", null, null), null),
      listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual(Resources.formatUsageLimitReached(Resources.claudeDisplayName), result.error);
    Assert.areEqual(new Date(1_800_000_000_000).toISOString(), result.limit?.resetsAt);
    Assert.areEqual("Working", listener.details.map(t => t.text).join("|"));
  }

  @TestMethod
  public async givesTheNextTurnNoUsageLimitFromARejectionThatCameAfterTheLastTurnEnded(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-stale", "none", null, []),
      new StampedStep(SdkMessages.success("s-stale", "First")),
      SdkMessages.rateLimit("s-stale", "rejected", 1_800_000_000, "rejected"),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.limited("88888888-8888-8888-8888-888888888888", "You've hit your limit")),
      new StampedStep(SdkMessages.success("s-stale", "Second")),
      new WaitForCloseStep()
    ]);
    const request = (prompt: string, resume: string | null): TurnRequest => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume);

    try {
      await adapter.runTurn(request("First", null), new RecordingTurnListener(), new AbortController().signal);
      const second = await adapter.runTurn(request("Second", "s-stale"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(1, host.factory.queries.length);
      Assert.isNull(second.limit);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async endsAWakeClaudeStartsItselfOnTheUsageLimitWhenTheRejectionComesBeforeOrAfterTheWakesFirstMessage(early: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    const rejected = SdkMessages.rateLimit("s-woken", "rejected", 1_800_000_000, "rejected");
    const first = SdkMessages.assistant("55555555-5555-5555-5555-555555555555", [SdkMessages.text("Checking")], "claude-opus-5");
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-woken", "none", null, []),
      SdkMessages.taskStarted("s-woken", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-woken", "Started")),
      SdkMessages.taskNotification("s-woken", "server", "completed", host.directory.resolve("missing.output")),
      ...early ? [rejected, first] : [first, rejected],
      SdkMessages.limited("44444444-4444-4444-4444-444444444444", "You've hit your limit"),
      SdkMessages.success("s-woken", "You've hit your limit"),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({ TEAMRUN_SENDER_TOKEN: "wake-token" });
    await listener.wakeTurn.useToolsAsync(ClaudeAdapterTests.toolsOf(new RecordingMcpEndpoint(tokens, "wake")));
    const followed = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(followed, new AbortController().signal);

    await adapter.runTurn(ClaudeAdapterTests.senderRequest(host, "Start", null, new RecordingMcpEndpoint(tokens, "turn"), "turn-token"), listener,
      new AbortController().signal);
    tokens.close("turn");
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, reply.outcome);
    Assert.areEqual(new Date(1_800_000_000_000).toISOString(), reply.limit?.resetsAt);
    Assert.areEqual("Checking", followed.details.map(t => t.text).join("|"));
  }

  @TestMethod
  public async withTheSwitchOnNotesTheTurnWhenClaudeRefusesTheFirstTurnsSenderToken(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    const query = new FakeClaudeQuery([SdkMessages.init("s-refused", "none", null, []), SdkMessages.success("s-refused", "done")]);
    query.flagSettingsFailure = new Error("settings closed");
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(new TurnRequest(provider, host.directory.path, "Hi", new RequestedSettings("claude", null, null), null, [], null, null,
      { [ProtocolResources.senderTokenVariable]: "sender-1" }), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.isFalse(Object.hasOwn(host.factory.lastOptions?.env ?? {}, ProtocolResources.senderTokenVariable));
    Assert.isTrue(listener.texts.some(t => t.startsWith(Resources.formatClaudeSenderRefused("")) && t.includes("settings closed")), JSON.stringify(listener.texts));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async withTheSwitchOnEndsAMessageStoppedWhileANewClaudeCodeAppliesItsSettings(answers: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([SdkMessages.init("s-stalled", "none", null, []), new WaitForCloseStep()]);
    const answer = Promise.withResolvers<void>();
    const asked = Promise.withResolvers<void>();
    query.applyFlagSettings = () => {
      asked.resolve();
      return answer.promise;
    };
    host.factory.next = query;
    const stop = new AbortController();

    try {
      const running = adapter.runTurn(new TurnRequest(host.createProvider().withOwnMcpServers(true), host.directory.path, "Hi",
        new RequestedSettings("claude", null, null), null, [], null, null, { [ProtocolResources.senderTokenVariable]: "sender-1" }), new RecordingTurnListener(), stop.signal);
      await asked.promise;
      stop.abort();
      if (answers)
        answer.resolve();

      const outcome = (await running).outcome;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, 0]), JSON.stringify([outcome, query.inputs.length]));
    }
    finally {
      answer.resolve();
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData("answers")
  @TestData("fails")
  @TestData("never answers")
  public async endsAMessageStoppedWhileANewClaudeCodeTakesItsServers(then: string): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([SdkMessages.init("s-served", "none", null, []), new WaitForCloseStep()]);
    const answer = Promise.withResolvers<McpSetServersResult>();
    const asked = Promise.withResolvers<void>();
    query.setMcpServers = () => {
      asked.resolve();
      return answer.promise;
    };
    host.factory.next = query;
    const stop = new AbortController();
    const request = host.createRequest("Hi");

    try {
      const running = adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, "s-earlier", [], null, null,
        {}, false, null, ClaudeAdapterTests.sharedServers()), new RecordingTurnListener(), stop.signal);
      await asked.promise;
      stop.abort();
      if (then === "answers")
        answer.resolve({ added: [], removed: [], errors: {} });
      else if (then === "fails")
        answer.reject(new Error("The process ended"));
      const result = await running;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, false, "s-earlier", 0, 1]),
        JSON.stringify([result.outcome, result.isSent, result.nativeSessionId, query.inputs.length, host.factory.queries.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async withTheSwitchOnEndsAMessageStoppedWhileAServerStillStartsAndKeepsClaudeCodeOpen(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-starting", "none", null, []),
      SdkMessages.taskStarted("s-starting", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-starting", "First")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-starting", "Third")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const request = (prompt: string, resume: string | null, token: string): TurnRequest => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, [], null, null, { [ProtocolResources.senderTokenVariable]: token });
    const stop = new AbortController();
    const listener = new RecordingTurnListener();

    try {
      await adapter.runTurn(request("First", null, "token-one"), new RecordingTurnListener(), new AbortController().signal);
      query.serverStatuses = [{ name: "late", status: "pending" }];
      const next = adapter.runTurn(request("Second", "s-starting", "token-two"), listener, stop.signal);
      await Wait.until(() => host.timer.begun === 1, "The timer did not begin a wait.");
      stop.abort();
      const stopped = await next;
      query.serverStatuses = [{ name: "late", status: "connected" }];
      const third = await adapter.runTurn(request("Third", "s-starting", "token-three"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, false, TurnOutcome.Completed, 1, false]),
        JSON.stringify([stopped.outcome, stopped.isSent, third.outcome, host.factory.queries.length, query.options?.abortController?.signal.aborted]));
      Assert.areEqual(JSON.stringify(["token-one", "token-three"]), JSON.stringify(query.flagSettings.map(t => t.env?.[ProtocolResources.senderTokenVariable])));
      Assert.areEqual(0, listener.details.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async reportsTheExitToTheWakeAndSendsTheHeldMessageOnce(cancel: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    const own = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-held", "none", null, []),
      SdkMessages.taskStarted("s-held", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-held", "watcher", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-held", "First")),
      SdkMessages.taskNotification("s-held", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      own,
      new FailureStep(new Error("program closed"))
    ]);
    host.factory.next = query;
    host.factory.queued.push(new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-held", "none", null, []),
      new StampedStep(SdkMessages.success("s-held", "Continued")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-held", "Second answer")),
      new WaitForCloseStep()
    ]));
    const request = (prompt: string, resume: string | null, token: string): TurnRequest => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, [], null, null, { [ProtocolResources.senderTokenVariable]: token });
    const listener = new RecordingTurnListener();
    const waiting = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<void>();
    listener.wakeTurn = new WakeTurn({}, false, undefined, null, undefined, undefined, undefined, 0, () => {
      waiting.resolve();
      return finished.promise;
    });
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);
    const second = new RecordingTurnListener();
    const stop = new AbortController();

    try {
      await adapter.runTurn(request("First", null, "token-one"), listener, new AbortController().signal);
      await own.reached;
      const next = adapter.runTurn(request("Second", "s-held", "token-two"), second, stop.signal);
      await Wait.until(() => second.starts.length === 1, "The held message's turn did not start.");
      host.factory.onExit?.(0, null);
      own.open();
      Assert.areEqual(TurnOutcome.Failed, (await woken).outcome);
      if (cancel) {
        await waiting.promise;
        stop.abort();
        Assert.areEqual(TurnOutcome.Failed, (await next).outcome);
        Assert.areEqual("First", host.factory.promptTexts.join());
        Assert.areEqual(1, host.factory.queries.length);
        return;
      }
      const continued = await adapter.runTurn(request("Wake", "s-held", "wake-token").continueIn("s-held"), follower, stop.signal);
      finished.resolve();
      const result = await next;
      Assert.areEqual(TurnOutcome.Completed, continued.outcome, continued.error ?? "Continuation");
      Assert.areEqual(JSON.stringify([new ProcessExit(0, null)]), JSON.stringify(follower.programExits));
      Assert.areEqual(0, second.programExits.length);
      Assert.areEqual(TurnOutcome.Completed, result.outcome, result.error ?? "Second");
      Assert.areEqual(2, host.factory.queries.length);
      Assert.areEqual(`First,${CoreResources.continueAfterExit},Second`, host.factory.promptTexts.join());
    }
    finally {
      finished.resolve();
      own.open();
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async withTheSwitchOnEndsAHeldMessageStoppedWhileAServerStillStartsOnceClaudeCodesOwnTurnEnded(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    const own = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-held", "none", null, []),
      SdkMessages.taskStarted("s-held", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-held", "watcher", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-held", "First")),
      SdkMessages.taskNotification("s-held", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      own,
      SdkMessages.success("s-held", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const request = (prompt: string, resume: string | null, token: string): TurnRequest => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, [], null, null, { [ProtocolResources.senderTokenVariable]: token });
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    const second = new RecordingTurnListener();
    const stop = new AbortController();

    try {
      await adapter.runTurn(request("First", null, "token-one"), listener, new AbortController().signal);
      await own.reached;
      query.serverStatuses = [{ name: "late", status: "pending" }];
      const next = adapter.runTurn(request("Second", "s-held", "token-two"), second, stop.signal);
      await Wait.until(() => second.starts.length === 1, "The held message's turn did not start.");
      own.open();
      await Wait.until(() => host.timer.begun === 1, "The timer did not begin a wait.");
      stop.abort();
      const stopped = await next;

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, true, TurnOutcome.Interrupted, false, 1, false]), JSON.stringify([(await woken).outcome, (await woken).isSent,
        stopped.outcome, stopped.isSent, query.inputs.length, query.options?.abortController?.signal.aborted]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async startsNoClaudeCodeForAMessageStoppedWhileAnOpenOneSwitchesItsMode(refuses: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 60_000, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-mode", "none", null, []),
      SdkMessages.taskStarted("s-mode", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-mode", "watcher", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-mode", "First")),
      SdkMessages.taskNotification("s-mode", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-mode", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({}, false, undefined, Resources.bypassPermissionMode);
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    const stop = new AbortController();
    const listener = new RecordingTurnListener();
    const asked = Promise.withResolvers<void>();
    const answer = Promise.withResolvers<void>();

    try {
      await adapter.runTurn(host.createRequest("First"), first, new AbortController().signal);
      await woken;
      query.setPermissionMode = () => {
        asked.resolve();
        return answer.promise;
      };
      const next = adapter.runTurn(host.createRequest("Second", null, "s-mode"), listener, stop.signal);
      await asked.promise;
      stop.abort();
      if (refuses)
        answer.reject(new Error("Mode refused"));
      const stopped = await next;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, false, 1, !refuses, 0]), JSON.stringify([stopped.outcome, stopped.isSent, host.factory.queries.length,
        query.options?.abortController?.signal.aborted, listener.details.length]));
    }
    finally {
      answer.resolve();
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAMessageStoppedWhileAnOpenClaudeCodeDoesNotTellItsSettings(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-settings", "none", null, []),
      new StampedStep(SdkMessages.success("s-settings", "First")), new WaitForCloseStep()]);
    host.factory.next = query;
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("First"), new RecordingTurnListener(), new AbortController().signal);
      const asked = Promise.withResolvers<void>();
      query.getSettings = () => {
        asked.resolve();
        return new Promise(() => undefined);
      };
      const next = adapter.runTurn(host.createRequest("Second", null, "s-settings"), new RecordingTurnListener(), stop.signal);
      await asked.promise;
      stop.abort();
      const stopped = await next;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, false, 1, true]),
        JSON.stringify([stopped.outcome, stopped.isSent, query.inputs.length, query.options?.abortController?.signal.aborted]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsClaudeCodesOwnTurnRunningWhenAMessageStoppedBeforeItGetsNoAnswer(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ends = new GateStep();
    const own = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-own", "none", null, []),
      SdkMessages.taskStarted("s-own", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-own", "watcher", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-own", "First")),
      ends,
      SdkMessages.taskNotification("s-own", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      own,
      SdkMessages.success("s-own", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    const stop = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("First"), listener, new AbortController().signal);
      await ends.reached;
      const apply = query.applyFlagSettings.bind(query);
      const asked = Promise.withResolvers<void>();
      query.applyFlagSettings = () => {
        query.applyFlagSettings = apply;
        asked.resolve();
        return new Promise(() => undefined);
      };
      const next = adapter.runTurn(host.createRequest("Second", null, "s-own"), new RecordingTurnListener(), stop.signal);
      await asked.promise;
      ends.open();
      await own.reached;
      stop.abort();
      const stopped = await next;
      const isEnded = query.options?.abortController?.signal.aborted;
      own.open();

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, false, false, TurnOutcome.Completed]),
        JSON.stringify([stopped.outcome, stopped.isSent, isEnded, (await woken).outcome]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async withTheSwitchOnWaitsForTheServersClaudeStartsItselfBeforeSettingTheFirstTurnsSenderToken(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "docs" } } }));
    const query = new FakeClaudeQuery([SdkMessages.init("s-slow", "none", null, []), SdkMessages.success("s-slow", "done")]);
    query.serverStatuses = [{ name: "docs", status: "pending" }, { name: "slow", status: "pending" }];
    query.laterServerStatuses.push([{ name: "docs", status: "pending" }, { name: "slow", status: "connected" }]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    const running = adapter.runTurn(new TurnRequest(provider, host.directory.path, "Hi", new RequestedSettings("claude", null, null), null, [], null, null,
      { [ProtocolResources.senderTokenVariable]: "sender-1" }), listener, new AbortController().signal);
    await Wait.until(() => host.timer.begun === 1, "The timer did not begin a wait.");
    const whilePending = JSON.stringify([query.flagSettings, query.inputs.length]);
    host.timer.advance(Resources.claudeServerSettleInterval);
    const result = await running;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("[[],0]", whilePending);
    Assert.areEqual(2, query.serverStatusReads);
    Assert.areEqual(JSON.stringify([{ env: { [ProtocolResources.senderTokenVariable]: "sender-1" } }]), JSON.stringify(query.flagSettings));
    Assert.isFalse(listener.texts.includes(Resources.claudeSenderLeftOut));
  }

  @TestMethod
  public async withTheSwitchOnLeavesTheSenderTokenOutAndNotesTheTurnWhenAServerClaudeStartsItselfStillStartsAfterTheWait(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    const query = new FakeClaudeQuery([SdkMessages.init("s-stuck", "none", null, []), SdkMessages.success("s-stuck", "done")]);
    query.serverStatuses = [{ name: "stuck", status: "pending" }];
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const reads = Resources.claudeServerSettleTimeout / Resources.claudeServerSettleInterval + 1;

    const running = adapter.runTurn(new TurnRequest(provider, host.directory.path, "Hi", new RequestedSettings("claude", null, null), null, [], null, null,
      { [ProtocolResources.senderTokenVariable]: "sender-1" }), listener, new AbortController().signal);
    for (let delay = 1; delay < reads; delay += 1) {
      await Wait.until(() => host.timer.begun === delay, "The timer did not begin the next wait.");
      host.timer.advance(Resources.claudeServerSettleInterval);
    }
    const result = await running;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(reads, query.serverStatusReads);
    Assert.areEqual(JSON.stringify([{ env: { [ProtocolResources.senderTokenVariable]: "" } }]), JSON.stringify(query.flagSettings));
    Assert.isTrue(listener.texts.includes(Resources.claudeSenderLeftOut), JSON.stringify(listener.texts));
  }

  @TestMethod
  public async withTheSwitchOnLeavesTheSenderTokenOutAndNotesTheTurnWhenTheStateOfClaudesServersCannotBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const provider = host.createProvider().withOwnMcpServers(true);
    const query = new FakeClaudeQuery([SdkMessages.init("s-unread", "none", null, []), SdkMessages.success("s-unread", "done")]);
    query.serverStatusFailure = new Error("status closed");
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(new TurnRequest(provider, host.directory.path, "Hi", new RequestedSettings("claude", null, null), null, [], null, null,
      { [ProtocolResources.senderTokenVariable]: "sender-1" }), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([{ env: { [ProtocolResources.senderTokenVariable]: "" } }]), JSON.stringify(query.flagSettings));
    Assert.isTrue(listener.texts.includes(Resources.claudeSenderLeftOut), JSON.stringify(listener.texts));
    Assert.isTrue(log.lines.some(t => t.includes("status closed")), JSON.stringify(log.lines));
  }

  @TestMethod
  public async withTheSwitchOnWaitsForTheServersClaudeStartsItselfBeforeEachLaterTurnsSenderToken(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-later", "none", null, []),
      SdkMessages.taskStarted("s-later", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-later", "First")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-later", "Second")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const request = (prompt: string, resume: string | null, token: string): TurnRequest => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, [], null, null, { [ProtocolResources.senderTokenVariable]: token });

    try {
      await adapter.runTurn(request("First", null, "token-one"), new RecordingTurnListener(), new AbortController().signal);
      query.serverStatuses = [{ name: "late", status: "pending" }];
      query.laterServerStatuses.push([{ name: "late", status: "connected" }]);
      const next = adapter.runTurn(request("Second", "s-later", "token-two"), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => host.timer.begun === 1, "The timer did not begin a wait.");
      const whilePending = query.flagSettings.length;
      host.timer.advance(Resources.claudeServerSettleInterval);

      Assert.areEqual(TurnOutcome.Completed, (await next).outcome);
      Assert.areEqual(1, host.factory.queries.length);
      Assert.areEqual(1, whilePending);
      Assert.areEqual(JSON.stringify(["token-one", "token-two"]), JSON.stringify(query.flagSettings.map(t => t.env?.[ProtocolResources.senderTokenVariable])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async withTheSwitchOnWaitsUntilClaudeListsTheProjectsMcpJsonServersBeforeSettingTheFirstTurnsSenderTokenSkippingThoseTurnedOff(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    mkdirSync(provider.profileDir, { recursive: true });
    const work = join(host.directory.path, "sub");
    mkdirSync(work, { recursive: true });
    writeFileSync(join(host.directory.path, ".mcp.json"), JSON.stringify({ mcpServers: { docs: { command: "docs" }, off: { command: "off" } } }));
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ projects: {
      [realpathSync(host.directory.path).replaceAll("\\", "/")]: { disabledMcpjsonServers: ["off"] } } }));
    const query = new FakeClaudeQuery([SdkMessages.init("s-listed", "none", null, []), SdkMessages.success("s-listed", "done")]);
    query.laterServerStatuses.push([{ name: "docs", status: "pending" }], [{ name: "docs", status: "connected" }]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    const running = adapter.runTurn(new TurnRequest(provider, work, "Hi", new RequestedSettings("claude", null, null), null, [], null, null,
      { [ProtocolResources.senderTokenVariable]: "sender-1" }), listener, new AbortController().signal);
    await Wait.until(() => host.timer.begun === 1, "The timer did not begin a wait while Claude listed no server.");
    const unlisted = query.flagSettings.length;
    host.timer.advance(Resources.claudeServerSettleInterval);
    await Wait.until(() => host.timer.begun === 2, "The timer did not begin a wait while the server was pending.");
    const pending = query.flagSettings.length;
    host.timer.advance(Resources.claudeServerSettleInterval);
    const result = await running;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("0,0,3", [unlisted, pending, query.serverStatusReads].join(","));
    Assert.areEqual(JSON.stringify([{ env: { [ProtocolResources.senderTokenVariable]: "sender-1" } }]), JSON.stringify(query.flagSettings));
    Assert.isFalse(listener.texts.includes(Resources.claudeSenderLeftOut));
  }

  @TestMethod
  public async withTheSwitchOnLogsAnUnreadableMcpJsonAndSetsTheFirstTurnsSenderTokenOnceNoListedServerIsPending(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const provider = host.createProvider().withOwnMcpServers(true);
    writeFileSync(join(host.directory.path, ".mcp.json"), "{ not json");
    const query = new FakeClaudeQuery([SdkMessages.init("s-unread", "none", null, []), SdkMessages.success("s-unread", "done")]);
    host.factory.next = query;

    const result = await adapter.runTurn(new TurnRequest(provider, host.directory.path, "Hi", new RequestedSettings("claude", null, null), null, [], null, null,
      { [ProtocolResources.senderTokenVariable]: "sender-1" }), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("1,0", [query.serverStatusReads, host.timer.begun].join(","));
    Assert.areEqual(JSON.stringify([{ env: { [ProtocolResources.senderTokenVariable]: "sender-1" } }]), JSON.stringify(query.flagSettings));
    Assert.isTrue(log.lines.some(t => t.startsWith(Resources.formatClaudeProjectServersUnread(String.empty))), JSON.stringify(log.lines));
  }

  @TestMethod
  public async withTheSwitchOnLogsAnMcpJsonItCantOpenOrThatIsTooLargeNamingTheFile(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const provider = host.createProvider().withOwnMcpServers(true);
    const [folder, large] = [host.directory.resolve("folder"), host.directory.resolve("large")];
    mkdirSync(join(folder, ".mcp.json"), { recursive: true });
    mkdirSync(large, { recursive: true });
    writeFileSync(join(large, ".mcp.json"), "{}");
    truncateSync(join(large, ".mcp.json"), Resources.maximumConfigurationBytes + 1);
    const outcomes: TurnOutcome[] = [];
    for (const [index, directory] of [folder, large].entries()) {
      host.factory.next = new FakeClaudeQuery([SdkMessages.init(`s-file-${index}`, "none", null, []), SdkMessages.success(`s-file-${index}`, "done")]);
      outcomes.push((await adapter.runTurn(new TurnRequest(provider, directory, "Hi", new RequestedSettings("claude", null, null), null, [], null, null,
        { [ProtocolResources.senderTokenVariable]: "sender-1" }), new RecordingTurnListener(), new AbortController().signal)).outcome);
    }
    await adapter.shutdown();

    Assert.areEqual([TurnOutcome.Completed, TurnOutcome.Completed].join(","), outcomes.join(","));
    for (const error of [Resources.formatOwnMcpConfigUnreadable(join(realpathSync(folder), ".mcp.json")), Resources.formatOwnMcpConfigTooLarge(join(realpathSync(large), ".mcp.json"))])
      Assert.isTrue(log.lines.some(t => t.startsWith(Resources.formatClaudeProjectServersUnread(error))), JSON.stringify(log.lines));
  }

  @TestMethod
  public async withTheSwitchOnWaitsUntilClaudeListsEachServerItsInitNamedBeforeALaterTurnsSenderToken(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-named", "none", null, [{ name: "plugin", status: "pending" }]),
      SdkMessages.taskStarted("s-named", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-named", "First")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-named", "Second")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const request = (prompt: string, resume: string | null, token: string): TurnRequest => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, [], null, null, { [ProtocolResources.senderTokenVariable]: token });

    try {
      await adapter.runTurn(request("First", null, "token-one"), new RecordingTurnListener(), new AbortController().signal);
      query.laterServerStatuses.push([{ name: "plugin", status: "connected" }]);
      const next = adapter.runTurn(request("Second", "s-named", "token-two"), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => host.timer.begun === 1, "The timer did not begin a wait while Claude listed no server.");
      const whileUnlisted = query.flagSettings.length;
      host.timer.advance(Resources.claudeServerSettleInterval);

      Assert.areEqual(TurnOutcome.Completed, (await next).outcome);
      Assert.areEqual(1, host.factory.queries.length);
      Assert.areEqual(1, whileUnlisted);
      Assert.areEqual(JSON.stringify(["token-one", "token-two"]), JSON.stringify(query.flagSettings.map(t => t.env?.[ProtocolResources.senderTokenVariable])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async aSwitchChangeStartsANewChatAndTeamRunsOwnEntriesWinOverTheSameName(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ mcpServers: { search: { command: "mine" }, docs: { command: "docs" } } }));
    const shared = new SharedMcpServerDefinition("search", SharedMcpTransport.Http, null, [], [], "https://search.example/mcp", [], null);
    const first = new FakeClaudeQuery([SdkMessages.init("s-a", "none", null, []), SdkMessages.taskStarted("s-a", "server", undefined, true, "npm start"),
      SdkMessages.success("s-a", "done"), new WaitForCloseStep()]);
    const second = new FakeClaudeQuery([SdkMessages.init("s-a", "none", null, []), SdkMessages.success("s-a", "done")]);
    host.factory.next = first;
    host.factory.queued.push(second);
    const request = host.createRequest("First", provider);

    await adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal);
    await adapter.runTurn(new TurnRequest(provider.withOwnMcpServers(true), request.workingDirectory, "Second", request.requested, "s-a", [], null, null, {}, false, null, [shared]),
      new RecordingTurnListener(), new AbortController().signal);
    await Wait.until(() => first.closeCount === 1, "The first query was not closed.");
    await adapter.shutdown();

    Assert.areEqual(2, host.factory.queries.length);
    Assert.areEqual(JSON.stringify(["docs", "search"]), JSON.stringify(Object.keys(second.servers[0] ?? {}).sort()));
    Assert.areEqual("https://search.example/mcp", (second.servers[0]?.["search"] as { url?: string } | undefined)?.url);
  }

  @TestMethod
  public async expandsVariablesInThePersonsServersFromClaudesEnvironmentAndWithholdsTheSenderToken(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ mcpServers: {
      tool: { command: "${LIVE_VALUE}/run", args: ["--key=${LIVE_VALUE}", "${LIVE_MISSING:-fallback}", "${LIVE_MISSING}", "${TEAMRUN_SENDER_TOKEN}"], env: { KEY: "${LIVE_VALUE}" }, note: "${LIVE_VALUE}" },
      site: { type: "http", url: "https://${LIVE_VALUE}.example/mcp", headers: { Authorization: "Bearer ${LIVE_VALUE}" } },
      bare: { command: "bare", args: [1] }
    } }));
    const query = new FakeClaudeQuery([SdkMessages.init("s-vars", "none", null, []), SdkMessages.success("s-vars", "done")]);
    host.factory.next = query;
    const request = host.createRequest("Variables", provider);

    await adapter.runTurn(new TurnRequest(provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null,
      { LIVE_VALUE: "value", TEAMRUN_SENDER_TOKEN: "sender" }, false, null), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([{
      tool: { command: "value/run", args: ["--key=value", "fallback", "${LIVE_MISSING}", "${TEAMRUN_SENDER_TOKEN}"], env: { KEY: "value", TEAMRUN_SENDER_TOKEN: "" }, note: "${LIVE_VALUE}" },
      site: { type: "http", url: "https://value.example/mcp", headers: { Authorization: "Bearer value" } },
      bare: { command: "bare", args: [1], env: { TEAMRUN_SENDER_TOKEN: "" } }
    }]), JSON.stringify(query.servers));
  }

  @TestMethod
  public async passesTheLocalServersOfTheTurnsRepositoryOverThePersonsAndListsEveryProjectsOnce(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    const folder = (...parts: string[]): string => {
      const path = join(host.directory.path, ...parts);
      mkdirSync(path, { recursive: true });
      return path;
    };
    const repository = folder("repo");
    const pointed = folder("repo", ".git", "worktrees", "tree");
    const worktree = folder("tree");
    const unlisted = folder("unlisted");
    const barePointed = folder("bare", "worktrees", "tree");
    const bareWorktree = folder("bareTree");
    const submodule = folder("module");
    const odd = folder("odd");
    const plain = folder("plain");
    const empty = folder("empty");
    writeFileSync(join(pointed, "commondir"), "../..\n");
    writeFileSync(join(pointed, "gitdir"), `${join(realpathSync(worktree), ".git")}\n`);
    writeFileSync(join(worktree, ".git"), `gitdir: ${realpathSync(pointed)}\n`);
    writeFileSync(join(unlisted, ".git"), `gitdir: ${realpathSync(pointed)}\n`);
    writeFileSync(join(barePointed, "commondir"), "../..\n");
    writeFileSync(join(bareWorktree, ".git"), `gitdir: ${realpathSync(barePointed)}\n`);
    writeFileSync(join(submodule, ".git"), "gitdir: ../repo/.git/modules/module\n");
    writeFileSync(join(odd, ".git"), "no pointer\n");
    const keyOf = (path: string): string => realpathSync(path).replaceAll("\\", "/");
    const local = (name: string): { mcpServers: Record<string, { args: string[] }> } => ({ mcpServers: { [name]: { args: ["local"] } } });
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({
      mcpServers: { both: { args: ["user"] }, person: { args: ["user"] } },
      projects: {
        [keyOf(repository)]: { mcpServers: { both: { args: ["local"] }, inRepository: { args: ["local"] }, teamrun: { args: ["local"] } } },
        [keyOf(unlisted)]: local("inUnlisted"),
        [keyOf(bareWorktree)]: local("inBare"),
        [keyOf(submodule)]: local("inModule"),
        [keyOf(odd)]: local("inOdd"),
        [keyOf(plain)]: local("inPlain"),
        [keyOf(empty)]: {},
        elsewhere: "text"
      }
    }));
    const serversIn = async (workingDirectory: string): Promise<string> => {
      const query = new FakeClaudeQuery([SdkMessages.init("s-local", "none", null, []), SdkMessages.success("s-local", "done")]);
      host.factory.next = query;
      const request = host.createRequest("Local", provider);
      await adapter.runTurn(new TurnRequest(provider, workingDirectory, request.prompt, request.requested, null), new RecordingTurnListener(), new AbortController().signal);
      return Object.entries(query.servers[0] ?? {}).map(([name, server]) => `${name}:${String((server as { args?: string[] }).args?.[0])}`).join();
    };

    const inRepository = "both:local,person:user,inRepository:local";
    Assert.areEqual(inRepository, await serversIn(repository));
    Assert.areEqual(inRepository, await serversIn(folder("repo", "sub")));
    Assert.areEqual(inRepository, await serversIn(worktree));
    Assert.areEqual("both:user,person:user,inUnlisted:local", await serversIn(unlisted));
    Assert.areEqual("both:user,person:user,inBare:local", await serversIn(bareWorktree));
    Assert.areEqual("both:user,person:user,inModule:local", await serversIn(submodule));
    Assert.areEqual("both:user,person:user,inOdd:local", await serversIn(odd));
    Assert.areEqual("both:user,person:user,inPlain:local", await serversIn(plain));
    Assert.areEqual("both:user,person:user", await serversIn(empty));
    Assert.areEqual("both,person,inRepository,inUnlisted,inBare,inModule,inOdd,inPlain", (await adapter.listOwnMcpServers(provider)).map(t => t.name).join());
    await adapter.shutdown();
  }

  @TestMethod
  public async loadsTheProjectAndLocalSettingsOnlyInAFolderClaudesOwnTrustStoreMarksTrusted(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const provider = host.createProvider();
    mkdirSync(provider.profileDir, { recursive: true });
    const keyOf = (folder: string): string => realpathSync(folder).replaceAll("\\", "/");
    const sources = async (config: string | null): Promise<string> => {
      if (!Object.isNull(config))
        writeFileSync(join(provider.profileDir, ".claude.json"), config);
      host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-trust", "none", null, []), SdkMessages.success("s-trust", "done")]);
      await adapter.runTurn(host.createRequest("Hi", provider), new RecordingTurnListener(), new AbortController().signal);
      return host.factory.lastOptions?.settingSources?.join(",") ?? "none";
    };

    const missing = await sources(null);
    const trusted = await sources(JSON.stringify({ projects: { [keyOf(host.directory.path)]: { hasTrustDialogAccepted: true } } }));
    const parent = await sources(JSON.stringify({ projects: { [keyOf(join(host.directory.path, ".."))]: { hasTrustDialogAccepted: true } } }));
    const declined = await sources(JSON.stringify({ projects: { [keyOf(host.directory.path)]: { hasTrustDialogAccepted: false } } }));
    const other = await sources(JSON.stringify({ projects: { [keyOf(provider.profileDir)]: { hasTrustDialogAccepted: true } } }));
    const unreadable = await sources("{ not json");
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify(["user", "user,project,local", "user,project,local", "user", "user", "user"]),
      JSON.stringify([missing, trusted, parent, declined, other, unreadable]));
    Assert.areEqual(1, log.lines.filter(t => t.startsWith("Claude's folder trust wasn't read")).length);
  }

  @TestMethod
  public async endsAFoldersTrustAtAGitRepositoryInsideItAndGivesAListedWorktreeItsMainCheckouts(): Promise<void> {
    using host = new ClaudeTestHost();
    const provider = host.createProvider();
    const trusted = host.directory.resolve("trusted");
    const checkout = join(trusted, "checkout");
    const gitFolder = join(checkout, ".git", "worktrees", "side");
    const folderOf = (name: string, git: string | null): string => {
      const folder = join(trusted, name);
      mkdirSync(join(folder, "inner"), { recursive: true });
      if (!Object.isNull(git))
        writeFileSync(join(folder, ".git"), git);
      return folder;
    };
    for (const folder of [provider.profileDir, gitFolder, join(trusted, "clone", ".git"), join(trusted, "clone", "inner"), join(checkout, "inner")])
      mkdirSync(folder, { recursive: true });
    const side = folderOf("side", `gitdir: ${gitFolder}\n`);
    const copied = folderOf("copied", `gitdir: ${gitFolder}\n`);
    const module = folderOf("module", `gitdir: ${join(trusted, "elsewhere")}\n`);
    const odd = folderOf("odd", "not a pointer\n");
    const plain = folderOf("plain", null);
    const posing = folderOf("posing", `gitdir: ${join(trusted, "posing", "git")}\n`);
    mkdirSync(join(posing, "git"));
    writeFileSync(join(gitFolder, "commondir"), "../..\n");
    writeFileSync(join(gitFolder, "gitdir"), `${join(side, ".git")}\n`);
    writeFileSync(join(posing, "git", "commondir"), `${join(checkout, ".git")}\n`);
    writeFileSync(join(posing, "git", "gitdir"), `${join(posing, ".git")}\n`);
    const adapter = host.createAdapter();
    const trustedOf = async (marked: string, folders: readonly string[]): Promise<string> => {
      writeFileSync(join(provider.profileDir, ".claude.json"),
        JSON.stringify({ projects: { [realpathSync(marked).replaceAll("\\", "/")]: { hasTrustDialogAccepted: true } } }));
      const names: string[] = [];
      for (const folder of folders) {
        host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-trust", "none", null, []), SdkMessages.success("s-trust", "done")]);
        await adapter.runTurn(new TurnRequest(provider, folder, "Hi", new RequestedSettings("claude", null, null), null), new RecordingTurnListener(),
          new AbortController().signal);
        if (host.factory.lastOptions?.settingSources?.includes("project") === true)
          names.push(relative(trusted, folder).replaceAll("\\", "/"));
      }
      return names.join(",");
    };
    const clone = join(trusted, "clone");
    const linked = join(trusted, "linked");
    mkdirSync(join(linked, "inner"), { recursive: true });
    if (process.platform !== "win32")
      symlinkSync(join("..", "side", ".git"), join(linked, ".git"));
    else
      writeFileSync(join(linked, ".git"), `gitdir: ${gitFolder}\n`);
    const all = [checkout, clone, side, copied, linked, module, odd, plain, posing].flatMap(t => [t, join(t, "inner")]);

    Assert.areEqual("plain,plain/inner", await trustedOf(trusted, all));
    Assert.areEqual("clone,clone/inner", await trustedOf(clone, all));
    Assert.areEqual("checkout,checkout/inner,side,side/inner", await trustedOf(checkout, all));
    writeFileSync(join(gitFolder, "gitdir"), `${join(trusted, "moved", ".git")}\n`);
    Assert.areEqual("checkout", await trustedOf(checkout, [checkout, side]));
    renameSync(join(gitFolder, "gitdir"), join(gitFolder, "gone"));
    Assert.areEqual("checkout", await trustedOf(checkout, [checkout, side]));
    await adapter.shutdown();
  }

  @TestMethod
  public async readsAFoldersTrustAgainForEachReplyOfAKeptChat(): Promise<void> {
    using host = new ClaudeTestHost();
    const provider = host.createProvider();
    const project = host.directory.resolve("project");
    for (const folder of [provider.profileDir, project])
      mkdirSync(folder, { recursive: true });
    const adapter = host.createAdapter();
    const mark = (isTrusted: boolean): void => writeFileSync(join(provider.profileDir, ".claude.json"),
      JSON.stringify({ projects: { [realpathSync(host.directory.path).replaceAll("\\", "/")]: { hasTrustDialogAccepted: isTrusted } } }));
    let resume: string | null = null;
    const sourcesAsync = async (): Promise<string> => {
      host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-kept", "none", null, []), SdkMessages.success("s-kept", "done"), new WaitForCloseStep()]);
      await adapter.runTurn(new TurnRequest(provider, project, "Hi", new RequestedSettings("claude", null, null), resume), new RecordingTurnListener(),
        new AbortController().signal);
      resume = "s-kept";
      return String(host.factory.lastOptions?.settingSources?.join(","));
    };

    mark(true);
    Assert.areEqual("user,project,local", await sourcesAsync());
    mark(false);
    Assert.areEqual("user", await sourcesAsync());
    mark(true);
    Assert.areEqual("user,project,local", await sourcesAsync());
    mkdirSync(join(project, ".git"));
    Assert.areEqual("user", await sourcesAsync());
    await adapter.shutdown();
  }

  @TestMethod
  public async keepsAnOpenChatWhenAFoldersTrustCannotBeReadForAReplyAndTrustsNothingInANewOne(): Promise<void> {
    using host = new ClaudeTestHost();
    const provider = host.createProvider();
    const config = join(provider.profileDir, ".claude.json");
    mkdirSync(provider.profileDir, { recursive: true });
    const trusting = JSON.stringify({ projects: { [realpathSync(host.directory.path).replaceAll("\\", "/")]: { hasTrustDialogAccepted: true } } });
    const adapter = host.createAdapter();
    const details: string[] = [];
    const runAsync = async (text: string, resume: string | null, effort: string | null = null): Promise<void> => {
      writeFileSync(config, text);
      const listener = new RecordingTurnListener();
      const settings = new RequestedSettings("claude", null, effort);
      await adapter.runTurn(new TurnRequest(provider, host.directory.path, "Hi", settings, resume), listener, new AbortController().signal);
      details.push(...listener.details.filter(t => t.kind === DetailKind.Note).map(t => String(t.text)));
    };
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.taskStarted("s-kept", "server", undefined, true, "npm start"), new StampedStep(SdkMessages.success("s-kept", "Started")),
      new WaitForInputStep(), new StampedStep(SdkMessages.success("s-kept", "Second")), new WaitForCloseStep()]);
    host.factory.next = query;

    await runAsync(trusting, null);
    await runAsync("{", "s-kept");
    const kept = [host.factory.queries.length, query.closeCount, details.length].join(",");
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-kept", "none", null, []), SdkMessages.success("s-kept", "Third"), new WaitForCloseStep()]);
    await runAsync("{", "s-kept", "low");
    await adapter.shutdown();

    Assert.areEqual("1,0,0", kept);
    Assert.areEqual("user,project,local|user", host.factory.optionsList.map(t => t.settingSources?.join(",")).join("|"));
    Assert.areEqual(Resources.formatClaudeChatEndedForChange([Resources.claudeEffortCause]), details.join("|"));
  }

  @TestMethod
  @TestData(null, "1,0|2,1")
  @TestData("low", "2,1|2,1")
  public async letsABackgroundTaskEndBeforeATrustJustAcceptedStartsClaudeCodeAgainUnlessSomethingElseChanged(effort: string | null, expected: string)
    : Promise<void> {
    using host = new ClaudeTestHost();
    const provider = host.createProvider();
    const config = join(provider.profileDir, ".claude.json");
    mkdirSync(provider.profileDir, { recursive: true });
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const runAsync = async (text: string, isTrusted: boolean, resume: string | null, asked: string | null): Promise<void> => {
      writeFileSync(config, ClaudeAdapterTests.trustConfig(host, isTrusted));
      await adapter.runTurn(new TurnRequest(provider, host.directory.path, text, new RequestedSettings("claude", null, asked), resume), listener,
        new AbortController().signal);
    };
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-trust", "none", null, []),
      SdkMessages.taskStarted("s-trust", "server", undefined, true, "npm start"), new StampedStep(SdkMessages.success("s-trust", "Started")),
      new WaitForInputStep(), SdkMessages.taskNotification("s-trust", "server", "completed", host.directory.resolve("missing.output")),
      new StampedStep(SdkMessages.success("s-trust", "Second")), new WaitForCloseStep()]);
    host.factory.next = query;
    host.factory.queued.push(new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-trust", "none", null, []),
      new StampedStep(SdkMessages.success("s-trust", "Next")), new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-trust", "Last")), new WaitForCloseStep()]));
    const seen: string[] = [];

    await runAsync("Start", false, null, null);
    for (const text of ["Go on", "Finish"]) {
      await runAsync(text, true, "s-trust", effort);
      seen.push(`${host.factory.queries.length},${query.closeCount}`);
    }
    await adapter.shutdown();

    Assert.areEqual(expected, seen.join("|"));
    Assert.areEqual("user|user,project,local", host.factory.optionsList.map(t => t.settingSources?.join(",")).join("|"));
    const reason = Resources.formatClaudeStartedAgain([Resources.claudeEffortCause, Resources.claudeTrustCause]);
    Assert.areEqual(Object.isNull(effort) ? `${BackgroundTaskStatus.Completed}:` : `${BackgroundTaskStatus.Ended}:${reason}`,
      listener.taskEnds.map(t => `${t.status}:${t.reason ?? String.empty}`).join("|"));
    const told = Object.isNull(effort) ? String.empty : `${ClaudeAdapterTests.cutNotice(reason)}\n\n`;
    Assert.areEqual(`Start|${told}Go on|Finish`, host.factory.promptTexts.join("|"));
  }

  @TestMethod
  public async countsATrustTakenBackFromTheNextReplyThoughABackgroundTaskRunsAndTellsTheTeammateWhyItEnded(): Promise<void> {
    using host = new ClaudeTestHost();
    const provider = host.createProvider();
    const config = join(provider.profileDir, ".claude.json");
    mkdirSync(provider.profileDir, { recursive: true });
    const adapter = host.createAdapter();
    const started = new RecordingTurnListener();
    host.factory.next = ClaudeAdapterTests.servingQuery("s-taken");
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-taken", "none", null, []), SdkMessages.success("s-taken", "Next")]));

    writeFileSync(config, ClaudeAdapterTests.trustConfig(host, true));
    await adapter.runTurn(host.createRequest("Start", provider), started, new AbortController().signal);
    writeFileSync(config, ClaudeAdapterTests.trustConfig(host, false));
    await adapter.runTurn(host.createRequest("Next", provider, "s-taken"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    const reason = Resources.formatClaudeStartedAgain([Resources.claudeTrustCause]);
    Assert.areEqual("user,project,local|user", host.factory.optionsList.map(t => t.settingSources?.join(",")).join("|"));
    Assert.areEqual(reason, started.taskEnds.map(t => t.reason).join("|"));
    Assert.areEqual(`Start|${ClaudeAdapterTests.cutNotice(reason)}\n\nNext`, host.factory.promptTexts.join("|"));
  }

  @TestMethod
  public async keepsWhyATaskWasEndedThroughACompactionAndAFailedStartUntilClaudeBeginsToAnswer(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider("acc-1", "work");
    const answering = (text: string): FakeClaudeQuery => new FakeClaudeQuery([SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.success("s-kept", text)]);
    host.factory.next = ClaudeAdapterTests.servingQuery("s-kept");
    const failing = new FakeClaudeQuery([new WaitForInputStep(), new FailureStep(new Error("Claude Code didn't start."))]);
    host.factory.queued.push(answering("Compacted"), failing, answering("Next"), answering("Last"));
    const started = new RecordingTurnListener();
    const runAsync = async (request: TurnRequest): Promise<void> => {
      await adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal);
    };

    await adapter.runTurn(host.createRequest("Start", provider), started, new AbortController().signal);
    await adapter.signOut(provider);
    await Wait.until(() => started.taskEnds.length === 1, "The running task did not end.");
    await runAsync(new TurnRequest(provider, host.directory.path, "Compact", new RequestedSettings("claude", null, null), "s-kept", [], null, null, {}, true));
    for (const text of ["Next", "Last"])
      await runAsync(host.createRequest(text, provider, "s-kept"));
    await adapter.shutdown();

    const notice = ClaudeAdapterTests.cutNotice(Resources.claudeEndedForSignOut);
    Assert.areEqual(["Start", "/compact", `${notice}\n\nNext`, `${notice}\n\nNext`, "Last"].join("|"), host.factory.promptTexts.join("|"));
  }

  @TestMethod
  public async keepsWhyATaskWasEndedForTheNextMessageWhenTheOneThatWouldTellItWasStoppedUnsent(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider("acc-1", "work");
    host.factory.next = ClaudeAdapterTests.servingQuery("s-unsent");
    host.factory.queued.push(new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-unsent", "none", null, []),
      new StampedStep(SdkMessages.success("s-unsent", "Compacted")), new WaitForInputStep(), new StampedStep(SdkMessages.success("s-unsent", "Again")),
      new WaitForCloseStep()]));
    const signal = new AbortController().signal;
    const stop = new AbortController();
    const started = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const onStarted = second.onStartedAsync.bind(second);
    second.onStartedAsync = start => {
      stop.abort();
      return onStarted(start);
    };

    try {
      await adapter.runTurn(host.createRequest("Start", provider), started, signal);
      await adapter.signOut(provider);
      await Wait.until(() => started.taskEnds.length === 1, "The running task did not end.");
      await adapter.runTurn(new TurnRequest(provider, host.directory.path, "Compact", new RequestedSettings("claude", null, null), "s-unsent", [], null, null,
        {}, true), new RecordingTurnListener(), signal);
      const stopped = await adapter.runTurn(host.createRequest("Stopped", provider, "s-unsent"), second, stop.signal);
      await adapter.runTurn(host.createRequest("Again", provider, "s-unsent"), new RecordingTurnListener(), signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, false, 2]), JSON.stringify([stopped.outcome, stopped.isSent, host.factory.queries.length]));
      Assert.areEqual(`Start|/compact|${ClaudeAdapterTests.cutNotice(Resources.claudeEndedForSignOut)}\n\nAgain`, host.factory.promptTexts.join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async waitsForAnEndingClaudeCodeBeforeItsSessionGoesOnSoThatTheMessageTellsWhyItsTaskEnded(isPreparing: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider("acc-1", "work");
    const serving = ClaudeAdapterTests.servingQuery("s-ending");
    serving.interruptHang = true;
    const closedAtStart: number[] = [];
    host.factory.repeat = () => {
      if (host.factory.queries.length === 0)
        return serving;
      closedAtStart.push(serving.closeCount);
      return new FakeClaudeQuery([SdkMessages.init("s-ending", "none", null, []), SdkMessages.success("s-ending", "Next")]);
    };
    const started = new RecordingTurnListener();

    const reading = Promise.withResolvers<void>();
    const nextAsync = async (): Promise<void> => {
      await adapter.runTurn(host.createRequest("Next", provider, "s-ending"), new RecordingTurnListener(), new AbortController().signal);
    };

    await adapter.runTurn(host.createRequest("Start", provider), started, new AbortController().signal);
    const reads = host.starter.reads;
    if (isPreparing)
      host.starter.reading = reading.promise;
    const preparing = isPreparing ? nextAsync() : null;
    if (isPreparing)
      await Wait.until(() => host.starter.reads > reads, "The next reply did not read the folder's trust.");
    host.starter.reading = Promise.resolve();
    await adapter.signOut(provider);
    await Wait.until(() => started.taskEnds.length === 1, "The running task did not end.");
    reading.resolve();
    await (preparing ?? nextAsync());
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([1]), JSON.stringify(closedAtStart));
    Assert.areEqual(`Start|${ClaudeAdapterTests.cutNotice(Resources.claudeEndedForSignOut)}\n\nNext`, host.factory.promptTexts.join("|"));
  }

  @TestMethod
  public async tellsAForkOnlyOfTheEndedTasksThatItsKeptRepliesStarted(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider("acc-1", "work");
    const before: UUID = "11111111-1111-1111-1111-111111111111";
    const starting: UUID = "22222222-2222-2222-2222-222222222222";
    const compacted: UUID = "33333333-3333-3333-3333-333333333333";
    const told: UUID = "44444444-4444-4444-4444-444444444444";
    const answer = (uuid: UUID): StampedStep => new StampedStep(SdkMessages.assistant(uuid, [SdkMessages.text("Answer")], "claude-opus-5"));
    const query = (sessionId: string, uuid: UUID): FakeClaudeQuery =>
      new FakeClaudeQuery([SdkMessages.init(sessionId, "none", null, []), answer(uuid), SdkMessages.success(sessionId, "Answer")]);
    const forks = (name: string, count: number): readonly FakeClaudeQuery[] => Array.from({ length: count }, (_, index) => query(`s-${name}-${index}`, told));
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-1", "none", null, []), answer(before),
      new StampedStep(SdkMessages.success("s-1", "First")), new WaitForInputStep(), SdkMessages.taskStarted("s-1", "server", undefined, true, "npm start"),
      answer(starting), new StampedStep(SdkMessages.success("s-1", "Started")), new WaitForCloseStep()]);
    host.factory.queued.push(query("s-1", compacted), ...forks("early", 3), query("s-1", told), query("s-1", told), ...forks("late", 4));
    const started = new RecordingTurnListener();
    const runAsync = async (text: string, resume: string | null, resumeAt: string | null = null, compacts: boolean = false): Promise<string> => {
      await adapter.runTurn(new TurnRequest(provider, host.directory.path, text, new RequestedSettings("claude", null, null), resume, [], null, null, {},
        compacts, null, [], resumeAt), started, new AbortController().signal);
      return host.factory.promptTexts.at(-1) ?? String.empty;
    };

    await runAsync("Start", null);
    await runAsync("Serve", "s-1");
    await adapter.signOut(provider);
    await Wait.until(() => started.taskEnds.length === 1, "The running task did not end.");
    await runAsync("Compact", "s-1", null, true);
    const prompts: string[] = [];
    for (const resumeAt of [before, starting, compacted, null, null, before, starting, compacted, told])
      prompts.push(await runAsync("Next", "s-1", resumeAt));
    await adapter.shutdown();

    const withNotice = `${ClaudeAdapterTests.cutNotice(Resources.claudeEndedForSignOut)}\n\nNext`;
    Assert.areEqual(["Next", withNotice, withNotice, withNotice, "Next", "Next", withNotice, withNotice, "Next"].join("|"), prompts.join("|"));
  }

  @TestMethod
  public async saysOncePerChatThatAProjectsOwnSetupIsNotLoadedUntilThePersonTrustsItInClaudeCodeAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    const provider = host.createProvider();
    const config = join(provider.profileDir, ".claude.json");
    const project = host.directory.resolve("project");
    const plain = host.directory.resolve("plain");
    for (const folder of [provider.profileDir, project, plain])
      mkdirSync(folder, { recursive: true });
    writeFileSync(join(project, "CLAUDE.md"), "Rules");
    const adapter = host.createAdapter();
    const notesAsync = async (session: string, resume: string | null, folder: string, text: string, isolated: boolean = false): Promise<string> => {
      writeFileSync(config, text);
      host.factory.next = new FakeClaudeQuery([SdkMessages.init(session, "none", null, []), SdkMessages.success(session, "done")]);
      const listener = new RecordingTurnListener();
      await adapter.runTurn(new TurnRequest(provider, folder, "Hi", new RequestedSettings("claude", null, null), resume, [], null, null, {}, false,
        null, [], null, undefined, SharedMcpValues.none, null, isolated), listener, new AbortController().signal);
      return listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|");
    };
    const trusting = JSON.stringify({ projects: { [realpathSync(project).replaceAll("\\", "/")]: { hasTrustDialogAccepted: true } } });

    const first = await notesAsync("s-one", null, project, "{}");
    const again = await notesAsync("s-one", "s-one", project, "{}");
    const branched = await notesAsync("s-two", "s-one", project, "{}");
    const onward = await notesAsync("s-two", "s-two", project, "{}");
    const other = await notesAsync("s-three", null, project, "{}");
    const quiet = [await notesAsync("s-four", null, plain, "{}"), await notesAsync("s-five", null, project, "{"),
      await notesAsync("s-six", null, project, "{}", true), await notesAsync("s-seven", null, project, trusting)];
    const later = await notesAsync("s-seven", "s-seven", project, "{}");
    await adapter.shutdown();
    const usual = host.createAdapter(undefined, undefined, undefined, host.directory.resolve("home"));
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-usual", "none", null, []), SdkMessages.success("s-usual", "done")]);
    const own = new RecordingTurnListener();
    await usual.runTurn(new TurnRequest(null, project, "Hi", new RequestedSettings("claude", null, null), null), own, new AbortController().signal);
    await usual.shutdown();

    const note = Resources.formatClaudeProjectUntrusted(ClaudeProjectSetup.trustCommandOf(project, provider.profileDir, process.platform));
    Assert.areEqual(JSON.stringify([note, "", "", "", note, note]), JSON.stringify([first, again, branched, onward, other, later]));
    Assert.areEqual(JSON.stringify(["", "", "", ""]), JSON.stringify(quiet));
    Assert.areEqual(Resources.formatClaudeProjectUntrusted(ClaudeProjectSetup.trustCommandOf(project, null, process.platform)),
      own.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
  }

  @TestMethod
  @Timeout(180_000)
  public async runsAProjectsHookInARealClaudeCodeTurnOnlyOnceThePersonTrustedThatProjectAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    using sandbox = new ProviderSandbox(host.directory);
    await using model = await ScriptedMessagesServer.start();
    const provider = host.createProvider().withServerAddress(model.address);
    const marks = host.directory.resolve("marks.txt");
    const hook = host.directory.resolve("hook.cjs");
    const projects = host.directory.resolve("projects");
    const project = join(projects, "project");
    const clone = join(projects, "clone");
    mkdirSync(provider.profileDir, { recursive: true });
    mkdirSync(join(clone, ".git"), { recursive: true });
    writeFileSync(marks, String.empty);
    writeFileSync(hook, `require("node:fs").appendFileSync(${JSON.stringify(marks)}, process.argv[2] + "\\n");`);
    for (const [folder, name] of [[project, "project"], [clone, "clone"]] as const) {
      mkdirSync(join(folder, ".claude"), { recursive: true });
      const command = `"${process.execPath.replaceAll("\\", "/")}" "${hook.replaceAll("\\", "/")}" ${name}`;
      writeFileSync(join(folder, ".claude", "settings.json"), JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [{ type: "command", command }] }] } }));
    }
    const exits: Promise<unknown>[] = [];
    const starter = new WatchingProcessStarter((_, started) => exits.push(started.hasExited ? Promise.resolve() : once(started, Resources.exitEvent)), sandbox);
    const adapter = ClaudeAdapterTests.realClaude(sandbox, new AgentSdkQueryFactory(starter), host.timings);
    const hooksOf = async (marked: string | null): Promise<string> => {
      writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ hasCompletedOnboarding: true,
        projects: Object.isNull(marked) ? {} : { [realpathSync(marked).replaceAll("\\", "/")]: { hasTrustDialogAccepted: true } } }));
      writeFileSync(marks, String.empty);
      for (const folder of [project, clone]) {
        const settings = new RequestedSettings("claude", LocalChatServer.MODEL, null, null, null, false, 32768);
        const request = new TurnRequest(provider, folder, "Hello", settings, null);
        const result = await Wait.namedAsync("The real Claude Code's turn did not end.", () => adapter.runTurn(request, new RecordingTurnListener(),
          new AbortController().signal));
        Assert.areEqual(TurnOutcome.Completed, result.outcome, String(result.error));
      }
      await adapter.shutdown();
      await Promise.all(exits);
      return readFileSync(marks, "utf8").split("\n").filter(t => t.length > 0).join(",");
    };

    Assert.areEqual(String.empty, await hooksOf(null));
    Assert.areEqual("project", await hooksOf(projects));
    Assert.areEqual("clone", await hooksOf(clone));
  }

  @TestMethod
  public async readsTrustAndServersOfAProviderInTheUsualFolderFromTheFileClaudeCodeKeepsThem(): Promise<void> {
    using host = new ClaudeTestHost();
    const home = host.directory.resolve("home");
    const usual = join(home, ".claude");
    const named = host.directory.resolve("named");
    const project = host.directory.resolve("project");
    for (const folder of [usual, named, project])
      mkdirSync(folder, { recursive: true });
    const configOf = (server: string): string => JSON.stringify({ mcpServers: { [server]: { command: server } },
      projects: { [realpathSync(project).replaceAll("\\", "/")]: { hasTrustDialogAccepted: true } } });
    const read = async (folder: string, configDir: string | undefined): Promise<string> => {
      const adapter = host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: configDir }, host.command, host.timings, home);
      const provider = new Provider("acc-1", "claude", "Home", folder, AuthStatus.Unknown, null, null, null, null, "t").withOwnMcpServers(true);
      const query = new FakeClaudeQuery([SdkMessages.init("s-usual", "none", null, []), SdkMessages.success("s-usual", "done")]);
      host.factory.next = query;
      await adapter.runTurn(new TurnRequest(provider, project, "Hi", new RequestedSettings("claude", null, null), null), new RecordingTurnListener(),
        new AbortController().signal);
      const listed = (await adapter.listOwnMcpServers(provider)).map(t => t.name).join(",");
      await adapter.shutdown();
      return [host.factory.lastOptions?.settingSources?.join(","), Object.keys(query.servers[0] ?? {}).join(","), listed].join("|");
    };

    writeFileSync(join(home, ".claude.json"), configOf("docs"));
    Assert.areEqual("user,project,local|docs|docs", await read(usual, undefined));
    Assert.areEqual("user||", await read(named, undefined));
    writeFileSync(join(named, ".claude.json"), configOf("named"));
    Assert.areEqual("user,project,local|named|named", await read(named, undefined));
    Assert.areEqual("user,project,local|named|named", await read(named, named));
    Assert.areEqual("user||", await read(usual, named));
    for (const folder of [usual, named])
      writeFileSync(join(folder, ".config.json"), String.empty);
    Assert.areEqual("user,project,local|docs|docs", await read(usual, undefined));
    Assert.areEqual("user,project,local|named|named", await read(named, undefined));
    writeFileSync(join(usual, ".config.json"), configOf("older"));
    writeFileSync(join(named, ".config.json"), JSON.stringify({ mcpServers: { older: { command: "older" } } }));
    Assert.areEqual("user,project,local|older|older", await read(usual, undefined));
    Assert.areEqual("user|older|older", await read(named, undefined));
    Assert.areEqual("user|older|older", await read(named, named));
  }

  @TestMethod
  public async keepsClaudesReasonForASharedServerThatWonAnOwnServersName(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const provider = host.createProvider().withOwnMcpServers(true);
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ mcpServers: { search: { command: "mine" } } }));
    const shared = new SharedMcpServerDefinition("search", SharedMcpTransport.Http, null, [], [], "https://search.example/mcp", [], null);
    const query = new FakeClaudeQuery([SdkMessages.init("s-won", "none", null, []), SdkMessages.success("s-won", "done")]);
    query.serversErrors = { search: "refused" };
    host.factory.next = query;
    const request = host.createRequest("Shared", provider);

    await adapter.runTurn(new TurnRequest(provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, null, [shared]),
      new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.isTrue(log.lines.includes(Resources.formatClaudeServerNotSet("search", "refused")));
  }

  @TestMethod
  public async thePersonsServerSettingsReachNoLogAndNoFailureWhenClaudeRefusesThem(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const provider = host.createProvider().withOwnMcpServers(true);
    const token = "own-server-token-value";
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "docs", env: { KEY: token } } } }));
    const refused = new FakeClaudeQuery([SdkMessages.init("s-no", "none", null, []), SdkMessages.success("s-no", "done")]);
    refused.serversErrors = { docs: `bad settings: ${token}` };
    host.factory.next = refused;

    const kept = await adapter.runTurn(host.createRequest("Refused", provider), new RecordingTurnListener(), new AbortController().signal);
    const failing = new FakeClaudeQuery([SdkMessages.init("s-throw", "none", null, []), SdkMessages.success("s-throw", "done")]);
    failing.serversFailure = new Error(`bad settings: ${token}`);
    host.factory.next = failing;
    const failed = await Assert.throwsAsync(() => adapter.runTurn(host.createRequest("Failing", provider), new RecordingTurnListener(), new AbortController().signal), ToolsUnavailableException);
    writeFileSync(join(provider.profileDir, ".claude.json"), `{ "mcpServers": { "docs": { "env": { "KEY": "${token}" } } }, not json`);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-bad", "none", null, []), SdkMessages.success("s-bad", "done")]);
    await adapter.runTurn(host.createRequest("Unreadable", provider), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, kept.outcome);
    Assert.areEqual(Resources.claudeOwnServersNotSet, failed.message);
    Assert.isTrue(log.lines.includes(Resources.formatClaudeOwnServerNotSet("docs")));
    Assert.isFalse(log.lines.some(t => t.includes(token)));
    Assert.isFalse(JSON.stringify(host.factory.optionsList).includes(token));
  }

  @TestMethod
  public async aTurnWithTheSwitchOnStartsWithoutThePersonsServersWhenTheirFileCannotBeReadAndLogsIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const provider = host.createProvider().withOwnMcpServers(true);
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), "{ not json");
    const query = new FakeClaudeQuery([SdkMessages.init("s-bad", "none", null, []), SdkMessages.success("s-bad", "done")]);
    host.factory.next = query;

    const result = await adapter.runTurn(host.createRequest("Bad", provider), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("[]", JSON.stringify(query.servers));
    Assert.isFalse(host.factory.lastOptions?.strictMcpConfig ?? true);
    Assert.isTrue(log.lines.some(t => t.startsWith("Claude's own MCP servers weren't read")));
  }

  @TestMethod
  public async aTurnWithTheSwitchOnStartsWithoutThePersonsServersWhenItsFolderIsGoneAndLogsIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const provider = host.createProvider().withOwnMcpServers(true);
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "docs" } } }));
    const query = new FakeClaudeQuery([SdkMessages.init("s-gone", "none", null, []), SdkMessages.success("s-gone", "done")]);
    host.factory.next = query;
    const request = host.createRequest("Gone", provider);

    const result = await adapter.runTurn(new TurnRequest(provider, join(host.directory.path, "gone"), request.prompt, request.requested, null),
      new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("[]", JSON.stringify(query.servers));
    Assert.isTrue(log.lines.some(t => t.startsWith("Claude's own MCP servers weren't read")));
  }

  @TestMethod
  public saysItsTurnsTakeTeamRunsTools(): void {
    using host = new ClaudeTestHost();

    Assert.isTrue(host.createAdapter().takesTeamRunTools);
    Assert.isTrue(host.createAdapter().answersPersonByTool);
    Assert.isTrue(host.createAdapter().takesNotes);
  }

  @TestMethod
  public async leavesThePersonsOwnServersOutOfATitleSession(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "docs" } } }));
    const query = new FakeClaudeQuery([SdkMessages.init("s-own-title", "none", null, []), SdkMessages.success("s-own-title", "The title")]);
    host.factory.next = query;
    const request = host.createRequest("Name this chat", provider);

    await TitleTurn.ask(adapter, new TurnRequest(provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, null, [], null,
      undefined, SharedMcpValues.none, null, true), new AbortController().signal);
    await adapter.shutdown();
    const options = host.factory.lastOptions;
    Assert.isDefined(options);

    Assert.areEqual(0, query.servers.length);
    Assert.isTrue(options.strictMcpConfig ?? false);
    Assert.areEqual("mcp__*", options.disallowedTools?.join(","));
  }

  @TestMethod
  public async leavesThePersonsMemoryToClaudeCodeInAChatTurnAndTurnsItOffForATitleSessionWithNoToolToSaveToIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const profile = host.directory.resolve(".claude");
    const adapter = host.createAdapter({ ...host.environment, CLAUDE_CODE_DISABLE_AUTO_MEMORY: undefined });
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    await adapter.runTurn(host.createRequest("Remember tabs", host.createProvider("acc-1", ".claude")), new RecordingTurnListener(), new AbortController().signal);
    const options = host.factory.lastOptions;
    const chat = [options?.env?.["CLAUDE_CODE_DISABLE_AUTO_MEMORY"] ?? null, options?.env?.["CLAUDE_CONFIG_DIR"] ?? null, options?.settingSources?.join(",") ?? null,
      options?.disallowedTools?.join(",") ?? null];
    await adapter.shutdown();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-title", "none", null, []), SdkMessages.success("s-title", "The title")]);
    const request = host.createRequest("Name this chat");

    await TitleTurn.ask(adapter, new TurnRequest(null, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, null, [], null,
      () => false, SharedMcpValues.none, null, true), new AbortController().signal);
    const title = host.factory.lastOptions;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([null, profile, "user", "mcp__*"]), JSON.stringify(chat));
    Assert.areEqual("[]", JSON.stringify(title?.tools));
    Assert.areEqual("1", title?.env?.["CLAUDE_CODE_DISABLE_AUTO_MEMORY"]);
  }

  @TestMethod
  public async keepsAChatTurnsMemoryInTheTeammatesOwnFolderWithTheProfilesMemoryMergedInAndATitleSessionsNowhere(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, undefined, host.directory.resolve("home"));
    const provider = host.createProvider("acc-1", "work");
    const name = ClaudeMemoryFolder.nameOf(realpathSync(host.directory.path));
    mkdirSync(join(provider.profileDir, "projects", name, "memory"), { recursive: true });
    writeFileSync(join(provider.profileDir, "projects", name, "memory", "MEMORY.md"), "- [Tabs](tabs.md)\n");
    const own = host.directory.resolve("data", "memory", "t1");
    const memory = new TurnMemory(own, true, [provider.profileDir]);
    const request = host.createRequest("Remember tabs", provider);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);

    await adapter.runTurn(new TurnRequest(provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, null, [], null,
      () => false, SharedMcpValues.none, null, false, null, false, null, [], memory), new RecordingTurnListener(), new AbortController().signal);
    const chat = host.factory.lastOptions?.settings;
    await adapter.shutdown();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-title", "none", null, []), SdkMessages.success("s-title", "The title")]);
    await TitleTurn.ask(adapter, new TurnRequest(null, request.workingDirectory, "Name this chat", request.requested, null, [], null, null, {}, false, null, [], null,
      () => false, SharedMcpValues.none, null, true, null, false, null, [], memory), new AbortController().signal);
    const title = host.factory.lastOptions?.settings;
    await adapter.shutdown();

    const folder = join(own, "projects", name, "memory");
    Assert.areEqual(JSON.stringify({ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS, autoMemoryDirectory: folder }), JSON.stringify(chat));
    Assert.areEqual("- [Tabs](tabs.md)\n", readFileSync(join(folder, "MEMORY.md"), "utf8"));
    Assert.areEqual(JSON.stringify({ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS }), JSON.stringify(title));
  }

  @TestMethod
  public async keepsAChatTurnsMemoryInTheUsualFolderAndLeavesItToTheProfileWithANoteWhenThePersonsSettingsCantBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    const usual = host.directory.resolve("usual");
    const log = new RecordingLog();
    const adapter = host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: usual }, undefined, undefined, host.directory.resolve("home"), log);
    const name = ClaudeMemoryFolder.nameOf(realpathSync(host.directory.path));
    const listener = new RecordingTurnListener();
    const run = async (): Promise<unknown> => {
      const request = host.createRequest("Remember tabs", host.createProvider());
      host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
      await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, null, [],
        null, () => false, SharedMcpValues.none, null, false, null, false, null, [], new TurnMemory(host.directory.resolve("own"), false, [])),
      listener, new AbortController().signal);
      await adapter.shutdown();
      return host.factory.lastOptions?.settings;
    };

    const shared = await run();
    mkdirSync(usual, { recursive: true });
    writeFileSync(join(usual, "settings.json"), "{");
    const unread = await run();

    Assert.areEqual(JSON.stringify({ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS, autoMemoryDirectory: join(usual, "projects", name, "memory") }),
      JSON.stringify(shared));
    Assert.areEqual(JSON.stringify({ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS }), JSON.stringify(unread));
    const note = Resources.formatClaudeMemoryUnplaced(Resources.formatClaudeSettingsUnreadable(join(usual, "settings.json")));
    Assert.areEqual(1, log.lines.filter(t => t === note).length, JSON.stringify(log.lines));
    Assert.areEqual(1, listener.texts.filter(t => t === note).length, JSON.stringify(listener.texts));
  }

  @TestMethod
  public async startsTheChatsNextTurnInANewChatThatCopiesTheMemoryInAgainWhenTheOpenChatsCopyInFailed(): Promise<void> {
    using host = new ClaudeTestHost();
    const usual = host.directory.resolve("usual");
    mkdirSync(usual, { recursive: true });
    writeFileSync(join(usual, "settings.json"), "{");
    const adapter = host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: usual }, undefined, undefined, host.directory.resolve("home"));
    const provider = host.createProvider();
    const name = ClaudeMemoryFolder.nameOf(realpathSync(host.directory.path));
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-m", "none", null, []), new StampedStep(SdkMessages.success("s-m", "First")),
      new WaitForCloseStep()]);
    host.factory.queued.push(new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-m", "none", null, []), new StampedStep(SdkMessages.success("s-m", "Second")),
      new WaitForCloseStep()]));
    const request = (prompt: string, resume: string | null): TurnRequest => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, [], null, null, {}, false, null, [], null, () => false, SharedMcpValues.none, null, false, null, false, null, [],
      new TurnMemory(host.directory.resolve("own"), false, []));

    try {
      await adapter.runTurn(request("First", null), new RecordingTurnListener(), new AbortController().signal);
      writeFileSync(join(usual, "settings.json"), "{}");
      const second = await adapter.runTurn(request("Second", "s-m"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, second.outcome);
      Assert.areEqual(2, host.factory.queries.length);
      Assert.areEqual(JSON.stringify([{ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS },
        { fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS, autoMemoryDirectory: join(usual, "projects", name, "memory") }]),
        JSON.stringify(host.factory.optionsList.map(t => t.settings)));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async refusesAnOrdinaryRequestAtTheIsolatedEntry(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(host.environment);
    const request = host.createRequest("Question");

    Assert.isNull(await adapter.askIsolated(request, new RecordingTurnListener(), new AbortController().signal));
    Assert.areEqual(0, host.factory.promptTexts.length);
    await adapter.shutdown();
  }

  @TestMethod
  @TestData("2.1.289 (Claude Code)")
  @TestData("unknown")
  public async refusesAnUnverifiedClaudeBeforeSendingTheQuestion(version: string): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CLAUDE_VERSION: version });
    const request = host.createRequest("@~/notes");
    const isolated = new TurnRequest(null, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, null, [],
      null, undefined, SharedMcpValues.none, null, true);
    Assert.isNull(await adapter.askIsolated(isolated, new RecordingTurnListener(), new AbortController().signal));
    Assert.areEqual(0, host.factory.promptTexts.length);
    await adapter.shutdown();
  }

  @TestMethod
  @TestData("Name this chat about @~/notes", false)
  @TestData("Summarize this pasted output:\n@/tmp/notes and \"@~/two words.txt\"", true)
  @TestData("Read a file, run a command and send a message.\n@C:\\sample.txt @\"C:\\two words.txt\"", true)
  public async asksForATitleWithNoToolsOrFileMentionsAsForSummariesAndQuestions(prompt: string, summary: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CLAUDE_VERSION: "2.1.290 (Claude Code)" });
    const query = new FakeClaudeQuery([SdkMessages.init("s-title", "none", null, []), SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("The title")], "claude-opus-5"),
      SdkMessages.success("s-title", "The title")]);
    host.factory.next = query;
    const request = host.createRequest(prompt);

    const isolated = new TurnRequest(null, request.workingDirectory, request.prompt, request.requested, null, [], null, null,
      { CLAUDE_CODE_DISABLE_ATTACHMENTS: "0" }, false, null, [], null,
      () => false, SharedMcpValues.none, null, true);
    const answer = await (summary ? SummaryTurn : TitleTurn).ask(adapter, isolated, new AbortController().signal);
    const options = host.factory.lastOptions;
    Assert.isDefined(options);

    Assert.areEqual("1", options.env?.["CLAUDE_CODE_DISABLE_ATTACHMENTS"]);
    Assert.areEqual("The title", answer);
    Assert.areEqual(prompt, host.factory.promptTexts.join(","));
    Assert.areEqual("[]", JSON.stringify(options.tools));
    Assert.isFalse(options.persistSession ?? true);
    Assert.areEqual(1, options.maxTurns);
    Assert.areEqual(String.empty, options.systemPrompt);
    Assert.areEqual("[]", JSON.stringify(options.settingSources));
    Assert.areEqual("{}", JSON.stringify(options.mcpServers));
    while (query.closeCount === 0)
      await new Promise(resolve => setImmediate(resolve));
    await adapter.shutdown();

    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-chat", "none", null, []), SdkMessages.success("s-chat", "done")]);
    await adapter.runTurn(host.createRequest("A chat's turn"), new RecordingTurnListener(), new AbortController().signal);
    const usual = host.factory.lastOptions;
    await adapter.shutdown();
    Assert.isDefined(usual);
    Assert.isUndefined(usual.env?.["CLAUDE_CODE_DISABLE_ATTACHMENTS"]);
    Assert.isUndefined(usual.tools);
    Assert.isUndefined(usual.persistSession);
  }

  @TestMethod
  public async servesTeamRunsToolsAtTheEndpointWithTheChatsOwnTokenAndAllowsAReadOnlyOneWithoutAskingAndRefusesOtherMcpTools(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const tokens = new SessionTokens();
    const endpoint = new RecordingMcpEndpoint(tokens, "session-1", "member-token");
    const tools = new TurnTools({
      listToolsAsync: () => Promise.resolve([{ name: "teamrun_list_chats", annotations: { readOnlyHint: true } }]), callToolAsync: () => Promise.resolve({})
    }, [], endpoint);
    const own = new ToolAskStep("mcp__teamrun__teamrun_list_chats", { project_id: "p1" }, "tu-own");
    const other = new ToolAskStep("mcp__elsewhere__run", {}, "tu-other");
    const query = new FakeClaudeQuery([SdkMessages.init("s-tools", "none", null, []), own, other, SdkMessages.success("s-tools", "done")]);
    host.factory.next = query;
    const request = host.createRequest("List the chats");

    await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, tools),
      listener, new AbortController().signal);
    const options = host.factory.lastOptions;
    await adapter.shutdown();

    Assert.isDefined(options);
    const token = endpoint.lastIssued;
    Assert.areEqual(1, endpoint.issued.length);
    Assert.areEqual(JSON.stringify([{ teamrun: { type: "http", url: "http://127.0.0.1:4711/mcp", headers: { Authorization: `Bearer ${token}` }, timeout: 420000 } }]),
      JSON.stringify(query.servers));
    Assert.isTrue(token.length > 0);
    Assert.isNull(tokens.find(token));
    Assert.areEqual("{}", JSON.stringify(options.mcpServers));
    Assert.areEqual(0, options.disallowedTools?.length);
    Assert.areEqual(JSON.stringify({ behavior: "allow", updatedInput: { project_id: "p1" } }), JSON.stringify(own.result));
    Assert.areEqual(JSON.stringify({ behavior: "deny", message: "TeamRun lets Claude use only TeamRun's own MCP tools and the shared servers turned on for it." }),
      JSON.stringify(other.result));
    Assert.areEqual(0, listener.asks.length);
    Assert.isFalse([JSON.stringify(options), JSON.stringify(listener)].some(t => t.includes(token) || t.includes("member-token")));
  }

  @TestMethod
  public async runsATeamRunToolTheChatApprovedWithoutACardAndAsksForOneItHasNotApprovedThatRunsOnceAllowed(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow");
    const tools = new TurnTools({
      listToolsAsync: () => Promise.resolve([{ name: "teamrun_delete_chat" }, { name: "teamrun_rename_chat", annotations: { readOnlyHint: false } }]),
      callToolAsync: () => Promise.resolve({})
    }, ["teamrun_delete_chat"], new RecordingMcpEndpoint(new SessionTokens(), "session-1", "member-token"));
    const approved = new ToolAskStep("mcp__teamrun__teamrun_delete_chat", { chat_id: "c1" }, "tu-approved");
    const unapproved = new ToolAskStep("mcp__teamrun__teamrun_rename_chat", { chat_id: "c1", title: "Plans" }, "tu-unapproved");
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-approved", "none", null, []), approved, unapproved, SdkMessages.success("s-approved", "done")]);
    const request = host.createRequest("Tidy the chats");

    await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, tools),
      listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify({ behavior: "allow", updatedInput: { chat_id: "c1" } }), JSON.stringify(approved.result));
    Assert.areEqual(JSON.stringify(["mcp__teamrun__teamrun_rename_chat"]), JSON.stringify(listener.asks.map(t => t.nativeKind)));
    Assert.isTrue(JSON.stringify(unapproved.result).startsWith("{\"behavior\":\"allow\""));
  }

  @TestMethod
  public async addsTheChatsScratchFolderAndWritesThereWithoutACardOnlyThroughClaudesOwnFileToolsWhileAnyOtherWriteStillAsks(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisions.push("deny", "deny", "deny", "deny", "deny", "deny", "deny");
    const scratch = join(host.directory.path, "scratch", "c1");
    const written = new ToolAskStep("Write", { file_path: join(scratch, "probe.js"), content: "x" }, "tu-write");
    const edited = new ToolAskStep("MultiEdit", { file_path: join(scratch, "deep", "notes.md"), edits: [] }, "tu-multi");
    const outside = new ToolAskStep("Edit", { file_path: join(host.directory.path, "a.ts"), old_string: "a", new_string: "b" }, "tu-outside");
    const escaped = new ToolAskStep("Write", { file_path: join(scratch, "..", "c2", "x.js"), content: "x" }, "tu-escaped");
    const relative = new ToolAskStep("Write", { file_path: "probe.js", content: "x" }, "tu-relative");
    const command = new ToolAskStep("Bash", { command: `rm -rf ${scratch}` }, "tu-bash");
    const named = new ToolAskStep("mcp__docs__Write", { path: join(scratch, "notes.md") }, "tu-mcp");
    const keyed = new ToolAskStep("Write", { path: join(scratch, "probe.js"), content: "x" }, "tu-keyed");
    const notebook = new ToolAskStep("NotebookEdit", { notebook_path: join(scratch, "probe.ipynb"), new_source: "x" }, "tu-notebook");
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-scratch", "none", null, []), written, edited, outside, escaped, relative, command, named, keyed,
      notebook, SdkMessages.success("s-scratch", "done")]);
    const request = host.createRequest("Probe it", host.createProvider().withOwnMcpServers(true));

    await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, null, [],
      null, undefined, SharedMcpValues.none, null, false, null, false, scratch), listener, new AbortController().signal);
    const options = host.factory.lastOptions;
    await adapter.shutdown();

    Assert.isDefined(options);
    Assert.areEqual(JSON.stringify([scratch]), JSON.stringify(options.additionalDirectories));
    Assert.areEqual(JSON.stringify([{ behavior: "allow", updatedInput: written.input }, { behavior: "allow", updatedInput: edited.input },
      { behavior: "allow", updatedInput: notebook.input }]), JSON.stringify([written.result, edited.result, notebook.result]));
    Assert.areEqual("Edit,Write,Write,Bash,mcp__docs__Write,Write", listener.asks.map(t => t.nativeKind).join(","));
  }

  @TestMethod
  public async addsTheChatsExtraFoldersAfterItsScratchFolderAndAsksForAnEditThereAsInTheWorkingFolder(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisions.push("deny");
    const scratch = join(host.directory.path, "scratch", "c1");
    const api = join(host.directory.path, "api");
    const docs = join(host.directory.path, "docs");
    const edit = new ToolAskStep("Edit", { file_path: join(api, "a.ts"), old_string: "a", new_string: "b" }, "tu-api");
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-extra", "none", null, []), edit, SdkMessages.success("s-extra", "done")]);
    const request = host.createRequest("Edit the api");

    await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, null, [],
      null, undefined, SharedMcpValues.none, null, false, null, false, scratch, [api, docs]), listener, new AbortController().signal);
    const withScratch = host.factory.lastOptions?.additionalDirectories;
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-alone", "none", null, []), SdkMessages.success("s-alone", "done")]);
    await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, null, [],
      null, undefined, SharedMcpValues.none, null, false, null, false, null, [docs]), new RecordingTurnListener(), new AbortController().signal);
    const alone = host.factory.lastOptions?.additionalDirectories;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([scratch, api, docs]), JSON.stringify(withScratch));
    Assert.areEqual(JSON.stringify([docs]), JSON.stringify(alone));
    Assert.areEqual("Edit", listener.asks.map(t => t.nativeKind).join(","));
  }

  @TestMethod
  public async addsNoDirectoryForATurnWithoutAScratchFolder(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-plain", "none", null, []), SdkMessages.success("s-plain", "done")]);

    await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);
    const options = host.factory.lastOptions;
    await adapter.shutdown();

    Assert.isDefined(options);
    Assert.isUndefined(options.additionalDirectories);
  }

  @TestMethod
  public async asksForATeamRunToolWhenItsListCannotBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisions.push("deny");
    const tools = new TurnTools({ listToolsAsync: () => Promise.reject(new Error("The tools are not listed.")), callToolAsync: () => Promise.resolve({}) },
      [], new RecordingMcpEndpoint(new SessionTokens(), "session-1", "member-token"));
    const asked = new ToolAskStep("mcp__teamrun__teamrun_list_chats", {}, "tu-unlisted");
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-unlisted", "none", null, []), asked, SdkMessages.success("s-unlisted", "done")]);
    const request = host.createRequest("List the chats");

    await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, tools),
      listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(1, listener.asks.length);
    Assert.isTrue(JSON.stringify(asked.result).startsWith("{\"behavior\":\"deny\""));
  }

  @TestMethod
  public async failsTheTurnAndClosesTheChatAndRevokesItsTokenWhenClaudeRefusesItsServers(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    const endpoint = new RecordingMcpEndpoint(tokens, "session-1", "member-token");
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, [], endpoint);
    const query = new FakeClaudeQuery([SdkMessages.init("s-refused", "none", null, []), SdkMessages.success("s-refused", "done")]);
    query.serversFailure = new Error("The servers weren't set.");
    host.factory.next = query;
    const request = host.createRequest("List the chats");

    await Assert.throwsAsync(() => adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null,
      {}, false, tools), new RecordingTurnListener(), new AbortController().signal), Error);

    const [token] = endpoint.issued;
    Assert.areEqual(1, endpoint.issued.length);
    Assert.isDefined(token);
    Assert.isNull(tokens.find(token));
    Assert.areEqual(1, query.closeCount);
    Assert.areEqual(0, query.inputs.length);
  }

  @TestMethod
  public async adoptsTheChatsKeptTokenIntoTheNextTurnOnTheOpenQueryAndRevokesItWhenTheChatCloses(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    const first = new RecordingMcpEndpoint(tokens, "turn-1");
    const second = new RecordingMcpEndpoint(tokens, "turn-2");
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.taskStarted("s-kept", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-kept", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-kept", "Second")),
      new WaitForCloseStep()
    ]);

    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, first), new RecordingTurnListener(), new AbortController().signal);
    tokens.close("turn-1");
    const next = await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Next", "s-kept", second), new RecordingTurnListener(), new AbortController().signal);
    const during = tokens.find(first.lastIssued);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, next.outcome);
    Assert.areEqual(1, host.factory.queries.length);
    Assert.areEqual("1,0", [first.issued.length, second.issued.length].join(","));
    Assert.areEqual("turn-2", during);
    Assert.isNull(tokens.find(first.lastIssued));
  }

  @TestMethod
  public async letsEachFinishedReplyButTheLastGoWhileItsChatIsOpen(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const endpoint = new RecordingMcpEndpoint();
    const replies = new FinishedReplies();
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-kept", "none", null, []),
      new StampedStep(SdkMessages.success("s-kept", "First")),
      ...["Second", "Third", "Fourth"].flatMap(t => [new WaitForInputStep(), new StampedStep(SdkMessages.success("s-kept", t))]),
      new WaitForCloseStep()
    ]);
    try {
      for (let i = 0; i < 4; i++)
        await replies.runAsync(adapter, ClaudeAdapterTests.toolRequest(host, "Next", i === 0 ? null : "s-kept", endpoint));

      Assert.areEqual("4", await replies.reachableAsync("4"));
      Assert.areEqual(1, host.factory.queries.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsTheSenderTokenOutOfAServedChatsEnvironmentAndItsNextTurnsSoServersClaudeStartsItselfNeverGetIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.taskStarted("s-kept", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-kept", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-kept", "Second")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;

    await adapter.runTurn(ClaudeAdapterTests.senderRequest(host, "Start", null, new RecordingMcpEndpoint(tokens, "turn-1"), "first-token"), new RecordingTurnListener(),
      new AbortController().signal);
    tokens.close("turn-1");
    const next = await adapter.runTurn(ClaudeAdapterTests.senderRequest(host, "Next", "s-kept", new RecordingMcpEndpoint(tokens, "turn-2"), "second-token"),
      new RecordingTurnListener(), new AbortController().signal);
    const environment = host.factory.lastOptions?.env;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, next.outcome);
    Assert.areEqual(1, host.factory.queries.length);
    Assert.areEqual("undefined,t1", [String(environment?.["TEAMRUN_SENDER_TOKEN"]), environment?.["TEAMRUN_TEST_VARIABLE"]].join(","));
    Assert.isTrue(query.flagSettings.length > 0);
    Assert.isFalse(JSON.stringify(query.flagSettings).includes("TEAMRUN_SENDER_TOKEN"));
  }

  @TestMethod
  public async keepsAWakesSenderTokenOutOfAServedChat(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-woken", "none", null, []),
      SdkMessages.taskStarted("s-woken", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-woken", "watcher", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-woken", "Started")),
      SdkMessages.taskNotification("s-woken", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-woken", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({ TEAMRUN_SENDER_TOKEN: "wake-token" });
    await listener.wakeTurn.useToolsAsync(ClaudeAdapterTests.toolsOf(new RecordingMcpEndpoint(tokens, "wake")));
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    await adapter.runTurn(ClaudeAdapterTests.senderRequest(host, "Start", null, new RecordingMcpEndpoint(tokens, "turn"), "turn-token"), listener,
      new AbortController().signal);
    tokens.close("turn");
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual(JSON.stringify([{ env: {} }]), JSON.stringify(query.flagSettings));
  }

  @TestMethod
  public async opensANewQueryForTheChatsNextTurnWhenTheServedToolsChangedSinceTheOpenQueryListedThem(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    const served = ["terminal_run"];
    const toolsOf = (session: string): TurnTools => new TurnTools({ listToolsAsync: () => Promise.resolve(served.map(t => ({ name: t }))),
      callToolAsync: () => Promise.resolve({}) }, [], new RecordingMcpEndpoint(tokens, session));
    const request = (prompt: string, resume: string | null, session: string): TurnRequest => new TurnRequest(null, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, [], null, null, {}, false, toolsOf(session));
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.taskStarted("s-kept", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-kept", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-kept", "Second")),
      new WaitForCloseStep()
    ]);
    host.factory.queued.push(new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-kept", "none", null, []),
      new StampedStep(SdkMessages.success("s-kept", "Changed")), new WaitForCloseStep()]));

    await adapter.runTurn(request("Start", null, "turn-1"), new RecordingTurnListener(), new AbortController().signal);
    tokens.close("turn-1");
    const next = new RecordingTurnListener();
    await adapter.runTurn(request("Next", "s-kept", "turn-2"), next, new AbortController().signal);
    const kept = host.factory.queries.length;
    tokens.close("turn-2");
    served.push("computer_click");
    const listener = new RecordingTurnListener();
    const changed = await adapter.runTurn(request("Changed", "s-kept", "turn-3"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 1, 2]), JSON.stringify([changed.outcome, kept, host.factory.queries.length]));
    Assert.areEqual(JSON.stringify(["", Resources.formatClaudeChatEndedForChange([Resources.claudeToolsCause])]),
      JSON.stringify([next, listener].map(t => t.details.filter(u => u.kind === DetailKind.Note).map(u => u.text).join("|"))));
  }

  @TestMethod
  public async runsEachReplyWithTheStepLimitSetWhenItStartsAndResumesTheChatOnANewQueryOnlyWhenItChanged(): Promise<void> {
    using host = new ClaudeTestHost();
    let limit: number | null = 500;
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, undefined, () => limit);
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.taskStarted("s-kept", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-kept", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-kept", "Second")),
      new WaitForCloseStep()
    ]);
    const answering = (): FakeClaudeQuery => new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-kept", "none", null, []),
      new StampedStep(SdkMessages.success("s-kept", "Done")), new WaitForCloseStep()]);
    host.factory.queued.push(answering(), answering());
    const runs: StepLimitRun[] = [];
    const runAsync = async (resume: string | null): Promise<void> => {
      const listener = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("Go on", null, resume), listener, new AbortController().signal);
      const options = host.factory.lastOptions;
      runs.push(new StepLimitRun(host.factory.queries.length, options?.maxTurns ?? null, options?.resume ?? null,
        listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|")));
    };

    try {
      await runAsync(null);
      await runAsync("s-kept");
      limit = null;
      await runAsync("s-kept");
      limit = 3;
      await runAsync("s-kept");

      Assert.areEqual(JSON.stringify([new StepLimitRun(1, 500, null, ""), new StepLimitRun(1, 500, null, ""),
        new StepLimitRun(2, null, "s-kept", Resources.formatClaudeChatEndedForChange([Resources.claudeStepLimitCause])), new StepLimitRun(3, 3, "s-kept", "")]), JSON.stringify(runs));
      Assert.isFalse("maxTurns" in (host.factory.optionsList[1] ?? { maxTurns: 0 }));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async letsAWorkingWakeReplyEndBeforeAMessageWithAChangedStepLimitEndsItsQueryAlsoWhenThatMessageIsStopped(stopped: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    let limit: number | null = 500;
    const changedRead = Promise.withResolvers<void>();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, undefined, () => {
      if (Object.isNull(limit))
        changedRead.resolve();
      return limit;
    });
    const reply = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.taskStarted("s-kept", "tests", undefined, true, "npm test"),
      new StampedStep(SdkMessages.success("s-kept", "Started")),
      SdkMessages.taskNotification("s-kept", "tests", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The tests passed")], "claude-opus-5"),
      reply,
      SdkMessages.success("s-kept", "Done"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    host.factory.queued.push(new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-kept", "none", null, []),
      new StampedStep(SdkMessages.success("s-kept", "Answered")), new WaitForCloseStep()]));
    const first = new RecordingTurnListener();
    const woken = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const following = first.wakeTurn.follow(woken, new AbortController().signal);
    const stopping = new AbortController();

    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await woken.textAsync("The tests passed");
      limit = null;
      const next = adapter.runTurn(host.createRequest("Next", null, "s-kept"), new RecordingTurnListener(), stopping.signal);
      await changedRead.promise;
      await new Promise(resolve => setImmediate(resolve));
      if (stopped) {
        stopping.abort();
        await next;
      }
      const during = [host.factory.queries.length, query.interruptCount, query.closeCount].join();
      reply.open();
      const wake = await following;
      const answered = await next;

      Assert.areEqual("1,0,0", during);
      Assert.areEqual(TurnOutcome.Completed, wake.outcome);
      Assert.areEqual(stopped ? TurnOutcome.Interrupted : TurnOutcome.Completed, answered.outcome);
      Assert.areEqual(stopped ? 1 : 2, host.factory.queries.length);
      Assert.areEqual(stopped, "maxTurns" in (host.factory.lastOptions ?? {}));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async releasesAKeptChatWhoseNextTurnFailsBeforeSendingSoItClosesAtItsIdleLimitWithoutASecondQuery(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-kept", "none", null, []), new StampedStep(SdkMessages.success("s-kept", "Started")),
      new WaitForCloseStep()]);
    host.factory.next = query;
    const first = await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
    const removed = new MessageAttachment("shot.png", "image/png", 10, host.directory.resolve("shot.png"));

    try {
      const failure = await adapter.runTurn(new TurnRequest(null, host.directory.path, "Look", new RequestedSettings("claude", null, null), first.nativeSessionId, [removed]),
        new RecordingTurnListener(), new AbortController().signal).then(() => null, (error: unknown) => error);
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "The kept chat started no idle limit after its failed turn.");
      await Wait.until(() => query.closeCount === 1, "The kept chat was not closed at its idle limit.");

      Assert.areEqual("ENOENT", failure instanceof Error && "code" in failure ? failure.code : null);
      Assert.areEqual(1, host.factory.queries.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async closesANewChatWhenTheNoteThatClaudeRefusedItsSenderFails(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-new", "none", null, []), SdkMessages.success("s-new", "done"), new WaitForCloseStep()]);
    query.flagSettingsFailure = new Error("settings closed");
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.refusedDetail = Resources.formatClaudeSenderRefused("");

    try {
      const failure = await adapter.runTurn(new TurnRequest(provider, host.directory.path, "Hi", new RequestedSettings("claude", null, null), null, [], null, null,
        { [ProtocolResources.senderTokenVariable]: "sender-1" }), listener, new AbortController().signal).then(() => null, (error: unknown) => error);
      await Wait.until(() => query.closeCount === 1, "The new chat was not closed after its sender's note failed.");

      Assert.areEqual("The listener refused the detail.", failure instanceof Error ? failure.message : null);
      Assert.areEqual(1, host.factory.queries.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async opensANewQueryForATurnThatResumesAKeptChatAnotherTurnHasReservedAndLeavesThatTurnItsChat(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-kept", "none", null, []), new StampedStep(SdkMessages.success("s-kept", "Started")),
      new WaitForInputStep(), new StampedStep(SdkMessages.success("s-kept", "Kept")), new WaitForCloseStep()]);
    host.factory.next = query;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-kept", "none", null, []), SdkMessages.success("s-kept", "Again")]));
    const provider = host.createProvider().withOwnMcpServers(true);
    const request = (prompt: string, resume: string | null): TurnRequest => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, [], null, null, { [ProtocolResources.senderTokenVariable]: "sender-1" });
    const first = await adapter.runTurn(request("Start", null), new RecordingTurnListener(), new AbortController().signal);
    const reads = query.serverStatusReads;
    const read = new GateStep();
    query.serverStatusGate = read;

    try {
      const held = adapter.runTurn(request("Kept", first.nativeSessionId), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => query.serverStatusReads === reads + 1, "The held turn did not read the servers' status.");
      const again = await adapter.runTurn(request("Again", first.nativeSessionId), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, again.outcome);
      Assert.areEqual(2, host.factory.queries.length);
      Assert.areEqual("s-kept", host.factory.optionsList[1]?.resume);
      read.open();
      Assert.areEqual(TurnOutcome.Completed, (await held).outcome);
      Assert.areEqual(2, query.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async opensANewQueryWithTheNewModelAndEffortForATurnThatResumesASessionWhileItsTurnStillRunsAndLeavesTheRunningTurnItsOwnQuery(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const running = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-busy", "none", null, []),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Working")], "claude-opus-5")), gate,
      new StampedStep(SdkMessages.success("s-busy", "Done")), new WaitForCloseStep()]);
    host.factory.next = running;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-busy", "none", null, []), SdkMessages.success("s-busy", "Changed")]));
    const listener = new RecordingTurnListener();

    try {
      const held = adapter.runTurn(host.createRequest("Start", null, null, "sonnet", "low"), listener, new AbortController().signal);
      await Wait.until(() => listener.texts.join("").includes("Working"), "The running turn did not reply.");
      const changed = await adapter.runTurn(host.createRequest("Again", null, "s-busy", "opus", "high"), new RecordingTurnListener(), new AbortController().signal);
      const during = running.closeCount;
      gate.open();
      const ended = await held;

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "s-busy", TurnOutcome.Completed, "s-busy"]),
        JSON.stringify([ended.outcome, ended.nativeSessionId, changed.outcome, changed.nativeSessionId]));
      Assert.areEqual(JSON.stringify([[null, "sonnet", "low"], ["s-busy", "opus", "high"]]),
        JSON.stringify(host.factory.optionsList.map(t => [t.resume ?? null, t.model, t.effort])));
      Assert.areEqual(JSON.stringify([0, 1, 0]), JSON.stringify([during, running.inputs.length, running.interruptCount]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsANewSessionOnANewQueryForATurnThatResumesNothingAfterAResetWhetherTheOldSessionIsKeptOrStillStarting(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const starting = new GateStep();
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-old", "none", null, []), new StampedStep(SdkMessages.success("s-old", "Old")),
      new WaitForInputStep(), new StampedStep(SdkMessages.success("s-old", "Unused")), new WaitForCloseStep()]);
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-new", "none", null, []), SdkMessages.success("s-new", "New")]),
      new FakeClaudeQuery([starting, SdkMessages.init("s-slow", "none", null, []), SdkMessages.success("s-slow", "Slow")]),
      new FakeClaudeQuery([SdkMessages.init("s-reset", "none", null, []), SdkMessages.success("s-reset", "Reset")]));
    const provider = host.createProvider();
    const request = (prompt: string): TurnRequest => new TurnRequest(provider, host.directory.path, prompt, new RequestedSettings("claude", null, null), null);

    try {
      const old = await adapter.runTurn(request("Old task"), new RecordingTurnListener(), new AbortController().signal);
      const fresh = await adapter.runTurn(request("New task"), new RecordingTurnListener(), new AbortController().signal);
      const slow = adapter.runTurn(request("Slow task"), new RecordingTurnListener(), new AbortController().signal);
      await Wait.until(() => host.factory.queries.length === 3, "The slow turn did not open its query.");
      const reset = await adapter.runTurn(request("After the reset"), new RecordingTurnListener(), new AbortController().signal);
      starting.open();
      const ended = await slow;

      Assert.areEqual("s-old s-new s-reset s-slow", [old, fresh, reset, ended].map(t => t.nativeSessionId).join(" "));
      Assert.areEqual(4, host.factory.queries.length);
      Assert.areEqual("undefined,undefined,undefined,undefined", host.factory.optionsList.map(t => String(t.resume)).join(","));
      Assert.areEqual(1, host.factory.queries[0]?.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsANewSessionOnANewQueryForATurnThatResumesNothingAfterAResetWhileAnotherTurnsSessionIsStillRunning(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const running = new GateStep();
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-running", "none", null, []), running,
      new StampedStep(SdkMessages.success("s-running", "Running")), new WaitForCloseStep()]);
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-reset", "none", null, []), SdkMessages.success("s-reset", "Reset")]));
    const provider = host.createProvider();
    const request = (prompt: string): TurnRequest => new TurnRequest(provider, host.directory.path, prompt, new RequestedSettings("claude", null, null), null);
    const runningListener = new RecordingTurnListener();
    const resetListener = new RecordingTurnListener();

    try {
      const pending = adapter.runTurn(request("Running task"), runningListener, new AbortController().signal);
      await Wait.until(() => runningListener.starts.length === 1, "The running turn did not start its session.");
      const reset = await adapter.runTurn(request("After the reset"), resetListener, new AbortController().signal);
      running.open();
      const ended = await pending;

      Assert.areEqual("s-reset s-running", [reset, ended].map(t => t.nativeSessionId).join(" "));
      Assert.areEqual(`${TurnOutcome.Completed} ${TurnOutcome.Completed}`, [reset, ended].map(t => t.outcome).join(" "));
      Assert.areEqual("s-reset false", [resetListener.starts[0]?.nativeSessionId, resetListener.starts[0]?.resumedNativeSession].join(" "));
      Assert.areEqual(2, host.factory.queries.length);
      Assert.areEqual("undefined,undefined", host.factory.optionsList.map(t => String(t.resume)).join(","));
      Assert.areEqual(1, host.factory.queries[0]?.inputs.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async releasesAKeptChatWhenTheNoteThatItEndsForRefusedToolsFailsSoItsSilenceLimitStarts(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    let now = 0;
    const tokens = new SessionTokens(() => now);
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.taskStarted("s-kept", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-kept", "Started")),
      new WaitForCloseStep()
    ]);

    try {
      await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, new RecordingMcpEndpoint(tokens, "turn-1")), new RecordingTurnListener(),
        new AbortController().signal);
      tokens.close("turn-1");
      now = CoreResources.sessionTokenLifetime;
      const listener = new RecordingTurnListener();
      listener.refusedDetail = Resources.claudeChatEndedForTools;

      const added = new RecordingMcpEndpoint(tokens, "turn-2", "c1/t2");
      const failure = await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Again", "s-kept", added), listener,
        new AbortController().signal).then(() => null, (error: unknown) => error);

      Assert.areEqual("The listener refused the detail.", failure instanceof Error ? failure.message : null);
      Assert.areEqual(1, host.idleTimer.pendingWithin(host.timings.silenceLimit));
      Assert.areEqual(1, host.factory.queries.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async opensANewQueryForTheChatsNextTurnWhenOnlyOneOfItsTurnsServesToolsAndTheirListCannotBeRead(toolsFirst: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const tools = new TurnTools({ listToolsAsync: () => Promise.reject(new Error("The tools are not listed.")), callToolAsync: () => Promise.resolve({}) },
      [], new RecordingMcpEndpoint(new SessionTokens(), "turn-1"));
    const request = (prompt: string, resume: string | null, served: TurnTools | null): TurnRequest => new TurnRequest(null, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, [], null, null, {}, false, served);
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.taskStarted("s-kept", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-kept", "Started")),
      new WaitForCloseStep()
    ]);
    host.factory.queued.push(new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-kept", "none", null, []),
      new StampedStep(SdkMessages.success("s-kept", "Next")), new WaitForCloseStep()]));

    await adapter.runTurn(request("Start", null, toolsFirst ? tools : null), new RecordingTurnListener(), new AbortController().signal);
    const next = await adapter.runTurn(request("Next", "s-kept", toolsFirst ? null : tools), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 2]), JSON.stringify([next.outcome, host.factory.queries.length]));
  }

  @TestMethod
  public async adoptsTheChatsKeptTokenIntoTheToolSessionOfAWakeReply(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    const turn = new RecordingMcpEndpoint(tokens, "turn");
    const wake = new RecordingMcpEndpoint(tokens, "wake");
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-woken", "none", null, []),
      SdkMessages.taskStarted("s-woken", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-woken", "watcher", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-woken", "Started")),
      SdkMessages.taskNotification("s-woken", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-woken", "Stopped"),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    await listener.wakeTurn.useToolsAsync(ClaudeAdapterTests.toolsOf(wake));
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, turn), listener, new AbortController().signal);
    tokens.close("turn");
    const reply = await woken;
    const during = tokens.find(turn.lastIssued);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual("1,0", [turn.issued.length, wake.issued.length].join(","));
    Assert.areEqual("wake", during);
  }

  @TestMethod
  public async keepsTheToolSessionWithAWakeReplyUntilItEndsAndGivesItToTheTurnThatWaitedForIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    const [turn, wake, next] = [new RecordingMcpEndpoint(tokens, "turn"), new RecordingMcpEndpoint(tokens, "wake"), new RecordingMcpEndpoint(tokens, "next")];
    const [waking, answering] = [new GateStep(), new GateStep()];
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-woken", "none", null, []),
      SdkMessages.taskStarted("s-woken", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-woken", "watcher", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-woken", "Started")),
      SdkMessages.taskNotification("s-woken", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      waking,
      SdkMessages.success("s-woken", "Stopped"),
      new WaitForInputStep(),
      answering,
      new StampedStep(SdkMessages.success("s-woken", "Next")),
      new WaitForCloseStep()
    ]);
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    await listener.wakeTurn.useToolsAsync(ClaudeAdapterTests.toolsOf(wake));
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, turn), listener, new AbortController().signal);
    tokens.close("turn");
    await waking.reached;

    const waited = adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Next", "s-woken", next), new RecordingTurnListener(), new AbortController().signal);
    await Wait.until(() => next.adopted.length > 0, "The turn did not take the tool session.");
    const during = tokens.find(turn.lastIssued);
    waking.open();
    await woken;
    await answering.reached;
    const after = tokens.find(turn.lastIssued);
    answering.open();
    const result = await waited;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("wake,next", [during, after].join());
  }

  @TestMethod
  public async keepsAChatItsTokenAndItsBackgroundTasksForAMessageMoreThanTheTokensLifetimeAfterItsIssueWhenAWakeUsedItSince(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    let now = 0;
    const tokens = new SessionTokens(() => now);
    const turn = new RecordingMcpEndpoint(tokens, "turn");
    const wake = new RecordingMcpEndpoint(tokens, "wake");
    const next = new RecordingMcpEndpoint(tokens, "next");
    const open = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-long", "none", null, []),
      SdkMessages.taskStarted("s-long", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-long", "watcher", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-long", "Started")),
      SdkMessages.taskNotification("s-long", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-long", "Stopped"),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-long", "Next")),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    await listener.wakeTurn.useToolsAsync(ClaudeAdapterTests.toolsOf(wake));
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, turn), listener, new AbortController().signal);
    tokens.close("turn");
    await woken;
    now = CoreResources.sessionTokenLifetime - 1;
    tokens.close("wake");
    now += CoreResources.sessionTokenLifetime - 1;
    const again = new RecordingTurnListener();
    const result = await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Next", "s-long", next), again, new AbortController().signal);
    const during = tokens.find(turn.lastIssued);
    const stopped = open.stoppedTasks.join(",");
    await adapter.shutdown();
    const closed = tokens.ownerOf(turn.lastIssued);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(1, host.factory.queries.length);
    Assert.areEqual("1,0,0", [turn, wake, next].map(t => t.issued.length).join(","));
    Assert.areEqual("next", during);
    Assert.areEqual(String.empty, stopped);
    Assert.areEqual(String.empty, again.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.isNull(closed);
  }

  @TestMethod
  public async switchesAWakeToTheModeTheChatHoldsWhenItStarts(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-woken", "none", null, []),
      SdkMessages.taskStarted("s-woken", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-woken", "Started")),
      SdkMessages.taskNotification("s-woken", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-woken", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false, undefined, Resources.defaultPermissionMode);
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, Resources.acceptEditsPermissionMode),
      null, [], null, null), listener, new AbortController().signal);
    const turnModes = query.permissionModes.join(",");
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual(`|${Resources.defaultPermissionMode}`, `${turnModes}|${query.permissionModes.join(",")}`);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async givesAWakeTheCheckOfItsSessionsLaunchAndRunsNothingOfOneTheEngineTakesElsewhere(isLate: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider("acc-1");
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-else", "none", null, []),
      SdkMessages.taskStarted("s-else", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-else", "Started")),
      SdkMessages.taskNotification("s-else", "server", "completed", host.directory.resolve("missing.output")),
      ...isLate ? [] : [SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5")],
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    await adapter.runTurn(host.createRequest("Start", provider), listener, new AbortController().signal);
    await Wait.until(() => listener.wakes.length === 1, "The task's end woke nothing.");
    const [wake] = listener.wakes;
    const checked = [provider, host.createProvider("acc-2")].map(t => wake?.exceeds(new WakeReach(false, t, [])));
    await adapter.shutdown();

    Assert.areEqual("false,true", checked.join(","));
    Assert.isFalse(listener.texts.includes("The server stopped"));
  }

  @TestMethod
  public async stopsAWakeWithANoteAndRetiresItsSessionWhenTheWakeMovedToAnotherAccountThanTheSessionLaunchedWith(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-moved", "none", null, []),
      SdkMessages.taskStarted("s-moved", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-moved", "Started")),
      SdkMessages.taskNotification("s-moved", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("55555555-5555-5555-5555-555555555555", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-moved", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-moved", "none", null, []), SdkMessages.success("s-moved", "Again")]));
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false, undefined, null, () => Promise.resolve(new WakeReach(false, host.createProvider(), [])));
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null), null, [], null, null), listener,
      new AbortController().signal);
    const reply = await woken;
    const again = new TurnRequest(null, host.directory.path, "Again", new RequestedSettings("claude", null, null), "s-moved", [], null, null);
    const result = await adapter.runTurn(again, new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.isFalse(follower.texts.includes("The server stopped"));
    Assert.areEqual(CoreResources.wakeExceedsLaunch, follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.areEqual(JSON.stringify([Resources.formatClaudeWakeExceedsLaunch("s-moved")]), JSON.stringify(log.lines));
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(2, host.factory.queries.length);
  }

  @TestMethod
  @TestData(false, false)
  @TestData(true, false)
  @TestData(false, true)
  public async closesTheSessionAtOnceWhenItRefusesAWakeClaudeBeganOnItsOwnEvenIfItsInterruptFailsOrItsReachCantBeRead(hangs: boolean, unread: boolean)
    : Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const gate = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-held", "none", null, []),
      SdkMessages.taskStarted("s-held", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-held", "Started")),
      SdkMessages.taskNotification("s-held", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("77777777-7777-7777-7777-777777777777", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      gate,
      SdkMessages.success("s-held", "Stopped"),
      new WaitForCloseStep()
    ]);
    query.interruptHang = hangs;
    query.interruptFailure = hangs ? null : new Error("interrupt refused");
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false, undefined, null, () => unread ? Promise.reject(new Error("database is locked"))
      : Promise.resolve(new WakeReach(false, host.createProvider(), [])));
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null), null, [], null, null), listener,
      new AbortController().signal);
    const reply = await woken;
    const closes = query.closeCount;
    gate.open();
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual(1, closes);
    Assert.areEqual(unread ? CoreResources.wakeReachUnread : CoreResources.wakeExceedsLaunch,
      follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.areEqual(unread, log.lines.includes(Resources.formatWakeReachUnread("database is locked")));
  }

  @TestMethod
  public async stopsAReadOnlyWakeOnASessionLaunchedWithASharedServerSoItNeverRunsThereAndTheNextSessionStartsWithoutIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const docs = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [], null);
    const first = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-shared", "none", null, []),
      SdkMessages.taskStarted("s-shared", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-shared", "Started")),
      SdkMessages.taskNotification("s-shared", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("66666666-6666-6666-6666-666666666666", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-shared", "Stopped"),
      new WaitForCloseStep()
    ]);
    const second = new FakeClaudeQuery([SdkMessages.init("s-shared", "none", null, []), SdkMessages.success("s-shared", "Again")]);
    host.factory.next = first;
    host.factory.queued.push(second);
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false, undefined, null, () => Promise.resolve(new WakeReach(true, null, [])));
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    const start = new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null), null, [], null, null, {}, false, null,
      [docs]);
    await adapter.runTurn(start, listener, new AbortController().signal);
    const reply = await woken;
    const again = new TurnRequest(null, host.directory.path, "Again", new RequestedSettings("claude", null, null), "s-shared", [], null, null);
    const result = await adapter.runTurn(again, new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();
    const reaches = [first, second].map(t => JSON.stringify(t.servers).includes("docs.example"));

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.isFalse(follower.texts.includes("The server stopped"));
    Assert.areEqual(CoreResources.wakeExceedsLaunch, follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("true,false", reaches.join(","));
  }

  @TestMethod
  @TestData("a turn", "pass")
  @TestData("a sub-agent", "pass")
  @TestData("an opened wake", "pass")
  @TestData("a refused wake", "deny")
  @TestData("an unread wake", "deny")
  @TestData("a turn that ends first", "deny")
  @TestData("a turn still finishing after its result", "pass")
  public async letsAToolCallThroughForATurnTeamRunRunsOrASubAgentAndHoldsOneClaudeStartsOnItsOwnUntilTheWakeIsDecided(owner: string,
    expected: string): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const docs = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [], null);
    const gate = new GateStep();
    const turn = owner === "a turn";
    const query = new FakeClaudeQuery(turn ? [new WaitForInputStep(), SdkMessages.init("s-gate", "none", null, []), gate, SdkMessages.success("s-gate", "Done")]
      : [new WaitForInputStep(), SdkMessages.init("s-gate", "none", null, []), SdkMessages.taskStarted("s-gate", "server", undefined, true, "npm start"),
        new StampedStep(SdkMessages.success("s-gate", "Started")), gate,
        ...owner === "a turn that ends first" ? [new WaitForInputStep(), new StampedStep(SdkMessages.success("s-gate", "Again"))]
          : [SdkMessages.taskNotification("s-gate", "server", "completed", host.directory.resolve("missing.output")),
            SdkMessages.assistant("77777777-7777-7777-7777-777777777777", [SdkMessages.text("Woke")], "claude-opus-5"), SdkMessages.success("s-gate", "Woke")],
        new WaitForCloseStep()]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const recorded = owner === "a turn still finishing after its result";
    if (owner === "an opened wake" || owner === "a refused wake" || recorded)
      listener.wakeTurn = new WakeTurn({}, false, undefined, null,
        () => Promise.resolve(owner === "a refused wake" ? new WakeReach(true, null, []) : new WakeReach(false, null, [docs])));
    const woken = listener.wakeTurn?.follow(new RecordingTurnListener(), new AbortController().signal);
    const start = new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null), null, [], null, null, {}, false, null,
      [docs]);
    const ask = (agent: string | undefined): Promise<HookJSONOutput> | undefined => host.factory.lastOptions?.hooks?.PreToolUse?.[0]?.hooks[0]?.({
      hook_event_name: "PreToolUse", session_id: "s-gate", transcript_path: String.empty, cwd: host.directory.path, tool_name: "mcp__docs__write",
      tool_input: {}, tool_use_id: "tu-gate", ...Object.isUndefined(agent) ? {} : { agent_id: agent } }, "tu-gate", { signal: new AbortController().signal });

    let decided: Promise<HookJSONOutput> | undefined;
    if (turn) {
      const running = adapter.runTurn(start, listener, new AbortController().signal);
      await Wait.until(() => query.inputs.length === 1, "the turn's message never reached Claude");
      decided = ask(undefined);
      gate.open();
      await running;
    }
    else {
      if (recorded) {
        const read = Promise.withResolvers<void>();
        const plan = query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET.bind(query);
        const context = query.getContextUsage.bind(query);
        const planned = listener.onPlanUsageAsync.bind(listener);
        query.planUsageResult = { rate_limits_available: true, rate_limits: { five_hour: { utilization: 20, resets_at: "2026-10-22T15:00:00Z" } } };
        query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET = async () => {
          await read.promise;
          return await plan();
        };
        query.getContextUsage = async () => {
          read.resolve();
          await new Promise(setImmediate);
          return await context();
        };
        listener.onPlanUsageAsync = async (windows: readonly PlanWindow[]): Promise<void> => {
          decided ??= ask(undefined);
          await planned(windows);
        };
      }
      await adapter.runTurn(start, listener, new AbortController().signal);
      if (recorded)
        Assert.isFalse(Object.isUndefined(decided), "The turn never reported its plan usage while it finished.");
      else
        decided = ask(owner === "a sub-agent" ? "agent-1" : undefined);
      gate.open();
      if (owner === "a turn that ends first")
        await adapter.runTurn(new TurnRequest(null, host.directory.path, "Again", new RequestedSettings("claude", null, null), "s-gate", [], null, null, {},
          false, null, [docs]), new RecordingTurnListener(), new AbortController().signal);
    }
    await woken;
    await adapter.shutdown();
    const answer = await decided;

    Assert.areEqual(expected, JSON.stringify(answer).includes(Resources.claudeUnownedToolDenied) ? "deny" : "pass", JSON.stringify(answer));
  }

  @TestMethod
  @TestData(false, false)
  @TestData(true, false)
  @TestData(true, true)
  public async switchesAWakeWithNoModeFromBypassToTheDefaultModeOrAbortsTheQueryWhenClaudeKeepsBypassAndWontStopOnAnInterrupt(refused: boolean,
    hangs: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-cleared", "none", null, []),
      SdkMessages.taskStarted("s-cleared", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-cleared", "Started")), gate,
      SdkMessages.taskNotification("s-cleared", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      ...refused ? [] : [SdkMessages.success("s-cleared", "Stopped")], new WaitForCloseStep()]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false);
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, Resources.bypassPermissionMode),
      null, [], null, null), listener, new AbortController().signal);
    const abort = host.factory.lastOptions?.abortController;
    if (refused) {
      query.permissionModeFailures.set(Resources.acceptEditsPermissionMode, new Error("Mode refused"));
      query.interruptFailure = hangs ? null : new Error("Interrupt refused");
      query.interruptHang = hangs;
    }
    gate.open();
    const reply = await woken;
    const aborted = abort?.signal.aborted ?? false;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([refused ? TurnOutcome.Interrupted : TurnOutcome.Completed, refused]), JSON.stringify([reply.outcome, aborted]));
    Assert.areEqual(refused ? String.empty : Resources.acceptEditsPermissionMode, query.permissionModes.join(","));
    Assert.areEqual(JSON.stringify(refused ? [Resources.formatClaudeWakeModeRefused(Resources.claudeAcceptEditsModeName, "Mode refused")] : []),
      JSON.stringify(follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
  }

  @TestMethod
  @TestData(false, false)
  @TestData(true, false)
  @TestData(false, true)
  public async startsAReplyInANewChatWhenClaudeRefusesToSwitchItsOpenChatFromTheBypassAWakeLeftItInOrMayHaveToTheRepliesModeSayingItsTasksEnded(hung: boolean,
    watching: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    const gate = new GateStep();
    const request = (resume: string | null): TurnRequest => new TurnRequest(null, host.directory.path, "Go on",
      new RequestedSettings("claude", null, null, null, Resources.acceptEditsPermissionMode, false), resume, [], null, null);
    const wide = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-wide", "none", null, []),
      SdkMessages.taskStarted("s-wide", "server", undefined, true, "npm start"),
      ...watching ? [SdkMessages.taskStarted("s-wide", "watch", undefined, true, "npm run watch")] : [],
      new StampedStep(SdkMessages.success("s-wide", "Started")), gate,
      SdkMessages.taskNotification("s-wide", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      ...hung ? [new WaitForInterruptStep(), SdkMessages.failure("s-wide", "error_during_execution", ["interrupted"])]
        : [SdkMessages.success("s-wide", "Stopped")],
      new WaitForInputStep(), new StampedStep(SdkMessages.success("s-wide", "Again")), new WaitForCloseStep()]);
    host.factory.next = wide;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false, undefined, Resources.bypassPermissionMode);
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    await adapter.runTurn(request(null), listener, new AbortController().signal);
    if (hung)
      wide.permissionModeHangs.add(Resources.bypassPermissionMode);
    gate.open();
    const wake = await woken;
    wide.permissionModeHangs.clear();
    wide.permissionModeFailures.set(Resources.acceptEditsPermissionMode, new Error("Mode refused"));
    const fresh = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-wide", "none", null, []), SdkMessages.success("s-wide", "Fresh"),
      new WaitForCloseStep()]);
    host.factory.next = fresh;
    const next = new RecordingTurnListener();

    const result = await adapter.runTurn(request("s-wide"), next, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([hung ? TurnOutcome.Interrupted : TurnOutcome.Completed, TurnOutcome.Completed, 2]),
      JSON.stringify([wake.outcome, result.outcome, host.factory.queries.length]));
    const ended = watching ? Resources.formatClaudeChatAndTasksEndedForMode(Resources.claudeAcceptEditsModeName, "Mode refused")
      : Resources.formatClaudeChatEndedForMode(Resources.claudeAcceptEditsModeName, "Mode refused");
    Assert.areEqual(JSON.stringify([hung ? [] : [ended], watching ? ["watch"] : []]),
      JSON.stringify([next.details.filter(t => t.kind === DetailKind.Note).map(t => t.text), wide.stoppedTasks]));
    Assert.areEqual(watching ? Resources.formatClaudeStartedAgain([Resources.formatClaudeModeCause(Resources.claudeAcceptEditsModeName)]) : String.empty,
      listener.taskEnds.filter(t => t.taskId === "watch").map(t => t.reason).join("|"));
    Assert.areEqual(JSON.stringify([hung ? String.empty : Resources.bypassPermissionMode, Resources.acceptEditsPermissionMode, "s-wide"]),
      JSON.stringify([wide.permissionModes.join(","), String(host.factory.lastOptions?.permissionMode), String(host.factory.lastOptions?.resume)]));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async saysTeamRunsToolsAreUnavailableInAWakeWhoseTokenIsRefusedAndResumesTheNextTurnOnANewChat(expired: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    let now = 0;
    const tokens = new SessionTokens(() => now);
    const turn = new RecordingMcpEndpoint(tokens, "turn");
    const wake = new RecordingMcpEndpoint(tokens, "wake", expired ? "c1/t1" : "c1/t2");
    const next = new RecordingMcpEndpoint(tokens, "next");
    const open = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-refused", "none", null, []),
      SdkMessages.taskStarted("s-refused", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-refused", "watcher", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-refused", "Started")),
      SdkMessages.taskNotification("s-refused", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-refused", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-refused", "none", null, []), SdkMessages.success("s-refused", "Again")]));
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, turn), listener, new AbortController().signal);
    tokens.close("turn");
    if (expired) {
      now = CoreResources.sessionTokenLifetime;
      open.serversFailure = new Error("The servers weren't set.");
    }
    await listener.wakeTurn.useToolsAsync(ClaudeAdapterTests.toolsOf(wake));
    const reply = await woken;
    const again = new RecordingTurnListener();
    const result = await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Again", "s-refused", next), again, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual(Resources.claudeWakeToolsRefused, follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    const unset = expired ? [Resources.formatClaudeServerNotSet("teamrun", "The servers weren't set.")] : [];
    Assert.areEqual(JSON.stringify([...unset, Resources.formatClaudeWakeTokenRefused("s-refused")]), JSON.stringify(log.lines));
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(2, host.factory.queries.length);
    Assert.areEqual("s-refused", host.factory.optionsList[1]?.resume);
    Assert.areEqual(1, next.issued.length);
    Assert.areEqual(Resources.claudeChatEndedForTools, again.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
  }

  @TestMethod
  public async givesTheOpenChatANewTokenInAWakeWhoseTokenHasExpiredSoItsToolsAndTasksRunOn(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    let now = 0;
    const tokens = new SessionTokens(() => now);
    const turn = new RecordingMcpEndpoint(tokens, "turn");
    const wake = new RecordingMcpEndpoint(tokens, "wake");
    const next = new RecordingMcpEndpoint(tokens, "next");
    const open = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-renewed", "none", null, []),
      SdkMessages.taskStarted("s-renewed", "server", undefined, true, "npm start"),
      SdkMessages.taskStarted("s-renewed", "watcher", undefined, true, "npm run watch"),
      new StampedStep(SdkMessages.success("s-renewed", "Started")),
      SdkMessages.taskNotification("s-renewed", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-renewed", "Stopped"),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-renewed", "Again")),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, turn), listener, new AbortController().signal);
    tokens.close("turn");
    now = CoreResources.sessionTokenLifetime;
    await listener.wakeTurn.useToolsAsync(ClaudeAdapterTests.toolsOf(wake));
    const reply = await woken;
    const reached = tokens.find(wake.lastIssued);
    tokens.close("wake");
    const again = new RecordingTurnListener();
    const result = await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Again", "s-renewed", next), again, new AbortController().signal);
    const later = tokens.find(wake.lastIssued);
    const stopped = open.stoppedTasks.length;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, "wake", "next"]),
      JSON.stringify([reply.outcome, result.outcome, reached, later]));
    Assert.areEqual(JSON.stringify([1, 1, 1, 0, 0]),
      JSON.stringify([host.factory.queries.length, turn.issued.length, wake.issued.length, next.issued.length, stopped]));
    Assert.areEqual(0, [...follower.details, ...again.details].filter(t => t.kind === DetailKind.Note).length);
    Assert.areEqual(0, log.lines.length);
    Assert.isNull(tokens.find(wake.lastIssued));
  }

  @TestMethod
  public async holdsTheWakesFirstToolCallUntilTheOpenChatHasTakenItsNewTokenWhenTheWakesToolsComeLate(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    let now = 0;
    const tokens = new SessionTokens(() => now);
    const turn = new RecordingMcpEndpoint(tokens, "turn");
    const wake = new RecordingMcpEndpoint(tokens, "wake");
    const ended = new GateStep();
    const held = new GateStep();
    const servers = new GateStep();
    const open = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-late", "none", null, []),
      SdkMessages.taskStarted("s-late", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-late", "Started")),
      ended,
      SdkMessages.taskNotification("s-late", "server", "completed", host.directory.resolve("missing.output")),
      held,
      SdkMessages.assistant("55555555-5555-5555-5555-555555555555", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-late", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});

    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, turn), listener, new AbortController().signal);
    tokens.close("turn");
    now = CoreResources.sessionTokenLifetime;
    open.serversGate = servers;
    ended.open();
    await Wait.until(() => open.inputs.length === 2, "The wake never sent its prompt.");
    let answered = false;
    const decided = host.factory.lastOptions?.hooks?.PreToolUse?.[0]?.hooks[0]?.({ hook_event_name: "PreToolUse", session_id: "s-late",
      transcript_path: String.empty, cwd: host.directory.path, tool_name: "mcp__teamrun__teamrun_list_chats", tool_input: {}, tool_use_id: "tu-late" },
    "tu-late", { signal: new AbortController().signal })?.finally(() => {
      answered = true;
    });
    await new Promise(resolve => setImmediate(resolve));
    const beforeTools = answered;
    const asked = open.servers.length;
    const supplied = listener.wakeTurn.useToolsAsync(ClaudeAdapterTests.toolsOf(wake));
    await Wait.until(() => open.servers.length === asked + 1, "Claude Code was not asked to take the new token.");
    await new Promise(resolve => setImmediate(resolve));
    const beforeToken = answered;
    servers.open();
    await supplied;
    const answer = await decided;
    const reached = tokens.find(wake.lastIssued);
    held.open();
    const reply = await listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([false, false, {}, "wake", TurnOutcome.Completed]),
      JSON.stringify([beforeTools, beforeToken, answer, reached, reply.outcome]));
  }

  @TestMethod
  public async holdsASubAgentsToolCallUntilTheOpenChatHasTakenItsNewTokenWhenTheWakeWasFollowedWithItsToolsBeforeItOpened(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    let now = 0;
    const tokens = new SessionTokens(() => now);
    const turn = new RecordingMcpEndpoint(tokens, "turn");
    const wake = new RecordingMcpEndpoint(tokens, "wake");
    const ended = new GateStep();
    const servers = new GateStep();
    const open = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-early", "none", null, []),
      SdkMessages.taskStarted("s-early", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-early", "Started")),
      ended,
      SdkMessages.taskNotification("s-early", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("66666666-6666-6666-6666-666666666666", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-early", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});

    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, turn), listener, new AbortController().signal);
    tokens.close("turn");
    now = CoreResources.sessionTokenLifetime;
    await listener.wakeTurn.useToolsAsync(ClaudeAdapterTests.toolsOf(wake));
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    open.serversGate = servers;
    const asked = open.servers.length;
    ended.open();
    await Wait.until(() => open.servers.length === asked + 1, "Claude Code was not asked to take the new token.");
    let answered = false;
    const decided = host.factory.lastOptions?.hooks?.PreToolUse?.[0]?.hooks[0]?.({ hook_event_name: "PreToolUse", session_id: "s-early",
      transcript_path: String.empty, cwd: host.directory.path, tool_name: "mcp__teamrun__teamrun_list_chats", tool_input: {}, tool_use_id: "tu-early",
      agent_id: "agent-1" }, "tu-early", { signal: new AbortController().signal })?.finally(() => {
      answered = true;
    });
    await new Promise(resolve => setImmediate(resolve));
    const beforeToken = answered;
    servers.open();
    const answer = await decided;
    const reached = tokens.find(wake.lastIssued);
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([false, {}, "wake", TurnOutcome.Completed]), JSON.stringify([beforeToken, answer, reached, reply.outcome]));
  }

  @TestMethod
  public async releasesTheWakesHeldToolCallsWhenCoreFollowsAWakeThatHasNoTools(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    let now = 0;
    const tokens = new SessionTokens(() => now);
    const turn = new RecordingMcpEndpoint(tokens, "turn");
    const ended = new GateStep();
    const held = new GateStep();
    const open = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-toolless", "none", null, []),
      SdkMessages.taskStarted("s-toolless", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-toolless", "Started")),
      ended,
      SdkMessages.taskNotification("s-toolless", "server", "completed", host.directory.resolve("missing.output")),
      held,
      SdkMessages.assistant("77777777-7777-7777-7777-777777777777", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-toolless", "Stopped"),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});

    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, turn), listener, new AbortController().signal);
    tokens.close("turn");
    now = CoreResources.sessionTokenLifetime;
    const asked = open.servers.length;
    ended.open();
    await Wait.until(() => open.inputs.length === 2, "The wake never sent its prompt.");
    let answered = false;
    const decided = host.factory.lastOptions?.hooks?.PreToolUse?.[0]?.hooks[0]?.({ hook_event_name: "PreToolUse", session_id: "s-toolless",
      transcript_path: String.empty, cwd: host.directory.path, tool_name: "mcp__teamrun__teamrun_list_chats", tool_input: {}, tool_use_id: "tu-toolless",
      agent_id: "agent-1" }, "tu-toolless", { signal: new AbortController().signal })?.finally(() => {
      answered = true;
    });
    await listener.wakeTurn.useToolsAsync(null);
    await new Promise(resolve => setImmediate(resolve));
    const beforeFollow = answered;
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);
    const answer = await decided;
    held.open();
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([false, {}, asked, TurnOutcome.Completed]), JSON.stringify([beforeFollow, answer, open.servers.length, reply.outcome]));
  }

  @TestMethod
  public async givesTheOpenChatANewTokenForATurnWhoseTokenHasExpiredSoItsTasksRunOn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    let now = 0;
    const tokens = new SessionTokens(() => now);
    const first = new RecordingMcpEndpoint(tokens, "turn-1");
    const second = new RecordingMcpEndpoint(tokens, "turn-2");
    const open = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-renewed", "none", null, []),
      SdkMessages.taskStarted("s-renewed", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-renewed", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-renewed", "Again")),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;

    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, first), new RecordingTurnListener(), new AbortController().signal);
    tokens.close("turn-1");
    now = CoreResources.sessionTokenLifetime;
    const again = new RecordingTurnListener();
    const result = await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Again", "s-renewed", second), again, new AbortController().signal);
    const live = tokens.find(second.lastIssued);
    const stopped = open.stoppedTasks.length;
    const isOldKnown = !Object.isNull(tokens.renew(first.lastIssued, "turn-2"));
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 1, "turn-2", 0, false]),
      JSON.stringify([result.outcome, host.factory.queries.length, live, stopped, isOldKnown]));
    Assert.areEqual("1,1", [first.issued.length, second.issued.length].join(","));
    Assert.areEqual(JSON.stringify([first, second].map(t => ({ teamrun: { type: "http", url: t.url, headers: { Authorization: `Bearer ${t.lastIssued}` },
      timeout: Resources.claudeToolTimeout } }))), JSON.stringify(open.servers));
    Assert.areEqual(0, again.details.filter(t => t.kind === DetailKind.Note).length);
    Assert.isNull(tokens.find(second.lastIssued));
  }

  @TestMethod
  public async endsATurnStoppedWhileClaudeCodeTakesTheNewTokenAndKeepsTheChatsTasks(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    let now = 0;
    const tokens = new SessionTokens(() => now);
    const first = new RecordingMcpEndpoint(tokens, "turn-1");
    const second = new RecordingMcpEndpoint(tokens, "turn-2");
    const open = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-renewed", "none", null, []),
      SdkMessages.taskStarted("s-renewed", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-renewed", "Started")),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;

    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, first), new RecordingTurnListener(), new AbortController().signal);
    tokens.close("turn-1");
    now = CoreResources.sessionTokenLifetime;
    open.serversHang = true;
    const stop = new AbortController();
    const listener = new RecordingTurnListener();
    const running = adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Again", "s-renewed", second), listener, stop.signal);
    await Wait.until(() => open.servers.length === 2, "Claude Code was not asked to take the new token.");
    stop.abort();
    const result = await running;
    const seen = [open.stoppedTasks.length, host.factory.queries.length, listener.details.length];
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual("0,1,0", seen.join(","));
    Assert.isNull(tokens.find(second.lastIssued));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async resumesTheSessionOnANewQueryWithANewTokenWhenTheOpenChatCantTakeOne(isAddedAgain: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    let now = 0;
    const tokens = new SessionTokens(() => now);
    const first = new RecordingMcpEndpoint(tokens, "turn-1");
    const second = new RecordingMcpEndpoint(tokens, "turn-2", isAddedAgain ? "c1/t2" : "c1/t1");
    const open = new FakeClaudeQuery([
      SdkMessages.init("s-expired", "none", null, []),
      SdkMessages.taskStarted("s-expired", "server", undefined, true, "npm start"),
      SdkMessages.success("s-expired", "Started"),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    host.factory.queued.push(new FakeClaudeQuery([
      SdkMessages.init("s-expired", "none", null, []),
      SdkMessages.taskStarted("s-expired", "watcher", undefined, true, "npm run watch"),
      SdkMessages.success("s-expired", "Again"),
      new WaitForCloseStep()
    ]));

    const started = new RecordingTurnListener();
    await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Start", null, first), started, new AbortController().signal);
    tokens.close("turn-1");
    now = CoreResources.sessionTokenLifetime;
    open.serversErrors = { teamrun: "refused" };
    const again = new RecordingTurnListener();
    const result = await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "Again", "s-expired", second), again, new AbortController().signal);
    await Wait.until(() => open.closeCount === 1, "The open query was not closed.");
    const live = tokens.find(second.lastIssued);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(2, host.factory.queries.length);
    Assert.areEqual("s-expired", host.factory.optionsList[1]?.resume);
    Assert.areEqual(isAddedAgain ? "1,1" : "1,2", [first.issued.length, second.issued.length].join(","));
    Assert.areEqual("turn-2", live);
    Assert.areEqual("server", open.stoppedTasks.join(","));
    Assert.areEqual(Resources.formatClaudeStartedAgain([Resources.claudeToolTokenCause]), started.taskEnds.map(t => t.reason).join("|"));
    Assert.areEqual(Resources.claudeChatEndedForTools, again.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async resumesTheSessionOnANewQueryWhenTheNextTurnGainsOrLosesTeamRunsTools(gains: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const endpoint = new RecordingMcpEndpoint(new SessionTokens(), "turn");
    const open = new FakeClaudeQuery([
      SdkMessages.init("s-tools-change", "none", null, []),
      SdkMessages.taskStarted("s-tools-change", "server", undefined, true, "npm start"),
      SdkMessages.success("s-tools-change", "Started"),
      new WaitForCloseStep()
    ]);
    host.factory.next = open;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-tools-change", "none", null, []), SdkMessages.success("s-tools-change", "Again")]));
    const request = (prompt: string, resume: string | null, tools: boolean): TurnRequest =>
      tools ? ClaudeAdapterTests.toolRequest(host, prompt, resume, endpoint) : host.createRequest(prompt, null, resume);

    await adapter.runTurn(request("Start", null, !gains), new RecordingTurnListener(), new AbortController().signal);
    const result = await adapter.runTurn(request("Again", "s-tools-change", gains), new RecordingTurnListener(), new AbortController().signal);
    await Wait.until(() => open.closeCount === 1, "The open query was not closed.");
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(2, host.factory.queries.length);
    Assert.areEqual("s-tools-change", host.factory.optionsList[1]?.resume);
    Assert.areEqual(1, endpoint.issued.length);
  }

  @TestMethod
  public async startsTheNewQueryForOtherSettingsOnlyOnceTheOpenQueryHasStoppedWhileItsTaskStopIsPending(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const open = new FakeClaudeQuery([
      SdkMessages.init("s-other-model", "none", null, []),
      SdkMessages.taskStarted("s-other-model", "server", undefined, true, "npm start"),
      SdkMessages.success("s-other-model", "Started"),
      new WaitForCloseStep()
    ]);
    open.stopTaskGate = new GateStep();
    const next = new FakeClaudeQuery([SdkMessages.init("s-other-model", "none", null, []), SdkMessages.success("s-other-model", "Again")]);
    const closedAtStart: number[] = [];
    host.factory.repeat = () => {
      if (host.factory.queries.length === 0)
        return open;
      closedAtStart.push(open.closeCount);
      return next;
    };

    await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
    const result = await adapter.runTurn(host.createRequest("Again", null, "s-other-model", "sonnet"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([undefined, "s-other-model"]), JSON.stringify(host.factory.optionsList.map(t => t.resume)));
    Assert.areEqual(JSON.stringify(["server", [1]]), JSON.stringify([open.stoppedTasks.join(","), closedAtStart]));
  }

  @TestMethod
  public async startsTheNewQueryForOtherSettingsOnceTheInterruptTimeoutPassesWhenTheOpenQueryNeverAnswersItsInterrupt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const open = new FakeClaudeQuery([
      SdkMessages.init("s-no-interrupt", "none", null, []),
      SdkMessages.taskStarted("s-no-interrupt", "server", undefined, true, "npm start"),
      SdkMessages.success("s-no-interrupt", "Started"),
      new WaitForCloseStep()
    ]);
    open.interruptHang = true;
    const next = new FakeClaudeQuery([SdkMessages.init("s-no-interrupt", "none", null, []), SdkMessages.success("s-no-interrupt", "Again")]);
    const closedAtStart: number[] = [];
    host.factory.repeat = () => {
      if (host.factory.queries.length === 0)
        return open;
      closedAtStart.push(open.closeCount);
      return next;
    };

    await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
    const again = adapter.runTurn(host.createRequest("Again", null, "s-no-interrupt", "sonnet"), new RecordingTurnListener(), new AbortController().signal);
    await Wait.until(() => host.factory.queries.length === 2, "The new query did not start once the interrupt timeout passed.");
    const result = await again;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([1, [1]]), JSON.stringify([open.interruptCount, closedAtStart]));
  }

  @TestMethod
  public async stopsEveryOpenChatAtOnceAtShutdown(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = (sessionId: string): FakeClaudeQuery => new FakeClaudeQuery([
      SdkMessages.init(sessionId, "none", null, []),
      SdkMessages.taskStarted(sessionId, "server", undefined, true, "npm start"),
      SdkMessages.success(sessionId, "Started"),
      new WaitForCloseStep()
    ]);
    const first = query("s-first");
    const second = query("s-second");
    const queries = [first, second];
    first.stopTaskGate = new GateStep();
    first.interruptHang = true;
    second.stopTaskGate = new GateStep();
    host.factory.next = first;
    host.factory.queued.push(second);

    await adapter.runTurn(host.createRequest("First"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.runTurn(host.createRequest("Second"), new RecordingTurnListener(), new AbortController().signal);
    const stopping = adapter.shutdown();
    await Wait.until(() => queries.every(t => t.stoppedTasks.length === 1), "Shutdown did not stop both chats' tasks.");
    const interruptedBefore = first.interruptCount;
    await stopping;

    Assert.areEqual(JSON.stringify([0, 1, 1]), JSON.stringify([interruptedBefore, first.closeCount, second.closeCount]));
  }

  @TestMethod
  public async failsTheTurnNamingWhyWhenTeamRunsToolEndpointIsntServing(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-unserved", "none", null, []), SdkMessages.success("s-unserved", "done")]);

    const error = await Assert.throwsAsync(() => adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "List the chats", null, null), new RecordingTurnListener(),
      new AbortController().signal), ToolsUnavailableException);
    await adapter.shutdown();

    Assert.areEqual(Resources.formatToolsNotServed("Claude Code"), error.message);
    Assert.areEqual(0, host.factory.queries.length);
  }

  @TestMethod
  public async logsEachServerClaudeCouldntSet(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const query = new FakeClaudeQuery([SdkMessages.init("s-errors", "none", null, []), SdkMessages.success("s-errors", "done")]);
    query.serversErrors = { [ProtocolResources.mcpServerName]: "connection refused" };
    host.factory.next = query;

    const result = await adapter.runTurn(ClaudeAdapterTests.toolRequest(host, "List the chats", null, new RecordingMcpEndpoint()), new RecordingTurnListener(),
      new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([Resources.formatClaudeServerNotSet(ProtocolResources.mcpServerName, "connection refused")]), JSON.stringify(log.lines));
  }

  @TestMethod
  public async givesAStdioSharedServerItsSetVariablesValuesAndAnHttpOneReferencesForClaudeToReadAndAsksThePersonBeforeItsToolsRun(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow");
    const shared = new ToolAskStep("mcp__search__find", { query: "docs" }, "tu-shared");
    const other = new ToolAskStep("mcp__elsewhere__run", {}, "tu-other");
    const nested = new ToolAskStep("mcp__teamrun__x__find", {}, "tu-nested");
    const query = new FakeClaudeQuery([SdkMessages.init("s-shared", "none", null, []), shared, other, nested, SdkMessages.success("s-shared", "done")]);
    host.factory.next = query;
    const request = host.createRequest("Search");

    await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, { SEARCH_KEY: "s1" }, false,
      null, ClaudeAdapterTests.sharedServers()), listener, new AbortController().signal);
    const options = host.factory.lastOptions!;
    await adapter.shutdown();

    const launch = new SharedMcpLaunch();
    Assert.areEqual(JSON.stringify([{
      search: { type: "stdio", command: launch.program, args: [launch.script, "--variables", "SEARCH_KEY,SEARCH_REGION", "--", "npx", "-y", "search-server"],
        env: { SEARCH_KEY: "s1", ELECTRON_RUN_AS_NODE: "1" } },
      docs: { type: "http", url: "https://docs.example/mcp", headers: { "X-Team": "${DOCS_TEAM}", Authorization: "Bearer ${DOCS_TOKEN}" } }
    }]), JSON.stringify(query.servers));
    Assert.areEqual("{}", JSON.stringify(options.mcpServers));
    Assert.areEqual(0, options.disallowedTools?.length);
    Assert.areEqual(JSON.stringify(["mcp__search__find", "mcp__teamrun__x__find"]), JSON.stringify(listener.asks.map(t => t.nativeKind)));
    Assert.areEqual("allow", (shared.result as { behavior: string }).behavior);
    Assert.areEqual("deny", (other.result as { behavior: string }).behavior);
  }

  @TestMethod
  public async givesAStdioSharedServerTheValueSetSinceTeamRunStarted(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([SdkMessages.init("s-current", "none", null, []), SdkMessages.success("s-current", "done")]);
    host.factory.next = query;
    host.starter.current = { SEARCH_KEY: "set-later" };
    const request = host.createRequest("Search");

    await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false,
      null, ClaudeAdapterTests.sharedServers().slice(0, 1)), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.isUndefined(host.environment["SEARCH_KEY"]);
    const launch = new SharedMcpLaunch();
    Assert.areEqual(JSON.stringify([{ search: { type: "stdio", command: launch.program,
      args: [launch.script, "--variables", "SEARCH_KEY,SEARCH_REGION", "--", "npx", "-y", "search-server"], env: { SEARCH_KEY: "set-later", ELECTRON_RUN_AS_NODE: "1" } } }]),
      JSON.stringify(query.servers));
  }

  @TestMethod
  public async reportsEachSharedServerClaudeCouldntConnectToOrThatNeedsASignInWithoutClaudesErrorText(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const query = new FakeClaudeQuery([SdkMessages.init("s-failed", "none", null, []), gate, SdkMessages.success("s-failed", "done")]);
    query.serversErrors = { docs: "401 for Bearer token-value" };
    query.serverStatuses = [{ name: "search", status: "needs-auth" }, { name: "docs", status: "failed", error: "401 for Bearer token-value" },
      { name: "elsewhere", status: "failed" }, { name: ProtocolResources.mcpServerName, status: "connected" }];
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const provider = host.createProvider();
    const request = host.createRequest("Search", provider);

    const running = adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {},
      false, null, ClaudeAdapterTests.sharedServers()), listener, new AbortController().signal);
    await Wait.until(() => listener.sharedFailures.length === 2, "The listener did not see 2 shared server failures.");
    gate.open();
    const result = await running;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(1, query.serverStatusReads);
    Assert.areEqual(JSON.stringify([[provider.id, provider.label, "docs", SharedMcpFailureKind.Connection], [provider.id, provider.label, "search",
      SharedMcpFailureKind.SignIn]]), JSON.stringify(listener.sharedFailures.map(t => [t.providerId, t.providerLabel, t.server, t.kind])));
    Assert.isFalse(JSON.stringify([listener.details, listener.sharedFailures]).includes("token-value"));
  }

  @TestMethod
  public async sendsThePromptWhileASharedServerIsStillConnectingAndReadsItsStateAgainForAtMostItsSettleTimeout(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const gate = new GateStep();
    const query = new FakeClaudeQuery([SdkMessages.init("s-pending", "none", null, []), gate, SdkMessages.success("s-pending", "done")]);
    query.serverStatuses = [{ name: "search", status: "pending" }, { name: "docs", status: "pending" }];
    query.laterServerStatuses.push([{ name: "search", status: "pending" }, { name: "docs", status: "failed", error: "401 for Bearer token-value" }]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const request = host.createRequest("Search");
    const reads = Resources.claudeServerSettleTimeout / Resources.claudeServerSettleInterval + 1;

    const running = adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {},
      false, null, ClaudeAdapterTests.sharedServers()), listener, new AbortController().signal);
    await Wait.until(() => query.inputs.length === 1, "The query got no input.");
    await Wait.until(() => host.timer.begun === 1, "The timer did not begin a wait.");
    const whilePending = [query.serverStatusReads, host.timer.pending, listener.sharedFailures.length];
    for (let delay = 1; delay < reads; delay += 1) {
      await Wait.until(() => host.timer.begun === delay, "The timer did not begin the next wait.");
      host.timer.advance(Resources.claudeServerSettleInterval);
    }
    await Wait.until(() => log.lines.length === 1, "The log did not get its line.");
    gate.open();
    const result = await running;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([1, 1, 0]), JSON.stringify(whilePending));
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(reads, query.serverStatusReads);
    Assert.areEqual(JSON.stringify([[adapter.descriptor.id, adapter.descriptor.displayName, "docs", SharedMcpFailureKind.Connection]]),
      JSON.stringify(listener.sharedFailures.map(t => [t.providerId, t.providerLabel, t.server, t.kind])));
    Assert.areEqual(JSON.stringify([Resources.formatClaudeServerStillPending("search", Resources.claudeServerSettleTimeout)]), JSON.stringify(log.lines));
    Assert.isFalse(JSON.stringify([listener.details, listener.sharedFailures, log.lines]).includes("token-value"));
  }

  @TestMethod
  public async logsEachSharedServerStillConnectingWhenTheTurnEndsAndNotesNothingFromAStateReadThatAnswersLater(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const query = new FakeClaudeQuery([SdkMessages.init("s-ended", "none", null, []), SdkMessages.success("s-ended", "done")]);
    const read = new GateStep();
    query.serversErrors = { docs: "refused" };
    query.serverStatusGate = read;
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const request = host.createRequest("Search");

    const result = await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null,
      {}, false, null, ClaudeAdapterTests.sharedServers()), listener, new AbortController().signal);
    const atEnd = [query.serverStatusReads, query.serverStatusAnswers, host.timer.pending, listener.sharedFailures.length, log.lines.length];
    query.serverStatuses = [{ name: "search", status: "failed" }];
    read.open();
    await Wait.until(() => query.serverStatusAnswers === 1, "The query did not answer the server status.");
    host.timer.advance(Resources.claudeServerSettleTimeout);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([1, 0, 0, 1, 2]), JSON.stringify(atEnd));
    Assert.areEqual(1, query.serverStatusReads);
    Assert.areEqual(JSON.stringify([[adapter.descriptor.id, adapter.descriptor.displayName, "docs", SharedMcpFailureKind.Connection]]),
      JSON.stringify(listener.sharedFailures.map(t => [t.providerId, t.providerLabel, t.server, t.kind])));
    Assert.areEqual(JSON.stringify([Resources.formatClaudeServerNotSet("docs", "refused"), Resources.formatClaudeServerPendingAtTurnEnd("search")]),
      JSON.stringify(log.lines));
  }

  @TestMethod
  public async logsEachSharedServerStillConnectingWhenTheTurnEndsWhileItWaitsToReadTheirStatesAgain(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const gate = new GateStep();
    const query = new FakeClaudeQuery([SdkMessages.init("s-waiting", "none", null, []), gate, SdkMessages.success("s-waiting", "done")]);
    query.serverStatuses = [{ name: "search", status: "pending" }, { name: "docs", status: "pending" }];
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const request = host.createRequest("Search");

    const running = adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {},
      false, null, ClaudeAdapterTests.sharedServers()), listener, new AbortController().signal);
    await Wait.until(() => host.timer.begun === 1, "The timer did not begin a wait.");
    gate.open();
    const result = await running;
    const left = host.timer.pending;
    host.timer.advance(Resources.claudeServerSettleTimeout);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([0, 1, 0]), JSON.stringify([left, query.serverStatusReads, listener.sharedFailures.length]));
    Assert.areEqual(JSON.stringify([Resources.formatClaudeServerPendingAtTurnEnd("search"), Resources.formatClaudeServerPendingAtTurnEnd("docs")]),
      JSON.stringify(log.lines));
  }

  @TestMethod
  public async logsWhyItStoppedReadingClaudesServerStatesWhenNotingAFailureThrowsAndStillCompletesTheTurn(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const query = new FakeClaudeQuery([SdkMessages.init("s-thrown", "none", null, []), SdkMessages.success("s-thrown", "done")]);
    query.serversErrors = { docs: "refused" };
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.sharedFailureError = new Error("the note wasn't kept");
    const request = host.createRequest("Search");

    const result = await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null,
      {}, false, null, ClaudeAdapterTests.sharedServers()), listener, new AbortController().signal);
    await Wait.until(() => log.lines.length === 2, "The log did not get both lines.");
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(0, query.serverStatusReads);
    Assert.areEqual(JSON.stringify([Resources.formatClaudeServerNotSet("docs", "refused"), Resources.formatClaudeServerSettleFailed("the note wasn't kept")]),
      JSON.stringify(log.lines));
  }

  @TestMethod
  public async reportsASharedServerClaudeCouldntSetAndLogsWhyItsStatesWerentReadWhenClaudeDoesntSay(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const gate = new GateStep();
    const query = new FakeClaudeQuery([SdkMessages.init("s-unread", "none", null, []), gate, SdkMessages.success("s-unread", "done")]);
    query.serversErrors = { docs: "refused" };
    query.serverStatusFailure = new Error("the query closed");
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const request = host.createRequest("Search");

    const running = adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {},
      false, null, ClaudeAdapterTests.sharedServers()), listener, new AbortController().signal);
    await Wait.until(() => listener.sharedFailures.length === 1, "The listener did not see a shared server failure.");
    await Wait.until(() => log.lines.length === 2, "The log did not get 2 lines.");
    gate.open();
    await running;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([[adapter.descriptor.id, adapter.descriptor.displayName, "docs", SharedMcpFailureKind.Connection]]),
      JSON.stringify(listener.sharedFailures.map(t => [t.providerId, t.providerLabel, t.server, t.kind])));
    Assert.areEqual(JSON.stringify([Resources.formatClaudeServerNotSet("docs", "refused"), Resources.formatClaudeServerStatusUnread("the query closed")]),
      JSON.stringify(log.lines));
  }

  @TestMethod
  public async takesASharedServerUnlessItNamesAVariableThatHoldsClaudesOwnCredentials(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const server = (variable: string): SharedMcpServerDefinition => new SharedMcpServerDefinition("search", SharedMcpTransport.Http, null, [], [],
      "https://search.example/mcp", [new SharedMcpHeader("X-Key", variable)], null);

    Assert.isNull(adapter.sharedServerUnavailable(server("SEARCH_KEY")));
    Assert.isNull(adapter.sharedServerUnavailable(server("ANTHROPIC_BEDROCK_BASE_URL")));
    Assert.areEqual(JSON.stringify({ reason: "TeamRun keeps ANTHROPIC_API_KEY out of Claude Code's environment.", short: "ANTHROPIC_API_KEY kept from it" }),
      JSON.stringify(adapter.sharedServerUnavailable(server("ANTHROPIC_API_KEY"))));
  }

  @TestMethod
  public async takesNoSharedServerThatNamesTheSenderToken(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const stdio = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], ["SEARCH_KEY", "TEAMRUN_SENDER_TOKEN"], null, [], null);
    const http = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [], "teamrun_sender_token");

    Assert.areEqual(JSON.stringify(["TEAMRUN_SENDER_TOKEN", "teamrun_sender_token"].map(t => `TeamRun keeps ${t}, TeamRun's own sender token, from the MCP servers it `
      + "passes Claude Code.")), JSON.stringify([adapter.sharedServerUnavailable(stdio)?.reason, adapter.sharedServerUnavailable(http)?.reason]));
  }

  @TestMethod
  public async takesSavedSecretsForAStdioSharedServerOnly(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const [stdio, http] = ClaudeAdapterTests.sharedServers();

    Assert.isNull(adapter.savedSecretsUnavailable(stdio!));
    Assert.areEqual(JSON.stringify({ reason: Resources.formatSavedSecretsStdioOnly(adapter.descriptor.displayName), short: "saved secrets reach its stdio servers only" }),
      JSON.stringify(adapter.savedSecretsUnavailable(http!)));
  }

  @TestMethod
  public async givesAStdioSharedServerItsSavedValueOverClaudesInputAndKeepsItOutOfTheCommandLineAFailedStartAndTheLog(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    const value = "saved-value-7f3c9a1e";
    const values = new SharedMcpValues(new Map([["search", new Map([["SEARCH_KEY", value]])]]));
    const started = new FakeClaudeQuery([SdkMessages.init("s-saved", "none", null, []), SdkMessages.success("s-saved", "done")]);
    const refused = new FakeClaudeQuery([SdkMessages.init("s-refused", "none", null, []), SdkMessages.success("s-refused", "done")]);
    refused.serversFailure = new Error("The servers weren't set.");
    host.factory.next = started;
    host.factory.queued.push(refused);
    host.starter.current = { SEARCH_KEY: "from-the-environment", SEARCH_REGION: "eu" };
    const request = host.createRequest("Search");
    const turn = (): TurnRequest => new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false,
      null, ClaudeAdapterTests.sharedServers().slice(0, 1), null, undefined, values);
    const listener = new RecordingTurnListener();

    await adapter.runTurn(turn(), listener, new AbortController().signal);
    await adapter.shutdown();
    const failure = await Assert.throwsAsync(() => adapter.runTurn(turn(), listener, new AbortController().signal), Error);
    await adapter.shutdown();

    const launch = new SharedMcpLaunch();
    Assert.areEqual(JSON.stringify([{ search: { type: "stdio", command: launch.program,
      args: [launch.script, "--variables", "SEARCH_KEY,SEARCH_REGION", "--", "npx", "-y", "search-server"],
      env: { SEARCH_KEY: value, SEARCH_REGION: "eu", ELECTRON_RUN_AS_NODE: "1" } } }]), JSON.stringify(started.servers));
    Assert.isFalse([JSON.stringify(host.factory.optionsList), JSON.stringify(listener), String(failure), failure.stack ?? "", JSON.stringify(log.lines),
      JSON.stringify(turn()), JSON.stringify(host.environment)].some(t => t.includes(value)));
  }

  @TestMethod
  @TestData(2, "dummy-one", Resources.claudeSharedServersCause)
  @TestData(1, "dummy-two", Resources.claudeSharedValuesCause)
  public async saysWhyAChangedSharedServerOrSavedValueEndedARunningTaskToTheReplyThatStartedItAndToTheNextOne(servers: number, value: string, cause: string)
    : Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = ClaudeAdapterTests.servingQuery("s-changed");
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-changed", "none", null, []), SdkMessages.success("s-changed", "Next")]));
    const started = new RecordingTurnListener();
    const next = new RecordingTurnListener();

    await adapter.runTurn(ClaudeAdapterTests.savedRequest(host, "Start", null, "dummy-one"), started, new AbortController().signal);
    await adapter.runTurn(ClaudeAdapterTests.savedRequest(host, "Next", "s-changed", value, servers), next, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Ended, null, Resources.formatClaudeStartedAgain([cause])]]),
      JSON.stringify(started.taskEnds.map(t => [t.taskId, t.status, t.exitCode, t.reason])));
    Assert.areEqual(Resources.formatClaudeChatEndedForChange([cause]), next.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.areEqual(`${ClaudeAdapterTests.cutNotice(Resources.formatClaudeStartedAgain([cause]))}\n\nNext`, host.factory.promptTexts[1]);
  }

  @TestMethod
  public async saysThatPlanningAgainEndedARunningTaskOfAChatThatLeftPlan(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-again", "none", null, []),
      SdkMessages.taskStarted("s-again", "server", undefined, true, "npm start"),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Tidy" })], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", { plan: "# Tidy" }, "tu-1"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      new StampedStep(SdkMessages.success("s-again", "Planned")), new WaitForCloseStep()]);
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-again", "none", null, []), SdkMessages.success("s-again", "Next")]));
    const request = (resume: string | null): TurnRequest => new TurnRequest(null, host.directory.path, "Plan",
      new RequestedSettings("claude", null, null, null, Resources.acceptEditsPermissionMode, true), resume, [], null, null);
    const started = new RecordingTurnListener();
    started.decisions.push("allow");

    await adapter.runTurn(request(null), started, new AbortController().signal);
    await adapter.runTurn(request("s-again"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(Resources.formatClaudeStartedAgain([Resources.claudePlanAgainCause]), started.taskEnds.map(t => t.reason).join("|"));
  }

  @TestMethod
  public async saysThatASignOutEndedARunningTaskOfAnIdleChatWithoutSayingThatClaudeCodeStartedAgain(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider("acc-1", "work");
    host.factory.next = ClaudeAdapterTests.servingQuery("s-out");
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-out", "none", null, []), SdkMessages.success("s-out", "Next")]));
    const started = new RecordingTurnListener();
    const next = new RecordingTurnListener();

    await adapter.runTurn(host.createRequest("Start", provider), started, new AbortController().signal);
    await adapter.signOut(provider);
    await Wait.until(() => started.taskEnds.length === 1, "The running task did not end.");
    await adapter.runTurn(host.createRequest("Next", provider, "s-out"), next, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual("TeamRun ended Claude Code because its provider signed out.", Resources.claudeEndedForSignOut);
    Assert.areEqual(JSON.stringify([["server", BackgroundTaskStatus.Ended, null, Resources.claudeEndedForSignOut]]),
      JSON.stringify(started.taskEnds.map(t => [t.taskId, t.status, t.exitCode, t.reason])));
    Assert.areEqual(0, next.details.filter(t => t.kind === DetailKind.Note).length);
    Assert.areEqual(`${ClaudeAdapterTests.cutNotice(Resources.claudeEndedForSignOut)}\n\nNext`, host.factory.promptTexts[1]);
  }

  @TestMethod
  public async saysThatAMissingMemoryFolderEndedARunningTask(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, undefined, host.directory.resolve("home"));
    const provider = host.createProvider("acc-1", "work");
    const blocked = host.directory.resolve("data", "file");
    mkdirSync(host.directory.resolve("data"), { recursive: true });
    writeFileSync(blocked, "not a folder");
    host.factory.next = ClaudeAdapterTests.servingQuery("s-memory");
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-memory", "none", null, []), SdkMessages.success("s-memory", "Next")]));
    const request = (resume: string | null): TurnRequest => new TurnRequest(provider, host.directory.path, "Go on", new RequestedSettings("claude", null, null), resume,
      [], null, null, {}, false, null, [], null, () => false, SharedMcpValues.none, null, false, null, false, null, [], new TurnMemory(join(blocked, "t1"), true, []));
    const started = new RecordingTurnListener();

    await adapter.runTurn(request(null), started, new AbortController().signal);
    await adapter.runTurn(request("s-memory"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(Resources.formatClaudeStartedAgain([Resources.claudeMemoryFolderCause]), started.taskEnds.map(t => t.reason).join("|"));
  }

  @TestMethod
  @TestData("dummy-one", "dummy-one", 1)
  @TestData("dummy-one", "dummy-two", 2)
  @TestData("dummy-one", null, 2)
  @TestData(null, "dummy-one", 2)
  public async startsTheNextTurnInANewProcessOfTheSameSessionOnlyOnceASavedValueChangedAsync(given: string | null, now: string | null, starts: number)
    : Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, undefined, undefined, log);
    host.starter.current = { SEARCH_KEY: "from-the-environment", SEARCH_REGION: "eu" };
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-values", "none", null, []),
      new StampedStep(SdkMessages.success("s-values", "First")), new WaitForInputStep(), new StampedStep(SdkMessages.success("s-values", "Second")), new WaitForCloseStep()]);
    host.factory.queued.push(new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-values", "none", null, []),
      new StampedStep(SdkMessages.success("s-values", "Second")), new WaitForCloseStep()]));

    await adapter.runTurn(ClaudeAdapterTests.savedRequest(host, "First", null, given), new RecordingTurnListener(), new AbortController().signal);
    const second = await adapter.runTurn(ClaudeAdapterTests.savedRequest(host, "Second", "s-values", now), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "s-values", starts]),
      JSON.stringify([second.outcome, second.nativeSessionId, host.factory.queries.length]));
    Assert.isTrue(JSON.stringify(host.factory.queries.at(-1)?.servers).includes(`"SEARCH_KEY":"${now ?? "from-the-environment"}"`));
    Assert.areEqual(starts === 1 ? undefined : "s-values", host.factory.lastOptions?.resume);
    Assert.isFalse(log.lines.some(t => t.includes("dummy-")), log.lines.join());
  }

  @TestMethod
  @TestData("dummy-one", true)
  @TestData("dummy-two", false)
  public async runsAWakeOnlyWhileItsServersSavedValueIsTheOneItsProcessStartedWithAsync(now: string, runs: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-woken", "none", null, []),
      SdkMessages.taskStarted("s-woken", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-woken", "Started")),
      SdkMessages.taskNotification("s-woken", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("66666666-6666-6666-6666-666666666666", [SdkMessages.text("The server stopped")], "claude-opus-5"),
      SdkMessages.success("s-woken", "Stopped"),
      new WaitForCloseStep()
    ]);
    const current = ClaudeAdapterTests.savedRequest(host, "Start", null, now);
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false, undefined, null, () => Promise.resolve(new WakeReach(false, null, current.sharedServers, current.sharedValues)));
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(ClaudeAdapterTests.savedRequest(host, "Start", null, "dummy-one"), listener, new AbortController().signal);
    await woken;
    await adapter.shutdown();

    Assert.areEqual(runs, follower.texts.includes("The server stopped"));
    Assert.areEqual(!runs, follower.texts.includes(CoreResources.wakeExceedsLaunch));
  }

  @TestMethod
  public async tellsClaudeToAnswerAMessageSentWhileItRepliesInItsSystemInstructions(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, undefined, host.directory.resolve("home"));
    try {
      host.factory.next = new FakeClaudeQuery([SdkMessages.init("steer-rule", "none", null, []), SdkMessages.success("steer-rule", "ok")]);
      const request = host.createRequest("task");
      const instructions = CoreResources.formatTeammateInstructions(null, null, false, null, null, [], CoreResources.noInstructionEdits,
        adapter.descriptor.takesSteers);
      await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], instructions),
        new RecordingTurnListener(), new AbortController().signal);

      const prompt = host.factory.lastOptions?.systemPrompt;
      Assert.areEqual(`${CoreResources.planToolInstructions}\n${CoreResources.steeredInstructions}`,
        typeof prompt === "object" && !Array.isArray(prompt) && prompt.type === "preset" ? prompt.append : undefined);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async suppliesAndClearsTheTeammateRoleInSystemInstructions(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, undefined, host.directory.resolve("home"));
    try {
      for (const role of ["Review carefully", null]) {
        host.factory.next = new FakeClaudeQuery([SdkMessages.init("role-session", "none", null, []), SdkMessages.success("role-session", "ok")]);
        const listener = new RecordingTurnListener();
        const request = host.createRequest("task", null, "role-session");
        await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested,
          request.resumeNativeSessionId, [], role), listener, new AbortController().signal);
        const prompt = host.factory.lastOptions?.systemPrompt;
        Assert.areEqual(role ?? undefined, typeof prompt === "object" && !Array.isArray(prompt) && prompt.type === "preset" ? prompt.append : undefined);
        Assert.areEqual(role === null ? null : "Instructions", listener.starts[0]?.roleApplied);
      }
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async offersEachRecordedModelTheLevelsClaudeCodeListsForItAndNoneWhereItListsNone(): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next.models = [...ClaudeModelListRecording.models];

    const models = (await host.createAdapter().listModels(host.createProvider())).models;

    Assert.areEqual("default:low,medium,high,xhigh,max:true|claude-haiku-4-5-20251001:null:false|claude-opus-4-6:low,medium,high,max:false",
      models.map(t => [t.id, t.effortLevels?.join(",") ?? "null", t.isDefault].join(":")).join("|"));
    Assert.areEqual("Default (recommended)|Haiku 4.5|Opus 4.6", models.map(t => t.displayName).join("|"));
  }

  @TestMethod
  public async refusesAModelEffortOrSpeedItsModelListDoesNotOfferWithTheOnesItDoes(): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next.models = ClaudeModelListRecording.models.map(t => t.value === "claude-opus-4-6" ? { ...t, supportsFastMode: true } : t);
    const provider = host.createProvider();
    const list = await host.createAdapter().listModels(provider);

    Assert.areEqual([
      "null",
      "null",
      "Home doesn't offer the model claude-sonnet-5; it offers default, claude-haiku-4-5-20251001, claude-opus-4-6.",
      "Opus 4.6 doesn't offer the effort xhigh; it offers low, medium, high, max.",
      "Default (recommended) doesn't offer the effort ultra; it offers low, medium, high, xhigh, max.",
      "Opus 4.6 doesn't offer the speed turbo; it offers standard, fast.",
      "Haiku 4.5 has no speeds, so not fast."
    ].join("|"), [
      OfferedSettingsCase.refusalOf(provider.label, list, null, new ChatMemberSettings("claude-opus-4-6", "max", "fast")),
      OfferedSettingsCase.refusalOf(provider.label, list, null, new ChatMemberSettings("claude-haiku-4-5-20251001", "max")),
      OfferedSettingsCase.refusalOf(provider.label, list, null, new ChatMemberSettings("claude-sonnet-5", null)),
      OfferedSettingsCase.refusalOf(provider.label, list, "claude-opus-4-6", new ChatMemberSettings(null, "xhigh")),
      OfferedSettingsCase.refusalOf(provider.label, list, null, new ChatMemberSettings(null, "ultra")),
      OfferedSettingsCase.refusalOf(provider.label, list, null, new ChatMemberSettings("claude-opus-4-6", null, "turbo")),
      OfferedSettingsCase.refusalOf(provider.label, list, null, new ChatMemberSettings("claude-haiku-4-5-20251001", null, "fast"))
    ].join("|"));
  }

  @TestMethod
  public async namesEachModelWithTheVersionClaudeCodeReportsAndTheDefaultAfterTheModelItResolvesTo(): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next.models = [
      { value: "default", displayName: "Default (recommended)", description: "Opus 5.5 · Most capable", resolvedModel: "claude-opus-5-5" },
      { value: "opus", displayName: "Opus", description: "Opus 5.5 · Most capable for complex work", resolvedModel: "claude-opus-5-5" },
      { value: "sonnet", displayName: "Sonnet", description: "Everyday tasks", resolvedModel: "claude-sonnet-5-5" },
      { value: "haiku", displayName: "Haiku", description: "", resolvedModel: "claude-haiku-4-20251001" },
      { value: "claude-opus-4-6", displayName: "Opus 4.6", description: "Opus 4.6 · Earlier", resolvedModel: "claude-opus-4-6" },
      { value: "custom", displayName: "Custom", description: "Custom 2x faster", resolvedModel: "acme-custom" },
      { value: "other", displayName: "Other", description: "Other", resolvedModel: "claude-sonnet-5-5" },
      { value: "fable", displayName: "Fable", description: "Fable" }
    ];

    const models = (await host.createAdapter().listModels(host.createProvider())).models;

    Assert.areEqual("default:Opus 5.5|claude-opus-5-5:Opus 5.5|claude-sonnet-5-5:Sonnet 5.5|claude-haiku-4-20251001:Haiku 4|claude-opus-4-6:Opus 4.6|custom:Custom|other:Other|fable:Fable",
      models.map(t => `${t.id}:${t.displayName}`).join("|"));
  }

  @TestMethod
  public async listsAModelUnderItsExactIdSoOnlyTheDefaultMovesWhenAnUpdateBringsANewerOne(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listed = async (version: string): Promise<readonly ProviderModel[]> => {
      host.factory.next.models = [
        { value: "default", displayName: "Default (recommended)", description: "", resolvedModel: `claude-opus-${version}` },
        { value: "opus", displayName: "Opus", description: "", resolvedModel: `claude-opus-${version}` },
        { value: "claude-opus-5-5", displayName: "Opus 5.5", description: "", resolvedModel: "claude-opus-5-5" }
      ];
      return (await adapter.listModels(host.createProvider())).models;
    };

    const before = await listed("5-5");
    const picked = ProviderModel.exactIdIn(before, "opus");
    const after = await listed("5-6");

    Assert.areEqual("default:claude-opus-5-5:|claude-opus-5-5:claude-opus-5-5:opus", before.map(t => `${t.id}:${t.resolvedModel}:${t.movingIds.join()}`).join("|"));
    Assert.areEqual("default:Opus 5.6:|claude-opus-5-6:Opus 5.6:opus|claude-opus-5-5:Opus 5.5:", after.map(t => `${t.id}:${t.displayName}:${t.movingIds.join()}`).join("|"));
    Assert.areEqual("Opus 5.5 Opus 5.6", `${ProviderModel.findIn(after, picked)?.displayName} ${ProviderModel.findIn(after, null)?.displayName}`);
  }

  @TestMethod
  public async listsOneRowForTwoMovingNamesOfOneModelAndNoVersionForANameItCantMakeExact(): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next.models = [
      { value: "opus", displayName: "Opus", description: "", resolvedModel: "claude-opus-5-5" },
      { value: "best", displayName: "Opus 5.5", description: "", resolvedModel: "claude-opus-5-5" },
      { value: "fable[1m]", displayName: "Fable", description: "Fable 5.1 · Most capable", resolvedModel: "claude-fable-5-1" },
      { value: "sonnet", displayName: "Sonnet", description: "Sonnet 5.5 · Everyday" }
    ];

    const models = (await host.createAdapter().listModels(host.createProvider())).models;

    Assert.areEqual("claude-opus-5-5:Opus 5.5:opus,best|claude-fable-5-1[1m]:Fable 5.1:fable[1m]|sonnet:Sonnet:",
      models.map(t => `${t.id}:${t.displayName}:${t.movingIds.join()}`).join("|"));
  }

  @TestMethod
  public async showsNoVersionOnARowWhoseModelItCantName(): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next.models = [
      { value: "default", displayName: "Default (recommended)", description: "", resolvedModel: "claude-opus-5-5" },
      { value: "opus", displayName: "Opus 5.5", description: "" },
      { value: "sonnet", displayName: "Sonnet 5.5 (1M context)", description: "", resolvedModel: "sonnet" },
      { value: "haiku", displayName: "5.5", description: "", resolvedModel: "haiku" }
    ];

    const models = (await host.createAdapter().listModels(host.createProvider())).models;

    Assert.areEqual("default:Opus 5.5:|claude-opus-5-5:Opus 5.5:|opus:Opus:|sonnet:Sonnet (1M context):|haiku:haiku:",
      models.map(t => `${t.id}:${t.displayName}:${t.movingIds.join()}`).join("|"));
  }

  @TestMethod
  public async listsOneRowForAModelItAlsoListsByIdWithNoResolvedModelInEitherOrder(): Promise<void> {
    using host = new ClaudeTestHost();
    const rows: ModelInfo[] = [
      { value: "opus", displayName: "Opus", description: "", resolvedModel: "claude-opus-5-5" },
      { value: "claude-opus-5-5", displayName: "Opus", description: "By id" },
      { value: "haiku", displayName: "Haiku", description: "", resolvedModel: "claude-haiku-4-5-20251001" },
      { value: "claude-haiku-4-5", displayName: "Haiku 4.5", description: "By id" }
    ];
    const listed = async (models: readonly ModelInfo[]): Promise<string> => {
      host.factory.next.models = [...models];
      return (await host.createAdapter().listModels(host.createProvider())).models.map(t => `${t.id}:${t.displayName}:${t.resolvedModel}:${t.movingIds.join()}`).join("|");
    };

    Assert.areEqual("claude-opus-5-5:Opus 5.5:claude-opus-5-5:opus|claude-haiku-4-5:Haiku 4.5:claude-haiku-4-5-20251001:haiku", await listed(rows));
    Assert.areEqual("claude-haiku-4-5:Haiku 4.5:claude-haiku-4-5-20251001:haiku|claude-opus-5-5:Opus 5.5:claude-opus-5-5:opus", await listed(rows.toReversed()));
  }

  @TestMethod
  public async listsEachModelOnceAndFindsAndKeepsEverySavedExactIdWhateverMixOrderAndLongContextMarkClaudeCodeLists(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const [undated, dated, mark] = ["claude-haiku-4-5", "claude-haiku-4-5-20251001", "[1m]"];
    const rowOf = (value: string, displayName: string, resolvedModel: string | undefined): ModelInfo =>
      ({ value, displayName, description: "", ...Object.isUndefined(resolvedModel) ? {} : { resolvedModel } });
    const variants = (value: string, displayName: string, ...resolved: (string | undefined)[]): readonly (readonly ModelInfo[])[] =>
      [[], ...resolved.map(t => [rowOf(value, displayName, t)])];
    const ordersOf = (models: readonly ModelInfo[]): readonly (readonly ModelInfo[])[] =>
      models.length < 2 ? [models] : models.flatMap((t, index) => ordersOf(models.toSpliced(index, 1)).map(u => [t, ...u]));
    const mixes = variants("haiku", "Haiku", undefined, undated, dated).flatMap(name => variants(undated, "Haiku 4.5", undefined, undated, dated)
      .flatMap(byId => variants(dated, "Haiku 4.5", undefined, undated, dated).flatMap(byDate => variants("default", "Default", undated, dated, `${dated}${mark}`)
        .map(chosen => [...name, ...byId, ...byDate, ...chosen]))));
    const markOf = (id: string): string => id.endsWith(mark) ? mark : "";
    const exactOf = ({ value, resolvedModel }: ModelInfo): string | null => {
      if (value.startsWith(undated))
        return value;
      return Object.isUndefined(resolvedModel) ? null : `${resolvedModel.replace(mark, "")}${markOf(resolvedModel) || markOf(value)}`;
    };
    const wrong: string[] = [];
    const check = async (models: readonly ModelInfo[]): Promise<void> => {
      host.factory.next.models = [...models];
      const listed = (await adapter.listModels(provider)).models;
      const known = [undated, dated].filter(t => models.some(u => [u.value, u.resolvedModel ?? ""].some(v => v.replace(mark, "") === t)));
      const marks = ["", mark].filter(t => models.map(exactOf).some(u => !Object.isNull(u) && markOf(u) === t));
      const contextsOf = (name: string): readonly string[] => marks.filter(t => models.filter(u => u.value === name).map(exactOf).some(u => !Object.isNull(u) && markOf(u) === t));
      const namesOf = (context: string): string => [...new Set(models.map(t => t.value).filter(t => t.startsWith("haiku")))]
        .filter(t => contextsOf(t).length > 1 ? markOf(t) === context : contextsOf(t).includes(context)).toSorted().join();
      const expected = marks.map(t => `${known[0]}${t}:${known.at(-1)}${t}:${namesOf(t)}`).toSorted().join(" ");
      const actual = listed.filter(t => t.id.startsWith("claude-")).map(t => `${t.id}:${t.resolvedModel}:${t.movingIds.toSorted().join()}`).toSorted().join(" ");
      const lost = marks.flatMap(t => known.map(u => `${u}${t}`)).filter(t => ProviderModel.exactIdIn(listed, t) !== t
        || ProviderModel.findIn(listed, t)?.id !== `${known[0]}${markOf(t)}`);
      const labels = listed.filter(t => !t.isDefault).map(t => t.displayName);
      const chosen = listed.find(t => t.isDefault);
      const isClear = new Set(labels).size === labels.length && labels.every(t => t.split("1M").length < 3)
        && (Object.isUndefined(chosen) || chosen.displayName === listed.find(t => !t.isDefault && t.resolvedModel === chosen.resolvedModel)?.displayName);
      if (actual !== expected || lost.length > 0 || !isClear)
        wrong.push(`${models.map(t => `${t.value}=${t.resolvedModel ?? "-"}`).join()} gives ${actual}, not ${expected}, loses ${lost.join()} and shows ${labels.join()} and ${chosen?.displayName}`);
    };

    for (const mix of mixes) {
      for (const order of ordersOf(mix))
        await check(order);
      const own = mix.filter(t => t.value !== "default");
      const marked = [own.map(t => ({ ...t, value: `${t.value}${mark}` })), own.map(t => rowOf(t.value, t.displayName, `${t.resolvedModel ?? undated}${mark}`)),
        own.map(t => rowOf(`${t.value}${mark}`, t.displayName, `${t.resolvedModel ?? undated}${mark}`))];
      const noted = marked.map(t => t.map(u => ({ ...u, displayName: `${u.displayName} (1M context)` })));
      for (const long of [...marked, ...noted]) {
        await check([...mix, ...long]);
        await check([...long.toReversed(), ...mix.toReversed()]);
      }
    }

    Assert.areEqual(256, mixes.length);
    Assert.areEqual("", wrong.slice(0, 5).join("\n"));
  }

  @TestMethod
  public async keepsTwoDatesOfOneVersionApartAndGivesTheUndatedIdTheDateItsOwnRowNames(): Promise<void> {
    using host = new ClaudeTestHost();
    const listed = async (...models: ModelInfo[]): Promise<string> => {
      host.factory.next.models = models;
      return (await host.createAdapter().listModels(host.createProvider())).models.map(t => `${t.id}:${t.resolvedModel}:${t.movingIds.join()}`).toSorted().join("|");
    };
    const rowOf = (value: string, resolvedModel?: string): ModelInfo =>
      ({ value, displayName: "Haiku 4.5", description: "", ...Object.isUndefined(resolvedModel) ? {} : { resolvedModel } });
    const [first, second] = ["claude-haiku-4-5-20250901", "claude-haiku-4-5-20251001"];
    const named = [rowOf("haiku", "claude-haiku-4-5"), rowOf("claude-haiku-4-5", second), rowOf(first), rowOf(second)];
    const unnamed = [rowOf("haiku", "claude-haiku-4-5"), rowOf(first), rowOf(second)];

    Assert.areEqual(`${first}:${first}:|claude-haiku-4-5:${second}:haiku`, await listed(...named));
    Assert.areEqual(await listed(...named), await listed(...named.toReversed()));
    Assert.areEqual(`${first}:${first}:|${second}:${second}:|claude-haiku-4-5:claude-haiku-4-5:haiku`, await listed(...unnamed));
    Assert.areEqual(await listed(...unnamed), await listed(...unnamed.toReversed()));
    Assert.areEqual(`${first}:${first}:|${second}:${second}:`, await listed(rowOf("haiku", first), rowOf("haiku", second)));
    Assert.areEqual(`${first}:${first}:|${second}:${second}:`, await listed(rowOf("haiku", second), rowOf("haiku", first)));
  }

  @TestMethod
  @TestData("Haiku", "Haiku", "Haiku 4.5 (1M context)")
  @TestData("Haiku (1M context)", "Haiku (1M context)", "Haiku 4.5 (1M context)")
  @TestData("Haiku (1M context)", "Haiku", "Haiku 4.5 (1M context)")
  @TestData("Haiku", "Haiku (1M context)", "Haiku 4.5 (1M context)")
  @TestData("Haiku 4.5 with 1M context", "Haiku 4.5 with 1M context", "Haiku 4.5 with 1M context")
  @TestData("Haiku (1M)", "Haiku (1M)", "Haiku 4.5 (1M)")
  public async tellsTwoRowsWithOneValueApartByTheirContextAndMovesTheNameToTheOneItsMarkNamesInEitherOrder(base: string, long: string,
    shown: string): Promise<void> {
    using host = new ClaudeTestHost();
    const rows: ModelInfo[] = [
      { value: "haiku", displayName: base, description: "", resolvedModel: "claude-haiku-4-5" },
      { value: "haiku", displayName: long, description: "", resolvedModel: "claude-haiku-4-5[1m]" },
      { value: "default", displayName: "Default (recommended)", description: "", resolvedModel: "claude-haiku-4-5[1m]" }
    ];
    const listed = async (models: readonly ModelInfo[]): Promise<string> => {
      host.factory.next.models = [...models];
      return (await host.createAdapter().listModels(host.createProvider())).models.map(t => `${t.id}:${t.displayName}:${t.movingIds.join()}`).toSorted().join("|");
    };

    const expected = `claude-haiku-4-5:Haiku 4.5:haiku|claude-haiku-4-5[1m]:${shown}:|default:${shown}:`;
    Assert.areEqual(expected, await listed(rows));
    Assert.areEqual(expected, await listed(rows.toReversed()));
  }

  @TestMethod
  public async keepsAModelAndItsLongContextApartWhicheverOfThemIsTheDefault(): Promise<void> {
    using host = new ClaudeTestHost();
    const listed = async (resolvedModel: string, ...others: ModelInfo[]): Promise<string> => {
      host.factory.next.models = [{ value: "default", displayName: "Default (recommended)", description: "", resolvedModel }, ...others];
      return (await host.createAdapter().listModels(host.createProvider())).models.map(t => `${t.id}:${t.displayName}`).join("|");
    };

    const base = await listed("claude-opus-5", { value: "opus[1m]", displayName: "Opus (1M context)", description: "", resolvedModel: "claude-opus-5" });
    const long = await listed("claude-opus-5[1m]", { value: "opus", displayName: "Opus", description: "", resolvedModel: "claude-opus-5" });
    const both = await listed("claude-opus-5", { value: "opus[1m]", displayName: "Opus (1M context)", description: "", resolvedModel: "claude-opus-5" },
      { value: "claude-opus-5", displayName: "Opus 5", description: "" });
    const unread = await listed("vendor.claude-next-v9");

    Assert.areEqual("default:Default (recommended)", unread);
    Assert.areEqual("default:Opus 5|claude-opus-5:Opus 5|claude-opus-5[1m]:Opus 5 (1M context)", base);
    Assert.areEqual("default:Opus 5 (1M context)|claude-opus-5[1m]:Opus 5 (1M context)|claude-opus-5:Opus 5", long);
    Assert.areEqual("default:Opus 5|claude-opus-5[1m]:Opus 5 (1M context)|claude-opus-5:Opus 5", both);
  }

  @TestMethod
  public async namesADefaultNoOtherRowSharesByTheModelItResolvesToAndOneItCantReadByClaudeCodesName(): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next.models = [{ value: "default", displayName: "Default (recommended)", description: "", resolvedModel: "claude-fable-5-1" }];
    const resolved = (await host.createAdapter().listModels(host.createProvider())).models.map(t => `${t.id} ${t.displayName}`);
    host.factory.next.models = [{ value: "default", displayName: "Default (recommended)", description: "", resolvedModel: "future-model" }];

    const unread = (await host.createAdapter().listModels(host.createProvider())).models.map(t => `${t.id} ${t.displayName}`);

    Assert.areEqual("default Fable 5.1|claude-fable-5-1 Fable 5.1|default Default (recommended)", [...resolved, ...unread].join("|"));
  }

  @TestMethod
  public async namesAModelWithANoteByItsFamilyVersionAndNoteAndReadsAContextSuffixOnTheModelItResolvesTo(): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next.models = [
      { value: "default", displayName: "Default (recommended)", description: "Opus 5 with 1M context · Best for everyday, complex tasks", resolvedModel: "claude-opus-5[1m]" },
      { value: "opus[1m]", displayName: "Opus (1M context)", description: "Opus 5 with 1M context · Best for everyday, complex tasks", resolvedModel: "claude-opus-5[1m]" },
      { value: "claude-fable-5-1[1m]", displayName: "Fable", description: "Fable 5.1 · Most capable for your hardest and longest-running tasks", resolvedModel: "claude-fable-5-1" },
      { value: "sonnet", displayName: "Sonnet", description: "Sonnet 5 · Efficient for routine tasks", resolvedModel: "claude-sonnet-5" },
      { value: "haiku", displayName: "Haiku", description: "Haiku 4.5 · Fastest for quick answers", resolvedModel: "claude-haiku-4-5-20251001" },
      { value: "sonnet[1m]", displayName: "Sonnet (1M context)", description: "", resolvedModel: "claude-sonnet-5[1m]" }
    ];

    const models = (await host.createAdapter().listModels(host.createProvider())).models;

    Assert.areEqual("default:Opus 5 (1M context)|claude-opus-5[1m]:Opus 5 (1M context)|claude-fable-5-1[1m]:Fable 5.1|claude-sonnet-5:Sonnet 5"
      + "|claude-haiku-4-5-20251001:Haiku 4.5|claude-sonnet-5[1m]:Sonnet 5 (1M context)", models.map(t => `${t.id}:${t.displayName}`).join("|"));
  }

  @TestMethod
  public async offersEachModelTheLevelsClaudeCodesRowListsInTheirOrder(): Promise<void> {
    using host = new ClaudeTestHost();
    host.factory.next.models = [
      { value: "default", displayName: "Default", description: "Recommended", resolvedModel: "claude-opus-5-5", supportsEffort: true,
        supportedEffortLevels: ["low", "medium", "high", "xhigh", "max"] },
      { value: "sonnet", displayName: "Sonnet", description: "Everyday", resolvedModel: "claude-sonnet-5-5", supportsEffort: true,
        supportedEffortLevels: ["low", "medium", "high", "xhigh"] },
      { value: "older", displayName: "Older", description: "Earlier", resolvedModel: "claude-older", supportsEffort: true, supportedEffortLevels: ["low", "medium", "high"] },
      { value: "haiku", displayName: "Haiku", description: "Fastest", resolvedModel: "claude-haiku-5-5" }
    ];

    const models = (await host.createAdapter().listModels(host.createProvider())).models;

    Assert.areEqual("low,medium,high,xhigh,max|low,medium,high,xhigh,max|low,medium,high,xhigh|low,medium,high|null", models.map(t => t.effortLevels?.join(",") ?? "null").join("|"));
    Assert.isTrue(models.every(t => Object.keys(t.effortNames).length === 0 && Object.isNull(t.defaultEffort)));
  }

  @TestMethod
  public async discoversModelsWithoutSendingAPromptAndClosesTheQuery(): Promise<void> {
    using host = new ClaudeTestHost();
    const query = host.factory.next;
    query.models = [
      { value: "default", displayName: "Default", description: "Current", resolvedModel: "future-model", supportedEffortLevels: ["high"] },
      { value: "small", displayName: "Small", description: "No effort", supportsEffort: false },
      { value: "unknown", displayName: "Unknown", description: "Legacy" },
      { value: "effortful", displayName: "Effortful", description: "Every level", supportsEffort: true }
    ];
    const adapter = host.createAdapter();
    const list = await adapter.listModels(host.createProvider());
    const models = list.models;
    Assert.isNull(list.signedIn);
    Assert.areEqual("future-model", models[0]?.resolvedModel);
    Assert.isTrue(models[0]?.isDefault ?? false);
    Assert.areEqual("high", models[0]?.effortLevels?.join(","));
    Assert.areEqual(0, models[1]?.effortLevels?.length);
    Assert.isNull(models[2]?.effortLevels);
    Assert.isNull(models[3]?.effortLevels);
    Assert.isTrue(models.every(t => Object.isNull(t.defaultEffort)));
    Assert.isFalse(host.factory.lastOptions?.persistSession ?? true);
    Assert.areEqual("{}", JSON.stringify(host.factory.lastOptions?.mcpServers));
    Assert.areEqual("[]", JSON.stringify(host.factory.lastOptions?.tools));
    Assert.areEqual("[]|true|[]", `${JSON.stringify(host.factory.lastOptions?.settingSources)}|${host.factory.lastOptions?.strictMcpConfig}|${JSON.stringify(host.factory.lastOptions?.plugins)}`);
    Assert.areEqual(1, query.closeCount);
    Assert.areEqual(0, adapter.activeRunCount);
    Assert.areEqual("claude acc-1", host.factory.origins.map(t => `${t.kind} ${t.providerId}`).join(","));
    const prompt = host.factory.prompts[0];
    Assert.isDefined(prompt);
    Assert.isFalse(typeof prompt === "string");
    if (typeof prompt !== "string") {
      let messages = 0;
      for await (const _message of prompt)
        messages++;
      Assert.areEqual(0, messages);
    }
    host.factory.next.modelsFailure = new Error("Discovery refused");
    await Assert.throwsAsync(() => adapter.listModels(null), Error);
    await Assert.throwsAsync(() => host.createAdapter(host.environment, null).listModels(null), Error);
    host.factory.next.modelsHang = true;
    const hanging = new ClaudeAdapter(host.command, host.environment, "test", host.factory, host.runner, host.versionReader,
      new ProviderTimings(5000, 5000, 5000, 1, 1000, 300, 500, 500, 200, 1, 20));
    const error = await Assert.throwsAsync(() => hanging.listModels(null), TimeoutException);
    Assert.areEqual(Resources.modelDiscoveryTimedOut, error.message);
    Assert.areEqual(0, hanging.activeRunCount);
  }

  @TestMethod
  public async stopsAModelListThatIsStillRunningWhenItShutsDown(): Promise<void> {
    using host = new ClaudeTestHost();
    const query = new FakeClaudeQuery([]);
    query.modelsHang = true;
    host.factory.next = query;
    const adapter = host.createAdapter(host.environment, host.command, new ProviderTimings(5000, 5000, 5000, 200, 1000, 300, 500, 500, 200, 1, 20));
    const listing = Assert.throwsAsync(() => adapter.listModels(null), Error);
    await Wait.until(() => adapter.activeRunCount === 1, "The adapter did not have an active run.");

    await adapter.shutdown();

    Assert.areEqual(1, query.interruptCount);
    Assert.isTrue(query.options?.abortController?.signal.aborted ?? false);
    host.timer.advance(200);
    await listing;
    Assert.areEqual(0, adapter.activeRunCount);
  }

  @TestMethod
  public async stopsEveryRunningListAtOnceAtShutdownWhenOneNeverAnswersItsInterrupt(): Promise<void> {
    using host = new ClaudeTestHost();
    const first = new FakeClaudeQuery([]);
    const second = new FakeClaudeQuery([]);
    first.modelsHang = true;
    first.interruptHang = true;
    second.modelsHang = true;
    host.factory.next = first;
    host.factory.queued.push(second);
    const adapter = host.createAdapter(host.environment, host.command, new ProviderTimings(5000, 5000, 5000, 5000, 50, 300, 500, 500, 200, 1, 20));
    const listings = [Assert.throwsAsync(() => adapter.listModels(null), Error), Assert.throwsAsync(() => adapter.listModels(null), Error)];
    await Wait.until(() => adapter.activeRunCount === 2, "The adapter did not have both lists running.");

    const stopping = adapter.shutdown();
    const interrupted = [first.interruptCount, second.interruptCount];
    await stopping;
    host.timer.advance(5000);
    await Promise.all(listings);

    Assert.areEqual(JSON.stringify([1, 1, 1, 1]), JSON.stringify([...interrupted, first.closeCount, second.closeCount]));
  }

  @TestMethod
  public async leavesItOpenWhetherASignedOutClaudeCanAnswerInAProjectWhoseOwnSettingsMayBringAKey(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const [plain, keyed] = [host.directory.resolve("plain"), host.directory.resolve("keyed")];
    mkdirSync(join(plain, ".claude"), { recursive: true });
    mkdirSync(join(keyed, ".claude"), { recursive: true });
    writeFileSync(join(keyed, ".claude", "settings.json"), JSON.stringify({ apiKeyHelper: "./key.sh" }));
    const read: string[] = [];

    for (const folder of [null, plain, keyed]) {
      host.factory.next.accountInfoResult = { tokenSource: "none", apiProvider: "firstParty" };
      const list = await adapter.listModels(host.createProvider(), false, folder);
      read.push(`${list.signedIn} ${list.saysSignedOut}`);
    }

    Assert.areEqual("false true,false true,null false", read.join(","));
  }

  @TestMethod
  public async readsWhetherItsAccountAnswerSaysItIsSignedIn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const cases: readonly (readonly [AccountInfo, boolean | null])[] = [
      [{ tokenSource: "none", apiProvider: "firstParty" }, false],
      [{ tokenSource: "none", apiKeySource: "none" }, false],
      [{ tokenSource: "claude.ai", apiProvider: "firstParty" }, true],
      [{ tokenSource: "none", apiKeySource: "ANTHROPIC_API_KEY" }, true],
      [{ tokenSource: "none", apiProvider: "bedrock" }, null],
      [{ email: "a@b.c" }, null]
    ];
    const read: (boolean | null)[] = [];

    for (const [account] of cases) {
      host.factory.next.accountInfoResult = account;
      read.push((await adapter.listModels(null)).signedIn);
    }
    host.factory.next.accountInfoFailure = new Error("Account refused");
    const refused = await adapter.listModels(null);
    host.factory.next.accountInfoHang = true;
    const slow = await new ClaudeAdapter(host.command, host.environment, "test", host.factory, host.runner, host.versionReader,
      new ProviderTimings(5000, 5000, 5000, 1, 1000, 300, 500, 500, 200, 1, 20)).listModels(null);

    Assert.areEqual(JSON.stringify(cases.map(t => t[1])), JSON.stringify(read));
    Assert.isNull(refused.signedIn);
    Assert.areEqual("fable,opus,sonnet,haiku", refused.models.map(t => t.id).join(","));
    Assert.isNull(slow.signedIn);
    Assert.areEqual("fable,opus,sonnet,haiku", slow.models.map(t => t.id).join(","));
    Assert.areEqual(0, adapter.activeRunCount);
  }
  @TestMethod
  public async startsItsProgramsForTheProviderTheyServe(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();

    await adapter.checkSignIn(provider);
    await adapter.runTurn(host.createRequest("Hello", provider), new RecordingTurnListener(), new AbortController().signal);
    await adapter.runTurn(host.createRequest("Hello"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual("claude acc-1,claude acc-1", host.starter.started.map(t => `${t.origin?.kind} ${t.origin?.providerId}`).join(","));
    Assert.areEqual("claude acc-1,claude null", host.factory.origins.map(t => `${t.kind} ${t.providerId}`).join(","));
  }

  @TestMethod
  public async showsClaudeCodeAmongTheRunningProgramsWhileATurnRunsAndNotAfter(): Promise<void> {
    using host = new ClaudeTestHost();
    const starter = new RunningProgramsStarter();
    const programs = new ProgramRecorder();
    const adapter = new ClaudeAdapter(new ProcessCommand(ClaudeTestHost.FAKE_CLAUDE_PATH, []), { ...process.env, TEAMRUN_FAKE_CLAUDE_TURN: "hold" },
      "0.0.1-test", new AgentSdkQueryFactory(programs.wrap(starter)), host.runner, host.versionReader, host.timings);
    const controller = new AbortController();

    const run = adapter.runTurn(host.createRequest("Hello"), new RecordingTurnListener(), controller.signal);
    try {
      await programs.untilAsync(() => starter.ofKind("claude").length === 1, "The starter did not start Claude.");
    }
    finally {
      controller.abort();
      await run;
    }

    Assert.areEqual(TurnOutcome.Interrupted, (await run).outcome);
    await programs.reachAsync(() => starter.running.length === 0, "A started process still ran.");
  }

  @TestMethod
  public async passesNativeImagesThroughTheStructuredInputFactory(): Promise<void> {
    using host = new ClaudeTestHost();
    const path = host.directory.resolve("image.png");
    writeFileSync(path, "image bytes");
    await host.createAdapter().runTurn(new TurnRequest(null, host.directory.path, "Inspect", new RequestedSettings("claude", null, null), null,
      [new MessageAttachment("image.png", "image/png", 11, path)]), new RecordingTurnListener(), new AbortController().signal);
    const messages = host.factory.queries[0]?.inputs ?? [];
    Assert.areEqual(1, messages.length);
    Assert.isTrue(JSON.stringify(messages).includes(Buffer.from("image bytes").toString("base64")));
  }
  @TestMethod
  public async describesItselfAndListsModels(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();

    Assert.areEqual("claude", adapter.descriptor.id);
    Assert.isTrue(adapter.descriptor.abilities === ProviderAbilityTable.claude);
    Assert.areEqual("Claude Code", adapter.descriptor.displayName);
    Assert.areEqual("fable,opus,sonnet,haiku", (await adapter.listModels(null)).models.map(t => t.id).join(","));
    Assert.isTrue(adapter.descriptor.supportsResume);
    Assert.isTrue(adapter.descriptor.supportsFork);
    const forked = await adapter.forkSession(new ForkRequest(host.createProvider(), host.directory.path, "session-1", "turn-1", new RequestedSettings("claude", null, null)));
    Assert.areEqual(JSON.stringify(["claude", "acc-1", "session-1", "turn-1"]), JSON.stringify([forked.kind, forked.providerId, forked.nativeSessionId, forked.resumeAt]));
    Assert.isNull((await adapter.forkSession(new ForkRequest(null, host.directory.path, "session-1", "turn-1", new RequestedSettings("claude", null, null)))).providerId);
    Assert.isFalse(adapter.descriptor.supportsSignIn);
    Assert.areEqual("true:null", [adapter.descriptor.supportsSignOut, adapter.descriptor.signOutCommand ?? "null"].join(":"));
    Assert.areEqual(JSON.stringify({ variable: "CLAUDE_CONFIG_DIR", signInCommand: "claude auth login", usualFolder: "/work/claude-home", toolCommand: null, signInVariables: {}, signInValues: {}, personFolders: ["/work/claude-home"] }),
      JSON.stringify(host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: "/work/claude-home" }).descriptor.profile?.toJson()));
    Assert.areEqual(join(homedir(), ".claude"), host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: "" }).descriptor.profile?.usualFolder);
    Assert.areEqual([join(homedir(), ".claude"), "/work/claude-home"].join(),
      host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: "/work/claude-home" }).profileSearch.folders.join());
    Assert.areEqual(".claude.json,settings.json,projects,history.jsonl,statsig,todos", adapter.profileSearch.entries.join());
    Assert.isNull(adapter.descriptor.ownMcpServersUnavailable);
    Assert.areEqual(Resources.claudeOwnMcpServersNote, adapter.descriptor.ownMcpServersNote);
    Assert.areEqual("your Claude account's connectors", adapter.descriptor.ownMcpServersShortNote);
    Assert.areEqual("true:true:false:Anthropic", [adapter.descriptor.reportsLimits, adapter.descriptor.carriesSessions, adapter.descriptor.sessionsChecked,
      adapter.descriptor.apiKeyVendors.join()].join(":"));
    await Assert.throwsAsync(() => adapter.signIn(host.createProvider(), new AbortController().signal), InvalidOperationException);
  }

  @TestMethod
  public async listsTheServersItsConfigurationNamesWithoutTeamRunsOwnAsConfiguredAndNoneWithoutTheFile(): Promise<void> {
    using host = new ClaudeTestHost();
    const provider = host.createProvider();
    const native = host.directory.resolve("native");
    mkdirSync(provider.profileDir, { recursive: true });
    mkdirSync(native, { recursive: true });
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "docs" }, teamrun: { url: "http://127.0.0.1/mcp" }, notes: {} } }));
    writeFileSync(join(native, ".claude.json"), JSON.stringify({ mcpServers: { linear: { url: "https://example.com/mcp" } } }));
    const adapter = host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: native });
    const listed = (servers: readonly OwnMcpServer[]): string => servers.map(t => `${t.name} ${t.state}`).join(",");

    Assert.areEqual("docs Configured,notes Configured", listed(await adapter.listOwnMcpServers(provider)));
    Assert.areEqual("linear Configured", listed(await adapter.listOwnMcpServers(null)));
    Assert.areEqual("", listed(await adapter.listOwnMcpServers(host.createProvider("acc-2", "missing"))));
    writeFileSync(join(provider.profileDir, ".claude.json"), JSON.stringify({ theme: "dark" }));
    Assert.areEqual("", listed(await adapter.listOwnMcpServers(provider)));
  }

  @TestMethod
  public tellsWhichModelNamesAnUpdateCanMoveAndThatAModelServersNeverDo(): void {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const served = Provider.fromJson({ ...provider.toJson(), serverAddress: "http://127.0.0.1:11434" });

    const answers = ["opus", "opus[1m]", "default", "claude-opus-5-5", "claude-opus-5-5[1m]"].map(t => adapter.isMovingModel(provider, t));

    Assert.areEqual("true,true,false,false,false false", `${answers.join()} ${adapter.isMovingModel(served, "opus")}`);
  }

  @TestMethod
  public compactsItsOwnSessionOnlyInAWindowItsAutoCompactWindowTakes(): void {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();

    const answers = [99_999, 100_000, 1_000_000].map(t => adapter.compactsOwnSessionAt(t));

    Assert.areEqual("false,true,true", answers.join(","));
  }

  @TestMethod
  public async readsASessionsCompactionSummaryFromTheProvidersProfileOrTheDefaultOne(): Promise<void> {
    using host = new ClaudeTestHost();
    const provider = host.createProvider();
    const native = host.directory.resolve("native");
    const write = (folder: string, text: string): void => {
      mkdirSync(join(folder, "projects", "D--work"), { recursive: true });
      writeFileSync(join(folder, "projects", "D--work", "s-1.jsonl"), JSON.stringify({ type: "user", isCompactSummary: true, message: { role: "user", content: text } }));
    };
    write(provider.profileDir, "Profile summary");
    write(native, "Default summary");
    const adapter = host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: native });

    const read = [await adapter.readCompaction(provider, "s-1"), await adapter.readCompaction(null, "s-1")];

    Assert.areEqual("Profile summary|Default summary", read.join("|"));
  }

  @TestMethod
  public async carriesASessionsFileIntoTheOtherAccountsProfileReplacingAnEarlierCopy(): Promise<void> {
    using host = new ClaudeTestHost();
    const from = host.createProvider("acc-1", "work");
    const to = host.createProvider("acc-2", "spare");
    const file = join("projects", "D--work", "s-1.jsonl");
    mkdirSync(join(from.profileDir, "projects", "D--work"), { recursive: true });
    writeFileSync(join(from.profileDir, file), "{\"type\":\"user\"}\n{\"type\":\"assistant\"}\n");
    mkdirSync(join(to.profileDir, "projects", "D--work"), { recursive: true });
    writeFileSync(join(to.profileDir, file), "{\"type\":\"user\"}\n");
    const adapter = host.createAdapter();

    const carried = await adapter.carrySession(from, to, "s-1");

    Assert.areEqual(SessionCarry.Carried, carried);
    Assert.areEqual(readFileSync(join(from.profileDir, file), "utf8"), readFileSync(join(to.profileDir, file), "utf8"));
  }

  @TestMethod
  public async knowsWhetherASessionsFileIsStillInTheAccountsFolder(): Promise<void> {
    using host = new ClaudeTestHost();
    const provider = host.createProvider("acc-1", "work");
    mkdirSync(join(provider.profileDir, "projects", "D--work"), { recursive: true });
    writeFileSync(join(provider.profileDir, "projects", "D--work", "s-1.jsonl"), "{}\n");
    const adapter = host.createAdapter();

    Assert.areEqual("true,false", [await adapter.hasSessionAsync(provider, "s-1"), await adapter.hasSessionAsync(provider, "s-2")].join(","));
  }

  @TestMethod
  public async findsASessionOfTheUsualFolderWithoutAProvider(): Promise<void> {
    using host = new ClaudeTestHost();
    mkdirSync(host.directory.resolve(".claude/projects/D--work"), { recursive: true });
    writeFileSync(host.directory.resolve(".claude/projects/D--work/s-1.jsonl"), "{}\n");
    const adapter = host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: undefined }, undefined, undefined, host.directory.path);

    Assert.areEqual("true,false", [await adapter.hasSessionAsync(null, "s-1"), await adapter.hasSessionAsync(null, "s-2")].join(","));
  }

  @TestMethod
  public async carriesNoCompactedSessionUntilClaudesCheckOfOnePasses(): Promise<void> {
    using host = new ClaudeTestHost();
    const from = host.createProvider("acc-1", "work");
    const to = host.createProvider("acc-2", "spare");
    mkdirSync(join(from.profileDir, "projects", "D--work"), { recursive: true });
    writeFileSync(join(from.profileDir, "projects", "D--work", "s-1.jsonl"), "{\"type\":\"user\",\"isCompactSummary\":true}\n{\"type\":\"assistant\"}\n");
    const adapter = host.createAdapter();

    const carried = await adapter.carrySession(from, to, "s-1");

    Assert.areEqual(SessionCarry.Refused, carried);
    Assert.areEqual(false, existsSync(join(to.profileDir, "projects")));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async carriesNoSessionWhoseFileIsMissingAndLogsAProfileItCantRead(hasProjects: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const from = host.createProvider("acc-1", "work");
    const to = host.createProvider("acc-2", "spare");
    if (hasProjects)
      mkdirSync(join(from.profileDir, "projects", "D--work"), { recursive: true });
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);

    const carried = await adapter.carrySession(from, to, "s-1");

    Assert.areEqual(SessionCarry.Unread, carried);
    Assert.areEqual(false, existsSync(join(to.profileDir, "projects")));
    Assert.areEqual(hasProjects ? 0 : 1, log.lines.filter(t => t.startsWith(Resources.formatSessionNotCarried("Claude Code", "s-1", ""))).length);
  }

  @TestMethod
  public async closesAnIdleChatOnTheSessionBeforeCarryingItSoAMoveBackOpensTheCopy(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const from = host.createProvider("acc-1", "work");
    const to = host.createProvider("acc-2", "spare");
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1", "none", null, []),
      new StampedStep(SdkMessages.success("s-1", "Done")),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    let carried: SessionCarry | null = null;
    let closes = -1;
    try {
      await adapter.runTurn(host.createRequest("Start", from), new RecordingTurnListener(), new AbortController().signal);
      mkdirSync(join(from.profileDir, "projects", "D--work"), { recursive: true });
      writeFileSync(join(from.profileDir, "projects", "D--work", "s-1.jsonl"), "{\"type\":\"user\"}\n");
      const open = query.closeCount;
      carried = await adapter.carrySession(from, to, "s-1");
      closes = query.closeCount - open;
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(SessionCarry.Carried, carried);
    Assert.areEqual(1, closes);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async carriesNoSessionWhoseChatAwaitsOrRunsAWakeTurnAfterItsTaskEnded(waking: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const t = host.timings;
    const adapter = host.createAdapter(host.environment, host.command, new ProviderTimings(t.versionTimeout, t.signInCheckTimeout, t.initializeTimeout,
      t.requestTimeout, t.interruptTimeout, t.interruptGrace, t.stopGrace, t.killWait, t.abortGrace, t.streamInterval, t.resumeRetryDelay, 60_000));
    const to = host.createProvider("acc-2", "spare");
    const wake = new GateStep();
    const reply = new GateStep();
    host.factory.next = new FakeClaudeQuery([
      SdkMessages.init("s-9", "none", null, []),
      SdkMessages.taskStarted("s-9", "tests", undefined, true, "npm test"),
      SdkMessages.success("s-9", "Started"),
      SdkMessages.taskNotification("s-9", "tests", "completed", host.directory.resolve("missing.output")),
      wake,
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("The tests passed")], "claude-opus-5"),
      reply,
      SdkMessages.success("s-9", "Done"),
      new WaitForCloseStep()
    ]);
    const first = new RecordingTurnListener();
    const woken = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const following = first.wakeTurn.follow(woken, new AbortController().signal);
    let carried: SessionCarry | null = null;
    try {
      await adapter.runTurn(host.createRequest("Test"), first, new AbortController().signal);
      await Wait.until(() => first.taskEnds.length === 1, "The first listener did not see a task end.");
      if (waking) {
        wake.open();
        await Wait.until(() => woken.texts.length === 1, "The wake turn did not start.");
      }
      carried = await adapter.carrySession(null, to, "s-9");
      wake.open();
      reply.open();
      await following;
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(SessionCarry.Held, carried);
    Assert.areEqual(false, existsSync(join(to.profileDir, "projects")));
  }

  @TestMethod
  public async carriesNoSessionWhileItsChatStillRunsATask(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const to = host.createProvider("acc-2", "spare");
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-1", "none", null, []),
      SdkMessages.taskStarted("s-1", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-1", "Started")),
      new WaitForCloseStep()
    ]);
    let carried: SessionCarry | null = null;
    try {
      await adapter.runTurn(host.createRequest("Start"), new RecordingTurnListener(), new AbortController().signal);
      carried = await adapter.carrySession(null, to, "s-1");
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(SessionCarry.Held, carried);
    Assert.areEqual(false, existsSync(join(to.profileDir, "projects")));
  }

  @TestMethod
  public async listsTheDefaultProfilesServersFromTheHomeFolderWhenItsVariableIsUnsetOrBlank(): Promise<void> {
    using host = new ClaudeTestHost();
    const home = host.directory.resolve("home");
    mkdirSync(home, { recursive: true });
    writeFileSync(join(home, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "docs" }, teamrun: {} } }));
    const read = async (environment: NodeJS.ProcessEnv): Promise<string> =>
      (await host.createAdapter(environment, host.command, host.timings, home).listOwnMcpServers(null)).map(t => t.name).join(",");

    Assert.areEqual("docs", await read({ ...host.environment, CLAUDE_CONFIG_DIR: undefined }));
    Assert.areEqual("docs", await read({ ...host.environment, CLAUDE_CONFIG_DIR: " " }));
    Assert.areEqual("", await read({ ...host.environment, CLAUDE_CONFIG_DIR: host.directory.resolve("named") }));
    Assert.areEqual(join(home, ".claude"), host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: undefined }, host.command, host.timings, home).descriptor.profile?.usualFolder);
  }

  @TestMethod
  public async failsItsListNamingTheFileWhenItsConfigurationCantBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    const provider = host.createProvider();
    const file = join(provider.profileDir, ".claude.json");
    const adapter = host.createAdapter();
    mkdirSync(provider.profileDir, { recursive: true });

    writeFileSync(file, "{ not json");
    const malformed = await Assert.throwsAsync(() => adapter.listOwnMcpServers(provider), Error);
    writeFileSync(file, JSON.stringify({ mcpServers: ["docs"] }));
    const notAnObject = await Assert.throwsAsync(() => adapter.listOwnMcpServers(provider), Error);
    const folder = host.createProvider("acc-2", "folder");
    mkdirSync(join(folder.profileDir, ".claude.json"), { recursive: true });
    const unreadable = await Assert.throwsAsync(() => adapter.listOwnMcpServers(folder), Error);
    writeFileSync(file, JSON.stringify({ mcpServers: { docs: {} } }).padEnd(Resources.maximumConfigurationBytes, " "));
    const atTheCap = await adapter.listOwnMcpServers(provider);
    truncateSync(file, Resources.maximumConfigurationBytes + 1);
    const tooLarge = await Assert.throwsAsync(() => adapter.listOwnMcpServers(provider), Error);

    Assert.areEqual(Resources.formatOwnMcpConfigUnreadable(file), malformed.message);
    Assert.areEqual(malformed.message, notAnObject.message);
    Assert.areEqual(Resources.formatOwnMcpConfigUnreadable(join(folder.profileDir, ".claude.json")), unreadable.message);
    Assert.areEqual("docs", atTheCap.map(t => t.name).join(","));
    Assert.areEqual(Resources.formatOwnMcpConfigTooLarge(file), tooLarge.message);
  }

  @TestMethod
  public async signsOutWithClaudesOwnLogoutForTheProvidersProfileAndSaysWhyWhenItFails(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const refused = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CLAUDE_LOGOUT: "fail" });
    const silent = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CLAUDE_LOGOUT: "silent" });
    const hanging = new ClaudeAdapter(host.command, { ...host.environment, TEAMRUN_FAKE_CLAUDE_HANG: "1" }, "0.0.1-test",
      host.factory, host.runner, host.versionReader, new ProviderTimings(5000, 100, 1, 1, 1, 1, 1, 1, 1, 1, 20));
    const missing = host.createAdapter(host.environment, null);
    const provider = host.createProvider("acc-1", "claude-profile");

    await adapter.signOut(provider);
    const started = host.starter.started.at(-1);
    const profile = host.starter.environments.at(-1)?.["CLAUDE_CONFIG_DIR"];
    const failures = await Promise.all([refused, silent, hanging, missing].map(t => t.signOut(provider).then(() => "resolved",
      (error: unknown) => error instanceof Error ? error.message : "not an Error")));

    Assert.areEqual("auth logout", started?.arguments.slice(-2).join(" "));
    Assert.areEqual("claude acc-1", `${started?.origin?.kind} ${started?.origin?.providerId}`);
    Assert.areEqual(host.directory.resolve("claude-profile"), profile);
    Assert.areEqual(JSON.stringify(["Claude Code didn't sign out: Not signed in to this profile.", "Claude Code didn't sign out.",
      "Claude Code didn't finish signing out within 0.1 s.", Resources.claudeNotFound]), JSON.stringify(failures));
  }

  @TestMethod
  public async checksSignInWithACleanedEnvironment(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter({
      ...host.environment, TEAMRUN_FAKE_CLAUDE_OUTPUT: "env", ANTHROPIC_API_KEY: "secret", CLAUDE_CODE_USE_BEDROCK: "routed"
    });
    const missing = host.createAdapter(host.environment, null);
    const unspawnable = host.createAdapter(host.environment, new ProcessCommand("teamrun-no-such-executable", []));
    const hanging = new ClaudeAdapter(host.command, { ...host.environment, TEAMRUN_FAKE_CLAUDE_HANG: "1" }, "0.0.1-test",
      host.factory, host.runner, host.versionReader, new ProviderTimings(5000, 100, 1, 1, 1, 1, 1, 1, 1, 1, 20));
    const provider = host.createProvider("acc-1", "claude-profile");

    const signedIn = await adapter.checkSignIn(provider);
    const notFound = await missing.checkSignIn(provider);
    const failed = await unspawnable.checkSignIn(provider);
    const timedOut = await hanging.checkSignIn(provider);

    Assert.areEqual(AuthStatus.LoggedIn, signedIn.authStatus);
    Assert.areEqual(host.directory.resolve("claude-profile"), signedIn.identity?.email);
    Assert.areEqual("no-key", signedIn.identity?.organization);
    Assert.areEqual("teamrun/0.0.1-test", signedIn.identity?.plan);
    Assert.areEqual("routed", signedIn.identity?.authMethod);
    Assert.areEqual("9.9.9", signedIn.harnessVersion);
    Assert.isTrue(existsSync(host.directory.resolve("claude-profile")));
    Assert.areEqual(AuthStatus.Error, notFound.authStatus);
    Assert.isTrue(notFound.error?.includes("Claude Code executable was not found") ?? false);
    Assert.areEqual(AuthStatus.Error, failed.authStatus);
    Assert.isNull(failed.harnessVersion);
    Assert.isTrue(failed.error?.includes("ENOENT") ?? false);
    Assert.areEqual(AuthStatus.Error, timedOut.authStatus);
    Assert.areEqual("Unexpected output from the sign-in check: ", timedOut.error);
  }

  @TestMethod
  public async namesNoConfigFolderToClaudeCodeForAProviderInItsUsualFolderAndItsOwnToAnyOther(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CLAUDE_OUTPUT: "env", CLAUDE_CONFIG_DIR: undefined }, host.command, host.timings,
      host.directory.resolve("home"));
    const usual = host.createProvider("acc-1", join("home", ".claude"));
    const own = host.createProvider("acc-2", "claude-profile");
    const turnFolder = async (provider: Provider, session: string): Promise<string | undefined> => {
      host.factory.next = new FakeClaudeQuery([SdkMessages.init(session, "none", null, []), SdkMessages.success(session, "ok")]);
      await adapter.runTurn(host.createRequest("Hi", provider), new RecordingTurnListener(), new AbortController().signal);
      return host.factory.lastOptions?.env?.["CLAUDE_CONFIG_DIR"];
    };
    const signOutFolder = async (provider: Provider): Promise<string | undefined> => {
      await adapter.signOut(provider);
      return host.starter.environments.at(-1)?.["CLAUDE_CONFIG_DIR"];
    };
    const listFolder = async (provider: Provider): Promise<string | undefined> => {
      await adapter.listModels(provider);
      return host.factory.lastOptions?.env?.["CLAUDE_CONFIG_DIR"];
    };
    const usageFolder = async (provider: Provider): Promise<string | undefined> => {
      await adapter.readPlanUsage(provider);
      return host.factory.lastOptions?.env?.["CLAUDE_CONFIG_DIR"];
    };

    const checked = [(await adapter.checkSignIn(usual)).identity?.email, (await adapter.checkSignIn(own)).identity?.email];
    const turns = [await turnFolder(usual, "s-1"), await turnFolder(own, "s-2")];
    const lists = [await listFolder(usual), await listFolder(own)];
    const usages = [await usageFolder(usual), await usageFolder(own)];
    const signOuts = [await signOutFolder(usual), await signOutFolder(own)];

    Assert.areEqual(JSON.stringify(["unset", host.directory.resolve("claude-profile")]), JSON.stringify(checked));
    Assert.isUndefined(turns[0]);
    Assert.areEqual(host.directory.resolve("claude-profile"), turns[1]);
    Assert.isUndefined(lists[0]);
    Assert.areEqual(host.directory.resolve("claude-profile"), lists[1]);
    Assert.isUndefined(usages[0]);
    Assert.areEqual(host.directory.resolve("claude-profile"), usages[1]);
    Assert.isUndefined(signOuts[0]);
    Assert.areEqual(host.directory.resolve("claude-profile"), signOuts[1]);
  }

  @TestMethod
  public async makesTheFolderThePassedOnEnvironmentNamesItsProfilesUsualAndPersonFolderOnceItsDescriptorIsRefreshed(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter({ ...host.environment, CLAUDE_CONFIG_DIR: undefined }, host.command, host.timings, host.directory.resolve("home"));
    host.starter.current = { CLAUDE_CONFIG_DIR: host.directory.resolve("claude-work") };
    const folders = [host.directory.resolve(join("home", ".claude")), host.directory.resolve("claude-work")];
    const terminalVariables = (): readonly (string | null)[] => folders.map(t => adapter.descriptor.profile?.personFolders.includes(t) === true ? null : t);

    const before = [adapter.descriptor.profile?.usualFolder, terminalVariables()];
    await adapter.refreshDescriptorAsync();
    const after = [adapter.descriptor.profile?.usualFolder, terminalVariables()];

    Assert.areEqual(JSON.stringify([folders[0], [null, folders[1]]]), JSON.stringify(before));
    Assert.areEqual(JSON.stringify([folders[1], [folders[0], null]]), JSON.stringify(after));
    Assert.areEqual(JSON.stringify([folders[1]]), JSON.stringify(adapter.descriptor.profile?.personFolders));
  }

  @TestMethod
  public async takesClaudeCodesUsualFolderFromTheEnvironmentItPassesOnNotTeamRunsOwn(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CLAUDE_OUTPUT: "env", CLAUDE_CONFIG_DIR: undefined }, host.command, host.timings,
      host.directory.resolve("home"));
    host.starter.current = { CLAUDE_CONFIG_DIR: host.directory.resolve("claude-work") };
    const home = host.createProvider("acc-1", join("home", ".claude"));
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "ok")]);

    const checked = (await adapter.checkSignIn(home)).identity?.email;
    await adapter.runTurn(host.createRequest("Hi", home), new RecordingTurnListener(), new AbortController().signal);
    const turn = host.factory.lastOptions?.env?.["CLAUDE_CONFIG_DIR"];
    await adapter.listModels(home);
    const list = host.factory.lastOptions?.env?.["CLAUDE_CONFIG_DIR"];
    await adapter.signOut(home);
    const signOut = host.starter.environments.at(-1)?.["CLAUDE_CONFIG_DIR"];

    const folder = host.directory.resolve(join("home", ".claude"));
    Assert.areEqual(JSON.stringify([folder, folder, folder, folder]), JSON.stringify([checked, turn, list, signOut]));
  }

  @TestMethod
  public async checksAFoundFolderWithNonessentialTrafficOffWhichOpenedNoConnectionWhereWithoutItAuthStatusOpenedOneAndShowsOnlySignedInOrOut(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CLAUDE_OUTPUT: "traffic" });
    const provider = host.createProvider("acc-1", "claude-profile");

    const found = await adapter.checkFoundSignIn(provider);
    const added = await adapter.checkSignIn(provider);

    Assert.areEqual(`${AuthStatus.LoggedIn} null 9.9.9`, `${found.authStatus} ${found.identity?.email ?? null} ${found.harnessVersion}`);
    Assert.areEqual(AuthStatus.LoggedOut, added.authStatus);
  }

  @TestMethod
  public async passesThePersonsOwnClaudeSettingsToAChatTurnButNotToATitleSession(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter({ ...host.environment, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", CLAUDE_CODE_MAX_OUTPUT_TOKENS: "9000",
      CLAUDE_CODE_OAUTH_TOKEN: "secret" });
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    await adapter.runTurn(host.createRequest("Remember tabs", host.createProvider()), new RecordingTurnListener(), new AbortController().signal);
    const chat = host.factory.lastOptions?.env;
    await adapter.shutdown();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-title", "none", null, []), SdkMessages.success("s-title", "The title")]);
    const request = host.createRequest("Name this chat");

    await TitleTurn.ask(adapter, new TurnRequest(null, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false, null, [], null,
      () => false, SharedMcpValues.none, null, true), new AbortController().signal);
    const title = host.factory.lastOptions?.env;
    await adapter.shutdown();

    Assert.areEqual("1|9000|none", [chat?.["CLAUDE_CODE_DISABLE_AUTO_MEMORY"], chat?.["CLAUDE_CODE_MAX_OUTPUT_TOKENS"], chat?.["CLAUDE_CODE_OAUTH_TOKEN"] ?? "none"].join("|"));
    Assert.areEqual("none|none", [title?.["CLAUDE_CODE_MAX_OUTPUT_TOKENS"] ?? "none", title?.["CLAUDE_CODE_OAUTH_TOKEN"] ?? "none"].join("|"));
  }

  @TestMethod
  public async revokesTheKeyGrantWhenClaudeCodeCannotStartForAControlRequestOrATurn(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keyFolder = data.resolve("keys", "claude");
    const environment = { ...host.environment, TEAMRUN_FAKE_CLAUDE_VERSION: "2.0.0 (Claude Code)" };
    const adapter = new ClaudeAdapter(host.command, environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, undefined, host.idleTimer, new FixedApiKeys(), keyFolder, process.platform);
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    host.factory.startError = new Error("Claude Code didn't start.");

    const listing = await adapter.listModels(keyed).then(() => "listed", (error: unknown) => error instanceof Error ? error.message : String(error));
    const listingHelper = ClaudeAdapterTests.keyHelperOf(host.factory.lastOptions);
    const afterListing = await KeyCommandRun.runAsync(listingHelper);
    const turn = await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal)
      .then(t => t.error ?? "no error", (error: unknown) => error instanceof Error ? error.message : String(error));
    const turnHelper = ClaudeAdapterTests.keyHelperOf(host.factory.lastOptions);
    const afterTurn = await KeyCommandRun.runAsync(turnHelper);

    Assert.areEqual("Claude Code didn't start.", listing);
    Assert.isTrue(turn.includes("Claude Code didn't start."));
    Assert.areEqual(2, host.factory.optionsList.length);
    Assert.isTrue(listingHelper.includes("print-api-key.js") && turnHelper.includes("print-api-key.js"));
    Assert.areNotEqual(listingHelper, turnHelper);
    Assert.areEqual(JSON.stringify(["1|", "1|"]), JSON.stringify([afterListing, afterTurn]));
    Assert.areEqual(0, readdirSync(keyFolder).length);
    Assert.areEqual(0, adapter.activeRunCount);
  }

  @TestMethod
  public async givesTheChosenKeyOnlyThroughItsProcessesKeyHelperAndNeverInTheEnvironmentArgumentsOrTheLog(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keyFolder = data.resolve("keys", "claude");
    const log = new RecordingLog();
    const environment = { ...host.environment, TEAMRUN_FAKE_CLAUDE_OUTPUT: "env", TEAMRUN_FAKE_CLAUDE_VERSION: "2.0.0 (Claude Code)" };
    const timings = new ProviderTimings(5000, Resources.signInCheckTimeout, 5000, 5000, 1000, 300, 500, 500, 200, 1, 20, 50, 40);
    const adapter = new ClaudeAdapter(host.command, environment, "0.0.1-test", host.factory, host.runner, host.versionReader, timings, host.timer,
      undefined, undefined, undefined, log, host.idleTimer, new FixedApiKeys(), keyFolder, process.platform);
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const other = host.createProvider("acc-2", "other");

    const keyedCheck = await adapter.checkSignIn(keyed);
    const otherCheck = await adapter.checkSignIn(other);
    await adapter.signOut(keyed);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", "high", []), SdkMessages.success("s-1", "done")]);
    await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal);
    const keyedTurn = host.factory.lastOptions;
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-2", "none", "high", []), SdkMessages.success("s-2", "done")]);
    await adapter.runTurn(host.createRequest("Hi", other), new RecordingTurnListener(), new AbortController().signal);
    const otherTurn = host.factory.lastOptions;
    await adapter.listModels(keyed);
    const listingHelper = ClaudeAdapterTests.keyHelperOf(host.factory.lastOptions);
    await adapter.listModels(other);
    const otherListing = host.factory.lastOptions?.settings;
    const afterListing = await KeyCommandRun.runAsync(listingHelper);
    const helper = ClaudeAdapterTests.keyHelperOf(keyedTurn);
    await adapter.shutdown();
    const afterClose = await KeyCommandRun.runAsync(helper);

    const value = FixedApiKeys.value;
    Assert.areEqual(JSON.stringify([Resources.hiddenProcessSecret, null]), JSON.stringify([keyedCheck.identity?.organization, keyedCheck.error]));
    Assert.areEqual("no-key", otherCheck.identity?.organization);
    Assert.isTrue(helper.includes("print-api-key.js"));
    Assert.isTrue(helper.includes(keyFolder) && listingHelper.includes(keyFolder));
    Assert.areEqual("1|", afterClose);
    Assert.isFalse(JSON.stringify(otherTurn?.settings).includes("apiKeyHelper"));
    Assert.isTrue(listingHelper.includes("print-api-key.js"));
    Assert.areEqual("1|", afterListing);
    Assert.isUndefined(otherListing);
    Assert.isFalse(JSON.stringify(host.starter.environments).includes(value));
    Assert.isFalse(JSON.stringify([keyedTurn?.env, otherTurn?.env]).includes(value));
    Assert.isFalse(JSON.stringify(host.starter.started.map(t => [t.executable, ...t.arguments])).includes(value));
    Assert.isFalse(JSON.stringify([keyedTurn?.settings, keyedTurn?.extraArgs, keyedTurn?.executableArgs, keyedTurn?.pathToClaudeCodeExecutable])
      .includes(value));
    Assert.isFalse(log.lines.some(t => t.includes(value)));
  }

  @TestMethod
  public async handsTheChosenKeyToClaudeCodeOnDescriptorThreeOutsideWindowsAndNeverInItsArgumentsSettingsOrTheLog(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keyFolder = data.resolve("keys", "claude");
    const log = new RecordingLog();
    const environment = { ...host.environment, TEAMRUN_FAKE_CLAUDE_OUTPUT: "env" };
    const timings = new ProviderTimings(5000, Resources.signInCheckTimeout, 5000, 5000, 1000, 300, 500, 500, 200, 1, 20, 50, 40);
    const adapter = new ClaudeAdapter(host.command, environment, "0.0.1-test", host.factory, host.runner, host.versionReader, timings, host.timer,
      undefined, undefined, undefined, log, host.idleTimer, new FixedApiKeys(), keyFolder, "linux");
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const other = host.createProvider("acc-2", "other");

    const keyedCheck = await adapter.checkSignIn(keyed);
    const otherCheck = await adapter.checkSignIn(other);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", "high", []), SdkMessages.success("s-1", "done")]);
    await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal);
    const keyedTurn = host.factory.lastOptions;
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-2", "none", "high", []), SdkMessages.success("s-2", "done")]);
    await adapter.runTurn(host.createRequest("Hi", other), new RecordingTurnListener(), new AbortController().signal);
    const otherTurn = host.factory.lastOptions;
    await adapter.listModels(keyed);
    const keyedListing = host.factory.lastOptions;
    await adapter.shutdown();

    const value = FixedApiKeys.value;
    const secrets = host.factory.delivered.map(t => Object.isNull(t) ? "none" : t);
    Assert.areEqual(JSON.stringify([Resources.hiddenProcessSecret, null]), JSON.stringify([keyedCheck.identity?.organization, keyedCheck.error]));
    Assert.areEqual("no-key", otherCheck.identity?.organization);
    Assert.areEqual(JSON.stringify([value, "none", value]), JSON.stringify(secrets));
    Assert.areEqual("3|none|3", [keyedTurn?.env?.["CLAUDE_CODE_API_KEY_FILE_DESCRIPTOR"], otherTurn?.env?.["CLAUDE_CODE_API_KEY_FILE_DESCRIPTOR"] ?? "none",
      keyedListing?.env?.["CLAUDE_CODE_API_KEY_FILE_DESCRIPTOR"]].join("|"));
    Assert.isFalse(JSON.stringify([keyedTurn?.settings, keyedListing?.settings, otherTurn?.settings]).includes("apiKeyHelper"));
    Assert.areEqual("https://api.anthropic.com|https://api.anthropic.com", [keyedListing?.settings, keyedTurn?.settings]
      .map(t => Object.isUndefined(t) || Object.isString(t) ? "none" : String(t.env?.["ANTHROPIC_BASE_URL"])).join("|"));
    Assert.isFalse(JSON.stringify(otherTurn?.settings).includes("ANTHROPIC_BASE_URL"));
    Assert.isFalse(existsSync(keyFolder));
    Assert.isFalse(JSON.stringify(host.starter.environments).includes(value));
    Assert.isFalse(JSON.stringify([keyedTurn?.env, otherTurn?.env, keyedListing?.env]).includes(value));
    Assert.isFalse(JSON.stringify(host.starter.started.map(t => [t.executable, ...t.arguments])).includes(value));
    Assert.isFalse(JSON.stringify(host.starter.started).includes(value));
    Assert.isFalse(log.lines.some(t => t.includes(value)));
  }

  @TestMethod
  public async startsNothingWhenTheAdapterShutsDownWhileTheKeyIsRead(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keys = new FixedApiKeys();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, keys, data.resolve("keys", "claude"), "linux");
    keys.beforeRead = async () => adapter.shutdown();
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");

    const turn = await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal)
      .then(t => t.error ?? "no error", (error: unknown) => error instanceof Error ? error.message : String(error));
    const listing = await adapter.listModels(keyed).then(() => "listed", (error: unknown) => error instanceof Error ? error.message : String(error));

    Assert.areNotEqual("no error", turn);
    Assert.areNotEqual("listed", listing);
    Assert.areEqual(0, host.factory.optionsList.length);
    Assert.areEqual(0, adapter.activeRunCount);
  }

  @TestMethod
  public async leavesWhatClaudeCodeWritesToItsErrorOutputOutOfAKeyedFailureEvenWhenTheKeySpansTheTailsEdge(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "linux");
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const value = FixedApiKeys.value;
    const failing = new FakeClaudeQuery([new FailureStep(new Error(`Claude Code said ${value}`))]);
    failing.stderrLines.push(`The key ${value.slice(0, 9)}`, `${value.slice(9)} was refused.`, ...Array.from({ length: 49 }, (_, at) => `line ${at}\n`));
    host.factory.next = failing;

    const turn = await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal)
      .then(t => t.error ?? "no error", (error: unknown) => error instanceof Error ? error.message : String(error));
    await adapter.shutdown();

    Assert.isFalse(turn.includes(value.slice(9)), turn);
    Assert.isFalse(turn.includes(Resources.stderrHeading), turn);
    Assert.isTrue(turn.includes(`Claude Code said ${Resources.hiddenProcessSecret}`), turn);
  }

  @TestMethod
  public async readsClaudeCodesVersionOnceForAKeyedProgramWithAStampAndForEachKeyedStartOfOneWithout(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const stamped = new StampedVersionReader();
    const unstamped = new StampedVersionReader();
    unstamped.stamp = null;
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");

    const reads: number[] = [];
    for (const reader of [stamped, unstamped]) {
      const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, reader, host.timings, host.timer,
        undefined, undefined, undefined, null, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "linux");
      for (const id of ["s-1", "s-2"]) {
        host.factory.next = new FakeClaudeQuery([SdkMessages.init(id, "none", "high", []), SdkMessages.success(id, "done")]);
        await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal);
      }
      await adapter.shutdown();
      reads.push(reader.reads);
    }

    Assert.areEqual("1|2", reads.join("|"));
  }

  @TestMethod
  public async hidesTheKeyInAStructuredFailureAndInSignInOutputThatCrossesTheSummaryEnd(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const environment = { ...host.environment, TEAMRUN_FAKE_CLAUDE_OUTPUT: "key-at-summary-end" };
    const adapter = new ClaudeAdapter(host.command, environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "linux");
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const value = FixedApiKeys.value;

    const check = await adapter.checkSignIn(keyed);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", "high", []), SdkMessages.failure("s-1", "error_during_execution",
      [`The key ${value} was refused.`])]);
    const failed = await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(AuthStatus.Error, check.authStatus);
    Assert.isTrue(String(check.error).includes(`${"x".repeat(495)}[secr`), String(check.error));
    Assert.isFalse(String(check.error).includes(`x${value.slice(0, 5)}`), String(check.error));
    Assert.areEqual(TurnOutcome.Failed, failed.outcome);
    Assert.isTrue(String(failed.error).includes(`The key ${Resources.hiddenProcessSecret} was refused.`), String(failed.error));
    Assert.isFalse(String(failed.error).includes(value));
  }

  @TestMethod
  public async hidesTheKeyInAKeyedModelListingThatFailsOrCannotStart(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "linux");
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const value = FixedApiKeys.value;
    const rejecting = new FakeClaudeQuery([]);
    rejecting.modelsFailure = new Error(`The models of ${value} are unavailable.`);
    host.factory.next = rejecting;

    const rejected = await Assert.throwsAsync(() => adapter.listModels(keyed), ProviderRefusedException);
    host.factory.startError = new Error(`Claude Code could not start with ${value}.`);
    const unstarted = await Assert.throwsAsync(() => adapter.listModels(keyed), ProviderRefusedException);
    host.factory.startError = null;
    await adapter.shutdown();

    Assert.areEqual(`The models of ${Resources.hiddenProcessSecret} are unavailable.`, rejected.message);
    Assert.areEqual(`Claude Code could not start with ${Resources.hiddenProcessSecret}.`, unstarted.message);
  }

  @TestMethod
  public async hidesTheKeyInTheLogOfClaudesServerSetupAndStatusFailuresOnAKeyedTurn(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const log = new RecordingLog();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, log, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "linux");
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const value = FixedApiKeys.value;
    const shared = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    shared.serversErrors = { docs: `refused ${value}` };
    shared.serverStatusFailure = new Error(`status of ${value} closed`);
    host.factory.next = shared;
    const request = host.createRequest("Search", keyed);
    await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {},
      false, null, ClaudeAdapterTests.sharedServers()), new RecordingTurnListener(), new AbortController().signal);
    const own = new FakeClaudeQuery([SdkMessages.init("s-2", "none", null, []), SdkMessages.success("s-2", "done")]);
    own.serverStatusFailure = new Error(`own status of ${value} closed`);
    host.factory.next = own;
    await adapter.runTurn(new TurnRequest(keyed.withOwnMcpServers(true), host.directory.path, "Hi", new RequestedSettings("claude", null, null), null, [], null,
      null, { [ProtocolResources.senderTokenVariable]: "sender-1" }), new RecordingTurnListener(), new AbortController().signal);
    const failing = new FakeClaudeQuery([SdkMessages.init("s-3", "none", null, []), SdkMessages.success("s-3", "done")]);
    failing.serversFailure = new Error(`servers of ${value} not set`);
    host.factory.next = failing;
    const failed = await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null,
      {}, false, null, ClaudeAdapterTests.sharedServers()), new RecordingTurnListener(), new AbortController().signal)
      .then(t => String(t.error), (error: unknown) => error instanceof Error ? error.message : String(error));
    await adapter.shutdown();

    Assert.isTrue(log.lines.some(t => t.includes(`refused ${Resources.hiddenProcessSecret}`)), JSON.stringify(log.lines));
    Assert.isTrue(log.lines.some(t => t.includes(`own status of ${Resources.hiddenProcessSecret} closed`)), JSON.stringify(log.lines));
    Assert.isFalse([...log.lines, failed].some(t => t.includes(value)), JSON.stringify([...log.lines, failed]));
  }

  @TestMethod
  public async hidesTheKeyInAStructuredFailureOfABackgroundWakeOnAKeyedChat(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "linux");
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const value = FixedApiKeys.value;
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-w", "none", null, []),
      SdkMessages.taskStarted("s-w", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-w", "Started")),
      SdkMessages.taskNotification("s-w", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.failure("s-w", "error_during_execution", [`The key ${value} was refused.`]),
      new WaitForCloseStep()
    ]);
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const woken = first.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Start", keyed), first, new AbortController().signal);
      const wake = await woken;

      Assert.areEqual(TurnOutcome.Failed, wake.outcome);
      Assert.isTrue(String(wake.error).includes(`The key ${Resources.hiddenProcessSecret} was refused.`), String(wake.error));
      Assert.isFalse(String(wake.error).includes(value));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async usesTheHelperWhenClaudeCodeIsReplacedWhileItsVersionOrKeyIsReadAndReportsNoVersionReadAcrossTheChange(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const reader = new StampedVersionReader();
    reader.versions = ["2.1.300 (Claude Code)", "2.1.300 (Claude Code)", "2.1.300 (Claude Code)", "2.1.300 (Claude Code)"];
    const keys = new FixedApiKeys();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, reader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, keys, data.resolve("keys", "claude"), "linux");
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const turn = async (id: string): Promise<void> => {
      host.factory.next = new FakeClaudeQuery([SdkMessages.init(id, "none", "high", []), SdkMessages.success(id, "done")]);
      await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal);
    };

    reader.onRead = () => {
      reader.stamp = "2";
    };
    await turn("s-1");
    reader.onRead = null;
    await turn("s-2");
    keys.beforeRead = async () => {
      reader.stamp = "3";
    };
    await turn("s-3");
    keys.beforeRead = null;
    reader.onRead = () => {
      reader.stamp = "4";
    };
    const check = await adapter.checkSignIn(keyed);
    reader.onRead = null;
    await turn("s-4");
    await adapter.shutdown();

    Assert.areEqual("helper,descriptor,helper,descriptor", host.factory.secrets.map(t => Object.isNull(t) ? "helper" : "descriptor").join(","));
    Assert.isNull(check.harnessVersion);
    Assert.isFalse(ClaudeKeyGate.readsDescriptor(check.harnessVersion));
    Assert.areEqual(4, reader.given);
  }

  @TestMethod
  public async reportsNoVersionForAnUnkeyedSignInCheckWhoseClaudeCodeIsReplacedWhileItsVersionIsRead(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const reader = new StampedVersionReader();
    reader.versions = ["2.1.300 (Claude Code)", "2.1.300 (Claude Code)"];
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, reader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "linux");
    const plain = host.createProvider("acc-1", "plain");

    const steady = await adapter.checkSignIn(plain);
    reader.onRead = () => {
      reader.stamp = "2";
    };
    const replaced = await adapter.checkSignIn(plain);
    reader.onRead = null;
    await adapter.shutdown();

    Assert.areEqual("2.1.300 (Claude Code)", steady.harnessVersion);
    Assert.isNull(replaced.harnessVersion);
    Assert.areEqual(steady.authStatus, replaced.authStatus);
  }

  @TestMethod
  public async hidesTheKeyInEveryNoteLogAndFailureOfAKeyedChatsStartModeSwitchesAndSender(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const log = new RecordingLog();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, log, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "linux");
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const value = FixedApiKeys.value;
    const request = (resume: string | null): TurnRequest => new TurnRequest(keyed, host.directory.path, "Go on",
      new RequestedSettings("claude", null, null, null, "acceptEdits", false), resume, [], null, null);
    const shown: string[] = [];
    const notesOf = (listener: RecordingTurnListener): readonly string[] => listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text);

    host.factory.startError = new Error(`Claude Code could not start with ${value}.`);
    shown.push(await adapter.runTurn(request(null), new RecordingTurnListener(), new AbortController().signal)
      .then(t => String(t.error), (error: unknown) => error instanceof ProviderRefusedException ? error.message : String(error)));
    host.factory.startError = null;
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-key", "none", null, []),
      SdkMessages.taskStarted("s-key", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-key", "Started")), new WaitForInputStep(), new StampedStep(SdkMessages.success("s-key", "Again")),
      new WaitForCloseStep()]);
    host.factory.next = warm;
    await adapter.runTurn(request(null), new RecordingTurnListener(), new AbortController().signal);
    warm.permissionModeFailures.set("plan", new Error(`plan refused for ${value}`));
    const unplanned = await adapter.plansFirst(["s-key"]);
    warm.permissionModeFailures.delete("plan");
    const planned = await adapter.plansFirst(["s-key"]);
    warm.permissionModeFailures.set("acceptEdits", new Error(`mode refused for ${value}`));
    const next = new RecordingTurnListener();
    await adapter.runTurn(request("s-key"), next, new AbortController().signal);
    const sender = new FakeClaudeQuery([SdkMessages.init("s-sender", "none", null, []), SdkMessages.success("s-sender", "done")]);
    sender.flagSettingsFailure = new Error(`settings refused ${value}`);
    host.factory.next = sender;
    const refused = new RecordingTurnListener();
    await adapter.runTurn(new TurnRequest(keyed.withOwnMcpServers(true), host.directory.path, "Hi", new RequestedSettings("claude", null, null), null, [], null,
      null, { [ProtocolResources.senderTokenVariable]: "sender-1" }), refused, new AbortController().signal);
    await adapter.shutdown();
    shown.push(...log.lines, ...notesOf(next), ...refused.texts);

    Assert.areEqual(`Claude Code could not start with ${Resources.hiddenProcessSecret}.`, shown[0]);
    Assert.isTrue(log.lines.some(t => t.includes(`plan refused for ${Resources.hiddenProcessSecret}`)), JSON.stringify(log.lines));
    Assert.areEqual("s-key|", `${unplanned.join(",")}|${planned.join(",")}`);
    Assert.areEqual(JSON.stringify([Resources.formatClaudePlanModeStayed(`mode refused for ${Resources.hiddenProcessSecret}`)]), JSON.stringify(notesOf(next)));
    Assert.isTrue(refused.texts.some(t => t.includes(`settings refused ${Resources.hiddenProcessSecret}`)), JSON.stringify(refused.texts));
    Assert.isFalse(shown.some(t => t.includes(value)), JSON.stringify(shown));
  }

  @TestMethod
  public async hidesTheKeyInEveryOutputAKeyedTurnCanProduce(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const log = new RecordingLog();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, log, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "linux");
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const value = FixedApiKeys.value;
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-every", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.thinking(`thinking ${value}`), SdkMessages.text(`says ${value}`),
        SdkMessages.toolUse("tu-bash", "Bash", { command: `echo ${value}`, description: `show ${value}` }),
        SdkMessages.toolUse("tu-agent", "Task", { description: `agent ${value}`, prompt: `look ${value}`, subagent_type: "general-purpose" })],
        "claude-opus-5"),
      new ToolAskStep("Bash", { command: `echo ${value}` }, "tu-bash"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text(`nested ${value}`)], "claude-opus-5", "tu-agent"),
      SdkMessages.user("33333333-3333-3333-3333-333333333333", [SdkMessages.toolResult("tu-bash", `failed ${value}`, true),
        SdkMessages.toolResult("tu-agent", `agent failed ${value}`, true)]),
      SdkMessages.taskStarted("s-every", "task-1", undefined, true, `serve ${value}`),
      SdkMessages.refused("44444444-4444-4444-4444-444444444444", `refused ${value}`),
      SdkMessages.failure("s-every", "error_during_execution", [`broke ${value}`])]);
    query.stopTaskFailure = new Error(`stop refused ${value}`);
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    const request = new TurnRequest(keyed, host.directory.path, "Go", new RequestedSettings("claude", null, null, null, "acceptEdits", false), null, [], null, null);
    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    const stopped = await Promise.all(listener.taskStarts.map(t => t.stop().then(() => String.empty, (error: unknown) => String(error))));
    await adapter.shutdown();
    const shown = JSON.stringify({ details: listener.details.map(t => [t.text, t.payload]), asks: listener.asks.map(t => [t.summary, t.payload]),
      tasks: listener.taskStarts.map(t => t.command), outputs: listener.taskOutputs, retries: listener.retries.map(t => t?.reason ?? null),
      error: result.error, stopped, log: log.lines });

    Assert.isFalse(shown.includes(value), shown);
    Assert.isTrue(listener.details.some(t => t.text.includes(`says ${Resources.hiddenProcessSecret}`)), shown);
    Assert.isTrue(listener.asks.some(t => t.summary.includes(Resources.hiddenProcessSecret)), shown);
    Assert.isTrue(listener.taskStarts.some(t => t.command.includes(Resources.hiddenProcessSecret)), shown);
  }

  @TestMethod
  public async hidesTheKeyWhenAWindowsModelLookupIsTheKeysFirstUse(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "win32");
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    host.factory.startError = new Error(`Claude Code could not start with ${FixedApiKeys.value}.`);

    const failed = await adapter.listModels(keyed).then(() => String.empty,
      (error: unknown) => error instanceof ProviderRefusedException ? error.message : String(error));
    await adapter.shutdown();

    Assert.areEqual(`Claude Code could not start with ${Resources.hiddenProcessSecret}.`, failed);
  }

  @TestMethod
  public async hidesAStoredKeyInATurnOnTheProvidersOwnSignInAndFailsTheTurnWhenTheStoredKeysCantBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const stored = NamedApiKeys.valueOf("stored-work-key-0123456789");
    const keys = new NamedApiKeys();
    keys.vendorKeys.push(stored);
    const adapter = ClaudeAdapterTests.keyedOnLinux(host, data, keys);
    const own = host.createProvider("acc-1", "own");
    host.factory.next = new FakeClaudeQuery([
      SdkMessages.init("s-own", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text(`The .env holds ${stored}`)], "claude-opus-5"),
      SdkMessages.success("s-own", `Read ${stored}`)]);
    const listener = new RecordingTurnListener();
    const request = new TurnRequest(own, host.directory.path, "Go", new RequestedSettings("claude", null, null, null, "acceptEdits", false), null, [], null,
      null);

    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    keys.vendorFailure = ClaudeAdapterTests.unreadableKey();
    const refused = await adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal)
      .then(t => t.error, (error: unknown) => error instanceof Error ? error.message : String(error));
    await adapter.shutdown();
    const shown = JSON.stringify({ details: listener.details.map(t => [t.text, t.payload]), error: result.error });

    Assert.isFalse(shown.includes(stored), shown);
    Assert.isTrue(listener.details.some(t => t.text.includes(`The .env holds ${Resources.hiddenProcessSecret}`)), shown);
    Assert.areEqual(Resources.formatClaudeStoredKeyUnreadable(ClaudeAdapterTests.unreadableKey().info.message), refused);
  }

  @TestMethod
  public async hidesAKeyStoredWhileAChatWasOpenInTheNextTurnOnThatChatAndRefusesItWhenTheStoredKeysCantBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const added = NamedApiKeys.valueOf("added-work-key-0123456789");
    const keys = new NamedApiKeys();
    const adapter = ClaudeAdapterTests.keyedOnLinux(host, data, keys);
    const own = host.createProvider("acc-1", "own");
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-open", "none", null, []),
      new StampedStep(SdkMessages.success("s-open", "First")), new WaitForInputStep(),
      new StampedStep(SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text(`The .env holds ${added}`)], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-open", "Again")), new WaitForInputStep(), new StampedStep(SdkMessages.success("s-open", "Third")),
      new WaitForCloseStep()]);
    const request = (resume: string | null): TurnRequest => new TurnRequest(own, host.directory.path, "Go",
      new RequestedSettings("claude", null, null, null, "acceptEdits", false), resume, [], null, null);
    const listener = new RecordingTurnListener();

    await adapter.runTurn(request(null), new RecordingTurnListener(), new AbortController().signal);
    keys.vendorKeys.push(added);
    const next = await adapter.runTurn(request("s-open"), listener, new AbortController().signal);
    keys.vendorFailure = ClaudeAdapterTests.unreadableKey();
    const refused = await adapter.runTurn(request("s-open"), new RecordingTurnListener(), new AbortController().signal)
      .then(t => t.error, (error: unknown) => error instanceof Error ? error.message : String(error));
    await adapter.shutdown();
    const shown = JSON.stringify(listener.details.map(t => [t.text, t.payload]));

    Assert.areEqual(TurnOutcome.Completed, next.outcome);
    Assert.areEqual(1, host.factory.queries.length);
    Assert.isFalse(shown.includes(added), shown);
    Assert.isTrue(listener.details.some(t => t.text.includes(`The .env holds ${Resources.hiddenProcessSecret}`)), shown);
    Assert.areEqual(Resources.formatClaudeStoredKeyUnreadable(ClaudeAdapterTests.unreadableKey().info.message), refused);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async hidesAKeyStoredWhileABackgroundTaskRanInTheWakeItsEndStartsOrFailsTheWakeWhenTheStoredKeysCantBeRead(unreadable: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const added = NamedApiKeys.valueOf("added-during-task-0123456789");
    const keys = new NamedApiKeys();
    const adapter = ClaudeAdapterTests.keyedOnLinux(host, data, keys);
    const gate = new GateStep();
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-task", "none", null, []),
      SdkMessages.taskStarted("s-task", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-task", "Started")),
      gate,
      SdkMessages.taskNotification("s-task", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text(`The .env holds ${added}`)], "claude-opus-5"),
      SdkMessages.success("s-task", "Woke"),
      new WaitForCloseStep()
    ]);
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const listener = new RecordingTurnListener();
    const woken = first.wakeTurn.follow(listener, new AbortController().signal);

    try {
      await adapter.runTurn(host.createRequest("Start", host.createProvider("acc-1", "own")), first, new AbortController().signal);
      keys.vendorKeys.push(added);
      if (unreadable)
        keys.vendorFailure = ClaudeAdapterTests.unreadableKey();
      gate.open();
      const wake = await woken;
      const shown = JSON.stringify({ details: listener.details.map(t => [t.text, t.payload]), error: wake.error });

      Assert.isFalse(shown.includes(added), shown);
      if (unreadable)
        Assert.areEqual(`${TurnOutcome.Failed} ${Resources.formatClaudeStoredKeyUnreadable(ClaudeAdapterTests.unreadableKey().info.message)}`,
          `${wake.outcome} ${String(wake.error)}`);
      else
        Assert.isTrue(listener.details.some(t => t.text.includes(`The .env holds ${Resources.hiddenProcessSecret}`)), shown);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async hidesAStoredKeyInTheFirstTurnOfAFreshAdapterOnAModelServerAndRefusesTheTurnWhenTheStoredKeysCantBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    await using server = await LocalChatServer.start();
    const stored = NamedApiKeys.valueOf("stored-work-key-0123456789");
    const keys = new NamedApiKeys();
    keys.vendorKeys.push(stored);
    const adapter = ClaudeAdapterTests.keyedOnLinux(host, data, keys);
    const served = host.createProvider("acc-1", "served").withServerAddress(server.address);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text(`The .env holds ${stored}`)], "claude-opus-5"),
      SdkMessages.success("s-1", "done")]);
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("Hello", served), listener, new AbortController().signal);
    keys.vendorFailure = ClaudeAdapterTests.unreadableKey();
    const refused = await adapter.runTurn(host.createRequest("Hello again", served), new RecordingTurnListener(), new AbortController().signal)
      .then(t => t.error, (error: unknown) => error instanceof Error ? error.message : String(error));
    await adapter.shutdown();
    const shown = JSON.stringify(listener.details.map(t => [t.text, t.payload]));

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.isFalse(shown.includes(stored), shown);
    Assert.isTrue(listener.details.some(t => t.text.includes(`The .env holds ${Resources.hiddenProcessSecret}`)), shown);
    Assert.areEqual(Resources.formatClaudeStoredKeyUnreadable(ClaudeAdapterTests.unreadableKey().info.message), refused);
    Assert.areEqual(0, keys.reads);
  }

  @TestMethod
  public async hidesEveryStoredKeyInTheSignInCheckOfAProviderOnItsOwnSignInWhetherClaudeCodeAnswersUnexpectedTextOrAnAccount(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const stored = NamedApiKeys.valueOf("stored-work-key-0123456789");
    const keys = new NamedApiKeys();
    keys.vendorKeys.push(stored);
    const own = host.createProvider("acc-1", "own");
    const check = async (output: string): Promise<SignInCheck> => {
      const adapter = new ClaudeAdapter(host.command, { ...host.environment, TEAMRUN_FAKE_CLAUDE_OUTPUT: output }, "0.0.1-test", host.factory, host.runner,
        host.versionReader, host.timings, host.timer, undefined, undefined, undefined, null, host.idleTimer, keys, data.resolve("keys", "claude"), "linux");
      const checked = await adapter.checkSignIn(own);
      await adapter.shutdown();
      return checked;
    };

    const unexpected = await check(`Unexpected: the .env holds ${stored}`);
    const cut = await check(`${"x".repeat(495)}${stored}`);
    const account = await check(JSON.stringify({ loggedIn: true, email: `${stored}@example.com` }).replaceAll("-", "\\" + "u002d"));
    const shown = JSON.stringify([unexpected, cut, account]);

    Assert.isFalse(shown.includes(stored), shown);
    Assert.areEqual(AuthStatus.Error, unexpected.authStatus);
    Assert.isTrue(String(unexpected.error).includes(`the .env holds ${Resources.hiddenProcessSecret}`), String(unexpected.error));
    Assert.isFalse(String(cut.error).includes(`x${stored.slice(0, 5)}`), String(cut.error));
    Assert.areEqual(AuthStatus.LoggedIn, account.authStatus);
    Assert.areEqual(`${Resources.hiddenProcessSecret}@example.com`, account.identity?.email);
  }

  @TestMethod
  public async hidesEveryStoredAnthropicKeyInACompactionSummaryWhoseProviderRunsOnItsOwnSignInOrAnotherKey(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const earlier = NamedApiKeys.valueOf("earlier-work-key-0123456789");
    const current = NamedApiKeys.valueOf("current-home-key-9876543210");
    const own = host.createProvider("acc-1", "own");
    const keyed = host.createProvider("acc-2", "keyed").withApiKey("current-home-key-9876543210");
    for (const provider of [own, keyed]) {
      mkdirSync(join(provider.profileDir, "projects", "D--work"), { recursive: true });
      writeFileSync(join(provider.profileDir, "projects", "D--work", "s-1.jsonl"),
        JSON.stringify({ type: "user", isCompactSummary: true, message: { role: "user", content: `The .env holds ${earlier} and ${current}` } }));
    }
    const keys = new NamedApiKeys();
    keys.vendorKeys.push(earlier, " ", current);
    const adapter = ClaudeAdapterTests.keyedOnLinux(host, data, keys);

    const summaries = [await adapter.readCompaction(own, "s-1"), await adapter.readCompaction(keyed, "s-1")];
    await adapter.shutdown();
    const secret = Resources.hiddenProcessSecret;

    Assert.areEqual(JSON.stringify([`The .env holds ${secret} and ${secret}`, `The .env holds ${secret} and ${secret}`]), JSON.stringify(summaries));
    Assert.areEqual(JSON.stringify([ApiKeyVendor.Anthropic, ApiKeyVendor.Anthropic]), JSON.stringify(keys.vendorsRead));
    Assert.areEqual(0, keys.reads);
  }

  @TestMethod
  public async readsNoCompactionSummaryForAReplyStoppedWhileTheKeyringHoldsTheStoredKeys(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const own = host.createProvider("acc-1", "own");
    mkdirSync(join(own.profileDir, "projects", "D--work"), { recursive: true });
    writeFileSync(join(own.profileDir, "projects", "D--work", "s-1.jsonl"), JSON.stringify({ type: "user", isCompactSummary: true, message: { role: "user", content: "The work so far" } }));
    const keys = new NamedApiKeys();
    const adapter = ClaudeAdapterTests.keyedOnLinux(host, data, keys);
    const held = new HeldSecretWait();

    const read = await adapter.readCompaction(own, "s-1", held.wait);
    held.stop();
    const stopped = await adapter.readCompaction(own, "s-1", held.wait);
    await adapter.shutdown();

    Assert.areEqual("The work so far|null", `${read}|${stopped}`);
  }

  @TestMethod
  public async hidesARemovedAnthropicKeyWholeInACompactionSummaryOnAFreshAdapterButNotAPieceOfItOrAnotherVendorsKey(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const removed = NamedApiKeys.valueOf("removed-work-key-0123456789abcdef");
    const other = NamedApiKeys.valueOf("removed-openai-key-0123456789abcdef");
    const piece = removed.slice(0, 30);
    const own = host.createProvider("acc-1", "own");
    mkdirSync(join(own.profileDir, "projects", "D--work"), { recursive: true });
    writeFileSync(join(own.profileDir, "projects", "D--work", "s-1.jsonl"), JSON.stringify({ type: "user", isCompactSummary: true,
      message: { role: "user", content: `The .env held ${removed}, then ${other}, and it starts ${piece}` } }));
    const keys = new NamedApiKeys();
    keys.removedDigests.push(RemovedApiKeyDigest.of(ApiKeyVendor.Anthropic, removed, "2026-12-12T00:00:00.000Z"),
      RemovedApiKeyDigest.of(ApiKeyVendor.OpenAI, other, "2026-12-12T00:00:01.000Z"));
    const adapter = ClaudeAdapterTests.keyedOnLinux(host, data, keys);

    const summary = await adapter.readCompaction(own, "s-1");
    await adapter.shutdown();

    Assert.areEqual(`The .env held ${Resources.hiddenProcessSecret}, then ${other}, and it starts ${piece}`, summary);
  }

  @TestMethod
  public async hidesACutOffPieceOfAKeyAddedBackAfterItsRemovalThoughTheRemovedKeysWholeOnlyMaskWasKeptFirst(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const key = NamedApiKeys.valueOf("added-back-key-0123456789abcdef");
    const piece = key.slice(0, 30);
    const own = host.createProvider("acc-1", "own");
    mkdirSync(join(own.profileDir, "projects", "D--work"), { recursive: true });
    writeFileSync(join(own.profileDir, "projects", "D--work", "s-1.jsonl"), JSON.stringify({ type: "user", isCompactSummary: true,
      message: { role: "user", content: `The .env held ${key}` } }));
    writeFileSync(join(own.profileDir, "projects", "D--work", "s-2.jsonl"), JSON.stringify({ type: "user", isCompactSummary: true,
      message: { role: "user", content: `It starts ${piece}` } }));
    const keys = new NamedApiKeys();
    keys.removedDigests.push(RemovedApiKeyDigest.of(ApiKeyVendor.Anthropic, key, "2026-12-12T00:00:00.000Z"));
    const adapter = ClaudeAdapterTests.keyedOnLinux(host, data, keys);

    const removed = await adapter.readCompaction(own, "s-1");
    keys.vendorKeys.push(key);
    const addedBack = await adapter.readCompaction(own, "s-2");
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([`The .env held ${Resources.hiddenProcessSecret}`, `It starts ${Resources.hiddenProcessSecret}`]),
      JSON.stringify([removed, addedBack]));
  }

  @TestMethod
  public async readsNoCompactionSummaryOfAKeyedProviderOnAnAdapterWithNoKeyStoreButReadsAnUnkeyedOnesSummary(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const own = host.createProvider("acc-1", "own");
    const keyed = host.createProvider("acc-2", "keyed").withApiKey("k1");
    for (const provider of [own, keyed]) {
      mkdirSync(join(provider.profileDir, "projects", "D--work"), { recursive: true });
      writeFileSync(join(provider.profileDir, "projects", "D--work", "s-1.jsonl"),
        JSON.stringify({ type: "user", isCompactSummary: true, message: { role: "user", content: "The work so far" } }));
    }
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, null, data.resolve("keys", "claude"), "linux");

    const summaries = [await adapter.readCompaction(own, "s-1"), await adapter.readCompaction(keyed, "s-1")];
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify(["The work so far", null]), JSON.stringify(summaries));
  }

  @TestMethod
  public async hidesTheKeyAndAPieceOfItInACompactionSummaryOnAFreshAdapterAndInTheModelList(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const value = FixedApiKeys.value;
    const piece = value.slice(0, 20);
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    mkdirSync(join(keyed.profileDir, "projects", "D--work"), { recursive: true });
    writeFileSync(join(keyed.profileDir, "projects", "D--work", "s-1.jsonl"),
      JSON.stringify({ type: "user", isCompactSummary: true, message: { role: "user", content: `The key is ${value}, and it starts ${piece}` } }));
    const adapter = ClaudeAdapterTests.keyedOnLinux(host, data, new FixedApiKeys());
    const unreadable = ClaudeAdapterTests.keyedOnLinux(host, data, new FixedApiKeys(new Error("The key can't be read.")));
    host.factory.next.models = [
      { value: "opus", displayName: `Opus ${value}`, description: `Best for ${piece}` },
      { value: `opus-${value}`, displayName: "Leaky", description: "Named after the key" },
      { value: "default", displayName: "Default", description: "", resolvedModel: `claude-${value}` },
      { value: "sonnet", displayName: "Sonnet", description: "Fast" }];

    const summary = await adapter.readCompaction(keyed, "s-1");
    const unread = await unreadable.readCompaction(keyed, "s-1");
    const models = (await adapter.listModels(keyed)).models;
    await Promise.all([adapter.shutdown(), unreadable.shutdown()]);
    const shown = JSON.stringify({ summary, models });
    const secret = Resources.hiddenProcessSecret;

    Assert.isFalse(shown.includes(value) || shown.includes(piece), shown);
    Assert.areEqual(`The key is ${secret}, and it starts ${secret}`, summary);
    Assert.isNull(unread);
    Assert.areEqual(JSON.stringify(["opus", "sonnet"]), JSON.stringify(models.map(t => t.id)));
    Assert.areEqual(JSON.stringify([`Opus ${secret}`, `Best for ${secret}`]), JSON.stringify([models[0]?.displayName, models[0]?.description]));
  }

  @TestMethod
  public async endsAReplyStoppedWhileTheKeyringHoldsItsKeyAndStartsNothing(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keys = new FixedApiKeys();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, keys, data.resolve("keys", "claude"), "linux");
    const held = new HeldSecretWait();
    const listener = new RecordingTurnListener();
    listener.secretWait = held.wait;
    let reads = 0;
    keys.beforeRead = () => {
      reads += 1;
      return new Promise(() => undefined);
    };

    const running = adapter.runTurn(host.createRequest("Hi", host.createProvider("acc-1", "keyed").withApiKey("k1")), listener, held.signal);
    await Wait.reachAsync(() => reads === 1, "The key wasn't read.");
    await held.tellAsync();
    held.stop();
    const ended = await Wait.namedAsync("The stopped reply did not end.", () => running);
    await adapter.shutdown();

    Assert.areEqual(1, held.told.length);
    Assert.areEqual(TurnOutcome.Interrupted, ended.outcome);
    Assert.areEqual("0 0", `${host.factory.optionsList.length} ${adapter.activeRunCount}`);
  }

  @TestMethod
  public async saysThatAModelListWaitsForTheKeyring(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keys = new FixedApiKeys();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, keys, data.resolve("keys", "claude"), "linux");
    const held = new HeldSecretWait();
    const keyRead = Promise.withResolvers<void>();
    keys.beforeRead = () => keyRead.promise;

    const listing = adapter.listModels(host.createProvider("acc-1", "keyed").withApiKey("k1"), false, null, held.wait);
    await Wait.reachAsync(() => held.pending === 1, "The key read did not begin.");
    await held.tellAsync();
    keyRead.resolve();
    const listed = (await listing).models.length;
    await adapter.shutdown();

    Assert.areEqual(1, held.told.length);
    Assert.isTrue(listed > 0);
  }

  @TestMethod
  public async startsNothingWhenTheTurnIsCancelledWhileTheKeyIsRead(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keys = new FixedApiKeys();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, keys, data.resolve("keys", "claude"), "linux");
    const cancel = new AbortController();
    keys.beforeRead = async () => cancel.abort();

    const ended = await adapter.runTurn(host.createRequest("Hi", host.createProvider("acc-1", "keyed").withApiKey("k1")), new RecordingTurnListener(),
      cancel.signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Interrupted, ended.outcome);
    Assert.isFalse(ended.isSent);
    Assert.areEqual(0, host.factory.optionsList.length);
    Assert.areEqual(0, adapter.activeRunCount);
  }

  @TestMethod
  public async stopsAKeyedSignInCheckWhenTheAdapterShutsDownWhileItRunsAndStartsNoneWhenItShutsDownWhileTheKeyIsRead(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const keys = new FixedApiKeys();
    const environment = { ...host.environment, TEAMRUN_FAKE_CLAUDE_HANG: "1", TEAMRUN_FAKE_CLAUDE_VERSION: "2.0.0 (Claude Code)" };
    const adapter = new ClaudeAdapter(host.command, environment, "0.0.1-test", host.factory, host.runner, host.versionReader,
      new ProviderTimings(5000, 60000, 1, 1, 1, 1, 1, 1, 1, 1, 20), host.timer, undefined, undefined, undefined, null, host.idleTimer, keys,
      data.resolve("keys", "claude"), process.platform);
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");

    const running = adapter.checkSignIn(keyed);
    await Wait.reachAsync(() => host.starter.started.some(t => t.arguments.includes("auth")), "The sign-in check did not start.");
    await adapter.shutdown();
    const stoppedWhileRunning = await Wait.namedAsync("The sign-in check did not stop.", () => running);
    keys.beforeRead = async () => adapter.shutdown();
    const startedBefore = host.starter.started.length;
    const stoppedBefore = await adapter.checkSignIn(keyed);

    Assert.areEqual(AuthStatus.Error, stoppedWhileRunning.authStatus);
    Assert.areEqual(Resources.formatStoppedForShutdown(adapter.descriptor.displayName), stoppedBefore.error);
    Assert.areEqual(startedBefore + 1, host.starter.started.length);
  }

  @TestMethod
  public async readsAgainAfterAnUnreadVersionAndKeepsTheVersionASignInCheckReadForTheSameProgram(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const reader = new StampedVersionReader();
    reader.versions = [null, "2.0.0 (Claude Code)"];
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, reader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"), "linux");

    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", "high", []), SdkMessages.success("s-1", "done")]);
    await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal);
    const check = await adapter.checkSignIn(keyed);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-2", "none", "high", []), SdkMessages.success("s-2", "done")]);
    await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(2, reader.given);
    Assert.areEqual(0, reader.reads);
    Assert.areEqual("2.0.0 (Claude Code)", check.harnessVersion);
  }

  @TestMethod
  public async hidesTheKeyInAKeyedSignInCheckThatFailsWithoutAnAccount(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    const environment = { ...host.environment, TEAMRUN_FAKE_CLAUDE_HANG: "1", TEAMRUN_FAKE_CLAUDE_VERSION: "2.0.0 (Claude Code)" };
    const adapter = new ClaudeAdapter(host.command, environment, "0.0.1-test", host.factory, host.runner, host.versionReader,
      new ProviderTimings(5000, 100, 1, 1, 1, 1, 1, 1, 1, 1, 20), host.timer, undefined, undefined, undefined, null, host.idleTimer, new FixedApiKeys(),
      data.resolve("keys", "claude"), process.platform);

    const check = await adapter.checkSignIn(host.createProvider("acc-1", "keyed").withApiKey("k1"));
    await adapter.shutdown();

    Assert.areEqual(AuthStatus.Error, check.authStatus);
    Assert.isNull(check.identity);
    Assert.isFalse(String(check.error).includes(FixedApiKeys.value), String(check.error));
  }

  @TestMethod
  public async saysWhyAKeyCannotBeReadInTheSignInCheckAndTheTurnAndStartsNothing(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, new FixedApiKeys(new Error("The key Work isn't in the system's secret store.")));
    const keyed = host.createProvider("acc-1", "keyed").withApiKey("k1");

    const check = await adapter.checkSignIn(keyed);
    const turn = await adapter.runTurn(host.createRequest("Hi", keyed), new RecordingTurnListener(), new AbortController().signal)
      .then(t => t.error, (error: unknown) => error instanceof Error ? error.message : String(error));

    Assert.areEqual(AuthStatus.Error, check.authStatus);
    Assert.areEqual(Resources.apiKeyUnreadable, check.error);
    Assert.areEqual(Resources.apiKeyUnreadable, turn);
    Assert.isTrue(host.starter.started.every(t => t.arguments.includes(Resources.versionArgument)),
      JSON.stringify(host.starter.started.map(t => t.arguments)));
    Assert.isUndefined(host.factory.lastOptions);
  }

  @TestMethod
  public async letsASessionThatGoesOnReadTheRoleAnewFromTheFirstClaudeCodeThatCanAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    const versions = new StampedVersionReader();
    versions.versions = ["2.1.266", "2.1.267", null, null, "2.1.300", "2.1.300"];
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, versions, host.timings);
    const seen: string[] = [];
    const runAsync = async (stamp: string | null, session: string | null): Promise<void> => {
      versions.stamp = stamp;
      host.factory.next = new FakeClaudeQuery([SdkMessages.init(session ?? "new", "none", null, []), SdkMessages.success(session ?? "new", "done")]);
      await adapter.runTurn(host.createRequest("Hello", null, session), new RecordingTurnListener(), new AbortController().signal);
      seen.push(`${host.factory.lastOptions?.extraArgs?.["system-prompt-snapshot"] ?? "none"} ${versions.given}`);
    };
    try {
      await runAsync("old", null);
      await runAsync("old", "s-1");
      await runAsync("old", "s-2");
      await runAsync("new", "s-3");
      await runAsync("new", "s-4");
      await runAsync("unread", "s-5");
      await runAsync(null, "s-6");
    }
    finally {
      await adapter.shutdown();
    }

    Assert.areEqual("none 0,none 1,none 1,off 2,off 2,none 4,off 6", seen.join());
  }

  @TestMethod
  @TestData("2.1.266", "2.1.267", 1, "off 2")
  @TestData("2.1.267", "2.1.266", 1, "none 2")
  @TestData("2.1.267", "2.1.267", 2, "none 2")
  public async goesByTheVersionOfTheClaudeCodeThatStartsWhenItIsReplacedWhileItsVersionIsReadAsync(before: string, after: string, replacements: number,
    expected: string): Promise<void> {
    using host = new ClaudeTestHost();
    const versions = new StampedVersionReader();
    versions.versions = [before, after];
    versions.onRead = () => versions.stamp = versions.given <= replacements ? `program ${String(versions.given)}` : versions.stamp;
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, versions, host.timings);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    try {
      await adapter.runTurn(host.createRequest("Hello", null, "s-1"), new RecordingTurnListener(), new AbortController().signal);
    }
    finally {
      await adapter.shutdown();
    }

    Assert.areEqual(expected, `${host.factory.lastOptions?.extraArgs?.["system-prompt-snapshot"] ?? "none"} ${versions.given}`);
  }

  @TestMethod
  public async givesASessionWhoseTeammateLostItsRoleTheOtherInstructionsAloneAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    const versions = new StampedVersionReader();
    versions.versions = ["2.1.267"];
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, versions, host.timings);
    const seen: string[] = [];
    try {
      for (const role of ["You test.", null]) {
        host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
        await adapter.runTurn(new TurnRequest(null, host.directory.path, "Hello", new RequestedSettings("claude", null, null), "s-1", [],
          CoreResources.formatTeammateInstructions(role, null)), new RecordingTurnListener(), new AbortController().signal);
        const options = host.factory.lastOptions;
        seen.push(JSON.stringify([options?.resume, options?.systemPrompt, options?.extraArgs?.["system-prompt-snapshot"]]));
      }
    }
    finally {
      await adapter.shutdown();
    }

    const prompt = (append: string): string => JSON.stringify(["s-1", { type: "preset", preset: "claude_code", append }, "off"]);
    Assert.areEqual([prompt(`You test.\n\n${CoreResources.planToolInstructions}`), prompt(CoreResources.planToolInstructions)].join("\n"), seen.join("\n"));
  }

  @TestMethod
  public async runsATurnWithIsolatedOptions(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter({ ...host.environment, ANTHROPIC_API_KEY: "secret" });
    const provider = host.createProvider("acc-2", "turn-profile");
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow", "deny");
    const query = new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", "high", []),
      new ToolAskStep("Bash", { command: "npm test" }),
      new ToolAskStep("WebFetch", { url: "https://example.com" }, "tu-web"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-web", "Denied by the TeamRun user.", true)]),
      SdkMessages.success("s-1", "done")
    ]);
    host.factory.next = query;
    writeFileSync(host.directory.resolve("CLAUDE.md"), "Rules.\n");

    const result = await adapter.runTurn(host.createRequest("Fix the bug", provider, "s-1", "opus", "high"), listener, new AbortController().signal);

    const options = host.factory.lastOptions;
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("s-1", result.nativeSessionId);
    Assert.areEqual("Fix the bug", host.factory.promptTexts.join(","));
    Assert.areEqual(host.directory.path, options?.cwd);
    Assert.areEqual(host.directory.resolve("turn-profile"), options?.env?.["CLAUDE_CONFIG_DIR"]);
    Assert.isUndefined(options?.env?.["ANTHROPIC_API_KEY"]);
    Assert.isUndefined(options?.env?.["CLAUDE_CODE_DISABLE_AUTO_MEMORY"]);
    Assert.areEqual(process.execPath, options?.pathToClaudeCodeExecutable);
    Assert.areEqual("user", options?.settingSources?.join(","));
    Assert.isTrue(options?.strictMcpConfig ?? false);
    Assert.areEqual("{}", JSON.stringify(options?.mcpServers));
    Assert.areEqual("acceptEdits", options?.permissionMode);
    Assert.areEqual("mcp__*", options?.disallowedTools?.join(","));
    Assert.areEqual("opus", options?.model);
    Assert.areEqual("high", options?.effort);
    Assert.areEqual("s-1", options?.resume);
    Assert.areEqual(JSON.stringify({ type: "preset", preset: "claude_code" }), JSON.stringify(options?.systemPrompt));
    Assert.areEqual(400, options?.maxTurns);
    Assert.areEqual(JSON.stringify({ "thinking-display": "summarized", "system-prompt-snapshot": "off" }), JSON.stringify(options?.extraArgs));
    Assert.isTrue(existsSync(host.directory.resolve("turn-profile")));
    Assert.areEqual("allow", (query.steps[1] as ToolAskStep).result?.behavior);
    Assert.areEqual("deny", (query.steps[2] as ToolAskStep).result?.behavior);
    Assert.areEqual("{\"toolUseId\":\"tu-web\",\"isError\":true,\"denied\":true}", JSON.stringify(listener.details.at(-1)?.payload));
    Assert.areEqual("s-1:1,s-1:2", listener.asks.map(t => t.providerRequestId).join(","));
    Assert.areEqual(2, listener.signals.length);
    Assert.isTrue((query.steps[1] as ToolAskStep).controller.signal === listener.signals[0]);
    Assert.isTrue((query.steps[2] as ToolAskStep).controller.signal === listener.signals[1]);
    await Wait.until(() => query.closeCount > 0, "The isolated query was not closed.");
    Assert.areEqual(1, query.closeCount);
    Assert.areEqual(0, adapter.activeRunCount);
  }

  @TestMethod
  public async setsTheTeammatesChatAndTeammateInTheAgentsEnvironment(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-3", "none", null, []), SdkMessages.success("s-3", "ok")]);
    const base = host.createRequest("Hi");

    await adapter.runTurn(new TurnRequest(base.provider, base.workingDirectory, base.prompt, base.requested, null, [], null, null,
      { TEAMRUN_SENDER_TOKEN: "c1", TEAMRUN_TEST_VARIABLE: "t1" }), new RecordingTurnListener(), new AbortController().signal);

    const environment = host.factory.lastOptions?.env;
    Assert.areEqual("c1,t1", [environment?.["TEAMRUN_SENDER_TOKEN"], environment?.["TEAMRUN_TEST_VARIABLE"]].join(","));
    Assert.areEqual(host.environment["PATH"], environment?.["PATH"]);
  }

  @TestMethod
  public async leavesOptionalSettingsOutWhenNotRequested(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, undefined, host.directory.resolve("home"));
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-2", "none", null, []), SdkMessages.success("s-2", "ok")]);

    const result = await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);

    const options = host.factory.lastOptions;
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.isUndefined(options?.model);
    Assert.isUndefined(options?.effort);
    Assert.isUndefined(options?.resume);
    Assert.isUndefined(options?.env?.["CLAUDE_CONFIG_DIR"]);
    Assert.areEqual(JSON.stringify({ type: "preset", preset: "claude_code" }), JSON.stringify(options?.systemPrompt));
  }

  @TestMethod
  public async failsWithoutStartingWhenTheRequestCannotBeServed(): Promise<void> {
    using host = new ClaudeTestHost();
    const missing = host.createAdapter(host.environment, null);
    const adapter = host.createAdapter();

    const notFound = await missing.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(TurnOutcome.Failed, notFound.outcome);
    Assert.isTrue(notFound.error?.includes("Claude Code executable was not found") ?? false);
    Assert.areEqual(0, host.factory.queries.length);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-4", "none", null, []), SdkMessages.success("s-4", "ok")]);
    const anyEffort = await adapter.runTurn(host.createRequest("Hi", null, null, null, "ultra"), new RecordingTurnListener(), new AbortController().signal);
    Assert.areEqual(TurnOutcome.Completed, anyEffort.outcome);
    Assert.areEqual("ultra", host.factory.lastOptions?.effort);
  }

  @TestMethod
  public async offersStandardAndFastWhereAModelSupportsFastModeAsksForFastOnlyWhenChosenAndReportsWhetherItServed(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([]);
    host.factory.next.models = [
      { value: "opus", displayName: "Opus", description: "Fast", supportsFastMode: true },
      { value: "sonnet", displayName: "Sonnet", description: "Standard only", supportsFastMode: false },
      { value: "haiku", displayName: "Haiku", description: "Unknown" }
    ];
    const run = async (speed: string | null, init: Partial<SDKSystemMessage>, result: Partial<SDKResultMessage>): Promise<RecordingTurnListener> => {
      host.factory.next = new FakeClaudeQuery([{ ...SdkMessages.init("s-7", "none", null, []), ...init } as SDKSystemMessage,
        { ...SdkMessages.success("s-7", "ok"), ...result } as SDKResultMessage]);
      host.factory.next.settingsResult = { applied: { effort: "high" } };
      const listener = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("Hi", null, null, "opus", null, speed), listener, new AbortController().signal);
      return listener;
    };
    const speeds = (listener: RecordingTurnListener): string => [listener.observations[0], listener.observations.at(-1)]
      .map(t => `${String(t?.speed)}/${String(t?.speedUnavailable)}`).join(",");

    const listed = (await adapter.listModels(null)).models;
    Assert.areEqual("standard:Standard+fast:Fast||", listed.map(t => t.speeds.map(u => `${u.id}:${String(u.name)}`).join("+")).join("|"));
    Assert.areEqual("standard|null|null", listed.map(t => String(t.defaultSpeed)).join("|"));
    const served = await run("fast", { fast_mode_state: "on" }, { fast_mode_state: "cooldown" });
    Assert.areEqual(JSON.stringify({ fastMode: true, spinnerTipsOverride: ClaudeAdapterTests.TIPS }), JSON.stringify(host.factory.lastOptions?.settings));
    Assert.areEqual("fast/null,null/cooldown", speeds(served));
    const refused = await run("fast", { fast_mode_state: "off", fast_mode_disabled_reason: "extra_usage_disabled" }, {});
    Assert.areEqual("null/extra_usage_disabled,null/extra_usage_disabled", speeds(refused));
    await run(null, {}, {});
    Assert.areEqual(JSON.stringify({ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS }), JSON.stringify(host.factory.lastOptions?.settings));
    await run("standard", {}, {});
    Assert.areEqual(JSON.stringify({ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS }), JSON.stringify(host.factory.lastOptions?.settings));
  }

  @TestMethod
  public async listsItsModesAtAcceptEditsAndRunsATurnInTheChosenOneAndAnUnlistedOneInManual(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([]);
    host.factory.next.models = [{ value: "opus", displayName: "Opus", description: "Standard only", supportsFastMode: false }];
    const run = async (mode: string | null, speed: string | null = null): Promise<string> => {
      host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-9", "none", null, []) as SDKSystemMessage, SdkMessages.success("s-9", "ok") as SDKResultMessage]);
      await adapter.runTurn(host.createRequest("Hi", null, null, "opus", null, speed, mode), new RecordingTurnListener(), new AbortController().signal);
      return `${String(host.factory.lastOptions?.permissionMode)}:${String(host.factory.lastOptions?.allowDangerouslySkipPermissions)}`;
    };

    const list = await adapter.listModels(null);

    Assert.areEqual("auto:Auto:false:false|default:Manual:false:false|acceptEdits:Accept edits:false:false|plan:Plan:false:true|bypassPermissions:Bypass permissions:true:false",
      list.modes.map(t => `${t.id}:${t.name}:${String(t.unrestricted)}:${String(t.readOnly)}`).join("|"));
    Assert.areEqual("acceptEdits", list.defaultMode);
    Assert.areEqual(list.modes.map(t => t.id).join(","), adapter.modes.map(t => t.id).join(","));
    Assert.areEqual("acceptEdits", adapter.defaultMode);
    Assert.areEqual("plan", adapter.explorerMode);
    Assert.areEqual("acceptEdits:false|plan:false|auto:false|default:false|bypassPermissions:true|default:false|plan:false",
      [await run(null), await run("plan"), await run("auto"), await run("default"), await run("bypassPermissions"), await run("unknown"),
        await run("plan", "fast")].join("|"));
  }

  @TestMethod
  public async opensAnotherQueryOnTheSessionWhenItsModeChanges(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-mode", "none", null, []), SdkMessages.success("s-mode", "Edited.")]);
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-mode", "none", null, []), SdkMessages.success("s-mode", "Planned.")]));
    const request = (prompt: string, mode: string, resume: string | null): TurnRequest =>
      new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("claude", null, null, null, mode), resume, [], null, null);

    const first = await adapter.runTurn(request("Edit", "acceptEdits", null), new RecordingTurnListener(), new AbortController().signal);
    await adapter.runTurn(request("Plan", "plan", first.nativeSessionId), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual("acceptEdits,plan", host.factory.optionsList.map(t => t.permissionMode).join(","));
    Assert.areEqual("s-mode", host.factory.optionsList[1]?.resume);
  }

  @TestMethod
  public async startsAPlanFirstTurnInPlanAndSwitchesItToTheChosenModeOnlyOnceThePersonApprovedItsPlanAndItRan(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisions.push("deny", "allow", "allow", "allow");
    const exit = (id: string, uuid: SDKAssistantMessage["uuid"], plan: string): SDKAssistantMessage =>
      SdkMessages.assistant(uuid, [SdkMessages.toolUse(id, "ExitPlanMode", { plan })], "claude-opus-5");
    const refused = new ToolAskStep("ExitPlanMode", { plan: "# Move it later" }, "tu-1");
    const approved = new ToolAskStep("ExitPlanMode", { plan: "# Move the cache" }, "tu-2");
    const edit = new ToolAskStep("Edit", { file_path: "cache.ts" }, "tu-3");
    const chosen = new ToolAskStep("ExitPlanMode", { plan: "# Plan again" }, "tu-4");
    const planning = new FakeClaudeQuery([SdkMessages.init("s-plan", "none", null, []),
      exit("tu-1", "11111111-1111-1111-1111-111111111111", "# Move it later"), refused,
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Denied by the TeamRun user.", true)]),
      exit("tu-2", "33333333-3333-3333-3333-333333333333", "# Move the cache"), approved,
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "User has approved your plan.")]),
      edit, SdkMessages.success("s-plan", "Done.")]);
    const planned = new FakeClaudeQuery([SdkMessages.init("s-plan", "none", null, []), exit("tu-4", "55555555-5555-5555-5555-555555555555", "# Plan again"), chosen,
      SdkMessages.user("66666666-6666-6666-6666-666666666666", [SdkMessages.toolResult("tu-4", "User has approved your plan.")]), SdkMessages.success("s-plan", "Planned.")]);
    host.factory.next = planning;
    host.factory.queued.push(planned);
    const request = (mode: string, planFirst: boolean, resume: string | null): TurnRequest =>
      new TurnRequest(null, host.directory.path, "Plan", new RequestedSettings("claude", null, null, null, mode, planFirst), resume, [], null, null);
    const updates = (step: ToolAskStep): string => JSON.stringify((step.result as { updatedPermissions?: unknown }).updatedPermissions ?? null);

    const first = await adapter.runTurn(request("bypassPermissions", true, null), listener, new AbortController().signal);
    await adapter.runTurn(request("plan", false, first.nativeSessionId), listener, new AbortController().signal);

    Assert.areEqual("plan:true,plan:false", host.factory.optionsList.map(t => `${String(t.permissionMode)}:${String(t.allowDangerouslySkipPermissions)}`).join(","));
    Assert.areEqual("plan ExitPlanMode", `${adapter.planMode} ${adapter.planExitKind}`);
    Assert.areEqual("bypassPermissions|", `${planning.permissionModes.join(",")}|${planned.permissionModes.join(",")}`);
    Assert.areEqual("deny:null,allow:null,allow:null,allow:null", [refused, approved, edit, chosen]
      .map(t => `${(t.result as { behavior: string }).behavior}:${updates(t)}`).join(","));
    Assert.areEqual("Move the cache,Plan again", listener.details.filter(t => t.kind === DetailKind.Plan && ReplyPlan.fromJson(t.payload).approved)
      .map(t => ReplyPlan.fromJson(t.payload).title).join(","));
    Assert.areEqual("bypassPermissions", listener.leftPlans.join(","));
  }

  @TestMethod
  @TestData("left")
  @TestData("refused")
  @TestData("unanswered")
  public async reportsTheModeAnApprovedPlanFirstTurnLeftPlanForOnlyOnceClaudeConfirmedTheSwitch(outcome: string): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow");
    const plan = { plan: "# Move the cache" };
    const query = new FakeClaudeQuery([SdkMessages.init("s-left", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", plan)], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", plan, "tu-1"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      SdkMessages.success("s-left", "Done.")]);
    if (outcome === "refused")
      query.permissionModeFailures.set("acceptEdits", new Error("Mode refused"));
    if (outcome === "unanswered")
      query.permissionModeHangs.add("acceptEdits");
    host.factory.next = query;

    const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "Plan",
      new RequestedSettings("claude", null, null, null, "acceptEdits", true), null, [], null, null), listener, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(outcome === "left" ? "acceptEdits" : "", listener.leftPlans.join(","));
    Assert.areEqual(outcome === "left" ? 0 : 1, listener.details.filter(t => t.kind === DetailKind.Note).length);
  }

  @TestMethod
  @TestData("before", "default")
  @TestData("after", "default")
  @TestData("never", "")
  @TestData("kept", "")
  public async namesTheModeClaudeLeftAPlanChosenDirectlyForOnceItsPlanIsApprovedWithoutReportingAConfirmedLeave(told: string, expected: string): Promise<void> {
    using host = new ClaudeTestHost();
    const listener = new RecordingTurnListener();
    listener.decisions.push(told === "kept" ? "deny" : "allow");
    const plan = { plan: "# Move the cache" };
    const status = SdkMessages.modeStatus("s-direct", "default");
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-direct", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", plan)], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", plan, "tu-1"), ...told === "before" || told === "kept" ? [status] : [],
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Answered.", told === "kept")]),
      ...told === "after" ? [status] : [], SdkMessages.success("s-direct", "Done.")]);

    const result = await host.createAdapter().runTurn(new TurnRequest(null, host.directory.path, "Plan",
      new RequestedSettings("claude", null, null, null, "plan"), null, [], null, null), listener, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(`${expected}|`, `${listener.workingModes.join(",")}|${listener.leftPlans.join(",")}`);
  }

  @TestMethod
  @TestData("before", "default")
  @TestData("after", "default")
  @TestData("never", "")
  @TestData("always", "default,plan,default,default")
  public async returnsAPlanChosenDirectlyToPlanEachTimePlanFirstIsTurnedOnAfterClaudeLeftIt(told: string, expected: string): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow", "allow");
    const plan = { plan: "# Move the cache" };
    const left = SdkMessages.modeStatus("s-again", "default");
    const first = new GateStep();
    const second = new GateStep();
    const query = new FakeClaudeQuery([SdkMessages.init("s-again", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", plan)], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", plan, "tu-1"), ...told === "before" || told === "always" ? [left] : [],
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Approved.")]), ...told === "after" ? [left] : [], first,
      ...told === "always" ? [SdkMessages.modeStatus("s-again", "plan")] : [],
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "ExitPlanMode", plan)], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", plan, "tu-2"), ...told === "always" ? [left] : [],
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "Approved.")]), second,
      SdkMessages.success("s-again", "Done.")]);
    host.factory.next = query;

    const running = adapter.runTurn(new TurnRequest(null, host.directory.path, "Plan",
      new RequestedSettings("claude", null, null, null, "plan"), null, [], null, null), listener, new AbortController().signal);
    for (const gate of [first, second]) {
      await gate.reached;
      await adapter.plansFirst(["s-again"]);
      gate.open();
    }
    const result = await running;

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify(["plan,plan", 2, expected, []]), JSON.stringify([query.permissionModes.join(","), listener.planReturns,
      listener.workingModes.join(","), listener.leftPlans]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async returnsAQueryClaudeLeftAPlanChosenDirectlyInToPlanForItsNextTurn(told: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow");
    const plan = { plan: "# Move the cache" };
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-next", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", plan)], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", plan, "tu-1"), ...told ? [SdkMessages.modeStatus("s-next", "default")] : [],
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Approved.")]),
      new StampedStep(SdkMessages.success("s-next", "Done.")), new WaitForInputStep(), new StampedStep(SdkMessages.success("s-next", "Again.")),
      new WaitForCloseStep()]);
    host.factory.next = query;
    const request = (resume: string | null): TurnRequest => new TurnRequest(null, host.directory.path, "Plan",
      new RequestedSettings("claude", null, null, null, "plan"), resume, [], null, null);

    await adapter.runTurn(request(null), listener, new AbortController().signal);
    const before = query.permissionModes.join(",");
    const next = await adapter.runTurn(request("s-next"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "", "plan", 1]), JSON.stringify([next.outcome, before, query.permissionModes.join(","),
      host.factory.queries.length]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async liftsTheRepliesCeilingWithTheReportedLeaveOnlyWhenPlanFirstWasNotTurnedOnAgainWhileTheSwitchWasPendingAndThenReturnsItToPlan(replanned: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const requested = new RequestedSettings("claude", null, null, null, "acceptEdits", true);
    const ceiling = ModeCeiling.of([adapter], requested);
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow");
    const granted = Promise.withResolvers<void>();
    let grant = Number.NaN;
    listener.onPlanLeavingAsync = () => {
      grant = ceiling.grantLeave();
      granted.resolve();
      return Promise.resolve(true);
    };
    const record = listener.onPlanLeftAsync.bind(listener);
    listener.onPlanLeftAsync = async mode => {
      ceiling.leavePlan(mode, grant);
      await record(mode);
    };
    const gate = new GateStep();
    const held = new GateStep();
    const plan = { plan: "# Move the cache" };
    const query = new FakeClaudeQuery([SdkMessages.init("s-race", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", plan)], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", plan, "tu-1"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]), held,
      SdkMessages.success("s-race", "Done.")]);
    query.permissionModeGate = gate;
    host.factory.next = query;

    const running = adapter.runTurn(new TurnRequest(null, host.directory.path, "Plan", requested, null, [], null, null), listener, new AbortController().signal);
    await granted.promise;
    await query.permissionModeAsked.promise;
    const returning = replanned ? adapter.plansFirst(["s-race"]) : Promise.resolve();
    if (replanned)
      ceiling.planFirst();
    gate.open();
    await returning;
    held.open();
    const result = await running;

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify(["acceptEdits", replanned ? [0, true] : [ceiling.level, false]]), JSON.stringify([listener.leftPlans.join(","), [ceiling.level,
      ceiling.isPlanning]]));
    Assert.areEqual(JSON.stringify([replanned ? "acceptEdits,plan" : "acceptEdits", replanned ? 1 : 0]), JSON.stringify([query.permissionModes.join(","),
      listener.planReturns]));
    Assert.isTrue(replanned || ceiling.level > 0, `The approved leave left the ceiling at ${ceiling.level}.`);
  }

  @TestMethod
  @TestData(false, false)
  @TestData(false, true)
  @TestData(true, false)
  @TestData(true, true)
  public async leavesPlanForTheTurnsModeAndReportsItOnceItsPlanIsApprovedAfterPlanFirstReturnedItsRunningQueryToPlan(refused: boolean,
    told: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow");
    const gate = new GateStep();
    const plan = { plan: "# Move the cache" };
    const query = new FakeClaudeQuery([SdkMessages.init("s-mid", "none", null, []), gate,
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", plan)], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", plan, "tu-1"), ...told ? [SdkMessages.modeStatus("s-mid", "default")] : [],
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      SdkMessages.success("s-mid", "Done.")]);
    host.factory.next = query;
    const started = Promise.withResolvers<void>();
    const record = listener.onStartedAsync.bind(listener);
    listener.onStartedAsync = async start => {
      await record(start);
      started.resolve();
    };

    const running = adapter.runTurn(new TurnRequest(null, host.directory.path, "Go", new RequestedSettings("claude", null, null, null, "acceptEdits", false),
      null, [], null, null), listener, new AbortController().signal);
    await started.promise;
    await adapter.plansFirst(["s-mid"]);
    if (refused)
      query.permissionModeFailures.set("acceptEdits", new Error("Mode refused"));
    gate.open();
    const result = await running;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(refused ? "plan|" : "plan,acceptEdits|acceptEdits", `${query.permissionModes.join(",")}|${listener.leftPlans.join(",")}`);
    Assert.areEqual(JSON.stringify(refused ? [Resources.formatClaudePlanModeKept("Mode refused")] : []),
      JSON.stringify(listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
  }

  @TestMethod
  public async opensANewQueryInPlanForAPlanFirstTurnOnASessionWhoseQueryLeftPlanAndReusesOneThatStayedInPlan(): Promise<void> {
    const run = async (decision: string): Promise<string> => {
      using host = new ClaudeTestHost();
      const adapter = host.createAdapter();
      const listener = new RecordingTurnListener();
      listener.decisions.push(decision);
      const result = decision === "allow" ? SdkMessages.toolResult("tu-1", "User has approved your plan.") : SdkMessages.toolResult("tu-1", "Denied.", true);
      const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-warm", "none", null, []),
        SdkMessages.taskStarted("s-warm", "server", undefined, true, "npm start"),
        SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Tidy" })], "claude-opus-5"),
        new ToolAskStep("ExitPlanMode", { plan: "# Tidy" }, "tu-1"), SdkMessages.user("22222222-2222-2222-2222-222222222222", [result]),
        new StampedStep(SdkMessages.success("s-warm", "Planned")), new WaitForInputStep(), new StampedStep(SdkMessages.success("s-warm", "Again")),
        new WaitForCloseStep()]);
      host.factory.next = warm;
      host.factory.queued.push(new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-warm", "none", null, []),
        new StampedStep(SdkMessages.success("s-warm", "Again")), new WaitForCloseStep()]));
      const request = (resume: string | null): TurnRequest => new TurnRequest(null, host.directory.path, "Plan",
        new RequestedSettings("claude", null, null, null, "bypassPermissions", true), resume, [], null, null);

      await adapter.runTurn(request(null), listener, new AbortController().signal);
      const next = await adapter.runTurn(request("s-warm"), listener, new AbortController().signal);
      await adapter.shutdown();
      return [next.outcome, host.factory.queries.length, warm.permissionModes.join(","), host.factory.optionsList.map(t => String(t.permissionMode)).join(",")].join(":");
    };

    Assert.areEqual(`${TurnOutcome.Completed}:2:bypassPermissions:plan,plan`, await run("allow"));
    Assert.areEqual(`${TurnOutcome.Completed}:1::plan`, await run("deny"));
  }

  @TestMethod
  public async returnsAQueryToPlanBeforeItsTurnGoesOnWhenPlanFirstWasTurnedOnBetweenAPlansApprovalAndItsEndAndRunsTheNextPlanFirstTurnInIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const edit = new ToolAskStep("Edit", { file_path: "a.txt" }, "tu-2");
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-between", "none", null, []), ...ClaudeAdapterTests.approvedPlan(), edit,
      new StampedStep(SdkMessages.success("s-between", "Planned")), new WaitForInputStep(), new StampedStep(SdkMessages.success("s-between", "Again")),
      new WaitForCloseStep()]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.leavesPlan = false;
    listener.decisions.push("allow", "deny");
    const modes: string[] = [];
    const decide = listener.onApprovalRequested.bind(listener);
    listener.onApprovalRequested = (ask, signal) => {
      modes.push(query.permissionModes.join(","));
      return decide(ask, signal);
    };

    const first = await adapter.runTurn(ClaudeAdapterTests.planRequest(host, null), listener, new AbortController().signal);
    const next = await adapter.runTurn(ClaudeAdapterTests.planRequest(host, "s-between"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify(["", "plan"]), JSON.stringify(modes));
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, 1, "plan", 1, ""]),
      JSON.stringify([first.outcome, next.outcome, host.factory.queries.length, query.permissionModes.join(","), listener.planReturns, listener.leftPlans.join(",")]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async stopsATurnWhoseQueryCantReturnToPlanAfterAnApprovalThatNoLongerCounts(unanswered: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    const query = new FakeClaudeQuery([SdkMessages.init("s-stuck", "none", null, []), ...ClaudeAdapterTests.approvedPlan(), new WaitForCloseStep()]);
    if (unanswered)
      query.permissionModeHangs.add("plan");
    else
      query.permissionModeFailures.set("plan", new Error("Mode refused"));
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.leavesPlan = false;
    listener.decisions.push("allow");

    const result = await adapter.runTurn(ClaudeAdapterTests.planRequest(host, null), listener, new AbortController().signal);
    await Wait.until(() => query.closeCount === 1, "The query that couldn't return to plan was not closed.");
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual(Resources.formatClaudePlanModeRefused(unanswered ? Resources.formatClaudeModeSwitchTimedOut(Resources.claudePlanModeName, 50) : "Mode refused"),
      listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
  }

  @TestMethod
  public async leavesTheModeOfATurnStoppedAsItsApprovedPlanEndsAlone(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([SdkMessages.init("s-stopped", "none", null, []), ...ClaudeAdapterTests.approvedPlan(), new WaitForInterruptStep(),
      SdkMessages.failure("s-stopped", "error_during_execution", ["interrupted"])]);
    host.factory.next = query;
    const stop = new AbortController();
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow");
    listener.onPlanLeavingAsync = () => {
      stop.abort();
      return Promise.resolve(false);
    };

    const result = await adapter.runTurn(ClaudeAdapterTests.planRequest(host, null), listener, stop.signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, 0]), JSON.stringify([result.outcome, query.permissionModes.length]));
  }

  @TestMethod
  public async returnsAWakesQueryToPlanWhenPlanFirstWasTurnedOnBetweenItsPlansApprovalAndItsEnd(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-woke", "none", null, []),
      SdkMessages.taskStarted("s-woke", "server", undefined, true, "npm start"), new StampedStep(SdkMessages.success("s-woke", "Started")),
      SdkMessages.taskNotification("s-woke", "server", "completed", host.directory.resolve("missing.output")), ...ClaudeAdapterTests.approvedPlan(),
      SdkMessages.success("s-woke", "Planned"), new WaitForCloseStep()]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, true);
    const follower = new RecordingTurnListener();
    follower.leavesPlan = false;
    follower.decisions.push("allow");
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(ClaudeAdapterTests.planRequest(host, null), listener, new AbortController().signal);
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "plan"]), JSON.stringify([reply.outcome, query.permissionModes.join(",")]));
  }

  @TestMethod
  public async returnsAQueryThatLeftPlanToPlanBeforeAWakeWhoseMemberPlansFirstAgainRunsAndLeavesItOnceThatPlanIsApproved(): Promise<void> {
    const run = async (planFirst: boolean): Promise<string> => {
      using host = new ClaudeTestHost();
      const adapter = host.createAdapter();
      const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-wake", "none", null, []),
        SdkMessages.taskStarted("s-wake", "server", undefined, true, "npm start"),
        SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Tidy" })], "claude-opus-5"),
        new ToolAskStep("ExitPlanMode", { plan: "# Tidy" }, "tu-1"),
        SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
        new StampedStep(SdkMessages.success("s-wake", "Planned")),
        SdkMessages.taskNotification("s-wake", "server", "completed", host.directory.resolve("missing.output")),
        SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "ExitPlanMode", { plan: "# Restart" })], "claude-opus-5"),
        new ToolAskStep("ExitPlanMode", { plan: "# Restart" }, "tu-2"),
        SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "User has approved your plan.")]),
        SdkMessages.success("s-wake", "Restarted"), new WaitForCloseStep()]);
      host.factory.next = warm;
      const listener = new RecordingTurnListener();
      listener.decisions.push("allow");
      listener.wakeTurn = new WakeTurn({}, planFirst);
      const follower = new RecordingTurnListener();
      follower.decisions.push("allow");
      let asked = String.empty;
      const decide = follower.onApprovalRequested.bind(follower);
      follower.onApprovalRequested = (ask, signal) => {
        asked = warm.permissionModes.join(",");
        return decide(ask, signal);
      };
      const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

      await adapter.runTurn(new TurnRequest(null, host.directory.path, "Plan", new RequestedSettings("claude", null, null, null, "acceptEdits", true), null, [],
        null, null), listener, new AbortController().signal);
      const reply = await woken;
      await adapter.shutdown();
      return [reply.outcome, asked, warm.permissionModes.join(",")].join(":");
    };

    Assert.areEqual(`${TurnOutcome.Completed}:acceptEdits,plan:acceptEdits,plan,acceptEdits`, await run(true));
    Assert.areEqual(`${TurnOutcome.Completed}:acceptEdits:acceptEdits`, await run(false));
  }

  @TestMethod
  public async leavesThePlanAWakeThatDoesntPlanFirstWasReturnedToMidWakeOnceThatPlanIsApprovedAndReportsTheModeItLeftFor(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-mid-wake", "none", null, []),
      SdkMessages.taskStarted("s-mid-wake", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-mid-wake", "Started")),
      SdkMessages.taskNotification("s-mid-wake", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "ExitPlanMode", { plan: "# Restart" })], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", { plan: "# Restart" }, "tu-2"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "User has approved your plan.")]),
      SdkMessages.success("s-mid-wake", "Restarted"), new WaitForCloseStep()]);
    host.factory.next = warm;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false);
    const follower = new RecordingTurnListener();
    follower.decisions.push("allow");
    let before = String.empty;
    const decide = follower.onApprovalRequested.bind(follower);
    follower.onApprovalRequested = async (ask, signal) => {
      await adapter.plansFirst(["s-mid-wake"]);
      before = warm.permissionModes.join(",");
      return await decide(ask, signal);
    };
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, "acceptEdits", false), null, [],
      null, null), listener, new AbortController().signal);
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(`${TurnOutcome.Completed}|plan|plan,acceptEdits|acceptEdits`, [reply.outcome, before, warm.permissionModes.join(","),
      follower.leftPlans.join(",")].join("|"));
  }

  @TestMethod
  public async putsAQueryThatNeverPlannedInPlanBeforeAWakeWhoseMemberHadPlanFirstTurnedOnRunsAndLeavesItOnceThatPlanIsApproved(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-never", "none", null, []),
      SdkMessages.taskStarted("s-never", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-never", "Started")),
      SdkMessages.taskNotification("s-never", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Restart" })], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", { plan: "# Restart" }, "tu-1"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      SdkMessages.success("s-never", "Restarted"), new WaitForCloseStep()]);
    host.factory.next = warm;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, true);
    const follower = new RecordingTurnListener();
    follower.decisions.push("allow");
    let asked = String.empty;
    const decide = follower.onApprovalRequested.bind(follower);
    follower.onApprovalRequested = (ask, signal) => {
      asked = warm.permissionModes.join(",");
      return decide(ask, signal);
    };
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, "acceptEdits", false), null, [],
      null, null), listener, new AbortController().signal);
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual("acceptEdits", String(host.factory.lastOptions?.permissionMode));
    Assert.areEqual("plan|plan,acceptEdits", `${asked}|${warm.permissionModes.join(",")}`);
  }

  @TestMethod
  public async leavesAPlanFirstWakesPlanForTheModeTheChatHoldsWhenTheWakeStarts(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-never", "none", null, []),
      SdkMessages.taskStarted("s-never", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-never", "Started")),
      SdkMessages.taskNotification("s-never", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Restart" })], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", { plan: "# Restart" }, "tu-1"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      SdkMessages.success("s-never", "Restarted"), new WaitForCloseStep()]);
    host.factory.next = warm;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, true, undefined, Resources.defaultPermissionMode);
    const follower = new RecordingTurnListener();
    follower.decisions.push("allow");
    let asked = String.empty;
    const decide = follower.onApprovalRequested.bind(follower);
    follower.onApprovalRequested = (ask, signal) => {
      asked = warm.permissionModes.join(",");
      return decide(ask, signal);
    };
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, "acceptEdits", false), null, [],
      null, null), listener, new AbortController().signal);
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual("acceptEdits", String(host.factory.lastOptions?.permissionMode));
    Assert.areEqual(`plan|plan,${Resources.defaultPermissionMode}`, `${asked}|${warm.permissionModes.join(",")}`);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async stopsAWakeWhoseMemberPlansFirstWhenClaudeRefusesToReturnToPlanOrDoesntAnswerInTime(unanswered: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    const gate = new GateStep();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-refused", "none", null, []),
      SdkMessages.taskStarted("s-refused", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-refused", "Started")), gate,
      SdkMessages.taskNotification("s-refused", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Restarting")], "claude-opus-5"),
      new WaitForInterruptStep(), SdkMessages.failure("s-refused", "error_during_execution", ["interrupted"]), new WaitForCloseStep()]);
    host.factory.next = warm;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, true);
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, "acceptEdits", false), null, [],
      null, null), listener, new AbortController().signal);
    if (unanswered)
      warm.permissionModeHangs.add("plan");
    else
      warm.permissionModeFailures.set("plan", new Error("Mode refused"));
    const decided = host.factory.lastOptions?.hooks?.PreToolUse?.[0]?.hooks[0]?.({ hook_event_name: "PreToolUse", session_id: "s-refused",
      transcript_path: String.empty, cwd: host.directory.path, tool_name: "Edit", tool_input: { file_path: "server.ts" }, tool_use_id: "tu-refused" },
    "tu-refused", { signal: new AbortController().signal });
    gate.open();
    const reply = await woken;
    const answer = await decided;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Interrupted, reply.outcome);
    Assert.isTrue(JSON.stringify(answer).includes(Resources.claudeUnownedToolDenied), JSON.stringify(answer));
    Assert.areEqual(0, warm.permissionModes.length);
    Assert.areEqual(JSON.stringify([Resources.formatClaudePlanModeRefused(unanswered
      ? Resources.formatClaudeModeSwitchTimedOut(Resources.claudePlanModeName, 50) : "Mode refused")]),
      JSON.stringify(follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
  }

  @TestMethod
  public async deniesAToolCallClaudeStartsOnItsOwnForAWakeStoppedWhileItsModeSwitchIsPendingEvenWhenTheSwitchThenSucceeds(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const switching = new GateStep();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-held", "none", null, []),
      SdkMessages.taskStarted("s-held", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-held", "Started")), gate,
      SdkMessages.taskNotification("s-held", "server", "completed", host.directory.resolve("missing.output")), new WaitForCloseStep()]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false);
    const stop = new AbortController();
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), stop.signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, Resources.bypassPermissionMode),
      null, [], null, null), listener, new AbortController().signal);
    query.permissionModeGate = switching;
    gate.open();
    await Wait.until(() => query.permissionModeAsks > 0, "the wake's mode switch never started");
    const decided = host.factory.lastOptions?.hooks?.PreToolUse?.[0]?.hooks[0]?.({ hook_event_name: "PreToolUse", session_id: "s-held",
      transcript_path: String.empty, cwd: host.directory.path, tool_name: "Edit", tool_input: { file_path: "server.ts" }, tool_use_id: "tu-held" },
    "tu-held", { signal: new AbortController().signal });
    const sent = query.inputs.length;
    stop.abort();
    switching.open();
    const answer = await decided;
    await Wait.within(woken, 5000, () => "the stopped wake never ended");
    await adapter.shutdown();

    Assert.areEqual(Resources.acceptEditsPermissionMode, query.permissionModes.join(","));
    Assert.areEqual(sent, query.inputs.length, JSON.stringify(query.inputs.slice(sent)));
    Assert.isTrue(JSON.stringify(answer).includes(Resources.claudeUnownedToolDenied), JSON.stringify(answer));
  }

  @TestMethod
  public async returnsAnOpenQueryOfANamedSessionToPlanAtOnceSoAWakeWhoseFirstActIsAnEditClaudeAllowsWithoutAskingRunsInPlan(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-push", "none", null, []),
      SdkMessages.taskStarted("s-push", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-push", "Started")), gate,
      SdkMessages.taskNotification("s-push", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "Edit", { file_path: "server.ts" })], "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Edited")]),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "ExitPlanMode", { plan: "# Restart" })], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", { plan: "# Restart" }, "tu-2"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "User has approved your plan.")]),
      SdkMessages.success("s-push", "Restarted"), new WaitForCloseStep()]);
    host.factory.next = warm;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, true);
    const follower = new RecordingTurnListener();
    follower.decisions.push("allow");
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, "acceptEdits", false), null, [],
      null, null), listener, new AbortController().signal);
    await adapter.plansFirst(["s-other"]);
    const untouched = warm.permissionModes.join(",");
    await adapter.plansFirst(["s-push"]);
    const before = warm.permissionModes.join(",");
    gate.open();
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual("|plan|plan,acceptEdits", [untouched, before, warm.permissionModes.join(",")].join("|"));
    Assert.areEqual("ExitPlanMode", follower.asks.map(t => t.nativeKind).join(","));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async logsAnOpenQueryThatStaysOutOfPlanWhenItsSessionPlansFirstAgainAndReturnsItThereWhenItWakes(unanswered: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20, 50, 40), undefined, log);
    const gate = new GateStep();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.taskStarted("s-kept", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-kept", "Started")), gate,
      SdkMessages.taskNotification("s-kept", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Planning")], "claude-opus-5"),
      SdkMessages.success("s-kept", "Planned"), new WaitForCloseStep()]);
    host.factory.next = warm;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, true);
    const woken = listener.wakeTurn.follow(new RecordingTurnListener(), new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, "acceptEdits", false), null, [],
      null, null), listener, new AbortController().signal);
    if (unanswered)
      warm.permissionModeHangs.add("plan");
    else
      warm.permissionModeFailures.set("plan", new Error("Mode refused"));
    const refused = await adapter.plansFirst(["s-kept"]);
    warm.permissionModeHangs.clear();
    warm.permissionModeFailures.clear();
    gate.open();
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual("s-kept", refused.join(","));
    Assert.areEqual("plan", warm.permissionModes.join(","));
    Assert.areEqual(JSON.stringify([Resources.formatClaudePlanModeNotReturned("s-kept", unanswered
      ? Resources.formatClaudeModeSwitchTimedOut(Resources.claudePlanModeName, 50) : "Mode refused")]),
      JSON.stringify(log.lines));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async switchesAQueryReturnedToPlanBackBeforeAWakeOnceItsMemberNoLongerPlansFirstOrNotesThatItStays(refused: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gate = new GateStep();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-back", "none", null, []),
      SdkMessages.taskStarted("s-back", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-back", "Started")), gate,
      SdkMessages.taskNotification("s-back", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("Restarted")], "claude-opus-5"),
      SdkMessages.success("s-back", "Restarted"), new WaitForCloseStep()]);
    host.factory.next = warm;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false);
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, "acceptEdits", false), null, [],
      null, null), listener, new AbortController().signal);
    await adapter.plansFirst(["s-back"]);
    if (refused)
      warm.permissionModeFailures.set("acceptEdits", new Error("Mode refused"));
    gate.open();
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual(refused ? "plan" : "plan,acceptEdits", warm.permissionModes.join(","));
    Assert.areEqual(JSON.stringify(refused ? [Resources.formatClaudePlanModeStayed("Mode refused")] : []),
      JSON.stringify(follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async switchesAQueryReturnedToPlanBackBeforeThePersonsNextMessageThatDoesntPlanFirstOrNotesThatItStays(refused: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-next", "none", null, []),
      SdkMessages.taskStarted("s-next", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-next", "Started")), new WaitForInputStep(), new StampedStep(SdkMessages.success("s-next", "Again")),
      new WaitForCloseStep()]);
    host.factory.next = warm;
    const request = (resume: string | null): TurnRequest => new TurnRequest(null, host.directory.path, "Go on",
      new RequestedSettings("claude", null, null, null, "acceptEdits", false), resume, [], null, null);
    const next = new RecordingTurnListener();

    await adapter.runTurn(request(null), new RecordingTurnListener(), new AbortController().signal);
    await adapter.plansFirst(["s-next"]);
    if (refused)
      warm.permissionModeFailures.set("acceptEdits", new Error("Mode refused"));
    const reply = await adapter.runTurn(request("s-next"), next, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual(1, host.factory.queries.length);
    Assert.areEqual(refused ? "|plan" : "|plan,acceptEdits", warm.modesAtInputs.join("|"));
    Assert.areEqual(refused ? "plan" : "plan,acceptEdits", warm.permissionModes.join(","));
    Assert.areEqual(JSON.stringify(refused ? [Resources.formatClaudePlanModeStayed("Mode refused")] : []),
      JSON.stringify(next.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
  }

  @TestMethod
  @TestData(true, false)
  @TestData(false, false)
  @TestData(true, true)
  @TestData(false, true)
  public async sendsPlanAgainOnceItsChatPlansFirstAfterASwitchBackClaudeDidntAnswerInTimeSinceItMayStillLandAndLeavesPlanForTheModeItLeft(pushed: boolean,
    toldLate: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    const gate = new GateStep();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-unsure", "none", null, []),
      SdkMessages.taskStarted("s-unsure", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-unsure", "Started")), new WaitForInputStep(),
      ...toldLate ? [SdkMessages.modeStatus("s-unsure", "plan")] : [], new StampedStep(SdkMessages.success("s-unsure", "Again")), gate,
      SdkMessages.taskNotification("s-unsure", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Restart" })], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", { plan: "# Restart" }, "tu-1"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      SdkMessages.success("s-unsure", "Restarted"), new WaitForCloseStep()]);
    host.factory.next = warm;
    const request = (resume: string | null): TurnRequest => new TurnRequest(null, host.directory.path, "Go on",
      new RequestedSettings("claude", null, null, null, "acceptEdits", false), resume, [], null, null);
    const next = new RecordingTurnListener();
    next.wakeTurn = new WakeTurn({}, true);
    const follower = new RecordingTurnListener();
    follower.decisions.push("allow");
    const woken = next.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(request(null), new RecordingTurnListener(), new AbortController().signal);
    await adapter.plansFirst(["s-unsure"]);
    warm.permissionModeHangs.add("acceptEdits");
    await adapter.runTurn(request("s-unsure"), next, new AbortController().signal);
    warm.permissionModeHangs.clear();
    if (pushed)
      await adapter.plansFirst(["s-unsure"]);
    const resent = warm.permissionModes.join(",");
    gate.open();
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual(`${pushed ? "plan,plan" : "plan"}|plan,plan,acceptEdits`, `${resent}|${warm.permissionModes.join(",")}`);
    Assert.areEqual(JSON.stringify([Resources.formatClaudePlanModeStayed(Resources.formatClaudeModeSwitchTimedOut(Resources.claudeAcceptEditsModeName, 50))]),
      JSON.stringify(next.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
    Assert.areEqual("ExitPlanMode", follower.asks.map(t => t.nativeKind).join(","));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async sendsTheModeOfThePersonsNextMessageThatDoesntPlanFirstOnAQueryWhosePushToPlanClaudeDidntAnswerInTimeOrNotesThatItMayStillPlan(refused: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20, 50, 40), undefined, log);
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-late", "none", null, []),
      SdkMessages.taskStarted("s-late", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-late", "Started")), new WaitForInputStep(), new StampedStep(SdkMessages.success("s-late", "Again")),
      new WaitForCloseStep()]);
    host.factory.next = warm;
    const request = (resume: string | null): TurnRequest => new TurnRequest(null, host.directory.path, "Go on",
      new RequestedSettings("claude", null, null, null, "acceptEdits", false), resume, [], null, null);
    const next = new RecordingTurnListener();

    await adapter.runTurn(request(null), new RecordingTurnListener(), new AbortController().signal);
    warm.permissionModeHangs.add("plan");
    await adapter.plansFirst(["s-late"]);
    warm.permissionModeHangs.clear();
    if (refused)
      warm.permissionModeFailures.set("acceptEdits", new Error("Mode refused"));
    const reply = await adapter.runTurn(request("s-late"), next, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual(1, host.factory.queries.length);
    const timedOut = Resources.formatClaudeModeSwitchTimedOut(Resources.claudePlanModeName, 50);
    Assert.areEqual(JSON.stringify([Resources.formatClaudePlanModeNotReturned("s-late", timedOut)]), JSON.stringify(log.lines));
    Assert.areEqual(refused ? "|" : "|acceptEdits", warm.modesAtInputs.join("|"));
    Assert.areEqual(JSON.stringify(refused ? [Resources.formatClaudePlanModeStayed("Mode refused")] : []),
      JSON.stringify(next.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async switchesAQueryWhoseApprovedPlanClaudeDidntLeaveToTheRequestedModeBeforeAWakeThatDoesntPlanFirst(refused: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    const gate = new GateStep();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-kept", "none", null, []),
      SdkMessages.taskStarted("s-kept", "server", undefined, true, "npm start"),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Serve" })], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", { plan: "# Serve" }, "tu-1"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      new StampedStep(SdkMessages.success("s-kept", "Planned")), gate,
      SdkMessages.taskNotification("s-kept", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.text("Restarted")], "claude-opus-5"),
      SdkMessages.success("s-kept", "Restarted"), new WaitForCloseStep()]);
    host.factory.next = warm;
    const listener = new RecordingTurnListener();
    listener.decisions.push("allow");
    listener.wakeTurn = new WakeTurn({}, false);
    const follower = new RecordingTurnListener();
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);
    if (refused)
      warm.permissionModeFailures.set("acceptEdits", new Error("Mode refused"));
    else
      warm.permissionModeHangs.add("acceptEdits");

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Plan", new RequestedSettings("claude", null, null, null, "acceptEdits", true), null, [],
      null, null), listener, new AbortController().signal);
    const kept = warm.permissionModes.join(",");
    warm.permissionModeHangs.clear();
    warm.permissionModeFailures.clear();
    gate.open();
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual("|acceptEdits", `${kept}|${warm.permissionModes.join(",")}`);
    Assert.areEqual(JSON.stringify([Resources.formatClaudePlanModeKept(refused ? "Mode refused" : Resources.formatClaudePlanModeTimedOut(50))]),
      JSON.stringify(listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
    Assert.areEqual(0, follower.details.filter(t => t.kind === DetailKind.Note).length);
  }

  @TestMethod
  public async notesThatClaudeKeptPlanModeForAnApprovedPlanFirstWakeOnceTheChatsRequestTimePasses(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    const gate = new GateStep();
    const warm = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-slow", "none", null, []),
      SdkMessages.taskStarted("s-slow", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-slow", "Started")), gate,
      SdkMessages.taskNotification("s-slow", "server", "completed", host.directory.resolve("missing.output")),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Restart" })], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", { plan: "# Restart" }, "tu-1"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      SdkMessages.success("s-slow", "Restarted"), new WaitForCloseStep()]);
    warm.permissionModeHangs.add("acceptEdits");
    host.factory.next = warm;
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, true);
    const follower = new RecordingTurnListener();
    follower.decisions.push("allow");
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Start", new RequestedSettings("claude", null, null, null, "acceptEdits", false), null, [],
      null, null), listener, new AbortController().signal);
    gate.open();
    const reply = await woken;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, reply.outcome);
    Assert.areEqual("plan", warm.permissionModes.join(","));
    Assert.areEqual(JSON.stringify([Resources.formatClaudePlanModeKept(Resources.formatClaudePlanModeTimedOut(50))]),
      JSON.stringify(follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
  }

  @TestMethod
  public async keepsPlanModeAndApprovesNothingForAnExitPlanModeSuccessThePersonWasntAskedAboutAsInBypass(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const query = new FakeClaudeQuery([SdkMessages.init("s-bypass", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", { plan: "# Skip asking" })], "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")]),
      SdkMessages.success("s-bypass", "Done.")]);
    host.factory.next = query;

    await adapter.runTurn(new TurnRequest(null, host.directory.path, "Plan", new RequestedSettings("claude", null, null, null, "bypassPermissions", true), null, [],
      null, null), listener, new AbortController().signal);

    Assert.areEqual("plan:true", `${String(host.factory.lastOptions?.permissionMode)}:${String(host.factory.lastOptions?.allowDangerouslySkipPermissions)}`);
    Assert.areEqual(0, listener.asks.length);
    Assert.areEqual(0, query.permissionModes.length);
    Assert.areEqual("Skip asking:false", listener.details.filter(t => t.kind === DetailKind.Plan)
      .map(t => `${ReplyPlan.fromJson(t.payload).title}:${ReplyPlan.fromJson(t.payload).approved}`).join(","));
  }

  @TestMethod
  public async sendsASpeedOnlyForAListedModelThatListsItListingTheModelsFirstWhenItHasnt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const account = host.createProvider();
    const catalogs: string[] = [];
    adapter.readSpeedCatalogAsync = async (provider, read) => {
      const list = await read();
      catalogs.push([provider.id, ...list.models.map(t => t.id)].join());
      return list;
    };
    const listing = new FakeClaudeQuery([]);
    listing.models = [
      { value: "opus", displayName: "Opus", description: "Fast", supportsFastMode: true },
      { value: "sonnet", displayName: "Sonnet", description: "Standard only", supportsFastMode: false }
    ];
    const turn = (): FakeClaudeQuery => new FakeClaudeQuery([SdkMessages.init("s-8", "none", null, []) as SDKSystemMessage, SdkMessages.success("s-8", "ok") as SDKResultMessage]);
    host.factory.next = listing;
    host.factory.queued.push(turn(), turn(), turn());
    const run = async (model: string): Promise<string> => {
      await adapter.runTurn(host.createRequest("Hi", account, null, model, null, "fast"), new RecordingTurnListener(), new AbortController().signal);
      return JSON.stringify(host.factory.lastOptions?.settings);
    };

    Assert.areEqual(JSON.stringify({ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS }), await run("sonnet"));
    Assert.areEqual(JSON.stringify({ fastMode: true, spinnerTipsOverride: ClaudeAdapterTests.TIPS }), await run("opus"));
    Assert.areEqual(JSON.stringify({ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS }), await run("unlisted"));
    Assert.areEqual(4, host.factory.queries.length);
    Assert.areEqual("acc-1,opus,sonnet", catalogs.join());
  }

  @TestMethod
  public async dropsTheChosenSpeedWhenListingTheProvidersModelsAtTheTurnFails(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listing = new FakeClaudeQuery([]);
    listing.modelsFailure = new Error("listing failed");
    host.factory.next = listing;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-9", "none", null, []) as SDKSystemMessage, SdkMessages.success("s-9", "ok") as SDKResultMessage]));

    const result = await adapter.runTurn(host.createRequest("Hi", host.createProvider(), null, "opus", null, "fast"), new RecordingTurnListener(),
      new AbortController().signal);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify({ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS }), JSON.stringify(host.factory.lastOptions?.settings));
  }

  @TestMethod
  public async endsATurnAsStoppedWhenStopComesBeforeOrDuringTheListingOfModelsForItsSpeed(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(host.environment, host.command, new ProviderTimings(5000, 5000, 5000, 200, 1000, 300, 500, 500, 200, 1, 20, 50, 40));
    const listing = new FakeClaudeQuery([]);
    listing.modelsHang = true;
    host.factory.next = listing;
    const stop = new AbortController();

    const during = adapter.runTurn(host.createRequest("Hi", null, null, "opus", null, "fast"), new RecordingTurnListener(), stop.signal);
    stop.abort();
    const results = [await during, await adapter.runTurn(host.createRequest("Hi", null, null, "opus", null, "fast"), new RecordingTurnListener(), stop.signal)];

    Assert.areEqual("Interrupted,Interrupted", results.map(t => t.outcome).join(","));
    Assert.areEqual("null,null", results.map(t => String(t.error)).join(","));
    Assert.areEqual("1,1", [host.factory.queries.length, adapter.activeRunCount].join(","));
    host.timer.advance(200);
    await Wait.until(() => adapter.activeRunCount === 0, "The adapter still had an active run.");
  }

  @TestMethod
  public async listsAsAModelsDefaultTheEffortItsSessionReportedWhenNoneWasSentFromItsInitOrElseItsAppliedSettings(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const models: ModelInfo[] = [
      { value: "sonnet", displayName: "Sonnet", description: "Alias", resolvedModel: "claude-sonnet-5", supportedEffortLevels: ["low", "medium", "high"] },
      { value: "opus", displayName: "Opus", description: "Other", supportedEffortLevels: ["low", "medium", "high"] },
      { value: "plain", displayName: "Plain", description: "Same model, levels unlisted", resolvedModel: "claude-sonnet-5" }
    ];
    const list = async (owner: Provider | null): Promise<readonly string[]> => {
      host.factory.next = new FakeClaudeQuery([]);
      host.factory.next.models = models;
      return (await adapter.listModels(owner)).models.map(t => String(t.defaultEffort));
    };
    const run = async (effort: string | null, reported: EffortLevel | null, applied: unknown = undefined): Promise<void> => {
      host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-5", "none", reported, []), SdkMessages.success("s-5", "ok")]);
      host.factory.next.settingsResult = { applied: { effort: applied } };
      await adapter.runTurn(host.createRequest("Hi", provider, null, null, effort), new RecordingTurnListener(), new AbortController().signal);
    };

    Assert.areEqual("null,null,null", (await list(provider)).join(","));
    await run("high", "high");
    Assert.areEqual("null,null,null", (await list(provider)).join(","));
    await run(null, "medium");
    Assert.areEqual("medium,null,null", (await list(provider)).join(","));
    Assert.areEqual("null,null,null", (await list(null)).join(","));
    await run("low", "low");
    await run(null, null);
    Assert.areEqual("medium,null,null", (await list(provider)).join(","));
    await run(null, "max");
    Assert.areEqual("null,null,null", (await list(provider)).join(","));
    await run(null, null, "low");
    Assert.areEqual("low,null,null", (await list(provider)).join(","));
    await run(null, "high", "low");
    Assert.areEqual("high,null,null", (await list(provider)).join(","));
  }

  @TestMethod
  public async reportsStreamFailuresWithTheStderrTail(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([SdkMessages.init("s-3", "none", null, []), new FailureStep(new Error("stream broke"))]);
    query.stderrLines.push("first line\n", "second line\n");
    query.closeFailure = new Error("already closed");
    host.factory.next = query;

    const result = await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual("stream broke\n[stderr]\nfirst line\nsecond line\n", result.error);
    Assert.areEqual("s-3", result.nativeSessionId);
  }

  @TestMethod
  public async finishesEachOfClaudesEventsBeforeHandlingTheNextWhileItsDetailIsHeld(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-held", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.text("One")], "claude-opus-5"),
      SdkMessages.assistant("22222222-2222-2222-2222-222222222222", [SdkMessages.text("Two")], "claude-opus-5"),
      SdkMessages.success("s-held", "Two")]);
    const listener = new RecordingTurnListener();
    const release = Promise.withResolvers<void>();
    listener.heldDetail = release.promise;

    try {
      const running = adapter.runTurn(host.createRequest("Hi"), listener, new AbortController().signal);
      await Wait.until(() => listener.details.length > 0, "Claude's first detail did not reach the listener.");
      const held = [listener.texts.join(), listener.finishedDetails.length];
      release.resolve();
      const result = await running;

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(JSON.stringify(["One", 0]), JSON.stringify(held));
      Assert.areEqual("One,Two", listener.texts.join());
      Assert.areEqual("One,Two", listener.finishedDetails.map(t => t.text).join());
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async interruptsOnAbortKeepingTheTextWrittenAndTreatsLaterFailuresAsInterruptionsWithoutANote(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([SdkMessages.init("s-4", "none", null, []),
      SdkMessages.assistant("44444444-4444-4444-4444-444444444444", [SdkMessages.text("Here is half an answer")], "claude-opus-5"), new WaitForInterruptStep(),
      SdkMessages.failure("s-4", "error_during_execution", ["[ede_diagnostic] killed"])]);
    host.factory.next = query;
    const controller = new AbortController();
    const listener = new RecordingTurnListener();

    const running = adapter.runTurn(host.createRequest("Hi"), listener, controller.signal);
    await Wait.until(() => listener.details.some(t => t.kind === DetailKind.Text), "The listener did not see a text detail.");
    controller.abort();
    const result = await running;

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.isNull(result.error);
    Assert.areEqual(1, query.interruptCount);
    Assert.areEqual("Here is half an answer", listener.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(""));
    Assert.areEqual(0, listener.details.filter(t => t.kind === DetailKind.Note).length);
  }

  @TestMethod
  public async abortsTheProcessWhenTheInterruptIsRefused(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([SdkMessages.init("s-6", "none", null, []), new WaitForInterruptStep(), SdkMessages.success("s-6", "never")]);
    query.interruptFailure = new Error("no interrupt");
    host.factory.next = query;

    const stop = new AbortController();
    const listener = new RecordingTurnListener();
    const onStarted = listener.onStartedAsync.bind(listener);
    listener.onStartedAsync = start => {
      stop.abort();
      return onStarted(start);
    };

    const result = await adapter.runTurn(host.createRequest("Hi"), listener, stop.signal);

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.isTrue(query.options?.abortController?.signal.aborted ?? false);
    Assert.areEqual(0, query.interruptCount);
  }

  @TestMethod
  public async startsNoQueryForAListOrATurnWhoseEnvironmentIsStillBeingReadWhenItShutsDown(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const read = Promise.withResolvers<void>();
    host.starter.reading = read.promise;
    const listing = Assert.throwsAsync(() => adapter.listModels(null), ProviderStoppedException);
    const running = Assert.throwsAsync(() => adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal), ProviderStoppedException);
    await Wait.until(() => host.starter.reads >= 2, "The starter did not read Claude's output twice.");

    await adapter.shutdown();
    read.resolve();

    Assert.areEqual(Resources.formatStoppedForShutdown("Claude Code"), (await listing).message);
    Assert.areEqual(Resources.formatStoppedForShutdown("Claude Code"), (await running).message);
    Assert.areEqual(0, host.factory.queries.length);
    Assert.areEqual(0, adapter.activeRunCount);
  }

  @TestMethod
  public async startsNoQueryForATurnStillTellingItsMemoryWasNotPlacedWhenItShutsDown(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter(undefined, undefined, undefined, host.directory.resolve("home"));
    const provider = host.createProvider("acc-1", "work");
    const blocked = host.directory.resolve("data", "file");
    mkdirSync(host.directory.resolve("data"), { recursive: true });
    writeFileSync(blocked, "not a folder");
    const request = host.createRequest("Hi", provider);
    const listener = new RecordingTurnListener();
    const told = Promise.withResolvers<void>();
    listener.heldDetail = told.promise;
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    const running = Assert.throwsAsync(() => adapter.runTurn(new TurnRequest(provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null, {}, false,
      null, [], null, () => false, SharedMcpValues.none, null, false, null, false, null, [], new TurnMemory(join(blocked, "t1"), true, [])), listener,
      new AbortController().signal), ProviderStoppedException);
    await Wait.until(() => listener.details.length === 1, "The turn did not tell that its memory was not placed.");

    await adapter.shutdown();
    told.resolve();

    Assert.areEqual(Resources.formatStoppedForShutdown("Claude Code"), (await running).message);
    Assert.isTrue(listener.texts[0]?.startsWith(Resources.formatClaudeMemoryUnplaced("").trimEnd()) ?? false, listener.texts.join("\n"));
    Assert.areEqual(0, host.factory.queries.length);
    Assert.areEqual(0, adapter.activeRunCount);
  }

  @TestMethod
  public async startsNoQueryForATurnStillListingTheModelsForItsSpeedWhenItShutsDown(): Promise<void> {
    using host = new ClaudeTestHost();
    const query = new FakeClaudeQuery([]);
    query.modelsHang = true;
    host.factory.next = query;
    const adapter = host.createAdapter(host.environment, host.command, new ProviderTimings(5000, 5000, 5000, 200, 1000, 300, 500, 500, 200, 1, 20));
    const running = Assert.throwsAsync(() => adapter.runTurn(host.createRequest("Hi", null, null, "opus", null, "fast"), new RecordingTurnListener(),
      new AbortController().signal), Error);
    await Wait.until(() => adapter.activeRunCount === 1, "The adapter did not have an active run.");

    await adapter.shutdown();
    host.timer.advance(200);

    Assert.areEqual(Resources.formatStoppedForShutdown("Claude Code"), (await running).message);
    Assert.areEqual(1, host.factory.queries.length);
    Assert.areEqual(0, adapter.activeRunCount);
  }

  @TestMethod
  public async shutsDownActiveRuns(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([SdkMessages.init("s-5", "none", null, []), new WaitForInterruptStep(), SdkMessages.success("s-5", "late")]);
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    const running = adapter.runTurn(host.createRequest("Hi"), listener, new AbortController().signal);
    await Wait.until(() => adapter.activeRunCount === 1, "The adapter did not have an active run.");
    await adapter.shutdown();
    const result = await running;

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(1, query.interruptCount);
    Assert.areEqual(0, adapter.activeRunCount);
  }

  @TestMethod
  public async sendsCompactAsThePromptToAResumedSessionAndSaysThereIsNothingToCompactWhenTheResumeFails(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const request = (resume: string | null): TurnRequest => new TurnRequest(null, host.directory.path, "Continue", new RequestedSettings("claude", null, null), resume, [],
      null, "full transcript", {}, true);
    const missing = new FakeClaudeQuery([SdkMessages.failure("gone", "error_during_execution", ["No conversation found with session ID: gone"])]);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.compactBoundary("s-1", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"), SdkMessages.success("s-1", "ok")]);
    host.factory.queued.push(missing);
    const listener = new RecordingTurnListener();

    const compacted = await adapter.runTurn(request("s-1"), listener, new AbortController().signal);
    const lost = new RecordingTurnListener();
    const restarted = await adapter.runTurn(request("gone"), lost, new AbortController().signal);
    const unresumed = new RecordingTurnListener();
    const sessionless = await adapter.runTurn(request(null), unresumed, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Completed, compacted.outcome);
    Assert.isTrue(listener.texts.includes("Claude Code compacted its context."));
    Assert.areEqual(TurnOutcome.Completed, restarted.outcome);
    Assert.isNull(restarted.nativeSessionId);
    Assert.isTrue(lost.texts.includes("There's no session to compact."));
    Assert.areEqual(TurnOutcome.Completed, sessionless.outcome);
    Assert.isNull(sessionless.nativeSessionId);
    Assert.areEqual(JSON.stringify(["There's no session to compact."]), JSON.stringify(unresumed.texts));
    Assert.areEqual("/compact,/compact", host.factory.promptTexts.join(","));
  }

  @TestMethod
  public async keepsASessionsPlanWhenAnEffortChangeOpensAnotherQueryOnItSoAnEarlierTaskStillUpdates(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const created = SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Task #1 created successfully: Fix the bug")]);
    created.tool_use_result = { task: { id: "1", subject: "Fix the bug" } };
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-plan", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "TaskCreate", { subject: "Fix the bug" })], "claude-opus-5"),
      created, SdkMessages.success("s-plan", "Planned.")]);
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-plan", "none", null, []),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "TaskUpdate", { taskId: "1", status: "completed" })], "claude-opus-5"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "Updated task #1 status")]),
      SdkMessages.success("s-plan", "Done.")]));
    const request = (prompt: string, effort: string, resume: string | null): TurnRequest =>
      new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("claude", null, effort), resume, [], null, null);

    const first = await adapter.runTurn(request("Plan", "low", null), new RecordingTurnListener(), new AbortController().signal);
    const listener = new RecordingTurnListener();
    await adapter.runTurn(request("Continue", "high", first.nativeSessionId), listener, new AbortController().signal);

    Assert.areEqual("low,high", host.factory.optionsList.map(t => t.effort).join(","));
    Assert.areEqual("Fix the bug:Completed", listener.details.filter(t => t.kind === DetailKind.Plan)
      .map(t => ReplyPlan.fromJson(t.payload).steps.map(u => `${u.text}:${u.status}`).join()).join("|"));
  }

  @TestMethod
  public async keepsOnlyTheMostRecentlyUsedSessionsPlansSoOneLongUnusedNoLongerUpdatesItsEarlierTasks(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const created = SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Task #1 created successfully: Fix the bug")]);
    created.tool_use_result = { task: { id: "1", subject: "Fix the bug" } };
    const update = (session: string): FakeClaudeQuery => new FakeClaudeQuery([SdkMessages.init(session, "none", null, []),
      SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("tu-2", "TaskUpdate", { taskId: "1", status: "completed" })], "claude-opus-5"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("tu-2", "Updated task #1 status")]), SdkMessages.success(session, "Done.")]);
    const plan = (session: string): FakeClaudeQuery => new FakeClaudeQuery([SdkMessages.init(session, "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "TaskCreate", { subject: "Fix the bug" })], "claude-opus-5"),
      created, SdkMessages.success(session, "Planned.")]);
    const run = async (resume: string | null, effort: string): Promise<number> => {
      const listener = new RecordingTurnListener();
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "Go", new RequestedSettings("claude", null, effort), resume, [], null, null), listener,
        new AbortController().signal);
      return listener.details.filter(t => t.kind === DetailKind.Plan).length;
    };

    host.factory.next = plan("s-old");
    host.factory.queued.push(plan("s-dropped"), new FakeClaudeQuery([SdkMessages.init("s-old", "none", null, []), SdkMessages.success("s-old", "ok")]));
    for (let index = 1; index < Resources.maximumClaudePlans; index++)
      host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init(`s-${index}`, "none", null, []), SdkMessages.success(`s-${index}`, "ok")]));
    host.factory.queued.push(update("s-old"), update("s-dropped"));
    await run(null, "low");
    await run(null, "low");
    await run("s-old", "medium");
    for (let index = 1; index < Resources.maximumClaudePlans; index++)
      await run(null, "low");

    Assert.areEqual("1,0", [await run("s-old", "high"), await run("s-dropped", "high")].join(","));
  }

  @TestMethod
  public async startsAFreshSessionWithoutForkingWhenTheForkCannotResume(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([SdkMessages.failure("gone", "error_during_execution", ["No message found with message.uuid of: entry-1"])]);
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("fresh", "none", null, []), SdkMessages.success("fresh", "ok")]));
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(ClaudeAdapterTests.resumeRequest(host, "gone", "full transcript", "entry-1"), listener, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("fresh", result.nativeSessionId);
    Assert.areEqual(JSON.stringify(["gone", "entry-1", true]),
      JSON.stringify([host.factory.optionsList[0]?.resume, host.factory.optionsList[0]?.resumeSessionAt, host.factory.optionsList[0]?.forkSession]));
    Assert.areEqual(JSON.stringify([null, null, null]),
      JSON.stringify([host.factory.optionsList[1]?.resume ?? null, host.factory.optionsList[1]?.resumeSessionAt ?? null, host.factory.optionsList[1]?.forkSession ?? null]));
    Assert.areEqual("Continue,full transcript", host.factory.promptTexts.join(","));
    Assert.isTrue(listener.texts[0]?.startsWith("The native session could not be resumed, so a fresh one was started") ?? false);
    Assert.areEqual(JSON.stringify({ source: "resume", nativeSessionId: "gone" }), JSON.stringify(listener.details[0]?.payload));
  }

  @TestMethod
  public async startsAFreshSessionOnTheFreshPromptWhenTheResumeFailsAndResumesItNext(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const missing = new FakeClaudeQuery([SdkMessages.failure("gone", "error_during_execution", ["No conversation found with session ID: gone"])]);
    host.factory.next = missing;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("fresh", "none", null, []), SdkMessages.success("fresh", "ok")]),
      new FakeClaudeQuery([SdkMessages.failure("lost", "error_during_execution", ["No conversation found with session ID: lost"])]),
      new FakeClaudeQuery([SdkMessages.init("fresh", "none", null, []), SdkMessages.success("fresh", "ok")]),
      new FakeClaudeQuery([SdkMessages.init("fresh", "none", null, []), SdkMessages.success("fresh", "again")]));
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(ClaudeAdapterTests.resumeRequest(host, "gone"), listener, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("fresh", result.nativeSessionId);
    Assert.isFalse(listener.starts[0]?.resumedNativeSession ?? true);
    Assert.areEqual(1, listener.starts.length);
    Assert.isTrue(listener.texts[0]?.startsWith("The native session could not be resumed, so a fresh one was started: error_during_execution: ") ?? false);
    Assert.isTrue(listener.texts[0]?.includes("No conversation found with session ID: gone") ?? false);
    Assert.areEqual("gone", host.factory.optionsList[0]?.resume);
    Assert.isUndefined(host.factory.optionsList[1]?.resume);
    Assert.areEqual("Continue,full transcript", host.factory.promptTexts.join(","));

    const reported = new RecordingTurnListener();
    Assert.areEqual(TurnOutcome.Completed, (await adapter.runTurn(ClaudeAdapterTests.resumeRequest(host, "lost"), reported, new AbortController().signal)).outcome);
    Assert.areEqual("The native session could not be resumed, so a fresh one was started: error_during_execution: No conversation found with session ID: lost",
      reported.texts[0]);

    const next = new RecordingTurnListener();
    const resumed = await adapter.runTurn(ClaudeAdapterTests.resumeRequest(host, result.nativeSessionId!), next, new AbortController().signal);
    Assert.areEqual(TurnOutcome.Completed, resumed.outcome);
    Assert.isTrue(next.starts[0]?.resumedNativeSession ?? false);
    Assert.areEqual("fresh", host.factory.optionsList.at(-1)?.resume);
    Assert.areEqual("Continue", host.factory.promptTexts.at(-1));
    Assert.areEqual(0, next.texts.filter(t => t.includes("could not be resumed")).length);
    Assert.areEqual(5, host.factory.queries.length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsASessionClaudeCodeFailedToOpenAndTriesItOnceMore(compacts: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const down = (): FakeClaudeQuery => new FakeClaudeQuery([new FailureStep(new Error("Claude Code process exited with code 1"))]);
    host.factory.next = down();
    host.factory.queued.push(down(), down(), new FakeClaudeQuery([SdkMessages.init("kept", "none", null, []), SdkMessages.success("kept", "ok")]));
    const request = new TurnRequest(null, host.directory.path, "Continue", new RequestedSettings("claude", null, null), "kept", [], null,
      "full transcript", {}, compacts);
    const lost = new RecordingTurnListener();
    const found = new RecordingTurnListener();

    const failed = await adapter.runTurn(request, lost, new AbortController().signal);
    const answered = await adapter.runTurn(request, found, new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "kept", "Claude Code process exited with code 1", false, true]),
      JSON.stringify([failed.outcome, failed.nativeSessionId, failed.error, failed.isSent, failed.isSessionUnopened]));
    Assert.areEqual(0, lost.details.length + lost.starts.length);
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "kept", true, true]),
      JSON.stringify([answered.outcome, answered.nativeSessionId, answered.isSent, found.starts[0]?.resumedNativeSession]));
    Assert.areEqual("kept,kept,kept,kept", host.factory.optionsList.map(t => t.resume).join(","));
    const prompt = compacts ? "/compact" : "Continue";
    Assert.areEqual([prompt, prompt, prompt, prompt].join(","), host.factory.promptTexts.join(","));
  }

  @TestMethod
  public async keepsASessionThatClaudeCodeDoesNotFindWhileTheChatsFolderIsMissing(): Promise<void> {
    using host = new ClaudeTestHost();
    const said = SdkMessages.failure("kept", "error_during_execution", ["No conversation found with session ID: kept"]);
    host.factory.next = new FakeClaudeQuery([said]);
    host.factory.queued.push(new FakeClaudeQuery([said]));
    const asked = host.createRequest("Continue", null, "kept");
    const request = new TurnRequest(asked.provider, host.directory.resolve("unmounted"), asked.prompt, asked.requested, "kept");
    const listener = new RecordingTurnListener();

    const failed = await host.createAdapter().runTurn(request, listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "kept", false, true]),
      JSON.stringify([failed.outcome, failed.nativeSessionId, failed.isSent, failed.isSessionUnopened]));
    Assert.areEqual("kept,kept", host.factory.optionsList.map(t => t.resume).join(","));
    Assert.areEqual(0, listener.details.length);
  }

  @TestMethod
  public async keepsASessionWhenOnlyWhatClaudeCodeWroteToStderrSpeaksOfAMissingOne(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const down = (): FakeClaudeQuery => {
      const query = new FakeClaudeQuery([new FailureStep(new Error("Claude Code process exited with code 1"))]);
      query.stderrLines.push("docs: Session not found\ndocs: Session kept not found\n");
      return query;
    };
    host.factory.next = down();
    host.factory.queued.push(down());
    const listener = new RecordingTurnListener();

    const failed = await adapter.runTurn(ClaudeAdapterTests.resumeRequest(host, "kept"), listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "kept", false, true]),
      JSON.stringify([failed.outcome, failed.nativeSessionId, failed.isSent, failed.isSessionUnopened]));
    Assert.isTrue(failed.error?.includes("docs: Session kept not found") ?? false, String(failed.error));
    Assert.areEqual(0, listener.details.length + listener.starts.length);
    Assert.areEqual("kept,kept", host.factory.optionsList.map(t => t.resume).join(","));
  }

  @TestMethod
  @TestData("answer", "someone@example.com", false)
  @TestData("answer", "an API key", false)
  @TestData("answer", "someone@example.com", true)
  @TestData("bare answer", "someone@example.com", false)
  @TestData("late, after a bare answer", "someone@example.com", false)
  @TestData("exit", "someone@example.com", false)
  @TestData("late, after the exit", "someone@example.com", false)
  public async goesOnInANewSessionWithoutShowingAnAddressWhenClaudeCodeRefusesAnotherAccountsSession(place: string, owner: string, compacts: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const refusal = `This session was started with ${owner}, and this run would send its history using other@example.com\nTo continue where it started, sign in.`;
    const refused = new FakeClaudeQuery([place.endsWith("exit") ? new FailureStep(new Error("Claude Code process exited with code 1"))
      : SdkMessages.failure("kept", "error_during_execution", place === "answer" ? [refusal] : [])]);
    if (place !== "answer")
      (place.startsWith("late") ? refused.lateStderrLines : refused.stderrLines).push("A warning\n", `Failed to resume session: ${refusal}\n`);
    host.factory.next = refused;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("fresh", "none", null, []), SdkMessages.success("fresh", "ok")]));
    const listener = new RecordingTurnListener();

    const result = await host.createAdapter(undefined, undefined, ClaudeTestHost.waitingForRefusal(60_000)).runTurn(new TurnRequest(null, host.directory.path,
      "Continue", new RequestedSettings("claude", null, null), "kept", [], null, "full transcript", {}, compacts), listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, compacts ? null : "fresh", null]), JSON.stringify([result.outcome, result.nativeSessionId, result.error]));
    Assert.areEqual(compacts ? "/compact" : "Continue,full transcript", host.factory.promptTexts.join(","));
    Assert.areEqual(compacts ? "There's no session to compact."
      : "The native session could not be resumed, so a fresh one was started: Claude Code continues a session only on the account or API key that started it.",
      listener.texts[0]);
    Assert.isFalse(JSON.stringify([listener.texts, listener.details, result]).includes("@example.com"));
  }

  @TestMethod
  @TestData(1)
  @TestData(2)
  public async endsAsStoppedWhenThePersonStopsItWhileItWaitsForARefusal(tries: number): Promise<void> {
    using host = new ClaudeTestHost();
    const timings = ClaudeTestHost.waitingForRefusal(tries === 1 ? 60_000 : 500);
    const stop = new AbortController();
    const ended = new Error("Claude Code process exited with code 1");
    const [first, second] = [new FakeClaudeQuery([new FailureStep(ended)]), new FakeClaudeQuery([new FailureStep(ended)])];
    (tries === 1 ? first : second).onEnded = () => stop.abort();
    host.factory.next = first;
    host.factory.queued.push(second);
    const listener = new RecordingTurnListener();

    const result = await host.createAdapter(undefined, undefined, timings).runTurn(ClaudeAdapterTests.resumeRequest(host, "kept"), listener, stop.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, null]), JSON.stringify([result.outcome, result.error]));
    Assert.areEqual(tries, host.factory.queries.length);
    Assert.areEqual(0, listener.details.length);
  }

  @TestMethod
  @TestData("answer")
  @TestData("exit")
  public async keepsASessionThatClaudeCodeRefusesForAnotherReason(place: string): Promise<void> {
    using host = new ClaudeTestHost();
    const refusal = "This session was started with a newer version of Claude Code";
    const refuse = (): FakeClaudeQuery => {
      const query = new FakeClaudeQuery([place === "answer" ? SdkMessages.failure("kept", "error_during_execution", [refusal])
        : new FailureStep(new Error("Claude Code process exited with code 1"))]);
      if (place === "exit")
        query.stderrLines.push(`Failed to resume session: ${refusal}\n`);
      return query;
    };
    host.factory.next = refuse();
    host.factory.queued.push(refuse());
    const listener = new RecordingTurnListener();

    const failed = await host.createAdapter().runTurn(ClaudeAdapterTests.resumeRequest(host, "kept"), listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "kept", false, true]),
      JSON.stringify([failed.outcome, failed.nativeSessionId, failed.isSent, failed.isSessionUnopened]));
    Assert.isTrue(failed.error?.includes(refusal) ?? false, String(failed.error));
    Assert.areEqual("kept,kept", host.factory.optionsList.map(t => t.resume).join(","));
    Assert.areEqual(0, listener.details.length);
  }

  @TestMethod
  public async reportsTheFreshSessionsFailureAfterAFailedResume(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([new FailureStep(new Error("No conversation found with session ID: gone"))]);
    host.factory.queued.push(new FakeClaudeQuery([new FailureStep(new Error("still down"))]));
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(ClaudeAdapterTests.resumeRequest(host, "gone", null), listener, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual("still down", result.error);
    Assert.areEqual("The native session could not be resumed, so a fresh one was started: No conversation found with session ID: gone", listener.texts[0]);
    Assert.areEqual(2, host.factory.queries.length);
    Assert.areEqual("Continue,Continue", host.factory.promptTexts.join(","));
  }

  @TestMethod
  public async keepsTheResumedSessionsFailureOnceClaudeStartedIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("kept", "none", null, []), new FailureStep(new Error("boom"))]);
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(ClaudeAdapterTests.resumeRequest(host, "kept"), listener, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual("boom", result.error);
    Assert.isTrue(listener.starts[0]?.resumedNativeSession ?? false);
    Assert.areEqual(0, listener.texts.filter(t => t.includes("could not be resumed")).length);
    Assert.areEqual(1, host.factory.queries.length);
  }

  @TestMethod
  public async startsNoFreshSessionWhenAFailedResumeWasInterruptedOrStopped(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const gone = new FakeClaudeQuery([new WaitForInterruptStep(), new FailureStep(new Error("not found"))]);
    host.factory.next = gone;
    const stop = new AbortController();
    const interrupting = adapter.runTurn(ClaudeAdapterTests.resumeRequest(host, "gone"), new RecordingTurnListener(), stop.signal);
    await Wait.until(() => gone.inputs.length === 1, "Claude Code did not get the message.");
    stop.abort();
    const interrupted = await interrupting;
    Assert.areEqual(TurnOutcome.Interrupted, interrupted.outcome);
    Assert.areEqual(1, host.factory.queries.length);

    host.factory.next = new FakeClaudeQuery([new WaitForInterruptStep(), new FailureStep(new Error("stopped"))]);
    const running = adapter.runTurn(ClaudeAdapterTests.resumeRequest(host, "gone"), new RecordingTurnListener(), new AbortController().signal);
    await Wait.until(() => adapter.activeRunCount === 1, "The adapter did not have an active run.");
    await adapter.shutdown();
    const stopped = await running;
    Assert.areEqual(TurnOutcome.Failed, stopped.outcome);
    Assert.areEqual(2, host.factory.queries.length);
    Assert.areEqual(0, adapter.activeRunCount);
  }

  @TestMethod
  public async listsEachModelsContextWindowsUpToTheWindowItsLastResultReportedOnTheProviderAndUpTo1MUnreportedBeforeOne(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const list = async (owner: Provider | null): Promise<string> => {
      host.factory.next = new FakeClaudeQuery([]);
      host.factory.next.models = [
        { value: "sonnet", displayName: "Sonnet", description: "Alias", resolvedModel: "claude-sonnet-5" },
        { value: "opus", displayName: "Opus", description: "Other" }
      ];
      return (await adapter.listModels(owner)).models.map(t => Object.isNull(t.contextWindows) ? "none"
        : `${t.contextWindows.presets.join("+")}:${t.contextWindows.minimum}-${t.contextWindows.maximum}:${t.contextWindows.reported}`).join("|");
    };
    const run = async (window: number): Promise<void> => {
      host.factory.next = ClaudeAdapterTests.usageQuery("s-windows", "user", { "claude-sonnet-5": window });
      await adapter.runTurn(host.createRequest("Hi", provider), new RecordingTurnListener(), new AbortController().signal);
    };
    const all = "200000+400000+1000000:100000-null:false";

    const before = await list(provider);
    await run(200_000);
    const reported = [await list(provider), await list(null)];
    await run(0);
    const kept = await list(provider);
    await run(150_000);
    const custom = await list(provider);
    await run(50_000);
    const tooSmall = await list(provider);
    await run(2_000_000);

    Assert.areEqual(`${all}|${all}`, before);
    Assert.areEqual(`200000:100000-200000:true|${all},${all}|${all}`, reported.join(","));
    Assert.areEqual(`200000:100000-200000:true|${all}`, kept);
    Assert.areEqual(`:100000-150000:true|${all}`, custom);
    Assert.areEqual(`none|${all}`, tooSmall);
    Assert.areEqual(`200000+400000+1000000:100000-2000000:true|${all}`, await list(provider));
  }

  @TestMethod
  @TestData(400_000, 400_000, 1)
  @TestData(400_000, null, 2)
  @TestData(null, 150_000, 2)
  @TestData(1_000_000, 1_100_000, 2)
  public async sendsAChosenContextWindowAsTheAutoCompactWindowAndItsEnvironmentVariableAndResumesTheSessionOnANewQueryWhenItChanges(first: number | null, second: number | null,
    queries: number): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-window", "none", null, []),
      SdkMessages.taskStarted("s-window", "server", undefined, true, "npm start"),
      new StampedStep(SdkMessages.success("s-window", "Started")),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.success("s-window", "Again")),
      new WaitForCloseStep()
    ]);
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-window", "none", null, []), SdkMessages.success("s-window", "Again")]));
    const settings = (window: number | null): string => JSON.stringify({ fastMode: false, spinnerTipsOverride: ClaudeAdapterTests.TIPS,
      ...Object.isNull(window) ? {} : { autoCompactWindow: window, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: String(window) } } });

    await adapter.runTurn(host.createRequest("Start", null, null, null, null, null, null, first), new RecordingTurnListener(), new AbortController().signal);
    const result = await adapter.runTurn(host.createRequest("Again", null, "s-window", null, null, null, null, second), new RecordingTurnListener(),
      new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(queries, host.factory.queries.length);
    Assert.areEqual([first, second].slice(0, queries).map(settings).join(","), host.factory.optionsList.map(t => JSON.stringify(t.settings)).join(","));
    Assert.areEqual(queries === 2 ? "s-window" : "none", host.factory.optionsList[1]?.resume ?? "none");
  }

  @TestMethod
  public async reportsAChosenContextWindowSmallerThanClaudesAsTheContextsWindow(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const run = async (window: number | null): Promise<string> => {
      const query = ClaudeAdapterTests.usageQuery("s-chosen");
      query.contextUsageResult = { totalTokens: 45_000, maxTokens: 400_000, isAutoCompactEnabled: true, autoCompactThreshold: 380_000 };
      host.factory.next = query;
      const listener = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("Hi", null, null, null, null, null, null, window), listener, new AbortController().signal);
      return listener.usages.map(t => ClaudeAdapterTests.formatUsage(t).split(" ").at(-1)).join(",");
    };

    Assert.areEqual("45000/200000/200000|45000/400000/380000|45000/400000/380000", [await run(200_000), await run(1_000_000), await run(null)].join("|"));
  }

  @TestMethod
  public async notesAWindowSmallerThanTheChosenOneNamingTheModelWhenItsOwnWindowIsSmallerAndElseClaudeCodesManagedSettings(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    host.factory.next = new FakeClaudeQuery([]);
    host.factory.next.models = [
      { value: "default", displayName: "Default (recommended)", description: "Sonnet 5", resolvedModel: "claude-sonnet-5" },
      { value: "sonnet", displayName: "Sonnet 5", description: "Sonnet 5", resolvedModel: "claude-sonnet-5" }
    ];
    await adapter.listModels(provider);
    const run = async (model: string | null, chosen: number | null, window: number, own: number | null, isListed: boolean = true): Promise<string> => {
      const query = ClaudeAdapterTests.usageQuery("s-noted", "user", Object.isNull(own) ? {} : { "claude-sonnet-5": own });
      query.contextUsageResult = { totalTokens: 45_000, maxTokens: window, isAutoCompactEnabled: true, autoCompactThreshold: window - 20_000 };
      host.factory.next = query;
      const listener = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("Hi", isListed ? provider : null, null, model, null, null, null, chosen), listener, new AbortController().signal);
      const notes = listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text);
      return notes.length === 0 ? "none" : notes.join(",");
    };

    Assert.areEqual([
      "Claude Code's managed settings cap the context window at 400K, below the 1M chosen.",
      "Sonnet 5 has a 200K context window, below the 1M chosen.",
      "Sonnet 5 has a 200K context window, below the 400K chosen.",
      "haiku has a 200K context window, below the 1M chosen.",
      "Claude Code's managed settings cap the context window at 400K, below the 1M chosen.",
      "Claude Code has a 200K context window, below the 1M chosen.",
      "Claude Code's managed settings cap the context window at 150K, below the 400K chosen.",
      "none",
      "none"
    ].join("|"), [await run("sonnet", 1_000_000, 400_000, 1_000_000), await run("sonnet", 1_000_000, 200_000, 200_000),
      await run(null, 400_000, 200_000, 200_000), await run("haiku", 1_000_000, 200_000, 200_000), await run("sonnet", 1_000_000, 400_000, null),
      await run(null, 1_000_000, 200_000, 200_000, false), await run("sonnet", 400_000, 150_000, 200_000), await run("sonnet", 400_000, 400_000, 1_000_000),
      await run("sonnet", null, 400_000, 1_000_000)].join("|"));
  }

  @TestMethod
  public async reportsTheReplysTokensCacheCountsCostAndContextAndTheProvidersPlanUse(): Promise<void> {
    using host = new ClaudeTestHost();
    const query = ClaudeAdapterTests.usageQuery("s-usage");
    query.contextUsageResult = { totalTokens: 45_000, maxTokens: 200_000, isAutoCompactEnabled: true, autoCompactThreshold: 167_000 };
    query.planUsageResult = { rate_limits_available: true, rate_limits: { five_hour: { utilization: 20, resets_at: "2026-10-22T15:00:00Z" }, seven_day: { utilization: 55 } } };
    host.factory.next = query;
    host.factory.queued.push(ClaudeAdapterTests.usageQuery("s-subscribed", "none"));
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const subscribed = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("Hi"), listener, new AbortController().signal);
    await adapter.runTurn(host.createRequest("Hi"), subscribed, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("450 20 0.42 300 50 null 45000/200000/167000", listener.usages.map(ClaudeAdapterTests.formatUsage).join(","));
    Assert.areEqual("450 20 null 300 50 null none", subscribed.usages.map(ClaudeAdapterTests.formatUsage).join(","));
    Assert.areEqual("summary", query.contextUsageDetail);
    Assert.areEqual("FiveHour 20 2026-10-22T15:00:00.000Z;Weekly 55 null",
      listener.planUsages.map(t => t.map(w => `${w.name} ${w.usedPercent} ${w.resetsAt}`).join(";")).join(","));
  }

  @TestMethod
  public async leavesTheContextAndPlanUseBlankWhenClaudeFailsOrHangsOnThem(): Promise<void> {
    using host = new ClaudeTestHost();
    const failing = ClaudeAdapterTests.usageQuery("s-failing");
    failing.contextUsageFailure = new Error("Context unavailable");
    failing.planUsageFailure = new Error("Usage unavailable");
    const hanging = ClaudeAdapterTests.usageQuery("s-hanging");
    hanging.contextUsageHang = true;
    hanging.planUsageHang = true;
    host.factory.next = failing;
    host.factory.queued.push(hanging);
    const adapter = new ClaudeAdapter(host.command, host.environment, "test", host.factory, host.runner, host.versionReader,
      new ProviderTimings(5000, 5000, 5000, 50, 1000, 300, 500, 500, 200, 1, 20));
    const failed = new RecordingTurnListener();
    const hung = new RecordingTurnListener();

    const failedResult = await adapter.runTurn(host.createRequest("Hi"), failed, new AbortController().signal);
    const hungResult = await adapter.runTurn(host.createRequest("Hi"), hung, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Completed, failedResult.outcome);
    Assert.areEqual(TurnOutcome.Completed, hungResult.outcome);
    Assert.areEqual("450 20 0.42 300 50 null none", failed.usages.map(ClaudeAdapterTests.formatUsage).join(","));
    Assert.areEqual("450 20 0.42 300 50 null none", hung.usages.map(ClaudeAdapterTests.formatUsage).join(","));
    Assert.areEqual(0, failed.planUsages.length + hung.planUsages.length);
  }

  @TestMethod
  public async reportsTheContextAloneWhenTheResultHasNoTokensOrCostAndNothingWhenNeitherComes(): Promise<void> {
    using host = new ClaudeTestHost();
    const bare = (sessionId: string): FakeClaudeQuery => new FakeClaudeQuery([SdkMessages.init(sessionId, "none", null, []),
      { ...SdkMessages.success(sessionId, "ok"), total_cost_usd: null, modelUsage: {} } as unknown as SDKResultMessage]);
    const withContext = bare("s-context");
    withContext.contextUsageResult = { totalTokens: 9_000, maxTokens: 200_000, isAutoCompactEnabled: false };
    const without = bare("s-none");
    without.contextUsageFailure = new Error("Context unavailable");
    host.factory.next = withContext;
    host.factory.queued.push(without);
    const adapter = host.createAdapter();
    const context = new RecordingTurnListener();
    const neither = new RecordingTurnListener();

    await adapter.runTurn(host.createRequest("Hi"), context, new AbortController().signal);
    await adapter.runTurn(host.createRequest("Hi"), neither, new AbortController().signal);

    Assert.areEqual("null null null null null null 9000/200000/null", context.usages.map(ClaudeAdapterTests.formatUsage).join(","));
    Assert.areEqual(0, neither.usages.length);
  }

  @TestMethod
  public async readsThePlanUseThroughAControlQueryAndNothingWhenItCannot(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next.planUsageResult = { rate_limits_available: false };
    const none = await adapter.readPlanUsage(null);
    host.factory.next.planUsageResult = { rate_limits: { seven_day_opus: { utilization: 70, resets_at: "2026-10-27T00:00:00Z" } } };
    const opus = await adapter.readPlanUsage(null);
    const read = host.factory.queries.at(-1);
    host.factory.next.planUsageResult = {};
    const unnamed = await adapter.readPlanUsage(null);
    host.factory.next.planUsageFailure = new Error("Usage unavailable");
    const failed = await adapter.readPlanUsage(null);
    host.factory.next.planUsageHang = true;
    const hanging = new ClaudeAdapter(host.command, host.environment, "test", host.factory, host.runner, host.versionReader,
      new ProviderTimings(5000, 5000, 5000, 1, 1000, 300, 500, 500, 200, 1, 20));

    Assert.areEqual(0, none?.windows.length);
    Assert.areEqual("WeeklyOpus 70 2026-10-27T00:00:00.000Z", (opus?.windows ?? []).map(t => `${t.name} ${t.usedPercent} ${t.resetsAt}`).join(","));
    Assert.isNull(opus?.plan);
    Assert.areEqual(1, read?.closeCount);
    Assert.isNull(unnamed);
    Assert.isNull(failed);
    Assert.isNull(await hanging.readPlanUsage(null));
    Assert.isNull(await host.createAdapter(host.environment, null).readPlanUsage(null));
    Assert.areEqual(0, adapter.activeRunCount + hanging.activeRunCount);
  }

  @TestMethod
  public async answersACommandItDoesntListWithTheCommandsItListsBeforeAnythingRuns(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    query.commands = [{ name: "deploy", description: "Deploy", argumentHint: "", aliases: ["ship"] }, { name: "compact", description: "Compact", argumentHint: "" }];
    host.factory.next = query;
    const listener = new RecordingTurnListener();

    try {
      const turn = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "Ada wrote: /review src", "s-1", "/review src"), listener, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "s-1", 1, 1, 0]),
        JSON.stringify([turn.outcome, turn.nativeSessionId, query.commandReads, query.closeCount, query.inputs.length]));
      Assert.areEqual(JSON.stringify([[DetailKind.Note, "Claude Code didn't list /review, so TeamRun didn't send it. It lists /deploy, /ship, /compact."]]),
        JSON.stringify(listener.details.map(t => [t.kind, t.text])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async answersACommandWithNoCommandsListedWhenClaudeCodeCantListThem(): Promise<void> {
    const run = async (failure: Error | null): Promise<string> => {
      using host = new ClaudeTestHost();
      const adapter = new ClaudeAdapter(host.command, host.environment, "test", host.factory, host.runner, host.versionReader,
        new ProviderTimings(5000, 5000, 5000, 1, 1000, 300, 500, 500, 200, 1, 20));
      const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
      query.commandsFailure = failure;
      query.commandsHang = Object.isNull(failure);
      host.factory.next = query;
      const listener = new RecordingTurnListener();
      try {
        const turn = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "Ada wrote: /review", null, "/review"), listener, new AbortController().signal);
        return JSON.stringify([turn.outcome, turn.nativeSessionId, query.inputs.length, listener.details.map(t => t.text)]);
      }
      finally { await adapter.shutdown(); }
    };

    const expected = JSON.stringify([TurnOutcome.Completed, null, 0, ["Claude Code listed no commands, so TeamRun didn't send /review."]]);
    Assert.areEqual(expected, await run(new Error("Not supported")));
    Assert.areEqual(expected, await run(null));
  }

  @TestMethod
  public async sendsNothingWhenACommandIsStoppedWhileItsListIsRead(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    query.commandsHang = true;
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const controller = new AbortController();

    try {
      const running = adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "Ada wrote: /review", null, "/review"), listener, controller.signal);
      await Wait.until(() => query.commandReads === 1, "Claude Code's commands were not read.");
      controller.abort();
      const turn = await running;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, null, 0, 1, 0]),
        JSON.stringify([turn.outcome, turn.nativeSessionId, query.inputs.length, query.closeCount, listener.details.length]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async answersAListedCommandWithFilesWithoutSendingIt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    query.commands = [{ name: "review", description: "Review", argumentHint: "" }];
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const notes = new MessageAttachment("notes.txt", "text/plain", 5, join(host.directory.path, "notes.txt"));

    try {
      const turn = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "/review", "s-1", "/review", null, [notes]), listener, new AbortController().signal);

      Assert.areEqual(1, listener.commandsAlone);
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "s-1", 0]), JSON.stringify([turn.outcome, turn.nativeSessionId, query.inputs.length]));
      Assert.areEqual(JSON.stringify(["TeamRun passes /review on to Claude Code only as a message of its own, without files, so it didn't send it."]),
        JSON.stringify(listener.details.map(t => t.text)));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async sendsAWrappedSlashWordItDoesntKnowAsAPrompt(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    const listener = new RecordingTurnListener();

    try {
      const turn = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "Ada wrote: /tmp is full, clean it up", "s-1", "/tmp is full, clean it up"), listener,
        new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, turn.outcome);
      Assert.areEqual(JSON.stringify(["Ada wrote: /tmp is full, clean it up"]), JSON.stringify(host.factory.promptTexts));
      Assert.areEqual(0, listener.commandsAlone);
      Assert.isFalse(listener.details.some(t => t.kind === DetailKind.Note), JSON.stringify(listener.details));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async sendsAListedCommandAloneInANewChatThenTheChatSoFarWithItsNextMessage(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-1", "none", null, []), new StampedStep(SdkMessages.success("s-1", "Reviewed")),
      new WaitForInputStep(), new StampedStep(SdkMessages.success("s-1", "Thanks")), new WaitForInputStep(), new StampedStep(SdkMessages.success("s-1", "Again")),
      new WaitForCloseStep()]);
    query.commands = [{ name: "review", description: "Review", argumentHint: "<files>" }];
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const signal = new AbortController().signal;

    try {
      await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "Chat so far: hello\n\nAda wrote: /review src", null, "/review src"), listener, signal);
      await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "Ada wrote: thanks", "s-1", null, "Chat so far: hello, /review src\n\nAda wrote: thanks"), listener,
        signal);
      const last = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "Ada wrote: again", "s-1", null, "Chat so far: everything\n\nAda wrote: again"),
        listener, signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 1, 1]), JSON.stringify([last.outcome, host.factory.queries.length, query.commandReads]));
      Assert.areEqual(1, listener.commandsAlone);
      Assert.areEqual(JSON.stringify(["/review src", "Chat so far: hello, /review src\n\nAda wrote: thanks", "Ada wrote: again"]),
        JSON.stringify(host.factory.promptTexts));
      Assert.isFalse(listener.details.some(t => t.kind === DetailKind.Note), JSON.stringify(listener.details));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async sendsTheWholeChatAfterACommandOnceTheMessageBetweenWasStoppedUnsent(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-1", "none", null, []), new StampedStep(SdkMessages.success("s-1", "Reviewed")),
      new WaitForInputStep(), new StampedStep(SdkMessages.success("s-1", "Again")), new WaitForCloseStep()]);
    query.commands = [{ name: "review", description: "Review", argumentHint: "" }];
    host.factory.next = query;
    const signal = new AbortController().signal;
    const stop = new AbortController();
    const second = new RecordingTurnListener();
    const onStarted = second.onStartedAsync.bind(second);
    second.onStartedAsync = start => {
      stop.abort();
      return onStarted(start);
    };

    try {
      await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "/review", null, "/review"), new RecordingTurnListener(), signal);
      const stopped = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "thanks", "s-1", null, "Chat so far: hello\n\nthanks"), second, stop.signal);
      await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "again", "s-1", null, "Chat so far: hello\n\nagain"), new RecordingTurnListener(), signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, false, 1]), JSON.stringify([stopped.outcome, stopped.isSent, host.factory.queries.length]));
      Assert.areEqual(JSON.stringify(["/review", "Chat so far: hello\n\nagain"]), JSON.stringify(host.factory.promptTexts));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stillSendsTheChatSoFarAfterACommandWhenItsSessionCouldNotBeOpenedAtFirst(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const reviewed = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "Reviewed")]);
    reviewed.commands = [{ name: "review", description: "Review", argumentHint: "" }];
    const down = (): FakeClaudeQuery => new FakeClaudeQuery([new FailureStep(new Error("Claude Code process exited with code 1"))]);
    host.factory.next = reviewed;
    host.factory.queued.push(down(), down(), new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "Again")]));
    const signal = new AbortController().signal;
    const chat = "Chat so far: hello\n\nagain";

    try {
      await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "/review", null, "/review"), new RecordingTurnListener(), signal);
      const failed = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "again", "s-1", null, chat), new RecordingTurnListener(), signal);
      const answered = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "again", "s-1", null, chat), new RecordingTurnListener(), signal);

      Assert.areEqual(JSON.stringify([true, "s-1", TurnOutcome.Completed]),
        JSON.stringify([failed.isSessionUnopened, failed.nativeSessionId, answered.outcome]));
      Assert.areEqual(JSON.stringify(["/review", chat, chat, chat]), JSON.stringify(host.factory.promptTexts));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async sendsTheNextMessagesOwnPromptAfterACommandWhenItHasNoChatSoFar(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-1", "none", null, []), new StampedStep(SdkMessages.success("s-1", "Reviewed")),
      new WaitForInputStep(), new StampedStep(SdkMessages.success("s-1", "Thanks")), new WaitForCloseStep()]);
    query.commands = [{ name: "review", description: "Review", argumentHint: "" }];
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const signal = new AbortController().signal;

    try {
      await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "/review", null, "/review"), listener, signal);
      await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "thanks", "s-1", null), listener, signal);

      Assert.areEqual(JSON.stringify(["/review", "thanks"]), JSON.stringify(host.factory.promptTexts));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async checksACommandAgainstTheListTheSessionLastGave(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForInputStep(), { ...SdkMessages.init("s-1", "none", null, []), slash_commands: ["review"] },
      SdkMessages.commandsChanged("s-1", [{ name: "deploy", description: "Deploy", argumentHint: "" }]), new StampedStep(SdkMessages.success("s-1", "Hello")),
      new WaitForInputStep(), new StampedStep(SdkMessages.success("s-1", "Deployed")), new WaitForCloseStep()]);
    query.commands = [{ name: "review", description: "Review", argumentHint: "" }];
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    const signal = new AbortController().signal;

    try {
      await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "hello", null, null), listener, signal);
      const review = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "Ada wrote: /review", "s-1", "/review"), listener, signal);
      const deploy = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "Ada wrote: /deploy now", "s-1", "/deploy now"), listener, signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, 0]), JSON.stringify([review.outcome, deploy.outcome, query.commandReads]));
      Assert.areEqual(JSON.stringify(["hello", "/deploy now"]), JSON.stringify(host.factory.promptTexts));
      Assert.areEqual(JSON.stringify(["Claude Code didn't list /review, so TeamRun didn't send it. It lists /deploy."]),
        JSON.stringify(listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text)));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async doesOnItsDoubleWhatItsAbilityRowSays(): Promise<void> {
    using host = new ClaudeTestHost();
    using usage = new ClaudeTestHost();
    using permission = new ClaudeTestHost();
    using question = new ClaudeTestHost();
    using plan = new ClaudeTestHost();
    using background = new ClaudeTestHost();
    using subAgent = new ClaudeTestHost();
    using tools = new ClaudeTestHost();
    const provider = host.createProvider();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CLAUDE_OUTPUT: JSON.stringify({ loggedIn: true, email: "monalisa@example.com" }) });
    host.factory.repeat = () => ClaudeAdapterTests.abilityQuery();
    usage.factory.next = ClaudeAdapterTests.usageQuery("s-usage");
    permission.factory.next = new FakeClaudeQuery([SdkMessages.init("s-permission", "none", null, []), new ToolAskStep("Bash", { command: "npm test" }),
      SdkMessages.success("s-permission", "done")]);
    question.factory.next = new FakeClaudeQuery([SdkMessages.init("s-question", "none", null, []), new ToolAskStep("AskUserQuestion", { questions: [{ question: "Which platform?",
      header: "Platform", options: [{ label: "Desktop app", description: "The window" }, { label: "Web", description: "A browser" }], multiSelect: false }] }, "tu-q"),
      SdkMessages.success("s-question", "done")]);
    plan.factory.next = new FakeClaudeQuery([SdkMessages.init("s-plan", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-plan", "TodoWrite",
        { todos: [{ content: "Read the code", status: "in_progress", activeForm: "Reading the code" }] })], "claude-opus-5"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-plan", "ok")]), SdkMessages.success("s-plan", "Planned.")]);
    background.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-background", "none", null, []),
      SdkMessages.taskStarted("s-background", "build", "tool-build", false, "npm run build"),
      SdkMessages.taskStarted("s-background", "server", undefined, true, "npm start"), new StampedStep(SdkMessages.success("s-background", "Started")), new WaitForCloseStep()]);
    subAgent.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-agent", "none", null, []),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333333333", [SdkMessages.toolUse("toolu_agent", "Agent",
        { description: "Run sleep 20", subagent_type: "general-purpose", prompt: "Run sleep 20", run_in_background: true })], "claude-opus-5")),
      SdkMessages.taskStarted("s-agent", "agent-task", "toolu_agent", true, "Run sleep 20", "local_agent"),
      SdkMessages.user("44444444-4444-4444-4444-444444444444", [SdkMessages.toolResult("toolu_agent", [SdkMessages.textParam("Async agent launched successfully.")])], null,
        { isAsync: true, status: "async_launched", agentId: "agent-task", description: "Run sleep 20", resolvedModel: "claude-opus-5" }),
      new StampedStep(SdkMessages.success("s-agent", "Launched")), new WaitForCloseStep()]);
    using steer = new ClaudeTestHost();
    steer.factory.next = new FakeClaudeQuery([...SteeredClaude.begin(), ...SteeredClaude.uses([new SteeredTool("tu-steer", "WebFetch")]), new WaitForInterruptStep(),
      SdkMessages.failure(SteeredClaude.session, "error_during_execution", ["Interrupted"]), new WaitForCloseStep()]);
    const approved = new ToolAskStep(`mcp__teamrun__${TurnAbilityProbes.approvedTool}`, {}, "tu-approved");
    tools.factory.next = new FakeClaudeQuery([SdkMessages.init("s-tools", "none", null, []), approved, SdkMessages.success("s-tools", "done")]);
    const scenarios = new Map([["usage", usage.createAdapter()], ["permission", permission.createAdapter()], ["question", question.createAdapter()],
      ["plan", plan.createAdapter()], ["background", background.createAdapter()], ["subAgent", subAgent.createAdapter()], ["tools", tools.createAdapter()], ["steer", steer.createAdapter()]]);
    const turns = new TurnAbilityProbes(adapter, (prompt, resume, attachments) => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("claude", null, null), resume, attachments), host.directory.path, prompt => scenarios.get(prompt) ?? adapter);

    try {
      await AbilityChecks.runAsync(adapter.descriptor, {
        [ProviderAbility.ExtraFolders]: AbilityChecks.extraFolders,
        ...AbilityChecks.surface(adapter, provider, () => adapter.listModels(provider)),
        ...turns.probes({ [ProviderAbility.Questions]: "question", [ProviderAbility.PlanChecklist]: "plan", [ProviderAbility.ReplyUsage]: "usage",
          [ProviderAbility.SubAgentRows]: "subAgent", [ProviderAbility.BackgroundCommands]: "background", [ProviderAbility.GeneratedImages]: TurnAbilityProbes.plain,
          [ProviderAbility.PermissionCards]: "permission", [ProviderAbility.SteerTurn]: "steer" }),
        [ProviderAbility.Images]: () => turns.sendsAsync("images", "image.png", "image/png",
          () => host.factory.queries.some(t => t.inputs.some(u => typeof u.message.content !== "string" && u.message.content.some(v => v.type === "image")))),
        [ProviderAbility.Files]: () => turns.sendsAsync("files", "notes.txt", "text/plain", () => host.factory.promptTexts.some(t => t.includes("notes.txt"))),
        ...turns.subAgents("subAgent"),
        [ProviderAbility.ListedCommands]: async () => {
          const listener = new RecordingTurnListener();
          const turn = await adapter.runTurn(ClaudeAdapterTests.commandRequest(host, "Ada wrote: /review", null, "/review"), listener, new AbortController().signal);
          return listener.details.find(t => t.kind === DetailKind.Note)?.text ?? (turn.outcome === TurnOutcome.Completed && host.factory.promptTexts.includes("/review"));
        },
        [ProviderAbility.ApprovedTools]: async () => {
          const { turn, listener } = await turns.approvedTurnAsync("tools");
          return turn.outcome === TurnOutcome.Completed && listener.asks.length === 0 && approved.result?.behavior === "allow";
        }
      });
    }
    finally {
      await Promise.all([adapter, ...scenarios.values()].map(t => t.shutdown()));
    }
  }

  private static unreadableKey(): ServiceException {
    return new ServiceException(ErrorCode.Unavailable, "The API key Work couldn't be read from the secret store.", ["k1"]);
  }

  private static keyedOnLinux(host: ClaudeTestHost, data: TemporaryDirectory, keys: IProviderApiKeys): ClaudeAdapter {
    return new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, null, host.idleTimer, keys, data.resolve("keys", "claude"), "linux");
  }

  private static startedAs(number: number): string {
    return `Claude Code ${String(number)}'s start`;
  }

  private static askedBy(number: number): string {
    return `Claude Code ${String(number)}'s model request`;
  }

  private static realClaude(sandbox: ProviderSandbox, factory: AgentSdkQueryFactory, timings: ProviderTimings,
    environment: NodeJS.ProcessEnv = sandbox.environment, limit?: () => number | null): ClaudeAdapter {
    const folder = dirname(createRequire(import.meta.url).resolve(`@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/package.json`));
    const command = new ProcessCommand(join(folder, process.platform === "win32" ? "claude.exe" : "claude"), []);
    return new ClaudeAdapter(command, environment, "0.0.1-test", factory, new CommandRunner(sandbox), new UntimedVersionReader(sandbox), timings,
      undefined, undefined, undefined, sandbox.homeDirectory, undefined, undefined, undefined, undefined, undefined, limit);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async tellsAForkThatStartsWithACompactionOrACommandOfItsEndedTasksWithItsFirstOrdinaryMessage(compacts: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const signal = new AbortController().signal;
    const kept: UUID = "11111111-1111-1111-1111-111111111111";
    const started = new RecordingTurnListener();
    const answering = (sessionId: string): FakeClaudeQuery => {
      const query = new FakeClaudeQuery([SdkMessages.init(sessionId, "none", null, []), SdkMessages.success(sessionId, "Answer")]);
      query.commands = [{ name: "review", description: "Review", argumentHint: "" }];
      return query;
    };
    host.factory.next = ClaudeAdapterTests.servingQuery("s-from", kept);
    host.factory.queued.push(...["s-fork", "s-fork", "s-fork", "s-from", "s-from"].map(t => answering(t)));

    await adapter.runTurn(host.createRequest("Start", provider), started, signal);
    await adapter.signOut(provider);
    await Wait.until(() => started.taskEnds.length === 1, "The running task did not end.");
    await adapter.runTurn(new TurnRequest(provider, host.directory.path, "First", new RequestedSettings("claude", null, null), "s-from", [], null, null, {},
      compacts, null, [], kept, () => false, SharedMcpValues.none, null, false, compacts ? null : "/review"), new RecordingTurnListener(), signal);
    for (const session of ["s-fork", "s-fork", "s-from", "s-from"])
      await adapter.runTurn(host.createRequest(session, provider, session), new RecordingTurnListener(), signal);
    await adapter.shutdown();

    const notice = ClaudeAdapterTests.cutNotice(Resources.claudeEndedForSignOut);
    Assert.areEqual(["Start", compacts ? "/compact" : "/review", `${notice}\n\ns-fork`, "s-fork", `${notice}\n\ns-from`, "s-from"].join("|"),
      host.factory.promptTexts.join("|"));
  }

  @TestMethod
  public async tellsAForkOfATaskWhoseClaudeCodeBeganToEndOnceTheForkHadBegunToStart(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const signal = new AbortController().signal;
    const kept: UUID = "11111111-1111-1111-1111-111111111111";
    const started = new RecordingTurnListener();
    const serving = ClaudeAdapterTests.servingQuery("s-from", kept);
    serving.interruptHang = true;
    host.factory.next = serving;
    host.factory.queued.push(new FakeClaudeQuery([SdkMessages.init("s-fork", "none", null, []), SdkMessages.success("s-fork", "Next")]));
    const trust = Promise.withResolvers<void>();
    const starting = Promise.withResolvers<void>();

    await adapter.runTurn(host.createRequest("Start", provider), started, signal);
    const reads = host.starter.reads;
    host.starter.reading = trust.promise;
    const forking = adapter.runTurn(new TurnRequest(provider, host.directory.path, "Next", new RequestedSettings("claude", null, null), "s-from", [], null, null,
      {}, false, null, [], kept), new RecordingTurnListener(), signal);
    await Wait.until(() => host.starter.reads === reads + 1, "The fork did not read the folder's trust.");
    host.starter.reading = starting.promise;
    trust.resolve();
    await Wait.until(() => host.starter.reads === reads + 2, "The fork did not begin to start.");
    host.starter.reading = Promise.resolve();
    await adapter.signOut(provider);
    await Wait.until(() => started.taskEnds.length === 1, "The running task did not end.");
    starting.resolve();
    await forking;
    await adapter.shutdown();

    Assert.areEqual(`Start|${ClaudeAdapterTests.cutNotice(Resources.claudeEndedForSignOut)}\n\nNext`, host.factory.promptTexts.join("|"));
  }

  @TestMethod
  public async keepsEveryNoticeThatWasNotToldYetAndOnlyTheNewestToldOnesForARewind(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const signal = new AbortController().signal;
    const kept: UUID = "11111111-1111-1111-1111-111111111111";
    const started = new RecordingTurnListener();
    const sessions = Array.from({ length: Resources.maximumToldClaudeCuts + 2 }, (_, index) => `s-${index}`);
    const last = sessions.at(-1) ?? String.empty;
    const queries = [...sessions.map(t => ClaudeAdapterTests.servingQuery(t, kept)),
      ...[...sessions, "s-0", last].map(t => new FakeClaudeQuery([SdkMessages.init(t, "none", null, []), SdkMessages.success(t, "Next")]))];
    host.factory.repeat = () => queries.shift() ?? new FakeClaudeQuery([]);
    const nextAsync = async (session: string, resumeAt: string | null): Promise<string> => {
      await adapter.runTurn(new TurnRequest(provider, host.directory.path, session, new RequestedSettings("claude", null, null), session, [], null, null, {},
        false, null, [], resumeAt), new RecordingTurnListener(), signal);
      return host.factory.promptTexts.at(-1) ?? String.empty;
    };

    for (const _ of sessions)
      await adapter.runTurn(host.createRequest("Start", provider), started, signal);
    await adapter.signOut(provider);
    await Wait.until(() => started.taskEnds.length === sessions.length, "The running tasks did not end.");
    const told: string[] = [];
    for (const session of sessions)
      told.push(await nextAsync(session, null));
    const rewound = [await nextAsync("s-0", kept), await nextAsync(last, kept)];
    await adapter.shutdown();

    const withNotice = (session: string): string => `${ClaudeAdapterTests.cutNotice(Resources.claudeEndedForSignOut)}\n\n${session}`;
    Assert.areEqual(sessions.map(t => withNotice(t)).join("|"), told.join("|"));
    Assert.areEqual(["s-0", withNotice(last)].join("|"), rewound.join("|"));
  }

  private static commandRequest(host: ClaudeTestHost, prompt: string, resume: string | null, command: string | null, freshPrompt: string | null = null,
    attachments: readonly MessageAttachment[] = []): TurnRequest {
    return new TurnRequest(host.createProvider(), host.directory.path, prompt, new RequestedSettings("claude", null, null), resume, attachments, null, freshPrompt, {}, false,
      null, [], null, () => false, SharedMcpValues.none, null, false, command);
  }

  private static keyHelperOf(options: Options | undefined): string {
    const settings = options?.settings;
    return Object.isUndefined(settings) || Object.isString(settings) ? String.empty : String(settings.apiKeyHelper);
  }

  private static abilityQuery(): FakeClaudeQuery {
    const query = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-ability", "none", null, []),
      new StampedStep(SdkMessages.assistant("55555555-5555-5555-5555-555555555555", [SdkMessages.text("Hello")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-ability", "Hello"))]);
    query.models = [{ value: "opus", displayName: "Opus", description: "Fast", supportedEffortLevels: ["low", "medium", "high"], supportsFastMode: true }];
    query.commands = [{ name: "review", description: "Review", argumentHint: "" }];
    query.planUsageResult = { rate_limits_available: true, rate_limits: { five_hour: { utilization: 20, resets_at: "2026-10-22T15:00:00Z" }, seven_day: { utilization: 55 } } };
    return query;
  }

  private static usageQuery(sessionId: string, apiKeySource: ApiKeySource = "user", windows: Readonly<Record<string, number>> = { "claude-opus": 200_000 }):
    FakeClaudeQuery {
    const result = { ...SdkMessages.success(sessionId, "ok"), total_cost_usd: 0.42, modelUsage: Object.fromEntries(Object.entries(windows).map(([model, contextWindow]) => [
      model, { inputTokens: 100, outputTokens: 20, cacheReadInputTokens: 300, cacheCreationInputTokens: 50, webSearchRequests: 0, costUSD: 0.42, contextWindow,
        maxOutputTokens: 32_000 }]))
    } as unknown as SDKResultMessage;
    return new FakeClaudeQuery([SdkMessages.init(sessionId, apiKeySource, null, []), result]);
  }

  private static formatUsage(usage: ReplyUsage): string {
    const context = usage.context === null ? "none" : `${usage.context.usedTokens}/${usage.context.windowTokens}/${usage.context.compactAtTokens}`;
    return `${usage.inputTokens} ${usage.outputTokens} ${usage.costUsd} ${usage.cacheReadTokens} ${usage.cacheWriteTokens} ${usage.reasoningTokens} ${context}`;
  }

  private static resumeRequest(host: ClaudeTestHost, resume: string, freshPrompt: string | null = "full transcript", resumeAt: string | null = null): TurnRequest {
    return new TurnRequest(null, host.directory.path, "Continue", new RequestedSettings("claude", null, null), resume, [], null, freshPrompt, {}, false, null, [], resumeAt);
  }

  private static senderRequest(host: ClaudeTestHost, prompt: string, resume: string | null, endpoint: RecordingMcpEndpoint, token: string): TurnRequest {
    const request = host.createRequest(prompt, null, resume);
    return new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, resume, [], null, null,
      { TEAMRUN_SENDER_TOKEN: token, TEAMRUN_TEST_VARIABLE: "t1" }, false, ClaudeAdapterTests.toolsOf(endpoint));
  }

  private static toolRequest(host: ClaudeTestHost, prompt: string, resume: string | null, endpoint: RecordingMcpEndpoint | null): TurnRequest {
    const request = host.createRequest(prompt, null, resume);
    return new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, resume, [], null, null, {}, false,
      ClaudeAdapterTests.toolsOf(endpoint));
  }

  private static approvedPlan(): readonly FakeQueryStep[] {
    const plan = { plan: "# Move the cache" };
    return [SdkMessages.assistant("11111111-1111-1111-1111-111111111111", [SdkMessages.toolUse("tu-1", "ExitPlanMode", plan)], "claude-opus-5"),
      new ToolAskStep("ExitPlanMode", plan, "tu-1"),
      SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "User has approved your plan.")])];
  }

  private static planRequest(host: ClaudeTestHost, resume: string | null): TurnRequest {
    return new TurnRequest(null, host.directory.path, "Plan", new RequestedSettings("claude", null, null, null, Resources.acceptEditsPermissionMode, true), resume, [],
      null, null);
  }

  private static toolsOf(endpoint: RecordingMcpEndpoint | null): TurnTools {
    return new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, [], endpoint);
  }

  private static savedRequest(host: ClaudeTestHost, prompt: string, resume: string | null, value: string | null, servers: number = 1): TurnRequest {
    return new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("claude", null, null), resume, [], null, null, {}, false, null,
      ClaudeAdapterTests.sharedServers().slice(0, servers), null, undefined,
      new SharedMcpValues(new Map([["search", new Map<string, string>(Object.isNull(value) ? [] : [["SEARCH_KEY", value]])]])));
  }

  private static cutNotice(reason: string): string {
    return `From TeamRun: since your last turn here, TeamRun ended this background task of yours, so it no longer runs and won't wake this chat:\n`
      + `- "npm start" (server)\nThe person didn't stop it. The reason: ${reason}`;
  }

  private static trustConfig(host: ClaudeTestHost, isTrusted: boolean): string {
    return JSON.stringify({ projects: { [realpathSync(host.directory.path).replaceAll("\\", "/")]: { hasTrustDialogAccepted: isTrusted } } });
  }

  private static servingQuery(sessionId: string, answerId: UUID | null = null): FakeClaudeQuery {
    const answer = Object.isNull(answerId) ? [] : [new StampedStep(SdkMessages.assistant(answerId, [SdkMessages.text("Started")], "claude-opus-5"))];
    return new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init(sessionId, "none", null, []),
      SdkMessages.taskStarted(sessionId, "server", undefined, true, "npm start"), ...answer, new StampedStep(SdkMessages.success(sessionId, "Started")),
      new WaitForCloseStep()]);
  }

  private static sharedServers(): SharedMcpServerDefinition[] {
    return [
      new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", ["-y", "search-server"], ["SEARCH_KEY", "SEARCH_REGION"], null, [], null),
      new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [new SharedMcpHeader("X-Team", "DOCS_TEAM")], "DOCS_TOKEN")
    ];
  }

  @TestMethod
  public async signsInThroughTheCopyItsTurnsRunAheadOfThePersonsShellPathAndNamesNoCopyForACommandOutsideAFolderWithClaude(): Promise<void> {
    using host = new ClaudeTestHost();
    const copy = host.directory.resolve("providers", "claude");
    mkdirSync(copy, { recursive: true });
    writeFileSync(join(copy, "claude"), "");
    host.starter.current = { PATH: "/person/bin" };

    const command = await host.createAdapter(host.environment, new ProcessCommand(join(copy, "claude"), [])).readSignInCommand(host.createProvider());

    Assert.areEqual(JSON.stringify({ command: "claude auth login", environment: { PATH: [copy, "/person/bin"].join(delimiter) } }), JSON.stringify(command?.toJson()));
    Assert.isNull(await host.createAdapter(host.environment, new ProcessCommand(host.directory.resolve("node"), [join(copy, "cli.js")])).readSignInCommand(host.createProvider()));
    Assert.isNull(await host.createAdapter(host.environment, null).readSignInCommand(host.createProvider()));
    Assert.areEqual(0, host.starter.started.length);
  }

  @TestMethod
  public async givesAModelServerNoSavedKeyAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    using data = new TemporaryDirectory();
    await using server = await LocalChatServer.start();
    const adapter = new ClaudeAdapter(host.command, host.environment, "0.0.1-test", host.factory, host.runner, host.versionReader, host.timings, host.timer,
      undefined, undefined, undefined, undefined, host.idleTimer, new FixedApiKeys(), data.resolve("keys", "claude"));
    const provider = host.createProvider().withApiKey("k1").withServerAddress(server.address);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);

    const result = await adapter.runTurn(host.createRequest("Hello", provider), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.isFalse(JSON.stringify(host.factory.lastOptions?.settings).includes("apiKeyHelper"), JSON.stringify(host.factory.lastOptions?.settings));
    Assert.areEqual("", host.factory.lastOptions?.env?.["ANTHROPIC_API_KEY"]);
  }

  @TestMethod
  public async runsOnItsModelServerWithAPlaceholderTokenAndAsksNoSignInOrPlanAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    await using server = await LocalChatServer.start();
    const adapter = host.createAdapter({ ...host.environment, CLAUDE_CODE_SUBAGENT_MODEL: "personal-model",
      CLAUDE_CODE_WEB_SEARCH_MODEL: "personal-model", CLAUDE_CODE_AUTO_MODE_MODEL: "personal-model" });
    const provider = host.createProvider().withServerAddress(server.address);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    server.tell("GET", "/api/v0/models/fake-model", { type: "llm", state: "loaded", loaded_context_length: 8192 });

    const check = await adapter.checkSignIn(provider);
    const found = await adapter.checkFoundSignIn(provider);
    const list = await adapter.listModels(provider);
    const plan = await adapter.readPlanUsage(provider);
    const result = await adapter.runTurn(host.createRequest("Hello", provider), new RecordingTurnListener(), new AbortController().signal);
    const options = host.factory.lastOptions;
    const unread = await adapter.runTurn(host.createRequest("Hello again", provider), new RecordingTurnListener(), AbortSignal.abort());
    server.models = [];
    const unlisted = await adapter.runTurn(host.createRequest("Hello again", provider), new RecordingTurnListener(), new AbortController().signal);
    const missing = host.createAdapter(host.environment, null);
    const missingChecks = [await missing.checkSignIn(provider), await missing.checkFoundSignIn(provider)];
    await adapter.shutdown();
    await missing.shutdown();
    const cleared = ["CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY", "AWS_BEARER_TOKEN_BEDROCK", "ANTHROPIC_CUSTOM_HEADERS"];
    const variables = ["ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_API_KEY",
      "ANTHROPIC_MODEL", "ANTHROPIC_DEFAULT_OPUS_MODEL", "ANTHROPIC_DEFAULT_SONNET_MODEL",
      "ANTHROPIC_DEFAULT_HAIKU_MODEL", "CLAUDE_CODE_SUBAGENT_MODEL", "CLAUDE_CODE_WEB_SEARCH_MODEL", "CLAUDE_CODE_AUTO_MODE_MODEL",
      "CLAUDE_CODE_MAX_CONTEXT_TOKENS"];

    Assert.areEqual(JSON.stringify([AuthStatus.LoggedIn, AuthStatus.LoggedIn]), JSON.stringify([check.authStatus, found.authStatus]));
    Assert.areEqual(LocalChatServer.MODEL, list.models.map(t => t.id).join(","));
    Assert.isNull(plan);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([server.address, "local", "", ...Array.from({ length: 7 }, () => LocalChatServer.MODEL), "8192", LocalChatServer.MODEL]),
      JSON.stringify([...variables.map(t => options?.env?.[t]), options?.model]));
    Assert.isFalse(JSON.stringify(options?.settings).includes("autoCompactWindow"));
    const settingsEnvironment = JsonReader.fromValue(options?.settings).readObject("env");
    Assert.areEqual(JSON.stringify([...variables, ...cleared, "CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST"].map(t => options?.env?.[t])),
      JSON.stringify([...variables, ...cleared, "CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST"].map(t => settingsEnvironment.readString(t))));
    Assert.areEqual(JSON.stringify(["", "", "", "", "", "1"]),
      JSON.stringify([...cleared, "CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST"].map(t => options?.env?.[t])));
    Assert.areEqual(JSON.stringify(Array.from({ length: 4 }, () => new URL(server.address).hostname)),
      JSON.stringify([...["NO_PROXY", "no_proxy"].map(t => options?.env?.[t]), ...["NO_PROXY", "no_proxy"].map(t => settingsEnvironment.readString(t))]));
    Assert.areEqual(TurnOutcome.Interrupted, unread.outcome);
    Assert.areEqual(`${TurnOutcome.Failed} The model server at ${server.address} has no models. Load one on the server, then try again.`,
      `${unlisted.outcome} ${String(unlisted.error)}`);
    Assert.areEqual(1, host.factory.queries.length);
    Assert.areEqual(JSON.stringify([[AuthStatus.Error, Resources.claudeNotFound], [AuthStatus.Error, Resources.claudeNotFound]]),
      JSON.stringify(missingChecks.map(t => [t.authStatus, t.error])));
  }

  @TestMethod
  public async sendsARealClaudeCodeTurnOnlyToItsModelServerWithNoneOfThePersonsRoutingOrCredentialsAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    using sandbox = new ProviderSandbox(host.directory);
    await using server = await RecordingModelServer.start();
    await using elsewhere = await RecordingModelServer.start();
    const provider = host.createProvider().withServerAddress(server.address);
    const personal = { ANTHROPIC_BASE_URL: elsewhere.address, ANTHROPIC_API_KEY: "personal-key-marker", ANTHROPIC_AUTH_TOKEN: "personal-token-marker",
      ANTHROPIC_CUSTOM_HEADERS: "X-Personal: header-marker", CLAUDE_CODE_USE_BEDROCK: "1", HTTP_PROXY: elsewhere.address, HTTPS_PROXY: elsewhere.address,
      http_proxy: elsewhere.address, https_proxy: elsewhere.address };
    mkdirSync(String(provider.profileDir), { recursive: true });
    writeFileSync(join(String(provider.profileDir), "settings.json"), JSON.stringify({ env: personal, apiKeyHelper: "echo helper-marker" }));
    mkdirSync(host.directory.resolve(".claude"), { recursive: true });
    writeFileSync(host.directory.resolve(".claude", "settings.local.json"), JSON.stringify({ env: personal }));
    const environment = { ...sandbox.environment, CLAUDE_CODE_USE_VERTEX: "1", ANTHROPIC_VERTEX_PROJECT_ID: "vertex-marker", AWS_BEARER_TOKEN_BEDROCK: "bedrock-marker",
      ANTHROPIC_FOUNDRY_API_KEY: "foundry-marker", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", NO_PROXY: "example.invalid", no_proxy: String.empty };
    const processes: StartedProcess[] = [];
    const adapter = ClaudeAdapterTests.realClaude(sandbox, new AgentSdkQueryFactory(new WatchingProcessStarter((_, started) => processes.push(started), sandbox)), host.timings, environment);
    const request = host.createRequest("Hello", provider, null, LocalChatServer.MODEL, null, null, null, 32768);

    const result = await Wait.namedAsync("The real Claude Code's turn did not end.", () => adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal));
    await adapter.shutdown();
    await Promise.all(processes.filter(t => !t.hasExited).map(t => once(t, Resources.exitEvent)));

    const sent = JSON.stringify(server.headers);
    Assert.isTrue(server.urls.some(t => t.startsWith("/v1/messages")), `${result.outcome} ${String(result.error)} ${JSON.stringify(server.urls)}`);
    Assert.areEqual(0, elsewhere.urls.length);
    Assert.isFalse(sent.includes("marker"), sent);
    Assert.isFalse(sent.includes("x-api-key"), sent);
    Assert.isTrue(server.headers.filter((_, i) => String(server.urls[i]).startsWith("/v1/")).every(t => t.authorization === "Bearer local"), sent);
  }

  @TestMethod
  public async looksForNoRunningEditorsInARealClaudeCodeTurnSoNothingItLeavesHoldsTheChatsFolderAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    using sandbox = new ProviderSandbox(host.directory);
    await using model = await ScriptedMessagesServer.start();
    model.answer = () => [{ type: "text", text: "Done." }];
    const tools = host.directory.resolve("tools");
    const listings = host.directory.resolve("listings.txt");
    mkdirSync(tools);
    writeFileSync(listings, String.empty);
    if (process.platform === "win32")
      writeFileSync(join(tools, "tasklist.cmd"), `@echo listed %*>>"${listings}"\r\n`);
    else {
      writeFileSync(join(tools, "ps"), `#!/bin/sh\necho "listed $*" >> "${listings}"\n`);
      chmodSync(join(tools, "ps"), 0o755);
    }
    const environment = { ...sandbox.environment, PATH: [tools, sandbox.environment["PATH"]].join(delimiter), TERM_PROGRAM: String.empty };
    const provider = host.createProvider().withServerAddress(model.address);
    const exits: Promise<unknown>[] = [];
    const starter = new WatchingProcessStarter((_, started) => exits.push(started.hasExited ? Promise.resolve() : once(started, Resources.exitEvent)), sandbox);
    const adapter = ClaudeAdapterTests.realClaude(sandbox, new AgentSdkQueryFactory(starter), host.timings, environment);

    const result = await Wait.namedAsync("The real Claude Code's turn did not end.", () => adapter.runTurn(host.createRequest("Hello", provider, null, LocalChatServer.MODEL, null, null, null, 32768),
      new RecordingTurnListener(), new AbortController().signal));
    await adapter.shutdown();
    await Promise.all(exits);

    Assert.areEqual(TurnOutcome.Completed, result.outcome, String(result.error));
    Assert.areEqual(String.empty, readFileSync(listings, "utf8").split(/\r?\n/).filter(t => t === "listed aux" || t.trim() === "listed").join("|"));
  }

  @TestMethod
  @Timeout(180_000)
  @TestData(false)
  @TestData(true)
  public async keepsAWakeThatARealClaudeCodeSessionStartsOnItsOwnFromAServerItConnectedOnceTheChatTurnsReadOnlyAsync(readOnly: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    using sandbox = new ProviderSandbox(host.directory);
    await using model = await ScriptedMessagesServer.start();
    await using docs = await CountingMcpServer.start();
    await using command = await HeldCommand.start();
    const follower = new RecordingTurnListener();
    const steps = new TestSteps(() => JSON.stringify({ methods: docs.methods, details: follower.details.map(t => t.text) }));
    const tool = `mcp__docs__${CountingMcpServer.TOOL}`;
    if (!readOnly)
      follower.allowOnce(tool, { tool, input: { text: "hello" } }, "allow");
    const answer = (tools: readonly string[], conversation: string): readonly Record<string, unknown>[] => tools.length === 0
      ? [{ type: "text", text: "Title" }]
      : conversation.includes(`toolu_${tool}`) ? [{ type: "text", text: "Wrote" }]
        : conversation.includes("\"Started\"") && !conversation.includes("Do NOT call any tools") && !conversation.includes("Again")
          ? [conversation.includes("toolu_ToolSearch") ? model.toolUse(tool, { text: "hello" })
            : model.toolUse("ToolSearch", { query: `select:${tool}`, max_results: 1 })]
          : conversation.includes("toolu_Bash") ? [{ type: "text", text: "Started" }]
            : tools.includes("Bash") && conversation.includes("Start the server")
              ? [model.toolUse("Bash", { command: command.text, description: "Serve", run_in_background: true })]
              : [{ type: "text", text: "Done." }];
    model.answer = (tools, conversation) => {
      steps.mark(ClaudeAdapterTests.askedBy(conversation.includes("Again") ? 2 : 1), ` with ${String(tools.length)} tools`);
      return answer(tools, conversation);
    };
    const definition = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], docs.url, [], null);
    const provider = host.createProvider().withServerAddress(model.address);
    const programs: RealProgram[] = [];
    const exits: Promise<unknown>[] = [];
    const starter = new WatchingProcessStarter((_, started) => {
      programs.push(new RealProgram(started));
      const number = programs.length;
      steps.mark(ClaudeAdapterTests.startedAs(number));
      started.once(Resources.exitEvent, () => steps.mark(`Claude Code ${String(number)} exited`));
      exits.push(started.hasExited ? Promise.resolve() : once(started, Resources.exitEvent));
    }, sandbox);
    const factory = new AbortRecordingQueryFactory(starter);
    const adapter = ClaudeAdapterTests.realClaude(sandbox, factory, host.timings);
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false, undefined, null,
      () => Promise.resolve(readOnly ? new WakeReach(true, null, []) : new WakeReach(false, provider, [definition])));
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);
    const settings = new RequestedSettings("claude", LocalChatServer.MODEL, null, null, Resources.bypassPermissionMode, false, 32768);

    const turnAsync = async (number: number, name: string, asked: TurnRequest, heard: RecordingTurnListener): Promise<TurnResult> => {
      steps.mark(name);
      const [started, request] = [ClaudeAdapterTests.startedAs(number), ClaudeAdapterTests.askedBy(number)];
      const running = adapter.runTurn(asked, heard, new AbortController().signal);
      try {
        await steps.reachAsync(started, running);
        await steps.reachAsync(request, running);
      }
      finally {
        console.log(`Claude Code ${String(number)}: from TeamRun's call to its start: ${steps.between(name, started)}; `
          + `from there to its first model request: ${steps.between(started, request)}`);
      }
      return await steps.endAsync(`the rest of ${name}`, running);
    };
    let first: TurnResult | null = null;
    let reply: TurnResult | null = null;
    let again: TurnResult | null = null;
    let aborted = false;
    let ownExit = false;
    let finished = false;
    try {
      first = await turnAsync(1, "the first turn", new TurnRequest(provider, host.directory.path, "Start the server", settings, null, [], null, null, {},
        false, null, [definition]), listener);
      command.release();
      reply = await steps.endAsync("the wake", programs.at(0)?.resultAsync(woken, "Claude Code did not wake.", () => factory.aborts.at(0)?.aborted === true)
        ?? Promise.reject(new Error("Claude Code never started")));
      aborted = factory.aborts.at(0)?.aborted === true;
      if (readOnly) {
        await steps.endAsync("the refused session's exit", exits.at(0) ?? Promise.reject(new Error("Claude Code never started")));
        ownExit = true;
      }
      again = await turnAsync(2, "the turn after the wake", new TurnRequest(provider, host.directory.path, "Again", settings, first.nativeSessionId,
        [], null, null), new RecordingTurnListener());
      finished = true;
    }
    finally {
      const closed = steps.endAsync("the adapter's shutdown", adapter.shutdown().then(() => Promise.all(exits)));
      if (finished)
        await closed;
      else
        await closed.catch(() => undefined);
    }
    const connected = docs.methods.slice();
    const notes = follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text);

    const turns = [first, reply, again].map(t => ({ outcome: t?.outcome ?? null, error: String(t?.error ?? null) }));
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, TurnOutcome.Completed]),
      JSON.stringify([first?.outcome, reply?.outcome, again?.outcome]), `${JSON.stringify(turns)} ${steps.seen}`);
    Assert.areEqual(JSON.stringify([readOnly, readOnly]), JSON.stringify([aborted, ownExit]),
      `the refused session's abort fired and its process exited before Again: ${steps.seen}`);
    Assert.areEqual(JSON.stringify(["initialize", "tools/list"]), JSON.stringify(connected.filter(t => t === "initialize" || t === "tools/list").slice(0, 2)),
      steps.seen);
    Assert.areEqual(readOnly, docs.count("tools/call") === 0, `${JSON.stringify(notes)} ${steps.seen}`);
    Assert.areEqual(readOnly, notes.includes(CoreResources.wakeExceedsLaunch), `${JSON.stringify(notes)} ${steps.seen}`);
    Assert.areEqual(1, docs.count("initialize"), steps.seen);
  }

  @TestMethod
  public async sendsAModelServersWholeWindowAsTheAutoCompactWindowTooAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    await using server = await LocalChatServer.start();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withServerAddress(server.address);
    host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    const request = host.createRequest("Hello", provider);

    await adapter.runTurn(request.withRequested(new RequestedSettings("claude", LocalChatServer.MODEL, null, null, null, false, 2_000_000)),
      new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    const options = host.factory.lastOptions;
    const settings = JsonReader.fromValue(options?.settings);
    Assert.areEqual(JSON.stringify([2_000_000, "2000000", "2000000"]), JSON.stringify([settings.readInteger("autoCompactWindow"),
      settings.readObject("env").readString("CLAUDE_CODE_AUTO_COMPACT_WINDOW"), options?.env?.["CLAUDE_CODE_MAX_CONTEXT_TOKENS"]]));
  }

  @TestMethod
  public async fillsOnlyTheModelAServerTurnLeavesOpenAndSendsNoWindowTheServerDoesntReportAsync(): Promise<void> {
    using unknown = new ClaudeTestHost();
    using chosen = new ClaudeTestHost();
    await using server = await LocalChatServer.start();
    unknown.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
    chosen.factory.next = new FakeClaudeQuery([SdkMessages.init("s-2", "none", null, []), SdkMessages.success("s-2", "done")]);
    const open = new RequestedSettings("claude", null, null, null, null, false, null);
    const sized = new RequestedSettings("claude", null, null, null, null, false, 4096);
    const [unknownAdapter, chosenAdapter] = [unknown.createAdapter(), chosen.createAdapter()];

    await unknownAdapter.runTurn(unknown.createRequest("Hello", unknown.createProvider().withServerAddress(server.address)).withRequested(open),
      new RecordingTurnListener(), new AbortController().signal);
    await chosenAdapter.runTurn(chosen.createRequest("Hello", chosen.createProvider().withServerAddress(server.address)).withRequested(sized),
      new RecordingTurnListener(), new AbortController().signal);
    await Promise.all([unknownAdapter.shutdown(), chosenAdapter.shutdown()]);

    const [first, second] = [unknown.factory.lastOptions, chosen.factory.lastOptions];
    Assert.areEqual(JSON.stringify([LocalChatServer.MODEL, null, LocalChatServer.MODEL, "4096"]), JSON.stringify([first?.model,
      first?.env?.["CLAUDE_CODE_MAX_CONTEXT_TOKENS"] ?? null, second?.model, second?.env?.["CLAUDE_CODE_MAX_CONTEXT_TOKENS"]]));
  }

  @TestMethod
  public async offersAndSendsTheLevelsItsModelServerNamesAndHighWhenNoneIsChosenAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    await using server = await LocalChatServer.start();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withServerAddress(server.address);
    const listed: unknown[] = [];
    const sent: unknown[] = [];
    const run = async (effort: string | null): Promise<void> => {
      host.factory.next = new FakeClaudeQuery([SdkMessages.init("s-1", "none", null, []), SdkMessages.success("s-1", "done")]);
      await adapter.runTurn(host.createRequest("Hello", provider, null, LocalChatServer.MODEL, effort), new RecordingTurnListener(), new AbortController().signal);
      sent.push(host.factory.lastOptions?.effort ?? null);
    };
    const list = async (): Promise<void> => {
      const [model] = (await adapter.listModels(provider)).models;
      listed.push([model?.effortLevels, model?.defaultEffort, model?.configuredEffort, model?.effortNames]);
    };

    await list();
    await run("xhigh");
    server.tellLevels("none", "minimal", "low", "high", "xhigh");
    await list();
    for (const effort of ["xhigh", null, "medium"])
      await run(effort);
    server.tellLevels("medium", "low");
    await list();
    await run(null);
    server.tellLevels("none", "minimal");
    await run("high");
    server.tell("POST", "/api/show", { capabilities: ["thinking"], thinking: { values: ["low", "medium", "high"], default: "medium" } });
    await list();
    await run(null);
    server.tell("POST", "/api/show", { capabilities: ["thinking"], thinking: { values: [true, false], default: true } });
    await list();
    await run("high");
    server.tell("POST", "/api/show", { capabilities: ["thinking"], thinking: { values: [false] } });
    await run("high");
    await adapter.shutdown();

    const none = [[], null, null, {}];
    Assert.areEqual(JSON.stringify([none, [["low", "high", "xhigh"], null, "high", { xhigh: "Extra high" }], [["medium", "low"], null, "low", {}],
      [["low", "medium", "high"], "medium", null, {}], none]), JSON.stringify(listed));
    Assert.areEqual(JSON.stringify(["xhigh", "xhigh", "high", "high", "low", null, "medium", null, null]), JSON.stringify(sent));
  }

  @TestMethod
  @Timeout(300_000)
  @TestData(null, 406)
  @TestData(3, 3)
  public async runsARealClaudeCodeReplyPast400StepsWhenUnlimitedAndStopsItAtANumberAsync(limit: number | null, steps: number): Promise<void> {
    using host = new ClaudeTestHost();
    using sandbox = new ProviderSandbox(host.directory);
    await using model = await ScriptedMessagesServer.start();
    const file = host.directory.resolve("note.txt");
    writeFileSync(file, "A note.");
    let answered = 0;
    let conversation = String.empty;
    const stalled = new AbortController();
    const stall = new Deadline(new NodeTimer(), 30_000, () => stalled.abort());
    model.answer = (tools, messages) => {
      if (!tools.includes("Read"))
        return [{ type: "text", text: "Title" }];
      stall.start();
      answered += 1;
      conversation = messages;
      return answered < 406 ? [model.toolUse("Read", { file_path: file })] : [{ type: "text", text: "Read it all." }];
    };
    const provider = host.createProvider().withServerAddress(model.address);
    const exits: Promise<unknown>[] = [];
    const starter = new WatchingProcessStarter((_, started) => exits.push(started.hasExited ? Promise.resolve() : once(started, Resources.exitEvent)), sandbox);
    const adapter = ClaudeAdapterTests.realClaude(sandbox, new AgentSdkQueryFactory(starter), host.timings, { ...sandbox.environment, CLAUDE_CODE_MAX_TURNS: "5" }, () => limit);

    const result = await adapter.runTurn(host.createRequest("Read the note", provider, null, LocalChatServer.MODEL, null, null, Resources.bypassPermissionMode, 200_000),
      new RecordingTurnListener(), stalled.signal);
    stall.end();
    await adapter.shutdown();
    await Promise.all(exits);

    const reached = Object.isNull(limit) ? null : Resources.formatStepLimitReached(Resources.claudeDisplayName, limit);
    Assert.areEqual(JSON.stringify([Object.isNull(limit) ? TurnOutcome.Completed : TurnOutcome.Failed, reached, steps]),
      JSON.stringify([result.outcome, result.error, answered]));
    Assert.isTrue(conversation.includes(`"tool_use_id":"toolu_Read_${String(steps - 1)}"`));
  }

  @TestMethod
  public async passesTheChosenLevelToTheModelServerInARealClaudeCodeTurnAsync(): Promise<void> {
    using host = new ClaudeTestHost();
    using sandbox = new ProviderSandbox(host.directory);
    await using model = await ScriptedMessagesServer.start();
    const provider = host.createProvider().withServerAddress(model.address);
    const exits: Promise<unknown>[] = [];
    const starter = new WatchingProcessStarter((_, started) => exits.push(started.hasExited ? Promise.resolve() : once(started, Resources.exitEvent)), sandbox);
    const adapter = ClaudeAdapterTests.realClaude(sandbox, new AgentSdkQueryFactory(starter), host.timings);

    const result = await Wait.namedAsync("The real Claude Code's turn did not end.", () => adapter.runTurn(host.createRequest("Hello", provider, null, LocalChatServer.MODEL, "xhigh", null, null, 32768),
      new RecordingTurnListener(), new AbortController().signal));
    await adapter.shutdown();
    await Promise.all(exits);

    Assert.areEqual(TurnOutcome.Completed, result.outcome, String(result.error));
    Assert.isTrue(model.efforts.includes("xhigh"), JSON.stringify(model.efforts));
  }
}
