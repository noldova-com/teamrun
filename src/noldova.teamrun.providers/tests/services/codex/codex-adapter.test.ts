/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CheckerReach, Resources as CoreResources, ForkRequest, type IProviderApiKeys, NodeTimer, SessionCarry, type SignInCheck, SessionTokens,
  SharedMcpFailureKind, SharedMcpValues, SummaryTurn, TimeoutException, TitleTurn, type TurnDetail, TurnOutcome, TurnRequest, type TurnResult, type TurnStart,
  TurnSteer, TurnTools, WakeReach, WakeTurn } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { ApiKeyVendor, ApprovalKind, AuthStatus, ChatMemberSettings, DetailKind, InstructionKey, MessageAttachment, type Provider,
  ProviderAbility, ReplyAction, RequestedSettings, RoleApplication, SenderEnvironment,
  SharedMcpHeader, SharedMcpServerDefinition, SharedMcpTransport, UsageResetAnswer } from "@noldova/teamrun.protocol";
import { AppServerException, AppServerUnavailableException, CodexAdapter, CodexAppServerProgram, CommandRunner, ExecutableNotFoundException, type IOrphanSweep, ProcessCommand,
  type IProcessStarter, ProviderAbilityTable, ProviderRefusedException, ProviderTimings, Resources, SharedMcpLaunch, SignInException, SignOutException }
  from "@noldova/teamrun.providers";

import { AbilityChecks } from "../../fixtures/ability-checks/ability-checks.fixture.js";
import { TurnAbilityProbes } from "../../fixtures/ability-checks/turn-ability-probes.fixture.js";
import { ChosenAppServerProgram } from "../../fixtures/chosen-app-server-program.fixture.js";
import { ClosedPort } from "../../fixtures/closed-port.fixture.js";
import { CodexModelListRecording } from "../../fixtures/codex-model-list.recording.js";
import { CodexTestHost } from "../../fixtures/codex-test-host.fixture.js";
import { CountingMcpServer } from "../../fixtures/counting-mcp-server.fixture.js";
import { HeldAppServerDownload } from "../../fixtures/held-app-server-download.fixture.js";
import { HeldDelayTimer } from "../../fixtures/held-delay-timer.fixture.js";
import { FinishedReplies } from "../../fixtures/finished-replies.fixture.js";
import { IdleLimit } from "../../fixtures/idle-limit.fixture.js";
import { HeldSecretWait } from "../../fixtures/held-secret-wait.fixture.js";
import { KeptRunningStarter } from "../../fixtures/kept-running-starter.fixture.js";
import { LocalChatServer } from "../../fixtures/local-chat-server.fixture.js";
import { NamedApiKeys } from "../../fixtures/named-api-keys.fixture.js";
import { PlanToolRule } from "../../fixtures/plan-tool-rule.fixture.js";
import type { ProgramRecorder } from "../../fixtures/program-recorder.fixture.js";
import { OfferedSettingsCase } from "../../fixtures/offered-settings-case.fixture.js";
import { RecordingLeftGit } from "../../fixtures/recording-left-git.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { RecordingMcpEndpoint } from "../../fixtures/recording-mcp-endpoint.fixture.js";
import { RealCodex } from "../../fixtures/real-codex.fixture.js";
import { ProcessExit } from "../../../src/models/process-exit.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { SavingTaskListener } from "../../fixtures/saving-task-listener.fixture.js";
import { FlakyStopStarter } from "../../fixtures/flaky-stop-starter.fixture.js";
import { FollowableWakeTurn } from "../../fixtures/followable-wake-turn.fixture.js";
import { RefusedStopStarter } from "../../fixtures/refused-stop-starter.fixture.js";
import { RunningProgramsStarter } from "../../fixtures/running-programs-starter.fixture.js";
import { ScriptedResponsesServer } from "../../fixtures/scripted-responses-server.fixture.js";
import { TestProgram } from "../../fixtures/test-program.fixture.js";
import { TokenRecordingTurnListener } from "../../fixtures/token-recording-turn-listener.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { WatchingProcessStarter } from "../../fixtures/watching-process-starter.fixture.js";

class ResumeNoteStoppingListener extends RecordingTurnListener {
  public readonly stop: AbortController = new AbortController();

  public override async onDetailAsync(detail: TurnDetail): Promise<void> {
    if (detail.text.startsWith(Resources.formatResumeFailed(String.empty)))
      this.stop.abort();
    await super.onDetailAsync(detail);
  }
}

class StartStoppingListener extends RecordingTurnListener {
  public readonly stop: AbortController = new AbortController();

  public override async onStartedAsync(start: TurnStart): Promise<void> {
    this.stop.abort();
    await super.onStartedAsync(start);
  }
}

@TestClass
export class CodexAdapterTests {
  private static readonly unsetProviderFields: Readonly<Record<string, null | boolean>> = { model_catalog_url: null, usage_url: null, env_key: null,
    env_key_instructions: null, experimental_bearer_token: null, auth: null, gateway_oauth: null, aws: null, project_id: null, location: null,
    credential_file: null, capabilities: null, query_params: null, http_headers: null, env_http_headers: null, request_max_retries: null,
    stream_max_retries: null, stream_idle_timeout_ms: null, websocket_connect_timeout_ms: null, requires_openai_auth: false, supports_websockets: false,
    supports_standalone_web_search: false };
  private static readonly stopWaitsForTheWindow: string = "the row says can't, and making the Stop control and stop tool read it isn't built yet";
  private static readonly persistentModels: string = JSON.stringify({ data: [
    { model: "gpt-persist", hidden: false, displayName: "Persist", description: "Fixture", isDefault: true, defaultReasoningEffort: "medium",
      supportedReasoningEfforts: [{ reasoningEffort: "medium" }, { reasoningEffort: "persistent" }] }], nextCursor: null });
  private static readonly configuredModels: string = JSON.stringify({ data: [
    { model: "gpt-5.6-sol", hidden: false, displayName: "Sol", description: "Fixture", isDefault: true, defaultReasoningEffort: "low",
      supportedReasoningEfforts: [{ reasoningEffort: "high" }, { reasoningEffort: "low" }] },
    { model: "gpt-astra", hidden: false, displayName: "Astra", description: "Fixture", isDefault: false, defaultReasoningEffort: "medium",
      supportedReasoningEfforts: [{ reasoningEffort: "medium" }, { reasoningEffort: "xhigh" }], inputModalities: ["text", "image"], defaultServiceTier: "priority",
      serviceTiers: [{ id: "priority", name: "Fast", description: "" }] },
    { model: "gpt-hidden", hidden: true }], nextCursor: null });

  @TestMethod
  public async refusesToContinueAnInterruptedReplyInAFreshSession(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const session = "gone";
    const listener = new RecordingTurnListener();
    const request = host.createRequest("complete", null, session).continueIn(session);

    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(session, result.nativeSessionId);
    Assert.isFalse(result.isSent);
    Assert.areEqual(0, listener.starts.length);
  }

  @TestMethod
  @TestData(null)
  @TestData(143)
  @TestData(0)
  @TestData(1)
  public async reportsTheProgramsExitDuringAReply(code: number | null): Promise<void> {
    await using host = new CodexTestHost();
    const programs = host.programs;
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    const run = adapter.runTurn(host.createRequest(Object.isNull(code) ? "hold" : code === 1 ? "streamExit" : `streamExit${code}`), listener, new AbortController().signal);
    if (Object.isNull(code)) {
      await Wait.untilOrSettled(() => listener.details.length === 1, run);
      const server = programs.started[0];
      Assert.isDefined(server);
      Assert.isTrue(TestProgram.end(server.processId));
    }
    const result = await run;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("thread-1", result.nativeSessionId);
    const expected = Object.isNull(code) ? process.platform === "win32" ? new ProcessExit(1, null) : new ProcessExit(null, "SIGTERM") : new ProcessExit(code, null);
    Assert.areEqual(JSON.stringify([expected]), JSON.stringify(listener.programExits), programs.closed.map(t => t.stderr).join("\n"));
  }

  @TestMethod
  public async readsAThreadsCompactionSummaryFromTheProvidersProfileOrTheDefaultOneAndKnowsWhichThreadsAreThere(): Promise<void> {
    await using host = new CodexTestHost();
    const provider = host.createProvider();
    const native = host.directory.resolve("native");
    const write = (folder: string, text: string): void => {
      mkdirSync(join(folder, "sessions", "2026", "11", "12"), { recursive: true });
      writeFileSync(join(folder, "sessions", "2026", "11", "12", "rollout-2026-11-12T08-00-00-t-1.jsonl"),
        JSON.stringify({ timestamp: "t", type: "compacted", payload: { message: text } }));
    };
    write(provider.profileDir, "Profile summary");
    write(native, "Default summary");
    const adapter = host.createAdapter({ ...host.environment, CODEX_HOME: native });

    const read = [await adapter.readCompaction(provider, "t-1"), await adapter.readCompaction(null, "t-1")];
    const known = [await adapter.hasSessionAsync(provider, "t-1"), await adapter.hasSessionAsync(null, "t-1"), await adapter.hasSessionAsync(provider, "t-2")];

    Assert.areEqual("Profile summary|Default summary", read.join("|"));
    Assert.areEqual("true,true,false", known.join(","));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async stopsBothLaunchesWhenTheProfileMovesOrTheyGoIdle(move: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    await adapter.listModels(provider);
    await adapter.listModels(provider.withOwnMcpServers(true));
    Assert.areEqual(2, adapter.clientCount);

    if (move)
      await adapter.listModels(host.createProvider(provider.id, "new-profile"));
    else
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "Both servers must have idle timers.", 2);
    await host.programs.endedAt(2);

    Assert.areEqual(move ? 1 : 0, adapter.clientCount);
  }

  @TestMethod
  public async startsAnAppServerInAProvidersNewProfileFolderAndEndsTheOldOne(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "env" });
    const before = host.createProvider("acc-1", "work");
    const after = host.createProvider("acc-1", "home");
    try {
      const first = await adapter.checkSignIn(before);
      const second = await adapter.checkSignIn(after);
      Assert.areEqual(before.profileDir, first.identity?.email);
      Assert.areEqual(after.profileDir, second.identity?.email);
      await host.programs.endedAt(1);

      Assert.areEqual(2, host.programs.started.length);
      Assert.areEqual(1, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsAnAppServerInAProvidersNewProfileFolderAfterItsOldOneEnded(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "env" });
    const before = host.createProvider("acc-1", "work");
    const after = host.createProvider("acc-1", "home");
    try {
      await adapter.checkSignIn(before);
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await host.programs.endedAt(1);
      const moved = await adapter.checkSignIn(after);

      Assert.areEqual(after.profileDir, moved.identity?.email);
      Assert.areEqual(2, host.programs.started.length);
      Assert.areEqual(1, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async dropsTheAppServerOfAProvidersOldFolderWhoseStartFailsAfterTheMove(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: "release", TEAMRUN_FAKE_CODEX_ACCOUNT: "env" });
    const before = host.createProvider("acc-1", "work");
    const after = host.createProvider("acc-1", "home");
    mkdirSync(after.profileDir, { recursive: true });
    writeFileSync(join(after.profileDir, "initialize-release"), "\n");
    try {
      const listing = adapter.listModels(before).then(() => "listed", (error: unknown) => error);
      await Wait.untilOrSettled(() => existsSync(join(before.profileDir, "initialize-held")), listing);
      const moved = await adapter.checkSignIn(after);
      const atMove = await Promise.race([listing, Promise.resolve("pending")]);
      writeFileSync(join(before.profileDir, "initialize-release"), "fail\n");
      const failure = await listing;
      await host.programs.endedAt(1);

      Assert.areEqual("pending", atMove);
      Assert.areEqual(after.profileDir, moved.identity?.email);
      Assert.isInstanceOf(failure, AppServerException);
      Assert.areEqual(2, host.programs.started.length);
      Assert.areEqual(1, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsAProvidersOldAppServerWhileItsTurnOrKeptThreadHoldsItAfterTheFolderMovesAndEndsItOnceReleased(running: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "env" });
    const before = host.createProvider("acc-1", "work");
    const after = host.createProvider("acc-1", "home");
    const listener = new RecordingTurnListener();
    const controller = new AbortController();
    try {
      const first = adapter.runTurn(host.createRequest(running ? "streamOnInterrupt" : "complete", before), listener, controller.signal);
      await Wait.untilOrSettled(() => listener.details.length === 1, first);
      const old = host.programs.started[0]?.processId ?? -1;
      const second = await adapter.runTurn(host.createRequest("complete", after), new RecordingTurnListener(), new AbortController().signal);
      const endedWhileHeld = host.programs.ended.includes(old);
      controller.abort();
      const firstResult = await first;
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await host.programs.endOf(old);
      const moved = await adapter.checkSignIn(after);

      Assert.areEqual(running ? TurnOutcome.Interrupted : TurnOutcome.Completed, firstResult.outcome, firstResult.error ?? "no error");
      Assert.areEqual(TurnOutcome.Completed, second.outcome, second.error ?? "no error");
      Assert.isFalse(endedWhileHeld);
      Assert.areEqual(after.profileDir, moved.identity?.email);
      Assert.areEqual(2, host.programs.started.length);
      Assert.areEqual(1, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async keepsAProvidersNewAppServerWhenACallFromBeforeTheMoveStillNamesTheOldFolder(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "env" });
    const before = host.createProvider("acc-1", "work");
    const after = host.createProvider("acc-1", "home");
    try {
      await adapter.checkSignIn(before);
      const moved = await adapter.checkSignIn(after);
      const stale = await adapter.checkSignIn(before);
      const current = await adapter.checkSignIn(after);
      await host.programs.endedAt(1);

      Assert.areEqual(`${after.profileDir}|${before.profileDir}|${after.profileDir}`,
        [moved, stale, current].map(t => t.identity?.email).join("|"));
      Assert.areEqual(3, host.programs.started.length);
      Assert.areEqual(JSON.stringify([host.programs.started[0]?.processId]), JSON.stringify(host.programs.ended));
      Assert.areEqual(2, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async carriesAThreadsRolloutFileIntoTheOtherAccountsProfileReplacingAnEarlierCopy(): Promise<void> {
    await using host = new CodexTestHost();
    const from = host.createProvider("acc-1", "work");
    const to = host.createProvider("acc-2", "team");
    const day = join("sessions", "2026", "11", "12");
    const name = "rollout-2026-11-12T08-00-00-t-1.jsonl";
    mkdirSync(join(from.profileDir, day), { recursive: true });
    writeFileSync(join(from.profileDir, day, name), "{\"type\":\"session_meta\"}\n{\"type\":\"compacted\"}\n");
    mkdirSync(join(to.profileDir, day), { recursive: true });
    writeFileSync(join(to.profileDir, day, name), "{\"type\":\"session_meta\"}\n");
    const adapter = host.createAdapter();

    const carried = await adapter.carrySession(from, to, "t-1");

    Assert.areEqual(SessionCarry.Carried, carried);
    Assert.areEqual(readFileSync(join(from.profileDir, day, name), "utf8"), readFileSync(join(to.profileDir, day, name), "utf8"));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async carriesNoThreadWhoseRolloutFileIsMissingAndLogsAProfileItCantRead(hasSessions: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const from = host.createProvider("acc-1", "work");
    const to = host.createProvider("acc-2", "team");
    if (hasSessions)
      mkdirSync(join(from.profileDir, "sessions"), { recursive: true });
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);

    const carried = await adapter.carrySession(from, to, "t-1");

    Assert.areEqual(SessionCarry.Unread, carried);
    Assert.areEqual(false, existsSync(join(to.profileDir, "sessions")));
    Assert.areEqual(hasSessions ? 0 : 1, log.lines.filter(t => t.startsWith(Resources.formatSessionNotCarried("Codex", "t-1", ""))).length);
  }

  @TestMethod
  public async waitsForTheReloadOfAThreadKeptAfterTwoTurnsBeforeCarryingItSoAMoveBackReadsTheCopy(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_UNSUBSCRIBE: "slow" });
    const from = host.createProvider("acc-1", "work");
    const to = host.createProvider("acc-2", "team");
    let carried: SessionCarry | null = null;
    let threadId = String.empty;
    let reloaded: readonly string[] = [];
    try {
      threadId = String((await adapter.runTurn(host.createRequest("echo", from), new RecordingTurnListener(), new AbortController().signal)).nativeSessionId);
      await adapter.runTurn(host.createRequest("echo", from, threadId), new RecordingTurnListener(), new AbortController().signal);
      const day = join(from.profileDir, "sessions", "2026", "11", "12");
      mkdirSync(day, { recursive: true });
      writeFileSync(join(day, `rollout-2026-11-12T08-00-00-${threadId}.jsonl`), "{\"type\":\"session_meta\"}\n");
      carried = await adapter.carrySession(from, to, threadId);
      const marks = join(from.profileDir, "unarchived");
      reloaded = existsSync(marks) ? readFileSync(marks, "utf8").split(",") : [];
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(SessionCarry.Carried, carried);
    Assert.areEqual(threadId, reloaded.filter(t => t === threadId).join(","));
  }

  @TestMethod
  public async carriesNoThreadWhileItsBackgroundTaskStillRuns(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const to = host.createProvider("acc-2", "team");
    let carried: SessionCarry | null = null;
    try {
      const threadId = (await adapter.runTurn(CodexAdapterTests.toolRequest(host, "background", null,
        new RecordingMcpEndpoint(new SessionTokens(), "turn-1")), listener, new AbortController().signal)).nativeSessionId;
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      carried = await adapter.carrySession(null, to, String(threadId));
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(SessionCarry.Held, carried);
    Assert.areEqual(false, existsSync(join(to.profileDir, "sessions")));
  }

  @TestMethod
  public async turnsOffThePersonsOwnServersAndAppsInATitleThreadEvenWhenTheProviderUsesThem(): Promise<void> {
    await using host = new CodexTestHost();
    const servers = { docs: { command: "docs" }, notes: { url: "https://example.com/mcp", enabled: true } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MCP_SERVERS: JSON.stringify(servers) });
    const provider = host.createProvider().withOwnMcpServers(true);
    const asked = host.createRequest("echo");

    const answer = await TitleTurn.ask(adapter, new TurnRequest(provider, asked.workingDirectory, asked.prompt, asked.requested, null, [], null, null, {}, false, null, [],
      null, () => false, SharedMcpValues.none, null, true), new AbortController().signal);
    await adapter.shutdown();

    const config = (JSON.parse(String(answer)) as { thread: { config: Record<string, Record<string, unknown>> } }).thread.config;
    Assert.areEqual(JSON.stringify({ docs: { enabled: false }, notes: { enabled: false } }), JSON.stringify(config["mcp_servers"]));
    Assert.areEqual(false, config["features"]?.["apps"]);
  }

  @TestMethod
  @TestData("9.9.9", true)
  @TestData("0.150.0", true)
  @TestData("0.149.0", false)
  public async startsTheThreadOfATurnThatDelegatesNothingWithCodexsOwnSubAgentsOffAndLeavesThemOnOtherwise(version: string, isKnown: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter(CodexAdapterTests.versioned(host, version, null));
    const asked = host.createRequest("echo");
    const listener = new RecordingTurnListener();
    await adapter.runTurn(new TurnRequest(null, asked.workingDirectory, asked.prompt, asked.requested, null, [], null, null, {}, false, null, [], null,
      () => false, SharedMcpValues.none, null, false, null, false, null, [], null, false), listener, new AbortController().signal);
    await adapter.runTurn(asked, listener, new AbortController().signal);
    await adapter.shutdown();

    const configs = listener.texts.map(t => JsonReader.parse(String(t)).readObject("thread").readObject("config").toJson());
    Assert.areEqual(JSON.stringify([isKnown ? { enabled: false } : null, null]), JSON.stringify(configs.map(t => t["agents"] ?? null)));
    const features = configs.map(t => JSON.stringify(t["features"]));
    Assert.areEqual(JSON.stringify([
      JSON.stringify({ plugins: false, apps: false, browser_use: false, computer_use: false, multi_agent: false, multi_agent_v2: false }),
      JSON.stringify({ plugins: false, apps: false, browser_use: false, computer_use: false })]), JSON.stringify(features));
  }

  @TestMethod
  public async asksForATitleInAThreadWithNoToolsThatCodexKeepsNowhere(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const asked = host.createRequest("echo");
    const answer = await TitleTurn.ask(adapter, new TurnRequest(null, asked.workingDirectory, asked.prompt, asked.requested, null, [], null, null, {}, false, null, [], null,
      () => false, SharedMcpValues.none, null, true), new AbortController().signal);
    const listener = new RecordingTurnListener();
    await adapter.runTurn(asked, listener, new AbortController().signal);
    await adapter.shutdown();

    const thread = (JSON.parse(String(answer)) as { thread: { ephemeral: boolean; sandbox: string; approvalPolicy: string; config: Record<string, unknown> } }).thread;
    Assert.isTrue(thread.ephemeral);
    Assert.areEqual("read-only", thread.sandbox);
    Assert.areEqual("never", thread.approvalPolicy);
    Assert.areEqual(JSON.stringify({ plugins: false, hooks: false, shell_tool: false, unified_exec: false, multi_agent: false, multi_agent_v2: false, apps: false, goals: false,
      image_generation: false, view_image: false, sleep_tool: false, skill_search: false, tool_suggest: false, browser_use: false, computer_use: false, in_app_browser: false,
      memories: false, skill_mcp_dependency_install: false, workspace_dependencies: false, code_mode_host: false }), JSON.stringify(thread.config["features"]));
    Assert.areEqual(JSON.stringify({ update_plan: { enabled: false }, view_image: false }), JSON.stringify(thread.config["tools"]));
    Assert.areEqual("disabled", thread.config["web_search"]);
    const usual = (JSON.parse(String(listener.texts[0])) as { thread: { ephemeral: boolean; config: Record<string, unknown> } }).thread;
    Assert.isFalse(usual.ephemeral);
    Assert.areEqual("{}|[]", `${JSON.stringify(thread.config["plugins"])}|${JSON.stringify(thread.config["notify"])}`);
    Assert.areEqual(JSON.stringify({ plugins: false, apps: false, browser_use: false, computer_use: false }), JSON.stringify(usual.config["features"]));
    Assert.isUndefined(usual.config["plugins"]);
    Assert.isUndefined(usual.config["notify"]);
    Assert.isUndefined(usual.config["web_search"]);
  }

  @TestMethod
  @TestData("9.9.9", null)
  @TestData("0.179.0", null)
  @TestData("9.9.9", "codex-cli (fake)")
  public async startsATitleThreadOnlyInCodexsIsolatedMode(version: string, userAgent: string | null): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter(CodexAdapterTests.versioned(host, version, userAgent));
    const listener = new RecordingTurnListener();
    const result = await adapter.askIsolated(CodexAdapterTests.isolated(host.createRequest("echo")), listener, new AbortController().signal);
    await adapter.runTurn(host.createRequest("echo"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result?.outcome, CodexAdapterTests.reasonOf(result));
    const threads = listener.texts.map(t => JsonReader.parse(String(t)).readObject("thread"));
    const fields = ["isolatedDynamicTools", "dynamicTools", "environments", "baseInstructions"];
    Assert.areEqual(JSON.stringify([fields, []]), JSON.stringify(threads.map(t => fields.filter(field => t.hasField(field)))));
    Assert.areEqual(JSON.stringify([{ enabled: false }, null]), JSON.stringify(threads.map(t => t.readObject("config").toJson()["agents"] ?? null)));
    const title = threads[0]?.toJson() ?? {};
    Assert.areEqual(JSON.stringify([true, [], [], "Answer the message from its text alone.", ""]),
      JSON.stringify([...fields, "developerInstructions"].map(t => title[t])));
  }

  @TestMethod
  @TestData(null)
  @TestData("codex-cli (fake)")
  public async sendsATitleTurnNothingWhenCodexDoesNotConfirmItsIsolatedMode(userAgent: string | null): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...CodexAdapterTests.versioned(host, "9.9.9", userAgent), TEAMRUN_FAKE_CODEX_ISOLATED: "ignored" });
    const listener = new RecordingTurnListener();
    const result = await adapter.askIsolated(CodexAdapterTests.isolated(host.createRequest("echo")), listener, new AbortController().signal);
    const title = await TitleTurn.ask(adapter, CodexAdapterTests.isolated(host.createRequest("echo")), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result?.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("Codex didn't start in its isolated mode, so TeamRun sent it nothing.", result?.error);
    Assert.areEqual(false, result?.isSent);
    Assert.areEqual(0, listener.texts.length);
    Assert.areEqual(0, listener.starts.length);
    Assert.isNull(title);
  }

  @TestMethod
  @TestData("0.178.9")
  @TestData("0.149.0")
  public async asksAnOlderCodexForNoTitleAndNoSummaryAndRunsItsChatsAsBefore(version: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter(CodexAdapterTests.versioned(host, version, null));
    const listener = new RecordingTurnListener();
    const request = CodexAdapterTests.isolated(host.createRequest("echo"));
    const signal = new AbortController().signal;

    const asked = [await adapter.askIsolated(request, listener, signal), await TitleTurn.ask(adapter, request, signal),
      await SummaryTurn.ask(adapter, request, signal)];
    const unsent = `${listener.starts.length} ${listener.texts.length}`;
    const chat = await adapter.runTurn(host.createRequest("echo"), listener, signal);
    const clients = adapter.clientCount;
    await adapter.shutdown();

    Assert.areEqual("null null null", asked.map(t => JSON.stringify(t)).join(" "));
    Assert.areEqual("0 0", unsent);
    Assert.areEqual(`${TurnOutcome.Completed} 1 1`, `${chat.outcome} ${listener.texts.length} ${clients}`, CodexAdapterTests.reasonOf(chat));
  }

  private static versioned(host: CodexTestHost, version: string, userAgent: string | null): NodeJS.ProcessEnv {
    return { ...host.environment, TEAMRUN_FAKE_CODEX_VERSION: version, ...Object.isNull(userAgent) ? {} : { TEAMRUN_FAKE_CODEX_USER_AGENT: userAgent } };
  }

  @TestMethod
  @TestData("9.9.9", "darwin", CheckerReach.Material)
  @TestData("0.180.0", "darwin", CheckerReach.Material)
  @TestData("0.179.9", "darwin", CheckerReach.None)
  @TestData("unknown", "darwin", CheckerReach.None)
  @TestData("9.9.9", "linux", CheckerReach.None)
  @TestData("9.9.9", "win32", CheckerReach.None)
  public async checksOnlyWithAVersionAndOnASystemItWasTriedOn(version: string, platform: string, reach: CheckerReach): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION: version }, host.command, host.timings, host.timer, null, platform);

    Assert.areEqual(`${version} ${platform} ${reach}`, `${version} ${platform} ${await adapter.checkerReachAsync()}`);
    await adapter.shutdown();
  }

  @TestMethod
  public async checksNothingWhereCodexIsNotInstalled(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter(host.environment, null, host.timings, host.timer, null, "darwin");

    Assert.areEqual(CheckerReach.None, await adapter.checkerReachAsync());
    await adapter.shutdown();
  }

  @TestMethod
  public async sendsAChangeOnlyAfterTheIsolatedStartAndTheLastConfirmation(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION: "0.180.0" });
    const listener = new RecordingTurnListener();
    const seen: string[] = [];
    const request = CodexAdapterTests.answering(host, "echo", () => {
      seen.push(`${listener.starts.length} ${listener.texts.length}`);
      return Promise.resolve();
    });

    const result = await adapter.askIsolated(request, listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result?.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("1 0", seen.join());
    const thread = JsonReader.parse(String(listener.texts[0])).readObject("thread");
    Assert.areEqual("true true", `${thread.readBoolean("isolatedDynamicTools")} ${thread.readBoolean("ephemeral")}`);
  }

  @TestMethod
  public async sendsNoChangeThatIsNotConfirmed(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const refused = CodexAdapterTests.answering(host, "echo", () => Promise.reject(new Error("The folder is private.")));

    const error = await Assert.throwsAsync(() => adapter.askIsolated(refused, listener, new AbortController().signal), Error);
    const stop = new AbortController();
    const stopped = await adapter.askIsolated(CodexAdapterTests.answering(host, "echo", () => {
      stop.abort();
      return Promise.resolve();
    }), listener, stop.signal);
    await adapter.shutdown();

    Assert.areEqual("The folder is private.", error.message);
    Assert.areEqual(`${TurnOutcome.Interrupted} false`, `${String(stopped?.outcome)} ${String(stopped?.isSent)}`, CodexAdapterTests.reasonOf(stopped));
    Assert.areEqual(0, listener.texts.length);
  }

  @TestMethod
  @TestData("0.180.0", "ignored")
  @TestData("0.179.9", "")
  @TestData("unknown", "")
  public async sendsNoChangeWithoutAConfirmedIsolatedStartOfATriedVersion(version: string, isolated: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION: version, TEAMRUN_FAKE_CODEX_ISOLATED: isolated });
    const listener = new RecordingTurnListener();
    let confirmations = 0;

    const result = await adapter.askIsolated(CodexAdapterTests.answering(host, "echo", () => {
      confirmations++;
      return Promise.resolve();
    }), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(`${TurnOutcome.Failed} false ${Resources.codexNotIsolated}`,
      `${String(result?.outcome)} ${String(result?.isSent)} ${String(result?.error)}`);
    Assert.areEqual("0 0", `${confirmations} ${listener.texts.length}`);
  }

  @TestMethod
  @TestData("toolThenAnswer")
  @TestData("plan")
  @TestData("approve")
  public async endsACheckThatStartsAnyTool(scenario: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    const result = await adapter.askIsolated(CodexAdapterTests.answering(host, scenario, () => Promise.resolve()), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(`${TurnOutcome.Failed} ${Resources.codexUsedTool}`, `${String(result?.outcome)} ${String(result?.error)}`);
    Assert.areEqual(0, listener.asks.length);
  }

  @TestMethod
  public async sendsNothingToACheckThatEndedWhileItWasBeingConfirmed(): Promise<void> {
    await using host = new CodexTestHost();
    const directory = host.directory.path;
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_EARLY_REQUEST: directory });
    const listener = new RecordingTurnListener();

    const result = await adapter.askIsolated(CodexAdapterTests.answering(host, "echo", async () => {
      writeFileSync(join(directory, "confirming"), "");
      await Wait.until(() => existsSync(join(directory, "answered")), "Codex got no answer to its early request.");
    }), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(`${TurnOutcome.Failed} false ${Resources.codexUsedTool}`, `${String(result?.outcome)} ${String(result?.isSent)} ${String(result?.error)}`);
    Assert.areEqual("true false 0", `${existsSync(join(directory, "answered"))} ${existsSync(join(directory, "turn-started"))} ${listener.texts.length}`);
  }

  private static answering(host: CodexTestHost, prompt: string, confirm: () => Promise<void>): TurnRequest {
    return TurnRequest.answering(null, host.directory.path, prompt, new RequestedSettings("codex", null, null), confirm);
  }

  @TestMethod
  public async sendsCodexThePlanToolRuleAndTheSteeredMessageRuleWithTheTeammatesInstructions(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    try {
      await PlanToolRule.expectSentAsync(adapter, host.createRequest("role-payload"), true);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async appliesCurrentRoleInstructionsAndUsesFullContextAfterResumeFailure(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    try {
      for (const resume of [null, "resumable", "missing"]) {
        const listener = new RecordingTurnListener();
        const request = new TurnRequest(null, host.directory.path, "role-payload incremental", new RequestedSettings("codex", null, null),
          resume, [], "Review carefully", "role-payload full transcript");
        const result = await adapter.runTurn(request, listener, new AbortController().signal);
        Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
        const payload = JSON.parse(listener.details.find(t => t.kind === DetailKind.Text)!.text);
        Assert.areEqual("Review carefully", payload.thread.developerInstructions);
        Assert.areEqual(resume === "resumable" ? request.prompt : request.freshPrompt, payload.input[0].text);
        Assert.areEqual(RoleApplication.Instructions, listener.starts[0]?.roleApplied);
      }
      const cleared = new RecordingTurnListener();
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null),
        "resumable"), cleared, new AbortController().signal);
      Assert.areEqual("", JSON.parse(cleared.details.find(t => t.kind === DetailKind.Text)!.text).thread.developerInstructions);
      Assert.isNull(cleared.starts[0]?.roleApplied);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async tellsAThreadThatGoesOnItsInstructionsOnceWhenItMayNotKnowThemAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const edits = new Map([[InstructionKey.RoleChanged, "Now: {role}"]]);
    const reasons: (string | null)[] = [];
    let session: string | null = null;
    const runAsync = async (resume: string | null, role: string | null, prompt: string = "role-payload"): Promise<string> => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("codex", null, null), resume, [], role, null, {},
        false, null, [], null, () => false, SharedMcpValues.none, null, false, null, false, null, [], null, true, edits), listener, new AbortController().signal);
      if (result.outcome !== TurnOutcome.Completed) {
        reasons.push(result.error);
        return result.outcome;
      }
      session = result.nativeSessionId;
      return JSON.stringify(JSON.parse(String(listener.details.find(t => t.kind === DetailKind.Text)?.text)).context);
    };
    const told = (role: string): string => JSON.stringify({ teamrun_instructions: { kind: "application", value: `Now: ${role}` } });
    try {
      const seen = [await runAsync(null, "First"), await runAsync(session, "First"), await runAsync(session, "Second", "reject"), await runAsync(session, "Second"),
        await runAsync(session, "Second"), await runAsync(session, null), await runAsync(session, "First"), await runAsync("resumable", "Old"), await runAsync("resumable", "Old"),
        await runAsync("resumable", CoreResources.formatTeammateInstructions("Old", null)), await runAsync("resumable", CoreResources.formatTeammateInstructions(null, null)),
        await runAsync("resumable", CoreResources.formatTeammateInstructions(null, null))];

      Assert.areEqual(["null", "null", TurnOutcome.Failed, told("Second"), "null", "null", told("First"), told("Old"), "null",
        told(`Old\n\n${CoreResources.planToolInstructions}`), told(CoreResources.planToolInstructions), "null"].join("\n"), seen.join("\n"),
        reasons.join("; "));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async releasesTheOtherAccountsServerAsSoonAsItsRunningTurnEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withOwnMcpServers(true);
    const listener = new RecordingTurnListener();
    const controller = new AbortController();
    const request = host.createRequest("streamOnInterrupt", provider.withOwnMcpServers(false), null, null, null, null, "read-only");
    const turn = adapter.runTurn(request, listener, controller.signal);
    await Wait.untilOrSettled(() => listener.details.length === 1, turn);
    const old = host.programs.started[0]?.processId ?? -1;
    await adapter.signOut(provider);
    Assert.isFalse(host.programs.ended.includes(old));
    controller.abort();
    Assert.areEqual(TurnOutcome.Interrupted, (await turn).outcome, CodexAdapterTests.reasonOf(await turn));
    await host.programs.endOf(old);
    Assert.areEqual(1, adapter.clientCount);
  }

  @TestMethod
  public async signsOutWhenTheOtherServerFailsToStart(): Promise<void> {
    await using host = new CodexTestHost();
    const provider = host.createProvider().withOwnMcpServers(true);
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: "release" });
    const release = join(provider.profileDir, "initialize-release");
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(release, "\n");
    await adapter.listModels(provider);
    writeFileSync(release, "");
    const listing = adapter.listModels(provider.withOwnMcpServers(false)).then(() => "listed", (error: unknown) => error);
    await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "initialize-held")), listing);
    Assert.areEqual(2, adapter.clientCount);
    const signingOut = adapter.signOut(provider);
    await Wait.untilOrSettled(() => adapter.clientCount === 1, signingOut);
    writeFileSync(release, "fail\n");
    await signingOut;
    Assert.isInstanceOf(await listing, AppServerException);
    Assert.areEqual(1, adapter.clientCount);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async replacesTheOtherServerWhenTheAccountChanges(signIn: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const provider = host.createProvider().withOwnMcpServers(true);
    const restricted = provider.withOwnMcpServers(false);
    const adapter = host.createAdapter(signIn ? { ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none" } : host.environment);
    await adapter.listModels(restricted);
    const first = host.programs.started[0]?.processId ?? -1;
    if (!signIn) {
      const request = host.createRequest("complete", restricted, null, null, null, null, "read-only");
      const started = await adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal);
      Assert.areEqual(TurnOutcome.Completed, started.outcome, CodexAdapterTests.reasonOf(started));
    }
    if (signIn)
      await adapter.signIn(provider, new AbortController().signal, { openLink: (): void => undefined });
    else
      await adapter.signOut(provider);
    await host.programs.endOf(first);
    Assert.areEqual(1, adapter.clientCount);
    await adapter.listModels(restricted);
    Assert.areEqual(3, host.programs.started.length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsRealCodexChatsGoingAcrossModeChangesOrAnUpdateAsync(update: boolean): Promise<void> {
    await using codex = await RealCodex.start();
    await using model = await ScriptedResponsesServer.start();
    const { host } = codex;
    const provider = host.createProvider().withServerAddress(model.address);
    const adapter = codex.createAdapter();
    const controller = new AbortController();
    const answer = Promise.withResolvers<void>();
    model.answer = async (_tools, conversation) => {
      if (conversation.includes("Keep working"))
        await answer.promise;
      return [model.text("Done.")];
    };
    const reply = async (prompt: string, readOnly: boolean, session: string | null): Promise<string | null> => {
      const request = host.createRequest(prompt, provider.withOwnMcpServers(!readOnly), session, "fake-model", null, null, readOnly ? "read-only" : null);
      const result = await codex.stepAsync(prompt, adapter.runTurn(request, new RecordingTurnListener(), controller.signal));
      Assert.areEqual(TurnOutcome.Completed, result.outcome, result.error ?? codex.seen);
      Assert.isFalse(Object.isNull(result.nativeSessionId));
      if (!Object.isNull(session))
        Assert.areEqual(session, result.nativeSessionId);
      return result.nativeSessionId;
    };
    let hasPassed = false;
    try {
      const ordinary = await reply("First ordinary message", false, null);
      const old = host.programs.started[0]?.processId ?? -1;
      const working = reply("Keep working", false, null);
      try {
        await Wait.untilOrSettled(() => model.conversations.some(t => t.includes("Keep working")), working);
        if (update) {
          host.versionReader.stamp = "updated";
          host.versionReader.versions = ["98.76.54"];
          await reply("Ordinary after external update", false, ordinary);
          Assert.isFalse(host.programs.ended.includes(old));
          Assert.areEqual(2, adapter.clientCount);
        }
        else {
          const reading = await reply("First read-only message", true, null);
          for (const message of ["Second", "Third"])
            await Promise.all([reply(message + " ordinary message", false, ordinary), reply(message + " read-only message", true, reading)]);
          await reply("Change to read-only", true, ordinary);
          await adapter.closeSessions([String(ordinary)]);
          await reply("Change back to ordinary", false, ordinary);
          const archive = CodexAdapterTests.commandRequest(host, "/archive", ordinary, provider.withOwnMcpServers(false));
          const archived = await adapter.runTurn(archive, new RecordingTurnListener(), controller.signal);
          Assert.areEqual(TurnOutcome.Completed, archived.outcome, CodexAdapterTests.reasonOf(archived));
          Assert.areEqual(2, adapter.clientCount);
        }
      }
      finally {
        answer.resolve();
        await working;
      }
      if (update) {
        const other = await working;
        await adapter.closeSessions([String(other)]);
        await host.programs.endOf(old);
        Assert.areEqual(1, adapter.clientCount);
        await reply("Continue first chat", false, ordinary);
        await reply("Continue second chat", false, other);
      }
      hasPassed = true;
    }
    finally {
      controller.abort();
      await codex.closeAsync(hasPassed);
    }
  }

  @TestMethod
  public async givesARealCodexSessionThatGoesOnItsChangedRoleOnceAsync(): Promise<void> {
    await using codex = await RealCodex.start();
    const { host } = codex;
    await using model = await ScriptedResponsesServer.start();
    const provider = host.createProvider().withServerAddress(model.address);
    const adapter = codex.createAdapter();
    const settings = new RequestedSettings("codex", "fake-model", null);
    let session: string | null = null;
    let hasPassed = false;
    try {
      for (const role of ["You test.", "You test.", "You write.", "You write."]) {
        const result: TurnResult = await codex.stepAsync(`the turn with ${role}`, adapter.runTurn(new TurnRequest(provider, host.directory.path, "Hello", settings, session, [], role),
          new RecordingTurnListener(), new AbortController().signal));
        Assert.areEqual(TurnOutcome.Completed, result.outcome, `${String(result.error)} ${codex.seen}`);
        session = result.nativeSessionId;
      }
      hasPassed = true;
    }
    finally {
      await codex.closeAsync(hasPassed);
    }

    const count = (text: string, part: string): number => text.split(part).length - 1;
    Assert.areEqual("1 0,1 0,1 1,1 1", model.conversations.map(t => `${count(t, "You test.")} ${count(t, "You write.")}`).join(), codex.seen);
    Assert.isTrue(model.conversations[3]?.includes("so a role or a rule that isn't here no longer holds:") ?? false);
  }

  @TestMethod
  public async givesARealCodexReviewTheInstructionsAsTheyAreNowAndTheTurnAfterItTooAsync(): Promise<void> {
    await using codex = await RealCodex.start();
    const { host } = codex;
    await using model = await ScriptedResponsesServer.start();
    const provider = host.createProvider().withServerAddress(model.address);
    const adapter = codex.createAdapter();
    const settings = new RequestedSettings("codex", "fake-model", null);
    let session: string | null = null;
    let hasPassed = false;
    try {
      for (const [prompt, role] of new Map<string, string | null>([["Hello", "You test."], ["/review", "You write."], ["/review the names", null], ["Go on", null]])) {
        const command = prompt.startsWith("/") ? prompt : null;
        const result: TurnResult = await codex.stepAsync(`the turn ${prompt}`, adapter.runTurn(new TurnRequest(provider, host.directory.path, prompt, settings, session, [],
          CoreResources.formatTeammateInstructions(role, null), null, {}, false, null, [], null, () => false, SharedMcpValues.none, null, false, command),
          new RecordingTurnListener(), new AbortController().signal));
        Assert.areEqual(TurnOutcome.Completed, result.outcome, `${String(result.error)} ${codex.seen}`);
        session = result.nativeSessionId;
      }
      hasPassed = true;
    }
    finally {
      await codex.closeAsync(hasPassed);
    }

    const parts = ["You test.", "You write.", "the names", "no longer holds:"];
    Assert.areEqual("true false false false,false true false false,false false true false,true false false true",
      model.conversations.map(t => parts.map(p => t.includes(p)).join(" ")).join(), codex.seen);
  }

  @TestMethod
  @TestData("/review", "Review the current code changes (staged, unstaged, and untracked files) and provide prioritized findings.", "Codex reviews current changes.")
  @TestData("/review the names", "the names", "Codex reviews the names.")
  public async givesAReviewItsNewInstructionsWithItsTargetWhileBackgroundWorkKeepsTheThreadLoadedAsync(command: string, target: string, note: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const edits = new Map([[InstructionKey.RoleChanged, "Now: {role}"]]);
    const started = new RecordingTurnListener();
    const request = (prompt: string, session: string | null, role: string | null): TurnRequest => new TurnRequest(null, host.directory.path, prompt,
      new RequestedSettings("codex", null, null), session, [], role, null, {}, false, null, [], null, () => false, SharedMcpValues.none, null, false,
      prompt.startsWith("/") ? prompt : null, false, null, [], null, true, edits);
    const runAsync = async (session: string | null, role: string | null): Promise<string> => {
      const listener = new RecordingTurnListener();
      await adapter.runTurn(request(command, session, role), listener, new AbortController().signal);
      return listener.details.map(t => t.text).join("|");
    };
    let seen: string[] = [];
    try {
      const session = (await adapter.runTurn(request("background", null, "First"), started, new AbortController().signal)).nativeSessionId;
      await host.programs.untilAsync(() => started.taskStarts.length === 1, "The listener did not see a task start.");
      seen = [await runAsync(session, "First"), await runAsync(session, "Second"), await runAsync(session, null)];
    }
    finally { await adapter.shutdown(); }

    const own = command === "/review" ? { type: "uncommittedChanges" } : { type: "custom", instructions: target };
    const told = { type: "custom", instructions: `${target}\n\n<teamrun-instructions>\nNow: Second\n</teamrun-instructions>` };
    Assert.areEqual([own, told, own].map(t => `${note}|${JSON.stringify({ target: t, delivery: null })}`).join("\n"), seen.join("\n"));
  }

  @TestMethod
  public async setsTheTeammatesChatAndTeammateInTheThreadsShellOnStartAndResume(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    try {
      for (const resume of [null, "resumable"]) {
        const listener = new RecordingTurnListener();
        await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), resume, [], null, null,
          { TEAMRUN_SENDER_TOKEN: "c1", TEAMRUN_TEST_VARIABLE: "t1" }), listener, new AbortController().signal);
        const config = JSON.parse(listener.details.find(t => t.kind === DetailKind.Text)!.text).thread.config as Record<string, unknown>;
        Assert.areEqual("c1,t1", [config["shell_environment_policy.set.TEAMRUN_SENDER_TOKEN"], config["shell_environment_policy.set.TEAMRUN_TEST_VARIABLE"]].join(","));
        Assert.isUndefined(config["shell_environment_policy"]);
      }
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async setsTheThreadsPathAsPathInCapitalsWhateverItsSpelling(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    try {
      const listener = new RecordingTurnListener();
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), null, [], null, null,
        { Path: "command;system", TEAMRUN_COMMAND_PROGRAM: "program" }), listener, new AbortController().signal);
      const config = JSON.parse(listener.details.find(t => t.kind === DetailKind.Text)!.text).thread.config as Record<string, unknown>;
      Assert.areEqual("command;system", config["shell_environment_policy.set.PATH"]);
      Assert.isUndefined(config["shell_environment_policy.set.Path"]);
      Assert.areEqual("program", config["shell_environment_policy.set.TEAMRUN_COMMAND_PROGRAM"]);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async unsubscribesAfterEveryTurnAndReloadsOnlyAFailedThreadSoTheNextResumeCarriesItsOwnToken(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const seen: (string | null)[] = [];
    const archived: number[] = [];
    const results: TurnResult[] = [];
    const run = async (prompt: string, resume: string | null, environment: Readonly<Record<string, string>>): Promise<string> => {
      const listener = new RecordingTurnListener();
      const controller = new AbortController();
      const running = adapter.runTurn(new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("codex", null, null), resume, [], null, null,
        environment), listener, controller.signal);
      if (prompt === "hold") {
        await Wait.untilOrSettled(() => listener.details.length === 1, running);
        controller.abort();
      }
      const result = await running;
      results.push(result);
      if (result.outcome !== TurnOutcome.Failed)
        host.idleTimer.advance(host.timings.idleLimit);
      const echoed = listener.details.find(t => t.kind === DetailKind.Text && t.text.startsWith("{"));
      if (prompt === "role-payload") {
        seen.push(((JSON.parse(echoed!.text).thread.config ?? {}) as Record<string, string>)["shell_environment_policy.set.TEAMRUN_SENDER_TOKEN"] ?? null);
        archived.push((JSON.parse(echoed!.text).archives as string[]).length);
      }
      return result.nativeSessionId!;
    };
    try {
      const thread = await run("fail", null, { TEAMRUN_SENDER_TOKEN: "t1" });
      await run("role-payload", thread, { TEAMRUN_SENDER_TOKEN: "t2" });
      await run("hold", thread, { TEAMRUN_SENDER_TOKEN: "t3" });
      await run("role-payload", thread, { TEAMRUN_SENDER_TOKEN: "t4" });
      await run("role-payload", thread, { TEAMRUN_SENDER_TOKEN: "t5" });
      await run("role-payload", thread, {});
      await run("role-payload", thread, { TEAMRUN_SENDER_TOKEN: "t7" });
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual([TurnOutcome.Failed, TurnOutcome.Completed, TurnOutcome.Interrupted, TurnOutcome.Completed, TurnOutcome.Completed,
      TurnOutcome.Completed, TurnOutcome.Completed].join(","), results.map(t => t.outcome).join(","), CodexAdapterTests.reasonOf(...results));
    Assert.areEqual("t2,t4,t5,,t7", seen.map(t => t ?? String.empty).join(","));
    Assert.areEqual("1,1,1,1,1", archived.join(","));
  }

  @TestMethod
  public async stopsTheMainThreadsTasksAtShutdownBeforeItSweepsTheSubAgents(): Promise<void> {
    await using host = new CodexTestHost();
    const listener = new RecordingTurnListener();
    const seen: boolean[] = [];
    const sweep: IOrphanSweep = { endOrphaned: async (_processId, _isRunning, _threadIds, stop) => {
      seen.push(listener.taskEnds.some(t => t.taskId === "server"));
      await stop();
      return [];
    } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINATE: "late" }, host.command, host.timings, host.timer,
      null, "linux", sweep);

    await adapter.runTurn(host.createRequest("backgroundWithSubAgent"), listener, new AbortController().signal);
    await host.programs.untilAsync(() => listener.taskStarts.length === 2, "The listener did not see 2 task starts.");
    await adapter.shutdown();

    Assert.areEqual("true", seen.join(","));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async startsTheInstalledAndADownloadedAppServerInAProcessGroupOfItsOwn(isDownloaded: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const starter = new WatchingProcessStarter(() => undefined);
    const program = isDownloaded ? new ChosenAppServerProgram(host.command.withArguments("app-server"), "/downloads/codex-app-server") : null;
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter), host.timings,
      host.versionReader, host.timer, undefined, null, null, undefined, undefined, host.idleTimer, program));

    await adapter.listModels(null);
    const servers = starter.started.filter(t => t.arguments.includes("app-server"));

    Assert.areEqual("true", servers.map(t => String(t.ownsGroup)).join(","));
  }

  @TestMethod
  public async asksWhatAnAppServerLeftToStopWhenItShutsDown(): Promise<void> {
    await using host = new CodexTestHost();
    const leftGit = new RecordingLeftGit();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, host.timer, null, undefined, undefined, null, leftGit);
    await adapter.listModels(null);

    await adapter.shutdown();

    Assert.areEqual(1, leftGit.asked.length);
  }

  @TestMethod
  public async boundsTheStopOfASubAgentOfAStoppedReplyByTheInterruptTime(): Promise<void> {
    await using host = new CodexTestHost();
    const listener = new RecordingTurnListener();
    const controller = new AbortController();
    let sweeps = 0;
    const sweep: IOrphanSweep = { endOrphaned: async (_processId, _isRunning, _threadIds, stop) => {
      sweeps++;
      await stop();
      return [];
    } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INTERRUPT: "hang" }, host.command,
      new ProviderTimings(5000, 5000, 5000, 60_000, 50, 300, 500, 500, 200, 1, 20), host.timer, null, "linux", sweep);
    try {
      const running = adapter.runTurn(host.createRequest("subAgentWakesLate"), listener, controller.signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      controller.abort();
      await host.programs.untilAsync(() => sweeps === 1, "The sweep did not run.");
      await running;

      Assert.areEqual(1, sweeps);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async waitsAtShutdownForASweepAStoppedSubAgentStartedBeforeItStopsTheAppServer(): Promise<void> {
    await using host = new CodexTestHost();
    const listener = new RecordingTurnListener();
    const held = Promise.withResolvers<readonly number[]>();
    let sweeps = 0;
    const sweep: IOrphanSweep = { endOrphaned: async (_processId, _isRunning, _threadIds, stop) => {
      sweeps++;
      await stop();
      return held.promise;
    } };
    const adapter = host.createAdapter(host.environment, host.command, host.timings, host.timer, null, "linux", sweep);

    await adapter.runTurn(host.createRequest("subAgent"), listener, new AbortController().signal);
    await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
    const stopped = listener.taskStarts[0]!.stop();
    await host.programs.untilAsync(() => sweeps === 1, "The sweep did not run.");
    const stopping = adapter.shutdown();
    await new Promise(resolve => setImmediate(resolve));
    const during = host.programs.ended.length;
    held.resolve([]);
    await Promise.all([stopped, stopping]);

    Assert.areEqual(0, during);
    Assert.areEqual(1, host.programs.ended.length);
  }

  @TestMethod
  public async stopsARetiredClientOnlyOnceTheSweepAStoppedSubAgentStartedHasSettled(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const listener = new RecordingTurnListener();
    const provider = host.createProvider();
    const held = Promise.withResolvers<readonly number[]>();
    let sweeps = 0;
    const sweep: IOrphanSweep = { endOrphaned: async (_processId, _isRunning, _threadIds, stop) => {
      sweeps++;
      await stop();
      return held.promise;
    } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile }, host.command, host.timings, host.timer, null,
      "linux", sweep);
    try {
      await adapter.runTurn(host.createRequest("subAgent", provider), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      const stopped = listener.taskStarts[0]!.stop();
      await host.programs.untilAsync(() => sweeps === 1, "The sweep did not run.");
      host.installCodex(versionFile, "1.1.0");
      await adapter.listModels(provider);
      await new Promise(resolve => setImmediate(resolve));
      const during = host.programs.ended.length;
      held.resolve([]);
      await stopped;
      const retired = host.programs.started[0]!.processId;
      host.idleTimer.advance(host.timings.idleLimit);
      await host.programs.endOf(retired);

      Assert.areEqual(0, during);
      Assert.isTrue(host.programs.ended.includes(retired));
      Assert.areEqual(2, host.programs.started.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async reloadsAThreadAStopLeftRunningPastTheGraceSoTheNextTeammateTurnCarriesItsOwnToken(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INTERRUPT: "fail" }, host.command, host.refusedInterruptTimings);
    const controller = new AbortController();
    const held = new RecordingTurnListener();
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(new TurnRequest(null, host.directory.path, "hold", new RequestedSettings("codex", null, null), null, [], null, null,
        { TEAMRUN_SENDER_TOKEN: "t1" }), held, controller.signal);
      await Wait.untilOrSettled(() => held.details.length === 1, running);
      controller.abort();
      const stopped = await running;
      const next = await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null),
        stopped.nativeSessionId, [], null, null, { TEAMRUN_SENDER_TOKEN: "t2" }), listener, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome, CodexAdapterTests.reasonOf(stopped));
      Assert.areEqual(stopped.nativeSessionId, next.nativeSessionId);
      Assert.areEqual("t2", CodexAdapterTests.senderToken(listener));
      Assert.areEqual(JSON.stringify([stopped.nativeSessionId]), JSON.stringify(JSON.parse(listener.details.find(t => t.kind === DetailKind.Text)!.text).archives));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async resumesAThreadWhoseUnarchiveFailedAfterAFailedTurnWithTheNextTeammateTurnsOwnToken(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_UNARCHIVE: "failOnce" });
    const listener = new RecordingTurnListener();
    try {
      const failed = await adapter.runTurn(new TurnRequest(null, host.directory.path, "fail", new RequestedSettings("codex", null, null), null, [], null, null,
        { TEAMRUN_SENDER_TOKEN: "t1" }), new RecordingTurnListener(), new AbortController().signal);
      const next = await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null),
        failed.nativeSessionId, [], null, null, { TEAMRUN_SENDER_TOKEN: "t2" }), listener, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Failed, failed.outcome, CodexAdapterTests.reasonOf(failed));
      Assert.areEqual(failed.nativeSessionId, next.nativeSessionId);
      Assert.areEqual("t2", CodexAdapterTests.senderToken(listener));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async compactsAResumedThreadInsteadOfSendingThePromptAndSaysThereIsNothingToCompactWithoutOne(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const request = (resume: string | null): TurnRequest => new TurnRequest(null, host.directory.path, "role-payload context", new RequestedSettings("codex", null, null),
      resume, [], null, "role-payload fresh", {}, true);
    try {
      const compacted = new RecordingTurnListener();
      const fresh = new RecordingTurnListener();
      const resumed = await adapter.runTurn(request("resumable"), compacted, new AbortController().signal);
      const restarted = await adapter.runTurn(request("missing"), fresh, new AbortController().signal);
      const unresumed = new RecordingTurnListener();
      const sessionless = await adapter.runTurn(request(null), unresumed, new AbortController().signal);
      const next = await adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, resumed.outcome, CodexAdapterTests.reasonOf(resumed));
      Assert.areEqual("resumable", resumed.nativeSessionId);
      Assert.areEqual("turn-1", resumed.nativeTurnId);
      Assert.areEqual(JSON.stringify(["Codex compacted its context."]), JSON.stringify(compacted.texts));
      Assert.areEqual(TurnOutcome.Completed, restarted.outcome, CodexAdapterTests.reasonOf(restarted));
      Assert.isNull(restarted.nativeSessionId);
      Assert.areEqual("There's no session to compact.", fresh.texts.at(-1));
      Assert.isFalse(fresh.texts.some(t => t.startsWith("{")));
      Assert.areEqual(TurnOutcome.Completed, sessionless.outcome, CodexAdapterTests.reasonOf(sessionless));
      Assert.areEqual("There's no session to compact.", unresumed.texts.at(-1));
      Assert.areEqual("thread-1", next.nativeSessionId);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async failsATurnWhoseContextIsFullAsSuchWhetherTheErrorOrTheTurnSaysSo(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const run = (prompt: string): Promise<TurnResult> => adapter.runTurn(new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("codex", null, null), null, [],
      null, null, {}), new RecordingTurnListener(), new AbortController().signal);
    try {
      const errored = await run("full");
      const ended = await run("fullTurn");
      const other = await run("fail");

      Assert.areEqual(TurnOutcome.Failed, errored.outcome, CodexAdapterTests.reasonOf(errored));
      Assert.areEqual("Codex's context is full. Send /compact to compact it, then retry.", errored.error);
      Assert.areEqual("Codex's context is full. Send /compact to compact it, then retry.", ended.error);
      Assert.areEqual("boom", other.error);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async marksAFailedTurnAsAUsageLimitOnlyWhenAnUnretriedErrorOrTheTurnSaysSo(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const run = (prompt: string): Promise<TurnResult> => adapter.runTurn(new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("codex", null, null), null, [],
      null, null, {}), new RecordingTurnListener(), new AbortController().signal);
    try {
      const results = [await run("limit"), await run("limitTurn"), await run("limitRetried"), await run("fail")];

      Assert.areEqual(`${TurnOutcome.Failed},${TurnOutcome.Failed},${TurnOutcome.Failed},${TurnOutcome.Failed}`, results.map(t => t.outcome).join(","),
        CodexAdapterTests.reasonOf(...results));
      Assert.areEqual("true,true,false,false", results.map(t => String(!Object.isNull(t.limit))).join(","));
      Assert.areEqual("null,null", results.slice(0, 2).map(t => String(t.limit?.resetsAt)).join(","));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("fail", "1")
  @TestData("blockedTwice", "3")
  public async keepsAFailedTeammateTurnsResultWhenTheReloadFailsOrTakesMoreThanOneTry(refusal: string, tries: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ARCHIVE: refusal });
    const provider = host.createProvider();
    try {
      const result = await adapter.runTurn(new TurnRequest(provider, host.directory.path, "fail", new RequestedSettings("codex", null, null), null, [], null,
        null, { TEAMRUN_SENDER_TOKEN: "t1" }), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual("boom", result.error);
      Assert.areEqual("thread-1", result.nativeSessionId);
      Assert.areEqual(tries, readFileSync(join(provider.profileDir, "archive-tries"), "utf8"));
      Assert.areEqual(refusal !== "fail", existsSync(join(provider.profileDir, "unarchived")));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("0.161.0", "Update Codex CLI to 0.163.0 or later, or close the Codex app, then retry.")
  @TestData("unknown", "Update Codex CLI to 0.163.0 or later, or close the Codex app, then retry.")
  @TestData("0.163.0", "Close the Codex app, then retry.")
  @TestData("1.0.0", "Close the Codex app, then retry.")
  public async stopsATurnAtItsFirstCommandCodexsWindowsSandboxCouldNotSetUpAndSaysWhatToDo(version: string, advice: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION: version });
    const listener = new RecordingTurnListener();
    const counted = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "sandboxRefresh", new RequestedSettings("codex", null, null), null, [], null, null),
        listener, new AbortController().signal);
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "interrupts", new RequestedSettings("codex", null, null), null, [], null, null),
        counted, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual(`Codex's Windows sandbox couldn't update its file permissions, so Codex can't run commands. ${advice}`, result.error);
      Assert.isTrue(listener.details.some(t => t.kind === DetailKind.Command && t.text.includes("setup refresh had errors")));
      Assert.areEqual("1", counted.details.find(t => t.kind === DetailKind.Text)?.text);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async completesATurnWhoseCommandsOnlyMentionTheSandboxFailure(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "sandboxPhrase", new RequestedSettings("codex", null, null), null, [], null, null),
        listener, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.isNull(result.error);
      Assert.areEqual(4, listener.details.filter(t => t.kind === DetailKind.Command && t.text.includes("setup refresh had errors")).length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsATeammateTurnsResultWhenTheUnsubscribeFails(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_UNSUBSCRIBE: "fail" });
    const listener = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), null, [],
        null, null, { TEAMRUN_SENDER_TOKEN: "t1" }), listener, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual("thread-1", result.nativeSessionId);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async deliversImagesAsLocalImageInputsAlongsideText(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const request = new TurnRequest(null, host.directory.path, "attachments", new RequestedSettings("codex", null, null), null,
      [new MessageAttachment("image.png", "image/png", 1, host.directory.resolve("image.png")),
        new MessageAttachment("notes.txt", "text/plain", 1, host.directory.resolve("notes.txt"))]);
    try {
      const result = await adapter.runTurn(request, listener, new AbortController().signal);
      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      const expected = [{ type: "text", text: "attachments", text_elements: [] }, { type: "localImage", path: request.attachments[0]!.path }];
      Assert.areEqual(JSON.stringify(expected), listener.details.find(t => t.kind === DetailKind.Text)?.text);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async withdrawsACommandsOfferOnceItsResultIsReported(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("complete"), listener, new AbortController().signal);

      Assert.areEqual("item-1", listener.movables.map(t => t.toolUseId).join());
      Assert.areEqual("item-1", listener.settledCommands.join());
      Assert.areEqual(JSON.stringify(["item-1", "completed"]),
        JSON.stringify(listener.settledAfter.flatMap(t => [t?.providerItemId, JsonReader.fromValue(t?.payload ?? {}).toJson()["status"]])));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async runsAPersistentTurnWithNoTimerArmedShowingItsWaitAndUpdatesUntilASteerEndsIt(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.persistentModels });
    const listener = new RecordingTurnListener();
    const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    listener.onSteerable = t => offers.push(t);
    try {
      const running = adapter.runTurn(host.createRequest("persistent", null, null, "gpt-persist", "persistent"), listener, new AbortController().signal);
      await Wait.untilOrSettled(() => offers.length === 1 && listener.details.length === 2, running);
      const pending = host.idleTimer.pendingWithin(host.timings.silenceLimit);
      const taken = await offers[0]?.(new TurnSteer("Wrap up", []));
      const result = await running;

      Assert.areEqual(0, pending);
      Assert.areEqual(true, taken);
      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual(JSON.stringify([[DetailKind.Note, "Waiting up to 5m 0s"],
        [DetailKind.Text, JSON.stringify({ model: "gpt-persist", effort: "persistent" })]]),
        JSON.stringify(listener.details.slice(0, 2).map(t => [t.kind, t.text])));
      Assert.areEqual(true, listener.details[2]?.text.includes("Wrap up"));
      Assert.areEqual(3, listener.details.length);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async asksForPersistentOnTurnStartWhenAThreadThatRanAnotherEffortTakesIt(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.persistentModels });
    const listener = new RecordingTurnListener();
    try {
      const threadId = String((await adapter.runTurn(host.createRequest("echo", null, null, "gpt-persist", "medium"), new RecordingTurnListener(),
        new AbortController().signal)).nativeSessionId);
      const result = await adapter.runTurn(host.createRequest("collaboration", null, threadId, "gpt-persist", "persistent"), listener,
        new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual(JSON.stringify({ effort: "persistent" }), JSON.stringify(JsonReader.parse(listener.texts.join("")).toJson()["turnSettings"]));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async stopsAPersistentTurnThroughTurnInterrupt(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.persistentModels });
    const listener = new RecordingTurnListener();
    const controller = new AbortController();
    try {
      const running = adapter.runTurn(host.createRequest("persistent", null, null, "gpt-persist", "persistent"), listener, controller.signal);
      await Wait.untilOrSettled(() => listener.details.length === 2, running);
      controller.abort();
      const result = await running;

      Assert.areEqual(TurnOutcome.Interrupted, result.outcome, CodexAdapterTests.reasonOf(result));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async steersTheRunningTurnByItsIdAndRefusesASteerOnceTheTurnEnded(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    listener.onSteerable = t => offers.push(t);
    const image = new MessageAttachment("image.png", "image/png", 1, host.directory.resolve("image.png"));
    const notes = new MessageAttachment("notes.txt", "text/plain", 1, host.directory.resolve("notes.txt"));
    try {
      const running = adapter.runTurn(new TurnRequest(null, host.directory.path, "hold", new RequestedSettings("codex", null, null), null), listener,
        new AbortController().signal);
      await Wait.untilOrSettled(() => offers.length === 1, running);
      const offered = offers[0];
      const taken = await offered?.(new TurnSteer("Look again", [image, notes]));
      const result = await running;
      const late = await offered?.(new TurnSteer("Too late", []));

      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual("true|false", [taken, late].join("|"));
      Assert.areEqual("function|null", offers.map(t => Object.isNull(t) ? "null" : typeof t).join("|"));
      Assert.areEqual(JSON.stringify([{ type: "text", text: "Look again", text_elements: [] }, { type: "localImage", path: image.path }]),
        listener.details.find(t => t.text.includes("Look again"))?.text);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async leavesASteerCodexTookButDidntAnswerInTimeUnknown(): Promise<void> {
    await using host = new CodexTestHost();
    const timer = new HeldDelayTimer(host.timings.requestTimeout);
    const adapter = host.createAdapter(undefined, undefined, undefined, timer);
    const listener = new RecordingTurnListener();
    const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    listener.onSteerable = t => offers.push(t);
    try {
      const running = adapter.runTurn(new TurnRequest(null, host.directory.path, "hold", new RequestedSettings("codex", null, null), null), listener,
        new AbortController().signal);
      await Wait.untilOrSettled(() => offers.length === 1, running);
      const unanswered = Assert.throwsAsync(() => offers[0]?.(new TurnSteer("Answer never", [])) ?? Promise.resolve(false), AppServerUnavailableException);
      const result = await running;
      timer.release();
      const failure = await unanswered;
      await adapter.shutdown();
      const late = await offers[0]?.(new TurnSteer("Too late", []));

      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual(false, late);
      Assert.isTrue(listener.details.some(t => t.text.includes("Answer never")));
      Assert.areEqual(Resources.formatAppServerTimedOut(Resources.turnSteerMethod), failure.message);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsItsAppServerForTheProviderItServes(): Promise<void> {
    await using host = new CodexTestHost();
    const starter = new WatchingProcessStarter(() => undefined);
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter), host.timings,
      host.versionReader, host.timer));

    await adapter.checkSignIn(host.createProvider());
    await adapter.listModels(null);
    await adapter.shutdown();

    Assert.areEqual("codex acc-1,codex null", starter.started.map(t => `${t.origin?.kind} ${t.origin?.providerId}`).join(","));
  }

  @TestMethod
  public async checksAFoundFolderThroughLoginStatusAndNeverStartsItsAppServer(): Promise<void> {
    await using host = new CodexTestHost();
    const starter = new WatchingProcessStarter(() => undefined);
    const adapterOf = (account: string, command: ProcessCommand | null = host.command): CodexAdapter => host.keepAdapter(new CodexAdapter(command,
      { ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: account }, host.clientInfo, host.programs.wrap(starter), host.timings, host.versionReader,
      host.timer));

    const checks = [await adapterOf("chatgpt").checkFoundSignIn(host.createProvider()), await adapterOf("none").checkFoundSignIn(host.createProvider()),
      await adapterOf("error").checkFoundSignIn(host.createProvider()), await adapterOf("chatgpt", null).checkFoundSignIn(host.createProvider())];

    Assert.areEqual("LoggedIn null,LoggedOut null,Error null,Error null", checks.map(t => `${t.authStatus} ${t.identity}`).join(","));
    Assert.areEqual(Resources.codexNotFound, checks[3]?.error);
    Assert.areEqual("login status acc-1,login status acc-1,login status acc-1",
      starter.started.map(t => `${t.arguments.slice(1).join(" ")} ${t.origin?.providerId}`).join(","));
  }

  @TestMethod
  public async startsEachAppServerWithTheEnvironmentReadAtItsStartAndLeavesARunningOneWithTheEnvironmentItStartedWith(): Promise<void> {
    await using host = new CodexTestHost();
    const starter = new WatchingProcessStarter(() => undefined);
    starter.current = { TEAMRUN_TEST_SET_SINCE: "before" };
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter), host.timings,
      host.versionReader, host.timer));
    const provider = host.createProvider();

    await adapter.checkSignIn(provider);
    starter.current = { TEAMRUN_TEST_SET_SINCE: "after" };
    await adapter.listModels(null);
    await adapter.checkSignIn(provider);
    await adapter.shutdown();

    Assert.areEqual("acc-1 before,null after",
      starter.started.map((t, i) => `${t.origin?.providerId} ${starter.environments[i]?.["TEAMRUN_TEST_SET_SINCE"]}`).join(","));
  }

  @TestMethod
  public async signsOutThroughTheProfilesAppServerSoItsNextCheckReadsSignedOut(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const failing = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_LOGOUT: "fail" });
    const missing = host.createAdapter(host.environment, null);
    const provider = host.createProvider();

    const before = await adapter.checkSignIn(provider);
    await adapter.signOut(provider);
    const after = await adapter.checkSignIn(provider);
    const refused = await Assert.throwsAsync(() => failing.signOut(host.createProvider()), Error);
    await Assert.throwsAsync(() => missing.signOut(host.createProvider()), Error);
    await Promise.all([adapter.shutdown(), failing.shutdown()]);

    Assert.areEqual([AuthStatus.LoggedIn, AuthStatus.LoggedOut].join(","), [before.authStatus, after.authStatus].join(","));
    Assert.isTrue(refused.message.includes("logout failed"), refused.message);
  }

  @TestMethod
  @TestData("plus", "LoggedIn LoggedIn", "LoggedOut LoggedOut")
  @TestData("none", "LoggedOut LoggedOut", "LoggedOut LoggedOut")
  @TestData("noauth", "LoggedIn LoggedOut", "LoggedIn LoggedOut")
  public async leavesNoSignInOfItsOwnAfterASignOutEvenWhenItsModelProviderNeedsNone(account: string, before: string, after: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: account });
    const provider = host.createProvider();

    const signedIn = await adapter.checkSignIn(provider);
    await adapter.signOut(provider);
    const signedOut = await adapter.checkSignIn(provider);
    await adapter.shutdown();

    Assert.areEqual([before, after].join(","), [signedIn, signedOut].map(t => `${t.authStatus} ${t.ownStatus}`).join(","));
  }

  @TestMethod
  public async runsAKeyedProviderOnAnAppServerPerKeyThatGetsTheKeyOnlyInItsLoginRequestAndKeepsItInMemoryAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const starter = new WatchingProcessStarter(() => undefined);
    const environment = { PATH: host.environment["PATH"], SystemRoot: host.environment["SystemRoot"] };
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), environment, host.programs.wrap(starter));
    const keyed = host.createProvider().withApiKey("k1");
    const listener = new RecordingTurnListener();
    try {
      const check = await adapter.checkSignIn(keyed);
      const plan = await adapter.readPlanUsage(keyed);
      await adapter.runTurn(host.createRequest("echo", keyed), listener, new AbortController().signal);
      await adapter.checkSignIn(keyed.withApiKey("k2"));
      await adapter.checkSignIn(host.createProvider());
      const echoed = JsonReader.parse(String(listener.texts[0]));
      const servers = starter.started.map(t => t.arguments.slice(1).join(" "));
      const keyedServer = `app-server ${Resources.codexKeyRouteArguments.join(" ")} -c features.apps=false`;

      Assert.areEqual(`${AuthStatus.LoggedIn} apiKey`, `${check.authStatus} ${check.identity?.authMethod}`);
      Assert.isNull(plan);
      Assert.areEqual(NamedApiKeys.valueOf("k1"), echoed.readString("loginApiKey"));
      Assert.isNull(echoed.readNullableString("apiKey"));
      Assert.areEqual([keyedServer, keyedServer, "app-server -c features.apps=false"].join(","), servers.join(","));
      for (const key of [NamedApiKeys.valueOf("k1"), NamedApiKeys.valueOf("k2")]) {
        Assert.isFalse(servers.some(t => t.includes(key)));
        Assert.isFalse(starter.environments.some(t => Object.values(t).some(value => value?.includes(key) === true)));
      }
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async failsAKeyedCheckAndTurnWhoseKeyCantBeReadAndStopsAnAppServerThatRefusesTheKeyAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    keys.unreadable.add("gone");
    const adapter = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
    const refusing = CodexAdapterTests.keyedAdapter(host, keys, { ...host.environment, TEAMRUN_FAKE_CODEX_API_KEY_LOGIN: "refuse" },
      host.programs.wrap(host.starter));
    try {
      const unread = await adapter.checkSignIn(host.createProvider().withApiKey("gone"));
      const failed = await adapter.runTurn(host.createRequest("echo", host.createProvider().withApiKey("gone")), new RecordingTurnListener(),
        new AbortController().signal);
      const refused = await refusing.checkSignIn(host.createProvider().withApiKey("k1"));

      Assert.areEqual(`${AuthStatus.Error} ${Resources.codexKeyUnreadable}`, `${unread.authStatus} ${unread.error}`);
      Assert.areEqual(`${TurnOutcome.Failed} ${Resources.codexKeyUnreadable}`, `${failed.outcome} ${failed.error}`);
      Assert.areEqual(`${AuthStatus.Error} ${Resources.codexKeyLoginRefused}`, `${refused.authStatus} ${refused.error}`);
      Assert.areEqual(0, adapter.clientCount + refusing.clientCount);
    }
    finally {
      await Promise.all([adapter.shutdown(), refusing.shutdown()]);
    }
  }

  @TestMethod
  public async refusesAKeyedProviderWithoutAKeyStoreOrWithAnEmptyKeyBeforeCodexStartsAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const starter = new WatchingProcessStarter(() => undefined);
    const storeless = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter), host.timings,
      host.versionReader, host.timer, undefined, null, null, undefined, undefined, host.idleTimer, null, null));
    const keys = new NamedApiKeys();
    keys.blank.add("k1");
    const empty = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(starter));
    try {
      const checks = [await storeless.checkSignIn(host.createProvider().withApiKey("k1")), await empty.checkSignIn(host.createProvider().withApiKey("k1"))];

      Assert.isTrue(checks.every(t => t.authStatus === AuthStatus.Error && t.error === Resources.codexKeyUnreadable), JSON.stringify(checks.map(t => t.error)));
      Assert.isFalse(starter.started.some(t => t.arguments.includes("app-server")));
    }
    finally {
      await Promise.all([storeless.shutdown(), empty.shutdown()]);
    }
  }

  @TestMethod
  public async refusesTheKeyBeforeItsLoginWhenManagedRequirementsOrSettingsSendItElsewhereLeaveItUnpinnedOrCannotBeReadAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    const keyed = host.createProvider().withApiKey("k1");
    const cases: [NodeJS.ProcessEnv, string][] = [
      [{ TEAMRUN_FAKE_CODEX_REQUIREMENTS: JSON.stringify({ cliAuthCredentialsStore: "file" }) }, Resources.codexKeyRouteManaged],
      [{ TEAMRUN_FAKE_CODEX_REQUIREMENTS: JSON.stringify({ modelProvider: "proxy" }) }, Resources.codexKeyRouteManaged],
      [{ TEAMRUN_FAKE_CODEX_REQUIREMENTS: JSON.stringify({ allowedModelProviders: ["proxy"] }) }, Resources.codexKeyRouteManaged],
      [{ TEAMRUN_FAKE_CODEX_MANAGED_CONFIG: JSON.stringify({ openai_base_url: "http://127.0.0.1:9/v1" }) },
        Resources.formatCodexKeyRouteChanged("openai_base_url")],
      [{ TEAMRUN_FAKE_CODEX_MANAGED_CONFIG: JSON.stringify({ cli_auth_credentials_store: "file" }) },
        Resources.formatCodexKeyRouteChanged("cli_auth_credentials_store")],
      [{ TEAMRUN_FAKE_CODEX_REQUIREMENTS: "fail" }, Resources.codexKeyRouteUnread],
      [{ TEAMRUN_FAKE_CODEX_REQUIREMENTS: "absent" }, Resources.codexKeyRouteUnread],
      [{ TEAMRUN_FAKE_CODEX_CONFIG_DROP: "model_provider" }, Resources.formatCodexKeyRouteChanged("model_provider")],
      [{ TEAMRUN_FAKE_CODEX_MANAGED_CONFIG: JSON.stringify({ openai_base_url: null }) }, Resources.formatCodexKeyRouteChanged("openai_base_url")],
      [{ TEAMRUN_FAKE_CODEX_CONFIG_DROP: "cli_auth_credentials_store" }, Resources.formatCodexKeyRouteChanged("cli_auth_credentials_store")]];
    const errors: (string | null)[] = [];
    for (const [environment] of cases) {
      const adapter = CodexAdapterTests.keyedAdapter(host, keys, { ...host.environment, ...environment }, host.programs.wrap(host.starter));
      try {
        errors.push((await adapter.checkSignIn(keyed)).error);
        Assert.areEqual(0, adapter.clientCount);
      }
      finally {
        await adapter.shutdown();
      }
    }
    const sent = existsSync(join(keyed.profileDir, "api-key-login"));
    const stored = existsSync(join(keyed.profileDir, "auth.json"));
    const pinned = CodexAdapterTests.keyedAdapter(host, keys, { ...host.environment,
      TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ openai_base_url: "http://127.0.0.1:9/v1", cli_auth_credentials_store: "file", model_provider: "proxy" }) },
      host.programs.wrap(host.starter));
    let pinnedCheck: SignInCheck;
    try {
      pinnedCheck = await pinned.checkSignIn(keyed);
    }
    finally {
      await pinned.shutdown();
    }

    Assert.areEqual(cases.map(([, message]) => message).join("|"), errors.join("|"));
    Assert.isFalse(sent || stored);
    Assert.areEqual(AuthStatus.LoggedIn, pinnedCheck.authStatus);
    Assert.isFalse(existsSync(join(keyed.profileDir, "auth.json")));
  }

  @TestMethod
  public async saysOnlyAFixedMessageWhenCodexRefusesTheKeyLoginOrStopsWithItInItsErrorOutputAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    const keyed = host.createProvider().withApiKey("k1");
    const log = new RecordingLog();
    const errors: (string | null)[] = [];
    for (const mode of ["echo", "exit"]) {
      const adapter = host.keepAdapter(new CodexAdapter(host.command, { ...host.environment, TEAMRUN_FAKE_CODEX_API_KEY_LOGIN: mode }, host.clientInfo,
        host.programs.wrap(host.starter), host.timings, host.versionReader, host.timer, undefined, null, log, undefined, undefined, host.idleTimer,
        null, keys));
      try {
        errors.push((await adapter.checkSignIn(keyed)).error);
        const turn = await adapter.runTurn(host.createRequest("echo", keyed), new RecordingTurnListener(), new AbortController().signal);
        errors.push(turn.error);
      }
      finally {
        await adapter.shutdown();
      }
    }

    Assert.areEqual([Resources.codexKeyLoginRefused, Resources.codexKeyLoginRefused, Resources.codexKeyLoginFailed, Resources.codexKeyLoginFailed].join("|"),
      errors.join("|"));
    Assert.isFalse([...errors, ...log.lines].some(t => String(t).includes(NamedApiKeys.valueOf("k1"))));
  }

  @TestMethod
  public async keepsAKeyedAppServerWhoseStopFailedOnItsShutdownListUntilItExitsAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const starter = new RefusedStopStarter({ TEAMRUN_FAKE_CODEX_API_KEY_LOGIN: "refuse", TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" });
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, log,
      undefined, undefined, host.idleTimer, null, new NamedApiKeys()));
    try {
      const check = await adapter.checkSignIn(host.createProvider().withApiKey("k1"));
      await host.programs.endedAt(1);
      await host.programs.untilAsync(() => adapter.clientCount === 0, "The keyed app-server was not removed.");

      Assert.areEqual(`${AuthStatus.Error} ${Resources.codexKeyedStopFailed}`, `${check.authStatus} ${check.error}`);
      Assert.isTrue(log.lines.includes(Resources.formatCodexFailedStartStopFailed("Error")));
    }
    finally {
      await adapter.shutdown().catch(() => undefined);
    }
  }

  @TestMethod
  public async stopsAKeyedProvidersAppServersWhenItIsReleasedAndStartsANewOneForItsNextUseAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), host.environment, host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    try {
      await adapter.checkSignIn(keyed);
      const before = adapter.clientCount;
      await adapter.releaseProviderAsync(keyed);
      await host.programs.endedAt(1);
      const after = adapter.clientCount;
      await adapter.releaseProviderAsync(host.createProvider());
      const again = await adapter.checkSignIn(keyed);

      Assert.areEqual("1 0", `${before} ${after}`);
      Assert.areEqual(AuthStatus.LoggedIn, again.authStatus);
      Assert.areEqual(2, host.programs.started.length);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async stopsAKeyedProvidersAppServerWhileItRunsATurnWhenItIsReleasedAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), host.environment, host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    const listener = new RecordingTurnListener();
    try {
      const running = adapter.runTurn(host.createRequest("hold", keyed), listener, new AbortController().signal);
      await Wait.untilOrSettled(() => listener.details.length === 1, running);
      await adapter.releaseProviderAsync(keyed);
      const result = await running;
      await host.programs.endedAt(1);

      Assert.areNotEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual(0, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async checksTheKeyRouteForTheWorkingFolderBeforeAKeyedForkAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), { ...host.environment,
      TEAMRUN_FAKE_CODEX_PROJECT_ROUTE: JSON.stringify({ openai_base_url: "http://127.0.0.1:9/v1" }) }, host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    const changed = Resources.formatCodexKeyRouteChanged("openai_base_url");
    try {
      const check = await adapter.checkSignIn(keyed);
      const forked = await Assert.throwsAsync(() => adapter.forkSession(new ForkRequest(keyed, host.directory.path, "resumable", "turn-7",
        new RequestedSettings("codex", null, null))), SignInException);
      const command = await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable", keyed), new RecordingTurnListener(),
        new AbortController().signal);

      Assert.areEqual(AuthStatus.LoggedIn, check.authStatus);
      Assert.areEqual(changed, forked.message);
      Assert.areEqual(`${TurnOutcome.Failed} ${changed}`, `${command.outcome} ${command.error}`);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAKeyedForkStoppedWhileItsAppServerStartsAsStoppedWithoutSigningInOrForkingAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(),
      { ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG_HOLD: "1", TEAMRUN_FAKE_CODEX_FORK: "hold" }, host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    const stop = new AbortController();
    try {
      const forking = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable", keyed), new RecordingTurnListener(), stop.signal);
      await Wait.untilOrSettled(() => existsSync(join(keyed.profileDir, "config-held")), forking);
      stop.abort();
      writeFileSync(join(keyed.profileDir, "config-release"), "");
      const forked = await forking;

      Assert.areEqual(`${TurnOutcome.Interrupted} resumable`, `${forked.outcome} ${String(forked.nativeSessionId)}`, CodexAdapterTests.reasonOf(forked));
      Assert.isFalse(existsSync(join(keyed.profileDir, "api-key-login")));
      Assert.isFalse(existsSync(join(keyed.profileDir, "fork")));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAKeyedForkStoppedWhileItWaitsForTheAppServerAnotherForkStartedAsStoppedBeforeThatServerIsReadyAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), { ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG_HOLD: "1" },
      host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    const stop = new AbortController();
    try {
      const first = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable", keyed), new RecordingTurnListener(),
        new AbortController().signal);
      await Wait.untilOrSettled(() => existsSync(join(keyed.profileDir, "config-held")), first);
      const waiting = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable", keyed), new RecordingTurnListener(), stop.signal);
      await Wait.delay(100);
      stop.abort();
      const stopped = await host.programs.resultAsync(waiting, "The stopped fork did not end while the app server was held.");
      writeFileSync(join(keyed.profileDir, "config-release"), "");
      const forked = await first;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, TurnOutcome.Completed]),
        JSON.stringify([stopped.outcome, forked.outcome]), CodexAdapterTests.reasonOf(stopped, forked));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAForkStoppedWhileItReadsTheFoldersConfigurationAsStoppedWithoutForkingAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG_HOLD: "1", TEAMRUN_FAKE_CODEX_FORK: "hold" });
    const provider = host.createProvider();
    const stop = new AbortController();
    try {
      const forking = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable", provider), new RecordingTurnListener(), stop.signal);
      await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "config-held")), forking);
      stop.abort();
      writeFileSync(join(provider.profileDir, "config-release"), "");
      const forked = await forking;

      Assert.areEqual(`${TurnOutcome.Interrupted} resumable`, `${forked.outcome} ${String(forked.nativeSessionId)}`, CodexAdapterTests.reasonOf(forked));
      Assert.isFalse(existsSync(join(provider.profileDir, "fork")));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAForkStoppedWhileItsThreadIsUnarchivedAsStoppedWithoutForkingItAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_UNARCHIVE: "hold" });
    const provider = host.createProvider();
    const stop = new AbortController();
    try {
      const forking = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "archived", provider), new RecordingTurnListener(), stop.signal);
      await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "unarchive")), forking);
      stop.abort();
      writeFileSync(join(provider.profileDir, "unarchive-release"), "");
      const forked = await forking;

      Assert.areEqual(`${TurnOutcome.Interrupted} archived`, `${forked.outcome} ${String(forked.nativeSessionId)}`, CodexAdapterTests.reasonOf(forked));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAForkStoppedWhileItWaitsToRetryABusyThreadAsStoppedWithoutTryingAgainAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const stop = new AbortController();
    try {
      const forking = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "busy", provider), new RecordingTurnListener(), stop.signal);
      await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "fork-tries")), forking);
      stop.abort();
      const forked = await forking;

      Assert.areEqual(`${TurnOutcome.Interrupted} busy 1`,
        `${forked.outcome} ${String(forked.nativeSessionId)} ${readFileSync(join(provider.profileDir, "fork-tries"), "utf8")}`,
        CodexAdapterTests.reasonOf(forked));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsARenameStoppedWhileItsThreadIsUnarchivedAsStoppedWithoutNamingItAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_UNARCHIVE: "hold" });
    const provider = host.createProvider();
    const stop = new AbortController();
    try {
      const first = await adapter.runTurn(host.createRequest("role-payload", provider), new RecordingTurnListener(), new AbortController().signal);
      const thread = String(first.nativeSessionId);
      await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/archive", thread, provider), new RecordingTurnListener(), new AbortController().signal);
      const renaming = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/rename Parser fixes", thread, provider), new RecordingTurnListener(),
        stop.signal);
      await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "unarchive")), renaming);
      stop.abort();
      writeFileSync(join(provider.profileDir, "unarchive-release"), "");
      const renamed = await renaming;
      const listener = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("role-payload", provider, thread), listener, new AbortController().signal);
      const echo = JSON.parse(String(listener.details.find(t => t.kind === DetailKind.Text)?.text)) as
        { readonly names: readonly string[][]; readonly nameTries: readonly string[] };

      Assert.areEqual(`${TurnOutcome.Interrupted} ${thread}`, `${renamed.outcome} ${String(renamed.nativeSessionId)}`, CodexAdapterTests.reasonOf(renamed));
      Assert.areEqual(JSON.stringify([[], [thread]]), JSON.stringify([echo.names, echo.nameTries]));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAThreadCommandStoppedWhileQueuedBehindAnotherAsStoppedWithoutSendingItAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_FORK: "hold" }, undefined, undefined, undefined, log);
    const provider = host.createProvider();
    const stop = new AbortController();
    try {
      const first = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable", provider), new RecordingTurnListener(),
        new AbortController().signal);
      await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "fork")), first);
      const held = readFileSync(join(provider.profileDir, "fork"), "utf8");
      const queued = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable", provider), new RecordingTurnListener(), stop.signal);
      await Wait.untilOrSettled(() => log.lines.includes(Resources.formatCodexTurnAwaitsThread("resumable")), queued);
      stop.abort();
      const stopped = await queued;
      writeFileSync(join(provider.profileDir, "fork-release"), "");
      const forked = await first;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, TurnOutcome.Completed, "fork-held", held]),
        JSON.stringify([stopped.outcome, forked.outcome, forked.nativeSessionId, readFileSync(join(provider.profileDir, "fork"), "utf8")]),
        CodexAdapterTests.reasonOf(stopped, forked));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async keepsCodexsOwnTextOutOfAKeyedAccountReadTurnStartAndResumeFailureAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const marker = "placeholder-marker-1019";
    const keyed = host.createProvider().withApiKey("k1");
    const shown: (string | null)[] = [];
    const listener = new RecordingTurnListener();
    for (const method of ["account/read", "turn/start", "thread/resume"]) {
      const environment = { ...host.environment, TEAMRUN_FAKE_CODEX_FAIL_METHOD: method, TEAMRUN_FAKE_CODEX_FAIL_TEXT: `thread not found: resumable, ${marker}` };
      const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), environment, host.programs.wrap(host.starter));
      const signedIn = host.createAdapter(environment);
      try {
        if (method === "account/read") {
          shown.push((await adapter.checkSignIn(keyed)).error);
          Assert.isTrue(String((await signedIn.checkSignIn(host.createProvider())).error).includes(marker));
        }
        else
          shown.push((await adapter.runTurn(host.createRequest("complete", keyed, method === "thread/resume" ? "resumable" : null), listener,
            new AbortController().signal)).error);
      }
      finally {
        await Promise.all([adapter.shutdown(), signedIn.shutdown()]);
      }
    }
    const notes = listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text);

    Assert.areEqual(3, shown.length);
    Assert.isTrue(shown.slice(0, 2).every(t => String(t).startsWith("Codex reported the error ")), shown.join("|"));
    Assert.isNull(shown[2]);
    Assert.isTrue(notes.some(t => t.includes("Codex reported the error ")), notes.join("|"));
    Assert.isFalse([...shown, ...listener.texts, ...notes].some(t => String(t).includes(marker)));
  }

  @TestMethod
  public async keepsAReleasedKeyedAppServerWhoseStopsFailedUntilALaterReleaseStopsItAsync(): Promise<void> {
    await using host = new CodexTestHost();
    using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" }, 2);
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, null,
      undefined, undefined, host.idleTimer, null, new NamedApiKeys()));
    const keyed = host.createProvider().withApiKey("k1");
    try {
      await adapter.checkSignIn(keyed);
      await Assert.throwsAsync(() => adapter.releaseProviderAsync(keyed), Error);
      await Assert.throwsAsync(() => adapter.releaseProviderAsync(keyed), Error);
      const kept = adapter.clientCount;
      await adapter.releaseProviderAsync(keyed);
      await host.programs.endedAt(1);
      await host.programs.untilAsync(() => adapter.clientCount === 0, "The released app-server was not removed.");

      Assert.areEqual(1, kept);
      Assert.isTrue(starter.refusalsUsed);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsOrReusesNoAppServerForATurnedOffKeyedProviderOnAnyPathAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), host.environment, host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    const off = keyed.withEnabled(false);
    const messageOf = (error: unknown): string => error instanceof Error ? error.message : String(error);
    const signal = new AbortController().signal;
    try {
      const running = await adapter.checkSignIn(keyed);
      const shown = [
        String((await adapter.checkSignIn(off)).error),
        await adapter.listModels(off).then(() => "listed", messageOf),
        await adapter.listOwnMcpServers(off).then(() => "listed", messageOf),
        await adapter.signIn(off, signal, { openLink: (): void => undefined }).then(() => "signed in", messageOf),
        String((await adapter.runTurn(host.createRequest("complete", off), new RecordingTurnListener(), signal)).error),
        String((await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable", off), new RecordingTurnListener(), signal)).error),
        await adapter.forkSession(new ForkRequest(off, host.directory.path, "resumable", "turn-7", new RequestedSettings("codex", null, null)))
          .then(() => "forked", messageOf)
      ];
      await adapter.releaseProviderAsync(keyed);
      const afterRelease = String((await adapter.runTurn(host.createRequest("complete", off), new RecordingTurnListener(), signal)).error);

      Assert.areEqual(AuthStatus.LoggedIn, running.authStatus);
      Assert.areEqual(JSON.stringify([...shown, afterRelease].map(() => Resources.codexProviderDisabled)), JSON.stringify([...shown, afterRelease]));
      Assert.areEqual(1, host.programs.started.length);
      Assert.areEqual(0, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async keepsCodexsOwnTextOutOfAKeyedModelListingServerListingAndSignInAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const marker = "placeholder-marker-1019";
    const keyed = host.createProvider().withApiKey("k1");
    const shown: string[] = [];
    const messageOf = (error: unknown): string => error instanceof ProviderRefusedException || error instanceof SignInException ? error.message
      : `raw ${String(error)}`;
    for (const method of ["model/list", "config/read", "account/read"]) {
      const environment = { ...host.environment, TEAMRUN_FAKE_CODEX_FAIL_METHOD: method, TEAMRUN_FAKE_CODEX_FAIL_TEXT: marker,
        TEAMRUN_FAKE_CODEX_FAIL_CWD_ONLY: method === "config/read" ? "1" : "0" };
      const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), environment, host.programs.wrap(host.starter));
      try {
        shown.push(await adapter.listModels(keyed).then(() => "listed", messageOf));
        shown.push(await adapter.listOwnMcpServers(keyed).then(() => "listed", messageOf));
        shown.push(await adapter.signIn(keyed, new AbortController().signal, { openLink: (): void => undefined }).then(() => "signed in", messageOf));
      }
      finally {
        await adapter.shutdown();
      }
    }
    const cancelling = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), host.environment, host.programs.wrap(host.starter));
    const cancelled = new AbortController();
    cancelled.abort();
    const cancel = await cancelling.signIn(keyed, cancelled.signal, { openLink: (): void => undefined }).then(() => "signed in", messageOf);
    await cancelling.shutdown();

    Assert.isTrue(shown.some(t => t.startsWith("Codex reported the error ")), shown.join("|"));
    Assert.areEqual("listed", shown[3]);
    Assert.isTrue(String(shown[4]).startsWith("Codex reported the error "), shown.join("|"));
    Assert.areEqual("signed in", shown[5]);
    Assert.isFalse(shown.some(t => t.startsWith("raw ") || t.includes(marker)), shown.join("|"));
    Assert.areEqual(Resources.codexSignInCancelled, cancel);
  }

  @TestMethod
  public async sendsNoKeyFromAStartWhoseProviderIsReleasedWhileItsRouteIsReadAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), { ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG_HOLD: "1" },
      host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    try {
      const checking = adapter.checkSignIn(keyed);
      await Wait.untilOrSettled(() => existsSync(join(keyed.profileDir, "config-held")), checking);
      const releasing = adapter.releaseProviderAsync(keyed);
      writeFileSync(join(keyed.profileDir, "config-release"), "");
      await releasing;
      const check = await checking;
      await host.programs.endedAt(1);

      Assert.areEqual(`${AuthStatus.Error} ${Resources.codexProviderReleased}`, `${check.authStatus} ${check.error}`);
      Assert.isFalse(existsSync(join(keyed.profileDir, "api-key-login")));
      Assert.areEqual(0, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async sendsNoKeyWhoseRowChangedWhileTheRouteIsReadEvenBeforeTheReleaseAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    const adapter = CodexAdapterTests.keyedAdapter(host, keys, { ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG_HOLD: "1" },
      host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    try {
      const checking = adapter.checkSignIn(keyed);
      await Wait.untilOrSettled(() => existsSync(join(keyed.profileDir, "config-held")), checking);
      keys.changed.add(keyed.id);
      writeFileSync(join(keyed.profileDir, "config-release"), "");
      const check = await checking;
      await host.programs.endedAt(1);

      Assert.areEqual(`${AuthStatus.Error} ${Resources.codexProviderReleased}`, `${check.authStatus} ${check.error}`);
      Assert.isFalse(existsSync(join(keyed.profileDir, "api-key-login")));
      Assert.areEqual(0, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAKeyedTurnStoppedWhileItsAppServerStartsAsStoppedWithoutSigningInAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), { ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG_HOLD: "1" },
      host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    const stop = new AbortController();
    try {
      const turning = adapter.runTurn(host.createRequest("complete", keyed), new RecordingTurnListener(), stop.signal);
      await Wait.untilOrSettled(() => existsSync(join(keyed.profileDir, "config-held")), turning);
      stop.abort();
      writeFileSync(join(keyed.profileDir, "config-release"), "");
      const turn = await turning;
      await host.programs.endedAt(1);

      Assert.areEqual(TurnOutcome.Interrupted, turn.outcome, turn.error ?? "no error");
      Assert.isFalse(existsSync(join(keyed.profileDir, "api-key-login")));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsNoAppServerForATurnWhoseKeyedProviderIsReleasedRightAfterItIsAskedAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), host.environment, host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    try {
      const turning = adapter.runTurn(host.createRequest("complete", keyed), new RecordingTurnListener(), new AbortController().signal);
      await adapter.releaseProviderAsync(keyed);
      const turn = await turning;

      Assert.areEqual(`${TurnOutcome.Failed} ${Resources.codexProviderReleased}`, `${turn.outcome} ${turn.error}`);
      Assert.areEqual(0, host.programs.started.length);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async keepsAKeyedAppServerWhoseIdleStopFailedUntilALaterReleaseStopsItAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" }, 2);
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, log,
      undefined, undefined, host.idleTimer, null, new NamedApiKeys()));
    const keyed = host.createProvider().withApiKey("k1");
    try {
      await adapter.checkSignIn(keyed);
      host.idleTimer.advance(Resources.idleLimit);
      await host.programs.untilAsync(() => log.lines.includes(Resources.formatCodexStopFailed("Error")), "The idle stop did not fail.");
      const kept = adapter.clientCount;
      await Assert.throwsAsync(() => adapter.releaseProviderAsync(keyed), Error);
      await adapter.releaseProviderAsync(keyed);
      await host.programs.endedAt(1);
      await host.programs.untilAsync(() => adapter.clientCount === 0, "The released app-server was not removed.");

      Assert.areEqual(1, kept);
      Assert.isTrue(starter.refusalsUsed);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async refusesAKeyedTurnCodexStartsOnAnotherProviderWithoutNamingItAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const marker = "placeholder-marker-1019";
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), { ...host.environment, TEAMRUN_FAKE_CODEX_THREAD_PROVIDER: marker },
      host.programs.wrap(host.starter));
    try {
      const turn = await adapter.runTurn(host.createRequest("complete", host.createProvider().withApiKey("k1")), new RecordingTurnListener(),
        new AbortController().signal);

      Assert.areEqual(`${TurnOutcome.Failed} ${Resources.codexKeyRouteOverridden}`, `${turn.outcome} ${turn.error}`);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async keepsAKeyedAppServerThatOutgrewTheMessageLimitDuringItsLoginUntilShutdownStopsItAsync(): Promise<void> {
    await using host = new CodexTestHost();
    using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_API_KEY_LOGIN: "flood", TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" }, 2);
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, null,
      undefined, undefined, host.idleTimer, null, new NamedApiKeys()));
    const check = await adapter.checkSignIn(host.createProvider().withApiKey("k1"));
    const kept = adapter.clientCount;
    await adapter.shutdown();
    await host.programs.endedAt(1);

    Assert.areEqual(`${AuthStatus.Error} ${Resources.codexKeyedStopFailed}`, `${check.authStatus} ${check.error}`);
    Assert.areEqual(1, kept);
    Assert.isTrue(starter.refusalsUsed);
    Assert.areEqual(0, adapter.clientCount);
  }

  @TestMethod
  public async startsNoAppServerForWorkThatWaitedForAVersionReadWhileItsKeyedProviderWasReleasedAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const release = host.directory.resolve("version-release");
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), { ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile,
      TEAMRUN_FAKE_CODEX_VERSION_RELEASE: release }, host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    try {
      await adapter.checkSignIn(keyed);
      host.installCodex(versionFile, "1.1.0");
      const turning = adapter.runTurn(host.createRequest("complete", keyed), new RecordingTurnListener(), new AbortController().signal);
      const checking = adapter.checkSignIn(keyed);
      await Wait.untilOrSettled(() => host.versionReader.reads === 1, turning);
      await adapter.releaseProviderAsync(keyed);
      writeFileSync(`${release}-1`, "");
      await host.versionReader.endedAt(1);
      const turn = await turning;
      const check = await checking;
      await host.programs.endedAt(1);

      Assert.areEqual(`${TurnOutcome.Failed} ${Resources.codexProviderReleased}`, `${turn.outcome} ${turn.error}`);
      Assert.areEqual(`${AuthStatus.Error} ${Resources.codexProviderReleased}`, `${check.authStatus} ${check.error}`);
      Assert.areEqual(1, host.programs.started.length);
      Assert.areEqual(0, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async namesNoKeyInTheRefusalOfAKeyedTurnWhoseKeyHasNoLabelAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    keys.nameless.add("k1");
    const adapter = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
    try {
      const result = await adapter.runTurn(host.createRequest("keyRefused", host.createProvider().withApiKey("k1")), new RecordingTurnListener(),
        new AbortController().signal);

      Assert.areEqual(`${TurnOutcome.Failed} ${Resources.formatCodexKeyRefused(Resources.codexUnnamedKey)}`, `${result.outcome} ${result.error}`);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async failsAKeyedTurnWhoseKeyLabelCannotBeReadBeforeItTakesAThreadAndRunsTheNextTurnAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    const adapter = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    try {
      keys.unlabeled.add("k1");
      const failed = await adapter.runTurn(host.createRequest("echo", keyed), new RecordingTurnListener(), new AbortController().signal);
      keys.unlabeled.delete("k1");
      const listener = new RecordingTurnListener();
      const next = await adapter.runTurn(host.createRequest("echo", keyed), listener, new AbortController().signal);

      Assert.areEqual(`${TurnOutcome.Failed} The label can't be read.`, `${failed.outcome} ${failed.error}`);
      Assert.isNull(failed.nativeSessionId);
      Assert.areEqual(TurnOutcome.Completed, next.outcome, CodexAdapterTests.reasonOf(next));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async failsAKeyedTurnAtTheFirstRefusalOfItsKeyNamingItsLabelAndInterruptsCodexsRetriesAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), host.environment, host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    const counted = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(host.createRequest("keyRefused", keyed), new RecordingTurnListener(), new AbortController().signal);
      await adapter.runTurn(host.createRequest("interrupts", keyed), counted, new AbortController().signal);

      Assert.areEqual(`${TurnOutcome.Failed} OpenAI refused the API key label-k1. Check the key in Settings, API keys.`, `${result.outcome} ${result.error}`);
      Assert.areEqual("1", counted.details.find(t => t.kind === DetailKind.Text)?.text);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async offersTheSignInAtCodexsFirstRefusalOfATurnWithoutAKeyAndInterruptsItsRetriesAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), host.environment, host.programs.wrap(host.starter));
    const counted = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(host.createRequest("keyRefused", host.createProvider()), new RecordingTurnListener(), new AbortController().signal);
      await adapter.runTurn(host.createRequest("interrupts", host.createProvider()), counted, new AbortController().signal);

      Assert.areEqual(`${TurnOutcome.Failed} ${ReplyAction.SignIn} ${Resources.codexSignInRefused}`, `${result.outcome} ${result.action} ${result.error}`);
      Assert.areEqual("1", counted.details.find(t => t.kind === DetailKind.Text)?.text);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData("openai", "none", true)
  @TestData("corp", "none", true)
  @TestData("corp", "plus", true)
  @TestData("corp", "noauth", false)
  @TestData("corp", "error", false)
  public async offersTheSignInForARefusedTurnOnlyWhenItsModelProviderNeedsItAndNamesAnyOtherAsync(modelProvider: string, account: string,
    isSignInOffered: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(),
      { ...host.environment, TEAMRUN_FAKE_CODEX_THREAD_PROVIDER: modelProvider, TEAMRUN_FAKE_CODEX_ACCOUNT: account }, host.programs.wrap(host.starter));
    try {
      const result = await adapter.runTurn(host.createRequest("keyRefused", host.createProvider()), new RecordingTurnListener(), new AbortController().signal);

      const expected = isSignInOffered ? Resources.codexSignInRefused : Resources.formatCodexModelProviderRefused(modelProvider, "");
      Assert.areEqual(`${TurnOutcome.Failed} ${isSignInOffered ? ReplyAction.SignIn : null}`,
        `${result.outcome} ${result.action}`, CodexAdapterTests.reasonOf(result));
      Assert.isTrue(result.error?.startsWith(expected) === true, result.error ?? "no error");
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async leavesTheKeyOutOfAProviderThatRunsOnAModelServerAsync(): Promise<void> {
    await using host = new CodexTestHost();
    await using server = await LocalChatServer.start();
    const keys = new NamedApiKeys();
    const adapter = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
    const provider = host.createProvider().withServerAddress(server.address).withApiKey("k1");
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("echo", provider), listener, new AbortController().signal);
      const echoed = JsonReader.parse(String(listener.texts[0]));

      Assert.isFalse(echoed.readStringArray("argv").join(" ").includes("cli_auth_credentials_store"));
      Assert.isNull(echoed.readNullableString("loginApiKey"));
      Assert.areEqual(0, keys.reads);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async signsAKeyedProviderOutOfItsOwnSignInThroughCodexLogoutAndSaysWhyALogoutFailedAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    const provider = host.createProvider().withApiKey("k1");
    const shortCheck = new ProviderTimings(5000, 200, 5000, 5000, 1000, 300, 500, 500, 200, 1, 20);
    mkdirSync(provider.profileDir, { recursive: true });

    await CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter)).signOut(provider);
    const marked = readFileSync(join(provider.profileDir, "cli-logout"), "utf8");
    const failed = await Assert.throwsAsync(() => CodexAdapterTests.keyedAdapter(host, keys, { ...host.environment, TEAMRUN_FAKE_CODEX_LOGOUT: "fail" },
      host.programs.wrap(host.starter)).signOut(provider), SignOutException);
    const silent = await Assert.throwsAsync(() => CodexAdapterTests.keyedAdapter(host, keys, { ...host.environment, TEAMRUN_FAKE_CODEX_LOGOUT: "silent" },
      host.programs.wrap(host.starter)).signOut(provider), SignOutException);
    const hung = await Assert.throwsAsync(() => CodexAdapterTests.keyedAdapter(host, keys, { ...host.environment, TEAMRUN_FAKE_CODEX_LOGOUT: "hang" },
      host.programs.wrap(host.starter), host.command, shortCheck).signOut(provider), TimeoutException);
    const missing = await Assert.throwsAsync(() => CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter), null)
      .signOut(provider), ExecutableNotFoundException);

    Assert.areEqual(provider.profileDir, marked);
    Assert.areEqual("Codex didn't sign out: Error logging out: unreadable auth.json", failed.message.trim());
    Assert.areEqual("Codex didn't sign out.", silent.message);
    Assert.areEqual("Codex didn't finish signing out within 0.2 s.", hung.message);
    Assert.areEqual(Resources.codexNotFound, missing.message);
    Assert.areEqual(0, keys.reads);
  }

  @TestMethod
  public async readsAKeyedProvidersKeyOnlyThroughTheDeliveryStepOnEveryPathThatStartsCodexAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    const keyed = host.createProvider().withApiKey("k1");
    const signal = new AbortController().signal;
    const forkRequest = new ForkRequest(keyed, host.directory.path, "resumable", "turn-7", new RequestedSettings("codex", null, null));
    const paths: [string, (adapter: CodexAdapter) => Promise<unknown>][] = [
      ["checkSignIn", t => t.checkSignIn(keyed)],
      ["listModels", t => t.listModels(keyed)],
      ["listOwnMcpServers", t => t.listOwnMcpServers(keyed)],
      ["signIn", t => t.signIn(keyed, signal, { openLink: (): void => undefined })],
      ["runTurn", t => t.runTurn(host.createRequest("complete", keyed), new RecordingTurnListener(), signal)],
      ["/review", t => t.runTurn(CodexAdapterTests.commandRequest(host, "/review", null, keyed), new RecordingTurnListener(), signal)],
      ["/fork", t => t.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable", keyed), new RecordingTurnListener(), signal)],
      ["forkSession", t => t.forkSession(forkRequest)],
      ["checkFoundSignIn", t => t.checkFoundSignIn(keyed)],
      ["readPlanUsage", t => t.readPlanUsage(keyed)],
      ["signOut", t => t.signOut(keyed)]];
    const reached: string[] = [];
    for (const [name, path] of paths) {
      const adapter = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
      const before = keys.currentReads;
      try {
        await path(adapter).catch(() => undefined);
      }
      finally {
        await adapter.shutdown();
      }
      reached.push(`${name} ${keys.currentReads - before}`);
    }
    const released = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
    const beforeRelease = keys.currentReads;
    try {
      await released.checkSignIn(keyed);
      await released.releaseProviderAsync(keyed);
      await released.runTurn(host.createRequest("complete", keyed), new RecordingTurnListener(), signal);
    }
    finally {
      await released.shutdown();
    }
    reached.push(`after release ${keys.currentReads - beforeRelease}`);

    Assert.areEqual(["checkSignIn 2", "listModels 2", "listOwnMcpServers 2", "signIn 2", "runTurn 2", "/review 2", "/fork 2", "forkSession 2",
      "checkFoundSignIn 0", "readPlanUsage 0", "signOut 0", "after release 4"].join("|"), reached.join("|"));
    Assert.areEqual(0, keys.plainReads);
  }

  @TestMethod
  public async startsNoAppServerForAKeyedProviderReleasedWhileItsKeyOrEnvironmentIsReadAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keyed = host.createProvider().withApiKey("k1");
    const keys = new NamedApiKeys();
    const keyRead = Promise.withResolvers<void>();
    keys.beforeRead = (): Promise<void> => keyRead.promise;
    const reading = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
    const starter = new WatchingProcessStarter(() => undefined);
    const environmentRead = Promise.withResolvers<void>();
    const loading = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), host.environment, host.programs.wrap(starter));
    try {
      const checking = reading.checkSignIn(keyed);
      await host.programs.untilAsync(() => keys.currentReads === 1, "The key read did not begin.");
      const releasing = reading.releaseProviderAsync(keyed);
      keyRead.resolve();
      await releasing;
      const duringKey = await checking;
      starter.reading = environmentRead.promise;
      const loadingCheck = loading.checkSignIn(keyed);
      await host.programs.untilAsync(() => starter.reads === 1, "The environment read did not begin.");
      const releasingLoaded = loading.releaseProviderAsync(keyed);
      environmentRead.resolve();
      await releasingLoaded;
      const duringEnvironment = await loadingCheck;

      Assert.areEqual(`${AuthStatus.Error} ${Resources.codexProviderReleased}`, `${duringKey.authStatus} ${duringKey.error}`);
      Assert.areEqual(`${AuthStatus.Error} ${Resources.codexProviderReleased}`, `${duringEnvironment.authStatus} ${duringEnvironment.error}`);
      Assert.areEqual(0, host.programs.started.length);
      Assert.isFalse(starter.started.some(t => t.arguments.includes("app-server")));
      Assert.isFalse(existsSync(join(keyed.profileDir, "api-key-login")));
    }
    finally {
      await Promise.all([reading.shutdown(), loading.shutdown()]);
    }
  }

  @TestMethod
  public async endsATurnAndACommandStoppedWhileTheKeyringHoldsTheirKeyAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keyed = host.createProvider().withApiKey("k1");
    const other = host.createProvider("acc-2", "other").withApiKey("k2");
    const keys = new NamedApiKeys();
    const keyRead = Promise.withResolvers<void>();
    keys.beforeRead = (): Promise<void> => keyRead.promise;
    const adapter = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
    const outcomes: string[] = [];
    const results: TurnResult[] = [];
    try {
      for (const request of [host.createRequest("complete", keyed), CodexAdapterTests.commandRequest(host, "/fork", "resumable", other),
        CodexAdapterTests.commandRequest(host, "/fork", "resumable", keyed)]) {
        const held = new HeldSecretWait();
        const listener = new RecordingTurnListener();
        listener.secretWait = held.wait;
        const running = adapter.runTurn(request, listener, held.signal);
        await host.programs.untilAsync(() => held.pending === 1, "The key read did not begin.");
        await held.tellAsync();
        held.stop();
        const result = await running;
        results.push(result);
        outcomes.push(`${result.outcome} ${held.told.length}`);
      }

      Assert.areEqual(Array.from({ length: 3 }, () => `${TurnOutcome.Interrupted} 1`).join("|"), outcomes.join("|"),
        CodexAdapterTests.reasonOf(...results));
      Assert.areEqual(0, host.programs.started.length);
    }
    finally {
      keyRead.resolve();
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async saysThatAModelListWaitsForTheKeyringAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    const keyRead = Promise.withResolvers<void>();
    keys.beforeRead = (): Promise<void> => keyRead.promise;
    const adapter = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
    const held = new HeldSecretWait();
    try {
      const listing = adapter.listModels(host.createProvider().withApiKey("k1"), false, null, held.wait);
      await host.programs.untilAsync(() => held.pending === 1, "The key read did not begin.");
      await held.tellAsync();
      keyRead.resolve();

      Assert.isTrue((await listing).models.length > 0);
      Assert.areEqual(1, held.told.length);
    }
    finally {
      keyRead.resolve();
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsNoAppServerForAKeyedProviderWhoseStoredSettingsChangedBeforeItWasAskedAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    const keyed = host.createProvider().withApiKey("k1");
    keys.changed.add(keyed.id);
    const adapter = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
    try {
      const check = await adapter.checkSignIn(keyed);
      const turn = await adapter.runTurn(host.createRequest("complete", keyed), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(`${AuthStatus.Error} ${Resources.codexProviderReleased}`, `${check.authStatus} ${check.error}`);
      Assert.areEqual(`${TurnOutcome.Failed} ${Resources.codexProviderReleased}`, `${turn.outcome} ${turn.error}`);
      Assert.areEqual(0, host.programs.started.length);
      Assert.areEqual("2 0", `${keys.currentReads} ${keys.reads}`);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsNoAppServerForAKeyReadThatEndsAfterShutdownBeganAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const keys = new NamedApiKeys();
    const keyRead = Promise.withResolvers<void>();
    keys.beforeRead = (): Promise<void> => keyRead.promise;
    const adapter = CodexAdapterTests.keyedAdapter(host, keys, host.environment, host.programs.wrap(host.starter));
    const keyed = host.createProvider().withApiKey("k1");
    const checking = adapter.checkSignIn(keyed);
    await host.programs.untilAsync(() => keys.currentReads === 1, "The key read did not begin.");
    const shutting = adapter.shutdown();
    keyRead.resolve();
    await shutting;
    const check = await checking;

    Assert.areEqual(`${AuthStatus.Error} ${Resources.codexShutDown}`, `${check.authStatus} ${check.error}`);
    Assert.areEqual(0, host.programs.started.length);
    Assert.areEqual(0, adapter.clientCount);
  }

  @TestMethod
  public async sendsNoKeyForASignInCancelledWhileItsRouteIsReadUnlessAnotherCallerStillWaitsAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const environment = { ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG_HOLD: "1" };
    const alone = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), environment, host.programs.wrap(host.starter));
    const shared = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), environment, host.programs.wrap(host.starter));
    const first = host.createProvider().withApiKey("k1");
    const second = host.createProvider("acc-2", "profile-2").withApiKey("k2");
    const messageOf = (error: unknown): string => error instanceof Error ? error.message : String(error);
    try {
      const cancelled = new AbortController();
      const signing = alone.signIn(first, cancelled.signal, { openLink: (): void => undefined }).then(() => "signed in", messageOf);
      await Wait.untilOrSettled(() => existsSync(join(first.profileDir, "config-held")), signing);
      cancelled.abort();
      const cancel = await signing;
      writeFileSync(join(first.profileDir, "config-release"), "");
      await host.programs.endedAt(1);
      await host.programs.untilAsync(() => alone.clientCount === 0, "The withdrawn start was kept.");

      const leaving = new AbortController();
      const left = shared.signIn(second, leaving.signal, { openLink: (): void => undefined }).then(() => "signed in", messageOf);
      const staying = shared.checkSignIn(second);
      await Wait.untilOrSettled(() => existsSync(join(second.profileDir, "config-held")), staying);
      leaving.abort();
      const leftMessage = await left;
      writeFileSync(join(second.profileDir, "config-release"), "");
      const stayed = await staying;

      Assert.areEqual(Resources.codexSignInCancelled, cancel);
      Assert.isFalse(existsSync(join(first.profileDir, "api-key-login")));
      Assert.areEqual(Resources.codexSignInCancelled, leftMessage);
      Assert.areEqual(AuthStatus.LoggedIn, stayed.authStatus);
      Assert.isTrue(existsSync(join(second.profileDir, "api-key-login")));
      Assert.areEqual(1, shared.clientCount);
    }
    finally {
      await Promise.all([alone.shutdown(), shared.shutdown()]);
    }
  }

  @TestMethod
  public async refusesAKeyedSignInWhoseAccountIsMissingWithoutOpeningAChatGptSignInAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const marker = "placeholder-marker-1019";
    const keyed = host.createProvider().withApiKey("k1");
    const links: string[] = [];
    const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), { ...host.environment, TEAMRUN_FAKE_CODEX_KEYED_ACCOUNT: "none",
      TEAMRUN_FAKE_CODEX_AUTH_URLS: JSON.stringify([`https://auth.openai.com/oauth/authorize?state=${marker}`]) }, host.programs.wrap(host.starter));
    try {
      const refused = await Assert.throwsAsync(() => adapter.signIn(keyed, new AbortController().signal, { openLink: (t: string): void => {
        links.push(t);
      } }), SignInException);

      Assert.areEqual(Resources.codexKeyLoginRefused, refused.message);
      Assert.areEqual(0, links.length);
      Assert.isFalse(existsSync(join(keyed.profileDir, "chatgpt-login")));
      Assert.isFalse(refused.message.includes(marker));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async releasesAProviderWithoutWaitingForAnotherProvidersStopAsync(): Promise<void> {
    await using host = new CodexTestHost();
    using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" }, 0);
    const held = Promise.withResolvers<void>();
    starter.holding = held.promise;
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, null,
      undefined, undefined, host.idleTimer, null, new NamedApiKeys()));
    try {
      await adapter.checkSignIn(host.createProvider().withApiKey("k1"));
      host.idleTimer.advance(Resources.idleLimit);
      await host.programs.untilAsync(() => starter.stopsAsked === 1, "The idle stop did not begin.");
      let released = false;
      await adapter.releaseProviderAsync(host.createProvider("acc-2", "other")).then(() => {
        released = true;
      });

      Assert.isTrue(released);
      Assert.areEqual(1, starter.stopsAsked);
    }
    finally {
      held.resolve();
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async waitsAtShutdownForAnIdleStopThatFailsAfterShutdownBeganAndStopsTheAppServerAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" }, 1);
    const held = Promise.withResolvers<void>();
    starter.holding = held.promise;
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, log,
      undefined, undefined, host.idleTimer, null, new NamedApiKeys()));
    await adapter.checkSignIn(host.createProvider().withApiKey("k1"));
    host.idleTimer.advance(Resources.idleLimit);
    await host.programs.untilAsync(() => starter.stopsAsked === 1, "The idle stop did not begin.");
    const shutting = adapter.shutdown();
    held.resolve();
    await shutting;
    await host.programs.endedAt(1);

    Assert.isTrue(log.lines.includes(Resources.formatCodexStopFailed("Error")));
    Assert.isTrue(starter.refusalsUsed);
    Assert.areEqual(2, starter.stopsAsked);
    Assert.areEqual(0, adapter.clientCount);
  }

  @TestMethod
  public async showsTheErrorOfATestThatFailsWhileItHoldsAStopAsync(): Promise<void> {
    const recorders: ProgramRecorder[] = [];

    const failure = await Assert.throwsAsync(async () => {
      await using host = new CodexTestHost();
      recorders.push(host.programs);
      using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" }, 2);
      starter.holding = Promise.withResolvers<void>().promise;
      const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
        new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, null,
        undefined, undefined, host.idleTimer, null, new NamedApiKeys()));
      await adapter.checkSignIn(host.createProvider().withApiKey("k1"));
      host.idleTimer.advance(Resources.idleLimit);
      await host.programs.untilAsync(() => starter.stopsAsked === 1, "The idle stop did not begin.");
      throw new Error("The test failed early.");
    }, Error);

    Assert.areEqual("The test failed early.", failure.message);
    Assert.areEqual("true true", recorders.map(t => `${t.started.length > 0} ${t.started.length === t.closed.length}`).join(","));
  }

  @TestMethod
  public async waitsAtShutdownForAReleasesStopThatFailsAfterShutdownBeganAndStopsTheAppServerAsync(): Promise<void> {
    await using host = new CodexTestHost();
    using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" }, 1);
    const held = Promise.withResolvers<void>();
    starter.holding = held.promise;
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, null,
      undefined, undefined, host.idleTimer, null, new NamedApiKeys()));
    const keyed = host.createProvider().withApiKey("k1");
    await adapter.checkSignIn(keyed);
    const releasing = adapter.releaseProviderAsync(keyed);
    await host.programs.untilAsync(() => starter.stopsAsked === 1, "The release's stop did not begin.");
    let shut = false;
    const shutting = adapter.shutdown().then(() => {
      shut = true;
    });
    await Wait.delay(100);
    const shutBeforeTheStopEnded = shut;
    held.resolve();
    await Assert.throwsAsync(() => releasing, Error);
    await shutting;

    Assert.isFalse(shutBeforeTheStopEnded);
    Assert.isTrue(starter.refusalsUsed);
    Assert.areEqual(2, starter.stopsAsked);
    Assert.areEqual(0, adapter.clientCount);
    await host.programs.endedAt(1);
  }

  @TestMethod
  public async waitsAtShutdownForTheReplacementsFailedStopWhenTheRetiredServersStopFailedFirstAndStopsBothAsync(): Promise<void> {
    await CodexAdapterTests.releaseRetiredAndReplacementWithOneStopHeldAsync(2);
  }

  @TestMethod
  public async waitsAtShutdownForTheRetiredServersFailedStopWhenTheReplacementsStopFailedFirstAndStopsBothAsync(): Promise<void> {
    await CodexAdapterTests.releaseRetiredAndReplacementWithOneStopHeldAsync(1);
  }

  @TestMethod
  public async describesItselfAndChecksSignIn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const loggedOut = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none" });
    const apiKey = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "apikey" });
    const failing = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "error" });
    const missing = host.createAdapter(host.environment, null);

    const signedIn = await adapter.checkSignIn(host.createProvider());
    const signedOut = await loggedOut.checkSignIn(host.createProvider());
    const keyed = await apiKey.checkSignIn(host.createProvider());
    const failed = await failing.checkSignIn(host.createProvider());
    const notFound = await missing.checkSignIn(host.createProvider());
    await Promise.all([adapter.shutdown(), loggedOut.shutdown(), apiKey.shutdown(), failing.shutdown()]);

    Assert.areEqual("codex", adapter.descriptor.id);
    Assert.isTrue(adapter.descriptor.abilities === ProviderAbilityTable.codex);
    Assert.areEqual("Codex", adapter.descriptor.displayName);
    Assert.areEqual(ApiKeyVendor.OpenAI, adapter.descriptor.apiKeyVendors.join());
    Assert.isTrue(adapter.descriptor.supportsSignIn);
    Assert.isTrue(adapter.descriptor.supportsSignOut);
    Assert.areEqual(JSON.stringify({ variable: "CODEX_HOME", signInCommand: null, usualFolder: "/work/codex-home", toolCommand: null, signInVariables: {}, signInValues: {}, personFolders: [] }),
      JSON.stringify(host.createAdapter({ ...host.environment, CODEX_HOME: "/work/codex-home" }).descriptor.profile?.toJson()));
    Assert.areEqual(join(homedir(), ".codex"), host.createAdapter({ ...host.environment, CODEX_HOME: " " }).descriptor.profile?.usualFolder);
    Assert.areEqual([join(homedir(), ".codex"), "/work/codex-home"].join(),
      host.createAdapter({ ...host.environment, CODEX_HOME: "/work/codex-home" }).profileSearch.folders.join());
    Assert.areEqual("config.toml,sessions,history.jsonl,version.json,log", adapter.profileSearch.entries.join());
    Assert.isNull(adapter.descriptor.ownMcpServersUnavailable);
    Assert.areEqual(Resources.codexOwnMcpServersNote, adapter.descriptor.ownMcpServersNote);
    Assert.areEqual("the apps on your Codex account", adapter.descriptor.ownMcpServersShortNote);
    Assert.isTrue(adapter.descriptor.offersUsageResets);
    Assert.areEqual("true:true:true", [adapter.descriptor.reportsLimits, adapter.descriptor.carriesSessions, adapter.descriptor.sessionsChecked].join(":"));
    Assert.areEqual(AuthStatus.LoggedIn, signedIn.authStatus);
    Assert.areEqual("dev@example.com", signedIn.identity?.email);
    Assert.areEqual("plus", signedIn.identity?.plan);
    Assert.areEqual("9.9.9", signedIn.harnessVersion);
    Assert.areEqual(AuthStatus.LoggedOut, signedOut.authStatus);
    Assert.areEqual("apiKey", keyed.identity?.authMethod);
    Assert.areEqual(AuthStatus.Error, failed.authStatus);
    Assert.areEqual("account/read: account unavailable (code -32000)", failed.error);
    Assert.areEqual(AuthStatus.Error, notFound.authStatus);
    Assert.isTrue(notFound.error?.includes("Codex CLI was not found") ?? false);
    Assert.isTrue(existsSync(host.directory.resolve("profile")));
  }

  @TestMethod
  @TestData("none", "LoggedOut", true)
  @TestData("noauth", "LoggedIn", false)
  public async saysSignedOutOnlyWhenItsModelProviderNeedsTheOpenAiSignIn(account: string, status: string, isSignedOut: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: account });
    const provider = host.createProvider();

    const check = await adapter.checkSignIn(provider);
    const list = await adapter.listModels(provider);
    await adapter.shutdown();

    Assert.areEqual(`${status} null 9.9.9 ${isSignedOut}`, `${check.authStatus} ${check.identity} ${check.harnessVersion} ${list.saysSignedOut}`);
  }

  @TestMethod
  public async signsInWithChatGptThroughThePageItAsksToOpen(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none" });
    const early = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none", TEAMRUN_FAKE_CODEX_LOGIN: "early" });
    const signedIn = host.createAdapter();
    const links: string[] = [];
    const listener = { openLink: (url: string): void => { links.push(url); } };
    const provider = host.createProvider();
    try {
      await adapter.signIn(provider, new AbortController().signal, listener);
      const checked = await adapter.checkSignIn(provider);
      await early.signIn(provider, new AbortController().signal, listener);
      await early.checkSignIn(provider);
      await signedIn.signIn(provider, new AbortController().signal, listener);

      Assert.areEqual(JSON.stringify(["https://auth.openai.com/oauth/authorize?state=fake", "https://auth.openai.com/oauth/authorize?state=fake"]), JSON.stringify(links));
      Assert.areEqual(AuthStatus.LoggedIn, checked.authStatus);
      Assert.areEqual("signed-in@example.com", checked.identity?.email);
      Assert.areEqual(1, adapter.clientCount);
      Assert.isFalse(existsSync(host.directory.resolve("profile", "login-cancelled")));
    }
    finally {
      await Promise.all([adapter.shutdown(), early.shutdown(), signedIn.shutdown()]);
    }
  }

  @TestMethod
  public async reportsASignInCodexFailsRefusesOrLeavesUnfinished(): Promise<void> {
    await using host = new CodexTestHost();
    const create = (login: string): CodexAdapter => host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none", TEAMRUN_FAKE_CODEX_LOGIN: login });
    const failing = create("fail");
    const unfinishing = create("failNoError");
    const refusing = create("refuse");
    const exiting = create("exit");
    const listener = { openLink: (): void => undefined };
    const signal = new AbortController().signal;
    try {
      const failed = await Assert.throwsAsync(() => failing.signIn(host.createProvider(), signal, listener), Error);
      const unfinished = await Assert.throwsAsync(() => unfinishing.signIn(host.createProvider(), signal, listener), Error);
      const refused = await Assert.throwsAsync(() => refusing.signIn(host.createProvider(), signal, listener), AppServerException);
      await Assert.throwsAsync(() => exiting.signIn(host.createProvider(), signal, listener), Error);
      const missing = await Assert.throwsAsync(() => host.createAdapter(host.environment, null).signIn(host.createProvider(), signal, listener), ExecutableNotFoundException);

      Assert.areEqual("Codex couldn't sign in: Login server error: access denied.", failed.message);
      Assert.areEqual("Codex couldn't sign in: the sign-in did not complete.", unfinished.message);
      Assert.areEqual("account/login/start: ChatGPT login is disabled. Use API key login instead. (code -32600)", refused.message);
      Assert.isTrue(missing.message.includes("Codex CLI was not found"));
    }
    finally {
      await Promise.all([failing.shutdown(), unfinishing.shutdown(), refusing.shutdown(), exiting.shutdown()]);
    }
  }

  @TestMethod
  public async refusesASignInPageOffCodexsHostOverHttpsAndCancelsItsLogin(): Promise<void> {
    await using host = new CodexTestHost();
    const pages = ["http://auth.openai.com/oauth/authorize?state=fake", "https://auth.example.com/oauth/authorize?state=fake", "file:///etc/passwd",
      "teamrun-test://sign-in", "https://someone:secret@auth.openai.com/oauth/authorize", "https://auth.openai.com.example.com/oauth/authorize",
      "https://auth.openai.com:8443/oauth/authorize", "not a page"];
    const links: string[] = [];
    const listener = { openLink: (url: string): void => { links.push(url); } };
    const refusals: string[] = [];
    const cancelled: string[] = [];
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none", TEAMRUN_FAKE_CODEX_LOGIN: "hold",
      TEAMRUN_FAKE_CODEX_AUTH_URLS: JSON.stringify(pages) });
    const provider = host.createProvider();
    const cancelledFile = host.directory.resolve("profile", "login-cancelled");
    let starts = String.empty;
    try {
      for (let attempt = 0; attempt < pages.length; attempt++) {
        rmSync(cancelledFile, { force: true });
        refusals.push((await Assert.throwsAsync(() => adapter.signIn(provider, new AbortController().signal, listener), Error)).message);
        await adapter.checkSignIn(provider);
        cancelled.push(readFileSync(cancelledFile, "utf8"));
      }
      starts = readFileSync(host.directory.resolve("profile", "login-starts"), "utf8");
    }
    finally {
      await adapter.shutdown();
    }

    Assert.areEqual(pages.map(() => "Codex asked to open a sign-in page that isn't on auth.openai.com over HTTPS, so TeamRun didn't open it.").join("\n"), refusals.join("\n"));
    Assert.areEqual(pages.map(() => "login-1").join(","), cancelled.join(","));
    Assert.areEqual(String(pages.length), starts);
    Assert.areEqual(0, links.length);
  }

  @TestMethod
  public async endsASignInAtOnceWhenItIsAbortedBeforeCodexStartsTheLoginAndCancelsTheLoginOnceItStarts(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none", TEAMRUN_FAKE_CODEX_LOGIN: "holdStart" });
    const provider = host.createProvider();
    const links: string[] = [];
    const controller = new AbortController();
    try {
      const signing = adapter.signIn(provider, controller.signal, { openLink: (url: string): void => { links.push(url); } })
        .then(() => "resolved", (error: unknown) => error instanceof Error ? error.message : null);
      await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "login-started")), signing);
      controller.abort();
      const cancelled = await signing;
      await adapter.checkSignIn(provider);
      await adapter.checkSignIn(provider);

      Assert.areEqual("The Codex sign-in was cancelled.", cancelled);
      Assert.areEqual("login-1", readFileSync(host.directory.resolve("profile", "login-cancelled"), "utf8"));
      Assert.areEqual(0, links.length);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAnAppServerWhoseSignInWasCancelledWhileItStartedAfterItsIdleLimit(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: "release" }, host.command,
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 500, 500, 200, 1, 20));
    const controller = new AbortController();
    try {
      const signing = adapter.signIn(host.createProvider(), controller.signal, { openLink: (): void => undefined })
        .then(() => "resolved", (error: unknown) => error instanceof Error ? error.message : null);
      await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "initialize-held")), signing);
      controller.abort();
      const cancelled = await signing;
      writeFileSync(host.directory.resolve("profile", "initialize-release"), "\n");
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "The started app-server had no idle limit.");
      await host.programs.endedAt(1);

      Assert.areEqual("The Codex sign-in was cancelled.", cancelled);
      Assert.areEqual(1, host.programs.started.length);
      Assert.areEqual(0, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async leavesNoIdleLimitForAThreadWhoseTurnEndsWhileShutdownStopsATask(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINATE: "release" });
    const work = host.createProvider("acc-1", "work");
    const team = host.createProvider("acc-2", "team");
    const background = new RecordingTurnListener();
    const held = new RecordingTurnListener();
    const controller = new AbortController();
    await adapter.runTurn(host.createRequest("background", work), background, new AbortController().signal);
    await host.programs.untilAsync(() => background.taskStarts.length === 1, "The listener did not see a task start.");
    const running = adapter.runTurn(host.createRequest("hold", team), held, controller.signal);
    await Wait.untilOrSettled(() => held.details.length === 1, running);

    const stopping = adapter.shutdown();
    await Wait.untilOrSettled(() => existsSync(join(work.profileDir, "terminate-held")), stopping);
    controller.abort();
    const result = await running;
    writeFileSync(join(work.profileDir, "terminate-release"), String.empty);
    await stopping;

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(0, host.idleTimer.pending);
  }

  @TestMethod
  public async leavesNoIdleLimitForAnAppServerThatStartsWhileShutdownStopsATask(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: "release", TEAMRUN_FAKE_CODEX_TERMINATE: "release" });
    const work = host.createProvider("acc-1", "work");
    const team = host.createProvider("acc-2", "team");
    const listener = new RecordingTurnListener();
    mkdirSync(work.profileDir, { recursive: true });
    writeFileSync(join(work.profileDir, "initialize-release"), "\n");
    await adapter.runTurn(host.createRequest("background", work), listener, new AbortController().signal);
    await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
    const listing = adapter.listModels(team).then(() => null, (error: unknown) => error);
    await Wait.untilOrSettled(() => existsSync(join(team.profileDir, "initialize-held")), listing);

    const stopping = adapter.shutdown();
    await Wait.untilOrSettled(() => existsSync(join(work.profileDir, "terminate-held")), stopping);
    writeFileSync(join(team.profileDir, "initialize-release"), "\n");
    const listed = await listing;
    writeFileSync(join(work.profileDir, "terminate-release"), String.empty);
    await stopping;

    Assert.isNull(listed);
    Assert.areEqual(0, host.idleTimer.pending);
    Assert.areEqual(host.programs.started.length, host.programs.ended.length);
  }

  @TestMethod
  public async failsASignInWhoseEndCodexReportsUnreadablyAndCancelsItsLogin(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none", TEAMRUN_FAKE_CODEX_LOGIN: "unreadable" });
    const provider = host.createProvider();
    const cancelledFile = host.directory.resolve("profile", "login-cancelled");
    try {
      const failed = await Assert.throwsAsync(() => adapter.signIn(provider, new AbortController().signal, { openLink: (): void => undefined }), Error);
      await adapter.checkSignIn(provider);

      Assert.areEqual("Codex reported the end of the sign-in in a form TeamRun can't read.", failed.message);
      Assert.areEqual("login-1", readFileSync(cancelledFile, "utf8"));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async cancelsTheLoginWhenItsSignInIsAborted(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none", TEAMRUN_FAKE_CODEX_LOGIN: "hold" });
    const provider = host.createProvider();
    const links: string[] = [];
    const opened = Promise.withResolvers<void>();
    const listener = { openLink: (url: string): void => { links.push(url); opened.resolve(); } };
    const controller = new AbortController();
    try {
      const signing = adapter.signIn(provider, controller.signal, listener).then(() => "resolved", (error: unknown) => error instanceof Error ? error.message : null);
      await Promise.race([opened.promise, signing]);
      controller.abort();
      const cancelled = await signing;
      await adapter.checkSignIn(provider);

      Assert.areEqual("The Codex sign-in was cancelled.", cancelled);
      Assert.areEqual("login-1", readFileSync(host.directory.resolve("profile", "login-cancelled"), "utf8"));
      Assert.areEqual(1, links.length);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsNoLoginForASignInAbortedBeforeItsLoginStarts(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none", TEAMRUN_FAKE_CODEX_LOGIN: "hold" });
    const listener = { openLink: (): void => undefined };
    const aborted = new AbortController();
    aborted.abort();
    const connecting = new AbortController();
    try {
      const early = await Assert.throwsAsync(() => adapter.signIn(host.createProvider("acc-2", "other"), aborted.signal, listener), Error);
      const signing = adapter.signIn(host.createProvider(), connecting.signal, listener);
      connecting.abort();
      const late = await Assert.throwsAsync(() => signing, Error);
      await adapter.checkSignIn(host.createProvider());

      Assert.areEqual("The Codex sign-in was cancelled.", early.message);
      Assert.areEqual("The Codex sign-in was cancelled.", late.message);
      Assert.areEqual(1, adapter.clientCount);
      Assert.isFalse(existsSync(host.directory.resolve("profile", "login-started")));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAnAbortedSignInEvenWhenCodexRefusesItsCancel(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none", TEAMRUN_FAKE_CODEX_LOGIN: "holdRefusingCancel" });
    const provider = host.createProvider();
    let opened = false;
    const controller = new AbortController();
    try {
      const signing = adapter.signIn(provider, controller.signal, { openLink: () => { opened = true; } }).then(() => "resolved", (error: unknown) => error instanceof Error ? error.message : null);
      await Wait.untilOrSettled(() => opened, signing);
      controller.abort();
      const cancelled = await signing;
      const checked = await adapter.checkSignIn(provider);

      Assert.areEqual("The Codex sign-in was cancelled.", cancelled);
      Assert.areEqual(AuthStatus.LoggedOut, checked.authStatus);
      Assert.isFalse(existsSync(host.directory.resolve("profile", "login-cancelled")));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsAnAbortedSignInAfterTheAbortGraceWhenCodexNeverAnswersItsCancel(): Promise<void> {
    await using host = new CodexTestHost();
    const timings = new ProviderTimings(5000, 5000, 5000, 60_000, 1000, 300, 500, 500, 200, 1, 20);
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none", TEAMRUN_FAKE_CODEX_LOGIN: "holdIgnoringCancel" }, host.command, timings);
    const provider = host.createProvider();
    const opened = Promise.withResolvers<void>();
    const controller = new AbortController();
    try {
      const signing = adapter.signIn(provider, controller.signal, { openLink: (): void => opened.resolve() })
        .then(() => "resolved", (error: unknown) => error instanceof Error ? error.message : null);
      await Promise.race([opened.promise, signing]);
      const aborted = Date.now();
      controller.abort();
      const cancelled = await signing;
      const waited = Date.now() - aborted;
      await adapter.checkSignIn(provider);

      Assert.areEqual("The Codex sign-in was cancelled.", cancelled);
      Assert.areEqual("login-1", readFileSync(host.directory.resolve("profile", "login-cancelled"), "utf8"));
      Assert.isTrue(waited < 30_000);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async endsASignInAbortedWhileItsAppServerStartsOrReadsTheAccountAtOnce(): Promise<void> {
    await using host = new CodexTestHost();
    const timings = new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 500, 500, 200, 1, 20);
    const starting = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: "hang" }, host.command, timings);
    const reading = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "hang" }, host.command, timings);
    const sign = (adapter: CodexAdapter, signal: AbortSignal): Promise<string | null> => adapter.signIn(host.createProvider(), signal, { openLink: (): void => undefined })
      .then(() => "resolved", (error: unknown) => error instanceof Error ? error.message : null);
    try {
      const whileStarting = new AbortController();
      const startingSignIn = sign(starting, whileStarting.signal);
      const startingAborted = Date.now();
      whileStarting.abort();
      const startingEnd = await startingSignIn;
      const startingWait = Date.now() - startingAborted;
      const whileReading = new AbortController();
      const readingSignIn = sign(reading, whileReading.signal);
      await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "account-read")), readingSignIn);
      const readingAborted = Date.now();
      whileReading.abort();
      const readingEnd = await readingSignIn;
      const readingWait = Date.now() - readingAborted;

      Assert.areEqual("The Codex sign-in was cancelled.", startingEnd);
      Assert.isTrue(startingWait < 30_000);
      Assert.areEqual("The Codex sign-in was cancelled.", readingEnd);
      Assert.isTrue(readingWait < 30_000);
    }
    finally {
      await Promise.all([starting.shutdown(), reading.shutdown()]);
    }
  }

  @TestMethod
  public async stopsAnAppServerStillInInitializeAtShutdown(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: "hang" }, host.command,
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 500, 500, 200, 1, 20));
    const listing = adapter.listModels(host.createProvider()).then(() => null, (error: unknown) => error);
    await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "initialize-held")), listing);

    const stopping = Date.now();
    await adapter.shutdown();
    const stopped = Date.now() - stopping;

    Assert.isInstanceOf(await listing, AppServerUnavailableException);
    Assert.isTrue(stopped < 30_000);
    Assert.areEqual(0, adapter.clientCount);
    Assert.areEqual(host.programs.started.length, host.programs.ended.length);
  }

  @TestMethod
  @TestData("fail", 60_000, AppServerException)
  @TestData("hang", 300, AppServerUnavailableException)
  public async stopsAnAppServerWhoseInitializeFails(initialize: string, initializeTimeout: number,
    expected: typeof AppServerException | typeof AppServerUnavailableException): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: initialize }, host.command,
      new ProviderTimings(5000, 5000, initializeTimeout, 60_000, 1000, 300, 500, 500, 200, 1, 20));
    try {
      const failure = await adapter.listModels(host.createProvider()).then(() => null, (error: unknown) => error);
      await host.programs.endedAt(1);

      Assert.isInstanceOf(failure, expected);
      Assert.areEqual(1, host.programs.started.length);
      Assert.areEqual(0, adapter.clientCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async reportsAFailedInitializeAndLogsWhenItsAppServerThenDoesNotStop(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const starter = new RefusedStopStarter({ TEAMRUN_FAKE_CODEX_INIT: "fail", TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" });
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, log));
    try {
      const failure = await adapter.listModels(host.createProvider()).then(() => null, (error: unknown) => error);
      await host.programs.endedAt(1);

      Assert.isInstanceOf(failure, AppServerException);
      Assert.isTrue(log.lines.includes(Resources.formatCodexFailedStartStopFailed("Error")));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsEveryAppServerWhenOneStopFailsAndThenReportsIt(): Promise<void> {
    await using host = new CodexTestHost();
    const starter = new RefusedStopStarter({ TEAMRUN_FAKE_CODEX_INIT: "hang", TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" });
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader));
    await adapter.listModels(null);
    const listing = adapter.listModels(host.createProvider()).then(() => null, (error: unknown) => error);
    await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "initialize-held")), listing);

    const failure = await adapter.shutdown().then(() => null, (error: unknown) => error);
    await host.programs.endedAt(2);

    Assert.areEqual("stop refused", failure instanceof Error ? failure.message : null);
    Assert.isInstanceOf(await listing, AppServerUnavailableException);
    Assert.areEqual(0, adapter.clientCount);
    Assert.areEqual(2, host.programs.started.length);
  }

  @TestMethod
  public async stopsAVersionReadStillRunningAtShutdownAndWaitsForIt(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile,
      TEAMRUN_FAKE_CODEX_VERSION_RELEASE: host.directory.resolve("version-release") });
    const provider = host.createProvider();
    await adapter.checkSignIn(provider);
    host.installCodex(versionFile, "1.1.0");
    const checking = adapter.checkSignIn(provider).then(() => null, (error: unknown) => error);
    await Wait.untilOrSettled(() => host.versionReader.reads === 1, checking);

    const stopping = Date.now();
    await adapter.shutdown();
    const stopped = Date.now() - stopping;
    const ended = host.versionReader.ended;
    await checking;

    Assert.areEqual(1, ended);
    Assert.isTrue(stopped < 4000);
    Assert.areEqual(0, adapter.clientCount);
  }

  @TestMethod
  public async listsModelsThroughOneProcessPerProfile(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const missing = host.createAdapter(host.environment, null);

    const [first, second] = await Promise.all([adapter.listModels(null), adapter.listModels(null)]);
    const forProvider = await adapter.listModels(host.createProvider());
    const notFound = await Assert.throwsAsync(() => missing.listModels(null), ExecutableNotFoundException);
    const clientCount = adapter.clientCount;
    await adapter.shutdown();

    Assert.areEqual("gpt-5.6-sol", first.models.map(t => t.id).join(","));
    Assert.areEqual("gpt-5.6-sol", second.models.map(t => t.id).join(","));
    Assert.areEqual("gpt-5.6-sol", forProvider.models.map(t => t.id).join(","));
    Assert.areEqual(true, first.signedIn);
    Assert.areEqual(2, clientCount);
    Assert.areEqual(0, adapter.clientCount);
    Assert.isTrue(notFound.message.includes("npm install -g @openai/codex"));
  }

  @TestMethod
  public async listsModelsWithWhetherItsAccountAnswerSaysItIsSignedIn(): Promise<void> {
    await using host = new CodexTestHost();
    const loggedOut = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none" });
    const apiKey = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "apikey" });
    const noAuth = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "noauth" });
    const failing = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "error" });
    const timer = new ManualTimer();
    const hangingHome = host.directory.resolve("hanging");
    mkdirSync(hangingHome);
    const hanging = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "hang", CODEX_HOME: hangingHome }, host.command, host.timings, timer);

    const listing = hanging.listModels(null);
    const [signedOut, keyed, unneeded, failed] = await Promise.all([loggedOut.listModels(null), apiKey.listModels(null), noAuth.listModels(null),
      failing.listModels(null)]);
    await Wait.untilOrSettled(() => existsSync(join(hangingHome, "account-read")), listing);
    timer.advance(host.timings.requestTimeout);
    const slow = await listing;
    await Promise.all([loggedOut.shutdown(), apiKey.shutdown(), noAuth.shutdown(), failing.shutdown(), hanging.shutdown()]);

    Assert.areEqual(false, signedOut.signedIn);
    Assert.areEqual("gpt-5.6-sol", signedOut.models.map(t => t.id).join(","));
    Assert.areEqual(true, keyed.signedIn);
    Assert.isNull(unneeded.signedIn);
    Assert.isNull(failed.signedIn);
    Assert.areEqual("gpt-5.6-sol", failed.models.map(t => t.id).join(","));
    Assert.isNull(slow.signedIn);
    Assert.areEqual("gpt-5.6-sol", slow.models.map(t => t.id).join(","));
  }

  @TestMethod
  public async streamsAgentMessageDeltasUnderTheItemId(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("stream"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    const streamed = listener.details.filter(t => t.providerItemId === "s1");
    Assert.isTrue(streamed.length >= 2, String(streamed.length));
    Assert.areEqual("Hello stream", streamed[streamed.length - 1]?.text);
    Assert.isTrue(streamed.every(t => "Hello stream".startsWith(t.text)));
    Assert.isFalse(listener.details.some(t => t.providerItemId === "s2"));
  }

  @TestMethod
  public async notesInTheReplyOnceEachMethodAndFailureItsHandlersFailOn(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const listener = new RecordingTurnListener();
    const methods = ["thread/started", "item/completed"];

    const result = await adapter.runTurn(host.createRequest("garbage"), listener, new AbortController().signal);
    await adapter.shutdown();

    const failed = listener.details.flatMap(t => t.kind === DetailKind.Note ? methods.filter(m => t.text.startsWith(Resources.formatCodexNotificationFailed(m, ""))) : []);
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(JSON.stringify(["thread/started", "item/completed"]), JSON.stringify(failed));
    Assert.isTrue(listener.texts.some(t => t.includes("after garbage")));
    Assert.areEqual(0, log.lines.filter(t => methods.some(m => t.startsWith(Resources.formatCodexNotificationFailed(m, "")))).length);
  }

  @TestMethod
  public async logsAFailureOnItsBackgroundTasksNotificationAfterTheTurnReturned(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_TERMINAL_DELTA: "broken" }, host.command, host.timings, undefined, log);
    const listener = new RecordingTurnListener();
    const failed = (text: string): boolean => text.startsWith(Resources.formatCodexNotificationFailed("item/commandExecution/outputDelta", ""));
    try {
      const result = await adapter.runTurn(host.createRequest("backgroundEnds"), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The listener did not see a task end.");

      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual(1, log.lines.filter(failed).length);
      Assert.isFalse(listener.texts.some(failed));
      Assert.areEqual(JSON.stringify([{ taskId: "server", text: "starting\n" }]), JSON.stringify(listener.taskOutputs));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async streamsACompleteTurn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("complete"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("thread-1", result.nativeSessionId);
    Assert.areEqual("gpt-5.6-mini", result.observed.model);
    Assert.areEqual("9.9.9", result.observed.harnessVersion);
    Assert.isFalse(Object.hasOwn(result.observed.toJson(), "identity"));
    Assert.isFalse(JSON.stringify(listener.observations.map(t => t.toJson())).includes("dev@example.com"));
    Assert.areEqual("thread-1", listener.starts[0]?.nativeSessionId);
    Assert.isFalse(listener.starts[0]?.resumedNativeSession ?? true);
    Assert.areEqual("gpt-5.6-sol", listener.observations[0]?.model);
    Assert.isNull(listener.observations[0]?.effort);
    const expectedTexts = [
      "Working on it", "Think\nMore", "Step 1", "$ ls\n",
      "Edited a.ts, d.ts; Moved b.ts to c.ts", "Generated image: D:/work/out.png",
      "Codex item plugin", "MCP tool srv/tool", "Tool dyn",
      "Web search: cats", "Codex compacted its context.", "Codex rerouted the model from gpt-5.6-sol to gpt-5.6-mini (capacity).",
      "Retryable error: rate limited", "Error: fatal", "Done"
    ];
    Assert.areEqual(expectedTexts.join("|"), listener.texts.filter(t => !t.startsWith("$ npm test")).join("|"));
    Assert.isTrue(listener.texts.some(t => t.startsWith("$ npm test\n…") && t.endsWith("(exit 0)")));
    Assert.areEqual(DetailKind.Error, listener.details.find(t => t.text === "Error: fatal")?.kind);
  }

  @TestMethod
  public async listsItsPresetsAtDefaultAndStartsAThreadInTheChosenOneButNoUnlistedOne(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const run = async (mode: string | null): Promise<string> => {
      const listener = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("echo", null, null, null, null, null, mode), listener, new AbortController().signal);
      const echoed = JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown> };
      return `${String(echoed.thread["sandbox"])}+${String(echoed.thread["approvalPolicy"])}+${String(echoed.thread["approvalsReviewer"])}`;
    };

    const list = await adapter.listModels(null);
    const threads = [await run(null), await run("read-only"), await run("auto"), await run("full-access"), await run("plan"), await run("unknown")];
    await adapter.shutdown();

    Assert.areEqual("read-only:Read Only:false:true|auto:Default:false:false|full-access:Full Access:true:false|plan:Plan:false:true",
      list.modes.map(t => `${t.id}:${t.name}:${String(t.unrestricted)}:${String(t.readOnly)}`).join("|"));
    Assert.areEqual("auto", list.defaultMode);
    Assert.areEqual(list.modes.map(t => t.id).join(","), adapter.modes.map(t => t.id).join(","));
    Assert.areEqual("auto", adapter.defaultMode);
    Assert.isFalse("explorerMode" in adapter);
    Assert.areEqual("Codex runs the commands your Codex rules allow outside its read-only sandbox, and TeamRun can't turn those rules off for one chat, so an explorer there could change files.", adapter.explorerUnavailable);
    Assert.isFalse("backgroundSubAgentsNote" in adapter);
    Assert.isFalse("answersPersonByTool" in adapter);
    Assert.isTrue(adapter.takesNotes);
    Assert.areEqual(1_000_000, adapter.promptMaximumBytes);
    Assert.isTrue(adapter.takesTeamRunTools);
    Assert.areEqual("plan", adapter.planMode);
    Assert.areEqual("workspace-write+on-request+user|read-only+on-request+user|workspace-write+on-request+user|danger-full-access+never+user|read-only+on-request+user|workspace-write+on-request+user",
      threads.join("|"));
  }

  @TestMethod
  public async goesBackToDefaultOnceAfterAPlanningTurnEvenWhenTheResumeDoesntReportItsMode(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_PLAN: "unreported" });
    const run = async (requested: RequestedSettings, resume: string | null): Promise<[string | null, string | null]> => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "collaboration", requested, resume), listener, new AbortController().signal);
      const echoed = JsonReader.parse(String(listener.texts[0]));
      return [result.nativeSessionId, Object.isNull(echoed.toJson()["collaboration"] ?? null) ? null : echoed.readObject("collaboration").readString("mode")];
    };

    const [thread, planned] = await run(new RequestedSettings("codex", "gpt-x", "high", null, "full-access", true), null);
    const [, followed] = await run(new RequestedSettings("codex", null, null, null, "full-access"), thread);
    const [, settled] = await run(new RequestedSettings("codex", null, null, null, "full-access"), thread);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify(["plan", "default", null]), JSON.stringify([planned, followed, settled]));
  }

  @TestMethod
  public async plansInCodexsPlanCollaborationModeOnTheThreadsModelThenGoesBackToDefaultOnceAndOnlyOnce(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const run = async (requested: RequestedSettings, resume: string | null): Promise<[string | null, string]> => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "collaboration", requested, resume), listener, new AbortController().signal);
      const echoed = JsonReader.parse(String(listener.texts[0])).toJson();
      return [result.nativeSessionId, `${JSON.stringify(echoed["collaboration"])}@${String(echoed["sandbox"])}+${String(echoed["approvalPolicy"])}`];
    };

    const [thread, planned] = await run(new RequestedSettings("codex", "gpt-x", "high", null, "full-access", true), null);
    const [, followed] = await run(new RequestedSettings("codex", "gpt-x", "high", null, "full-access"), thread);
    const [, settled] = await run(new RequestedSettings("codex", "gpt-x", "high", null, "full-access"), thread);
    const collaborationOf = (echoed: string): string => echoed.replace(/@.*$/su, "");
    const [, chosen] = await run(new RequestedSettings("codex", null, null, null, "plan"), null);
    const [, plain] = await run(new RequestedSettings("codex", null, null, null, "auto"), null);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([
      "{\"mode\":\"plan\",\"settings\":{\"model\":\"gpt-x\",\"reasoning_effort\":\"high\",\"developer_instructions\":null}}@read-only+on-request",
      "{\"mode\":\"default\",\"settings\":{\"model\":\"gpt-x\",\"reasoning_effort\":\"high\",\"developer_instructions\":null}}",
      "null",
      "{\"mode\":\"plan\",\"settings\":{\"model\":\"gpt-5.6-sol\",\"reasoning_effort\":null,\"developer_instructions\":null}}@read-only+on-request",
      "null@workspace-write+on-request"
    ]), JSON.stringify([planned, collaborationOf(followed), collaborationOf(settled), chosen, plain]));
  }

  @TestMethod
  public async runsAndNamesTheModelAndEffortChosenNowOnAKeptThreadAlsoInAndAfterAPlan(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const seen: string[] = [];
    let threadId: string | null = null;
    try {
      for (const [model, effort, plans] of [["gpt-astra", "xhigh", true], ["gpt-5.6-sol", "low", true], ["gpt-astra", "medium", false], ["gpt-5.6-sol", "high", false],
        ["gpt-5.6-sol", "high", false]] as const) {
        const listener = new RecordingTurnListener();
        const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "collaboration", new RequestedSettings("codex", model, effort, null, null, plans), threadId),
          listener, new AbortController().signal);
        threadId = result.nativeSessionId;
        const active = JsonReader.parse(listener.texts.join("")).readObject("active");
        seen.push([active.readString("model"), active.readString("reasoningEffort"), result.observed.model, result.observed.effort].map(String).join("/"));
      }
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual("gpt-astra/xhigh/gpt-astra/xhigh|gpt-5.6-sol/low/gpt-5.6-sol/low|gpt-astra/medium/gpt-astra/medium|gpt-5.6-sol/high/gpt-5.6-sol/high|gpt-5.6-sol/high/gpt-5.6-sol/high",
      seen.join("|"));
  }

  @TestMethod
  public async runsAKeptThreadAtTheSpeedChosenNowAndSaysOnlyThatItServesThatOne(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: JSON.stringify({ data: [{ model: "gpt-x", hidden: false, displayName: "X",
      description: "Fixture", isDefault: true, serviceTiers: [{ id: "priority", name: "Fast", description: "" }] }], nextCursor: null }) });
    const seen: string[] = [];
    let threadId: string | null = null;
    try {
      for (const speed of ["priority", Resources.codexStandardTier, Resources.codexStandardTier, "priority", null, null]) {
        const listener = new RecordingTurnListener();
        const result = await adapter.runTurn(host.createRequest("collaboration", null, threadId, null, null, speed), listener, new AbortController().signal);
        threadId = result.nativeSessionId;
        const echoed = JsonReader.parse(listener.texts.join(""));
        seen.push([JSON.stringify(echoed.toJson()["turnSettings"]), echoed.readObject("active").readString("serviceTier"), result.observed.speed,
          result.observed.speedUnavailable].map(String).join("/"));
      }
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(["{}/priority/priority/null", "{\"serviceTier\":null}/default/standard/null", "{}/default/standard/null", "{\"serviceTier\":\"priority\"}/priority/priority/null",
      "{\"serviceTier\":null}/default/null/null", "{}/default/null/null"].join("|"), seen.join("|"));
  }

  @TestMethod
  @TestData("TEAMRUN_FAKE_CODEX_SERVED_TIER", "flex", "flex/tier_not_served|null/null,flex/tier_not_served|null/null,flex/tier_not_served")
  @TestData("TEAMRUN_FAKE_CODEX_OMITS_TIER", "1", "null/null|null/null|null/null")
  public async namesTheSpeedOfAChangedKeptThreadOnlyOnceCodexConfirmsIt(variable: string, value: string, expected: string): Promise<void> {
    await using host = new CodexTestHost();
    const serviceTiers = [{ id: "priority", name: "Fast", description: "" }];
    const adapter = host.createAdapter({ ...host.environment, [variable]: value, TEAMRUN_FAKE_CODEX_MODELS: JSON.stringify({ data: [
      { model: "gpt-x", hidden: false, displayName: "X", description: "Fixture", isDefault: true, serviceTiers },
      { model: "gpt-y", hidden: false, displayName: "Y", description: "Fixture", isDefault: false, serviceTiers }], nextCursor: null }) });
    const seen: string[] = [];
    let threadId: string | null = null;
    try {
      for (const [model, speed] of [["gpt-x", Resources.codexStandardTier], ["gpt-y", "priority"], ["gpt-x", Resources.codexStandardTier]] as const) {
        const listener = new RecordingTurnListener();
        const result = await adapter.runTurn(host.createRequest("role-payload", null, threadId, model, null, speed), listener, new AbortController().signal);
        threadId = result.nativeSessionId;
        seen.push(listener.observations.map(t => `${String(t.speed)}/${String(t.speedUnavailable)}`).join(","));
        Assert.areEqual(listener.observations.at(-1)?.speed, result.observed.speed);
      }
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(expected, seen.join("|"));
  }

  @TestMethod
  public async readsTheModelsOnceForEachTurnOfAKeptThreadThatGoesBackToTheDefaults(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const lists: number[] = [];
    let threadId: string | null = null;
    try {
      for (const model of ["gpt-astra", null, null]) {
        const listener = new RecordingTurnListener();
        threadId = (await adapter.runTurn(host.createRequest("role-payload", null, threadId, model), listener, new AbortController().signal)).nativeSessionId;
        lists.push(Number(JsonReader.parse(listener.texts.join("")).toJson()["lists"]));
      }
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual("1,2,3", lists.join(","));
  }

  @TestMethod
  public async failsATurnThatCantReadTheDefaultsItGoesBackToAndLetsItsThreadGoLater(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_FAIL_METHOD: "model/list" });
    const provider = host.createProvider();
    const unsubscribed = host.directory.resolve("profile", "unsubscribed");
    const run = (model: string | null, threadId: string | null): Promise<TurnResult> =>
      adapter.runTurn(host.createRequest("complete", provider, threadId, model), new RecordingTurnListener(), new AbortController().signal);
    try {
      const first = await run("gpt-5.6-sol", null);
      const failed = await run(null, first.nativeSessionId);
      const next = await run("gpt-5.6-sol", first.nativeSessionId);
      const kept = existsSync(unsubscribed);
      host.idleTimer.advance(host.timings.idleLimit);
      await Wait.forAsync(() => existsSync(unsubscribed));

      Assert.areEqual(JSON.stringify([TurnOutcome.Failed, false, first.nativeSessionId, true]),
        JSON.stringify([failed.outcome, failed.isSent, failed.nativeSessionId, failed.error?.includes("model/list failed")]),
        CodexAdapterTests.reasonOf(failed));
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, first.nativeSessionId, false]),
        JSON.stringify([next.outcome, next.nativeSessionId, kept]), CodexAdapterTests.reasonOf(next));
      Assert.areEqual(String(first.nativeSessionId), readFileSync(unsubscribed, "utf8"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async goesBackToTheDefaultsWhenTheModelsCanBeReadOnlyAtASecondTry(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels, TEAMRUN_FAKE_CODEX_FAIL_METHOD: "model/list",
      TEAMRUN_FAKE_CODEX_FAIL_ONCE: "1" });
    const provider = host.createProvider();
    const run = (model: string | null, threadId: string | null): Promise<TurnResult> =>
      adapter.runTurn(host.createRequest("role-payload", provider, threadId, model), new RecordingTurnListener(), new AbortController().signal);
    try {
      const first = await run("gpt-astra", null);
      writeFileSync(host.directory.resolve("profile", "fail-next"), "");
      const next = await run(null, first.nativeSessionId);

      Assert.isTrue(existsSync(host.directory.resolve("profile", "failed-once")));
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, first.nativeSessionId, "gpt-5.6-sol", "low"]),
        JSON.stringify([next.outcome, next.nativeSessionId, next.observed.model, next.observed.effort]), CodexAdapterTests.reasonOf(next));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(null, "priority", null)
  @TestData("priority", Resources.codexStandardTier, "priority")
  public async goesBackToTheModelsOwnSpeedWhenTheModelsCanBeReadOnlyAtASecondTry(own: string | null, chosen: string, sent: string | null): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_FAIL_METHOD: "model/list", TEAMRUN_FAKE_CODEX_FAIL_ONCE: "1",
      TEAMRUN_FAKE_CODEX_MODELS: JSON.stringify({ data: [{ model: "gpt-x", hidden: false, displayName: "X", description: "Fixture", isDefault: true, defaultServiceTier: own,
        serviceTiers: [{ id: "priority", name: "Fast", description: "" }] }], nextCursor: null }) });
    const provider = host.createProvider();
    const listener = new RecordingTurnListener();
    const run = (speed: string | null, threadId: string | null, target: RecordingTurnListener): Promise<TurnResult> =>
      adapter.runTurn(host.createRequest("collaboration", provider, threadId, "gpt-x", null, speed), target, new AbortController().signal);
    try {
      const first = await run(chosen, null, new RecordingTurnListener());
      writeFileSync(host.directory.resolve("profile", "fail-next"), String.empty);
      const next = await run(null, first.nativeSessionId, listener);

      Assert.isTrue(existsSync(host.directory.resolve("profile", "failed-once")));
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, first.nativeSessionId, { serviceTier: sent }]),
        JSON.stringify([next.outcome, next.nativeSessionId, JsonReader.parse(listener.texts.join("")).toJson()["turnSettings"]]),
        CodexAdapterTests.reasonOf(next));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(null, TurnOutcome.Completed, "{}")
  @TestData("priority", TurnOutcome.Failed, null)
  public async needsTheModelsForASpeedLeftOutOnlyAfterAChosenOne(chosen: string | null, outcome: TurnOutcome, sent: string | null): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_FAIL_METHOD: "model/list", TEAMRUN_FAKE_CODEX_FAIL_ONCE: "1", TEAMRUN_FAKE_CODEX_FAIL_TWICE: "1",
      TEAMRUN_FAKE_CODEX_MODELS: JSON.stringify({ data: [{ model: "gpt-x", hidden: false, displayName: "X", description: "Fixture", isDefault: true, defaultServiceTier: "priority",
        serviceTiers: [{ id: "priority", name: "Fast", description: "" }] }], nextCursor: null }) });
    const provider = host.createProvider();
    const listener = new RecordingTurnListener();
    const run = (speed: string | null, threadId: string | null, target: RecordingTurnListener): Promise<TurnResult> =>
      adapter.runTurn(host.createRequest("collaboration", provider, threadId, "gpt-x", null, speed), target, new AbortController().signal);
    try {
      const first = await run(chosen, null, new RecordingTurnListener());
      writeFileSync(host.directory.resolve("profile", "fail-next"), String.empty);
      const next = await run(null, first.nativeSessionId, listener);
      const echoed = listener.texts.length === 0 ? null : JSON.stringify(JsonReader.parse(listener.texts.join("")).toJson()["turnSettings"]);

      Assert.isTrue(existsSync(host.directory.resolve("profile", "failed-once")));
      Assert.areEqual(JSON.stringify([outcome, first.nativeSessionId, sent]),
        JSON.stringify([next.outcome, next.nativeSessionId, echoed]), CodexAdapterTests.reasonOf(next));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async sendsTheSettingsAgainAfterAStartWithoutAnAnswer(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const background = new RecordingTurnListener();
    const run = (prompt: string, model: string | null, mode: string, threadId: string | null, listener: RecordingTurnListener): Promise<TurnResult> =>
      adapter.runTurn(host.createRequest(prompt, host.createProvider(), threadId, model, null, null, mode), listener, new AbortController().signal);
    try {
      const held = await run("background", null, "auto", null, background);
      await host.programs.untilAsync(() => background.taskStarts.length === 1, "The listener did not see a task start.");
      const starting = run("unansweredStart", "gpt-astra", "full-access", held.nativeSessionId, new RecordingTurnListener());
      await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "start-unanswered")), starting);
      host.timer.release();
      const unanswered = await starting;
      const [listener, last] = [new RecordingTurnListener(), new RecordingTurnListener()];
      const next = await run("collaboration", null, "auto", held.nativeSessionId, listener);
      await run("collaboration", null, "auto", held.nativeSessionId, last);
      await background.taskStarts[0]?.stop();

      const [echoed, settled] = [listener, last].map(t => JsonReader.parse(t.texts.join("")));
      Assert.areEqual(TurnOutcome.Failed, unanswered.outcome, CodexAdapterTests.reasonOf(unanswered));
      Assert.areEqual(JSON.stringify([["on-request", "user", { type: "workspaceWrite", writableRoots: [], networkAccess: false,
        excludeTmpdirEnvVar: false, excludeSlashTmp: false }],
        { model: "gpt-5.6-sol", effort: "low", serviceTier: null, cwd: host.directory.path }]), JSON.stringify([echoed?.toJson()["turnPolicy"], echoed?.toJson()["turnSettings"]]));
      Assert.areEqual("gpt-5.6-sol/low", `${String(next.observed.model)}/${String(next.observed.effort)}`);
      Assert.areEqual(JSON.stringify([[null, null, null], {}]), JSON.stringify([settled?.toJson()["turnPolicy"], settled?.toJson()["turnSettings"]]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async failsAPlanTurnVisiblyWhenCodexRefusesItsPlanCollaborationModeAndStillRunsOtherTurns(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_PLAN: "refuse" });
    const run = (requested: RequestedSettings): Promise<TurnResult> =>
      adapter.runTurn(new TurnRequest(null, host.directory.path, "collaboration", requested, null), new RecordingTurnListener(), new AbortController().signal);

    const refused = await run(new RequestedSettings("codex", null, null, null, "auto", true));
    const plain = await run(new RequestedSettings("codex", null, null, null, "auto"));
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, TurnOutcome.Completed]),
      JSON.stringify([refused.outcome, plain.outcome]), CodexAdapterTests.reasonOf(refused, plain));
    Assert.isTrue(refused.error?.includes("turn/start.collaborationMode requires experimentalApi capability") === true, refused.error ?? "");
  }

  @TestMethod
  public async letsAWorkspaceWriteThreadWriteInTheChatsScratchAndExtraFoldersAndGivesAReadOnlyOrFullAccessThreadNoWritableRoot(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const scratch = join(host.directory.path, "scratch", "c1");
    const api = join(host.directory.path, "api");
    const settings: unknown[] = [];
    try {
      for (const mode of ["auto", "read-only", "full-access"]) {
        const listener = new RecordingTurnListener();
        await adapter.runTurn(new TurnRequest(null, host.directory.path, "echo", new RequestedSettings("codex", null, null, null, mode), null, [], null, null, {}, false,
          null, [], null, undefined, SharedMcpValues.none, null, false, null, false, scratch, [api]), listener, new AbortController().signal);
        const echoed = JsonReader.parse(String(listener.texts[0])).toJson();
        const config = JsonReader.fromValue(JsonReader.fromValue(echoed["thread"] ?? null).toJson()["config"] ?? null).toJson();
        settings.push(config[Resources.codexWorkspaceWriteSetting] ?? null);
      }
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(JSON.stringify([{ writable_roots: [scratch, api] }, null, null]), JSON.stringify(settings));
  }

  @TestMethod
  public async startsThreadsWithTheIsolatedConfigurationAndProfile(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, OPENAI_API_KEY: "secret" });
    const provider = host.createProvider("acc-2", "work-profile");
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("echo", provider, null, "gpt-x", "high"), listener, new AbortController().signal);
    await adapter.shutdown();

    const echoed = JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown>; configRead: Record<string, unknown>; codexHome: string | null; apiKey: string | null };
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("workspace-write", echoed.thread["sandbox"]);
    Assert.areEqual("on-request", echoed.thread["approvalPolicy"]);
    Assert.areEqual(host.directory.path, echoed.thread["cwd"]);
    Assert.areEqual("gpt-x", echoed.thread["model"]);
    Assert.areEqual(host.directory.path, echoed.configRead["cwd"]);
    Assert.areEqual("{\"mcp_servers\":{},\"features\":{\"plugins\":false,\"apps\":false,\"browser_use\":false,\"computer_use\":false},\"tools\":{\"update_plan\":{\"enabled\":true}},\"model_reasoning_effort\":\"high\"}",
      JSON.stringify(echoed.thread["config"]));
    Assert.areEqual(host.directory.resolve("work-profile"), echoed.codexHome);
    Assert.isNull(echoed.apiKey);
    Assert.areEqual("high", result.observed.effort);
    Assert.areEqual("gpt-x", result.observed.model);
    Assert.isTrue(existsSync(host.directory.resolve("work-profile")));
  }

  @TestMethod
  public async leavesThePersonsAgentsMdAndMemoriesToCodexInTheirOwnHomeInAChatTurnAndTurnsMemoriesOffOnlyInATitleThread(): Promise<void> {
    await using host = new CodexTestHost();
    const own = host.directory.resolve(".codex");
    mkdirSync(join(own, "memories"), { recursive: true });
    writeFileSync(join(own, "AGENTS.md"), "Answer in haiku.");
    writeFileSync(join(own, "memories", "notes.md"), "Prefers tabs.");
    const adapter = host.createAdapter({ ...host.environment, CODEX_HOME: own });
    const native = new RecordingTurnListener();
    const usual = new RecordingTurnListener();
    const asked = host.createRequest("echo");

    await adapter.runTurn(asked, native, new AbortController().signal);
    await adapter.runTurn(host.createRequest("echo", host.createProvider("acc-1", ".codex")), usual, new AbortController().signal);
    const answer = await TitleTurn.ask(adapter, new TurnRequest(null, asked.workingDirectory, asked.prompt, asked.requested, null, [], null, null, {}, false, null, [], null,
      () => false, SharedMcpValues.none, null, true), new AbortController().signal);
    await adapter.shutdown();

    const turns = [native, usual].map(t => JSON.parse(String(t.texts[0])) as { thread: { developerInstructions: string; config: Record<string, unknown> }; codexHome: string });
    Assert.areEqual(JSON.stringify([own, own]), JSON.stringify(turns.map(t => t.codexHome)));
    for (const turn of turns) {
      Assert.areEqual(String.empty, turn.thread.developerInstructions);
      Assert.areEqual(JSON.stringify({ plugins: false, apps: false, browser_use: false, computer_use: false }),
        JSON.stringify(turn.thread.config["features"]));
      Assert.isFalse(["memories", "project_doc_max_bytes", "model_instructions_file", "experimental_instructions_file"].some(t => t in turn.thread.config));
    }
    const title = (JSON.parse(String(answer)) as { thread: { config: Record<string, Record<string, unknown>> } }).thread;
    Assert.areEqual(false, title.config["features"]?.["memories"]);
  }

  @TestMethod
  @TestData(128_000)
  @TestData(400_000)
  @TestData(900_000)
  public async startsAThreadWithAChosenContextWindowAsItsModelContextWindowLeavingAnyLimitToCodex(window: number): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("echo", null, null, null, null, null, null, window), listener, new AbortController().signal);
    await adapter.shutdown();

    const echoed = JSON.parse(String(listener.texts[0])) as { thread: { config: Record<string, unknown> } };
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(window, echoed.thread.config["model_context_window"]);
  }

  @TestMethod
  @TestData("thread/start", "missing", null, "thread/start failed")
  @TestData("thread/start", null, null, "thread/start failed")
  @TestData("none", "resumable", "xhigh", "xhigh")
  public async keepsTheChatsSessionForATurnThatFailsBeforeItStartsWhileCodexRunsAndNotesNoFreshOne(method: string, resume: string | null, effort: string | null,
    reason: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_FAIL_METHOD: method, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("echo", null, resume, null, effort), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, resume, false, true, 0, 0]),
      JSON.stringify([result.outcome, result.nativeSessionId, result.isSent, result.error?.includes(reason), listener.starts.length, listener.details.length]),
      CodexAdapterTests.reasonOf(result));
  }

  @TestMethod
  public async endsATurnWhoseWindowCodexRefusesWithCodexsOwnError(): Promise<void> {
    await using host = new CodexTestHost();
    const refusal = "model_context_window 9000000 is above the model's 872000";
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_FAIL_METHOD: "thread/start", TEAMRUN_FAKE_CODEX_FAIL_TEXT: refusal });

    const result = await adapter.runTurn(host.createRequest("echo", null, null, null, null, null, null, 9_000_000), new RecordingTurnListener(),
      new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.isTrue(String(result.error).includes(refusal), String(result.error));
  }

  @TestMethod
  public async setsNoBoundsSinceModelListNamesNoWindowAndOffersTheModelsOwnWindowOnceAThreadWithoutAChosenOneReportsIt(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_WINDOW: "258400" });
    const windowsOf = async (): Promise<string> =>
      JSON.stringify((await adapter.listModels(null)).models.find(t => t.id === "gpt-5.6-sol")?.contextWindows?.toJson() ?? null);

    const before = await windowsOf();
    const chosen = await adapter.runTurn(host.createRequest("window", null, null, null, null, null, null, 128_000), new RecordingTurnListener(), new AbortController().signal);
    const afterChosen = await windowsOf();
    const own = await adapter.runTurn(host.createRequest("window"), new RecordingTurnListener(), new AbortController().signal);
    const afterOwn = await windowsOf();
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, chosen.outcome, CodexAdapterTests.reasonOf(chosen));
    Assert.areEqual(TurnOutcome.Completed, own.outcome, CodexAdapterTests.reasonOf(own));
    Assert.areEqual(JSON.stringify({ presets: [128_000, 256_000, 500_000], minimum: 64_000, maximum: null, reported: false }), before);
    Assert.areEqual(before, afterChosen);
    Assert.areEqual(JSON.stringify({ presets: [128_000, 256_000, 272_000, 500_000], minimum: 64_000, maximum: null, reported: false }), afterOwn);
  }

  @TestMethod
  @TestData(60_800, "[64000,128000,256000,500000]")
  @TestData(475_000, "[128000,256000,500000]")
  @TestData(60_000, "[128000,256000,500000]")
  public async readsTheModelsOwnWindowAsTheReportedOneOver95PercentAsTheCaptureOnIssue1390Showed(reported: number, expected: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_WINDOW: String(reported) });

    await adapter.runTurn(host.createRequest("window"), new RecordingTurnListener(), new AbortController().signal);
    const windows = (await adapter.listModels(null)).models.find(t => t.id === "gpt-5.6-sol")?.contextWindows?.presets ?? null;
    await adapter.shutdown();

    Assert.areEqual(0.95, Resources.codexUsableWindowShare);
    Assert.areEqual(expected, JSON.stringify(windows));
  }

  @TestMethod
  public async readsNoModelWindowFromAResumedThreadWhichMayKeepASizeChosenEarlier(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_WINDOW: "121600" });

    const resumed = await adapter.runTurn(host.createRequest("window", null, "resumable"), new RecordingTurnListener(), new AbortController().signal);
    const windows = (await adapter.listModels(null)).models.find(t => t.id === "gpt-5.6-sol")?.contextWindows?.toJson() ?? null;
    await adapter.shutdown();

    Assert.areEqual("resumable", resumed.nativeSessionId);
    Assert.areEqual(JSON.stringify({ presets: [128_000, 256_000, 500_000], minimum: 64_000, maximum: null, reported: false }), JSON.stringify(windows));
  }

  @TestMethod
  public async startsANewThreadForATurnThatResumesNothingAfterAResetWhileTheOldThreadIsIdleOrStillRunning(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const held = new RecordingTurnListener();
    const controller = new AbortController();
    const resumedOf = (listener: RecordingTurnListener): string => {
      const echoed = JsonReader.parse(String(listener.texts[0]));
      return (echoed.hasField("resume") ? echoed.readNullableString("resume") : null) ?? "none";
    };

    try {
      const old = await adapter.runTurn(host.createRequest("echo"), new RecordingTurnListener(), new AbortController().signal);
      const afterIdle = new RecordingTurnListener();
      const fresh = await adapter.runTurn(host.createRequest("echo"), afterIdle, new AbortController().signal);
      const running = adapter.runTurn(host.createRequest("hold"), held, controller.signal);
      await Wait.untilOrSettled(() => held.details.length === 1, running);
      const duringTurn = new RecordingTurnListener();
      const reset = await adapter.runTurn(host.createRequest("echo"), duringTurn, new AbortController().signal);
      controller.abort();
      const stopped = await running;

      Assert.areEqual(4, new Set([old.nativeSessionId, fresh.nativeSessionId, stopped.nativeSessionId, reset.nativeSessionId]).size);
      Assert.areEqual("none none", `${resumedOf(afterIdle)} ${resumedOf(duringTurn)}`);
      Assert.areEqual(TurnOutcome.Completed, reset.outcome, CodexAdapterTests.reasonOf(reset));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsANewThreadForATurnThatResumesNothingAfterAResetWhileAnotherTurnsThreadIsStillStarting(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_THREAD_START: "hold" });
    const provider = host.createProvider();
    const startingListener = new RecordingTurnListener();
    const resetListener = new RecordingTurnListener();
    const resumeOf = (listener: RecordingTurnListener): string =>
      String(JSON.stringify(JsonReader.parse(String(listener.texts.find(t => t.startsWith("{\"thread\"")))).toJson()["resume"]));

    try {
      const starting = adapter.runTurn(host.createRequest("echo", provider), startingListener, new AbortController().signal);
      await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "thread-start")), starting);
      const reset = await adapter.runTurn(host.createRequest("echo", provider), resetListener, new AbortController().signal);
      const startsBeforeRelease = startingListener.starts.length;
      writeFileSync(host.directory.resolve("profile", "thread-start-release"), "");
      const ended = await starting;

      Assert.areEqual(0, startsBeforeRelease);
      Assert.areEqual(`${TurnOutcome.Completed} ${TurnOutcome.Completed}`, [reset, ended].map(t => t.outcome).join(" "),
        CodexAdapterTests.reasonOf(reset, ended));
      Assert.areEqual("thread-1 thread-2", [reset, ended].map(t => t.nativeSessionId).join(" "));
      Assert.areEqual("thread-1:false thread-2:false", [resetListener, startingListener]
        .map(t => `${String(t.starts[0]?.nativeSessionId)}:${String(t.starts[0]?.resumedNativeSession)}`).join(" "));
      Assert.areEqual("null null", `${resumeOf(resetListener)} ${resumeOf(startingListener)}`);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async resumesAThreadWithANewlyChosenContextWindowAsItsModelContextWindow(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    const started = await adapter.runTurn(host.createRequest("echo", null, null, null, null, null, null, 128_000), new RecordingTurnListener(), new AbortController().signal);
    const resumed = await adapter.runTurn(host.createRequest("echo", null, started.nativeSessionId, null, null, null, null, 256_000), listener,
      new AbortController().signal);
    await adapter.shutdown();

    const echoed = JSON.parse(String(listener.texts[0])) as { resume: { threadId: string; config: Record<string, unknown> } };
    Assert.areEqual(started.nativeSessionId, echoed.resume.threadId);
    Assert.areEqual(started.nativeSessionId, resumed.nativeSessionId);
    Assert.areEqual(256_000, echoed.resume.config["model_context_window"]);
  }

  @TestMethod
  public async sendsAChosenServiceTierOnlyForAListedModelThatListsIt(): Promise<void> {
    await using host = new CodexTestHost();
    const models = { data: [{ model: "gpt-tiered", hidden: false, displayName: "Tiered", description: "Fixture", isDefault: true,
      serviceTiers: [{ id: "priority", name: "Fast", description: "" }] }, { model: "gpt-plain", hidden: false, displayName: "Plain", description: "Fixture", isDefault: false }],
    nextCursor: null };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: JSON.stringify(models) });
    const tierOf = async (model: string | null): Promise<string> => {
      const listener = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("echo", null, null, model, null, "priority"), listener, new AbortController().signal);
      return String((JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown> }).thread["serviceTier"]);
    };

    try {
      Assert.areEqual("priority,priority,null,null", [await tierOf("gpt-tiered"), await tierOf(null), await tierOf("gpt-plain"), await tierOf("gpt-unlisted")].join(","));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData({ model: "gpt-astra", model_reasoning_effort: "xhigh" }, "gpt-5.6-sol:false:low:xhigh:high,low:Extra high|gpt-astra:true:medium:xhigh:medium,xhigh:Extra high")
  @TestData({ model: "gpt-astra", model_reasoning_effort: "low" }, "gpt-5.6-sol:false:low:low:high,low|gpt-astra:true:medium:low:medium,xhigh:Extra high")
  @TestData({ model: "gpt-astra" }, "gpt-5.6-sol:false:low:null:high,low|gpt-astra:true:medium:null:medium,xhigh:Extra high")
  @TestData({ model_reasoning_effort: "high" }, "gpt-5.6-sol:true:low:high:high,low|gpt-astra:false:medium:high:medium,xhigh:Extra high")
  @TestData({ model: "gpt-custom" }, "gpt-5.6-sol:false:low:null:high,low|gpt-astra:false:medium:null:medium,xhigh:Extra high|gpt-custom:true:null:null:null")
  @TestData({ model: "gpt-custom", model_reasoning_effort: "xhigh" }, "gpt-5.6-sol:false:low:xhigh:high,low:Extra high|gpt-astra:false:medium:xhigh:medium,xhigh:Extra high|gpt-custom:true:null:xhigh:null:Extra high")
  @TestData({ model: "gpt-hidden" }, "gpt-5.6-sol:false:low:null:high,low|gpt-astra:false:medium:null:medium,xhigh:Extra high|gpt-hidden:true:null:null:null")
  @TestData({ model: "  ", model_reasoning_effort: "  " }, "gpt-5.6-sol:true:low:null:high,low|gpt-astra:false:medium:null:medium,xhigh:Extra high")
  @TestData({ model: 5 }, "gpt-5.6-sol:true:low:null:high,low|gpt-astra:false:medium:null:medium,xhigh:Extra high")
  @TestData({}, "gpt-5.6-sol:true:low:null:high,low|gpt-astra:false:medium:null:medium,xhigh:Extra high")
  public async listsTheModelCodexsConfigNamesAsTheDefaultAndItsEffortAsConfiguredBesideEachModelsOwnLevelsAndDefault(config: object, expected: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify(config), TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });

    const list = await adapter.listModels(null);
    await adapter.shutdown();

    Assert.areEqual(expected, list.models.map(t => [t.id, t.isDefault, t.defaultEffort, t.configuredEffort, t.effortLevels?.join(",") ?? null, ...Object.values(t.effortNames)].map(String).join(":")).join("|"));
  }

  @TestMethod
  public async keepsAListedModelsOtherDetailsAndNamesAnUnlistedOneByItsIdWhenCodexsConfigMakesItTheDefault(): Promise<void> {
    await using host = new CodexTestHost();
    const environment = { ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels };
    const listed = host.createAdapter({ ...environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-astra" }) });
    const unlisted = host.createAdapter({ ...environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-custom" }) });

    const [models, others] = [(await listed.listModels(null)).models, (await unlisted.listModels(null)).models];
    await Promise.all([listed.shutdown(), unlisted.shutdown()]);

    const astra = models.find(t => t.id === "gpt-astra");
    const sol = models.find(t => t.id === "gpt-5.6-sol");
    Assert.areEqual("Astra/Fixture/priority/priority/true", [astra?.displayName, astra?.description, astra?.speeds[1]?.id, astra?.defaultSpeed, astra?.supportsImages].map(String).join("/"));
    Assert.areEqual("Sol/Fixture", [sol?.displayName, sol?.description].map(String).join("/"));
    Assert.areEqual("gpt-custom", others.find(t => t.isDefault)?.displayName);
  }

  @TestMethod
  public async listsTheListedDefaultWhenCodexsConfigCantBeRead(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MCP_SERVERS: "fail", TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });

    const list = await adapter.listModels(null);
    await adapter.shutdown();

    Assert.areEqual("gpt-5.6-sol:low", list.models.filter(t => t.isDefault).map(t => `${t.id}:${String(t.defaultEffort)}`).join(","));
    Assert.areEqual(2, list.models.length);
    Assert.isTrue(list.partial);
  }

  @TestMethod
  public async marksAListFullWhenCodexsConfigIsRead(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();

    const list = await adapter.listModels(null);
    await adapter.shutdown();

    Assert.isFalse(list.partial);
  }

  @TestMethod
  public async refusesAModelEffortOrSpeedItsModelListDoesNotOfferWithTheOnesItDoes(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const label = host.createProvider().label;
    try {
      const list = await adapter.listModels(null);

      Assert.areEqual([
        "null",
        "null",
        "Work doesn't offer the model gpt-5.6-mini; it offers gpt-5.6-sol, gpt-astra.",
        "Sol doesn't offer the effort medium; it offers high, low.",
        "Astra doesn't offer the effort low; it offers medium, xhigh.",
        "Astra doesn't offer the speed flex; it offers standard, priority.",
        "Sol has no speeds, so not priority."
      ].join("|"), [
        OfferedSettingsCase.refusalOf(label, list, null, new ChatMemberSettings("gpt-astra", "xhigh", "priority")),
        OfferedSettingsCase.refusalOf(label, list, "gpt-astra", new ChatMemberSettings("gpt-5.6-sol", "high")),
        OfferedSettingsCase.refusalOf(label, list, null, new ChatMemberSettings("gpt-5.6-mini", null)),
        OfferedSettingsCase.refusalOf(label, list, null, new ChatMemberSettings(null, "medium")),
        OfferedSettingsCase.refusalOf(label, list, "gpt-astra", new ChatMemberSettings(null, "low")),
        OfferedSettingsCase.refusalOf(label, list, null, new ChatMemberSettings("gpt-astra", null, "flex")),
        OfferedSettingsCase.refusalOf(label, list, null, new ChatMemberSettings(null, null, "priority"))
      ].join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async listsWhatAFoldersOwnCodexConfigNamesForThatFolderAndThePersonsOwnForNoFolder(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-5.6-sol" }),
      TEAMRUN_FAKE_CODEX_PROJECT_CONFIG: JSON.stringify({ model: "gpt-astra" }), TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });

    const inFolder = await adapter.listModels(null, false, host.directory.path);
    const noFolder = await adapter.listModels(null);
    await adapter.shutdown();

    Assert.areEqual("gpt-astra", inFolder.models.find(t => t.isDefault)?.id);
    Assert.areEqual("gpt-5.6-sol", noFolder.models.find(t => t.isDefault)?.id);
  }

  @TestMethod
  @TestData(null)
  @TestData("gpt-astra")
  public async runsTheLevelCodexsConfigSetsWhenItIsSentThoughTheModelDoesNotListIt(model: string | null): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-astra", model_reasoning_effort: "high" }),
      TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });

    const result = await adapter.runTurn(host.createRequest("echo", null, null, model, "high"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("gpt-astra", result.observed.model);
    Assert.areEqual("high", result.observed.effort);
  }

  @TestMethod
  public async listsAndNamesCodexsConfiguredEffortForANamedModelWithNoEffort(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-5.6-sol", model_reasoning_effort: "xhigh" }),
      TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });

    const list = await adapter.listModels(null);
    const result = await adapter.runTurn(host.createRequest("echo", null, null, "gpt-astra"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(result.observed.effort, list.models.find(t => t.id === "gpt-astra")?.configuredEffort);
    Assert.areEqual("gpt-astra/xhigh", `${String(result.observed.model)}/${String(result.observed.effort)}`);
  }

  @TestMethod
  public async leavesAResumedThreadWithNothingChosenOnWhatCodexStoredWithItAndNamesThat(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-astra", model_reasoning_effort: "xhigh" }),
      TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("echo", null, "resumable"), listener, new AbortController().signal);
    await adapter.shutdown();

    const resume = (JSON.parse(String(listener.texts[0])) as { resume: Record<string, unknown> }).resume;
    Assert.isNull(resume["model"]);
    Assert.isFalse("model_reasoning_effort" in (resume["config"] as object));
    Assert.isFalse("serviceTier" in resume);
    Assert.areEqual("gpt-5.6-sol/null", `${String(result.observed.model)}/${String(result.observed.effort)}`);
  }

  @TestMethod
  public async runsAResumedThreadOnCodexsConfiguredModelWhenOnlyAnEffortIsChosenAndNamesThat(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-astra" }), TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const first = await adapter.runTurn(host.createRequest("complete", null, null, "gpt-5.6-sol", "high"), new RecordingTurnListener(), new AbortController().signal);
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("echo", null, first.nativeSessionId, null, "xhigh"), listener, new AbortController().signal);
    await adapter.shutdown();

    const resume = (JSON.parse(String(listener.texts[0])) as { resume: Record<string, unknown> }).resume;
    Assert.areEqual("priority", resume["serviceTier"]);
    Assert.areEqual("gpt-astra/xhigh", `${String(result.observed.model)}/${String(result.observed.effort)}`);
  }

  @TestMethod
  public async letsAnEffortThroughForAModelOnlyCodexsConfigNamesThoughItsOwnLevelIsAnother(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-custom", model_reasoning_effort: "low" }),
      TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });

    const result = await adapter.runTurn(host.createRequest("echo", null, null, null, "xhigh"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual("gpt-custom/xhigh", `${String(result.observed.model)}/${String(result.observed.effort)}`);
  }

  @TestMethod
  public async leavesATurnWithNoModelToCodexsConfigAndNamesWhatCodexReports(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-astra", model_reasoning_effort: "xhigh" }),
      TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("echo"), listener, new AbortController().signal);
    await adapter.shutdown();

    const echoed = JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown> };
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.isNull(echoed.thread["model"]);
    Assert.isFalse("model_reasoning_effort" in (echoed.thread["config"] as object));
    Assert.areEqual("gpt-astra", result.observed.model);
    Assert.areEqual("xhigh", result.observed.effort);
  }

  @TestMethod
  public async runsANamedModelAndEffortOverCodexsConfigAndNamesThem(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-astra", model_reasoning_effort: "xhigh" }),
      TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("echo", null, null, "gpt-5.6-sol", "high"), listener, new AbortController().signal);
    await adapter.shutdown();

    const echoed = JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown> };
    Assert.areEqual("gpt-5.6-sol", echoed.thread["model"]);
    Assert.areEqual("high", (echoed.thread["config"] as Record<string, unknown>)["model_reasoning_effort"]);
    Assert.areEqual("gpt-5.6-sol", result.observed.model);
    Assert.areEqual("high", result.observed.effort);
  }

  @TestMethod
  public async checksATurnsEffortAndTierAgainstTheModelCodexsConfigNames(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-astra" }), TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const listener = new RecordingTurnListener();

    const fits = await adapter.runTurn(host.createRequest("echo", null, null, null, "xhigh"), listener, new AbortController().signal);
    const refused = await adapter.runTurn(host.createRequest("echo", null, null, null, "low"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    const echoed = JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown> };
    Assert.areEqual(TurnOutcome.Completed, fits.outcome, CodexAdapterTests.reasonOf(fits));
    Assert.isNull(echoed.thread["model"]);
    Assert.areEqual("priority", echoed.thread["serviceTier"]);
    Assert.areEqual(Resources.formatUnknownEffort("low", "Astra"), refused.error);
  }

  @TestMethod
  public async runsATurnOnAModelCodexDoesntListWhenCodexsConfigNamesIt(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_CONFIG: JSON.stringify({ model: "gpt-custom" }), TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("echo", null, null, null, "xhigh"), listener, new AbortController().signal);
    await adapter.shutdown();

    const echoed = JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown> };
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.isNull(echoed.thread["serviceTier"]);
    Assert.areEqual("gpt-custom", result.observed.model);
    Assert.areEqual("xhigh", result.observed.effort);
  }

  @TestMethod
  public async startsAThreadWithNoTierChosenAtTheModelsDefaultTierAsTheWindowShowsItAndAtStandardWhenThatIsChosen(): Promise<void> {
    await using host = new CodexTestHost();
    const models = { data: [{ model: "gpt-fast", hidden: false, displayName: "Fast first", description: "Fixture", isDefault: true, defaultServiceTier: "priority",
      serviceTiers: [{ id: "priority", name: "Fast", description: "" }] }, { model: "gpt-tiered", hidden: false, displayName: "Tiered", description: "Fixture", isDefault: false,
      serviceTiers: [{ id: "priority", name: "Fast", description: "" }] }], nextCursor: null };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: JSON.stringify(models) });
    const tierOf = async (model: string | null, speed: string | null): Promise<string> => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(host.createRequest("echo", null, null, model, null, speed), listener, new AbortController().signal);
      const thread = (JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown> }).thread;
      return `${String(thread["serviceTier"])}/${String(result.observed.speed)}/${String(result.observed.speedUnavailable)}`;
    };

    try {
      const shown = (await adapter.listModels(null)).models.map(t => String(t.defaultSpeed)).join(",");
      Assert.areEqual("priority,standard", shown);
      Assert.areEqual("priority/priority/null,priority/priority/null,null/standard/null", [await tierOf(null, null), await tierOf("gpt-fast", null),
        await tierOf("gpt-tiered", null)].join(","));
      Assert.areEqual("null/standard/null,priority/priority/null", [await tierOf("gpt-fast", Resources.codexStandardTier), await tierOf(null, "flex")].join(","));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsAThreadAtTheChosenServiceTierOrExplicitlyAtTheStandardOneAndReportsTheTierItServesAndWhenItIsAnother(): Promise<void> {
    await using host = new CodexTestHost();
    const models = JSON.stringify({ data: [{ model: "gpt-x", hidden: false, displayName: "X", description: "Fixture", isDefault: true,
      serviceTiers: [{ id: "priority", name: "Fast", description: "" }] }], nextCursor: null });
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: models });
    const tierOf = async (speed: string | null): Promise<string> => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(host.createRequest("echo", null, null, "gpt-x", null, speed), listener, new AbortController().signal);
      const thread = (JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown> }).thread;
      return `${String(thread["serviceTier"])}/${String(result.observed.speed)}/${String(result.observed.speedUnavailable)}`;
    };
    const flex = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: models, TEAMRUN_FAKE_CODEX_SERVED_TIER: "flex" });
    const silent = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: models, TEAMRUN_FAKE_CODEX_OMITS_TIER: "1" });
    const servedBy = async (served: CodexAdapter, speed: string): Promise<string> => {
      const result = await served.runTurn(host.createRequest("echo", null, null, "gpt-x", null, speed), new RecordingTurnListener(), new AbortController().signal);
      return `${String(result.observed.speed)}/${String(result.observed.speedUnavailable)}`;
    };

    try {
      Assert.areEqual("priority/priority/null", await tierOf("priority"));
      Assert.areEqual("null/standard/null", await tierOf(null));
      Assert.areEqual(`flex/${Resources.codexTierNotServedReason}`, await servedBy(flex, "priority"));
      Assert.areEqual("null/null,null/null", [await servedBy(silent, "priority"), await servedBy(silent, Resources.codexStandardTier)].join(","));
    }
    finally {
      await adapter.shutdown();
      await flex.shutdown();
      await silent.shutdown();
    }
  }

  @TestMethod
  public async servesTeamRunsEndpointInEveryThreadInPlaceOfAServerOfItsNameAndRunsItsApprovedToolsWithoutCodexAsking(): Promise<void> {
    await using host = new CodexTestHost();
    const servers = { node_repl: { command: "node_repl" }, teamrun: { command: "someone-elses" } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MCP_SERVERS: JSON.stringify(servers) });
    const endpoint = new RecordingMcpEndpoint();
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) },
      ["teamrun_delete_chat", "teamrun_send_message"], endpoint);
    const listeners = [new RecordingTurnListener(), new RecordingTurnListener()];

    for (const [index, resume] of [null, "resumable"].entries()) {
      const request = host.createRequest("echo", null, resume);
      await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, request.resumeNativeSessionId,
        [], null, null, { TEAMRUN_SENDER_TOKEN: "sender" }, false, tools), listeners[index]!, new AbortController().signal);
    }
    await adapter.shutdown();

    Assert.areEqual(2, endpoint.issued.length);
    for (const [index, listener] of listeners.entries()) {
      const token = endpoint.issued[index] ?? String.empty;
      const echoed = JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown> };
      Assert.areEqual(JSON.stringify({
        node_repl: { enabled: false },
        teamrun: {
          url: "http://127.0.0.1:4711/mcp", http_headers: { Authorization: `Bearer ${token}` },
          tool_timeout_sec: 420, tools: { teamrun_delete_chat: { approval_mode: "approve" }, teamrun_send_message: { approval_mode: "approve" } }
        }
      }), JSON.stringify((echoed.thread["config"] as Record<string, unknown>)["mcp_servers"]));
      Assert.areEqual(2, JSON.stringify(echoed.thread).split(token).length);
    }
  }

  @TestMethod
  public async failsATurnWithTeamRunsToolsBeforeCodexStartsWhileTheEndpointIsntServingAndRunsOneWithoutThem(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const unserved = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, []);
    const results: TurnResult[] = [];
    try {
      for (const tools of [unserved, null]) {
        const request = host.createRequest("echo");
        results.push(await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, null, [], null, null,
          {}, false, tools), new RecordingTurnListener(), new AbortController().signal));
      }
    }
    finally { await adapter.shutdown(); }

    const refused = "Codex can't reach TeamRun's tools: TeamRun's tool endpoint isn't serving, and the runtime's log says why. Restart TeamRun to try again.";
    Assert.areEqual(JSON.stringify([[TurnOutcome.Failed, refused, null], [TurnOutcome.Completed, null]]),
      JSON.stringify([[results[0]?.outcome, results[0]?.error, results[0]?.observed.harnessVersion], [results[1]?.outcome, results[1]?.error]]));
  }

  @TestMethod
  public async reachesTeamRunsToolsAtTheEndpointWithEachTurnsOwnTokenAndRevokesItOnceTheTurnReleasesTheThread(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const endpoint = new RecordingMcpEndpoint();
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) },
      ["teamrun_send_message"], endpoint);
    const servers: unknown[] = [];
    const live: boolean[] = [];
    let threadId: string | null = null;
    try {
      for (let index = 0; index < 2; index += 1) {
        const listener = new RecordingTurnListener();
        const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "echo", new RequestedSettings("codex", null, null), threadId,
          [], null, null, {}, false, tools), listener, new AbortController().signal);
        threadId = result.nativeSessionId;
        servers.push(CodexAdapterTests.teamRunServerOf(String(listener.texts[0])).toJson());
        live.push(endpoint.isLive(endpoint.lastIssued));
        host.idleTimer.advance(host.timings.idleLimit);
        await host.programs.untilAsync(() => !endpoint.isLive(endpoint.lastIssued), "The turn's token was not revoked once its thread was released.");
      }
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(2, new Set(endpoint.issued).size);
    Assert.areEqual(JSON.stringify(endpoint.issued.map(token => ({
      url: "http://127.0.0.1:4711/mcp", http_headers: { Authorization: `Bearer ${token}` },
      tool_timeout_sec: 420, tools: { teamrun_send_message: { approval_mode: "approve" } }
    }))), JSON.stringify(servers));
    Assert.areEqual("true,true", live.join(","));
  }

  @TestMethod
  public async reloadsAKeptThreadBeforeATurnWhenTheServedToolsChangedSoCodexListsThemAgain(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const endpoint = new RecordingMcpEndpoint();
    const served = ["browser_navigate", "terminal_run"];
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve(served.map(t => ({ name: t }))), callToolAsync: () => Promise.resolve({}) },
      [], endpoint);
    const archives: string[] = [];
    let threadId: string | null = null;
    try {
      for (const added of [null, "computer_click", null]) {
        if (!Object.isNull(added))
          served.push(added);
        const listener = new RecordingTurnListener();
        const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), threadId,
          [], null, null, {}, false, tools), listener, new AbortController().signal);
        threadId = result.nativeSessionId;
        archives.push(JSON.stringify((JSON.parse(String(listener.details.find(t => t.kind === DetailKind.Text)?.text)) as { archives: unknown }).archives));
      }
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(JSON.stringify(["[]", JSON.stringify([threadId]), JSON.stringify([threadId])]), JSON.stringify(archives));
    Assert.areEqual(2, new Set(endpoint.issued).size);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async stopsTheThreadsCommandAndAgentForAChangedPermissionMode(readOnly: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STORED: "kept" });
    const provider = host.createProvider();
    const first = new RecordingTurnListener();
    const next = new RecordingTurnListener();
    const signal = new AbortController().signal;
    const start = host.createRequest("backgroundWithSubAgent", provider.withOwnMcpServers(!readOnly), "kept", null, null, null, readOnly ? "read-only" : "auto");
    const threadId = (await adapter.runTurn(start, first, signal)).nativeSessionId;
    await host.programs.untilAsync(() => first.taskStarts.length === 2, "Both the command and the agent must be running.");
    const request = host.createRequest("role-payload", provider.withOwnMcpServers(readOnly), threadId, null, null, null, readOnly ? "auto" : "read-only");
    const result = await adapter.runTurn(request, next, signal);
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(threadId, result.nativeSessionId);
    Assert.areEqual(2, first.taskEnds.length);
    const notes = next.details.filter(t => t.kind === DetailKind.Note).map(t => t.text);
    Assert.areEqual(2, notes.length);
    const input = next.details.find(t => t.kind === DetailKind.Text)?.text ?? "";
    for (const name of ["npm run dev", "Read notes.txt."]) {
      const note = notes.find(t => t.includes(name) && t.includes("permission mode changed"));
      Assert.isTrue(Object.isString(note) && input.includes(note));
    }
  }

  @TestMethod
  @TestData("fork", "resumable")
  @TestData("missing", "gone")
  @TestData("retry", "vanishing")
  public async showsTheKeptResultWhenTheChatReplacesItsThread(action: string, thread: string): Promise<void> {
    await using host = new CodexTestHost();
    const end = host.directory.resolve("work-ended");
    const environment = { ...host.environment, TEAMRUN_FAKE_CODEX_STORED: thread, TEAMRUN_FAKE_CODEX_SUB_AGENT_END: end };
    const adapter = host.createAdapter(environment);
    const provider = host.createProvider().withOwnMcpServers(false);
    const marker = join(provider.profileDir, "vanished");
    if (action === "retry") {
      mkdirSync(provider.profileDir, { recursive: true });
      writeFileSync(marker, "");
    }
    const signal = new AbortController().signal;
    const first = new RecordingTurnListener();
    const wake = new FollowableWakeTurn();
    first.wakeTurn = wake;
    await adapter.runTurn(host.createRequest("subAgentWakes", provider, thread), first, signal);
    writeFileSync(end, "completed");
    await wake.followableAsync();
    const other = provider.withOwnMcpServers(true);
    if (action === "retry")
      rmSync(marker);
    const next = new RecordingTurnListener();
    if (action === "fork") {
      const review = CodexAdapterTests.commandRequest(host, "/review", thread, other);
      const reviewed = await adapter.runTurn(review, new RecordingTurnListener(), signal);
      Assert.areEqual(TurnOutcome.Completed, reviewed.outcome, CodexAdapterTests.reasonOf(reviewed));
    }
    else
      environment.TEAMRUN_FAKE_CODEX_STORED = "";
    const request = action === "fork" ? CodexAdapterTests.commandRequest(host, "/fork", thread, other) : host.createRequest("role-payload", other, thread);
    const reply = await adapter.runTurn(request, next, signal);
    Assert.areEqual(TurnOutcome.Completed, reply.outcome, reply.error ?? action);
    Assert.areEqual(action === "fork" ? "fork-resumable" : "thread-1", reply.nativeSessionId);
    const result = "notes.txt says hello.";
    Assert.areEqual(1, next.details.filter(t => t.kind === DetailKind.Note && t.text.includes(result)).length, action);
    Assert.areEqual(1, next.texts.join("").split(result).length - 1);
    const follower = new RecordingTurnListener();
    await wake.follow(follower, signal);
    Assert.isFalse(follower.texts.some(t => t.includes(result)));
    const original = new RecordingTurnListener();
    const returned = await adapter.runTurn(host.createRequest("role-payload", provider, thread), original, signal);
    Assert.areEqual(TurnOutcome.Completed, returned.outcome, returned.error ?? action);
    Assert.areEqual(thread, returned.nativeSessionId);
    Assert.isFalse(original.texts.some(t => t.includes(result)));
  }

  @TestMethod
  @TestData("/compact", TurnOutcome.Completed)
  @TestData("/review", TurnOutcome.Completed)
  @TestData("reject", TurnOutcome.Failed)
  @TestData("stop", TurnOutcome.Interrupted)
  @TestData("retry", TurnOutcome.Completed)
  public async keepsTheQueuedResultUntilATurnAcceptsInput(action: string, expected: TurnOutcome): Promise<void> {
    await using host = new CodexTestHost();
    const end = host.directory.resolve("work-ended");
    const retry = action === "retry";
    const thread = retry ? "vanishing" : "kept";
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STORED: thread + ",another", TEAMRUN_FAKE_CODEX_SUB_AGENT_END: end });
    const provider = host.createProvider().withOwnMcpServers(false);
    const marker = join(provider.profileDir, "vanished");
    if (retry) {
      mkdirSync(provider.profileDir, { recursive: true });
      writeFileSync(marker, "");
    }
    const signal = new AbortController().signal;
    const first = new RecordingTurnListener();
    const wake = new FollowableWakeTurn();
    first.wakeTurn = wake;
    await adapter.runTurn(host.createRequest("subAgentWakes", provider, thread), first, signal);
    writeFileSync(end, "completed");
    await wake.followableAsync();
    if (retry)
      rmSync(marker);

    const other = provider.withOwnMcpServers(true);
    const listener = action === "stop" ? new StartStoppingListener() : new RecordingTurnListener();
    const request = action === "/compact"
      ? new TurnRequest(other, host.directory.path, action, new RequestedSettings("codex", null, null), thread, [], null, null, {}, true)
      : action === "/review" ? CodexAdapterTests.commandRequest(host, action, thread, other)
        : host.createRequest(retry ? "role-payload" : action, other, thread);
    const result = await adapter.runTurn(request, listener, listener instanceof StartStoppingListener ? listener.stop.signal : signal);
    Assert.areEqual(expected, result.outcome, result.error ?? action);
    const occurrences = (turn: RecordingTurnListener): number => turn.texts.join("").split("notes.txt says hello.").length - 1;
    Assert.areEqual(retry ? 1 : 0, occurrences(listener), action);
    if (retry)
      Assert.isTrue(existsSync(marker));
    for (const [profile, id, count] of [[host.createProvider("other", "other-profile"), thread, 0], [other, "another", 0],
      [other, thread, retry ? 0 : 1], [other, thread, 0]] as const) {
      const next = new RecordingTurnListener();
      const answer = await adapter.runTurn(host.createRequest("role-payload", profile, id), next, signal);
      Assert.areEqual(TurnOutcome.Completed, answer.outcome, answer.error ?? id);
      Assert.areEqual(count, occurrences(next), id);
    }
    const follower = new RecordingTurnListener();
    await wake.follow(follower, signal);
    Assert.areEqual(0, occurrences(follower));
  }

  @TestMethod
  @TestData(false, false)
  @TestData(true, false)
  @TestData(true, true)
  public async waitsForTheEndToBeSavedWhenTheModeChangesAsWorkFinishes(command: boolean, lateList: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const end = host.directory.resolve("work-ended");
    const log = new RecordingLog();
    const environment = { ...host.environment, TEAMRUN_FAKE_CODEX_STORED: "kept", TEAMRUN_FAKE_CODEX_LIST: lateList ? "holdRepeat" : "",
      TEAMRUN_FAKE_CODEX_COMMAND_END: end, TEAMRUN_FAKE_CODEX_SUB_AGENT_END: end };
    const adapter = host.createAdapter(environment, host.command, host.timings, host.timer, log);
    const first = new SavingTaskListener();
    first.wakeTurn = new WakeTurn({});
    const provider = host.createProvider().withOwnMcpServers(true);
    const signal = new AbortController().signal;
    const start = host.createRequest(command ? "background" : "subAgentWakes", provider, "kept", null, null, null, "auto");
    let state = "not started";
    const describe = (step: string): string => step + " " + JSON.stringify({ command, lateList, starts: first.taskStarts.map(t => t.taskId),
      ends: first.taskEnds.map(t => t.taskId), log: log.lines, reply: state, repeatList: existsSync(join(provider.profileDir, "repeat-list")) });
    await Wait.namedAsync(() => describe("first turn"), () => adapter.runTurn(start, first, signal));
    if (lateList) {
      await host.programs.untilAsync(() => existsSync(join(provider.profileDir, "list")), "Codex did not request the terminal list.");
      Assert.areEqual(0, first.taskStarts.length);
      writeFileSync(join(provider.profileDir, "list-release"), "");
    }
    await host.programs.untilAsync(() => first.taskStarts.length === 1, () => describe("task start"));
    writeFileSync(end, "completed");
    await Wait.namedAsync(() => describe("task end"), () => first.untilAsync(() => first.taskEnds.length === 1));
    const next = new RecordingTurnListener();
    const request = host.createRequest("role-payload", provider.withOwnMcpServers(false), "kept", null, null, null, "read-only");
    state = "pending";
    const reply = adapter.runTurn(request, next, signal);
    void reply.then(() => { state = "fulfilled"; }, () => { state = "rejected"; });
    const waits = (): boolean => log.lines.includes(Resources.formatCodexWaitForWork("kept"));
    try {
      await Wait.namedAsync(() => describe("wait for work log"), () => Wait.untilOrSettled(waits, reply));
      Assert.isTrue(waits(), describe("The new server must wait while the result is being saved."));
      Assert.areEqual(0, next.starts.length);
    }
    finally {
      first.saved.resolve();
    }
    const saved = await Wait.namedAsync(() => describe("reply after save"), () => reply);
    Assert.areEqual(TurnOutcome.Completed, saved.outcome, CodexAdapterTests.reasonOf(saved));
    Assert.isFalse(existsSync(join(provider.profileDir, "repeat-list")));
    Assert.isTrue(existsSync(join(provider.profileDir, "unsubscribed")));
    Assert.isFalse(next.details.some(t => t.kind === DetailKind.Note && t.text.includes("Background tasks")));
    const result = command ? "> done" : "notes.txt says hello.";
    Assert.areEqual(1, next.texts.join("").split(result).length - 1);
    await first.wakeTurn.follow(new RecordingTurnListener(), signal);
  }

  @TestMethod
  public async reportsAnExitDuringASubAgentWakeOnlyToTheWake(): Promise<void> {
    await using host = new CodexTestHost();
    const end = host.directory.resolve("work-ended");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STORED: "kept", TEAMRUN_FAKE_CODEX_SUB_AGENT_END: end,
      TEAMRUN_FAKE_CODEX_WAKE: "exit" });
    const signal = new AbortController().signal;
    const first = new RecordingTurnListener();
    const wake = new FollowableWakeTurn();
    first.wakeTurn = wake;
    await adapter.runTurn(host.createRequest("subAgentWakes", host.createProvider().withOwnMcpServers(false), "kept"), first, signal);
    writeFileSync(end, "completed");
    await wake.followableAsync();
    const follower = new RecordingTurnListener();
    const result = await wake.follow(follower, signal);
    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("kept", result.nativeSessionId);
    Assert.areEqual(0, first.programExits.length);
    Assert.areEqual(JSON.stringify([new ProcessExit(0, null)]), JSON.stringify(follower.programExits));
  }

  @TestMethod
  public async releasesTheOldWriterWithoutRepeatingAResultAlreadyTakenOnThatServer(): Promise<void> {
    await using host = new CodexTestHost();
    const end = host.directory.resolve("work-ended");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STORED: "kept", TEAMRUN_FAKE_CODEX_SUB_AGENT_END: end });
    const provider = host.createProvider().withOwnMcpServers(false);
    const signal = new AbortController().signal;
    const first = new RecordingTurnListener();
    const wake = new FollowableWakeTurn();
    first.wakeTurn = wake;
    await adapter.runTurn(host.createRequest("subAgentWakes", provider, "kept"), first, signal);
    writeFileSync(end, "completed");
    await wake.followableAsync();
    const same = await adapter.runTurn(host.createRequest("role-payload", provider, "kept"), new RecordingTurnListener(), signal);
    Assert.areEqual(TurnOutcome.Completed, same.outcome, CodexAdapterTests.reasonOf(same));
    const next = new RecordingTurnListener();
    const moved = await adapter.runTurn(host.createRequest("role-payload", provider.withOwnMcpServers(true), "kept"), next, signal);
    Assert.areEqual(TurnOutcome.Completed, moved.outcome, CodexAdapterTests.reasonOf(moved));
    Assert.isTrue(existsSync(join(provider.profileDir, "unsubscribed")));
    Assert.isFalse(next.texts.some(t => t.includes("notes.txt says hello.")));
    const follower = new RecordingTurnListener();
    await wake.follow(follower, signal);
    Assert.areEqual(JSON.stringify([Resources.codexWakeTaken]), JSON.stringify(follower.texts));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsAQueuedResultOutOfAnotherProvidersThreadWithTheSameId(move: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const end = host.directory.resolve("work-ended");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STORED: "kept", TEAMRUN_FAKE_CODEX_SUB_AGENT_END: end });
    const provider = host.createProvider().withOwnMcpServers(false);
    const first = new RecordingTurnListener();
    const wake = new FollowableWakeTurn();
    first.wakeTurn = wake;
    const signal = new AbortController().signal;
    await adapter.runTurn(host.createRequest("subAgentWakes", provider, "kept"), first, signal);
    writeFileSync(end, "completed");
    await wake.followableAsync();
    const other = new RecordingTurnListener();
    const request = host.createRequest("role-payload", host.createProvider("other", "other-profile"), "kept");
    const result = await adapter.runTurn(request, other, signal);
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.isFalse(other.texts.some(t => t.includes("notes.txt says hello.")));
    if (move) {
      const next = new RecordingTurnListener();
      const moved = await adapter.runTurn(host.createRequest("role-payload", provider.withOwnMcpServers(true), "kept"), next, signal);
      Assert.areEqual(TurnOutcome.Completed, moved.outcome, CodexAdapterTests.reasonOf(moved));
      Assert.isTrue(next.texts.some(t => t.includes("notes.txt says hello.")));
    }
    else
      wake.cancel();
    const followed = await wake.follow(new RecordingTurnListener(), signal);
    Assert.areEqual(move ? TurnOutcome.Completed : TurnOutcome.Interrupted, followed.outcome, CodexAdapterTests.reasonOf(followed));
  }

  @TestMethod
  @TestData("approval", false, false)
  @TestData("account", false, false)
  @TestData("account", true, true)
  @TestData("update", false, false)
  @TestData("update", true, false)
  @TestData("update", false, true)
  public async takesTheQueuedWakeWhenMovingAThread(trigger: string, command: boolean, archive: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const end = host.directory.resolve("work-ended");
    const version = host.directory.resolve("version");
    host.installCodex(version, "1.0.0");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: version, TEAMRUN_FAKE_CODEX_STORED: "kept",
      TEAMRUN_FAKE_CODEX_COMMAND_END: end, TEAMRUN_FAKE_CODEX_SUB_AGENT_END: end });
    const provider = host.createProvider().withOwnMcpServers(true);
    const restricted = provider.withOwnMcpServers(false);
    const signal = new AbortController().signal;
    const first = new RecordingTurnListener();
    first.wakeTurn = new WakeTurn({});
    const start = host.createRequest(command ? "background" : "subAgentWakes", restricted, "kept");
    await adapter.runTurn(start.withRequested(start.requested.withPlanFirst(trigger === "approval")), first, signal);
    await host.programs.untilAsync(() => first.taskStarts.length === 1, "The task must be running.");
    if (trigger === "update")
      host.installCodex(version, "1.1.0");
    if (trigger === "account")
      await adapter.signOut(provider);
    const next = new RecordingTurnListener();
    const request = archive ? CodexAdapterTests.commandRequest(host, "/archive", "kept", restricted)
      : host.createRequest("role-payload", trigger === "approval" ? provider : restricted, "kept");
    const reply = adapter.runTurn(request, next, signal);
    const waits = (): boolean => next.texts.some(t => t.includes("Background tasks"));
    try {
      await Wait.untilOrSettled(waits, reply);
      Assert.isTrue(waits());
    }
    finally {
      writeFileSync(end, "completed");
    }
    const result = await reply;
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("kept", result.nativeSessionId);
    Assert.areEqual(1, first.wakes.length);
    Assert.isTrue(existsSync(join(provider.profileDir, "unsubscribed")), "The old server must release the thread before the wake is followed.");
    const output = command ? "> done" : "notes.txt says hello.";
    Assert.areEqual(1, next.texts.filter(t => t.includes(output)).length);
    const follower = new RecordingTurnListener();
    const wake = await first.wakeTurn.follow(follower, signal);
    Assert.areEqual(TurnOutcome.Completed, wake.outcome, CodexAdapterTests.reasonOf(wake));
    Assert.areEqual(JSON.stringify([Resources.codexWakeTaken]), JSON.stringify(follower.texts));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsThePlanningSubAgentWhenThePersonApprovesThePlan(changesServer: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const end = host.directory.resolve("sub-agent-end");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_SUB_AGENT_END: end, TEAMRUN_FAKE_CODEX_STORED: "planning" });
    const provider = host.createProvider().withOwnMcpServers(false);
    const first = new RecordingTurnListener();
    const signal = new AbortController().signal;
    const start = host.createRequest("subAgentWakes", provider, "planning");
    const plan = await adapter.runTurn(start.withRequested(start.requested.withPlanFirst(true)), first, signal);
    await host.programs.untilAsync(() => first.taskStarts.length === 1, "The planning sub-agent must be running.");
    const next = new RecordingTurnListener();
    const request = host.createRequest("complete", provider.withOwnMcpServers(changesServer), plan.nativeSessionId);
    const reply = adapter.runTurn(request, next, signal);
    const waits = (): boolean => next.details.some(t => t.kind === DetailKind.Note && t.text.includes("Background tasks"));
    try {
      await Wait.untilOrSettled(waits, reply);
      Assert.areEqual(changesServer, waits());
      if (changesServer) {
        Assert.isTrue(next.texts.some(t => t.includes("Read notes.txt.") && t.includes("stop")));
        Assert.areEqual(0, next.starts.length);
      }
      else
        Assert.areEqual(TurnOutcome.Completed, (await reply).outcome, CodexAdapterTests.reasonOf(await reply));
      Assert.areEqual(0, first.taskEnds.length);
    }
    finally {
      writeFileSync(end, "completed");
    }
    const result = await reply;
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(plan.nativeSessionId, result.nativeSessionId);
    Assert.isFalse(next.texts.some(t => t.includes("permission mode changed")));
  }

  @TestMethod
  public async plansBesideAnActiveCommandOnTheSameServer(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, host.timer, log);
    const provider = host.createProvider().withOwnMcpServers(false);
    const background = new RecordingTurnListener();
    const signal = new AbortController().signal;
    const thread = (await adapter.runTurn(host.createRequest("background", provider), background, signal)).nativeSessionId;
    await host.programs.untilAsync(() => background.taskStarts.length === 1, "The command must be running.");
    const request = host.createRequest("collaboration", provider, thread);
    const next = new RecordingTurnListener();
    const reply = adapter.runTurn(request.withRequested(request.requested.withPlanFirst(true)), next, signal);
    const waits = (): boolean => log.lines.includes(Resources.formatCodexWaitForWork(String(thread)));
    try {
      await Wait.untilOrSettled(waits, reply);
      Assert.isFalse(waits());
      Assert.areEqual(TurnOutcome.Completed, (await reply).outcome, CodexAdapterTests.reasonOf(await reply));
      Assert.areEqual(0, background.taskEnds.length);
      Assert.isFalse(next.details.some(t => t.kind === DetailKind.Note));
    }
    finally {
      await background.taskStarts[0]?.stop();
    }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async waitsForThePreviousAccountsWorkBeforeOpeningOrArchivingItsThread(archive: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STORED: "kept" });
    const provider = host.createProvider().withOwnMcpServers(true);
    const restricted = provider.withOwnMcpServers(false);
    const background = new RecordingTurnListener();
    const signal = new AbortController().signal;
    const start = host.createRequest("background", restricted, "kept", null, null, null, "read-only");
    const thread = (await adapter.runTurn(start, background, signal)).nativeSessionId;
    await host.programs.untilAsync(() => background.taskStarts.length === 1, "The command must be running.");
    await adapter.signOut(provider);
    const request = archive ? CodexAdapterTests.commandRequest(host, "/archive", thread, restricted)
      : host.createRequest("complete", restricted, thread, null, null, null, "read-only");
    const next = new RecordingTurnListener();
    const reply = adapter.runTurn(request, next, signal);
    const waits = (): boolean => next.details.some(t => t.kind === DetailKind.Note && t.text.includes("npm run dev") && t.text.includes("stop"));
    try {
      await Wait.untilOrSettled(waits, reply);
      Assert.isTrue(waits());
      Assert.areEqual(0, background.taskEnds.length);
      Assert.areEqual(0, next.starts.length);
    }
    finally {
      await background.taskStarts[0]?.stop();
    }
    const result = await reply;
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("kept", result.nativeSessionId);
    if (archive)
      Assert.isTrue(next.texts.includes(Resources.codexArchived));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async waitsForWorkInsteadOfStoppingItForATemporaryPlan(cancel: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, host.timer, log);
    const provider = host.createProvider().withOwnMcpServers(true);
    const background = new RecordingTurnListener();
    const controller = new AbortController();
    const start = host.createRequest("background", provider);
    const thread = (await adapter.runTurn(start, background, controller.signal)).nativeSessionId;
    await host.programs.untilAsync(() => background.taskStarts.length === 1, "The command must be running.");
    const request = host.createRequest("collaboration", provider.withOwnMcpServers(false), thread);
    const next = new RecordingTurnListener();
    const reply = adapter.runTurn(request.withRequested(request.requested.withPlanFirst(true)), next, controller.signal);
    const waits = (): boolean => log.lines.includes(Resources.formatCodexWaitForWork(String(thread)));
    try {
      await Wait.untilOrSettled(waits, reply);
      Assert.isTrue(waits());
      Assert.isTrue(next.details.some(t => t.kind === DetailKind.Note && t.text.includes("npm run dev") && t.text.includes("stop")));
      Assert.areEqual(0, next.starts.length);
      Assert.areEqual(0, background.taskEnds.length);
      if (cancel) {
        controller.abort();
        Assert.areEqual(TurnOutcome.Interrupted, (await reply).outcome, CodexAdapterTests.reasonOf(await reply));
        Assert.areEqual(0, background.taskEnds.length);
      }
    }
    finally {
      await background.taskStarts[0]?.stop();
    }
    if (!cancel)
      Assert.areEqual(TurnOutcome.Completed, (await reply).outcome, CodexAdapterTests.reasonOf(await reply));
  }

  @TestMethod
  public async runsATurnOnAThreadWhoseBackgroundTaskStillRunsWithoutReloadingItWhenTheServedToolsChanged(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const served = ["terminal_run"];
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve(served.map(t => ({ name: t }))), callToolAsync: () => Promise.resolve({}) },
      [], new RecordingMcpEndpoint());
    const request = (prompt: string, threadId: string | null): TurnRequest => new TurnRequest(null, host.directory.path, prompt,
      new RequestedSettings("codex", null, null), threadId, [], null, null, {}, false, tools);
    const started = new RecordingTurnListener();
    const next = new RecordingTurnListener();
    let ended: TurnResult | null = null;
    try {
      const threadId = (await adapter.runTurn(request("background", null), started, new AbortController().signal)).nativeSessionId;
      await host.programs.untilAsync(() => started.taskStarts.length === 1, "The listener did not see a task start.");
      served.push("computer_click");
      ended = await adapter.runTurn(request("role-payload", threadId), next, new AbortController().signal);
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(TurnOutcome.Completed, ended?.outcome, CodexAdapterTests.reasonOf(ended));
    Assert.areEqual("[]", JSON.stringify((JSON.parse(String(next.details.find(t => t.kind === DetailKind.Text)?.text)) as { archives: unknown }).archives));
  }

  @TestMethod
  public async releasesADeletedChatsKeptThreadNowAndItsRunningThreadOnceItsTurnEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const endpoint = new RecordingMcpEndpoint();
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) },
      ["teamrun_send_message"], endpoint);
    const request = (prompt: string): TurnRequest => new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("codex", null, null), null,
      [], null, null, {}, false, tools);
    const controller = new AbortController();
    const held = new RecordingTurnListener();
    try {
      const idle = await adapter.runTurn(request("echo"), new RecordingTurnListener(), new AbortController().signal);
      const idleToken = endpoint.lastIssued;
      await adapter.runTurn(request("echo"), new RecordingTurnListener(), new AbortController().signal);
      const otherToken = endpoint.lastIssued;
      const running = adapter.runTurn(request("hold"), held, controller.signal);
      await Wait.untilOrSettled(() => held.details.length === 1, running);
      const heldToken = endpoint.lastIssued;
      await adapter.closeSessions([String(idle.nativeSessionId), String(held.starts[0]?.nativeSessionId), "missing"]);
      await host.programs.untilAsync(() => !endpoint.isLive(idleToken), "The deleted chat's kept thread was not released.");
      const whileHeld = endpoint.isLive(heldToken);
      controller.abort();
      const stopped = await running;
      await host.programs.untilAsync(() => !endpoint.isLive(heldToken), "The deleted chat's running thread was not released once its turn ended.");

      Assert.areEqual(JSON.stringify([true, TurnOutcome.Interrupted, true]),
        JSON.stringify([whileHeld, stopped.outcome, endpoint.isLive(otherToken)]), CodexAdapterTests.reasonOf(stopped));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async letsEachFinishedReplyGoWhileItsThreadIsKeptAndTakesTheTokenBackOnceTheThreadIsReleased(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const endpoint = new RecordingMcpEndpoint();
    const replies = new FinishedReplies();
    let threadId: string | null = null;
    try {
      for (let i = 0; i < 4; i++)
        threadId = (await replies.runAsync(adapter, CodexAdapterTests.toolRequest(host, "echo", threadId, endpoint))).nativeSessionId;
      const reachable = await replies.reachableAsync(String.empty);
      const kept = endpoint.isLive(endpoint.lastIssued);
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "The four turns were not kept for the idle limit.", 4);
      await host.programs.untilAsync(() => !endpoint.isLive(endpoint.lastIssued), "The thread's token was not taken back.");

      Assert.areEqual(String.empty, reachable);
      Assert.areEqual("true,1", [kept, endpoint.issued.length].join());
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async holdsAFinishedReplyOnlyWhileATaskItStartedRuns(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const replies = new FinishedReplies();
    try {
      const { nativeSessionId } = await replies.runAsync(adapter, host.createRequest("background"));
      await replies.runAsync(adapter, host.createRequest("echo", null, nativeSessionId));
      await replies.runAsync(adapter, host.createRequest("echo", null, nativeSessionId));
      const during = await replies.reachableAsync("1");
      const ends = await replies.stopTaskOfAsync(1);
      const after = await replies.reachableAsync(String.empty);

      Assert.areEqual("1|1|", [during, ends, after].join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false, TurnOutcome.Interrupted)
  @TestData(true, TurnOutcome.Completed)
  public async reportsASubAgentThatRunsOnToItsOwnReplyWhenALaterTurnOfTheThreadIsStoppedOrSteered(steers: boolean, outcome: TurnOutcome): Promise<void> {
    await using host = new CodexTestHost();
    const signal = host.directory.resolve("sub-agent-end");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_SUB_AGENT_END: signal });
    const first = new RecordingTurnListener();
    const later = new RecordingTurnListener();
    const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    later.onSteerable = t => offers.push(t);
    const stop = new AbortController();
    try {
      const { nativeSessionId } = await adapter.runTurn(host.createRequest("subAgentWakes"), first, new AbortController().signal);
      const running = adapter.runTurn(host.createRequest("hold", null, nativeSessionId), later, stop.signal);
      await Wait.untilOrSettled(() => offers.length === 1, running);
      if (steers)
        await offers[0]?.(new TurnSteer("Now", []));
      else
        stop.abort();
      const result = await running;
      const before = first.taskEnds.length;
      writeFileSync(signal, "completed");
      await host.programs.untilAsync(() => first.wakes.length === 1, "The sub-agent's end did not reach the reply that started it.");

      Assert.areEqual(outcome, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual("0,1|0,0", [[before, first.taskEnds.length].join(), [later.taskEnds.length, later.wakes.length].join()].join("|"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async cleansTheCommandsAFinishedSubAgentOfAFinishedReplyLeftWhenItShutsDown(): Promise<void> {
    await using host = new CodexTestHost();
    const signal = host.directory.resolve("sub-agent-end");
    const listener = new RecordingTurnListener();
    const swept: string[] = [];
    const sweep: IOrphanSweep = { endOrphaned: async (_processId, _isRunning, threadIds, stop) => {
      swept.push(...threadIds);
      await stop();
      return [];
    } };
    const environment = { ...host.environment, TEAMRUN_FAKE_CODEX_SUB_AGENT_END: signal };
    const adapter = host.createAdapter(environment, host.command, host.timings, host.timer, null, "linux", sweep);

    await adapter.runTurn(host.createRequest("subAgentWakes"), listener, new AbortController().signal);
    writeFileSync(signal, "completed");
    await host.programs.untilAsync(() => listener.wakes.length === 1, "The sub-agent's end was not reported.");
    const before = swept.length;
    await adapter.shutdown();

    Assert.areEqual("0|child", [before, swept.join()].join("|"));
  }

  @TestMethod
  public async closesItsKeptThreadsAndItsAppServerForAnUpdateAndStartsANewOneForTheNextTurn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const request = (): TurnRequest => new TurnRequest(null, host.directory.path, "echo", new RequestedSettings("codex", null, null), null, [], null, null, {});
    try {
      await adapter.runTurn(request(), new RecordingTurnListener(), new AbortController().signal);
      const before = host.programs.started.length;

      await adapter.retireProgramsAsync();
      await host.programs.endedAt(1);
      const next = await adapter.runTurn(request(), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, next.outcome, CodexAdapterTests.reasonOf(next));
      Assert.isTrue(host.programs.started.length > before);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("explode", false)
  @TestData(null, true)
  public async revokesTheTurnsTokenWhenNoThreadOpens(model: string | null, compacts: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const endpoint = new RecordingMcpEndpoint();
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) },
      [], endpoint);
    let result: TurnResult;
    try {
      result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "echo", new RequestedSettings("codex", model, null), null,
        [], null, null, {}, compacts, tools), new RecordingTurnListener(), new AbortController().signal);
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(compacts ? TurnOutcome.Completed : TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    const [token] = endpoint.issued;
    Assert.areEqual(1, endpoint.issued.length);
    Assert.isDefined(token);
    Assert.isFalse(endpoint.isLive(token));
  }

  @TestMethod
  public async reachesALaterTurnOnAHeldThreadWithTheThreadsTokenAndRefusesItOnceTheThreadIsReleased(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    const first = new RecordingMcpEndpoint(tokens, "turn-1");
    const second = new RecordingMcpEndpoint(tokens, "turn-2");
    const listener = new RecordingTurnListener();
    const later = new RecordingTurnListener();
    let between: string | null = null;
    let during: string | null = null;
    try {
      const result = await adapter.runTurn(CodexAdapterTests.toolRequest(host, "background", null, first), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      tokens.close("turn-1");
      between = tokens.find(first.lastIssued);
      await adapter.runTurn(CodexAdapterTests.toolRequest(host, "role-payload", result.nativeSessionId, second), later, new AbortController().signal);
      during = tokens.find(first.lastIssued);
      await listener.taskStarts[0]?.stop();
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await host.programs.untilAsync(() => Object.isNull(tokens.find(first.lastIssued)), "The first turn's token was not withdrawn.");
    }
    finally { await adapter.shutdown(); }

    const [token] = first.issued;
    const echoed = later.details.find(t => t.kind === DetailKind.Text);
    Assert.isDefined(token);
    Assert.isDefined(echoed);
    Assert.areEqual(1, first.issued.length);
    Assert.areEqual(0, second.issued.length);
    Assert.isNull(between);
    Assert.areEqual("turn-2", during);
    Assert.areEqual(JSON.stringify({ Authorization: `Bearer ${token}` }), JSON.stringify(CodexAdapterTests.teamRunServerOf(echoed.text).readObject("http_headers").toJson()));
    Assert.isFalse(tokens.adopt(token, "turn-2"));
  }

  @TestMethod
  public async setsTheTurnsModelAndEffortOnTurnStartOnlyWhenTheyChangeOnAKeptThreadAndSendsTheDefaultsOnAReturnToThem(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const settings: string[] = [];
    let threadId: string | null = null;
    try {
      for (const [model, effort] of [[null, null], [null, "high"], ["gpt-astra", "xhigh"], ["gpt-astra", null], [null, "high"], [null, null]] as const) {
        const listener = new RecordingTurnListener();
        const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "collaboration", new RequestedSettings("codex", model, effort), threadId), listener,
          new AbortController().signal);
        threadId = result.nativeSessionId;
        const echoed = listener.texts.join("");
        settings.push(echoed.startsWith("{") ? JSON.stringify(JsonReader.parse(echoed).toJson()["turnSettings"])
          : JSON.stringify([result.outcome, result.error, echoed]));
      }
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(JSON.stringify([{}, { effort: "high" }, { model: "gpt-astra", effort: "xhigh", serviceTier: "priority" }, { effort: "medium" },
      { model: "gpt-5.6-sol", effort: "high", serviceTier: null }, { effort: "low" }]), `[${settings.join(",")}]`);
  }

  @TestMethod
  public async reloadsAKeptThreadWhoseFolderInstructionsOrContextWindowChangedSinceItsLastTurnAndKeepsOneWhoseSettingsAreTheSame(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const own = join(host.directory.path, "own");
    const attached = join(host.directory.path, "attached");
    mkdirSync(own);
    mkdirSync(attached);
    const seen: string[] = [];
    let threadId: string | null = null;
    try {
      for (const [folder, role, window] of [[own, "A", null], [own, "A", null], [attached, "A", null], [attached, "B", null], [attached, "B", 256_000], [own, "B", 256_000]] as const) {
        const listener = new RecordingTurnListener();
        const result = await adapter.runTurn(new TurnRequest(null, folder, "where", new RequestedSettings("codex", null, null, null, null, false, window), threadId, [], role),
          listener, new AbortController().signal);
        threadId = result.nativeSessionId;
        seen.push(listener.texts.join(""));
      }
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual([`${own} A none 0`, `${own} A none 0`, `${attached} A none 1`, `${attached} B none 2`, `${attached} B 256000 3`, `${own} B 256000 4`].join("|"),
      seen.join("|"));
  }

  @TestMethod
  public async movesAThreadItsBackgroundWorkKeepsLoadedToTheTurnsFolderOnTurnStart(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const attached = join(host.directory.path, "attached");
    mkdirSync(attached);
    const background = new RecordingTurnListener();
    const request = (folder: string, prompt: string, threadId: string | null): TurnRequest =>
      new TurnRequest(null, folder, prompt, new RequestedSettings("codex", null, null), threadId, [], "A");
    const seen: string[] = [];
    try {
      const held = await adapter.runTurn(request(host.directory.path, "background", null), background, new AbortController().signal);
      await host.programs.untilAsync(() => background.taskStarts.length === 1, "The listener did not see a task start.");
      for (const folder of [attached, attached, host.directory.path]) {
        const listener = new RecordingTurnListener();
        await adapter.runTurn(request(folder, "where", held.nativeSessionId), listener, new AbortController().signal);
        seen.push(listener.texts.join(""));
      }
      await background.taskStarts[0]?.stop();
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual([attached, attached, host.directory.path].map(t => `${t} A none 0`).join("|"), seen.join("|"));
  }

  @TestMethod
  @TestData(false, false)
  @TestData(true, false)
  @TestData(true, true)
  @TestData(false, true)
  public async setsTheTurnsSandboxAndApprovalOnTurnStartOnlyWhenAHeldThreadRunsInAnotherModeKeepingTheChatsScratchAndExtraFoldersWritable(withScratch: boolean,
    withExtras: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const background = new RecordingTurnListener();
    const policies: string[] = [];
    const scratch = withScratch ? join(host.directory.path, "scratch", "c1") : null;
    const extras = withExtras ? [join(host.directory.path, "api"), join(host.directory.path, "docs")] : [];
    const request = (prompt: string, mode: string, threadId: string | null): TurnRequest =>
      new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("codex", null, null, null, mode), threadId, [], null, null, {}, false, null, [], null,
        undefined, SharedMcpValues.none, null, false, null, false, scratch, extras);
    const run = async (mode: string, threadId: string | null): Promise<string | null> => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(request("collaboration", mode, threadId), listener, new AbortController().signal);
      const answer = listener.details.find(t => t.kind === DetailKind.Text);
      policies.push(JSON.stringify(JsonReader.parse(answer?.text ?? "").toJson()["turnPolicy"]));
      return result.nativeSessionId;
    };
    try {
      await run("auto", await run("full-access", null));
      const held = await adapter.runTurn(request("background", "full-access", null), background, new AbortController().signal);
      await host.programs.untilAsync(() => background.taskStarts.length === 1, "The listener did not see a task start.");
      for (const mode of ["auto", "auto", "read-only", "full-access"])
        await run(mode, held.nativeSessionId);
      await background.taskStarts[0]?.stop();
    }
    finally { await adapter.shutdown(); }

    const roots = [...Object.isNull(scratch) ? [] : [scratch], ...extras];
    const workspace = { type: "workspaceWrite", writableRoots: roots, networkAccess: false, excludeTmpdirEnvVar: false, excludeSlashTmp: false };
    Assert.areEqual([[null, null, null], ["on-request", "user", workspace], ["on-request", "user", workspace], [null, null, null],
      ["on-request", "user", { type: "readOnly", networkAccess: false }], ["never", "user", { type: "dangerFullAccess" }]].map(t => JSON.stringify(t)).join("|"), policies.join("|"));
  }

  @TestMethod
  @TestData("t1", true)
  @TestData(null, true)
  @TestData("t1", false)
  public async routesTheSenderTokenAHeldThreadsShellKeepsToALaterTurnOnItAndSaysSoWhenTheTokenIsRefused(first: string | null, routes: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();

    const [shell, adopted, later] = await CodexAdapterTests.heldSenderOf(host, Object.isNull(first) ? {} : SenderEnvironment.of(first), routes, log);

    Assert.areEqual(first, shell);
    Assert.areEqual(JSON.stringify(Object.isNull(first) ? [] : [first]), JSON.stringify(adopted));
    Assert.areEqual(!routes, later.details.some(t => t.kind === DetailKind.Note && t.text === Resources.codexSenderRefused));
    Assert.areEqual(!routes, log.lines.some(t => t.includes(Resources.formatCodexHeldSenderRefused("thread-1"))));
  }

  @TestMethod
  public async keepsTheHeldThreadsTokenLiveThroughAResumeDuringWhichItsLastBackgroundTaskEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_RESUME: "endsTasks" });
    const tokens = new SessionTokens();
    const first = new RecordingMcpEndpoint(tokens, "turn-1");
    const second = new RecordingMcpEndpoint(tokens, "turn-2");
    const listener = new RecordingTurnListener();
    const later = new TokenRecordingTurnListener(tokens, first);
    let ended: TurnResult | null = null;
    try {
      const result = await adapter.runTurn(CodexAdapterTests.toolRequest(host, "background", null, first), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      tokens.close("turn-1");
      const resuming = adapter.runTurn(CodexAdapterTests.toolRequest(host, "role-payload", result.nativeSessionId, second), later, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskEnds.length === 1, "The listener did not see a task end.");
      await adapter.listOwnMcpServers(null);
      ended = await resuming;
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await host.programs.untilAsync(() => Object.isNull(tokens.find(first.lastIssued)), "The first turn's token was not withdrawn.");
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual(TurnOutcome.Completed, ended?.outcome, CodexAdapterTests.reasonOf(ended));
    Assert.areEqual("turn-2", later.sessionsAtStart.join(","));
    Assert.areEqual(0, second.issued.length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async releasesTheHeldThreadOnceItsTaskEndsAfterAResumeOfItFails(compacts: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_RESUME: "fails" });
    const tokens = new SessionTokens();
    const first = new RecordingMcpEndpoint(tokens, "turn-1");
    const second = new RecordingMcpEndpoint(tokens, "turn-2");
    const listener = new RecordingTurnListener();
    let held: string | null = null;
    let opened: string | null = null;
    try {
      held = (await adapter.runTurn(CodexAdapterTests.toolRequest(host, "background", null, first), listener, new AbortController().signal)).nativeSessionId;
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      opened = (await adapter.runTurn(CodexAdapterTests.toolRequest(host, "echo", held, second, compacts), new RecordingTurnListener(),
        new AbortController().signal)).nativeSessionId;
      await listener.taskStarts[0]?.stop();
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await host.programs.untilAsync(() => Object.isNull(tokens.find(first.lastIssued)), "The first turn's token was not withdrawn.");
    }
    finally { await adapter.shutdown(); }

    Assert.isNotNull(held);
    Assert.areEqual(compacts, Object.isNull(opened));
    Assert.areNotEqual(held, opened);
  }

  @TestMethod
  public async startsTheThreadThatReplacesAHeldThreadWhoseResumeFailsWithATokenOfItsOwn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_RESUME: "fails" });
    const tokens = new SessionTokens();
    const first = new RecordingMcpEndpoint(tokens, "turn-1");
    const second = new RecordingMcpEndpoint(tokens, "turn-2");
    const listener = new RecordingTurnListener();
    const replacing = new RecordingTurnListener();
    let during: string | null = null;
    let live = false;
    try {
      const held = (await adapter.runTurn(CodexAdapterTests.toolRequest(host, "background", null, first), listener, new AbortController().signal)).nativeSessionId;
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      tokens.close("turn-1");
      await adapter.runTurn(CodexAdapterTests.toolRequest(host, "background", held, second), replacing, new AbortController().signal);
      await host.programs.untilAsync(() => replacing.taskStarts.length === 1, "The replacing listener did not see a task start.");
      during = tokens.find(first.lastIssued);
      await listener.taskStarts[0]?.stop();
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "No wait was due within the idle limit.");
      await host.programs.untilAsync(() => Object.isNull(tokens.ownerOf(first.lastIssued)), "The first turn's token kept its owner.");
      live = second.isLive(second.lastIssued);
      await replacing.taskStarts[0]?.stop();
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual("1,1", [first.issued.length, second.issued.length].join(","));
    Assert.areNotEqual(first.lastIssued, second.lastIssued);
    Assert.isNull(during);
    Assert.isTrue(live);
  }

  @TestMethod
  public async saysTeamRunsToolsWaitForTheBackgroundTasksWhenTheHeldThreadsTokenIsRefused(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    let now = 0;
    const tokens = new SessionTokens(() => now);
    const first = new RecordingMcpEndpoint(tokens, "turn-1");
    const second = new RecordingMcpEndpoint(tokens, "turn-2");
    const third = new RecordingMcpEndpoint(tokens, "turn-3");
    const listener = new RecordingTurnListener();
    const later = new RecordingTurnListener();
    const last = new RecordingTurnListener();
    let held: string | null = null;
    try {
      held = (await adapter.runTurn(CodexAdapterTests.toolRequest(host, "background", null, first), listener, new AbortController().signal)).nativeSessionId;
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      tokens.close("turn-1");
      now += 13 * 60 * 60 * 1000;
      await adapter.runTurn(CodexAdapterTests.toolRequest(host, "role-payload", held, second), later, new AbortController().signal);
      await adapter.runTurn(CodexAdapterTests.toolRequest(host, "role-payload", held, third), last, new AbortController().signal);
    }
    finally { await adapter.shutdown(); }

    Assert.isNotNull(held);
    Assert.isTrue([later, last].every(u => u.details.some(t => t.kind === DetailKind.Note && t.text === Resources.codexToolsAwaitTasks)));
    Assert.areEqual([Resources.formatCodexHeldTokenRefused(held), Resources.formatCodexHeldTokenRefused(held)].join("\n"), log.lines.join("\n"));
    Assert.areEqual("0,0", [second.issued.length, third.issued.length].join(","));
  }

  @TestMethod
  public async neverReachesAnotherThreadOfTheSameMemberWithAThreadsToken(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    const firstOfA = new RecordingMcpEndpoint(tokens, "a-1");
    const firstOfB = new RecordingMcpEndpoint(tokens, "b-1");
    const secondOfA = new RecordingMcpEndpoint(tokens, "a-2");
    const listenerOfA = new RecordingTurnListener();
    const listenerOfB = new RecordingTurnListener();
    let reached: (string | null)[] = [];
    try {
      const threadA = await adapter.runTurn(CodexAdapterTests.toolRequest(host, "background", null, firstOfA), listenerOfA, new AbortController().signal);
      await adapter.runTurn(CodexAdapterTests.toolRequest(host, "background", null, firstOfB), listenerOfB, new AbortController().signal);
      await host.programs.untilAsync(() => listenerOfA.taskStarts.length === 1, "The listener of A did not see a task start.");
      await host.programs.untilAsync(() => listenerOfB.taskStarts.length === 1, "The listener of B did not see a task start.");
      await adapter.runTurn(CodexAdapterTests.toolRequest(host, "echo", threadA.nativeSessionId, secondOfA), new RecordingTurnListener(),
        new AbortController().signal);
      reached = [firstOfA.lastIssued, firstOfB.lastIssued].map(t => tokens.find(t));
      await listenerOfA.taskStarts[0]?.stop();
      await listenerOfB.taskStarts[0]?.stop();
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "A's and B's first turns were not both kept idle.", 2);
      await host.programs.untilAsync(() => Object.isNull(tokens.find(firstOfA.lastIssued)), "The first turn of A kept its token.");
      await host.programs.untilAsync(() => Object.isNull(tokens.find(firstOfB.lastIssued)), "The first turn of B kept its token.");
    }
    finally { await adapter.shutdown(); }

    Assert.areEqual("1,1,0", [firstOfA.issued.length, firstOfB.issued.length, secondOfA.issued.length].join(","));
    Assert.areNotEqual(firstOfA.lastIssued, firstOfB.lastIssued);
    Assert.areEqual("a-2,b-1", reached.join(","));
  }

  @TestMethod
  public async namesEachSharedServersVariablesInPlaceOfThePersonsServerOfItsNameAndReportsThoseItsThreadFailedToStartWithoutCodexsErrorText(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MCP_SERVERS: JSON.stringify({ search: { command: "theirs" } }),
      TEAMRUN_FAKE_CODEX_MCP_STARTUP: JSON.stringify([
        { name: "docs", status: "failed", error: "DOCS_TOKEN is empty: token-value", failureReason: null },
        { name: "search", status: "failed", error: "token-value expired", failureReason: "reauthenticationRequired" },
        { name: "open", status: "ready" },
        { name: "theirs", status: "failed" },
        { name: "open", status: "failed", threadId: "thread-other" }
      ]) });
    const shared = [
      new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", ["-y", "search-server"], ["SEARCH_KEY"], null, [], null),
      new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [new SharedMcpHeader("X-Team", "DOCS_TEAM")], "DOCS_TOKEN"),
      new SharedMcpServerDefinition("open", SharedMcpTransport.Http, null, [], [], "https://open.example/mcp", [], null)
    ];
    const listeners = [new RecordingTurnListener(), new RecordingTurnListener()];
    const results: (TurnResult | undefined)[] = [];

    for (const [index, resume] of [null, "resumable"].entries()) {
      const request = host.createRequest("echo", null, resume);
      results[index] = await adapter.runTurn(new TurnRequest(request.provider, request.workingDirectory, request.prompt, request.requested, request.resumeNativeSessionId,
        [], null, null, {}, false, null, shared), listeners[index]!, new AbortController().signal);
    }
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]),
      JSON.stringify(results.map(t => t?.outcome)), CodexAdapterTests.reasonOf(...results));
    const launch = new SharedMcpLaunch();
    for (const listener of listeners) {
      const echoed = JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown> };
      Assert.areEqual(JSON.stringify({
        search: { command: launch.program, args: [launch.script, "--variables", "SEARCH_KEY", "--", "npx", "-y", "search-server"], env: { ELECTRON_RUN_AS_NODE: "1" },
          env_vars: ["SEARCH_KEY"] },
        docs: { url: "https://docs.example/mcp", env_http_headers: { "X-Team": "DOCS_TEAM" }, bearer_token_env_var: "DOCS_TOKEN" },
        open: { url: "https://open.example/mcp", env_http_headers: {} }
      }), JSON.stringify((echoed.thread["config"] as Record<string, unknown>)["mcp_servers"]));
    }
    const kind = [adapter.descriptor.id, adapter.descriptor.displayName];
    Assert.areEqual(JSON.stringify([[[...kind, "docs", SharedMcpFailureKind.Connection], [...kind, "search", SharedMcpFailureKind.SignIn]], []]),
      JSON.stringify(listeners.map(t => t.sharedFailures.map(u => [u.providerId, u.providerLabel, u.server, u.kind]))));
    Assert.isFalse(JSON.stringify(listeners.map(t => [t.details, t.sharedFailures])).includes("token-value"));
  }

  @TestMethod
  public async takesASharedServerUnlessItNamesCodexsOwnCredentialVariable(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const server = (variable: string): SharedMcpServerDefinition => new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [variable], null,
      [], null);

    Assert.isNull(adapter.sharedServerUnavailable(server("SEARCH_KEY")));
    Assert.areEqual(JSON.stringify({ reason: "TeamRun keeps OPENAI_API_KEY out of Codex's environment.", short: "OPENAI_API_KEY kept from it" }),
      JSON.stringify(adapter.sharedServerUnavailable(server("OPENAI_API_KEY"))));
    Assert.areEqual("TeamRun keeps CODEX_API_KEY out of Codex's environment.", adapter.sharedServerUnavailable(server("CODEX_API_KEY"))?.reason);
  }

  @TestMethod
  public async takesNoSharedServerWithASavedSecretSinceItReadsValuesFromItsOwnEnvironment(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();

    Assert.areEqual(JSON.stringify({ reason: "Codex reads a shared server's values only from its own environment, where TeamRun puts no saved secret.",
      short: "reads values only from its environment" }), JSON.stringify(adapter.savedSecretsUnavailable()));
  }

  @TestMethod
  public async takesNoSharedServerThatNamesTheSenderToken(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const stdio = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], ["TEAMRUN_SENDER_TOKEN"], null, [], null);
    const http = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp",
      [new SharedMcpHeader("X-Team", "Teamrun_Sender_Token")], null);

    Assert.areEqual(JSON.stringify(["TEAMRUN_SENDER_TOKEN", "Teamrun_Sender_Token"].map(t => `TeamRun keeps ${t}, TeamRun's own sender token, from the MCP servers it `
      + "passes Codex.")), JSON.stringify([adapter.sharedServerUnavailable(stdio)?.reason, adapter.sharedServerUnavailable(http)?.reason]));
  }

  @TestMethod
  public async answersAnAsyncQuestionAsCodexsOwnClientDoes(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();

    const reply = adapter.formatQuestionReply("msg-1", "Which platform?\nPick one", "Desktop app, \"web\" too");

    Assert.areEqual("<send_user_message_question_reply>{\"questionItemId\":\"msg-1\",\"question\":\"Which platform?\\nPick one\",\"answer\":\"Desktop app, \\\"web\\\" too\"}"
      + "</send_user_message_question_reply>", reply);
  }

  @TestMethod
  public async listsTheServersItsConfigurationNamesWithoutTeamRunsOwnEnabledOrDisabledForAProfileAndForTheDefaultProfile(): Promise<void> {
    await using host = new CodexTestHost();
    const servers = { node_repl: { command: "node_repl" }, docs: { url: "https://example.com/mcp", enabled: false }, notes: { command: "notes", enabled: true },
      teamrun: { command: "old" } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MCP_SERVERS: JSON.stringify(servers) });

    const listed = [await adapter.listOwnMcpServers(host.createProvider()), await adapter.listOwnMcpServers(null)];
    await adapter.shutdown();

    const expected = [{ name: "node_repl", state: "Enabled" }, { name: "docs", state: "Disabled" }, { name: "notes", state: "Enabled" }];
    Assert.areEqual(JSON.stringify([expected, expected]), JSON.stringify(listed.map(t => t.map(u => u.toJson()))));
  }

  @TestMethod
  public async listsNoServersWhenItsConfigurationNamesNone(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();

    const listed = await adapter.listOwnMcpServers(host.createProvider());
    await adapter.shutdown();

    Assert.areEqual(0, listed.length);
  }

  @TestMethod
  public async runsItsAppServerAndEachThreadWithItsAppsFeatureOffWhileTheSwitchIsOff(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("echo"), first, new AbortController().signal);
    await adapter.runTurn(host.createRequest("echo", null, result.nativeSessionId), second, new AbortController().signal);
    await adapter.shutdown();

    for (const listener of [first, second]) {
      const echoed = JSON.parse(String(listener.texts[0])) as { thread: { config: { features: { apps: boolean } } }; argv: readonly string[] };
      Assert.isFalse(echoed.thread.config.features.apps);
      Assert.areEqual("app-server -c features.apps=false", echoed.argv.join(" "));
    }
  }

  @TestMethod
  public async keepsThePersonsMcpServersAndAppsInEveryThreadWhileTheSwitchIsOn(): Promise<void> {
    await using host = new CodexTestHost();
    const servers = { node_repl: { command: "node_repl" } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MCP_SERVERS: JSON.stringify(servers), TEAMRUN_FAKE_CODEX_STARTS_OWN_SERVERS: "true" });
    const provider = host.createProvider().withOwnMcpServers(true);
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("echo", provider), first, new AbortController().signal);
    await adapter.runTurn(host.createRequest("echo", provider, result.nativeSessionId), second, new AbortController().signal);
    await adapter.shutdown();

    for (const listener of [first, second]) {
      const echoed = JSON.parse(String(listener.texts[0])) as { thread: { config: Record<string, unknown> }; argv: readonly string[] };
      Assert.areEqual("{}", JSON.stringify(echoed.thread.config["mcp_servers"]));
      Assert.areEqual(JSON.stringify({ browser_use: false, computer_use: false }), JSON.stringify(echoed.thread.config["features"]));
      Assert.areEqual("app-server", echoed.argv.join(" "));
    }
  }

  @TestMethod
  public async listsModelsOnAnAppServerWithItsAppsFeatureOffWhileTheSwitchIsOffAndOnWhileItIsOn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const off = host.createProvider();
    try {
      await adapter.listModels(off);
      await adapter.listModels(off.withOwnMcpServers(true));

      Assert.areEqual("app-server -c features.apps=false|app-server", host.programs.started.map(t => t.arguments.slice(1).join(" ")).join("|"));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async letsATurnEndOnItsAppServerWhenTheSwitchChangesAndRunsTheNextOnOneThatFollowsIt(): Promise<void> {
    await using host = new CodexTestHost();
    const servers = { search: { command: "theirs" } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MCP_SERVERS: JSON.stringify(servers), TEAMRUN_FAKE_CODEX_STARTS_OWN_SERVERS: "true" });
    const off = host.createProvider();
    const on = off.withOwnMcpServers(true);
    const controller = new AbortController();
    const held = new RecordingTurnListener();
    const turnedOn = new RecordingTurnListener();
    const turnedOff = new RecordingTurnListener();
    try {
      const holding = adapter.runTurn(host.createRequest("hold", off), held, controller.signal);
      await Wait.untilOrSettled(() => held.details.length === 1, holding);
      await adapter.runTurn(host.createRequest("echo", on), turnedOn, new AbortController().signal);
      const during = adapter.clientCount;
      const stoppedDuring = host.programs.ended.length;
      const appsOff = (program: { arguments: readonly string[] }): boolean => program.arguments.includes("features.apps=false");
      const offServer = host.programs.started.find(t => appsOff(t))?.processId ?? -1;
      const onServer = host.programs.started.find(t => !appsOff(t))?.processId ?? -1;
      Assert.areNotEqual(-1, offServer, JSON.stringify(host.programs.started));
      Assert.areNotEqual(-1, onServer, JSON.stringify(host.programs.started));
      controller.abort();
      const stopped = await holding;
      await adapter.runTurn(host.createRequest("echo", off, null, null, null, null, "read-only"), turnedOff, new AbortController().signal);
      Assert.areEqual(2, host.programs.started.length);
      Assert.areEqual(0, host.programs.ended.length);
      await adapter.releaseProviderAsync(on);
      await host.programs.endedAt(2);

      const ordinary = JsonReader.parse(String(turnedOn.texts[0]));
      const restricted = JsonReader.parse(String(turnedOff.texts[0]));
      const thread = restricted.readObject("thread");
      const config = thread.readObject("config");
      Assert.areEqual("read-only", thread.readString("sandbox"));
      Assert.isFalse(config.readObject("features").readBoolean("apps"));
      Assert.isFalse(config.readObject("mcp_servers").readObject("search").readBoolean("enabled"));
      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome, CodexAdapterTests.reasonOf(stopped));
      Assert.areEqual(2, during);
      Assert.areEqual(0, stoppedDuring);
      Assert.areEqual(0, adapter.clientCount);
      Assert.areEqual("app-server", ordinary.readStringArray("argv").join(" "));
      Assert.areEqual("app-server -c features.apps=false", restricted.readStringArray("argv").join(" "));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async failsBothTurnsWhenTheSwitchChangesWhileAnAppServerFailsToStart(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: "exit" });
    const off = host.createProvider();

    const results = await Promise.all([off, off.withOwnMcpServers(true)].map(t => adapter.runTurn(host.createRequest("complete", t), new RecordingTurnListener(), new AbortController().signal)));
    await adapter.shutdown();

    Assert.areEqual(`${TurnOutcome.Failed},${TurnOutcome.Failed}`, results.map(t => t.outcome).join(), CodexAdapterTests.reasonOf(...results));
    Assert.areEqual("The Codex app-server exited (code 3, signal null)", results[1]?.error);
  }

  @TestMethod
  public async keepsThePersonsMcpServersAndAppsInAForkWhileTheSwitchIsOnAndTurnsThemOffOtherwise(): Promise<void> {
    await using host = new CodexTestHost();
    const servers = { node_repl: { command: "node_repl" } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MCP_SERVERS: JSON.stringify(servers), TEAMRUN_FAKE_CODEX_STARTS_OWN_SERVERS: "true" });
    const configOfFork = async (provider: Provider): Promise<Record<string, unknown>> => {
      await adapter.forkSession(new ForkRequest(provider, host.directory.path, "resumable", "turn-7", new RequestedSettings("codex", null, null)));
      const listener = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("echo", provider, "resumable"), listener, new AbortController().signal);
      return (JSON.parse(String(listener.texts[0])) as { fork: { config: Record<string, unknown> } }).fork.config;
    };

    const on = await configOfFork(host.createProvider("on", "on").withOwnMcpServers(true));
    const off = await configOfFork(host.createProvider("off", "off"));
    await adapter.shutdown();

    Assert.areEqual("{}|{\"browser_use\":false,\"computer_use\":false}", `${JSON.stringify(on["mcp_servers"])}|${JSON.stringify(on["features"])}`);
    Assert.areEqual("{\"node_repl\":{\"enabled\":false}}|{\"plugins\":false,\"apps\":false,\"browser_use\":false,\"computer_use\":false}", `${JSON.stringify(off["mcp_servers"])}|${JSON.stringify(off["features"])}`);
  }

  @TestMethod
  public async turnsOffThePersonsMcpServersInEveryThread(): Promise<void> {
    await using host = new CodexTestHost();
    const servers = { node_repl: { command: "node_repl" }, docs: { url: "https://example.com/mcp", enabled: true } };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MCP_SERVERS: JSON.stringify(servers) });
    const started = new RecordingTurnListener();
    const resumed = new RecordingTurnListener();

    const startResult = await adapter.runTurn(host.createRequest("echo"), started, new AbortController().signal);
    const resumeResult = await adapter.runTurn(host.createRequest("echo", null, "resumable"), resumed, new AbortController().signal);
    const forked = await adapter.forkSession(new ForkRequest(null, host.directory.path, "resumable", "turn-7", new RequestedSettings("codex", null, null)));
    await adapter.shutdown();

    for (const [result, listener] of [[startResult, started], [resumeResult, resumed]] as const) {
      const echoed = JSON.parse(String(listener.texts[0])) as { thread: Record<string, unknown>; configRead: Record<string, unknown> };
      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual(host.directory.path, echoed.configRead["cwd"]);
      Assert.areEqual("{\"node_repl\":{\"enabled\":false},\"docs\":{\"enabled\":false}}", JSON.stringify((echoed.thread["config"] as Record<string, unknown>)["mcp_servers"]));
    }
    Assert.areEqual("fork-resumable-turn-7", forked.nativeSessionId);
  }

  @TestMethod
  public async turnsCodexsPlanToolOnInEveryThreadItStartsResumesOrForks(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const started = new RecordingTurnListener();
    const resumed = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("echo"), started, new AbortController().signal);
      await adapter.forkSession(new ForkRequest(null, host.directory.path, "resumable", "turn-7", new RequestedSettings("codex", null, null)));
      await adapter.runTurn(host.createRequest("echo", null, "resumable"), resumed, new AbortController().signal);
    }
    finally { await adapter.shutdown(); }

    const first = JSON.parse(String(started.texts[0])) as { thread: Record<string, unknown> };
    const second = JSON.parse(String(resumed.texts[0])) as { thread: Record<string, unknown>; resume: Record<string, unknown>; fork: Record<string, unknown> };
    Assert.areEqual("user|user|user", [first.thread, second.resume, second.fork].map(t => String(t["approvalsReviewer"])).join("|"));
    Assert.areEqual(Array(3).fill("{\"update_plan\":{\"enabled\":true}}").join("|"),
      [first.thread, second.thread, second.fork].map(t => JSON.stringify((t["config"] as Record<string, unknown>)["tools"])).join("|"));
  }

  @TestMethod
  public async failsTheTurnAndTheForkWhenTheConfigurationCannotBeRead(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MCP_SERVERS: "fail" });

    const result = await adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
    await Assert.throwsAsync(() => adapter.forkSession(new ForkRequest(null, host.directory.path, "resumable", "turn-7", new RequestedSettings("codex", null, null))),
      AppServerException);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("config/read: config unreadable (code -32000)", result.error);
  }

  @TestMethod
  public async forksThreadsThroughATurn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none" });
    const fork = async (threadId: string): Promise<string> => {
      const forked = await adapter.forkSession(new ForkRequest(null, host.directory.path, threadId, "turn-7", new RequestedSettings("codex", null, "low")));
      return JSON.stringify([forked.kind, forked.providerId, forked.nativeSessionId, forked.resumeAt]);
    };

    Assert.isTrue(adapter.descriptor.supportsResume);
    Assert.isTrue(adapter.descriptor.supportsFork);
    Assert.areEqual(JSON.stringify(["codex", null, "fork-resumable-turn-7", null]), await fork("resumable"));
    Assert.areEqual(JSON.stringify(["codex", null, "fork-archived-turn-7", null]), await fork("archived"));
    await Assert.throwsAsync(() => fork("gone"), AppServerException);
    await adapter.shutdown();
  }

  @TestMethod
  public async resumesOrRestartsNativeSessions(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none" });
    const resumed = new RecordingTurnListener();
    const restarted = new RecordingTurnListener();

    const unarchived = new RecordingTurnListener();
    const stuck = new RecordingTurnListener();

    const resumedResult = await adapter.runTurn(host.createRequest("fail", null, "resumable"), resumed, new AbortController().signal);
    const restartedResult = await adapter.runTurn(host.createRequest("fail", null, "gone"), restarted, new AbortController().signal);
    const unarchivedResult = await adapter.runTurn(host.createRequest("fail", null, "archived"), unarchived, new AbortController().signal);
    const stuckResult = await adapter.runTurn(host.createRequest("fail", null, "stuck"), stuck, new AbortController().signal);
    const busy = new RecordingTurnListener();
    const jammed = new RecordingTurnListener();
    const busyResult = await adapter.runTurn(host.createRequest("fail", null, "busy"), busy, new AbortController().signal);
    const jammedResult = await adapter.runTurn(host.createRequest("fail", null, "jammed"), jammed, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual("busy", busyResult.nativeSessionId);
    Assert.isTrue(busy.starts[0]?.resumedNativeSession ?? false);
    Assert.areEqual(0, busy.texts.filter(t => t.includes("could not be resumed")).length);
    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "jammed", false, true]),
      JSON.stringify([jammedResult.outcome, jammedResult.nativeSessionId, jammedResult.isSent, jammedResult.isSessionUnopened]),
      CodexAdapterTests.reasonOf(jammedResult));
    Assert.isTrue(jammedResult.error?.includes("active writer") ?? false, String(jammedResult.error));
    Assert.areEqual(0, jammed.starts.length + jammed.texts.length);
    Assert.areEqual(1, host.programs.started.length);
    Assert.isTrue((host.programs.started[0]?.processId ?? 0) > 0);
    Assert.areEqual(process.execPath, host.programs.started[0]?.executable);
    Assert.areEqual(host.programs.started[0]?.processId, host.programs.ended[0]);

    Assert.areEqual("archived", unarchivedResult.nativeSessionId);
    Assert.isTrue(unarchived.starts[0]?.resumedNativeSession ?? false);
    Assert.areEqual(0, unarchived.texts.filter(t => t.includes("could not be resumed")).length);
    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "stuck", false, true]),
      JSON.stringify([stuckResult.outcome, stuckResult.nativeSessionId, stuckResult.isSent, stuckResult.isSessionUnopened]),
      CodexAdapterTests.reasonOf(stuckResult));
    Assert.isTrue(stuckResult.error?.includes("cannot unarchive") ?? false, String(stuckResult.error));
    Assert.areEqual(0, stuck.starts.length + stuck.texts.length);

    Assert.areEqual("resumable", resumedResult.nativeSessionId);
    Assert.isTrue(resumed.starts[0]?.resumedNativeSession ?? false);
    Assert.areEqual(TurnOutcome.Failed, resumedResult.outcome, CodexAdapterTests.reasonOf(resumedResult));
    Assert.areEqual("boom", resumedResult.error);
    Assert.areEqual("thread-1", restartedResult.nativeSessionId);
    Assert.isFalse(restarted.starts[0]?.resumedNativeSession ?? true);
    Assert.areEqual("The native session could not be resumed, so a fresh one was started: thread/resume: thread not found (code -32602)", restarted.texts[0]);
    Assert.areEqual(JSON.stringify({ source: "resume", nativeSessionId: "gone" }), JSON.stringify(restarted.details[0]?.payload));
  }

  @TestMethod
  @TestData(false, "thread not found")
  @TestData(true, "Codex reported the error ")
  public async givesASessionUpWhenAnAppServerOfItsOwnSaysThatItIsGone(isKeyed: boolean, reason: string): Promise<void> {
    await using host = new CodexTestHost();
    const provider = isKeyed ? host.createProvider().withApiKey("k1") : host.createProvider();
    const adapter = isKeyed ? CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), host.environment, host.programs.wrap(host.starter))
      : host.createAdapter();
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("complete", provider, "vanishing"), listener, new AbortController().signal);
    await adapter.shutdown();

    const [note] = listener.details;
    Assert.areEqual(`${TurnOutcome.Completed} thread-1`, `${result.outcome} ${result.nativeSessionId}`, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(JSON.stringify([false]), JSON.stringify(listener.starts.map(t => t.resumedNativeSession)));
    Assert.isTrue(note?.text.includes(reason) ?? false, note?.text);
    Assert.areEqual(JSON.stringify({ source: "resume", nativeSessionId: "vanishing" }), JSON.stringify(note?.payload));
    Assert.areEqual(3, host.programs.started.length);
  }

  @TestMethod
  @TestData("gone")
  @TestData("vanishing")
  public async keepsASessionThatCodexDoesNotFindWhileTheChatsFolderIsMissing(threadId: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const asked = host.createRequest("complete", host.createProvider(), threadId);
    const request = new TurnRequest(asked.provider, host.directory.resolve("unmounted"), asked.prompt, asked.requested, threadId);
    const listener = new RecordingTurnListener();

    const failed = await adapter.runTurn(request, listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, threadId, false, true]),
      JSON.stringify([failed.outcome, failed.nativeSessionId, failed.isSent, failed.isSessionUnopened]), CodexAdapterTests.reasonOf(failed));
    Assert.isTrue(failed.error?.includes("thread not found") ?? false, String(failed.error));
    Assert.areEqual(0, listener.starts.length + listener.texts.length);
  }

  @TestMethod
  public async keepsASessionWhenTheAppServerQuotesAnMcpServerThatMissesOneOfItsOwn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_FAIL_METHOD: "thread/resume",
      TEAMRUN_FAKE_CODEX_FAIL_TEXT: "required MCP servers failed to initialize: docs: Session not found" });
    const listener = new RecordingTurnListener();

    const failed = await adapter.runTurn(host.createRequest("complete", null, "resumable"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "resumable", false, true]),
      JSON.stringify([failed.outcome, failed.nativeSessionId, failed.isSent, failed.isSessionUnopened]), CodexAdapterTests.reasonOf(failed));
    Assert.isTrue(failed.error?.includes("docs: Session not found") ?? false, String(failed.error));
    Assert.areEqual(0, listener.starts.length + listener.texts.length);
  }

  @TestMethod
  @TestData("the server is busy")
  @TestData("thread not found: resumable")
  public async endsAsStoppedWithoutASecondTryOrANewSessionWhenItIsStoppedWhileCodexFailsToOpenItsSession(reason: string): Promise<void> {
    await using host = new CodexTestHost();
    const provider = host.createProvider();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_HOLD_METHOD: "thread/resume", TEAMRUN_FAKE_CODEX_FAIL_METHOD: "thread/resume",
      TEAMRUN_FAKE_CODEX_FAIL_ONCE: "1", TEAMRUN_FAKE_CODEX_FAIL_TWICE: "1", TEAMRUN_FAKE_CODEX_FAIL_TEXT: reason });
    const listener = new RecordingTurnListener();
    const stop = new AbortController();
    mkdirSync(provider.profileDir, { recursive: true });
    writeFileSync(join(provider.profileDir, "fail-next"), String.empty);

    const running = adapter.runTurn(host.createRequest("complete", provider, "resumable"), listener, stop.signal);
    await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "method-held")), running);
    stop.abort();
    writeFileSync(join(provider.profileDir, "method-release"), String.empty);
    const stopped = await running;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, "resumable", null, false, false]),
      JSON.stringify([stopped.outcome, stopped.nativeSessionId, stopped.error, stopped.isSent, stopped.isSessionUnopened]));
    Assert.areEqual(JSON.stringify([true, false]), JSON.stringify(["failed-once", "failed-twice"].map(t => existsSync(join(provider.profileDir, t)))));
    Assert.areEqual(0, listener.starts.length + listener.texts.length);
  }

  @TestMethod
  public async asksOnceMoreForASessionTheAppServerFailedToOpen(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none" });
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("complete", null, "flaky"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(`${TurnOutcome.Completed} flaky`, `${result.outcome} ${result.nativeSessionId}`, CodexAdapterTests.reasonOf(result));
    Assert.isTrue(listener.starts[0]?.resumedNativeSession ?? false);
    Assert.areEqual(0, CodexAdapterTests.resumeNotesOf(listener).length);
    Assert.areEqual(1, host.programs.started.length);
  }

  @TestMethod
  public async resumesAndForksAThreadWhoseHistoryIsOverTheMessageLimit(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none" });
    const listener = new RecordingTurnListener();
    const settings = new RequestedSettings("codex", null, "low");

    const result = await adapter.runTurn(host.createRequest("complete", null, "long"), listener, new AbortController().signal);
    const forked = await adapter.forkSession(new ForkRequest(null, host.directory.path, "long", "turn-7", settings));
    const command = await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "long"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("long", result.nativeSessionId);
    Assert.isTrue(listener.starts[0]?.resumedNativeSession ?? false);
    Assert.areEqual(0, listener.texts.filter(t => t.includes("could not be resumed")).length);
    Assert.areEqual("fork-long,fork-long", [forked.nativeSessionId, command.nativeSessionId].join(","));
    Assert.areEqual(1, host.programs.started.length);
  }

  @TestMethod
  public async keepsASessionWhenAnotherTeammatesStopsTheSharedAppServerAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const kept = new RecordingTurnListener();
    const lost = new RecordingTurnListener();

    const keeping = adapter.runTurn(host.createRequest("complete", provider, "steps-1-wait"), kept, new AbortController().signal);
    await CodexAdapterTests.triedAsync(provider, "steps-1-wait", 1, keeping);
    const losing = await adapter.runTurn(host.createRequest("complete", provider, "crashing"), lost, new AbortController().signal);
    const result = await keeping;
    const clients = adapter.clientCount;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([true, true, false]), JSON.stringify([2, 3, 4].map(t => existsSync(join(provider.profileDir, `steps-1-wait.${t}`)))));
    Assert.areEqual(`${TurnOutcome.Completed} steps-1-wait`, `${result.outcome} ${String(result.nativeSessionId)}`, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(JSON.stringify([true]), JSON.stringify(kept.starts.map(t => t.resumedNativeSession)));
    Assert.areEqual(0, CodexAdapterTests.resumeNotesOf(kept).length);
    Assert.areEqual(`${TurnOutcome.Failed} crashing true`,
      `${losing.outcome} ${losing.nativeSessionId} ${losing.isSessionUnopened}`, CodexAdapterTests.reasonOf(losing));
    Assert.areEqual(0, lost.starts.length + CodexAdapterTests.resumeNotesOf(lost).length);
    Assert.areEqual(1, clients);
    Assert.areEqual(4, host.programs.started.length);
    Assert.areEqual(4, host.programs.ended.length);
  }

  @TestMethod
  public async failsWithItsSessionKeptWhenTheSharedAppServerStopsAgainAfterTheTrialAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    const request = host.createRequest("complete", host.createProvider(), "steps-1-stop-open-stop");
    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.isTrue(result.error?.includes("exited (code 3") ?? false, String(result.error));
    Assert.areEqual("steps-1-stop-open-stop false", `${String(result.nativeSessionId)} ${String(result.isSent)}`);
    Assert.areEqual(0, CodexAdapterTests.resumeNotesOf(listener).length);
    Assert.areEqual(0, listener.starts.length);
    Assert.areEqual(3, host.programs.started.length);
  }

  @TestMethod
  @TestData("model/list", "high")
  @TestData("config/read", null)
  public async keepsTheSessionOfATurnThatFailsWhenTheAppServerStopsBeforeTheResumeIsSentAsync(method: string, effort: string | null): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STOP_METHOD: method });
    const settings = new RequestedSettings("codex", null, effort);
    const compaction = new TurnRequest(host.createProvider(), host.directory.path, "compact", settings, "resumable", [], null, null, {}, true);

    const result = await adapter.runTurn(compaction, new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(`${TurnOutcome.Failed} resumable false`,
      `${result.outcome} ${String(result.nativeSessionId)} ${String(result.isSent)}`, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(1, host.programs.started.length);
  }

  @TestMethod
  @TestData("steps-1-stop-open-stop-stop-open-stop", `${TurnOutcome.Failed} 0,${TurnOutcome.Failed} 0`)
  @TestData("steps-1-stop-open-stop-open-stop-open-stop", `${TurnOutcome.Failed} 0,${TurnOutcome.Completed} 0,${TurnOutcome.Failed} 0`)
  public async keepsASessionTheSharedAppServerStopsUnderAfterTheTrialHoweverOftenAsync(threadId: string, expected: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();

    const replies: string[] = [];
    const results: TurnResult[] = [];
    while (replies.length < expected.split(",").length) {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(host.createRequest("complete", provider, threadId), listener, new AbortController().signal);
      Assert.areEqual(threadId, result.nativeSessionId);
      Assert.areEqual(result.outcome === TurnOutcome.Failed, result.isSessionUnopened, CodexAdapterTests.reasonOf(result));
      replies.push(`${result.outcome} ${CodexAdapterTests.resumeNotesOf(listener).length}`);
      results.push(result);
    }
    await adapter.shutdown();

    Assert.areEqual(expected, replies.join(), CodexAdapterTests.reasonOf(...results));
  }

  @TestMethod
  @TestData("model/list", "high", false)
  @TestData("config/read", null, false)
  @TestData("config/read", null, true)
  public async keepsASessionWhenTheAppServerStopsBeforeTheResumeIsSentAsync(method: string, effort: string | null, isolated: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STOP_METHOD: method });
    const listener = new RecordingTurnListener();
    const request = new TurnRequest(host.createProvider(), host.directory.path, "complete", new RequestedSettings("codex", null, effort), "resumable", [], null,
      null, {}, false, null, [], null, () => false, SharedMcpValues.none, null, isolated);

    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(`${TurnOutcome.Completed} resumable`, `${result.outcome} ${String(result.nativeSessionId)}`, CodexAdapterTests.reasonOf(result));
    Assert.isTrue(listener.starts[0]?.resumedNativeSession ?? false);
    Assert.areEqual(0, CodexAdapterTests.resumeNotesOf(listener).length);
    Assert.areEqual(3, host.programs.started.length);
  }

  @TestMethod
  public async triesAtMostThreeSessionsAtOnceAfterASharedAppServerStopsAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const threads = [1, 2, 3, 4].map(t => `steps-${t}-wait-hold`);
    const held = (): readonly string[] => threads.filter(t => existsSync(join(provider.profileDir, `${t}.held`)));
    const settings = new RequestedSettings("codex", null, null);
    const compaction = new TurnRequest(provider, host.directory.path, "compact", settings, "crashing", [], null, null, {}, true);

    const running = Promise.all(threads.map(t => adapter.runTurn(host.createRequest("complete", provider, t), new RecordingTurnListener(),
      new AbortController().signal)));
    for (const thread of threads)
      await CodexAdapterTests.triedAsync(provider, thread, 1, running);
    await adapter.runTurn(compaction, new RecordingTurnListener(), new AbortController().signal);
    await Wait.untilOrSettled(() => held().length === Resources.codexTrialLimit, running);
    const atOnce = [held().length, host.programs.started.length];
    threads.forEach(t => writeFileSync(join(provider.profileDir, `${t}.held-release`), String.empty));
    const results = await running;
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([3, 4]), JSON.stringify(atOnce));
    Assert.areEqual(JSON.stringify(threads), JSON.stringify(results.map(t => t.nativeSessionId)), CodexAdapterTests.reasonOf(...results));
    Assert.areEqual(6, host.programs.started.length);
  }

  @TestMethod
  public async givesATrialsPlaceToTheNextOnceItsAppServerHasExitedWhileAProgramItLeftHoldsItsOutputAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_LEAVES_HOLDER: "1" });
    const provider = host.createProvider();
    const threads = [1, 2, 3, 4].map(t => `steps-${t}-wait-hold`);
    const held = (): readonly string[] => threads.filter(t => existsSync(join(provider.profileDir, `${t}.held`)));
    const settings = new RequestedSettings("codex", null, null);
    const compaction = new TurnRequest(provider, host.directory.path, "compact", settings, "crashing", [], null, null, {}, true);
    const holders = join(provider.profileDir, "holders");
    try {
      const running = Promise.all(threads.map(t => adapter.runTurn(host.createRequest("complete", provider, t), new RecordingTurnListener(),
        new AbortController().signal)));
      for (const thread of threads)
        await CodexAdapterTests.triedAsync(provider, thread, 1, running);
      await adapter.runTurn(compaction, new RecordingTurnListener(), new AbortController().signal);
      await Wait.untilOrSettled(() => held().length === Resources.codexTrialLimit, running);
      const atOnce = held().length;
      threads.forEach(t => writeFileSync(join(provider.profileDir, `${t}.held-release`), String.empty));
      const results = await running;
      const areHeld = TestProgram.readIds(holders).every(t => TestProgram.runs(t));

      Assert.areEqual(Resources.codexTrialLimit, atOnce);
      Assert.areEqual(JSON.stringify(threads), JSON.stringify(results.map(t => t.nativeSessionId)), CodexAdapterTests.reasonOf(...results));
      Assert.areEqual(6, TestProgram.readIds(holders).length);
      Assert.isTrue(areHeld);
    }
    finally {
      await adapter.shutdown();
      TestProgram.readIds(holders).forEach(t => TestProgram.end(t));
    }
  }

  @TestMethod
  public async keepsATrialsPlaceUntilItsAppServerHasExitedWhenItsStopIsRefusedAsync(): Promise<void> {
    await using host = new CodexTestHost();
    using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" }, Resources.codexTrialLimit);
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader));
    const provider = host.createProvider();
    const threads = [1, 2, 3, 4].map(t => `steps-${t}-wait-hold`);
    const isHeld = (thread: string): boolean => existsSync(join(provider.profileDir, `${thread}.held`));
    const settings = new RequestedSettings("codex", null, null);
    const compaction = new TurnRequest(provider, host.directory.path, "compact", settings, "crashing", [], null, null, {}, true);
    try {
      const turns = threads.map(t => adapter.runTurn(host.createRequest("complete", provider, t), new RecordingTurnListener(), new AbortController().signal));
      const all = Promise.all(turns);
      for (const thread of threads)
        await CodexAdapterTests.triedAsync(provider, thread, 1, all);
      await adapter.runTurn(compaction, new RecordingTurnListener(), new AbortController().signal);
      await Wait.untilOrSettled(() => threads.filter(isHeld).length === Resources.codexTrialLimit, all);
      const waiting = threads.filter(t => !isHeld(t));
      threads.forEach(t => writeFileSync(join(provider.profileDir, `${t}.held-release`), String.empty));
      await Promise.all(turns.filter((_, index) => !waiting.includes(threads[index] ?? String.empty)));
      const before = [waiting.length, host.programs.started.length, waiting.filter(isHeld).length];
      const trial = host.programs.started[1];
      Assert.isDefined(trial);
      TestProgram.end(trial.processId, "SIGKILL");
      const results = await all;

      Assert.areEqual(JSON.stringify([1, 5, 0]), JSON.stringify(before));
      Assert.areEqual(JSON.stringify(threads), JSON.stringify(results.map(t => t.nativeSessionId)), CodexAdapterTests.reasonOf(...results));
      Assert.areEqual(6, host.programs.started.length);
      Assert.isTrue(starter.refusalsUsed);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData("stop")
  @TestData("shutdown")
  @TestData("release")
  public async endsATrialWithoutAFreshSessionAsync(end: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const listener = new RecordingTurnListener();
    const stop = new AbortController();

    const running = adapter.runTurn(host.createRequest("complete", provider, "steps-1-stop-hold"), listener, stop.signal);
    await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "steps-1-stop-hold.held")), running);
    if (end === "stop")
      stop.abort();
    else
      await (end === "shutdown" ? adapter.shutdown() : adapter.releaseProviderAsync(provider));
    const result = await running;
    await host.programs.endedAt(2);
    await adapter.shutdown();

    Assert.areEqual(`${end === "stop" ? TurnOutcome.Interrupted : TurnOutcome.Failed} steps-1-stop-hold`,
      `${result.outcome} ${String(result.nativeSessionId)}`, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(0, listener.details.length);
    Assert.areEqual(0, adapter.clientCount);
    Assert.areEqual(2, host.programs.started.length);
  }

  @TestMethod
  @TestData("shutdown")
  @TestData("release")
  @TestData("other")
  public async endsATrialWhoseAppServerStillStartsAsync(end: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: "release" });
    const provider = host.createProvider();
    const release = join(provider.profileDir, "initialize-release");
    const heldMark = join(provider.profileDir, "initialize-held");
    const listener = new RecordingTurnListener();

    const running = adapter.runTurn(host.createRequest("complete", provider, "steps-1-hold"), listener, new AbortController().signal);
    await Wait.untilOrSettled(() => existsSync(heldMark), running);
    writeFileSync(release, "ok\n");
    await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "steps-1-hold.held")), running);
    rmSync(release);
    rmSync(heldMark);
    const shared = host.programs.started[0];
    Assert.isDefined(shared);
    TestProgram.end(shared.processId);
    await Wait.untilOrSettled(() => existsSync(heldMark), running);
    const clients = adapter.clientCount;
    const ending = end === "shutdown" ? adapter.shutdown() : adapter.releaseProviderAsync(end === "release" ? provider : host.createProvider("acc-2", "other"));
    writeFileSync(release, "ok\n");
    await ending;
    const result = await running;
    await adapter.shutdown();

    Assert.areEqual(1, clients);
    Assert.areEqual(end === "other" ? TurnOutcome.Completed : TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(0, CodexAdapterTests.resumeNotesOf(listener).length);
    Assert.areEqual(end === "other" ? 3 : 2, host.programs.started.length);
    Assert.areEqual(host.programs.started.length, host.programs.ended.length);
  }

  @TestMethod
  public async endsATrialWhoseAppServerStillStartsAsSoonAsThePersonStopsTheReplyAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const download = new ProcessCommand(process.execPath, [CodexTestHost.FAKE_SERVER_PATH, "app-server", "--session-source", "app-server"]);
    const program = new ChosenAppServerProgram(download, "/downloads/codex-app-server");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: "release" }, undefined, undefined, undefined, null, undefined, undefined,
      program);
    const provider = host.createProvider();
    const release = join(provider.profileDir, "initialize-release");
    const heldMark = join(provider.profileDir, "initialize-held");
    const listener = new RecordingTurnListener();
    const stop = new AbortController();

    const running = adapter.runTurn(host.createRequest("complete", provider, "steps-1-hold"), listener, stop.signal);
    await Wait.untilOrSettled(() => existsSync(heldMark), running);
    writeFileSync(release, "ok\n");
    await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "steps-1-hold.held")), running);
    rmSync(release);
    rmSync(heldMark);
    const shared = host.programs.started[0];
    Assert.isDefined(shared);
    TestProgram.end(shared.processId);
    await Wait.untilOrSettled(() => existsSync(heldMark), running);
    stop.abort();
    const result = await running;
    await host.programs.endedAt(2);
    await host.programs.reachAsync(() => adapter.clientCount === 0, "The trial's app-server was not removed.");
    await adapter.shutdown();

    Assert.areEqual(`${TurnOutcome.Interrupted} steps-1-hold`, `${result.outcome} ${String(result.nativeSessionId)}`, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(0, listener.details.length);
    Assert.areEqual(2, host.programs.started.length);
    Assert.areEqual(String.empty, program.refusals.join("|"));
  }

  @TestMethod
  public async startsTheInstalledAppServerOnceATrialsDownloadedOneHasExitedAfterItsStopAsync(): Promise<void> {
    await using host = new CodexTestHost();
    using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1", TEAMRUN_FAKE_CODEX_INIT: "release" }, 0);
    const release = Promise.withResolvers<void>();
    starter.holds.set(0, release.promise);
    const download = new ProcessCommand(process.execPath, [CodexTestHost.FAKE_SERVER_PATH, "app-server", "--session-source", "app-server"]);
    const program = new ChosenAppServerProgram(download, "/downloads/codex-app-server");
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 20_000, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, null,
      undefined, undefined, host.idleTimer, program));
    const provider = host.createProvider();
    mkdirSync(provider.profileDir, { recursive: true });
    const initialization = join(provider.profileDir, "initialize-release");
    writeFileSync(initialization, "ok\n");

    const running = adapter.runTurn(host.createRequest("complete", provider, "steps-1-wait"), new RecordingTurnListener(), new AbortController().signal);
    await CodexAdapterTests.triedAsync(provider, "steps-1-wait", 1, running);
    writeFileSync(initialization, "fail\n");
    const shared = host.programs.started[0];
    Assert.isDefined(shared);
    TestProgram.end(shared.processId);
    await Wait.untilOrSettled(() => starter.stopsAsked === 1, running);
    writeFileSync(initialization, "ok\n");
    release.resolve();
    const result = await running;
    await adapter.shutdown();
    await host.programs.endedAt(host.programs.started.length);

    Assert.areEqual(`${TurnOutcome.Completed} steps-1-wait`, `${result.outcome} ${String(result.nativeSessionId)}`, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(4, host.programs.started.length);
    Assert.areEqual(1, program.refusals.length);
  }

  @TestMethod
  public async startsNoOtherAppServerBesideATrialsDownloadedOneWhoseStopIsRefusedAsync(): Promise<void> {
    await using host = new CodexTestHost();
    using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1", TEAMRUN_FAKE_CODEX_INIT: "release" }, 1);
    const download = new ProcessCommand(process.execPath, [CodexTestHost.FAKE_SERVER_PATH, "app-server", "--session-source", "app-server"]);
    const program = new ChosenAppServerProgram(download, "/downloads/codex-app-server");
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, null,
      undefined, undefined, host.idleTimer, program));
    const provider = host.createProvider();
    mkdirSync(provider.profileDir, { recursive: true });
    const initialization = join(provider.profileDir, "initialize-release");
    writeFileSync(initialization, "ok\n");
    const held = ["steps-1-wait-hold", "steps-2-wait-hold"];
    const run = (thread: string): Promise<TurnResult> => adapter.runTurn(host.createRequest("complete", provider, thread), new RecordingTurnListener(),
      new AbortController().signal);

    const others = Promise.all(held.map(run));
    for (const thread of held)
      await CodexAdapterTests.triedAsync(provider, thread, 1, others);
    const shared = host.programs.started[0];
    Assert.isDefined(shared);
    TestProgram.end(shared.processId);
    await Wait.untilOrSettled(() => held.every(t => existsSync(join(provider.profileDir, `${t}.held`))), others);
    const last = run("steps-3-wait");
    await CodexAdapterTests.triedAsync(provider, "steps-3-wait", 1, last);
    writeFileSync(initialization, "fail\n");
    const next = host.programs.started[3];
    Assert.isDefined(next);
    TestProgram.end(next.processId);
    const result = await last;
    const started = host.programs.started.length;
    writeFileSync(initialization, "ok\n");
    held.forEach(t => writeFileSync(join(provider.profileDir, `${t}.held-release`), String.empty));
    const results = await others;
    await adapter.shutdown();
    await host.programs.endedAt(host.programs.started.length);

    Assert.areEqual(`${TurnOutcome.Failed} steps-3-wait false`,
      `${result.outcome} ${String(result.nativeSessionId)} ${String(result.isSent)}`, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(5, started);
    Assert.isTrue(starter.refusalsUsed);
    Assert.areEqual(1, program.refusals.length);
    Assert.areEqual(JSON.stringify(held), JSON.stringify(results.map(t => t.nativeSessionId)), CodexAdapterTests.reasonOf(...results));
  }

  @TestMethod
  @TestData("steps-1-wait", "fork-steps-1-wait", 2)
  @TestData("steps-1-wait-stop", null, 2)
  public async forksOnceMoreWhenAnotherTeammateStopsTheSharedAppServerAsync(threadId: string, forked: string | null, trials: number): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const signal = new AbortController().signal;
    const settings = new RequestedSettings("codex", null, null);
    const compaction = new TurnRequest(provider, host.directory.path, "compact", settings, "crashing", [], null, null, {}, true);
    const second = threadId.replace("steps-1", "steps-2");

    const command = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", threadId, provider), new RecordingTurnListener(), signal);
    const session = adapter.forkSession(new ForkRequest(provider, host.directory.path, second, "turn-7", settings)).then(t => t.nativeSessionId, () => null);
    await CodexAdapterTests.triedAsync(provider, threadId, 1, command);
    await CodexAdapterTests.triedAsync(provider, second, 1, session);
    await adapter.runTurn(compaction, new RecordingTurnListener(), signal);
    const result = await command;
    const edited = await session;
    const clients = adapter.clientCount;
    await adapter.shutdown();

    Assert.areEqual(Object.isNull(forked) ? TurnOutcome.Failed : TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(forked ?? threadId, result.nativeSessionId);
    Assert.areEqual(forked?.replace("steps-1", "steps-2") ?? null, edited);
    Assert.areEqual(0, clients);
    Assert.areEqual(1 + trials, host.programs.started.length);
  }

  @TestMethod
  public async endsAForkStoppedWhileItIsTriedAgainAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const stop = new AbortController();

    const forking = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "steps-1-stop-hold", provider), new RecordingTurnListener(), stop.signal);
    await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "steps-1-stop-hold.held")), forking);
    stop.abort();
    const result = await forking;
    await adapter.shutdown();

    Assert.areEqual(`${TurnOutcome.Interrupted} steps-1-stop-hold`, `${result.outcome} ${String(result.nativeSessionId)}`, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(2, host.programs.ended.length);
  }

  @TestMethod
  @TestData("crashing", "exited")
  @TestData("endless", Resources.appServerMessageTooLarge)
  public async keepsASessionTheAppServerStopsUnderOnItsOwnServerToo(threadId: string, reason: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none" });
    const listener = new RecordingTurnListener();
    const request = new TurnRequest(null, host.directory.path, "fail", new RequestedSettings("codex", null, null), threadId, [], null, "complete");

    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    const again = await adapter.runTurn(request, listener, new AbortController().signal);
    await adapter.shutdown();

    const kept = JSON.stringify([TurnOutcome.Failed, threadId, false, true]);
    Assert.areEqual([kept, kept].join("|"),
      [result, again].map(t => JSON.stringify([t.outcome, t.nativeSessionId, t.isSent, t.isSessionUnopened])).join("|"),
      CodexAdapterTests.reasonOf(result, again));
    Assert.isTrue(result.error?.includes(reason) ?? false, String(result.error));
    Assert.areEqual(0, listener.starts.length + listener.texts.length);
    Assert.areEqual(4, host.programs.started.length);
  }

  @TestMethod
  public async failsWithoutANoteWhenTheFreshStartStopsTheAppServer(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none", TEAMRUN_FAKE_CODEX_THREAD_START: "crash" });
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("complete", null, "gone"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.isTrue(result.error?.includes("exited (code 4") ?? false, String(result.error));
    Assert.areEqual(JSON.stringify([false, false]), JSON.stringify([result.isSent, result.isSessionUnopened]), CodexAdapterTests.reasonOf(result));
    Assert.areEqual(0, listener.details.filter(t => t.text.startsWith(Resources.formatResumeFailed(String.empty))).length);
    Assert.areEqual(0, listener.starts.length);
    Assert.areEqual(1, host.programs.started.length);
  }

  @TestMethod
  public async failsACompactionWhoseAppServerStopsDuringTheResume(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "none" });
    const listener = new RecordingTurnListener();
    const request = new TurnRequest(null, host.directory.path, "compact", new RequestedSettings("codex", null, null), "crashing", [], null, null, {}, true);

    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.isTrue(result.error?.includes("thread/resume") === true || result.error?.includes("exited") === true, String(result.error));
    Assert.areEqual(0, listener.details.length);
    Assert.areEqual(1, host.programs.started.length);
  }

  @TestMethod
  public async routesApprovalsToTheListenerIncludingATeamRunProviderChecksMcpApproval(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisions.push("accept", "decline", "acceptForSession");
    listener.defaultDecision = "accept";

    const result = await adapter.runTurn(host.createRequest("approve"), listener, new AbortController().signal);
    await adapter.shutdown();

    const answers = JSON.parse(String(listener.texts.at(-1))) as { result: unknown; error: { message: string } | null }[];
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(5, listener.asks.length);
    Assert.areEqual(ApprovalKind.Command, listener.asks[0]?.kind);
    Assert.areEqual("commandExecution", listener.asks[0]?.nativeKind);
    Assert.areEqual("thread-1:cmd-1:1", listener.asks[0]?.providerRequestId);
    Assert.areEqual("Run command: rm -rf build", listener.asks[0]?.summary);
    Assert.areEqual("Run command: (unknown command)", listener.asks[1]?.summary);
    Assert.areEqual("Apply file changes: apply (grant root D:/work)", listener.asks[2]?.summary);
    Assert.areEqual("Apply file changes", listener.asks[3]?.summary);
    Assert.areEqual("{\"decision\":\"accept\"}", JSON.stringify(answers[0]?.result));
    Assert.areEqual("{\"decision\":\"decline\"}", JSON.stringify(answers[1]?.result));
    Assert.areEqual("{\"decision\":\"acceptForSession\"}", JSON.stringify(answers[2]?.result));
    Assert.areEqual("{\"decision\":\"accept\"}", JSON.stringify(answers[3]?.result));
    Assert.areEqual("{\"answers\":{}}", JSON.stringify(answers[4]?.result));
    Assert.areEqual("TeamRun does not handle the server request item/permissions/requestApproval.", answers[5]?.error?.message);
    Assert.areEqual("TeamRun does not handle the server request item/commandExecution/requestApproval.", answers[6]?.error?.message);
    Assert.areEqual("TeamRun does not handle the server request item/commandExecution/requestApproval.", answers[7]?.error?.message);
    Assert.areEqual(ApprovalKind.Tool, listener.asks[4]?.kind);
    Assert.areEqual("thread-1:check-1:5|Allow the teamrun MCP server to run tool \"teamrun_check_provider\"? (provider_id: a1)",
      [listener.asks[4]?.providerRequestId, listener.asks[4]?.summary].join("|"));
    Assert.areEqual(JSON.stringify({ server: "teamrun", message: "Allow the teamrun MCP server to run tool \"teamrun_check_provider\"?", tool: "Check a provider",
      arguments: { provider_id: "a1" } }), JSON.stringify(listener.asks[4]?.payload));
    Assert.areEqual("{\"action\":\"accept\",\"content\":{},\"_meta\":null}", JSON.stringify(answers[8]?.result));
  }

  @TestMethod
  public async marksOnlyTheItemThePersonDeclinedNotOneCodexDeclinesBecauseTheReplyStoppedWhileItsApprovalWaited(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const ask = listener.onApprovalRequested.bind(listener);
    listener.onApprovalRequested = (approval, signal): Promise<string> =>
      approval.kind === ApprovalKind.FileChange ? Promise.reject(new Error("The reply was stopped.")) : ask(approval, signal);
    listener.decisions.push("decline");

    const result = await adapter.runTurn(host.createRequest("declines"), listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(JSON.stringify([["cmd-d", true], ["fc-s", false]]),
      JSON.stringify(listener.details.filter(t => t.kind !== DetailKind.Text).map(t => [t.providerItemId, JSON.stringify(t.payload).includes("\"denied\":true")])));
  }

  @TestMethod
  public async reportsListenerRefusalsAsDeclinedRequests(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.decisionFailure = new Error("cancelled by the user");

    const result = await adapter.runTurn(host.createRequest("approve"), listener, new AbortController().signal);
    await adapter.shutdown();

    const answers = JSON.parse(String(listener.texts.at(-1))) as { error: { message: string } | null }[];
    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("cancelled by the user", answers[0]?.error?.message);
  }

  @TestMethod
  public async interruptsACompactionStoppedBeforeItsTurnStarted(): Promise<void> {
    await using host = new CodexTestHost();
    const received = host.directory.resolve("compaction-received");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_HOLD_COMPACT: received });
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    const request = (resume: string, compacts: boolean): TurnRequest => new TurnRequest(null, host.directory.path, "role-payload context",
      new RequestedSettings("codex", null, null), resume, [], null, null, {}, compacts);
    try {
      const running = adapter.runTurn(request("resumable", true), listener, controller.signal);
      await Wait.untilOrSettled(() => existsSync(received), running);
      controller.abort();
      await adapter.listModels(null);
      const result = await running;
      const next = new RecordingTurnListener();
      await adapter.runTurn(request("resumable", false), next, new AbortController().signal);
      const counted = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("interrupts"), counted, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Interrupted, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual("turn-1", result.nativeTurnId);
      Assert.areEqual("[]", JSON.stringify(JSON.parse(next.details.find(t => t.kind === DetailKind.Text)!.text).archives));
      Assert.areEqual("1", counted.details.find(t => t.kind === DetailKind.Text)?.text);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async sendsNoCompactionForOneStoppedAsItsSessionStarts(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new StartStoppingListener();
    const request = (compacts: boolean): TurnRequest => new TurnRequest(null, host.directory.path, "role-payload context",
      new RequestedSettings("codex", null, null), "resumable", [], null, null, {}, compacts);

    const stopped = await adapter.runTurn(request(true), listener, listener.stop.signal);
    const next = await adapter.runTurn(request(false), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, "resumable", null, false]),
      JSON.stringify([stopped.outcome, stopped.nativeSessionId, stopped.nativeTurnId, stopped.isSent]), CodexAdapterTests.reasonOf(stopped));
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "turn-1"]), JSON.stringify([next.outcome, next.nativeTurnId]), CodexAdapterTests.reasonOf(next));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async endsARefusedReplyAtOnceWhenItIsStoppedWhileItsAccountIsRead(compacts: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const provider = host.createProvider();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "hang", TEAMRUN_FAKE_CODEX_THREAD_PROVIDER: "corp",
      TEAMRUN_FAKE_CODEX_REFUSE_COMPACT: "1" });
    const controller = new AbortController();
    const request = new TurnRequest(provider, host.directory.path, "keyRefused",
      new RequestedSettings("codex", null, null), "resumable", [], null, null, {}, compacts);

    const running = adapter.runTurn(request, new RecordingTurnListener(), controller.signal);
    await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "account-read")), running);
    controller.abort();
    const result = await host.programs.resultAsync(running, "The stopped reply still waited for the account.");
    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, "turn-1", null, null]),
      JSON.stringify([result.outcome, result.nativeTurnId, result.error, result.action]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async namesTheModelProviderThatRefusedAReplyOnceItsAccountStaysUnreadForItsLimit(compacts: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const provider = host.createProvider();
    const timer = new ManualTimer();
    const log = new RecordingLog();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "hang", TEAMRUN_FAKE_CODEX_THREAD_PROVIDER: "corp",
      TEAMRUN_FAKE_CODEX_REFUSE_COMPACT: "1" }, host.command, host.timings, timer, log);
    const request = new TurnRequest(provider, host.directory.path, "keyRefused",
      new RequestedSettings("codex", null, null), "resumable", [], null, null, {}, compacts);

    const running = adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal);
    await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, "account-read")) && timer.pending === 1, running);
    timer.advance(host.timings.accountTimeout - 1);
    const waiting = timer.pending;
    timer.advance(1);
    const result = await running;

    Assert.areEqual(1, waiting);
    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.formatCodexModelProviderRefused("corp", "unexpected status 401 Unauthorized"), null]),
      JSON.stringify([result.outcome, result.error, result.action]));
    Assert.areEqual(1, log.lines.filter(t => t.includes(Resources.formatAppServerTimedOut("account/read"))).length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async readsNoAccountForATurnThatIsntRefused(compacts: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const provider = host.createProvider();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "hang", TEAMRUN_FAKE_CODEX_THREAD_PROVIDER: "corp" });
    const request = new TurnRequest(provider, host.directory.path, "echo",
      new RequestedSettings("codex", null, null), "resumable", [], null, null, {}, compacts);

    const result = await adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.isFalse(existsSync(join(provider.profileDir, "account-read")));
  }

  @TestMethod
  public async interruptsOnAbort(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_HOLD_TURN_START: "1" });
    const controller = new AbortController();
    const listener = new RecordingTurnListener();

    const running = adapter.runTurn(host.createRequest("hold"), listener, controller.signal);
    await Wait.untilOrSettled(() => listener.details.length === 1, running);
    controller.abort();
    await adapter.listModels(null);
    const result = await running;
    const counted = new RecordingTurnListener();
    await adapter.runTurn(host.createRequest("interrupts"), counted, new AbortController().signal);
    const preAborted = await adapter.runTurn(host.createRequest("hold"), new RecordingTurnListener(), AbortSignal.abort());
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.isNull(result.error);
    Assert.areEqual("1", counted.details.find(t => t.kind === DetailKind.Text)?.text);
    Assert.areEqual(TurnOutcome.Interrupted, preAborted.outcome, CodexAdapterTests.reasonOf(preAborted));
  }

  @TestMethod
  public async sendsNoTurnForATurnStoppedWhileItWaitsForTheTurnRunningOnItsThread(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const holding = new AbortController();
    const waiting = new AbortController();
    const listener = new RecordingTurnListener();
    const next = new RecordingTurnListener();
    const counted = new RecordingTurnListener();
    try {
      const threadId = (await adapter.runTurn(host.createRequest("echo"), new RecordingTurnListener(), new AbortController().signal)).nativeSessionId;
      const held = adapter.runTurn(host.createRequest("hold", null, threadId), listener, holding.signal);
      await Wait.untilOrSettled(() => listener.details.length === 1, held);
      const stopped = adapter.runTurn(host.createRequest("echo", null, threadId), next, waiting.signal);
      await host.programs.untilAsync(() => log.lines.some(t => t.includes(Resources.formatCodexTurnAwaitsThread(String(threadId)))), "The log did not say the turn awaits the thread.");
      waiting.abort();
      const result = await stopped;
      const preAborted = await adapter.runTurn(host.createRequest("echo", null, threadId), new RecordingTurnListener(), AbortSignal.abort());
      holding.abort();
      await held;
      await adapter.runTurn(host.createRequest("interrupts"), counted, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Interrupted, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual(threadId, result.nativeSessionId);
      Assert.areEqual(TurnOutcome.Interrupted, preAborted.outcome, CodexAdapterTests.reasonOf(preAborted));
      Assert.areEqual(0, next.starts.length);
      Assert.areEqual("1", counted.details.find(t => t.kind === DetailKind.Text)?.text);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsATurnAfterOneStoppedWhileItWaitedOnlyOnceTheTurnRunningOnTheThreadEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const holding = new AbortController();
    const waiting = new AbortController();
    const listener = new RecordingTurnListener();
    const next = new RecordingTurnListener();
    try {
      const threadId = String((await adapter.runTurn(host.createRequest("echo"), new RecordingTurnListener(), new AbortController().signal)).nativeSessionId);
      const awaits = (): number => log.lines.filter(t => t.includes(Resources.formatCodexTurnAwaitsThread(threadId))).length;
      const held = adapter.runTurn(host.createRequest("hold", null, threadId), listener, holding.signal);
      await Wait.untilOrSettled(() => listener.details.length === 1, held);
      const stopped = adapter.runTurn(host.createRequest("echo", null, threadId), new RecordingTurnListener(), waiting.signal);
      await host.programs.untilAsync(() => awaits() === 1, "The log did not say the stopped turn awaits the thread.");
      waiting.abort();
      await stopped;
      const running = adapter.runTurn(host.createRequest("echo", null, threadId), next, new AbortController().signal);
      await host.programs.untilAsync(() => awaits() === 2, "The log did not say the next turn awaits the thread.");
      const during = next.starts.length;
      holding.abort();
      await held;
      const result = await running;

      Assert.areEqual(0, during);
      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual(1, next.starts.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async countsATurnStoppedWhileItWaitsForAnotherTurnOnItsThreadAsUnsent(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const holding = new AbortController();
    const waiting = new AbortController();
    const listener = new RecordingTurnListener();
    const stoppedListener = new RecordingTurnListener();
    try {
      const threadId = String((await adapter.runTurn(host.createRequest("echo"), new RecordingTurnListener(), new AbortController().signal)).nativeSessionId);
      const held = adapter.runTurn(host.createRequest("hold", null, threadId), listener, holding.signal);
      await Wait.untilOrSettled(() => listener.details.length === 1, held);
      const stopping = adapter.runTurn(host.createRequest("echo", null, threadId), stoppedListener, waiting.signal);
      await host.programs.untilAsync(() => log.lines.some(t => t.includes(Resources.formatCodexTurnAwaitsThread(threadId))), "The log did not say the stopped turn awaits the thread.");
      waiting.abort();
      const stopped = await stopping;
      holding.abort();
      await held;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, threadId, false, 0]),
        JSON.stringify([stopped.outcome, stopped.nativeSessionId, stopped.isSent, stoppedListener.starts.length]), CodexAdapterTests.reasonOf(stopped));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsATurnThatWaitedOnTheThreadWithItsNewModelAndEffortOnlyOnceTheTurnRunningThereWithItsOwnEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels }, host.command, host.timings, undefined,
      log);
    const holding = new AbortController();
    const listener = new RecordingTurnListener();
    const next = new RecordingTurnListener();
    try {
      const threadId = String((await adapter.runTurn(host.createRequest("echo"), new RecordingTurnListener(), new AbortController().signal)).nativeSessionId);
      const held = adapter.runTurn(host.createRequest("hold", null, threadId, "gpt-astra", "xhigh"), listener, holding.signal);
      await Wait.untilOrSettled(() => listener.details.length === 1, held);
      const changed = adapter.runTurn(host.createRequest("collaboration", null, threadId, "gpt-5.6-sol", "high"), next, new AbortController().signal);
      await host.programs.untilAsync(() => log.lines.some(t => t.includes(Resources.formatCodexTurnAwaitsThread(threadId))), "The log did not say the changed turn awaits the thread.");
      const during = next.starts.length;
      holding.abort();
      const ended = await held;
      const result = await changed;

      Assert.areEqual(0, during);
      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, threadId, TurnOutcome.Completed, threadId]),
        JSON.stringify([ended.outcome, ended.nativeSessionId, result.outcome, result.nativeSessionId]), CodexAdapterTests.reasonOf(ended, result));
      Assert.areEqual(JSON.stringify({ model: "gpt-5.6-sol", effort: "high", serviceTier: null }), JSON.stringify(JsonReader.parse(next.texts.join("")).toJson()["turnSettings"]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async sendsNoTurnForATurnStoppedWhileItOpensItsThread(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new ResumeNoteStoppingListener();
    const next = new RecordingTurnListener();
    const request = (resume: string, token: string): TurnRequest => new TurnRequest(null, host.directory.path, "role-payload",
      new RequestedSettings("codex", null, null), resume, [], null, null, { TEAMRUN_SENDER_TOKEN: token });
    try {
      const result = await adapter.runTurn(request("gone", "t1"), listener, listener.stop.signal);
      const followed = await adapter.runTurn(request("thread-1", "t2"), next, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, "thread-1", null, false]),
        JSON.stringify([result.outcome, result.nativeSessionId, result.error, result.isSent]));
      Assert.areEqual(0, listener.starts.length);
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "thread-1", "turn-1"]),
        JSON.stringify([followed.outcome, followed.nativeSessionId, followed.nativeTurnId]), CodexAdapterTests.reasonOf(followed));
      const payload = JsonReader.parse(next.texts.find(t => t.startsWith("{")) ?? String.empty);
      Assert.areEqual("t2", payload.readObject("thread").readObject("config").readNonBlankString("shell_environment_policy.set.TEAMRUN_SENDER_TOKEN"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async sendsNoTurnForATurnStoppedWhileItResumesAThreadItsTasksHoldAndRunsTheNextOneThere(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_RESUME: "endsTasks" });
    const first = new RecordingTurnListener();
    const listener = new RecordingTurnListener();
    const stop = new AbortController();
    try {
      await adapter.runTurn(host.createRequest("background"), first, new AbortController().signal);
      await host.programs.untilAsync(() => first.taskStarts.length === 1, "The listener did not see a task start.");
      const resuming = adapter.runTurn(host.createRequest("echo", null, "thread-1"), listener, stop.signal);
      await host.programs.untilAsync(() => first.taskEnds.length === 1, "The listener did not see a task end.");
      stop.abort();
      await adapter.listOwnMcpServers(null);
      const result = await resuming;
      const followed = await adapter.runTurn(host.createRequest("echo", null, "thread-1"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, "thread-1", false]),
        JSON.stringify([result.outcome, result.nativeSessionId, result.isSent]), CodexAdapterTests.reasonOf(result));
      Assert.areEqual(0, listener.starts.length);
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "thread-1", "turn-2"]),
        JSON.stringify([followed.outcome, followed.nativeSessionId, followed.nativeTurnId]), CodexAdapterTests.reasonOf(followed));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("vanishing", 3)
  @TestData("gone", 1)
  public async sendsNoTurnForATurnStoppedAsItsFreshSessionStartsAfterItsOwnWasLost(threadId: string, servers: number): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const listener = new StartStoppingListener();
    try {
      const result = await adapter.runTurn(host.createRequest("complete", provider, threadId), listener, listener.stop.signal);
      const followed = await adapter.runTurn(host.createRequest("complete", provider, "thread-1"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, "thread-1", null, false]),
        JSON.stringify([result.outcome, result.nativeSessionId, result.error, result.isSent]));
      Assert.areEqual(1, listener.starts.length);
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "thread-1", "turn-1"]),
        JSON.stringify([followed.outcome, followed.nativeSessionId, followed.nativeTurnId]), CodexAdapterTests.reasonOf(followed));
      Assert.areEqual(servers, host.programs.started.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("new", "thread-1", "role-payload", false)
  @TestData("kept", "thread-1", "role-payload", false)
  @TestData("released", "thread-1", "role-payload", false)
  @TestData("released", "thread-1", "/review", false)
  @TestData("released", "thread-1", "/compact", true)
  public async sendsNoTurnForATurnStoppedAsItsStartIsStoredAndLeavesItsThreadToTheNextTurnsOwnToken(thread: string, threadId: string, prompt: string,
    compacts: boolean): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new StartStoppingListener();
    const next = new RecordingTurnListener();
    const request = (text: string, resume: string | null, token: string, compaction: boolean): TurnRequest => new TurnRequest(null, host.directory.path, text,
      new RequestedSettings("codex", null, null), resume, [], null, null, { TEAMRUN_SENDER_TOKEN: token }, compaction,
      null, [], null, undefined, undefined, null, false, text === "/review" ? text : null);
    try {
      const started = thread !== "new";
      if (started)
        await adapter.runTurn(request("echo", null, "t1", false), new RecordingTurnListener(), new AbortController().signal);
      if (thread === "released")
        host.idleTimer.advance(host.timings.idleLimit);
      const result = await adapter.runTurn(request(prompt, started ? threadId : null, "t2", compacts), listener, listener.stop.signal);
      if (thread === "kept")
        host.idleTimer.advance(host.timings.idleLimit);
      const followed = await adapter.runTurn(request("role-payload", threadId, "t3", false), next, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, threadId, null, false]),
        JSON.stringify([result.outcome, result.nativeSessionId, result.error, result.isSent]));
      Assert.areEqual(1, listener.starts.length);
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, threadId, started ? "turn-2" : "turn-1"]),
        JSON.stringify([followed.outcome, followed.nativeSessionId, followed.nativeTurnId]), CodexAdapterTests.reasonOf(followed));
      const payload = JsonReader.parse(next.texts.find(t => t.startsWith("{")) ?? String.empty);
      Assert.areEqual("t3", payload.readObject("thread").readObject("config").readNonBlankString("shell_environment_policy.set.TEAMRUN_SENDER_TOKEN"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async interruptsOnlyATitleTurnStoppedWhileAReplyRunsOnTheSameAppServer(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const replying = new AbortController();
    const reply = adapter.runTurn(host.createRequest("hold"), listener, replying.signal);
    await Wait.untilOrSettled(() => listener.details.length === 1, reply);
    let replyEnded = false;
    void reply.then(() => { replyEnded = true; });
    const asked = host.createRequest("hold");
    const titleListener = new RecordingTurnListener();
    const titling = new AbortController();

    const title = adapter.runTurn(new TurnRequest(null, asked.workingDirectory, asked.prompt, asked.requested, null, [], null, null, {}, false, null, [], null,
      () => false, SharedMcpValues.none, null, true), titleListener, titling.signal);
    await Wait.untilOrSettled(() => titleListener.details.length === 1, title);
    titling.abort();
    const titled = await title;
    const servers = host.programs.started.length;
    const accepted = new RecordingTurnListener();
    await adapter.runTurn(host.createRequest("acceptedInterrupts"), accepted, new AbortController().signal);
    const endedByTitle = replyEnded;
    replying.abort();
    const result = await reply;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Interrupted, titled.outcome, CodexAdapterTests.reasonOf(titled));
    Assert.areEqual(JSON.stringify([{ threadId: titled.nativeSessionId, turnId: titled.nativeTurnId }]), accepted.details.find(t => t.kind === DetailKind.Text)?.text);
    Assert.isFalse(endedByTitle);
    Assert.areEqual(TurnOutcome.Interrupted, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(1, servers);
  }

  @TestMethod
  public async givesUpAfterTheInterruptGrace(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INTERRUPT: "fail" }, host.command, host.refusedInterruptTimings);
    const controller = new AbortController();
    const listener = new RecordingTurnListener();

    const running = adapter.runTurn(host.createRequest("hold"), listener, controller.signal);
    await Wait.untilOrSettled(() => listener.details.length === 1, running);
    controller.abort();
    const result = await running;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome, CodexAdapterTests.reasonOf(result));
  }

  @TestMethod
  public async failsTheTurnWithTheSizeLimitWhenTheAppServerOutgrowsItWithNoRequestWaiting(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter(host.environment, host.command, new ProviderTimings(5000, 5000, 5000, 5000, 1000, 300, 500, 500, 200, 60_000, 20));
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("streamFlood"), listener, new AbortController().signal);
    const texts = [...listener.texts];
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(Resources.appServerMessageTooLarge, result.error);
    Assert.isTrue(texts.includes("Last words"), JSON.stringify(texts));
  }

  @TestMethod
  public async startsTheAppServerAgainForTheNextTurnAfterItOutgrewTheSizeLimitWhetherOrNotItsExitWasSeen(): Promise<void> {
    for (const [prompt, kept] of [["streamFlood", false], ["floodOnStart", true]] as const) {
      await using host = new CodexTestHost();
      const starter = host.programs.wrap(kept ? new KeptRunningStarter(host.starter) : host.starter);
      const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, starter,
        new ProviderTimings(5000, 5000, 5000, 5000, 1000, 300, 500, 500, 200, 60_000, 20), host.versionReader, host.timer));

      const flooded = await adapter.runTurn(host.createRequest(prompt), new RecordingTurnListener(), new AbortController().signal);
      const next = new RecordingTurnListener();
      const result = await adapter.runTurn(host.createRequest("complete", null, flooded.nativeSessionId), next, new AbortController().signal);
      await adapter.shutdown();

      Assert.areEqual(Resources.appServerMessageTooLarge, flooded.error, prompt);
      Assert.areEqual(TurnOutcome.Completed, result.outcome, `${prompt}: ${String(result.error)}`);
      Assert.areEqual(0, next.texts.filter(t => t.includes("is not running")).length, JSON.stringify(next.texts));
      Assert.areEqual(2, host.programs.started.length, prompt);
    }
  }

  @TestMethod
  public async logsAKeyedProvidersNextAppServerInWithTheKeyAfterItsAppServerStoppedWhetherOrNotItsExitWasSeenAsync(): Promise<void> {
    for (const [prompt, kept] of [["streamFlood", false], ["floodOnStart", true]] as const) {
      await using host = new CodexTestHost();
      const starter = host.programs.wrap(kept ? new KeptRunningStarter(host.starter) : host.starter);
      const adapter = CodexAdapterTests.keyedAdapter(host, new NamedApiKeys(), host.environment, starter, host.command,
        new ProviderTimings(5000, 5000, 5000, 5000, 1000, 300, 500, 500, 200, 60_000, 20));
      const keyed = host.createProvider().withApiKey("k1");
      const next = new RecordingTurnListener();
      try {
        const flooded = await adapter.runTurn(host.createRequest(prompt, keyed), new RecordingTurnListener(), new AbortController().signal);
        const result = await adapter.runTurn(host.createRequest("echo", keyed, flooded.nativeSessionId), next, new AbortController().signal);
        const echoed = JsonReader.parse(String(next.texts.find(t => t.startsWith("{"))));

        Assert.areNotEqual(TurnOutcome.Completed, flooded.outcome, `${prompt}: ${CodexAdapterTests.reasonOf(flooded)}`);
        Assert.areEqual(TurnOutcome.Completed, result.outcome, `${prompt}: ${String(result.error)}`);
        Assert.areEqual(2, host.programs.started.length, prompt);
        Assert.areEqual(NamedApiKeys.valueOf("k1"), echoed.readString("loginApiKey"), prompt);
      }
      finally {
        await adapter.shutdown();
      }
    }
  }

  @TestMethod
  public async showsTheLastStreamedTextBeforeTheResultWhenTheAppServerExitsDuringTheTurn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter(host.environment, host.command, new ProviderTimings(5000, 5000, 5000, 5000, 1000, 300, 500, 500, 200, 60_000, 20));
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(host.createRequest("streamExit"), listener, new AbortController().signal);
    const texts = [...listener.texts];
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("The Codex app-server exited during the turn.", result.error);
    Assert.isTrue(texts.includes("Last words"), JSON.stringify(texts));
  }

  @TestMethod
  public async showsTheLastStreamedTextBeforeTheResultWhenStopsGraceRunsOut(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INTERRUPT: "fail" }, host.command,
      new ProviderTimings(5000, 5000, 5000, 5000, 1000, 300, 500, 500, 200, 60_000, 20));
    const controller = new AbortController();
    const listener = new RecordingTurnListener();

    const running = adapter.runTurn(host.createRequest("streamOnInterrupt"), listener, controller.signal);
    await Wait.untilOrSettled(() => listener.details.length === 1, running);
    controller.abort();
    const result = await running;
    const texts = [...listener.texts];
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.isTrue(texts.includes("Still writing"), JSON.stringify(texts));
  }

  @TestMethod
  public async showsNothingThatCodexStreamsWhileTheLastTextIsShown(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INTERRUPT: "fail" }, host.command,
      new ProviderTimings(5000, 5000, 5000, 5000, 1000, 300, 500, 500, 200, 60_000, 20));
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    let release = (): void => undefined;

    const running = adapter.runTurn(host.createRequest("streamDuringFlush", host.createProvider()), listener, controller.signal);
    await Wait.untilOrSettled(() => listener.details.length === 1, running);
    listener.heldDetail = new Promise<void>(resolve => { release = resolve; });
    controller.abort();
    await Wait.untilOrSettled(() => listener.texts.includes("Still writing"), running);
    writeFileSync(host.directory.resolve("profile", "flush-held"), String.empty);
    await Wait.untilOrSettled(() => listener.planUsages.length > 0, running);
    release();
    const result = await running;
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual("holding,Still writing", listener.texts.join(","));
  }

  @TestMethod
  public async failsWhenTheServerDiesOrRefuses(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ACCOUNT: "error" });
    const listener = new RecordingTurnListener();

    const exited = await adapter.runTurn(host.createRequest("exit"), listener, new AbortController().signal);
    await Wait.untilOrSettled(() => adapter.clientCount === 0, host.programs.endedAt(1));
    const refusedThread = await adapter.runTurn(host.createRequest("complete", null, null, "explode"), new RecordingTurnListener(), new AbortController().signal);
    const refusedTurn = await adapter.runTurn(host.createRequest("reject"), new RecordingTurnListener(), new AbortController().signal);
    const failedNoError = await adapter.runTurn(host.createRequest("failNoError"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, exited.outcome, CodexAdapterTests.reasonOf(exited));
    Assert.areEqual("The Codex app-server exited during the turn.", exited.error);
    Assert.isFalse(listener.texts.some(t => t.includes("account")));
    Assert.areEqual(TurnOutcome.Failed, refusedThread.outcome, CodexAdapterTests.reasonOf(refusedThread));
    Assert.areEqual("thread/start: thread refused (code -32000)", refusedThread.error);
    Assert.areEqual("9.9.9", refusedThread.observed.harnessVersion);
    Assert.areEqual(TurnOutcome.Failed, refusedTurn.outcome, CodexAdapterTests.reasonOf(refusedTurn));
    Assert.areEqual("turn/start: turn refused (code -32000)", refusedTurn.error);
    Assert.areEqual("The turn ended with status \"failed\".", failedNoError.error);
  }

  @TestMethod
  public async failsATurnWhoseCodexWasUpdatedWhileInUseAndKeepsOtherStartFailures(): Promise<void> {
    await using host = new CodexTestHost();
    const updated = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_START: "mismatch" });
    const exiting = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_INIT: "exit" });
    const reinstall = "Codex CLI was updated while in use, so it can't start. Quit TeamRun and every other app using Codex, reinstall Codex CLI, then retry.";
    try {
      const mismatched = await updated.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
      const listing = await updated.listModels(null).then(() => null, (error: unknown) => error instanceof Error ? error.message : null);
      const checked = await updated.checkSignIn(host.createProvider());
      const exited = await exiting.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Failed, mismatched.outcome, CodexAdapterTests.reasonOf(mismatched));
      Assert.areEqual(reinstall, mismatched.error);
      Assert.areEqual(reinstall, listing);
      Assert.areEqual(reinstall, checked.error);
      Assert.areEqual(TurnOutcome.Failed, exited.outcome, CodexAdapterTests.reasonOf(exited));
      Assert.areEqual("The Codex app-server exited (code 3, signal null)", exited.error);
    }
    finally { await Promise.all([updated.shutdown(), exiting.shutdown()]); }
  }

  @TestMethod
  public async startsTheInstalledCodexsAppServerWithTheSourceThatKeepsItsThreadsOutOfTheCodexAppOnceItsHelpNamesTheOption(): Promise<void> {
    await using host = new CodexTestHost();
    const environment = { ...host.environment, TEAMRUN_FAKE_CODEX_SESSION_SOURCE: "true" };
    const runner = new CommandRunner(host.starter);
    const adapter = host.createAdapter(environment, undefined, undefined, undefined, null, undefined, undefined,
      new CodexAppServerProgram(runner, host.versionReader, new HeldAppServerDownload(), 5000));
    const listener = new RecordingTurnListener();
    try {
      await adapter.runTurn(host.createRequest("echo"), listener, new AbortController().signal);

      Assert.areEqual("app-server --session-source app-server -c features.apps=false",
        (JSON.parse(String(listener.texts[0])) as { argv: readonly string[] }).argv.join(" "));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsTheChosenDownloadWithTheSettingsATurnNeeds(): Promise<void> {
    await using host = new CodexTestHost();
    const program = new ChosenAppServerProgram(new ProcessCommand(process.execPath, [CodexTestHost.FAKE_SERVER_PATH, "app-server", "--session-source", "app-server"]),
      "/downloads/codex-app-server");
    const adapter = host.createAdapter(host.environment, undefined, undefined, undefined, null, undefined, undefined, program);
    const listener = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(host.createRequest("echo"), listener, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual("app-server --session-source app-server -c features.apps=false",
        (JSON.parse(String(listener.texts[0])) as { argv: readonly string[] }).argv.join(" "));
      Assert.areEqual(0, program.refusals.length);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async stopsADownloadThatFailsToStartRefusesItWithCodexsErrorAndRunsTheTurnOnCodexAppServer(): Promise<void> {
    await using host = new CodexTestHost();
    const exiting = host.directory.resolve("exiting-app-server.cjs");
    writeFileSync(exiting, "process.stderr.write(\"error: unknown configuration key\", () => process.exit(3));");
    const program = new ChosenAppServerProgram(new ProcessCommand(process.execPath, [exiting]), "/downloads/codex-app-server");
    const adapter = host.createAdapter(host.environment, undefined, undefined, undefined, null, undefined, undefined, program);
    const listener = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(host.createRequest("echo"), listener, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual("app-server -c features.apps=false", (JSON.parse(String(listener.texts[0])) as { argv: readonly string[] }).argv.join(" "));
      Assert.areEqual("/downloads/codex-app-server: The Codex app-server exited (code 3, signal null): error: unknown configuration key", program.refusals.join("\n"));
      Assert.areEqual(`${exiting} -c features.apps=false|app-server -c features.apps=false`,
        host.programs.started.map(t => t.arguments.filter(a => a !== CodexTestHost.FAKE_SERVER_PATH).join(" ")).join("|"));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async keepsTheDownloadForTheNextStartWhenAKeyedStartIsStoppedBeforeItLaunchesAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const download = new ProcessCommand(process.execPath, [CodexTestHost.FAKE_SERVER_PATH, "app-server", "--session-source", "app-server"]);
    const program = new ChosenAppServerProgram(download, "/downloads/codex-app-server");
    const held = Promise.withResolvers<void>();
    program.holding = held.promise;
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(host.starter), host.timings,
      host.versionReader, host.timer, undefined, null, null, undefined, undefined, host.idleTimer, program, new NamedApiKeys()));
    const keyed = host.createProvider().withApiKey("k1");
    const stop = new AbortController();
    try {
      const stopping = adapter.runTurn(host.createRequest("complete", keyed), new RecordingTurnListener(), stop.signal);
      await Wait.untilOrSettled(() => program.chooses === 1, stopping);
      stop.abort();
      held.resolve();
      const stopped = await stopping;
      const next = await adapter.runTurn(host.createRequest("complete", keyed), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, TurnOutcome.Completed, String.empty, 1]),
        JSON.stringify([stopped.outcome, next.outcome, program.refusals.join("|"), host.programs.started.length]), CodexAdapterTests.reasonOf(stopped, next));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsNothingElseAndStopsTheAppServerDownloadsWhenTheAdapterShutsDownWhileADownloadStarts(): Promise<void> {
    await using host = new CodexTestHost();
    const silent = host.directory.resolve("silent-app-server.cjs");
    writeFileSync(silent, "process.stdin.resume();");
    const program = new ChosenAppServerProgram(new ProcessCommand(process.execPath, [silent]), "/downloads/codex-app-server");
    const adapter = host.createAdapter(host.environment, undefined, undefined, undefined, null, undefined, undefined, program);

    const turn = adapter.runTurn(host.createRequest("echo"), new RecordingTurnListener(), new AbortController().signal);
    await Wait.untilOrSettled(() => host.programs.started.length === 1, turn);
    await adapter.shutdown();
    const result = await turn;

    Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
    Assert.areEqual(`${silent} -c features.apps=false`, host.programs.started.map(t => t.arguments.join(" ")).join("|"));
    Assert.areEqual(0, program.refusals.length);
    Assert.areEqual(1, program.stops);
  }

  @TestMethod
  public async failsATurnWhoseInstalledCodexAppServerFailsToStartWithTheSourceWithoutStartingAnother(): Promise<void> {
    await using host = new CodexTestHost();
    const environment = { ...host.environment, TEAMRUN_FAKE_CODEX_SESSION_SOURCE: "true", TEAMRUN_FAKE_CODEX_INIT: "exit" };
    const adapter = host.createAdapter(environment, undefined, undefined, undefined, null, undefined, undefined,
      new CodexAppServerProgram(new CommandRunner(host.starter), host.versionReader, new HeldAppServerDownload(), 5000));
    try {
      const result = await adapter.runTurn(host.createRequest("echo"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Failed, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual("The Codex app-server exited (code 3, signal null)", result.error);
      Assert.areEqual("app-server --session-source app-server -c features.apps=false", host.programs.started.map(t => t.arguments.slice(1).join(" ")).join("|"));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async startsANewAppServerForATurnOnceTheCodexCliVersionChanges(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile });
    const unversioned = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile, TEAMRUN_FAKE_CODEX_USER_AGENT: "codex-cli (fake)" });
    const run = (on: CodexAdapter): Promise<TurnResult> => on.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
    try {
      const first = await run(adapter);
      await run(adapter);
      const same = await run(adapter);
      const unchangedReads = host.versionReader.reads;
      host.idleTimer.advance(host.timings.idleLimit);
      host.installCodex(versionFile, "1.1.0");
      const updated = await run(adapter);
      const updatedReads = host.versionReader.reads;
      await host.programs.endedAt(1);
      const clients = adapter.clientCount;
      host.installCodex(versionFile, "not a version");
      const unreadable = await run(adapter);
      host.installCodex(versionFile, "1.2.0");
      await run(unversioned);
      host.installCodex(versionFile, "1.3.0");
      const unknown = await run(unversioned);

      Assert.areEqual("1.0.0", first.observed.harnessVersion);
      Assert.areEqual("1.0.0", same.observed.harnessVersion);
      Assert.areEqual("1.1.0", updated.observed.harnessVersion);
      Assert.areEqual(0, unchangedReads);
      Assert.areEqual(1, updatedReads);
      Assert.areEqual(1, clients);
      Assert.areEqual("1.1.0", unreadable.observed.harnessVersion);
      Assert.areEqual(TurnOutcome.Completed, unknown.outcome, CodexAdapterTests.reasonOf(unknown));
      Assert.areEqual(3, host.programs.started.length);
      Assert.areEqual(1, host.programs.ended.length);
    }
    finally { await Promise.all([adapter.shutdown(), unversioned.shutdown()]); }
  }

  @TestMethod
  public async letsATurnEndOnTheOldAppServerAfterTheCodexCliVersionChangesAndThenStopsIt(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile });
    const controller = new AbortController();
    const held = new RecordingTurnListener();
    try {
      const holding = adapter.runTurn(host.createRequest("hold"), held, controller.signal);
      await Wait.untilOrSettled(() => held.details.length === 1, holding);
      host.installCodex(versionFile, "1.1.0");
      const updated = await adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
      const during = adapter.clientCount;
      const stoppedDuring = host.programs.ended.length;
      controller.abort();
      const stopped = await holding;
      host.idleTimer.advance(host.timings.idleLimit);
      await host.programs.endedAt(1);
      const after = adapter.clientCount;
      const stoppedAfter = host.programs.ended.length;

      Assert.areEqual("1.1.0", updated.observed.harnessVersion);
      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome, CodexAdapterTests.reasonOf(stopped));
      Assert.areEqual("1.0.0", stopped.observed.harnessVersion);
      Assert.areEqual(2, during);
      Assert.areEqual(0, stoppedDuring);
      Assert.areEqual(1, stoppedAfter);
      Assert.areEqual(1, after);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsAnOldAppServerStillRunningATurnAtShutdown(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile });
    const held = new RecordingTurnListener();
    const controller = new AbortController();
    const holding = adapter.runTurn(host.createRequest("hold"), held, controller.signal);
    await Wait.untilOrSettled(() => held.details.length === 1, holding);
    host.installCodex(versionFile, "1.1.0");
    await adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.shutdown();
    const ended = host.programs.ended.length;
    const clients = adapter.clientCount;
    controller.abort();
    const stopped = await holding;

    Assert.areEqual(2, ended);
    Assert.areEqual(0, clients);
    Assert.areEqual("1.0.0", stopped.observed.harnessVersion);
  }

  @TestMethod
  public async keepsAnOldAppServerUntilAListingOnItEndsAndChecksASignInOnTheCurrentOne(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile, TEAMRUN_FAKE_CODEX_MODEL_LIST: "hold" });
    const provider = host.createProvider();
    const run = (): Promise<TurnResult> => adapter.runTurn(host.createRequest("complete", provider), new RecordingTurnListener(), new AbortController().signal);
    try {
      await run();
      host.idleTimer.advance(host.timings.idleLimit);
      writeFileSync(host.directory.resolve("profile", "model-list-armed"), "");
      const listing = adapter.listModels(provider);
      await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "model-list")), listing);
      host.installCodex(versionFile, "1.1.0");
      const updated = await run();
      const stoppedDuring = host.programs.ended.length;
      writeFileSync(host.directory.resolve("profile", "model-list-release"), "");
      const listed = await listing;
      await host.programs.endedAt(1);
      const stoppedAfter = host.programs.ended.length;
      host.installCodex(versionFile, "1.2.0");
      const checked = await adapter.checkSignIn(provider);

      Assert.areEqual("1.1.0", updated.observed.harnessVersion);
      Assert.areEqual(0, stoppedDuring);
      Assert.areEqual(1, stoppedAfter);
      Assert.areEqual("gpt-5.6-sol", listed.models.map(t => t.id).join(","));
      Assert.areEqual("1.2.0", checked.harnessVersion);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async readsTheVersionAgainOnceTheVersionTimeoutPassesAfterAReadFails(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const timer = new ManualTimer();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile }, host.command, host.timings, timer);
    const run = (): Promise<TurnResult> => adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
    try {
      await run();
      host.installCodex(versionFile, "not yet");
      const failedRead = await run();
      writeFileSync(versionFile, "1.1.0");
      timer.advance(host.timings.versionTimeout - 1);
      const held = await run();
      const heldReads = host.versionReader.reads;
      timer.advance(1);
      const reread = await run();

      Assert.areEqual("1.0.0", failedRead.observed.harnessVersion);
      Assert.areEqual("1.0.0", held.observed.harnessVersion);
      Assert.areEqual(1, heldReads);
      Assert.areEqual("1.1.0", reread.observed.harnessVersion);
      Assert.areEqual(2, host.versionReader.reads);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsAnOldAppServerUntilASignInOnItEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile, TEAMRUN_FAKE_CODEX_ACCOUNT: "none",
      TEAMRUN_FAKE_CODEX_LOGIN: "hold" });
    const provider = host.createProvider();
    const controller = new AbortController();
    try {
      await adapter.checkSignIn(provider);
      const signing = adapter.signIn(provider, controller.signal, { openLink: (): void => undefined })
        .then(() => null, (error: unknown) => error instanceof Error ? error.message : null);
      await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "login-started")), signing);
      host.installCodex(versionFile, "1.1.0");
      const updated = await adapter.runTurn(host.createRequest("complete", provider), new RecordingTurnListener(), new AbortController().signal);
      const stoppedDuring = host.programs.ended.length;
      controller.abort();
      const ended = await signing;
      await host.programs.endedAt(1);
      const stoppedAfter = host.programs.ended.length;

      Assert.areEqual("1.1.0", updated.observed.harnessVersion);
      Assert.areEqual(0, stoppedDuring);
      Assert.areEqual(1, stoppedAfter);
      Assert.areEqual("The Codex sign-in was cancelled.", ended);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsAnOldAppServerUntilAForkOnItEnds(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile, TEAMRUN_FAKE_CODEX_FORK: "hold" });
    const provider = host.createProvider();
    try {
      await adapter.checkSignIn(provider);
      const forking = adapter.forkSession(new ForkRequest(provider, host.directory.path, "resumable", "turn-7", new RequestedSettings("codex", null, null)));
      await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "fork")), forking);
      host.installCodex(versionFile, "1.1.0");
      const updated = await adapter.runTurn(host.createRequest("complete", provider), new RecordingTurnListener(), new AbortController().signal);
      const stoppedDuring = host.programs.ended.length;
      writeFileSync(host.directory.resolve("profile", "fork-release"), "");
      const forked = await forking;
      await host.programs.endedAt(1);
      const stoppedAfter = host.programs.ended.length;

      Assert.areEqual("1.1.0", updated.observed.harnessVersion);
      Assert.areEqual(0, stoppedDuring);
      Assert.areEqual(1, stoppedAfter);
      Assert.areEqual("fork-held", forked.nativeSessionId);
      Assert.areEqual(provider.id, forked.providerId);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsASignInAbortedWhileItWaitsForTheVersionReadAtOnceAndStartsNoAppServerAfterTheRead(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const release = host.directory.resolve("version-release");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile, TEAMRUN_FAKE_CODEX_VERSION_RELEASE: release,
      TEAMRUN_FAKE_CODEX_ACCOUNT: "none" });
    const provider = host.createProvider();
    const controller = new AbortController();
    try {
      await adapter.checkSignIn(provider);
      host.installCodex(versionFile, "1.1.0");
      const signing = adapter.signIn(provider, controller.signal, { openLink: (): void => undefined })
        .then(() => null, (error: unknown) => error instanceof Error ? error.message : null);
      await Wait.untilOrSettled(() => host.versionReader.reads === 1, signing);
      controller.abort();
      const ended = await signing;
      const readsEndedFirst = host.versionReader.ended;
      writeFileSync(`${release}-1`, "");
      await host.versionReader.endedAt(1);
      await host.programs.untilAsync(() => adapter.clientCount === 0, "The version read brought no new version, so the old app-server stays.");
      await host.programs.endedAt(1);

      Assert.areEqual("The Codex sign-in was cancelled.", ended);
      Assert.areEqual(0, readsEndedFirst);
      Assert.areEqual(1, host.versionReader.reads);
      Assert.areEqual(1, host.programs.started.length);
      Assert.areEqual(0, adapter.clientCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsNoAppServerWhenAVersionReadEndsAfterShutdown(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const release = host.directory.resolve("version-release");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile, TEAMRUN_FAKE_CODEX_VERSION_RELEASE: release });
    const provider = host.createProvider();
    const messageOf = (error: unknown): string | null => error instanceof Error ? error.message : null;
    try {
      await adapter.runTurn(host.createRequest("complete", provider), new RecordingTurnListener(), new AbortController().signal);
      host.installCodex(versionFile, "1.1.0");
      const turning = adapter.runTurn(host.createRequest("complete", provider), new RecordingTurnListener(), new AbortController().signal);
      const listing = adapter.listModels(provider).then(() => null, messageOf);
      const signing = adapter.signIn(provider, new AbortController().signal, { openLink: (): void => undefined }).then(() => null, messageOf);
      await Wait.untilOrSettled(() => host.versionReader.reads === 1, turning);
      await adapter.shutdown();
      writeFileSync(`${release}-1`, "");
      await host.versionReader.endedAt(1);
      const ended = await turning;

      Assert.areEqual(TurnOutcome.Failed, ended.outcome, CodexAdapterTests.reasonOf(ended));
      Assert.areEqual("Codex was stopped because TeamRun is closing.", ended.error);
      Assert.areEqual("Codex was stopped because TeamRun is closing.", await listing);
      Assert.areEqual("Codex was stopped because TeamRun is closing.", await signing);
      Assert.areEqual(1, host.versionReader.reads);
      Assert.areEqual(1, host.programs.started.length);
      Assert.areEqual(0, adapter.clientCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async endsATurnStoppedWhileItWaitsForTheVersionReadAtOnce(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const release = host.directory.resolve("version-release");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile, TEAMRUN_FAKE_CODEX_VERSION_RELEASE: release });
    const controller = new AbortController();
    try {
      await adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
      host.idleTimer.advance(host.timings.idleLimit);
      host.installCodex(versionFile, "1.1.0");
      const stopping = adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), controller.signal);
      await Wait.untilOrSettled(() => host.versionReader.reads === 1, stopping);
      controller.abort();
      const stopped = await stopping;
      const readsEndedFirst = host.versionReader.ended;
      writeFileSync(`${release}-1`, "");
      await host.versionReader.endedAt(1);
      await host.programs.untilAsync(() => adapter.clientCount === 0, "The version read brought no new version, so the old app-server stays.");
      await host.programs.endedAt(1);

      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome, CodexAdapterTests.reasonOf(stopped));
      Assert.areEqual(0, readsEndedFirst);
      Assert.areEqual(1, host.programs.started.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsTheNewAppServerWhenAnEarlierVersionCheckEndsAfterIt(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const release = host.directory.resolve("version-release");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile, TEAMRUN_FAKE_CODEX_VERSION_RELEASE: release });
    const run = (): Promise<TurnResult> => adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
    try {
      await run();
      host.idleTimer.advance(host.timings.idleLimit);
      host.installCodex(versionFile, "1.1.0");
      const first = run();
      await Wait.untilOrSettled(() => existsSync(`${release}-1.started`), first);
      host.installCodex(versionFile, "1.2.0");
      const second = run();
      await Wait.untilOrSettled(() => existsSync(`${release}-2.started`), second);
      writeFileSync(`${release}-2`, "");
      const secondTurn = await second;
      const endedBeforeTheFirst = host.versionReader.ended;
      writeFileSync(`${release}-1`, "");
      const firstTurn = await first;

      Assert.areEqual(1, endedBeforeTheFirst);
      Assert.areEqual(2, host.versionReader.ended);
      Assert.areEqual("1.2.0,1.2.0", [firstTurn, secondTurn].map(t => t.observed.harnessVersion).join(","));
      Assert.areEqual(2, host.versionReader.reads);
      Assert.areEqual(2, host.programs.started.length);
      Assert.areEqual(1, adapter.clientCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsOneNewAppServerForTwoTurnsAtOnceAfterTheCodexCliVersionChanges(): Promise<void> {
    await using host = new CodexTestHost();
    const versionFile = host.directory.resolve("codex-version");
    host.installCodex(versionFile, "1.0.0");
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_VERSION_FILE: versionFile });
    const run = (): Promise<TurnResult> => adapter.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
    try {
      await run();
      host.idleTimer.advance(host.timings.idleLimit);
      host.installCodex(versionFile, "1.1.0");
      const turns = await Promise.all([run(), run()]);
      await host.programs.endedAt(1);

      Assert.areEqual("1.1.0,1.1.0", turns.map(t => t.observed.harnessVersion).join(","));
      Assert.areEqual(1, host.versionReader.reads);
      Assert.areEqual(2, host.programs.started.length);
      Assert.areEqual(1, adapter.clientCount);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async rejectsUnavailableExecutablesAndUnsupportedModelEffortAndRunsATurnAskingNeitherEffortNorSpeedWhenTheModelsCantBeRead(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const missing = host.createAdapter(host.environment, null);
    const unspawnable = host.createAdapter(host.environment, new ProcessCommand("teamrun-no-such-executable", []));
    const unlisted = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: "{}" });
    const unlistedListener = new RecordingTurnListener();

    const badEffort = await adapter.runTurn(host.createRequest("complete", null, null, null, "extreme"), new RecordingTurnListener(), new AbortController().signal);
    const notFound = await missing.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
    const failedStart = await unspawnable.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
    const listing = Assert.throwsAsync(() => unspawnable.listModels(null), Error);
    await unspawnable.shutdown();
    await listing;
    const unreadModels = await unlisted.runTurn(host.createRequest("complete", null, null, null, "high"), unlistedListener, new AbortController().signal);
    const unreadPlain = await unlisted.runTurn(host.createRequest("complete"), new RecordingTurnListener(), new AbortController().signal);
    await Promise.all([adapter.shutdown(), unlisted.shutdown()]);

    Assert.areEqual(TurnOutcome.Failed, badEffort.outcome, CodexAdapterTests.reasonOf(badEffort));
    Assert.areEqual("The effort \"extreme\" is not one Sol accepts.", badEffort.error);
    Assert.areEqual(0, adapter.clientCount);
    Assert.areEqual(TurnOutcome.Failed, notFound.outcome, CodexAdapterTests.reasonOf(notFound));
    Assert.isTrue(notFound.error?.includes("Codex CLI was not found") ?? false);
    Assert.areEqual(TurnOutcome.Failed, failedStart.outcome, CodexAdapterTests.reasonOf(failedStart));
    Assert.isTrue(failedStart.error?.includes("ENOENT") ?? false);
    Assert.areEqual(0, unspawnable.clientCount);
    Assert.areEqual(TurnOutcome.Failed, unreadModels.outcome, CodexAdapterTests.reasonOf(unreadModels));
    Assert.areEqual(0, unlistedListener.starts.length);
    Assert.areEqual(TurnOutcome.Completed, unreadPlain.outcome, CodexAdapterTests.reasonOf(unreadPlain));
  }

  @TestMethod
  public async showsTheAppServerAmongTheRunningProgramsDuringAndAfterATurnUntilShutdown(): Promise<void> {
    await using host = new CodexTestHost();
    const starter = new RunningProgramsStarter();
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter), host.timings,
      host.versionReader, host.timer));
    const controller = new AbortController();
    const listener = new RecordingTurnListener();

    try {
      const run = adapter.runTurn(host.createRequest("hold"), listener, controller.signal);
      await Wait.untilOrSettled(() => listener.details.length === 1, run);
      const during = starter.ofKind("codex").length;
      controller.abort();
      const result = await run;
      const after = starter.ofKind("codex").length;

      Assert.areEqual(TurnOutcome.Interrupted, result.outcome, CodexAdapterTests.reasonOf(result));
      Assert.areEqual(1, during);
      Assert.areEqual(1, after);
    }
    finally {
      controller.abort();
      await adapter.shutdown();
    }
    await starter.allExited();
    Assert.areEqual(0, starter.running.length);
  }

  @TestMethod
  public async reportsEachTurnsTokensAndContextAndTheProvidersRateLimits(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const restarted = host.createAdapter();
    const first = new RecordingTurnListener();
    const second = new RecordingTurnListener();
    const afterRestart = new RecordingTurnListener();
    const usage = (listener: RecordingTurnListener): string => listener.usages.map(t => `${t.inputTokens} ${t.outputTokens} ${t.costUsd} ${t.context?.usedTokens}/${t.context?.windowTokens}`).join(",");
    try {
      const started = await adapter.runTurn(host.createRequest("usage"), first, new AbortController().signal);
      await adapter.runTurn(host.createRequest("usage", null, started.nativeSessionId), second, new AbortController().signal);
      await restarted.runTurn(host.createRequest("usage", null, "resumable"), afterRestart, new AbortController().signal);

      Assert.areEqual("1000 100 null 5000/200000,1000 100 null 5000/200000", usage(first));
      Assert.areEqual("1000 100 null 5900/200000,1000 100 null 5900/200000", usage(second));
      Assert.areEqual("null null null 5000/200000,null null null 5000/200000", usage(afterRestart));
      Assert.areEqual("FiveHour 30 null", first.planUsages.map(t => t.map(w => `${w.name} ${w.usedPercent} ${w.resetsAt}`).join(";")).join(","));
    }
    finally { await Promise.all([adapter.shutdown(), restarted.shutdown()]); }
  }

  @TestMethod
  public async readsThePlanUseFromTheRateLimitsAndNothingWhenCodexCannotSayOrNamesNone(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const refusing = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_RATE_LIMITS: "fail" });
    const silent = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_RATE_LIMITS: "none" });
    try {
      await adapter.runTurn(host.createRequest("usage"), new RecordingTurnListener(), new AbortController().signal);
      const usage = await adapter.readPlanUsage(null);

      Assert.areEqual("FiveHour 25 2026-10-22T08:00:00.000Z,Weekly 60 null", (usage?.windows ?? []).map(t => `${t.name} ${t.usedPercent} ${t.resetsAt}`).join(","));
      Assert.isNull(usage?.plan);
      Assert.isNull(await refusing.readPlanUsage(null));
      Assert.isNull(await silent.readPlanUsage(null));
      Assert.isNull(await host.createAdapter(host.environment, null).readPlanUsage(null));
    }
    finally { await Promise.all([adapter.shutdown(), refusing.shutdown(), silent.shutdown()]); }
  }

  @TestMethod
  public async readsTheResetsAndUsesOneAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const resets = JSON.stringify({ availableCount: 1, credits: [{ id: "r1", resetType: "full", status: "available", expiresAt: 1_792_656_000 }] });
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_RESETS: resets });
    const provider = host.createProvider();
    try {
      const before = await adapter.readPlanUsage(provider);
      const answer = await adapter.useUsageResetAsync(provider, "r1", "key-1");
      const after = await adapter.readPlanUsage(provider);

      Assert.areEqual("1 r1 2026-10-22T08:00:00.000Z", `${before?.resets?.available} ${before?.resets?.known.map(t => `${t.id} ${t.expiresAt}`).join(",")}`);
      Assert.areEqual("FiveHour 100,Weekly 60", (before?.windows ?? []).map(t => `${t.name} ${t.usedPercent}`).join(","));
      Assert.areEqual(UsageResetAnswer.Used, answer);
      Assert.isNull(after?.resets);
      Assert.areEqual("Weekly 0", (after?.windows ?? []).map(t => `${t.name} ${t.usedPercent}`).join(","));
      Assert.areEqual(["{\"idempotencyKey\":\"key-1\",\"creditId\":\"r1\"}"].join("|"), CodexAdapterTests.resetAsks(provider));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async namesEachAnswerToAResetAndRefusesOneItDoesntKnowAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const provider = host.createProvider();
    const reached: string[] = [];
    for (const outcome of ["nothingToReset", "noCredit", "alreadyRedeemed", "postponed"]) {
      const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_RESET_OUTCOME: outcome });
      try {
        reached.push(await adapter.useUsageResetAsync(provider, null, outcome).catch((error: unknown) => String(error).includes("postponed") ? "unknown" : String(error)));
      }
      finally { await adapter.shutdown(); }
    }

    Assert.areEqual([UsageResetAnswer.NothingToReset, UsageResetAnswer.NoneLeft, UsageResetAnswer.AlreadyUsed, "unknown"].join("|"), reached.join("|"));
    Assert.isTrue(CodexAdapterTests.resetAsks(provider).startsWith("{\"idempotencyKey\":\"nothingToReset\"}|"));
  }

  @TestMethod
  public async saysInCodexsOwnWordsWhyItRefusesAResetAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_RESET_REFUSAL: "Try again later." });
    try {
      const refused = await Assert.throwsAsync(() => adapter.useUsageResetAsync(host.createProvider(), "r1", "key-1"), ProviderRefusedException);

      Assert.areEqual("Codex said: Try again later.", refused.message);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async usesOneResetWhenTheSameAttemptIsAskedAgainAfterALostAnswerAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_RESET_LOSE_ANSWER: "1" });
    const provider = host.createProvider();
    try {
      await Assert.throwsAsync(() => adapter.useUsageResetAsync(provider, "r1", "key-1"), Error);
      const again = await adapter.useUsageResetAsync(provider, "r1", "key-1");
      const other = await adapter.useUsageResetAsync(provider, "r1", "key-2");

      Assert.areEqual(UsageResetAnswer.Used, again);
      Assert.areEqual(UsageResetAnswer.NoneLeft, other);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async asksCodexForNoResetWithAnApiKeyOrAServerAddressAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const keyed = host.createProvider().withApiKey("k1");
    try {
      Assert.areEqual(UsageResetAnswer.NoneLeft, await adapter.useUsageResetAsync(keyed, "r1", "key-1"));
      Assert.areEqual("", CodexAdapterTests.resetAsks(keyed));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async sendsASlashWordItDoesntKnowAsAPrompt(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const asked = host.createRequest("/tmp is full, clean it up", host.createProvider());

    try {
      const turn = await adapter.runTurn(new TurnRequest(asked.provider, asked.workingDirectory, asked.prompt, asked.requested, asked.resumeNativeSessionId, [], null, null, {},
        false, null, [], null, () => false, SharedMcpValues.none, null, false, "/tmp is full, clean it up"), listener, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 1]), JSON.stringify([turn.outcome, listener.starts.length]), CodexAdapterTests.reasonOf(turn));
      Assert.isFalse(listener.details.some(t => t.text.startsWith("Codex can't run")), JSON.stringify(listener.details));
      Assert.areEqual(0, listener.commandsAlone);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("/diff src", "/diff")
  @TestData("/prompts:fix the bug", "/prompts:fix")
  public async answersASlashCommandWithWhyItCantRunItBeforeStartingCodex(command: string, shown: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const asked = host.createRequest(command, host.createProvider(), "thread-1");

    try {
      const turn = await adapter.runTurn(new TurnRequest(asked.provider, asked.workingDirectory, asked.prompt, asked.requested, asked.resumeNativeSessionId, [], null, null, {},
        false, null, [], null, () => false, SharedMcpValues.none, null, false, command), listener, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "thread-1", 0, 0]),
        JSON.stringify([turn.outcome, turn.nativeSessionId, host.programs.started.length, listener.starts.length]), CodexAdapterTests.reasonOf(turn));
      Assert.areEqual(1, listener.commandsAlone);
      Assert.areEqual(JSON.stringify([[DetailKind.Note, `Codex can't run ${shown}: ${Resources.codexListedCommandsAbility}.`]]),
        JSON.stringify(listener.details.map(t => [t.kind, t.text])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("/review", null, "Codex reviews current changes.")
  @TestData("/review  the parser's error paths ", "the parser's error paths", "Codex reviews the parser's error paths.")
  public async runsReviewAsTheTurnOnTheUncommittedChangesOrWithTheTextAsItsInstructions(command: string, instructions: string | null, note: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    try {
      const turn = await adapter.runTurn(CodexAdapterTests.commandRequest(host, command, null), listener, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "thread-1", 1]),
        JSON.stringify([turn.outcome, turn.nativeSessionId, listener.starts.length]), CodexAdapterTests.reasonOf(turn));
      Assert.areEqual(1, listener.commandsAlone);
      const target = Object.isNull(instructions) ? { type: "uncommittedChanges" } : { type: "custom", instructions };
      Assert.areEqual(JSON.stringify([[DetailKind.Note, note], [DetailKind.Text, JSON.stringify({ target, delivery: null })]]),
        JSON.stringify(listener.details.map(t => [t.kind, t.text])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("hold", "/review")
  @TestData("holdStart", "/review")
  @TestData("holdStart", "/review the names")
  @TestData("holdAnswer", "/review")
  @TestData("holdAnswer", "/review the names")
  public async stopsAReviewByItsOwnTurnAlsoWhenStopComesBeforeThatTurnStartsAsync(held: string, command: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_REVIEW: held }, host.command,
      new ProviderTimings(5000, 5000, 5000, 5000, 1000, 60_000, 500, 500, 200, 1, 20));
    const listener = new RecordingTurnListener();
    const stop = new AbortController();
    try {
      const review = adapter.runTurn(CodexAdapterTests.commandRequest(host, command, null, host.createProvider()), listener, stop.signal);
      await Wait.untilOrSettled(() => listener.details.length === 1, review);
      stop.abort();
      writeFileSync(host.directory.resolve("profile", "review-held"), String.empty);
      const turn = await review;

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, "turn-1", null]), JSON.stringify([turn.outcome, turn.nativeTurnId, turn.error]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async runsReviewOnTheChatsThreadAndFailsWithCodexsRefusal(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const refusing = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_REVIEW: "refuse" });
    const run = (target: CodexAdapter, command: string, resume: string | null): Promise<TurnResult> =>
      target.runTurn(CodexAdapterTests.commandRequest(host, command, resume), new RecordingTurnListener(), new AbortController().signal);

    try {
      const first = await adapter.runTurn(host.createRequest("role-payload"), new RecordingTurnListener(), new AbortController().signal);
      const reviewed = await run(adapter, "/review", first.nativeSessionId);
      const refused = await run(refusing, "/review", null);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, first.nativeSessionId]),
        JSON.stringify([reviewed.outcome, reviewed.nativeSessionId]), CodexAdapterTests.reasonOf(reviewed));
      Assert.areEqual(TurnOutcome.Failed, refused.outcome, CodexAdapterTests.reasonOf(refused));
      Assert.isTrue(refused.error?.includes("review refused") === true, String(refused.error));
    }
    finally {
      await adapter.shutdown();
      await refusing.shutdown();
    }
  }

  @TestMethod
  public async reviewsWithTheSettingsChosenNow(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: CodexAdapterTests.configuredModels });
    const run = async (command: string | null, requested: RequestedSettings, threadId: string | null): Promise<[TurnResult, JsonReader]> => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, command ?? "collaboration", requested, threadId, [], null, null, {}, false, null, [], null,
        () => false, SharedMcpValues.none, null, false, command), listener, new AbortController().signal);
      return [result, JsonReader.parse(String(listener.texts.at(-1)))];
    };
    try {
      const [first] = await run(null, new RequestedSettings("codex", "gpt-astra", "xhigh", "priority", "full-access"), null);
      const chosen = new RequestedSettings("codex", "gpt-5.6-sol", "low", null, "read-only");
      const [result, review] = await run("/review", chosen, first.nativeSessionId);
      const [, next] = await run(null, chosen, first.nativeSessionId);
      const [, again] = await run("/review", new RequestedSettings("codex", "gpt-5.6-sol", "high", null, "read-only"), first.nativeSessionId);

      Assert.areEqual(JSON.stringify({ threadId: first.nativeSessionId, approvalPolicy: "on-request", approvalsReviewer: "user", sandboxPolicy: { type: "readOnly", networkAccess: false },
        model: "gpt-5.6-sol", effort: "low", serviceTier: null }), JSON.stringify(review.readObject("update").toJson()));
      Assert.areEqual("gpt-5.6-sol/low", `${review.readObject("active").readString("model")}/${review.readObject("active").readString("reasoningEffort")}`);
      Assert.areEqual("gpt-5.6-sol/low", `${String(result.observed.model)}/${String(result.observed.effort)}`);
      Assert.areEqual(JSON.stringify([{}, [null, null, null]]), JSON.stringify([next.toJson()["turnSettings"], next.toJson()["turnPolicy"]]));
      Assert.areEqual(JSON.stringify({ threadId: first.nativeSessionId, effort: "high" }), JSON.stringify(again.readObject("update").toJson()));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsNoReviewWhenItsSettingsCantBeSetAndSendsThemWithTheNextTurn(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_FAIL_METHOD: "thread/settings/update" });
    const background = new RecordingTurnListener();
    const run = (prompt: string, mode: string, threadId: string | null, listener: RecordingTurnListener): Promise<TurnResult> =>
      adapter.runTurn(new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("codex", null, null, null, mode), threadId, [], null, null, {}, false, null, [], null,
        () => false, SharedMcpValues.none, null, false, prompt === "/review" ? prompt : null), listener, new AbortController().signal);
    try {
      const held = await run("background", "plan", null, background);
      await host.programs.untilAsync(() => background.taskStarts.length === 1, "The listener did not see a task start.");
      const review = new RecordingTurnListener();
      const refused = await run("/review", "read-only", held.nativeSessionId, review);
      const listener = new RecordingTurnListener();
      await run("collaboration", "read-only", held.nativeSessionId, listener);
      await background.taskStarts[0]?.stop();

      Assert.areEqual(JSON.stringify([TurnOutcome.Failed, true, 0]),
        JSON.stringify([refused.outcome, refused.error?.includes("thread/settings/update failed"), review.texts.length]), CodexAdapterTests.reasonOf(refused));
      Assert.areEqual(JSON.stringify(["on-request", "user", { type: "readOnly", networkAccess: false }]),
        JSON.stringify(JsonReader.parse(String(listener.texts[0])).toJson()["turnPolicy"]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false, "[null,null,null]")
  @TestData(true, "[\"on-request\",\"user\",{\"type\":\"readOnly\",\"networkAccess\":false}]")
  public async startsNoReviewWhenStopComesWhileItsSettingsAreSent(isRefused: boolean, resent: string): Promise<void> {
    await using host = new CodexTestHost();
    const method = "thread/settings/update";
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_HOLD_METHOD: method, ...isRefused ? { TEAMRUN_FAKE_CODEX_FAIL_METHOD: method } : {} });
    const run = (command: string | null, mode: string, threadId: string | null, listener: RecordingTurnListener, signal: AbortSignal): Promise<TurnResult> =>
      adapter.runTurn(new TurnRequest(host.createProvider(), host.directory.path, command ?? "collaboration", new RequestedSettings("codex", null, null, null, mode), threadId,
        [], null, null, {}, false, null, [], null, () => false, SharedMcpValues.none, null, false, command), listener, signal);
    const never = new AbortController().signal;
    const started = host.directory.resolve("profile", "review-started");
    const stop = new AbortController();
    try {
      const first = await run(null, "full-access", null, new RecordingTurnListener(), never);
      const review = new RecordingTurnListener();
      const reviewing = run("/review the names", "read-only", first.nativeSessionId, review, stop.signal);
      await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "method-held")), reviewing);
      stop.abort();
      writeFileSync(host.directory.resolve("profile", "method-release"), String.empty);
      const stopped = await reviewing;
      const early = existsSync(started);
      const listener = new RecordingTurnListener();
      const next = await run(null, "read-only", first.nativeSessionId, listener, never);
      const reviewed = await run("/review", "read-only", first.nativeSessionId, new RecordingTurnListener(), never);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, false, first.nativeSessionId, 0, false]),
        JSON.stringify([stopped.outcome, stopped.isSent, stopped.nativeSessionId, review.texts.length, early]), CodexAdapterTests.reasonOf(stopped));
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, first.nativeSessionId]),
        JSON.stringify([next.outcome, next.nativeSessionId]), CodexAdapterTests.reasonOf(next));
      Assert.areEqual(resent, JSON.stringify(JsonReader.parse(listener.texts.join("")).toJson()["turnPolicy"]));
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, true]),
        JSON.stringify([reviewed.outcome, existsSync(started)]), CodexAdapterTests.reasonOf(reviewed));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async letsAThreadGoAtItsOwnTimeWhenAReviewOnItIsStoppedBeforeItStarts(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_HOLD_METHOD: "thread/settings/update" });
    const run = (command: string | null, mode: string, threadId: string | null, signal: AbortSignal): Promise<TurnResult> =>
      adapter.runTurn(new TurnRequest(host.createProvider(), host.directory.path, command ?? "collaboration", new RequestedSettings("codex", null, null, null, mode), threadId,
        [], null, null, {}, false, null, [], null, () => false, SharedMcpValues.none, null, false, command), new RecordingTurnListener(), signal);
    const unsubscribed = host.directory.resolve("profile", "unsubscribed");
    const stop = new AbortController();
    try {
      const first = await run(null, "full-access", null, new AbortController().signal);
      host.idleTimer.advance(host.timings.idleLimit - 1);
      const reviewing = run("/review", "read-only", first.nativeSessionId, stop.signal);
      await Wait.untilOrSettled(() => existsSync(host.directory.resolve("profile", "method-held")), reviewing);
      stop.abort();
      writeFileSync(host.directory.resolve("profile", "method-release"), String.empty);
      const stopped = await reviewing;
      const early = existsSync(unsubscribed);
      host.idleTimer.advance(1);
      await Wait.forAsync(() => existsSync(unsubscribed));

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, false, false]),
        JSON.stringify([stopped.outcome, stopped.isSent, early]), CodexAdapterTests.reasonOf(stopped));
      Assert.areEqual(String(first.nativeSessionId), readFileSync(unsubscribed, "utf8"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async forksTheChatsThreadWithoutStartingATurnAndTheChatGoesOnInTheFork(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    try {
      const forked = await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable"), listener, new AbortController().signal);
      const missing = await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "missing"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "fork-resumable", 0]),
        JSON.stringify([forked.outcome, forked.nativeSessionId, listener.starts.length]), CodexAdapterTests.reasonOf(forked));
      Assert.areEqual(JSON.stringify([[DetailKind.Note, Resources.codexForked]]), JSON.stringify(listener.details.map(t => [t.kind, t.text])));
      Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "missing"]),
        JSON.stringify([missing.outcome, missing.nativeSessionId]), CodexAdapterTests.reasonOf(missing));
      Assert.isTrue(missing.error?.includes("thread not found") === true, String(missing.error));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async renamesAndArchivesTheChatsThreadAndTheNextMessageTakesItOutOfTheArchive(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const notes: string[] = [];
    const run = async (prompt: string, resume: string | null, command: string | null = null): Promise<TurnResult & { readonly echo: string | null }> => {
      const listener = new RecordingTurnListener();
      const turn = await adapter.runTurn(Object.isNull(command) ? host.createRequest(prompt, null, resume) : CodexAdapterTests.commandRequest(host, command, resume),
        listener, new AbortController().signal);
      notes.push(...listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text));
      return Object.assign(turn, { echo: listener.details.find(t => t.kind === DetailKind.Text)?.text ?? null });
    };

    try {
      const first = await run("role-payload", null);
      const thread = String(first.nativeSessionId);
      const renamed = await run("", thread, "/rename  Parser fixes ");
      const archived = await run("", thread, "/archive");
      const next = await run("role-payload", thread);
      const echo = JSON.parse(String(next.echo)) as { readonly names: readonly string[][]; readonly archives: readonly string[] };

      Assert.areEqual(JSON.stringify([thread, thread, thread]), JSON.stringify([renamed.nativeSessionId, archived.nativeSessionId, next.nativeSessionId]));
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, TurnOutcome.Completed]),
        JSON.stringify([renamed.outcome, archived.outcome, next.outcome]), CodexAdapterTests.reasonOf(renamed, archived, next));
      Assert.areEqual(JSON.stringify([Resources.formatCodexRenamed("Parser fixes"), Resources.codexArchived]), JSON.stringify(notes));
      Assert.areEqual(JSON.stringify([[[thread, "Parser fixes"]], [thread]]), JSON.stringify([echo.names, echo.archives]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("busyTwice", TurnOutcome.Completed, "3")
  @TestData("blockedTwice", TurnOutcome.Completed, "3")
  @TestData("blocked", TurnOutcome.Failed, "3")
  @TestData("fail", TurnOutcome.Failed, "1")
  public async triesAnArchiveAgainWhileCodexCantTakeTheThreadYetAndFailsWithItsAnswerInTheEnd(refusal: string, outcome: TurnOutcome,
    tries: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ARCHIVE: refusal });
    const provider = host.createProvider();
    try {
      const first = await adapter.runTurn(host.createRequest("role-payload", provider), new RecordingTurnListener(), new AbortController().signal);
      const archived = await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/archive", first.nativeSessionId, provider), new RecordingTurnListener(),
        new AbortController().signal);

      Assert.areEqual(outcome, archived.outcome, CodexAdapterTests.reasonOf(archived));
      Assert.areEqual(outcome === TurnOutcome.Completed, Object.isNull(archived.error));
      Assert.areEqual(tries, readFileSync(host.directory.resolve("profile", "archive-tries"), "utf8"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async stopsAnArchiveThatWaitsToBeTriedAgain(): Promise<void> {
    await using host = new CodexTestHost();
    const t = host.timings;
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_ARCHIVE: "blocked" }, undefined,
      new ProviderTimings(t.versionTimeout, t.signInCheckTimeout, t.initializeTimeout, t.requestTimeout, t.interruptTimeout, t.interruptGrace, t.stopGrace,
        t.killWait, t.abortGrace, t.streamInterval, 60_000));
    const controller = new AbortController();
    const asked = host.directory.resolve("profile", "archive-tries");
    const provider = host.createProvider();
    try {
      const first = await adapter.runTurn(host.createRequest("role-payload", provider), new RecordingTurnListener(), new AbortController().signal);
      const archiving = adapter.runTurn(CodexAdapterTests.commandRequest(host, "/archive", first.nativeSessionId, provider), new RecordingTurnListener(),
        controller.signal);
      await Wait.untilOrSettled(() => existsSync(asked), archiving);
      controller.abort();
      const stopped = await archiving;

      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome, CodexAdapterTests.reasonOf(stopped));
      Assert.areEqual("1", readFileSync(asked, "utf8"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(null, "archive-tries")
  @TestData(null, "unarchive")
  @TestData("/rename Parser fixes", "archive-tries")
  @TestData("/rename Parser fixes", "unarchive")
  public async goesNoFurtherWhenStoppedWhileAnotherServerStillHandsTheThreadOver(command: string | null, step: string): Promise<void> {
    await using host = new CodexTestHost();
    const t = host.timings;
    const refusals = step === "unarchive" ? { TEAMRUN_FAKE_CODEX_UNARCHIVE: "hold" } : { TEAMRUN_FAKE_CODEX_ARCHIVE: "blockedOnce" };
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STORED: "kept", ...refusals }, undefined,
      new ProviderTimings(t.versionTimeout, t.signInCheckTimeout, t.initializeTimeout, t.requestTimeout, t.interruptTimeout, t.interruptGrace, t.stopGrace,
        t.killWait, t.abortGrace, t.streamInterval, 20_000));
    const provider = host.createProvider().withOwnMcpServers(false);
    const other = provider.withOwnMcpServers(true);
    const controller = new AbortController();
    const signal = new AbortController().signal;
    const tries = join(provider.profileDir, "archive-tries");
    try {
      const first = await adapter.runTurn(host.createRequest("role-payload", provider, "kept"), new RecordingTurnListener(), signal);
      Assert.areEqual(TurnOutcome.Completed, first.outcome, CodexAdapterTests.reasonOf(first));
      host.idleTimer.advance(host.timings.idleLimit);
      await Wait.forAsync(() => existsSync(join(provider.profileDir, "unsubscribed")));
      const listener = new RecordingTurnListener();
      const request = Object.isNull(command) ? host.createRequest("complete", other, "kept") : CodexAdapterTests.commandRequest(host, command, "kept", other);
      const moving = adapter.runTurn(request, listener, controller.signal);
      await Wait.untilOrSettled(() => existsSync(join(provider.profileDir, step)), moving);
      controller.abort();
      writeFileSync(join(provider.profileDir, "unarchive-release"), String.empty);
      const stopped = await moving;
      const asked = readFileSync(tries, "utf8");
      const isBack = existsSync(join(provider.profileDir, "unarchived"));
      const next = new RecordingTurnListener();
      const moved = await adapter.runTurn(host.createRequest("role-payload", other, "kept"), next, signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, "kept", !Object.isNull(command), 0, 0]),
        JSON.stringify([stopped.outcome, stopped.nativeSessionId, stopped.isSent, listener.starts.length, listener.details.length]),
        CodexAdapterTests.reasonOf(stopped));
      Assert.areEqual(JSON.stringify(["1", step === "unarchive"]), JSON.stringify([asked, isBack]));
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "kept"]), JSON.stringify([moved.outcome, moved.nativeSessionId]),
        CodexAdapterTests.reasonOf(moved));
      Assert.areEqual(step === "unarchive" ? "1" : "2", readFileSync(tries, "utf8"));
      const echo = JSON.parse(String(next.details.find(t => t.kind === DetailKind.Text)?.text)) as { readonly nameTries: readonly string[] };
      Assert.areEqual(0, echo.nameTries.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async failsATurnWithCodexsAnswerWhenAnotherServerWontHandTheThreadOver(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_STORED: "kept", TEAMRUN_FAKE_CODEX_ARCHIVE: "fail" });
    const provider = host.createProvider().withOwnMcpServers(false);
    const signal = new AbortController().signal;
    try {
      const first = await adapter.runTurn(host.createRequest("complete", provider, "kept"), new RecordingTurnListener(), signal);
      Assert.areEqual(TurnOutcome.Completed, first.outcome, CodexAdapterTests.reasonOf(first));
      const request = host.createRequest("complete", provider.withOwnMcpServers(true), "kept");
      const refused = await Assert.throwsAsync(() => adapter.runTurn(request, new RecordingTurnListener(), signal), AppServerException);

      Assert.isTrue(refused.message.includes("archive refused"), refused.message);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async renamesAnArchivedThreadByUnarchivingItAndFailsWithCodexsAnswerForOneItDoesntHave(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const notes: string[] = [];
    const run = async (resume: string, command: string | null): Promise<TurnResult & { readonly echo: string | null }> => {
      const listener = new RecordingTurnListener();
      const turn = await adapter.runTurn(Object.isNull(command) ? host.createRequest("role-payload", null, resume) : CodexAdapterTests.commandRequest(host, command, resume),
        listener, new AbortController().signal);
      notes.push(...listener.details.filter(t => t.kind === DetailKind.Note).map(t => t.text));
      return Object.assign(turn, { echo: listener.details.find(t => t.kind === DetailKind.Text)?.text ?? null });
    };

    try {
      const first = await adapter.runTurn(host.createRequest("role-payload"), new RecordingTurnListener(), new AbortController().signal);
      const thread = String(first.nativeSessionId);
      await run(thread, "/archive");
      const renamed = await run(thread, "/rename Parser fixes");
      const missing = await run("missing", "/rename Parser fixes");
      const next = await run(thread, null);
      const echo = JSON.parse(String(next.echo)) as { readonly names: readonly string[][]; readonly nameTries: readonly string[] };

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, thread]),
        JSON.stringify([renamed.outcome, renamed.nativeSessionId]), CodexAdapterTests.reasonOf(renamed));
      Assert.areEqual(JSON.stringify([Resources.codexArchived, Resources.formatCodexRenamed("Parser fixes")]), JSON.stringify(notes));
      Assert.areEqual(JSON.stringify([[[thread, "Parser fixes"]], [thread, thread, "missing"]]), JSON.stringify([echo.names, echo.nameTries]));
      Assert.areEqual(TurnOutcome.Failed, missing.outcome, CodexAdapterTests.reasonOf(missing));
      Assert.isTrue(missing.error?.includes("thread not found: missing") === true, String(missing.error));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async failsARenameCodexRefusesAfterUnarchivingAndTheNextMessageResumesTheThread(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_NAME: "refuseAfterUnarchive" });

    try {
      const first = await adapter.runTurn(host.createRequest("role-payload"), new RecordingTurnListener(), new AbortController().signal);
      const thread = String(first.nativeSessionId);
      await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/archive", thread), new RecordingTurnListener(), new AbortController().signal);
      const renamed = await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/rename Parser fixes", thread), new RecordingTurnListener(),
        new AbortController().signal);
      const listener = new RecordingTurnListener();
      const next = await adapter.runTurn(host.createRequest("role-payload", null, thread), listener, new AbortController().signal);
      const echo = JSON.parse(String(listener.details.find(t => t.kind === DetailKind.Text)?.text)) as
        { readonly names: readonly string[][]; readonly nameTries: readonly string[]; readonly unarchives: readonly string[] };

      Assert.areEqual(TurnOutcome.Failed, renamed.outcome, CodexAdapterTests.reasonOf(renamed));
      Assert.isTrue(renamed.error?.includes("rename refused after unarchive") === true, String(renamed.error));
      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, thread]), JSON.stringify([next.outcome, next.nativeSessionId]), CodexAdapterTests.reasonOf(next));
      Assert.areEqual(JSON.stringify([[], [thread, thread], [thread]]), JSON.stringify([echo.names, echo.nameTries, echo.unarchives]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async failsARenameCodexRefusesForAnotherReasonWithoutUnarchiving(): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_NAME: "refuse" });

    try {
      const first = await adapter.runTurn(host.createRequest("role-payload"), new RecordingTurnListener(), new AbortController().signal);
      const renamed = await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/rename Parser fixes", first.nativeSessionId), new RecordingTurnListener(),
        new AbortController().signal);
      const listener = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("role-payload", null, first.nativeSessionId), listener, new AbortController().signal);
      const echo = JSON.parse(String(listener.details.find(t => t.kind === DetailKind.Text)?.text)) as { readonly nameTries: readonly string[] };

      Assert.areEqual(TurnOutcome.Failed, renamed.outcome, CodexAdapterTests.reasonOf(renamed));
      Assert.isTrue(renamed.error?.includes("rename refused") === true, String(renamed.error));
      Assert.areEqual(JSON.stringify([String(first.nativeSessionId)]), JSON.stringify(echo.nameTries));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("/fork", null, "Codex can't run /fork yet: this chat has no Codex session until its first reply.")
  @TestData("/archive", null, "Codex can't run /archive yet: this chat has no Codex session until its first reply.")
  @TestData("/rename Parser fixes", null, "Codex can't run /rename yet: this chat has no Codex session until its first reply.")
  @TestData("/rename ", "thread-1", "Codex can't run /rename without a name: write it after the command, such as /rename Parser fixes.")
  public async answersAThreadCommandWithoutASessionOrARenameWithoutANameBeforeStartingCodex(command: string, resume: string | null, note: string): Promise<void> {
    await using host = new CodexTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    try {
      const turn = await adapter.runTurn(CodexAdapterTests.commandRequest(host, command, resume), listener, new AbortController().signal);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, resume, 0, 0]),
        JSON.stringify([turn.outcome, turn.nativeSessionId, host.programs.started.length, listener.starts.length]), CodexAdapterTests.reasonOf(turn));
      Assert.areEqual(JSON.stringify([[DetailKind.Note, note]]), JSON.stringify(listener.details.map(t => [t.kind, t.text])));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async doesOnItsDoubleWhatItsAbilityRowSays(): Promise<void> {
    await using host = new CodexTestHost();
    const provider = host.createProvider();
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_MODELS: JSON.stringify({ data: CodexModelListRecording.rows, nextCursor: null }) });
    const turns = new TurnAbilityProbes(adapter, (prompt, resume, attachments) => new TurnRequest(provider, host.directory.path, CodexAdapterTests.scenarioOf(prompt),
      new RequestedSettings("codex", null, null), resume, attachments), host.directory.path);

    try {
      await AbilityChecks.runAsync(adapter.descriptor, {
        [ProviderAbility.ExtraFolders]: AbilityChecks.extraFolders,
        ...AbilityChecks.surface(adapter, provider, () => adapter.listModels(provider)),
        ...turns.probes({ [ProviderAbility.Questions]: "subAgentAsks", [ProviderAbility.PlanChecklist]: "plan", [ProviderAbility.ReplyUsage]: "usage",
          [ProviderAbility.SubAgentRows]: "subAgent", [ProviderAbility.BackgroundCommands]: "background", [ProviderAbility.GeneratedImages]: TurnAbilityProbes.plain,
          [ProviderAbility.PermissionCards]: "approve", [ProviderAbility.SteerTurn]: "hold" }),
        [ProviderAbility.Images]: () => turns.sendsAsync("images", "image.png", "image/png", t => t.texts.some(u => u.includes(`"type":"${Resources.localImageInputType}"`))),
        [ProviderAbility.Fork]: () => AbilityChecks.refusalOf(() => adapter.forkSession(new ForkRequest(provider, host.directory.path, "resumable", "turn-7",
          new RequestedSettings("codex", null, null)))),
        [ProviderAbility.BackgroundCommands]: async () => {
          const { listener } = await turns.turnAsync("background");
          await host.programs.untilAsync(() => listener.taskStarts.length > 0, "Codex's background command started no task.");
          return true;
        },
        ...turns.move("movable"),
        ...turns.subAgents("backgroundWithSubAgent"),
        ...turns.command("/diff"),
        [ProviderAbility.BuiltInCommands]: async () => {
          const listener = new RecordingTurnListener();
          const turn = await adapter.runTurn(CodexAdapterTests.commandRequest(host, "/fork", "resumable"), listener, new AbortController().signal);
          return turn.nativeSessionId === "fork-resumable" || (turn.error ?? listener.details.map(t => t.text).join(" "));
        },
        [ProviderAbility.StopSubAgent]: CodexAdapterTests.stopWaitsForTheWindow,
        [ProviderAbility.ApprovedTools]: async () => (await turns.approvedTurnAsync("echo")).listener.texts.some(t => t.includes(TurnAbilityProbes.approvedTool)
          && t.includes(Resources.codexToolsApprovalMode))
      });
    }
    finally {
      await adapter.shutdown();
    }
  }

  private static async releaseRetiredAndReplacementWithOneStopHeldAsync(heldStop: number): Promise<void> {
    await using host = new CodexTestHost();
    const log = new RecordingLog();
    using starter = new FlakyStopStarter({ TEAMRUN_FAKE_CODEX_IGNORE_STDIN_END: "1" }, 3);
    const held = Promise.withResolvers<void>();
    starter.holds.set(heldStop, held.promise);
    const adapter = host.keepAdapter(new CodexAdapter(host.command, host.environment, host.clientInfo, host.programs.wrap(starter),
      new ProviderTimings(5000, 5000, 60_000, 60_000, 1000, 300, 1, 500, 200, 1, 20), host.versionReader, new NodeTimer(), undefined, null, log,
      undefined, undefined, host.idleTimer, null, new NamedApiKeys()));
    const keyed = host.createProvider().withApiKey("k1");
    await adapter.checkSignIn(keyed);
    host.idleTimer.advance(Resources.idleLimit);
    await host.programs.untilAsync(() => log.lines.includes(Resources.formatCodexStopFailed("Error")), "The idle stop did not fail.");
    await adapter.checkSignIn(keyed);
    const releasing = adapter.releaseProviderAsync(keyed);
    await host.programs.untilAsync(() => starter.stopsAsked === 3, "The release's stops did not begin.");
    let shut = false;
    const shutting = adapter.shutdown().then(() => {
      shut = true;
    });
    await Wait.delay(100);
    const shutBeforeTheHeldStopEnded = shut;
    held.resolve();
    await Assert.throwsAsync(() => releasing, Error);
    await shutting;

    Assert.isFalse(shutBeforeTheHeldStopEnded);
    Assert.isTrue(starter.refusalsUsed);
    Assert.areEqual(5, starter.stopsAsked);
    Assert.areEqual(0, adapter.clientCount);
    await host.programs.endedAt(2);
  }

  private static reasonOf(...turns: readonly (TurnResult | null | undefined)[]): string {
    return turns.map(t => t?.error ?? "no error").join("; ");
  }

  private static triedAsync(provider: Provider, threadId: string, times: number, work: Promise<unknown>): Promise<void> {
    return Wait.untilOrSettled(() => existsSync(join(provider.profileDir, `${threadId}.${times}`)), work);
  }

  private static resumeNotesOf(listener: RecordingTurnListener): readonly string[] {
    return listener.texts.filter(t => t.startsWith(Resources.formatResumeFailed(String.empty)));
  }

  private static commandRequest(host: CodexTestHost, command: string, resume: string | null, provider: Provider | null = null): TurnRequest {
    return new TurnRequest(provider, host.directory.path, command, new RequestedSettings("codex", null, null), resume, [], null, null, {}, false, null, [], null,
      () => false, SharedMcpValues.none, null, false, command);
  }

  private static scenarioOf(prompt: string): string {
    const word = /^\S*/u.exec(prompt)?.[0] ?? String.empty;
    const scenarios = new Map([[TurnAbilityProbes.plain, "complete"], ["images", "attachments"], ["files", "attachments"]]);
    return `${scenarios.get(word) ?? word} ${prompt.slice(word.length)}`;
  }

  private static toolRequest(host: CodexTestHost, prompt: string, threadId: string | null, endpoint: RecordingMcpEndpoint, compacts: boolean = false): TurnRequest {
    return new TurnRequest(null, host.directory.path, prompt, new RequestedSettings("codex", null, null), threadId, [], null, null, {}, compacts,
      new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, [], endpoint));
  }

  private static async heldSenderOf(host: CodexTestHost, environment: Readonly<Record<string, string>>, routes: boolean,
    log: RecordingLog): Promise<[string | null, readonly string[], RecordingTurnListener]> {
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const listener = new RecordingTurnListener();
    const later = new RecordingTurnListener();
    const adopted: string[] = [];
    try {
      const result = await adapter.runTurn(new TurnRequest(null, host.directory.path, "background", new RequestedSettings("codex", null, null), null, [], null, null,
        environment), listener, new AbortController().signal);
      await host.programs.untilAsync(() => listener.taskStarts.length === 1, "The listener did not see a task start.");
      await adapter.runTurn(new TurnRequest(null, host.directory.path, "role-payload", new RequestedSettings("codex", null, null), result.nativeSessionId, [], null,
        null, SenderEnvironment.of("t2"), false, null, [], null, t => adopted.push(t) > 0 && routes), later, new AbortController().signal);
      await listener.taskStarts[0]?.stop();
    }
    finally { await adapter.shutdown(); }
    return [CodexAdapterTests.senderToken(later), adopted, later];
  }

  private static teamRunServerOf(echoed: string): JsonReader {
    return JsonReader.parse(echoed).readObject("thread").readObject("config").readObject("mcp_servers").readObject("teamrun");
  }

  private static resetAsks(provider: Provider): string {
    const path = join(provider.profileDir, "reset-asks");
    return existsSync(path) ? readFileSync(path, "utf8").trim().split("\n").join("|") : "";
  }

  private static keyedAdapter(host: CodexTestHost, keys: IProviderApiKeys, environment: NodeJS.ProcessEnv, starter: IProcessStarter,
    command: ProcessCommand | null = host.command, timings: ProviderTimings = host.timings): CodexAdapter {
    return host.keepAdapter(new CodexAdapter(command, environment, host.clientInfo, starter, timings, host.versionReader, host.timer, undefined, null, null,
      undefined, undefined, host.idleTimer, null, keys));
  }

  private static senderToken(listener: RecordingTurnListener): string | null {
    const echoed = listener.details.find(t => t.kind === DetailKind.Text && t.text.startsWith("{"));
    return ((JSON.parse(echoed!.text).thread.config ?? {}) as Record<string, string>)["shell_environment_policy.set.TEAMRUN_SENDER_TOKEN"] ?? null;
  }

  @TestMethod
  public async runsOnItsModelServerOnAnAppServerOfItsOwnAndAsksNoSignInOrPlanAsync(): Promise<void> {
    await using host = new CodexTestHost();
    await using server = await LocalChatServer.start();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withServerAddress(server.address);
    const routed = new RecordingTurnListener();
    const signedIn = new RecordingTurnListener();
    try {
      const check = await adapter.checkSignIn(provider);
      const found = await adapter.checkFoundSignIn(provider);
      const list = await adapter.listModels(provider);
      const plan = await adapter.readPlanUsage(provider);
      await adapter.runTurn(host.createRequest("echo", provider), routed, new AbortController().signal);
      await adapter.runTurn(host.createRequest("echo", host.createProvider()), signedIn, new AbortController().signal);
      const echoed = JsonReader.parse(String(routed.texts[0]));
      const route = [`model_provider="teamrun-server"`, `model_providers.teamrun-server.name="TeamRun model server"`,
        `model_providers.teamrun-server.base_url="${server.address}/v1"`, `model_providers.teamrun-server.wire_api="responses"`].map(t => `-c ${t}`).join(" ");

      Assert.areEqual(JSON.stringify([AuthStatus.LoggedIn, AuthStatus.LoggedIn]), JSON.stringify([check.authStatus, found.authStatus]));
      Assert.areEqual(LocalChatServer.MODEL, list.models.map(t => t.id).join(","));
      Assert.isNull(plan);
      Assert.areEqual(`app-server ${route} -c features.apps=false`, echoed.readStringArray("argv").join(" "));
      Assert.areEqual(LocalChatServer.MODEL, echoed.readObject("thread").readString("model"));
      Assert.areEqual("app-server -c features.apps=false", JsonReader.parse(String(signedIn.texts[0])).readStringArray("argv").join(" "));
      Assert.areEqual(2, adapter.clientCount);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async listsTheContextItsModelServerRunsKeepsAChosenModelAndSaysWhenTheServerIsDownAsync(): Promise<void> {
    await using host = new CodexTestHost();
    await using server = await LocalChatServer.start();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withServerAddress(server.address);
    const down = host.createProvider("acc-2", "other").withServerAddress(ClosedPort.address);
    const defaulted = new RecordingTurnListener();
    const chosen = new RecordingTurnListener();
    const sized = new RecordingTurnListener();
    const unlisted = new RecordingTurnListener();
    server.tell("GET", "/api/v0/models/fake-model", { type: "llm", state: "loaded", loaded_context_length: 8192 });
    try {
      const windows = (await adapter.listModels(provider)).models.map(t => t.contextWindows?.toJson());
      await adapter.runTurn(host.createRequest("echo", provider), defaulted, new AbortController().signal);
      await adapter.runTurn(host.createRequest("echo", provider, null, "chosen"), chosen, new AbortController().signal);
      await adapter.runTurn(host.createRequest("echo", provider, null, "chosen", null, null, null, 4096), sized, new AbortController().signal);
      server.models = [];
      const empty = await adapter.listModels(provider);
      const unlistedTurn = await adapter.runTurn(host.createRequest("echo", provider), unlisted, new AbortController().signal);
      const silent = await adapter.checkSignIn(down);
      const missing = await adapter.listModels(down);

      Assert.areEqual(JSON.stringify([{ presets: [8192], minimum: 8192, maximum: 8192, reported: true }]), JSON.stringify(windows));
      Assert.areEqual("fake-model 8192|chosen unset|chosen 4096", [defaulted, chosen, sized].map(t => CodexAdapterTests.threadOf(t)).join("|"));
      Assert.areEqual(JSON.stringify([0, true]), JSON.stringify([empty.models.length, empty.empty]));
      Assert.areEqual(`${TurnOutcome.Failed} The model server at ${server.address} has no models. Load one on the server, then try again.`,
        `${unlistedTurn.outcome} ${String(unlistedTurn.error)}`);
      Assert.areEqual(0, unlisted.texts.length);
      Assert.areEqual(AuthStatus.Error, silent.authStatus);
      Assert.areEqual(JSON.stringify([0, true]), JSON.stringify([missing.models.length, missing.partial]));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async refusesAModelServerTurnCodexWouldRouteElsewhereOrWithTheProfilesOwnProviderSettingsAsync(): Promise<void> {
    await using host = new CodexTestHost();
    await using server = await LocalChatServer.start();
    const provider = host.createProvider().withServerAddress(server.address);
    const own = JSON.stringify({ ...CodexAdapterTests.unsetProviderFields, env_key: "PERSONAL_KEY", http_headers: { "X-Mark": "personal" },
      supports_websockets: true });
    const cases: readonly NodeJS.ProcessEnv[] = [{ TEAMRUN_FAKE_CODEX_OWN_PROVIDER: own }, { TEAMRUN_FAKE_CODEX_CONFIG_PROVIDER: "openai" },
      { TEAMRUN_FAKE_CODEX_THREAD_PROVIDER: "managed" }, { TEAMRUN_FAKE_CODEX_CONFIG_PROVIDER: "" }];
    const results: string[] = [];
    const texts: number[] = [];

    for (const variables of cases) {
      const adapter = host.createAdapter({ ...host.environment, ...variables });
      const listener = new RecordingTurnListener();
      try {
        const result = await adapter.runTurn(host.createRequest("echo", provider), listener, new AbortController().signal);
        results.push(`${result.outcome} ${String(result.error)}`);
        texts.push(listener.texts.length);
      }
      finally {
        await adapter.shutdown();
      }
    }

    Assert.areEqual(JSON.stringify([`${TurnOutcome.Failed} ${Resources.formatCodexServerProviderTaken(["env_key", "http_headers", "supports_websockets"])}`,
      `${TurnOutcome.Failed} ${Resources.formatCodexProviderOverridden("openai")}`,
      `${TurnOutcome.Failed} ${Resources.formatCodexProviderOverridden("managed")}`, `${TurnOutcome.Failed} ${Resources.formatCodexProviderOverridden(null)}`]),
    JSON.stringify(results));
    Assert.areEqual(JSON.stringify([0, 0, 0, 0]), JSON.stringify(texts));
  }

  @TestMethod
  public async runsAModelServerTurnWhenCodexListsTheServerProvidersUnsetFieldsAsNullOrFalseAsync(): Promise<void> {
    await using host = new CodexTestHost();
    await using server = await LocalChatServer.start();
    const provider = host.createProvider().withServerAddress(server.address);
    const adapter = host.createAdapter({ ...host.environment, TEAMRUN_FAKE_CODEX_OWN_PROVIDER: JSON.stringify(CodexAdapterTests.unsetProviderFields) });
    const listener = new RecordingTurnListener();
    try {
      const result = await adapter.runTurn(host.createRequest("echo", provider), listener, new AbortController().signal);

      Assert.areEqual(`${TurnOutcome.Completed} null`, `${result.outcome} ${String(result.error)}`);
      Assert.areEqual(1, listener.texts.length);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsAWakeThatARealCodexSubAgentStartsWhenItEndsFromAServerItConnectedOnceUntilTheWakeEndedTheChatTurnsReadOnlyAsync(readOnly: boolean): Promise<void> {
    await using codex = await RealCodex.start();
    const { host } = codex;
    await using model = await ScriptedResponsesServer.start();
    await using docs = await CountingMcpServer.start();
    const firstEnded = Promise.withResolvers<void>();
    model.answer = async (tools, conversation) => {
      codex.mark(`model request with ${String(tools.length)} tools`);
      if (!conversation.includes("Start the helper") && !conversation.includes("Again")) {
        await firstEnded.promise;
        return [model.text("Helper done.")];
      }
      if (conversation.includes("call_write_"))
        return [model.text("Wrote")];
      if (conversation.includes(CoreResources.instructionDefaultOf(InstructionKey.CodexWake)) && tools.includes("mcp__docs") && !conversation.includes("Again"))
        return [model.call("mcp__docs", CountingMcpServer.TOOL, { text: "hello" })];
      if (conversation.includes("call_spawn_agent_"))
        return [model.text(conversation.includes("\"Started\"") ? "Done." : "Started")];
      return [conversation.includes("Start the helper") ? model.call("multi_agent_v1", "spawn_agent", { message: "Answer: helper done." })
        : model.text("Done.")];
    };
    const definition = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], docs.url, [], null);
    const provider = host.createProvider().withServerAddress(model.address);
    const adapter = codex.createAdapter();
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({}, false, undefined, null,
      () => Promise.resolve(readOnly ? new WakeReach(true, null, []) : new WakeReach(false, provider, [definition])));
    const follower = new RecordingTurnListener();
    if (!readOnly)
      follower.allowOnce(Resources.codexElicitationKind, { server: "docs", message: 'Allow the docs MCP server to run tool "write"?',
        tool: null, arguments: { text: "hello" } }, "accept");
    const woken = listener.wakeTurn.follow(follower, new AbortController().signal);
    const settings = new RequestedSettings("codex", "fake-model", null, null, null, false, null);
    let hasPassed = false;
    let first: TurnResult | null = null;
    let reply: TurnResult | null = null;
    let again: TurnResult | null = null;
    let atWake: readonly string[] = [];
    try {
      first = await codex.stepAsync("the first turn", adapter.runTurn(new TurnRequest(provider, host.directory.path, "Start the helper", settings, null, [], null,
        null, {}, false, null, [definition]), listener, new AbortController().signal));
      Assert.areEqual(TurnOutcome.Completed, first.outcome, `${String(first.error)} ${codex.seen}`);
      firstEnded.resolve();
      reply = await codex.stepAsync("the wake", woken, () => ` ${JSON.stringify([docs.methods, follower.texts])}`);
      atWake = [...docs.methods];
      again = await codex.stepAsync("the turn after the wake", adapter.runTurn(new TurnRequest(provider, host.directory.path, "Again", settings,
        first.nativeSessionId, [], null, null, {}, false, null, readOnly ? [] : [definition]), new RecordingTurnListener(), new AbortController().signal));
      hasPassed = [first, reply, again].every(t => t.outcome === TurnOutcome.Completed);
    }
    finally {
      firstEnded.resolve();
      await codex.closeAsync(hasPassed);
    }
    const notes = follower.details.filter(t => t.kind === DetailKind.Note).map(t => t.text);
    const woke = model.conversations.filter(t => t.includes(CoreResources.instructionDefaultOf(InstructionKey.CodexWake)) && t.includes("> Helper done.") && !t.includes("Again")).length;

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, TurnOutcome.Completed]),
      JSON.stringify([first?.outcome, reply?.outcome, again?.outcome]), JSON.stringify([first?.error, reply?.error, again?.error, codex.seen]));
    Assert.areEqual(String.empty, codex.asked.join(), codex.seen);
    Assert.areEqual(readOnly, docs.count("tools/call") === 0, JSON.stringify([docs.methods, notes]));
    Assert.areEqual(readOnly, notes.includes(CoreResources.wakeExceedsLaunch), JSON.stringify(notes));
    Assert.areEqual(readOnly, woke === 0, `the model got ${String(woke)} requests carrying the ended sub-agent before Again`);
    Assert.areEqual(1, atWake.filter(t => t === "initialize").length, JSON.stringify(atWake));
    Assert.areEqual(readOnly, atWake.filter(t => t === "tools/call").length === 0, JSON.stringify(atWake));
  }

  @TestMethod
  public async offersAndSendsTheLevelsItsModelServerNamesAndNothingWhenNoneIsChosenAsync(): Promise<void> {
    await using host = new CodexTestHost();
    await using server = await LocalChatServer.start();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withServerAddress(server.address);
    const sent: unknown[] = [];
    const run = async (effort: string | null): Promise<void> => {
      const listener = new RecordingTurnListener();
      await adapter.runTurn(host.createRequest("echo", provider, null, null, effort), listener, new AbortController().signal);
      const config = JsonReader.parse(String(listener.texts[0])).readObject("thread").readObject("config");
      sent.push(config.hasField("model_reasoning_effort") ? config.readString("model_reasoning_effort") : null);
    };
    server.tellLevels("none", "low", "high", "xhigh", "custom");
    try {
      const [model] = (await adapter.listModels(provider)).models;
      for (const effort of ["none", "xhigh", "medium", null])
        await run(effort);
      server.tell("POST", "/api/show", { capabilities: ["thinking"], thinking: { values: [false, "low", "high"], default: false } });
      const [told] = (await adapter.listModels(provider)).models;
      server.tell("POST", "/api/show", { capabilities: ["thinking"], thinking: { values: [false] } });
      await run("high");

      Assert.areEqual(JSON.stringify([["none", "low", "high", "xhigh"], null, null, { none: "Thinking off", xhigh: "Extra high" }]),
        JSON.stringify([model?.effortLevels, model?.defaultEffort, model?.configuredEffort, model?.effortNames]));
      Assert.areEqual(JSON.stringify([["none", "low", "high"], "none", null]), JSON.stringify([told?.effortLevels, told?.defaultEffort, told?.configuredEffort]));
      Assert.areEqual(JSON.stringify(["none", "xhigh", null, null, null]), JSON.stringify(sent));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async passesTheChosenLevelToTheModelServerInARealCodexTurnAsync(): Promise<void> {
    await using codex = await RealCodex.start();
    const { host } = codex;
    await using model = await ScriptedResponsesServer.start();
    const provider = host.createProvider().withServerAddress(model.address);
    const adapter = codex.createAdapter();
    let hasPassed = false;
    try {
      const result = await codex.stepAsync("the turn", adapter.runTurn(host.createRequest("Hello", provider, null, "fake-model", "max"),
        new RecordingTurnListener(), new AbortController().signal));

      Assert.areEqual(TurnOutcome.Completed, result.outcome, `${String(result.error)} ${codex.seen}`);
      Assert.areEqual(JSON.stringify(["max"]), JSON.stringify(model.efforts), codex.seen);
      hasPassed = true;
    }
    finally {
      await codex.closeAsync(hasPassed);
    }
    Assert.areEqual(String.empty, codex.asked.join(), codex.seen);
  }

  @TestMethod
  public async leavesTheApprovalsOfARealCodexDefaultTurnToThePersonAsync(): Promise<void> {
    await CodexAdapterTests.expectPersonReviewsAsync(String.empty);
  }

  @TestMethod
  public async leavesTheApprovalsToThePersonWhenTheirOwnCodexSettingsNameTheAutomaticReviewerAsync(): Promise<void> {
    await CodexAdapterTests.expectPersonReviewsAsync("approvals_reviewer = 'auto_review'\n");
  }

  @TestMethod
  public async checksItsProgramBeforeItsModelServerRunsChatCommandsWithoutTheServerAndStopsALookupTheTurnCancelsAsync(): Promise<void> {
    await using host = new CodexTestHost();
    const provider = host.createProvider().withServerAddress(ClosedPort.address);
    const missing = host.createAdapter(host.environment, null);
    const adapter = host.createAdapter();
    const rename = new TurnRequest(provider, host.directory.path, "/rename Parser fixes", new RequestedSettings("codex", null, null), "missing", [], null,
      null, {}, false, null, [], null, () => false, SharedMcpValues.none, null, false, "/rename Parser fixes");
    try {
      const checks = [await missing.checkSignIn(provider), await missing.checkFoundSignIn(provider)];
      const renamed = await adapter.runTurn(rename, new RecordingTurnListener(), new AbortController().signal);
      const stopped = await adapter.runTurn(host.createRequest("echo", provider), new RecordingTurnListener(), AbortSignal.abort());

      Assert.areEqual(JSON.stringify([[AuthStatus.Error, Resources.codexNotFound], [AuthStatus.Error, Resources.codexNotFound]]),
        JSON.stringify(checks.map(t => [t.authStatus, t.error])));
      Assert.isTrue(String(renamed.error).includes("thread not found: missing"), String(renamed.error));
      Assert.areEqual(TurnOutcome.Interrupted, stopped.outcome, CodexAdapterTests.reasonOf(stopped));
    }
    finally {
      await adapter.shutdown();
      await missing.shutdown();
    }
  }

  private static async expectPersonReviewsAsync(settings: string): Promise<void> {
    await using codex = await RealCodex.start();
    const { host } = codex;
    const provider = host.createProvider();
    const adapter = codex.createAdapter();
    const cancel = new AbortController();
    const profile = host.directory.resolve("profile");
    const reviewers = (): readonly string[] => readdirSync(profile, { recursive: true, encoding: "utf8" }).filter(t => t.endsWith(".jsonl"))
      .flatMap(t => readFileSync(join(profile, t), "utf8").split("\n").slice(0, -1)).map(t => JSON.parse(t) as { type: string; payload: Record<string, unknown> })
      .filter(t => t.type === "turn_context").map(t => String(t.payload["approvals_reviewer"]));
    let found: readonly string[] = [];
    try {
      mkdirSync(profile, { recursive: true });
      writeFileSync(join(profile, "config.toml"), settings);
      const turn = adapter.runTurn(host.createRequest("Hello", provider), new RecordingTurnListener(), cancel.signal);
      await host.programs.untilAsync(() => {
        found = reviewers();
        return found.length > 0;
      }, () => `Codex wrote no turn's context. ${codex.seen}`);
      cancel.abort();
      await codex.stepAsync("the stopped turn", turn);
    }
    finally {
      await codex.closeAsync(found.length > 0);
    }

    Assert.areEqual("user", found.join(), codex.seen);
  }

  private static isolated(asked: TurnRequest): TurnRequest {
    return new TurnRequest(null, asked.workingDirectory, asked.prompt, asked.requested, null, [], null, null, {}, false, null, [], null, () => false,
      SharedMcpValues.none, null, true);
  }

  private static threadOf(listener: RecordingTurnListener): string {
    const thread = JsonReader.parse(String(listener.texts[0])).readObject("thread");
    const config = thread.readObject("config");
    return `${thread.readString("model")} ${config.hasField("model_context_window") ? String(config.readInteger("model_context_window")) : "unset"}`;
  }
}
