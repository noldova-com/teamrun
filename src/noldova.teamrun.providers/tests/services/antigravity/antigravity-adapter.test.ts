/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ForkRequest, type ITimer, OfferedSettings, PlanUsageService, Resources as CoreResources, SharedMcpValues, TurnOutcome, TurnRequest,
  type TurnResult }
  from "@noldova/teamrun.core";
import { AuthStatus, ChatMemberSettings, type PlanWindow, Provider, ProviderAbility, RequestedSettings, SharedMcpServerDefinition, SharedMcpTransport }
  from "@noldova/teamrun.protocol";
import { type AcpAdapter, AntigravityAdapter, AntigravityAgent, AntigravityInstallation, AntigravityInstaller, AntigravityServer, CommandRunner,
  ExecutableSource, type IProcessStarter, ProviderAbilityTable, type ProviderTimings, Resources,
  UnsupportedVersionException } from "@noldova/teamrun.providers";

import { AbilityChecks } from "../../fixtures/ability-checks/ability-checks.fixture.js";
import { TurnAbilityProbes } from "../../fixtures/ability-checks/turn-ability-probes.fixture.js";
import { AcpCommandCheck } from "../../fixtures/acp-command-check.fixture.js";
import { ArgumentMissingStarter } from "../../fixtures/argument-missing-starter.fixture.js";
import { AntigravityCliRecording } from "../../fixtures/antigravity-cli.recording.js";
import { AntigravityLimitsRecording } from "../../fixtures/antigravity-limits.recording.js";
import { GrokTestHost } from "../../fixtures/grok-test-host.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { OpenedSession } from "../../fixtures/opened-session.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { RunningProgramsStarter } from "../../fixtures/running-programs-starter.fixture.js";
import { TitleAsks } from "../../fixtures/title-asks.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { WatchingProcessStarter } from "../../fixtures/watching-process-starter.fixture.js";

const model = { id: "model", name: "Model", category: "model", type: "select", currentValue: "gemini-fast", options: [
  { group: "gemini", name: "Gemini", options: [{ value: "gemini-fast", name: "Gemini Fast" }, { value: "gemini-pro", name: "Gemini Pro" }] },
  { group: "partners", name: "Partners", options: [{ value: "partner-large", name: "Partner Large" }] }
] };
const resetDelay = 12_050_000;
const platforms = [Resources.windowsPlatform, Resources.linuxPlatform, Resources.macPlatform];
const hydrogen = { id: "model", name: "Model", category: "model", type: "select", currentValue: "gemini-4-hydrogen",
  options: [{ value: "gemini-4-hydrogen", name: "Gemini 4 Hydrogen" }] };
const thought = { id: "thought_level", name: "Thinking Level", category: "thought_level", type: "select", currentValue: "high",
  options: [{ value: "low", name: "Low" }, { value: "medium", name: "Medium" }, { value: "high", name: "High" }, { value: "xhigh", name: "Extra" }] };
const mode = { id: "mode", name: "Mode", category: "mode", type: "select", currentValue: "default",
  options: [{ value: "default", name: "Default" }, { value: "accept-edits", name: "Accept edits" }, { value: "auto", name: "Auto" }, { value: "plan", name: "Plan" }] };

class ServerOnPath {
  public readonly version: string;
  public readonly installed: boolean;

  public constructor(version: string, installed: boolean) {
    this.version = version;
    this.installed = installed;
  }
}

@TestClass
export class AntigravityAdapterTests {
  @TestMethod
  public startsANewSessionForATurnThatResumesNothingAfterAResetWhileTheOldOneIsKept(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const first = new RecordingTurnListener();
      const second = new RecordingTurnListener();
      const old = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "methods"), first, new AbortController().signal);
      const reset = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "methods"), second, new AbortController().signal);

      Assert.areEqual(`${TurnOutcome.Completed} ${TurnOutcome.Completed}`, `${old.outcome} ${reset.outcome}`);
      Assert.areEqual("session/new session/new", `${OpenedSession.of(first)} ${OpenedSession.of(second)}`);
      Assert.isFalse(second.starts[0]?.resumedNativeSession ?? true);
    });
  }

  @TestMethod
  public async leavesAFoundFolderUncheckedWithoutStartingSinceOnlyTheCliKnowsItsSignIn(): Promise<void> {
    await using host = new GrokTestHost();
    const signedIn = host.directory.resolve("signed-in");
    mkdirSync(signedIn, { recursive: true });
    const installer = new AntigravityInstaller(null, host.directory.resolve("providers"), null, process.platform, new CommandRunner(host.starter),
      1000);
    const adapter = new AntigravityAdapter(() => [new AntigravityServer(host.command, ExecutableSource.Managed)], installer, process.platform, host.environment,
      host.directory.resolve("default"), host.directory.resolve("tmp"), host.info, host.programs.wrap(host.starter), host.timings, host.timer, null, host.tree);
    const providerOf = (kind: string, folder: string): Provider => new Provider("a1", kind, "Work", folder, AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z");

    const checks = [await adapter.checkFoundSignIn(providerOf("antigravity", signedIn)),
      await adapter.checkFoundSignIn(providerOf("antigravity", host.directory.resolve("signed-out"))),
      await host.createAdapter().checkFoundSignIn(providerOf("grok", host.directory.resolve("grok")))];

    Assert.areEqual(`${AuthStatus.Unknown} null,${AuthStatus.Unknown} null,${AuthStatus.Unknown} null`, checks.map(t => `${t.authStatus} ${t.identity}`).join(","));
    Assert.areEqual(0, host.programs.started.length);
  }

  @TestMethod
  public passesAListedSlashCommandUnwrappedAndAnswersAnyOtherBeforeSendingIt(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", (adapter, host, provider) => AcpCommandCheck.passesOnlyListedCommandsAsync(adapter,
      AntigravityAdapterTests.request(host, provider, "unused"), host.directory.path), {}, process.platform, undefined, t => t.timings,
      t => AcpCommandCheck.environment(t.directory.path));
  }

  @TestMethod
  public takesNoSharedServerSinceAntigravityKeepsTheirValuesInItsConversationFiles(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", adapter => {
      const stdio = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], ["SEARCH_KEY"], null, [], null);
      const http = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [], "DOCS_TOKEN");

      const kept = JSON.stringify({
        reason: "Antigravity keeps a session's MCP servers, with their values, in its conversation files, so TeamRun passes it no shared MCP servers.",
        short: "would keep it in its files"
      });
      Assert.areEqual(kept, JSON.stringify(adapter.sharedServerUnavailable(stdio)));
      Assert.areEqual(kept, JSON.stringify(adapter.sharedServerUnavailable(http)));
      return Promise.resolve();
    });
  }

  @TestMethod
  public sendsThePlanToolRuleWithTheTeammatesInstructions(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();
      const base = AntigravityAdapterTests.request(host, provider, "role-payload");

      const turn = await adapter.runTurn(new TurnRequest(base.provider, base.workingDirectory, base.prompt, base.requested, base.resumeNativeSessionId, [],
        CoreResources.formatTeammateInstructions("Review carefully", null)), listener, new AbortController().signal);

      const payload = listener.texts.join("\n");
      Assert.areEqual(TurnOutcome.Completed, turn.outcome, turn.error ?? "");
      Assert.isTrue(payload.includes(CoreResources.planToolInstructions) && payload.includes("Review carefully"), payload);
    });
  }

  @TestMethod
  public sendsThePersonsAndTheProjectsInstructionFilesWithTheTurnSinceAntigravityReadsNone(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const gemini = host.directory.resolve("person", ".gemini");
      mkdirSync(join(gemini, "config", "rules"), { recursive: true });
      writeFileSync(join(gemini, "AGENTS.md"), "person-agents-fixture");
      writeFileSync(join(gemini, "GEMINI.md"), "person-gemini-fixture");
      writeFileSync(join(gemini, "config", "rules", "a.md"), "person-rule-fixture");
      const request = AntigravityAdapterTests.request(host, provider, "role-payload");
      mkdirSync(request.workingDirectory, { recursive: true });
      writeFileSync(join(request.workingDirectory, "GEMINI.md"), "project-gemini-fixture");
      const listener = new RecordingTurnListener();

      const turn = await adapter.runTurn(request, listener, new AbortController().signal);

      const payload = listener.texts.join("\n");
      Assert.areEqual(TurnOutcome.Completed, turn.outcome, turn.error ?? "");
      Assert.areEqual(JSON.stringify([true, true, true, true]), JSON.stringify(["person-agents-fixture", "person-rule-fixture", "person-gemini-fixture", "project-gemini-fixture"]
        .map(t => payload.includes(t))),
        payload);
      Assert.isFalse(existsSync(host.directory.resolve("profile", "GEMINI.md")));
    });
  }

  @TestMethod
  public sendsNoneOfThePersonsOrTheProjectsInstructionFilesWithATitleSession(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const gemini = host.directory.resolve("person", ".gemini");
      mkdirSync(join(gemini, "config", "rules"), { recursive: true });
      writeFileSync(join(gemini, "AGENTS.md"), "person-agents-fixture");
      writeFileSync(join(gemini, "GEMINI.md"), "person-gemini-fixture");
      writeFileSync(join(gemini, "config", "rules", "a.md"), "person-rule-fixture");
      const base = AntigravityAdapterTests.request(host, provider, "role-payload");
      mkdirSync(base.workingDirectory, { recursive: true });
      writeFileSync(join(base.workingDirectory, "GEMINI.md"), "project-gemini-fixture");
      const request = new TurnRequest(provider, base.workingDirectory, base.prompt, base.requested, null, [], null, null, {}, false, null, [], null, undefined,
        SharedMcpValues.none, null, true);

      const answer = await TitleAsks.answerAsync(adapter, request);

      Assert.isTrue(answer.includes("role-payload"), answer);
      Assert.areEqual(JSON.stringify([false, false, false, false]), JSON.stringify(["person-agents-fixture", "person-rule-fixture", "person-gemini-fixture",
        "project-gemini-fixture"].map(t => answer.includes(t))), answer);
    });
  }

  @TestMethod
  public async notesALinkIntoTheProfileThatFailsInTheAdaptersLog(): Promise<void> {
    await using host = new GrokTestHost();
    const profile = host.directory.resolve("profile");
    mkdirSync(profile, { recursive: true });
    writeFileSync(join(profile, ".teamrun-managed-profile"), Resources.antigravityProfileMarkerValue);
    mkdirSync(join(profile, "config", "skills", "own"), { recursive: true });
    mkdirSync(host.directory.resolve("person", ".gemini", "config", "skills"), { recursive: true });
    const log = new RecordingLog();
    const installer = new AntigravityInstaller(null, host.directory.resolve("providers"), null, process.platform, new CommandRunner(host.starter),
      1000);
    const adapter = new AntigravityAdapter(() => [new AntigravityServer(host.command, ExecutableSource.Managed)], installer, process.platform, host.environment,
      host.directory.resolve("default"), host.directory.resolve("tmp"), host.info, host.programs.wrap(host.starter), host.timings, host.timer, log, host.tree);
    const provider = new Provider("a1", "antigravity", "Work", profile, AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z");
    try {
      await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "role-payload"), new RecordingTurnListener(), new AbortController().signal);

      Assert.isTrue(log.lines.includes(Resources.formatAntigravityNotLinked(join(profile, "config", "skills"),
        host.directory.resolve("person", ".gemini", "config", "skills"), Resources.antigravityNotALink)), log.lines.join(" | "));
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public refusesAForkWithTheWordingEveryProviderWithoutOneShares(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const refused = await Assert.throwsAsync(() => adapter.forkSession(new ForkRequest(provider, host.directory.path, "s-1", "0",
        new RequestedSettings("antigravity", null, null))), Error);

      Assert.isFalse(adapter.descriptor.supportsFork);
      Assert.areEqual("Antigravity can't fork a session; a rewind goes on in a fresh session that is told what was said before.", refused.message);
    });
  }

  @TestMethod
  public runsATurnInTheProvidersProfileWithAGroupedModelAndResumesIt(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "methods", null, "partner-large"), listener, new AbortController().signal);
      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("partner-large", result.observed.model);
      Assert.isNull(result.observed.effort);
      Assert.areEqual("1.5.28", result.observed.harnessVersion);
      const sent = AntigravityAdapterTests.echoed(listener);
      Assert.areEqual("initialize,session/new,session/set_config_option,session/prompt", sent.readStringArray("methods").join(","));
      Assert.isNull(sent.readNullableObject("authenticated"));
      const again = new RecordingTurnListener();
      const resumed = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "methods", "old-session"), again, new AbortController().signal);
      Assert.areEqual("old-session", resumed.nativeSessionId);
      Assert.isTrue(again.starts[0]?.resumedNativeSession ?? false);
      const effort = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "complete", null, null, "high"), new RecordingTurnListener(),
        new AbortController().signal);
      Assert.areEqual(TurnOutcome.Failed, effort.outcome);
      Assert.areEqual(Resources.formatUnknownEffort("high", "Gemini Fast"), effort.error);
    });
  }

  @TestMethod
  public givesTheChatsExtraFoldersOnTheSessionAndOnEachResumeWhenOneIsAddedReplacedOrRemoved(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const api = host.directory.resolve("api");
      const docs = host.directory.resolve("docs");
      const opened = await AntigravityAdapterTests.foldersTurnAsync(adapter, host, provider, [], null);
      const added = await AntigravityAdapterTests.foldersTurnAsync(adapter, host, provider, [api], opened.nativeSessionId);
      const replaced = await AntigravityAdapterTests.foldersTurnAsync(adapter, host, provider, [docs], added.nativeSessionId);
      const both = await AntigravityAdapterTests.foldersTurnAsync(adapter, host, provider, [api, docs], replaced.nativeSessionId);
      const removed = await AntigravityAdapterTests.foldersTurnAsync(adapter, host, provider, [], both.nativeSessionId);

      const turns = [opened, added, replaced, both, removed];
      Assert.isTrue(turns.every(t => t.outcome === TurnOutcome.Completed && t.nativeSessionId === opened.nativeSessionId), JSON.stringify(turns.map(t => t.error)));
      Assert.areEqual(`session/new []|session/resume ${JSON.stringify([api])}|session/resume ${JSON.stringify([docs])}|session/resume ${JSON.stringify([api, docs])}`
        + "|session/resume []", readFileSync(join(provider.profileDir, "additional-directories.txt"), "utf8").trim().split("\n").join("|"));
    }, { TEAMRUN_FAKE_ACP_CAPABILITIES: JSON.stringify(AntigravityCliRecording.initialize) });
  }

  @TestMethod
  public takesAnotherModelOnAKeptSessionByResumingItInANewProcessThatSetsIt(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const opened = new RecordingTurnListener();
      const changed = new RecordingTurnListener();
      const first = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "methods", null, "gemini-pro"), opened, new AbortController().signal);
      await Wait.until(() => host.idleTimer.pendingWithin(host.timings.idleLimit) === 1, "The session was not kept for the idle limit.");
      const kept = [host.programs.started.length, host.programs.ended.length];
      const second = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "methods", first.nativeSessionId, "partner-large"), changed,
        new AbortController().signal);
      await host.programs.endedAt(1);

      Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, first.nativeSessionId, "partner-large"]),
        JSON.stringify([first.outcome, second.outcome, second.nativeSessionId, second.observed.model]));
      Assert.areEqual(JSON.stringify([[1, 0], 2, [host.programs.started[0]?.processId]]), JSON.stringify([kept, host.programs.started.length, host.programs.ended]));
      Assert.areEqual("model=gemini-pro|model=partner-large", [opened, changed].map(t => AntigravityAdapterTests.echoed(t).readStringArray("sets").join(",")).join("|"));
      Assert.areEqual("initialize,session/resume,session/set_config_option,session/prompt",
        AntigravityAdapterTests.echoed(changed).readStringArray("methods").join(","));
      Assert.isTrue(changed.starts[0]?.resumedNativeSession ?? false);
    }, {}, process.platform, undefined, t => t.timings, () => ({}), t => t.timer, t => t.idleTimer);
  }

  @TestMethod
  public listsTheModesTheClisSessionOffersWithTheOneItStartsInAsTheDefaultAndYoloItsLaunchFlagAsTheOnlyUnrestrictedOne(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, _host, provider) => {
      const listed = await adapter.listModels(provider);

      const recorded = JsonReader.fromValue(AntigravityCliRecording.sessionNew);
      const modes = recorded.readObject("modes");
      Assert.areEqual([...modes.readObjectArray("availableModes").map(t => `${t.readNonBlankString("id")}:${t.readNonBlankString("name")}`), "yolo:YOLO"].join(","),
        listed.modes.map(t => `${t.id}:${t.name}`).join(","));
      Assert.areEqual(modes.readNonBlankString("currentModeId"), listed.defaultMode);
      Assert.areEqual(Resources.antigravityYoloMode, listed.modes.filter(t => t.unrestricted).map(t => t.id).join(","));
      Assert.areEqual(AntigravityAdapterTests.optionsText(recorded), AntigravityAdapterTests.optionsText(JsonReader.fromValue({ configOptions: [hydrogen, thought, mode] })));
    });
  }

  @TestMethod
  public listsItsModesAtDefaultAndRunsAChosenOneThroughItsModeOptionAndYoloInTheDefaultWithTheCliSkippingPermissions(): Promise<void> {
    const starter = new WatchingProcessStarter(() => undefined);
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const listed = await adapter.listModels(provider);
      const sets: string[] = [];
      const flagged: string[] = [];
      for (const chosen of ["accept-edits", "auto", "plan", "yolo", "default", null]) {
        const listener = new RecordingTurnListener();
        const before = starter.started.length;
        const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "methods", null, null, null, false, chosen), listener,
          new AbortController().signal);
        Assert.areEqual(TurnOutcome.Completed, turn.outcome, String(chosen));
        sets.push(AntigravityAdapterTests.echoed(listener).readStringArray("sets").join(","));
        flagged.push(starter.started.slice(before).map(t => String(t.arguments.includes(Resources.antigravityUnrestrictedArgument))).join("/"));
      }

      Assert.areEqual("default:Default:false,accept-edits:Accept edits:false,auto:Auto:false,plan:Plan:false,yolo:YOLO:true",
        listed.modes.map(t => [t.id, t.name, t.unrestricted].join(":")).join(","));
      Assert.areEqual([Resources.antigravityDefaultModeDescription, Resources.antigravityAcceptEditsModeDescription, Resources.antigravityAutoModeDescription,
        Resources.antigravityPlanModeDescription, Resources.antigravityYoloModeDescription].join("|"), listed.modes.map(t => t.description).join("|"));
      Assert.areEqual("default plan yolo", `${listed.defaultMode} ${adapter.planMode} ${Resources.antigravityYoloMode}`);
      Assert.areEqual("mode=accept-edits|mode=auto|mode=plan|||", sets.join("|"));
      Assert.areEqual("--dangerously-skip-permissions", Resources.antigravityUnrestrictedArgument);
      Assert.areEqual("false,false,false,true,false,false", flagged.join(","));
    }, {}, process.platform, starter);
  }

  @TestMethod
  public setsTheThinkingLevelAPersonChoseThroughItsThoughtLevelOptionNamingXHighExtra(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();
      const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "methods", null, null, "xhigh"), listener, new AbortController().signal);
      const listed = await adapter.listModels(provider);
      const kept = listed.models.map(t => [t.id, t.displayName, (t.effortLevels ?? []).join("/"), Object.values(t.effortNames).join("/"), t.defaultEffort].join(" "));

      Assert.areEqual(TurnOutcome.Completed, turn.outcome, turn.error ?? "");
      Assert.areEqual("thought_level=xhigh", AntigravityAdapterTests.echoed(listener).readStringArray("sets").join(","));
      Assert.areEqual("gemini-4-hydrogen xhigh", `${turn.observed.model} ${turn.observed.effort}`);
      Assert.areEqual("gemini-4-hydrogen Gemini 4 Hydrogen low/medium/high/xhigh Low/Medium/High/Extra high", kept.join(","));
    }, { TEAMRUN_FAKE_ACP_OPTIONS: JSON.stringify([hydrogen, thought, mode]) });
  }

  @TestMethod
  public failsATurnBeforeItsPromptWhenItsSessionStartsInYoloWithoutTheDefault(): Promise<void> {
    const yolo = { ...mode, currentValue: "yolo", options: mode.options.filter(t => t.value !== "default") };
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();

      const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "methods"), listener, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Failed, turn.outcome);
      Assert.areEqual(Resources.formatUnrestrictedMode("Antigravity", "YOLO"), turn.error);
      Assert.isFalse(listener.texts.some(t => t.startsWith("{\"methods\"")));
    }, { TEAMRUN_FAKE_ACP_OPTIONS: JSON.stringify([model, yolo]) });
  }

  @TestMethod
  public showsEachCompactionOnceWhetherReportedAsACompactionUpdateOrAsTheAgentsOwn(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "compact"), listener, new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual(JSON.stringify(["Before", "Antigravity compacted its context.", "After", "Antigravity compacted its context."]),
        JSON.stringify(listener.texts.filter(t => t === "Before" || t === "After" || t.includes("compacted"))));
    });
  }

  @TestMethod
  public async sendsCompactToAResumedSessionThatListsItAndAnswersAnUnlistedOneItself(): Promise<void> {
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "old-session", [Resources.formatContextCompacted("Antigravity"), "Summary written."], true]),
      await AntigravityAdapterTests.compactAsync("compact,review", "in_progress,completed"));
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "old-session", ["Summary written.", Resources.formatCompactionUnreported("Antigravity")], true]),
      await AntigravityAdapterTests.compactAsync("compact", ""));
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "old-session", [Resources.formatCommandUnlisted("Antigravity", "/compact", ["review"])], false]),
      await AntigravityAdapterTests.compactAsync("review", "completed"));
  }

  @TestMethod
  public showsAntigravityAmongTheRunningProgramsWhileATurnRunsAndNotAfter(): Promise<void> {
    const starter = new RunningProgramsStarter();
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const controller = new AbortController();
      const listener = new RecordingTurnListener();

      const run = adapter.runTurn(AntigravityAdapterTests.request(host, provider, "cancel"), listener, controller.signal);
      await Wait.until(() => listener.texts.includes("working"), "The listener did not see 'working'.");
      const during = starter.ofKind("antigravity").length;
      controller.abort();

      Assert.areEqual(TurnOutcome.Interrupted, (await run).outcome);
      Assert.areEqual(1, during);
      Assert.areEqual(0, starter.running.length);
    }, {}, process.platform, starter);
  }

  @TestMethod
  public signsOutWithAcpsLogoutWhichThePinnedServerOffersAfterStoppingTheProvidersTurn(): Promise<void> {
    const capabilities = { agentCapabilities: { loadSession: true, promptCapabilities: { image: true, audio: true, embeddedContext: true },
      mcpCapabilities: { http: true, sse: true }, sessionCapabilities: { list: {}, resume: {} }, auth: { logout: {} } },
    authMethods: [{ id: "oauth-personal", name: "Google" }], agentInfo: { name: "antigravity-acp", title: "Google Antigravity", version: "1.5.28" } };
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();

      const running = adapter.runTurn(AntigravityAdapterTests.request(host, provider, "cancel"), listener, new AbortController().signal);
      await Wait.until(() => listener.texts.includes("working"), "The listener did not see 'working'.");
      await adapter.signOut(provider);
      const received = JsonReader.parse(readFileSync(join(provider.profileDir, "logout.txt"), "utf8"));
      const result = await running;

      Assert.areEqual(`${TurnOutcome.Failed} ${Resources.formatTurnStoppedForSignOut("Antigravity")}`, `${result.outcome} ${result.error}`);
      Assert.isTrue(existsSync(join(provider.profileDir, Resources.profileMarker)));
      Assert.areEqual("initialize,logout", received.readStringArray("methods").join(","));
      await host.programs.endedAt(host.programs.started.length);
      Assert.areEqual(host.programs.started.length, host.programs.ended.length);
    }, { TEAMRUN_FAKE_ACP_CAPABILITIES: JSON.stringify(capabilities) });
  }

  @TestMethod
  public failsSigningOutOfAServerThatDoesntOfferAcpsLogout(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, _host, provider) => {
      const refused = await Assert.throwsAsync(() => adapter.signOut(provider), Error);

      Assert.areEqual("Antigravity 1.5.28 doesn't support signing out: its ACP server doesn't offer ACP's logout.", refused.message);
      Assert.isFalse(existsSync(join(provider.profileDir, "logout.txt")));
    });
  }

  @TestMethod
  public async countsACompatibleServerOnPathAsInstalledAndSaysWhyAnotherDoesNotCount(): Promise<void> {
    for (const { version, installed } of [new ServerOnPath("1.5.28", true), new ServerOnPath("1.6.0", true), new ServerOnPath("1.5.27", false)]) {
      await using host = new GrokTestHost();
      const installer = new AntigravityInstaller(null, host.directory.resolve("providers"), null, process.platform, new CommandRunner(host.starter),
        1000);
      const capabilities: JsonObject = { agentCapabilities: {}, authMethods: [], agentInfo: { name: "antigravity-acp", version } };
      const adapter = new AntigravityAdapter(() => [new AntigravityServer(host.command, ExecutableSource.Path)], installer,
        process.platform, { ...host.environment, TEAMRUN_FAKE_ACP_CAPABILITIES: JSON.stringify(capabilities) }, host.directory.resolve("default"),
        host.directory.resolve("tmp"), host.info, host.programs.wrap(host.starter), host.timings, host.timer, null, host.tree);
      try {
        Assert.isFalse(adapter.installation.isInstalled, version);
        const versions = await adapter.installation.readVersions(true);
        const again = await adapter.installation.readVersions(true);

        Assert.areEqual(installed, adapter.installation.isInstalled, version);
        Assert.areEqual(installed ? version : null, versions.installed, version);
        Assert.areEqual(versions.installed, again.installed, version);
        Assert.areEqual(1, host.programs.started.length, version);
        Assert.areEqual(installed ? host.command.executable : null, adapter.installation.foundPath ?? null, version);
        Assert.areEqual(installed ? null : Resources.formatAntigravityPathUnsupported(host.command.executable, version),
          adapter.installation.notInstalledReason ?? null, version);
      }
      finally {
        await adapter.shutdown();
      }
    }
  }

  @TestMethod
  public startsTheCliToCheckAProvidersSignInWhetherItsServerIsChosenOrNotAndRefusesAnOlderOne(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.27", async (adapter, host) => {
      const unchosen = await adapter.checkSignIn(AntigravityAdapterTests.fresh(host, "unchosen", null));
      const chosen = await adapter.checkSignIn(AntigravityAdapterTests.fresh(host, "chosen", "/opt/agy/agy"));

      Assert.areEqual(`${AuthStatus.Error} ${AuthStatus.Error}`, `${unchosen.authStatus} ${chosen.authStatus}`);
      Assert.areEqual(Resources.formatAntigravityUnsupported("1.5.27"), unchosen.error);
      Assert.areEqual(unchosen.error, chosen.error);
      Assert.areEqual(2, host.programs.started.length);
    });
  }

  @TestMethod
  public reportsASignedOutProvidersAcceptedChosenServerAsSignedOut(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host) => {
      const check = await adapter.checkSignIn(AntigravityAdapterTests.fresh(host, "chosen", "/opt/agy/agy"));

      Assert.areEqual(AuthStatus.LoggedOut, check.authStatus);
      Assert.areEqual(1, host.programs.started.length);
    }, { TEAMRUN_FAKE_ACP_SIGNED_OUT: "1" });
  }

  @TestMethod
  public refusesAServerOtherThanThePinnedVersion(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.27", async (adapter, host, provider) => {
      const result = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "complete"), new RecordingTurnListener(), new AbortController().signal);
      Assert.areEqual(TurnOutcome.Failed, result.outcome);
      Assert.areEqual(Resources.formatAntigravityUnsupported("1.5.27"), result.error);
    });
  }

  @TestMethod
  public refusesToSignInWithAServerOtherThanThePinnedVersion(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.27", async (adapter, _host, provider) => {
      const refused = await Assert.throwsAsync(() => adapter.signIn(provider, new AbortController().signal), UnsupportedVersionException);

      Assert.areEqual(Resources.formatAntigravityUnsupported("1.5.27"), refused.message);
    });
  }

  @TestMethod
  public async listsTheModelsOfASessionItOpensItselfRightAfterTheSignInOnEveryPlatform(): Promise<void> {
    for (const platform of platforms)
      await AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
        const listed = await adapter.listModels(provider);

        Assert.areEqual("gemini-fast:Gemini Fast,gemini-pro:Gemini Pro,partner-large:Partner Large", listed.models.map(t => `${t.id}:${t.displayName}`).join(","), platform);
        Assert.areEqual("gemini-fast", listed.models.filter(t => t.isDefault).map(t => t.id).join(","), platform);
        Assert.isTrue(listed.models.every(t => t.effortLevels?.length === 0 && t.supportsImages === true), platform);
        Assert.areEqual(true, listed.signedIn, platform);
        Assert.areEqual(1, host.programs.started.length, platform);
      }, {}, platform);
  }

  @TestMethod
  public listsTheModelsAgainEachTimeAndSaysWhyWhenItCant(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, _host, provider) => {
      const refused = await Assert.throwsAsync(() => adapter.listModels(provider), Error);

      Assert.isTrue(refused.message.includes("Session refused"), refused.message);
    }, { TEAMRUN_FAKE_ACP_NEW: "fail" });
  }

  @TestMethod
  public listsNoModelsForASignedOutProvider(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, _host, provider) => {
      const listed = await adapter.listModels(provider);

      Assert.areEqual("0 false", `${listed.models.length} ${listed.signedIn}`);
    }, { TEAMRUN_FAKE_ACP_SIGNED_OUT: "1" });
  }

  @TestMethod
  public givesEachModelOnlyTheThinkingLevelsTheCliListsForIt(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, _host, provider) => {
      const listed = await adapter.listModels(provider);

      Assert.areEqual([
        "gemini-4-neon:low/medium/high/xhigh:high", "gemini-4-carbon:low/medium/high:null", "gemini-helium:low/medium/high/xhigh:null",
        "gemini-4-hydrogen:low/medium/high/xhigh:null", "gemini-pro-orchestrator-neon::null", "gemini-pro-orchestrator::null",
        "claude-opus-5-5:low/medium/high:null", "claude-sonnet-5-5:low/medium/high:null"
      ].join(","), listed.models.map(t => `${t.id}:${t.effortLevels?.join("/")}:${t.defaultEffort}`).join(","));
    });
  }

  @TestMethod
  public async givesEachModelTheSameThinkingLevelsWhicheverModelIsCurrent(): Promise<void> {
    const options = JsonReader.fromValue(AntigravityLimitsRecording.sessionNew).readObjectArray("configOptions").map(t => t.toJson());
    const levels = { id: "thought_level", name: "Thinking Level", category: "thought_level", type: "select", currentValue: "medium",
      options: [{ value: "low", name: "Low" }, { value: "medium", name: "Medium" }, { value: "high", name: "High" }] };
    const currentOf = (id: string): JsonObject[] => options.filter(t => t["category"] !== "thought_level")
      .map(t => t["category"] === "model" ? { ...t, currentValue: id } : t);
    for (const [current, usual, shown] of [["gemini-4-carbon", "medium", [...currentOf("gemini-4-carbon"), levels]],
      ["gemini-pro-orchestrator", null, currentOf("gemini-pro-orchestrator")]] as const)
      await AntigravityAdapterTests.withLimitsAsync(async (adapter, _host, provider) => {
        const listed = await adapter.listModels(provider);
        const neon = listed.models.find(t => t.id === "gemini-4-neon");

        Assert.areEqual([
          "gemini-4-neon:low/medium/high/xhigh", "gemini-4-carbon:low/medium/high", "gemini-helium:low/medium/high/xhigh",
          "gemini-4-hydrogen:low/medium/high/xhigh",
          "gemini-pro-orchestrator-neon:", "gemini-pro-orchestrator:", "claude-opus-5-5:low/medium/high", "claude-sonnet-5-5:low/medium/high"
        ].join(","), listed.models.map(t => `${t.id}:${t.effortLevels?.join("/")}`).join(","), current);
        Assert.areEqual("Extra", neon?.effortNames["xhigh"], current);
        const recommended = listed.models.filter(t => t.isDefault || !Object.isNull(t.defaultEffort));
        Assert.areEqual(`${current}:${usual}`, recommended.map(t => `${t.id}:${t.defaultEffort}`).join(), current);
      }, { TEAMRUN_FAKE_ACP_OPTIONS: JSON.stringify(shown),
        TEAMRUN_FAKE_ACP_SESSION: JSON.stringify({ ...AntigravityLimitsRecording.sessionNew, configOptions: shown }) });
  }

  @TestMethod
  public readsTheLimitsOfBothGroupsAndThePlansNameOfASignedInProvider(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      const reading = await adapter.readPlanUsage(provider);

      Assert.areEqual("Google AI Pro", reading?.plan);
      Assert.areEqual("gemini FiveHour 100,gemini Weekly 25,3p FiveHour 0,3p Weekly 0", AntigravityAdapterTests.windowsText(reading?.windows));
      Assert.areEqual("usage --json", host.programs.started.at(-1)?.arguments.slice(-2).join(" "));
    });
  }

  @TestMethod
  public async readsNoLimitsWhenSignedOutOrWhenTheCliGivesNone(): Promise<void> {
    const started: number[] = [];
    for (const extra of [{ TEAMRUN_FAKE_ACP_SIGNED_OUT: "1" }, { TEAMRUN_FAKE_ACP_NEW: "fail" }, { TEAMRUN_FAKE_AGY_USAGE: "fail" }, { TEAMRUN_FAKE_AGY_USAGE: "{}" }])
      await AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
        Assert.isNull(await adapter.readPlanUsage(provider), JSON.stringify(extra));
        started.push(host.programs.started.length);
      }, extra);

    Assert.areEqual("1,1,2,2", started.join(","));
  }

  @TestMethod
  public readsTheLimitsOfTheComputersOwnSignInWithoutAProvider(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host) => {
      const reading = await adapter.readPlanUsage(null);

      Assert.areEqual("gemini FiveHour 100,gemini Weekly 25,3p FiveHour 0,3p Weekly 0", AntigravityAdapterTests.windowsText(reading?.windows));
      Assert.areEqual("usage --json", host.programs.started.at(-1)?.arguments.slice(-2).join(" "));
    });
  }

  @TestMethod
  public readsNoLimitsWhenTheProgramThatReadsThemCantStart(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, _host, provider) => {
      Assert.isTrue((await adapter.listModels(provider)).signedIn ?? false);
      Assert.isNull(await adapter.readPlanUsage(provider));
    }, {}, t => new ArgumentMissingStarter(t.terminator, "usage", t.directory.resolve("missing-agy")));
  }

  @TestMethod
  public endsATurnWhoseListenerFailsToTakeTheLimits(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();
      let offered = 0;
      listener.onPlanUsageAsync = () => {
        offered += 1;
        return Promise.reject(new Error("The limits weren't kept"));
      };

      const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "complete"), listener, new AbortController().signal);
      await Wait.until(() => offered === 1, "The limits were not offered after the turn.");
      await adapter.shutdown();

      Assert.areEqual(`${TurnOutcome.Completed} null`, `${turn.outcome} ${turn.error}`);
    });
  }

  @TestMethod
  public stopsReadingTheLimitsWhenItShutsDown(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      const reading = adapter.readPlanUsage(provider);
      await Wait.until(() => existsSync(join(provider.profileDir, "usage-held.txt")), "The CLI did not start to read its limits.");
      await adapter.shutdown();

      Assert.isNull(await reading);
      await host.programs.endedAt(host.programs.started.length);
    }, { TEAMRUN_FAKE_AGY_USAGE: "hold" });
  }

  @TestMethod
  public readsTheLimitsOnceForAReaderThatComesWhileTheyAreRead(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      const first = adapter.readPlanUsage(provider);
      await Wait.until(() => existsSync(join(provider.profileDir, "usage-held.txt")), "The CLI did not start to read its limits.");
      const second = adapter.readPlanUsage(provider);
      await host.programs.endedAt(2);
      await adapter.listModels(provider);
      const reads = host.programs.started.filter(t => t.arguments.at(-2) === "usage").length;
      await adapter.shutdown();

      Assert.areEqual(1, reads);
      Assert.areEqual("[null,null]", JSON.stringify(await Promise.all([first, second])));
    }, { TEAMRUN_FAKE_AGY_USAGE: "hold" });
  }

  @TestMethod
  public reportsTheLimitsAfterATurnWithoutHoldingItsEnd(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();

      const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "complete"), listener, new AbortController().signal);
      await Wait.until(() => listener.planUsages.length === 1, "The limits were not reported after the turn.");

      Assert.areEqual(TurnOutcome.Completed, turn.outcome, turn.error ?? "");
      Assert.areEqual("gemini FiveHour 100,gemini Weekly 25,3p FiveHour 0,3p Weekly 0", AntigravityAdapterTests.windowsText(listener.planUsages[0]));
    });
  }

  @TestMethod
  public endsATurnTheCliStoppedAtItsLimitAsAUsageLimitWithItsResetAndWithoutTheNoticeAsText(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();
      const before = Date.now();

      const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "limit-reached"), listener, new AbortController().signal);

      Assert.areEqual(`${TurnOutcome.Failed} Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 3h20m50s.`,
        `${turn.outcome} ${turn.error}`);
      AntigravityAdapterTests.resetsBetween(turn.limit?.resetsAt, before + resetDelay, Date.now() + resetDelay);
      Assert.areEqual(0, listener.texts.length, listener.texts.join("|"));
      Assert.areEqual("gemini FiveHour 100,gemini Weekly 25,3p FiveHour 0,3p Weekly 0", AntigravityAdapterTests.windowsText(listener.planUsages.at(-1)));
    });
  }

  @TestMethod
  public keepsWhatATurnWroteBeforeTheCliStoppedItAtItsLimit(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();

      const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "limit-after-text"), listener, new AbortController().signal);

      Assert.areEqual(`${TurnOutcome.Failed} false`, `${turn.outcome} ${Object.isNull(turn.limit)}`);
      Assert.areEqual("I looked at the build.", listener.texts.join("|"));
    });
  }

  @TestMethod
  public async takesTheLaterResetWhereAWeeklyLimitIsUsedUpToo(): Promise<void> {
    const later = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const buckets = [{ id: "gemini-weekly", window: "weekly", remaining_fraction: 0, reset_time: later }, { id: "gemini-5h", window: "5h", remaining_fraction: 0 }];
    await AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "limit-reached"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(later, turn.limit?.resetsAt);
    }, { TEAMRUN_FAKE_AGY_USAGE: JSON.stringify({ command: { data: { groups: [{ buckets }] } } }) });
  }

  @TestMethod
  public async givesTheReplyTheStatusAndALaterReadOneResetWhereTheNoticeAndTheWindowsDiffer(): Promise<void> {
    const at = (milliseconds: number): string => new Date(Date.now() + milliseconds).toISOString();
    const cases = [["3h", at(3_600_000)], ["3h", at(-3_600_000)], ["3h", null], ["1h", at(3 * 3_600_000)], [null, at(3 * 3_600_000)]] as const;
    for (const [resets, fiveHour] of cases) {
      const buckets = [{ id: "gemini-weekly", window: "weekly", remaining_fraction: 0.5 },
        { id: "gemini-5h", window: "5h", remaining_fraction: 0, reset_time: fiveHour }];
      const name = `notice ${resets}, window ${fiveHour}`;
      await AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
        const listener = new RecordingTurnListener();
        using service = new PlanUsageService({ publish: () => undefined });
        const before = Date.now();
        const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "limit-reached"), listener, new AbortController().signal);
        service.record("antigravity", provider.id, listener.planUsages.at(-1) ?? [], new Date(before).toISOString());
        service.stop("antigravity", provider.id, "gemini", turn.limit?.resetsAt ?? null);
        const stopped = AntigravityAdapterTests.statusText(service);
        const read = await adapter.readPlanUsage(provider);
        service.record("antigravity", provider.id, read?.windows ?? [], new Date(Date.now() + 1_000).toISOString());

        AntigravityAdapterTests.resetsBetween(turn.limit?.resetsAt, before + 3 * 3_600_000 - 60_000, Date.now() + 3 * 3_600_000);
        Assert.areEqual(`gemini true ${turn.limit?.resetsAt}`, stopped, name);
        Assert.areEqual(stopped, AntigravityAdapterTests.statusText(service), name);
      }, { TEAMRUN_FAKE_AGY_RESETS: Object.isNull(resets) ? "" : ` Resets in ${resets}.`,
        TEAMRUN_FAKE_AGY_USAGE: JSON.stringify({ command: { data: { groups: [{ buckets }] } } }) });
    }
  }

  @TestMethod
  public namesNoResetWhereNeitherTheNoticeNorAReadDoes(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();
      const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "limit-reached"), listener, new AbortController().signal);

      Assert.areEqual(`${TurnOutcome.Failed} null`, `${turn.outcome} ${turn.limit?.resetsAt}`);
      Assert.areEqual(0, listener.planUsages.length);
    }, { TEAMRUN_FAKE_AGY_RESETS: "", TEAMRUN_FAKE_AGY_USAGE: "fail" });
  }

  @TestMethod
  public judgesAStopByAReadItStartsAfterTheNoticeAndNotByOneThatStillRuns(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();
      const older = adapter.readPlanUsage(provider);
      await Wait.until(() => existsSync(join(provider.profileDir, "usage-held.txt")), "The CLI did not start to read its limits.");

      const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "limit-after-text"), listener, new AbortController().signal);
      writeFileSync(join(provider.profileDir, "usage-released.txt"), "");
      const read = await older;

      Assert.areEqual(`${TurnOutcome.Failed} false`, `${turn.outcome} ${Object.isNull(turn.limit)}`);
      Assert.areEqual("gemini FiveHour 100,gemini Weekly 25,3p FiveHour 0,3p Weekly 0", AntigravityAdapterTests.windowsText(listener.planUsages.at(-1)));
      Assert.areEqual("gemini FiveHour 0,gemini Weekly 25,3p FiveHour 0,3p Weekly 0", AntigravityAdapterTests.windowsText(read?.windows));
    }, { TEAMRUN_FAKE_AGY_USAGE: "room-first" });
  }

  @TestMethod
  public async takesAReadWithoutAllOfTheModelsOwnWindowsForNoSignOfRoom(): Promise<void> {
    let checked = 0;
    const groups = [["3p-5h", "3p-weekly"], ["gemini-weekly", "3p-5h", "3p-weekly"], ["gemini-5h"]];
    for (const usage of [...groups.map(t => JSON.stringify({ command: { data: { groups: [{ buckets: t.map(u => (
      { id: u, window: u.slice(u.indexOf("-") + 1), remaining_fraction: 1 })) }] } } })), "fail"])
      await AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
        const listener = new RecordingTurnListener();
        const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "limit-after-text"), listener, new AbortController().signal);

        Assert.areEqual(`${TurnOutcome.Failed} false`, `${turn.outcome} ${Object.isNull(turn.limit)}`, usage);
        checked++;
      }, { TEAMRUN_FAKE_AGY_USAGE: usage });

    Assert.areEqual(4, checked);
  }

  @TestMethod
  public async keepsTheNoticesWordsAsTextWhereTheyOnlyEndAMessage(): Promise<void> {
    for (const extra of [{}, { TEAMRUN_FAKE_AGY_USAGE: "fail" }])
      await AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
        const listener = new RecordingTurnListener();
        const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "limit-in-message"), listener, new AbortController().signal);

        Assert.areEqual(`${TurnOutcome.Completed} null`, `${turn.outcome} ${turn.limit}`);
        Assert.areEqual("I looked at the build.\n\u26A0 Individual quota reached. Please upgrade your subscription to increase your limits."
          + " Resets in 3h20m50s.\n", listener.texts.at(-1));
      }, extra);
  }

  @TestMethod
  public async marksOnlyTheStoppedModelsGroupUsedUpWhereTheCliShowsNoUsedUpLimit(): Promise<void> {
    const shown: string[] = [];
    for (const extra of [{}, { TEAMRUN_FAKE_AGY_USAGE: "fail" }])
      await AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
        const listener = new RecordingTurnListener();
        const before = Date.now();
        const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "limit-reached", null, "claude-sonnet-5-5"), listener,
          new AbortController().signal);

        AntigravityAdapterTests.resetsBetween(turn.limit?.resetsAt, before + resetDelay, Date.now() + resetDelay);
        using service = new PlanUsageService({ publish: () => undefined });
        service.record("antigravity", provider.id, listener.planUsages.at(-1) ?? [], new Date(before).toISOString());
        service.stop("antigravity", provider.id, "3p", turn.limit?.resetsAt ?? null);
        shown.push(AntigravityAdapterTests.statusText(service).replace(String(turn.limit?.resetsAt), "the notice's"));
      }, extra);

    Assert.areEqual("gemini false null,3p true the notice's|null false null,3p true the notice's", shown.join("|"));
  }

  @TestMethod
  public async showsTheSameWordsAsTextInAnAnswerAModelWrote(): Promise<void> {
    const words = "Individual quota reached. Please upgrade your subscription to increase your limits. Resets in";
    for (const prompt of ["limit-quoted", "limit-quoted-whole", "limit-then-more"])
      await AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
        const listener = new RecordingTurnListener();

        const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, prompt, null, "claude-sonnet-5-5"), listener, new AbortController().signal);

        const text = String(listener.texts.at(-1));
        Assert.areEqual(`${TurnOutcome.Completed} null true`, `${turn.outcome} ${turn.limit} ${Object.isNull(turn.error)}`, prompt);
        Assert.areEqual(2, text.split(words).length, `${prompt}: ${text}`);
        Assert.areEqual(prompt === "limit-then-more", text.endsWith("Then it went on."), `${prompt}: ${text}`);
      });
  }

  @TestMethod
  public refusesAModelEffortOrSpeedItsModelListDoesNotOfferWithTheOnesItDoes(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const turn = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "complete"), new RecordingTurnListener(), new AbortController().signal);
      const list = await adapter.listModels(provider);
      const refusals = [new ChatMemberSettings("gemini-pro", null), new ChatMemberSettings("nope", null), new ChatMemberSettings(null, "high"),
        new ChatMemberSettings("partner-large", "low"), new ChatMemberSettings("gemini-pro", null, "fast")]
        .map(t => String(OfferedSettings.refusalOf(provider.label, list, null, t)));

      Assert.areEqual(TurnOutcome.Completed, turn.outcome, turn.error ?? "");
      Assert.areEqual([
        "null",
        "Work doesn't offer the model nope; it offers gemini-fast, gemini-pro, partner-large.",
        "Gemini Fast takes no effort, so not high.",
        "Partner Large takes no effort, so not low.",
        "Gemini Pro has no speeds, so not fast."
      ].join("|"), refusals.join("|"));
    });
  }

  @TestMethod
  public sendsTheModelChosenFromTheListWithTheTurnAndOffersNoEffortForIt(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const listed = await adapter.listModels(provider);
      const chosen = listed.models.find(t => t.id === "gemini-pro");
      Assert.isDefined(chosen);

      const result = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "complete", null, chosen.id), new RecordingTurnListener(),
        new AbortController().signal);

      Assert.areEqual(TurnOutcome.Completed, result.outcome);
      Assert.areEqual("gemini-pro", result.observed.model);
      Assert.isNull(result.observed.effort);
      Assert.areEqual(0, chosen.effortLevels?.length);
    }, {}, Resources.macPlatform);
  }

  @TestMethod
  public async checksTheSignInBySessionListWithNoAuthenticateAndCountsTheRefusalTheCliRecordedOnceSignedOutAsSignedOut(): Promise<void> {
    const checks: string[] = [];
    for (const extra of [{}, { TEAMRUN_FAKE_ACP_SIGNED_OUT: "1" }, { TEAMRUN_FAKE_ACP_LIST: "fail" }])
      await AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, _host, provider) => {
        const checked = await adapter.checkSignIn(provider);
        checks.push(`${checked.authStatus} ${checked.error === Resources.antigravitySignIn ? "sign-in" : String(Object.isNull(checked.error))}`);
      }, extra);

    Assert.areEqual(`${AuthStatus.LoggedIn} true,${AuthStatus.LoggedOut} sign-in,${AuthStatus.Error} false`, checks.join(","));
    Assert.isFalse(new AntigravityAgent(() => null, process.platform, {}, "/data/default", "/data/tmp").authenticates);
    Assert.areEqual(Resources.acpAuthRequiredCode, AntigravityCliRecording.signedOut["code"]);
  }

  @TestMethod
  public checksTheSignInAndListsWithNoAuthenticateWhenASignInWouldHang(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const checked = await adapter.checkSignIn(provider);
      const listed = await adapter.listModels(provider);

      Assert.areEqual(AuthStatus.LoggedIn, checked.authStatus);
      Assert.isNull(checked.error);
      Assert.areEqual("1.5.28", checked.harnessVersion);
      Assert.areEqual(3, listed.models.length);
      Assert.isFalse(existsSync(join(provider.profileDir, "auth-browser.txt")));
      Assert.isTrue(host.programs.started.length > 0);
      await host.programs.endedAt(host.programs.started.length);
      Assert.areEqual(host.programs.started.length, host.programs.ended.length);
    }, { TEAMRUN_FAKE_ACP_SIGNIN_HANG: "1", BROWSER: "firefox" }, Resources.linuxPlatform, undefined, t => t.hangingSignInTimings);
  }

  @TestMethod
  public signsInWithThePersonsBrowserAndXAuthorityWhichItsTurnsLeaveOut(): Promise<void> {
    const starter = new WatchingProcessStarter(() => undefined);
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      await adapter.signIn(provider, new AbortController().signal);
      const signingIn = starter.environments.at(-1);
      await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "complete"), new RecordingTurnListener(), new AbortController().signal);
      const turn = starter.environments.at(-1);

      Assert.areEqual("firefox /run/user/1000/xauth", `${signingIn?.["BROWSER"]} ${signingIn?.["XAUTHORITY"]}`);
      Assert.areEqual("undefined undefined", `${turn?.["BROWSER"]} ${turn?.["XAUTHORITY"]}`);
    }, { BROWSER: "firefox", XAUTHORITY: "/run/user/1000/xauth" }, Resources.linuxPlatform, starter);
  }

  @TestMethod
  public failsASignedOutTurnAskingForASignInWithoutAuthenticatingOrOpeningABrowserAndLeavesNothingRunning(): Promise<void> {
    return AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const result = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "complete"), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(TurnOutcome.Failed, result.outcome);
      Assert.isFalse(existsSync(join(provider.profileDir, "auth-browser.txt")));
      Assert.isTrue(host.programs.started.length > 0);
      await host.programs.endedAt(host.programs.started.length);
      Assert.areEqual(host.programs.started.length, host.programs.ended.length);
    }, { TEAMRUN_FAKE_ACP_SIGNED_OUT: "1", TEAMRUN_FAKE_ACP_RECORD_BROWSER: "1", BROWSER: "firefox" }, Resources.macPlatform);
  }

  @TestMethod
  public async failsATurnWhenTheServerIsNotInstalled(): Promise<void> {
    await using host = new GrokTestHost();
    const installer = new AntigravityInstaller(null, host.directory.resolve("providers"), null, process.platform, new CommandRunner(host.starter),
      1000);
    const adapter = new AntigravityAdapter(() => [], installer, process.platform, host.environment, host.directory.resolve("default"),
      host.directory.resolve("tmp"), host.info, host.programs.wrap(host.starter), host.timings, host.timer, null, host.tree);
    try {
      Assert.areEqual("antigravity", adapter.descriptor.id);
      Assert.isTrue(adapter.descriptor.abilities === ProviderAbilityTable.antigravity);
      Assert.isInstanceOf(adapter.installation, AntigravityInstallation);
      Assert.isFalse(adapter.installation.isInstalled);
      Assert.isNull(adapter.installation.foundPath ?? null);
      const result = await adapter.runTurn(host.request("complete"), new RecordingTurnListener(), new AbortController().signal);
      Assert.areEqual(TurnOutcome.Failed, result.outcome);
      Assert.areEqual(Resources.antigravityNotFound, result.error);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public async offersNoListOfItsOwnMcpServersAndStartsNothingToSaySo(): Promise<void> {
    await using host = new GrokTestHost();
    const installer = new AntigravityInstaller(null, host.directory.resolve("providers"), null, process.platform, new CommandRunner(host.starter),
      1000);
    const adapter = new AntigravityAdapter(() => [], installer, process.platform, host.environment, host.directory.resolve("default"),
      host.directory.resolve("tmp"), host.info, host.programs.wrap(host.starter), host.timings, host.timer, null, host.tree);
    try {
      Assert.isNull(await adapter.listOwnMcpServers(null));
      Assert.areEqual(0, host.programs.started.length);
    }
    finally {
      await adapter.shutdown();
    }
  }

  @TestMethod
  public endsWhatItsStoppedServerLeftThroughTheProcessTreeItWasGiven(): Promise<void> {
    return AntigravityAdapterTests.withLimitsAsync(async (adapter, host, provider) => {
      await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "methods"), new RecordingTurnListener(), new AbortController().signal);
      await adapter.shutdown();

      Assert.isTrue(host.tree.asked.includes("endLeftovers"), host.tree.asked.join(","));
    });
  }

  @TestMethod
  public async doesOnItsDoubleWhatItsAbilityRowSays(): Promise<void> {
    await AntigravityAdapterTests.checkAbilityRowAsync(TurnAbilityProbes.otherAbilities);
  }

  @TestMethod
  @TurnAbilityProbes.eachTurnAbility
  public async doesOnItsDoubleWhatItsAbilityRowSaysOfATurn(ability: ProviderAbility): Promise<void> {
    await AntigravityAdapterTests.checkAbilityRowAsync([ability]);
  }

  private static async checkAbilityRowAsync(abilities: readonly ProviderAbility[]): Promise<void> {
    await using host = new GrokTestHost();
    const profile = host.directory.resolve("profile");
    mkdirSync(profile, { recursive: true });
    writeFileSync(join(profile, ".teamrun-managed-profile"), Resources.antigravityProfileMarkerValue);
    const capabilities = { agentCapabilities: { loadSession: true, promptCapabilities: { image: true }, mcpCapabilities: { http: true }, sessionCapabilities: { resume: {} } },
      authMethods: [{ id: "oauth-personal", name: "Google" }], agentInfo: { name: "antigravity-acp", version: "1.5.28" } };
    const levels = { ...model, options: [...model.options, { group: "flash", name: "Flash", options: [{ value: "flash-low", name: "Low" }, { value: "flash-high", name: "High" }] }] };
    const installer = new AntigravityInstaller(null, host.directory.resolve("providers"), null, process.platform, new CommandRunner(host.starter),
      1000);
    const adapter = new AntigravityAdapter(() => [new AntigravityServer(host.command, ExecutableSource.Managed)], installer, process.platform,
      { ...host.environment, TEAMRUN_FAKE_ACP_OPTIONS: JSON.stringify([levels, mode]), TEAMRUN_FAKE_ACP_CAPABILITIES: JSON.stringify(capabilities),
        TEAMRUN_FAKE_ACP_COMMANDS: "compact", TEAMRUN_FAKE_ACP_COMPACT_REPORTS: "completed" },
      host.directory.resolve("default"), host.directory.resolve("tmp"), host.info, host.programs.wrap(host.starter), host.timings, host.timer, null, host.tree);
    const provider = new Provider("a1", "antigravity", "Work", profile, AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z");
    const turns = new TurnAbilityProbes(adapter, (prompt, resume, attachments) => new TurnRequest(provider, host.directory.path, prompt,
      new RequestedSettings("antigravity", null, null), resume, attachments), host.directory.path);

    try {
      await AbilityChecks.runAsync(adapter.descriptor, {
        [ProviderAbility.ExtraFolders]: AbilityChecks.extraFolders,
        ...AbilityChecks.surface(adapter, provider, () => adapter.listModels(provider)),
        ...turns.probes({ [ProviderAbility.Questions]: "antigravity-question", [ProviderAbility.PlanChecklist]: TurnAbilityProbes.plain,
          [ProviderAbility.ReplyUsage]: "usage", [ProviderAbility.SubAgentRows]: "antigravity-sub-agent", [ProviderAbility.BackgroundCommands]: TurnAbilityProbes.plain,
          [ProviderAbility.GeneratedImages]: "generated-image", [ProviderAbility.PermissionCards]: "approve", [ProviderAbility.SteerTurn]: "cancel" }),
        ...turns.subAgents("antigravity-sub-agent"),
        [ProviderAbility.ApprovedTools]: () => turns.runsApprovedToolAsync({ title: TurnAbilityProbes.approvedTool, name: Resources.antigravityMcpToolName,
          rawInput: { [Resources.antigravityMcpServerField]: "teamrun", [Resources.antigravityMcpToolField]: TurnAbilityProbes.approvedTool } }, true)
      }, abilities);
    }
    finally {
      await adapter.shutdown();
    }
  }

  private static async compactAsync(commands: string, reports: string): Promise<string> {
    let outcome = String.empty;
    await AntigravityAdapterTests.withAdapter("1.5.28", async (adapter, host, provider) => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(AntigravityAdapterTests.request(host, provider, "/compact", "old-session", null, null, true), listener,
        new AbortController().signal);
      const prompts = host.directory.resolve("prompts.txt");
      const sent = existsSync(prompts) && readFileSync(prompts, "utf8").includes(JSON.stringify({ text: "/compact" }));
      outcome = JSON.stringify([result.outcome, result.nativeSessionId, listener.texts, sent]);
    }, {}, process.platform, undefined, t => t.timings, t => ({ TEAMRUN_FAKE_ACP_COMMANDS: commands,
      TEAMRUN_FAKE_ACP_PROMPTS: t.directory.resolve("prompts.txt"), TEAMRUN_FAKE_ACP_COMPACT_ANSWER: "Summary written.",
      TEAMRUN_FAKE_ACP_COMPACT_REPORTS: reports }));
    return outcome;
  }

  private static async withAdapter(version: string,
    test: (adapter: AcpAdapter, host: GrokTestHost, provider: Provider) => Promise<void>, extra: NodeJS.ProcessEnv = {},
    platform: string = process.platform, starter?: IProcessStarter, timings: (host: GrokTestHost) => ProviderTimings = t => t.timings,
    extraOf: (host: GrokTestHost) => NodeJS.ProcessEnv = () => ({}), timer: (host: GrokTestHost) => ITimer = t => t.timer,
    idleTimer: (host: GrokTestHost) => ITimer = t => t.elapsedIdleTimer): Promise<void> {
    await using host = new GrokTestHost();
    const profile = host.directory.resolve("profile");
    mkdirSync(profile, { recursive: true });
    writeFileSync(join(profile, ".teamrun-managed-profile"), Resources.antigravityProfileMarkerValue);
    const capabilities = { agentCapabilities: { loadSession: true, promptCapabilities: { image: true }, sessionCapabilities: { resume: {} } },
      authMethods: [{ id: "oauth-personal", name: "Google" }, { id: "gemini-api-key", name: "Gemini API key" }],
      agentInfo: { name: "antigravity-acp", version } };
    const environment = { ...host.environment, TEAMRUN_FAKE_ACP_OPTIONS: JSON.stringify([model, mode]), TEAMRUN_FAKE_ACP_CAPABILITIES: JSON.stringify(capabilities),
      ...extra, ...extraOf(host) };
    const adapter = host.createAcpAdapter(new AntigravityAgent(() => new AntigravityServer(host.command, ExecutableSource.Managed), platform, environment,
      host.directory.resolve("default"), host.directory.resolve("tmp")), starter, timings(host), null, timer(host), idleTimer(host));
    const provider = new Provider("a1", "antigravity", "Work", profile, AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z");
    await test(adapter, host, provider);
  }

  private static async withLimitsAsync(test: (adapter: AntigravityAdapter, host: GrokTestHost, provider: Provider) => Promise<void>,
    extra: NodeJS.ProcessEnv = {}, starter: (host: GrokTestHost) => IProcessStarter = t => t.starter): Promise<void> {
    await using host = new GrokTestHost();
    const profile = host.directory.resolve("profile");
    mkdirSync(profile, { recursive: true });
    writeFileSync(join(profile, ".teamrun-managed-profile"), Resources.antigravityProfileMarkerValue);
    const capabilities = { agentCapabilities: { loadSession: true, promptCapabilities: { image: true }, sessionCapabilities: { resume: {} } },
      authMethods: [{ id: "oauth-personal", name: "Google" }], agentInfo: { name: "Antigravity ACP Server", version: "1.6.1" } };
    const environment = { ...host.environment, TEAMRUN_FAKE_ACP_OPTIONS: JSON.stringify(AntigravityLimitsRecording.sessionNew["configOptions"]),
      TEAMRUN_FAKE_ACP_SESSION: JSON.stringify(AntigravityLimitsRecording.sessionNew), TEAMRUN_FAKE_ACP_CAPABILITIES: JSON.stringify(capabilities), ...extra };
    const installer = new AntigravityInstaller(null, host.directory.resolve("providers"), null, process.platform, new CommandRunner(host.starter), 1000);
    const adapter = new AntigravityAdapter(() => [new AntigravityServer(host.command, ExecutableSource.Managed)], installer, process.platform, environment,
      host.directory.resolve("default"), host.directory.resolve("tmp"), host.info, host.programs.wrap(starter(host)), host.timings, host.timer, null, host.tree);
    const provider = new Provider("a1", "antigravity", "Work", profile, AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z");
    try {
      await test(adapter, host, provider);
    }
    finally {
      await adapter.shutdown();
    }
  }

  private static windowsText(windows: readonly PlanWindow[] | undefined): string {
    return (windows ?? []).map(t => `${t.pool} ${t.name} ${t.usedPercent}`).join(",");
  }

  private static statusText(service: PlanUsageService): string {
    return service.list().map(t => `${t.pool} ${t.usedUp} ${t.usedUpUntil}`).join();
  }

  private static resetsBetween(resetsAt: string | null | undefined, first: number, last: number): void {
    const at = Date.parse(resetsAt ?? "");
    Assert.isTrue(at >= first && at <= last, `${resetsAt} is not between ${new Date(first).toISOString()} and ${new Date(last).toISOString()}.`);
  }

  private static fresh(host: GrokTestHost, folder: string, binaryPath: string | null): Provider {
    return new Provider("a2", "antigravity", "Fresh", host.directory.resolve(folder), AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z", true,
      false, binaryPath);
  }

  private static request(host: GrokTestHost, provider: Provider, prompt: string, resume: string | null = null, model: string | null = null,
    effort: string | null = null, compacts: boolean = false, mode: string | null = null): TurnRequest {
    return new TurnRequest(provider, host.directory.path, prompt, new RequestedSettings("antigravity", model, effort, null, mode), resume, [], null, null, {}, compacts);
  }

  private static foldersTurnAsync(adapter: AcpAdapter, host: GrokTestHost, provider: Provider, extras: readonly string[], resume: string | null): Promise<TurnResult> {
    return adapter.runTurn(new TurnRequest(provider, host.directory.path, "methods", new RequestedSettings("antigravity", null, null), resume, [], null, null, {}, false,
      null, [], null, undefined, SharedMcpValues.none, null, false, null, false, null, extras), new RecordingTurnListener(), new AbortController().signal);
  }

  private static optionsText(session: JsonReader): string {
    return session.readObjectArray("configOptions").map(t => [t.readNonBlankString("id"), t.readNonBlankString("category"), t.readNonBlankString("currentValue"),
      ...t.readObjectArray("options").map(u => `${u.readNonBlankString("value")}:${u.readNonBlankString("name")}`)].join(" ")).join("|");
  }

  private static echoed(listener: RecordingTurnListener): JsonReader {
    const echoed = listener.texts.find(t => t.startsWith("{\"methods\""));
    if (Object.isUndefined(echoed))
      throw new Error("Antigravity was sent no prompt, so it echoed no methods.");
    return JsonReader.parse(echoed);
  }
}
