/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { JsonException, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources, ForkRequest, HeldDatabases, type IProviderAdapter, McpEndpoint, SessionTokens, SharedMcpFailureKind, SharedMcpValues, TitleTurn, TurnOutcome, TurnRequest, type TurnResult, TurnSteer, TurnTools }
  from "@noldova/teamrun.core";
import { ApiKeyVendor, AuthStatus, ChatMemberSettings, DetailKind, MessageAttachment, Provider, ProviderAbility, Resources as ProtocolResources, QuestionAnswer, ReplyAction, RequestedSettings,
  SharedMcpHeader, SharedMcpServerDefinition, SharedMcpTransport }
  from "@noldova/teamrun.protocol";
import { NodeProcessStarter, PiRefusedException, PiRpcException, ProviderAbilityTable, ProviderStoppedException, ProviderTimings, Resources, SharedMcpLaunch } from "@noldova/teamrun.providers";

import { AbilityChecks } from "../../fixtures/ability-checks/ability-checks.fixture.js";
import { TurnAbilityProbes } from "../../fixtures/ability-checks/turn-ability-probes.fixture.js";
import { ControlledProcessTerminator } from "../../fixtures/controlled-process-terminator.fixture.js";
import { GateStep } from "../../fixtures/gate-step.fixture.js";
import { HeldSecretWait } from "../../fixtures/held-secret-wait.fixture.js";
import { KeyCommandRun } from "../../fixtures/key-command-run.fixture.js";
import { NamedApiKeys } from "../../fixtures/named-api-keys.fixture.js";
import { NpmCopy } from "../../fixtures/npm-copy.fixture.js";
import { OfferedSettingsCase } from "../../fixtures/offered-settings-case.fixture.js";
import { FinishedReplies } from "../../fixtures/finished-replies.fixture.js";
import { PiTestHost } from "../../fixtures/pi-test-host.fixture.js";
import { RecordingMcpEndpoint } from "../../fixtures/recording-mcp-endpoint.fixture.js";
import { ProcessExit } from "../../../src/models/process-exit.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { SteerableTurn } from "../../fixtures/steerable-turn.fixture.js";
import { StoppingInstructionEdits } from "../../fixtures/stopping-instruction-edits.fixture.js";
import { TestProgram } from "../../fixtures/test-program.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class PiAdapterTests {
  private static readonly search: SharedMcpServerDefinition =
    new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", ["-y", "search-server"], ["SEARCH_KEY"], null, [], null);
  private static readonly docs: SharedMcpServerDefinition =
    new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [new SharedMcpHeader("X-Team", "DOCS_TEAM")], "DOCS_TOKEN");
  private static readonly wiki: SharedMcpServerDefinition =
    new SharedMcpServerDefinition("wiki", SharedMcpTransport.Http, null, [], [], "https://wiki.example/mcp", [], null);

  @TestMethod
  public async refusesToContinueAnInterruptedReplyInAFreshSession(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const session = host.directory.resolve("gone.jsonl");
    const listener = new RecordingTurnListener();
    const request = PiAdapterTests.wholeChatRequest(host, session, null, [], new Map()).continueIn(session);

    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual(session, result.nativeSessionId);
    Assert.isFalse(result.isSent);
    Assert.areEqual(0, listener.starts.length);
  }

  @TestMethod
  public async checksAndUpdatesItsCopyThroughNpmOnlyWhenNpmInstalledIt(): Promise<void> {
    await using host = new PiTestHost();
    const npm = NpmCopy.of(host.directory.resolve("npm"), Resources.piNpmPackage, true);
    const other = NpmCopy.of(host.directory.resolve("other"), Resources.piNpmPackage, false);

    Assert.areEqual("true undefined undefined", [host.createAdapter(undefined, undefined, undefined, undefined, undefined, npm).installation === npm,
      host.createAdapter(undefined, undefined, undefined, undefined, undefined, other).installation, host.createAdapter().installation].map(String).join(" "));
  }

  @TestMethod
  public async describesPiAndKeepsPlanUsageSubAgentsAndTeamMcpServersOffWithAReason(): Promise<void> {
    await using host = new PiTestHost();
    await using own = new PiTestHost({ PI_CODING_AGENT_DIR: join(homedir(), "pi-elsewhere") });
    const adapter = host.createAdapter();
    const contract: IProviderAdapter = adapter;

    const signIn = await Assert.throwsAsync(() => adapter.signIn(host.createProvider(), new AbortController().signal), Error);

    Assert.areEqual(JSON.stringify(["pi", "Pi", true, true, true, false, "PI_CODING_AGENT_DIR", "pi", join(homedir(), ".pi/agent")]), JSON.stringify([
      adapter.descriptor.id, adapter.descriptor.displayName, adapter.descriptor.supportsResume, adapter.descriptor.supportsSignInCheck,
      adapter.descriptor.supportsFork, adapter.descriptor.supportsSignIn, adapter.descriptor.profile?.variable, adapter.descriptor.profile?.signInCommand,
      adapter.descriptor.profile?.usualFolder]));
    Assert.isTrue(adapter.descriptor.abilities === ProviderAbilityTable.pi);
    Assert.isTrue(adapter.takesNotes);
    Assert.areEqual(JSON.stringify([[ApiKeyVendor.Anthropic, ApiKeyVendor.OpenAI], false, false, null, false, false, true, false, false]), JSON.stringify([
      adapter.descriptor.apiKeyVendors, adapter.descriptor.namesChats, adapter.descriptor.confirmsSignInAtPrompt, adapter.descriptor.ownMcpServersShortNote,
      adapter.descriptor.choosesServerPath, adapter.descriptor.reportsLimits, adapter.descriptor.carriesSessions, adapter.descriptor.sessionsChecked,
      adapter.descriptor.takesServerAddress]));
    Assert.areEqual(JSON.stringify(["pi", false, "/logout", false]), JSON.stringify([adapter.descriptor.profile?.toolCommand, adapter.descriptor.supportsSignOut,
      adapter.descriptor.signOutCommand, adapter.descriptor.signOutEndsWithCommand]));
    Assert.areEqual(join(homedir(), "pi-elsewhere"), own.createAdapter().descriptor.profile?.usualFolder);
    Assert.areEqual(Resources.piSignInUnavailable, signIn.message);
    Assert.areEqual(JSON.stringify([["ask", false, false], ["read-only", false, true], ["allow-all", true, false]]),
      JSON.stringify(adapter.modes.map(t => [t.id, t.unrestricted, t.readOnly])));
    Assert.isTrue(adapter.answersPersonByTool);
    Assert.areEqual(JSON.stringify(["ask", "read-only", null, null]), JSON.stringify([adapter.defaultMode, adapter.explorerMode, adapter.planMode,
      adapter.backgroundSubAgentsNote]));
    Assert.areEqual(`${adapter.descriptor.displayName} can't switch on its own MCP servers here: ${Resources.piOwnServersSwitchAbility}.`, adapter.descriptor.ownMcpServersUnavailable);
    const withheld = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [ProtocolResources.senderTokenVariable], null, [], null);
    const ownVariable = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example.com/mcp", [new SharedMcpHeader("X-Key", "teamrun_pi_tools_token")], null);
    Assert.areEqual(JSON.stringify([null, null,
      { reason: Resources.formatSharedMcpSenderTokenWithheld("Pi", ProtocolResources.senderTokenVariable),
        short: Resources.formatSharedMcpVariableWithheldShort(ProtocolResources.senderTokenVariable) },
      { reason: Resources.formatPiOwnVariableWithheld("teamrun_pi_tools_token"), short: Resources.formatSharedMcpVariableWithheldShort("teamrun_pi_tools_token") },
      { reason: Resources.formatSavedSecretsFromEnvironmentOnly("Pi"), short: "reads values only from its environment" }, "my_api_v2"]),
      JSON.stringify([adapter.sharedServerUnavailable(PiAdapterTests.search), adapter.sharedServerUnavailable(PiAdapterTests.docs), adapter.sharedServerUnavailable(withheld),
        adapter.sharedServerUnavailable(ownVariable), adapter.savedSecretsUnavailable(), adapter.sharedServerNamespaceOf("my-api_v2")]));
    Assert.isUndefined(contract.readPlanUsage);
    Assert.areEqual(JSON.stringify(["auth.json"]), JSON.stringify(adapter.profileSearch.entries));
  }

  @TestMethod
  public async listsThePersonsOwnServersFromTheMcpFileInTheProfileOrItsUsualFolder(): Promise<void> {
    await using host = new PiTestHost();
    await using usual = new PiTestHost({ PI_CODING_AGENT_DIR: host.directory.resolve("usual") });
    const provider = host.createProvider();
    const unnamed = host.createProvider(null, "unnamed");
    mkdirSync(host.directory.resolve("usual"), { recursive: true });
    writeFileSync(join(provider.profileDir, "mcp.json"), JSON.stringify({ mcpServers: { docs: { command: "docs" },
      [ProtocolResources.mcpServerName]: { url: "http://127.0.0.1:1/mcp" }, web: { url: "https://web.example/mcp" } } }));
    writeFileSync(host.directory.resolve("usual", "mcp.json"), JSON.stringify({ mcpServers: { notes: { command: "notes" } } }));
    writeFileSync(join(unnamed.profileDir, "mcp.json"), JSON.stringify({ servers: { notes: { command: "notes" } } }));
    const listed = async (adapter: IProviderAdapter, listedProvider: Provider | null): Promise<string> =>
      (await adapter.listOwnMcpServers?.(listedProvider))?.map(t => `${t.name} ${t.state}`).join() ?? "none";

    Assert.areEqual(JSON.stringify(["docs Configured,web Configured", "notes Configured", "", ""]), JSON.stringify([await listed(host.createAdapter(), provider),
      await listed(usual.createAdapter(), null), await listed(host.createAdapter(), unnamed), await listed(host.createAdapter(), host.createProvider(null, "empty"))]));
  }

  @TestMethod
  public async refusesToListTheOwnServersFromADatabaseTheAppHoldsOpenNamingTheFile(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const file = join(provider.profileDir, "mcp.json");
    writeFileSync(file, JSON.stringify({ mcpServers: {} }));
    const held = new HeldDatabases(() => [file]);

    const during = (await Assert.throwsAsync(() => adapter.listOwnMcpServers(provider), Error)).message;
    held[Symbol.dispose]();

    Assert.areEqual(Resources.formatOwnMcpConfigUnreadable(file), during);
    Assert.areEqual(0, (await adapter.listOwnMcpServers(provider)).length);
  }

  @TestMethod
  public async refusesToListTheOwnServersNamingAnMcpFileThatCantBeReadOrIsTooLarge(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const folder = host.createProvider(null, "folder");
    const file = join(provider.profileDir, "mcp.json");
    const refusal = async (listedProvider: Provider): Promise<string> => (await Assert.throwsAsync(() => adapter.listOwnMcpServers(listedProvider), Error)).message;

    writeFileSync(file, "{ not json");
    const malformed = await refusal(provider);
    writeFileSync(file, JSON.stringify({ mcpServers: ["docs"] }));
    const notAnObject = await refusal(provider);
    writeFileSync(file, JSON.stringify({ mcpServers: {} }));
    truncateSync(file, Resources.maximumConfigurationBytes + 1);
    const tooLarge = await refusal(provider);
    mkdirSync(join(folder.profileDir, "mcp.json"));
    const unreadable = await refusal(folder);

    Assert.areEqual(JSON.stringify([Resources.formatOwnMcpConfigUnreadable(file), Resources.formatOwnMcpConfigUnreadable(file), Resources.formatOwnMcpConfigTooLarge(file),
      Resources.formatOwnMcpConfigUnreadable(join(folder.profileDir, "mcp.json"))]), JSON.stringify([malformed, notAnObject, tooLarge, unreadable]));
  }

  @TestMethod
  @TestData("ready", "LoggedIn", null)
  @TestData("not_ready", "LoggedOut", "not-ready")
  @TestData("invalid", "Error", "invalid")
  public async checksTheSignInOfPisDefaultProviderByTheExitCodeOfAuthCheck(answer: string, status: string, error: string | null): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_AUTH: answer });
    const provider = host.createProvider();

    const check = await host.createAdapter().checkSignIn(provider);

    Assert.areEqual(status, check.authStatus);
    Assert.areEqual("1.4.0", check.harnessVersion);
    Assert.areEqual(error === "not-ready" ? Resources.formatPiNotReady("anthropic") : error === "invalid" ? Resources.formatPiAuthInvalid("anthropic", false) : null,
      check.error);
    Assert.areEqual(JSON.stringify([{ argv: ["auth", "check", "--provider", "anthropic", "--json"], agentDir: provider.profileDir }]), JSON.stringify(host.records));
  }

  @TestMethod
  public async checksAKeyedProviderWithTheKeyPiGetsFromTeamRunsHelperAndLeavesNoEntryAfterwards(): Promise<void> {
    await using host = PiTestHost.withProcesses();
    const provider = host.createProvider().withApiKey("k1");

    const check = await host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys()).checkSignIn(provider);

    Assert.areEqual(AuthStatus.LoggedIn, check.authStatus);
    Assert.areEqual(JSON.stringify([{ argv: ["auth", "check", "--provider", "anthropic", "--json"], agentDir: provider.profileDir,
      key: NamedApiKeys.valueOf("k1") }]), JSON.stringify(host.records));
    Assert.areEqual("{}", readFileSync(join(provider.profileDir, "auth.json"), "utf8"));
  }

  @TestMethod
  public async keepsTheKeysEntryWhileAKeyedTurnsPiRunsAndRemovesItWhenPiCloses(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider().withApiKey("k1");
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys());

    const result = await adapter.runTurn(host.createRequest("Hi", provider), new RecordingTurnListener(), new AbortController().signal);
    const kept = Object.keys(JsonReader.parse(readFileSync(join(provider.profileDir, "auth.json"), "utf8")).toJson());
    await adapter.shutdown();

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify(["anthropic"]), JSON.stringify(host.records.filter(t => t["argv"] !== undefined).map(t => t["credentials"])[0]));
    Assert.areEqual(JSON.stringify(["anthropic"]), JSON.stringify(kept));
    Assert.areEqual("{}", readFileSync(join(provider.profileDir, "auth.json"), "utf8"));
  }

  @TestMethod
  public async releasesAProvidersKeptPiAndItsEntryAtOnceAndLeavesOtherProvidersRunning(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider().withApiKey("k1");
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys());
    await adapter.runTurn(host.createRequest("Hi", provider), new RecordingTurnListener(), new AbortController().signal);
    await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);
    const started = host.programs.started.length;

    await adapter.releaseProviderAsync(provider);
    const afterRelease = host.programs.ended.length;
    const again = await adapter.runTurn(host.createRequest("Again", provider), new RecordingTurnListener(), new AbortController().signal);
    await adapter.releaseProviderAsync(provider);

    Assert.areEqual(started - 1, afterRelease);
    Assert.areEqual(TurnOutcome.Completed, again.outcome);
    Assert.areEqual("{}", readFileSync(join(provider.profileDir, "auth.json"), "utf8"));
  }

  @TestMethod
  public async failsAKeyedTurnWhosePiIsStillStartingWhenItsProviderIsReleasedAndWritesNoEntry(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider().withApiKey("k1");
    writeFileSync(join(provider.profileDir, "auth.json"), "{}");
    const lock = `${realpathSync(join(provider.profileDir, "auth.json"))}.lock`;
    mkdirSync(lock);
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys());

    const running = adapter.runTurn(host.createRequest("Hi", provider), new RecordingTurnListener(), new AbortController().signal);
    await Wait.until(() => existsSync(host.directory.resolve("keys")) && readdirSync(host.directory.resolve("keys")).length > 0, "No key was granted.");
    const releasing = adapter.releaseProviderAsync(provider);
    rmSync(lock, { recursive: true });
    const result = await running;
    await releasing;

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.piProviderReleased]), JSON.stringify([result.outcome, result.error]));
    Assert.areEqual(0, host.records.length);
    Assert.areEqual("{}", readFileSync(join(provider.profileDir, "auth.json"), "utf8"));
  }

  @TestMethod
  public async removesAnEntryACrashedRunLeftWhenItsProviderIsReleasedAtStartup(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider();
    const tokenFile = join(host.directory.resolve("keys"), `${Resources.apiKeyFolderPrefix}old`, "token");
    const own = { type: "api_key", key: `!sh /home/person/${Resources.apiKeyScriptName} 1 token` };
    writeFileSync(join(provider.profileDir, "auth.json"), JSON.stringify({ anthropic: { type: "api_key", key: `!sh x 1 ${Resources.formatPiKeyMarker(tokenFile)}'` },
      openai: own }));

    await host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys()).releaseProviderAsync(provider);

    Assert.areEqual(JSON.stringify({ openai: own }), JSON.stringify(JsonReader.parse(readFileSync(join(provider.profileDir, "auth.json"), "utf8")).toJson()));
    Assert.areEqual(0, host.records.length);
  }

  @TestMethod
  public async stopsASignInCheckWhoseProviderIsReleasedWhileItReadsPisVersionAndRunsNoCheck(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider().withApiKey("k1");
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys());
    const releasing: Promise<void>[] = [];
    host.versionReader.versions = ["1.4.0"];
    host.versionReader.onRead = () => releasing.push(adapter.releaseProviderAsync(provider));

    const check = await adapter.checkSignIn(provider);
    await Promise.all(releasing);

    Assert.areEqual(JSON.stringify([AuthStatus.Error, Resources.piCheckReleased]), JSON.stringify([check.authStatus, check.error]));
    Assert.areEqual(1, releasing.length);
    Assert.areEqual(0, host.records.length);
    Assert.isFalse(existsSync(join(provider.profileDir, "auth.json")));
    const keys = host.directory.resolve("keys");
    Assert.isFalse(existsSync(keys) && readdirSync(keys).some(t => t.startsWith(Resources.apiKeyFolderPrefix)));
  }

  @TestMethod
  public async stopsASignInCheckWhoseProviderIsReleasedWhileItTakesTheKeysHoldAndRunsNoCheck(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider().withApiKey("k1");
    const keys = new NamedApiKeys();
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, keys);
    const releasing: Promise<void>[] = [];
    host.versionReader.versions = ["1.4.0"];
    keys.beforeRead = () => {
      if (releasing.length === 0)
        releasing.push(adapter.releaseProviderAsync(provider));
      return Promise.resolve();
    };

    const check = await adapter.checkSignIn(provider);
    await Promise.all(releasing);

    Assert.areEqual(JSON.stringify([AuthStatus.Error, Resources.piCheckReleased]), JSON.stringify([check.authStatus, check.error]));
    Assert.areEqual(1, releasing.length);
    Assert.areEqual(0, host.records.length);
  }

  @TestMethod
  public async endsATurnStoppedWhileTheKeyringHoldsItsKeyAndStartsNoProgram(): Promise<void> {
    await using host = new PiTestHost();
    const keys = new NamedApiKeys();
    const gate = new GateStep();
    keys.beforeRead = () => gate.opened;
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, keys);
    const held = new HeldSecretWait();
    const listener = new RecordingTurnListener();
    listener.secretWait = held.wait;

    const running = adapter.runTurn(host.createRequest("Hi", host.createProvider().withApiKey("k1")), listener, held.signal);
    await host.programs.untilAsync(() => held.pending === 1, "The key read did not begin.");
    await held.tellAsync();
    held.stop();
    const ended = (await running).outcome;
    gate.open();

    Assert.areEqual(1, held.told.length);
    Assert.areEqual(TurnOutcome.Interrupted, ended);
    Assert.areEqual(0, host.records.length);
  }

  @TestMethod
  public async saysThatAModelListWaitsForTheKeyring(): Promise<void> {
    await using host = new PiTestHost();
    const keys = new NamedApiKeys();
    const gate = new GateStep();
    keys.beforeRead = () => gate.opened;
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, keys);
    const held = new HeldSecretWait();

    const listing = adapter.listModels(host.createProvider().withApiKey("k1"), false, null, held.wait);
    await host.programs.untilAsync(() => held.pending === 1, "The key read did not begin.");
    await held.tellAsync();
    gate.open();

    Assert.isTrue((await listing).models.length > 0);
    Assert.areEqual(1, held.told.length);
  }

  @TestMethod
  public async leavesANewKeysEntryAloneWhenAnUnkeyedCheckReleasedWhileItReadsPisVersionResumes(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider();
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys());
    const tokenFile = join(host.directory.resolve("keys"), `${Resources.apiKeyFolderPrefix}new`, "token");
    const entry = { type: "api_key", key: `!sh x 1 ${Resources.formatPiKeyMarker(tokenFile)}'` };
    host.versionReader.versions = ["1.4.0"];
    host.versionReader.beforeAnswerAsync = async () => {
      await adapter.releaseProviderAsync(provider);
      writeFileSync(join(provider.profileDir, "auth.json"), JSON.stringify({ anthropic: entry }));
    };

    const check = await adapter.checkSignIn(provider);

    Assert.areEqual(JSON.stringify([AuthStatus.Error, Resources.piCheckReleased]), JSON.stringify([check.authStatus, check.error]));
    const saved = JsonReader.parse(readFileSync(join(provider.profileDir, "auth.json"), "utf8")).toJson();
    Assert.areEqual(JSON.stringify({ anthropic: entry }), JSON.stringify(saved));
    Assert.areEqual(0, host.records.length);
  }

  @TestMethod
  public async stopsARunningSignInCheckWhoseProviderIsReleasedAndRemovesTheKeysEntryAtOnce(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_AUTH: "hang" });
    const provider = host.createProvider().withApiKey("k1");
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys());

    const checking = adapter.checkSignIn(provider);
    await host.programs.untilAsync(() => host.records.length > 0, "Pi's check didn't start.");
    const key = JsonReader.parse(readFileSync(join(provider.profileDir, "auth.json"), "utf8")).readObject("anthropic").readString("key");
    await adapter.releaseProviderAsync(provider);
    const afterRelease = readFileSync(join(provider.profileDir, "auth.json"), "utf8");
    const check = await checking;

    Assert.areEqual(JSON.stringify([AuthStatus.Error, Resources.piCheckReleased]), JSON.stringify([check.authStatus, check.error]));
    Assert.areEqual(NamedApiKeys.valueOf("k1"), host.records[0]?.["key"]);
    Assert.areEqual("{}", afterRelease);
    Assert.areEqual("1|", await KeyCommandRun.runAsync(key.slice(1), KeyCommandRun.posixShell));
  }

  @TestMethod
  public async removesTheKeysEntryBeforeItsShutdownEndsWhileASignInCheckRunsAndSavesNoResultForIt(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_AUTH: "hang" });
    const provider = host.createProvider().withApiKey("k1");
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys());

    const checking = Assert.throwsAsync(() => adapter.checkSignIn(provider), ProviderStoppedException);
    await host.programs.untilAsync(() => host.records.length > 0, "Pi's check didn't start.");
    await adapter.shutdown();
    const afterShutdown = readFileSync(join(provider.profileDir, "auth.json"), "utf8");

    Assert.areEqual(Resources.piStopped, (await checking).message);
    Assert.areEqual("{}", afterShutdown);
  }

  @TestMethod
  public async waitsAtShutdownForTheEntryOfAModelListWhosePiIsStillStartingAndStartsNoPiAfterwards(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider().withApiKey("k1");
    writeFileSync(join(provider.profileDir, "auth.json"), "{}");
    const lock = `${realpathSync(join(provider.profileDir, "auth.json"))}.lock`;
    mkdirSync(lock);
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys());

    const listing = Assert.throwsAsync(() => adapter.listModels(provider), ProviderStoppedException);
    await Wait.until(() => existsSync(host.directory.resolve("keys")) && readdirSync(host.directory.resolve("keys")).length > 0, "No key was granted.");
    const stopping = adapter.shutdown();
    rmSync(lock, { recursive: true });
    await stopping;
    const afterShutdown = readFileSync(join(provider.profileDir, "auth.json"), "utf8");
    const later = await Assert.throwsAsync(() => adapter.listModels(null), ProviderStoppedException);

    Assert.areEqual(JSON.stringify([Resources.piStopped, Resources.piStopped]), JSON.stringify([(await listing).message, later.message]));
    Assert.areEqual("{}", afterShutdown);
    Assert.areEqual(0, host.records.length);
  }

  @TestMethod
  public async saysAtShutdownThatAnEntryCouldntBeRemovedOnceItsPiHasStopped(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider().withApiKey("k1");
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys());
    await adapter.runTurn(host.createRequest("Hi", provider), new RecordingTurnListener(), new AbortController().signal);
    writeFileSync(join(provider.profileDir, "auth.json"), "{\"anthropic\": {");

    await Assert.throwsAsync(() => adapter.shutdown(), JsonException);

    Assert.areEqual(host.programs.started.length, host.programs.ended.length);
  }

  @TestMethod
  public async refusesAKeyedProviderWhoseProfileHasThePersonsOwnSignInForTheVendor(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider().withApiKey("k1");
    const own = JSON.stringify({ anthropic: { type: "oauth", access: "a", refresh: "r", expires: 1 } });
    writeFileSync(join(provider.profileDir, "auth.json"), own);
    const adapter = host.createAdapter(host.command, host.timings, undefined, undefined, host.starter, null, new NamedApiKeys());

    const check = await adapter.checkSignIn(provider);
    const result = await adapter.runTurn(host.createRequest("Hi", provider), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([AuthStatus.Error, Resources.formatPiOwnSignIn("anthropic")]), JSON.stringify([check.authStatus, check.error]));
    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.formatPiOwnSignIn("anthropic")]), JSON.stringify([result.outcome, result.error]));
    Assert.areEqual(0, host.records.length);
    Assert.areEqual(own, readFileSync(join(provider.profileDir, "auth.json"), "utf8"));
  }

  @TestMethod
  public async failsTheSignInCheckWhenAuthCheckRunsPastItsTime(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_AUTH: "hang" });

    const check = await host.createAdapter(host.command, new ProviderTimings(5000, 20, 5000, 5000, 1000, 300, 500, 500, 200, 1, 20)).checkSignIn(host.createProvider());

    Assert.areEqual(AuthStatus.Error, check.authStatus);
    Assert.areEqual(Resources.formatPiAuthInvalid("anthropic", true), check.error);
  }

  @TestMethod
  @TestData(null)
  @TestData("{}")
  @TestData("{\"defaultProvider\":\" \"}")
  @TestData("{")
  public async asksForAModelInPiWhenTheProfileNamesNoDefaultProvider(settings: string | null): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_DEFAULT: "none" });
    const provider = host.createProvider(null);
    if (!Object.isNull(settings))
      writeFileSync(join(provider.profileDir, "settings.json"), settings);

    const check = await host.createAdapter().checkSignIn(provider);

    Assert.areEqual(AuthStatus.LoggedOut, check.authStatus);
    Assert.areEqual(Resources.piChooseModel, check.error);
    Assert.isFalse(host.records.some(t => (t["argv"] as string[] | undefined)?.[0] === "auth"));
  }

  @TestMethod
  public async asksPiForTheProviderOfItsStartingModelWhenTheSettingsNameNoneSoAnEnvironmentKeyCounts(): Promise<void> {
    await using host = new PiTestHost();

    const check = await host.createAdapter().checkSignIn(host.createProvider(null));
    const authChecks = host.records.filter(t => (t["argv"] as string[] | undefined)?.[0] === "auth").map(t => t["argv"]);

    await host.programs.endedAt(host.programs.started.length);

    Assert.areEqual(AuthStatus.LoggedIn, check.authStatus);
    Assert.areEqual(JSON.stringify([["auth", "check", "--provider", "anthropic", "--json"]]), JSON.stringify(authChecks));
    Assert.areEqual(host.programs.started.length, host.programs.ended.length);
  }

  @TestMethod
  @TestData("TEAMRUN_FAKE_PI_STATE", "hold", 20, "Pi did not answer get_state within the timeout.")
  @TestData("TEAMRUN_FAKE_PI_STATE", "exit", 20_000, "Pi exited (code 3")
  @TestData("TEAMRUN_FAKE_PI_TURN", "no-state", 20_000, "Not ready")
  public async failsTheSignInCheckWithItsReasonAndNeverSaysSignedOutWhenPiDoesntReportItsState(variable: string, value: string, limit: number,
    reason: string): Promise<void> {
    await using host = new PiTestHost({ [variable]: value });
    const adapter = host.createAdapter(host.command, new ProviderTimings(5000, limit, 5000, 5000, 1000, 300, 500, 500, 200, 1, 20));

    const check = await adapter.checkSignIn(host.createProvider(null));
    await host.programs.endedAt(host.programs.started.length);

    Assert.areEqual(AuthStatus.Error, check.authStatus, check.error ?? "no error");
    Assert.isTrue(check.error?.includes(reason) === true, check.error ?? "no error");
    Assert.areNotEqual(Resources.piChooseModel, check.error);
    Assert.isFalse(host.records.some(t => (t["argv"] as string[] | undefined)?.[0] === "auth"));
    Assert.areEqual(host.programs.started.length, host.programs.ended.length);
  }

  @TestMethod
  public async stopsASignInCheckWhoseProviderIsReleasedWhilePiStartsForItsState(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_STATE: "hold" });
    const provider = host.createProvider(null);
    const adapter = host.createAdapter();

    const checking = adapter.checkSignIn(provider);
    await Wait.untilOrSettled(() => existsSync(host.directory.resolve("state-held.txt")), checking);
    await adapter.releaseProviderAsync(provider);
    const check = await checking;

    Assert.areEqual(JSON.stringify([AuthStatus.Error, Resources.piCheckReleased]), JSON.stringify([check.authStatus, check.error]));
    Assert.isFalse(host.records.some(t => (t["argv"] as string[] | undefined)?.[0] === "auth"));
  }

  @TestMethod
  public async takesThePlaceholderPiStartsWithWhenItHasNoModelForNoModel(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_DEFAULT: "unknown" });

    const check = await host.createAdapter().checkSignIn(host.createProvider(null));

    Assert.areEqual(AuthStatus.LoggedOut, check.authStatus);
    Assert.areEqual(Resources.piChooseModel, check.error);
    Assert.isFalse(host.records.some(t => (t["argv"] as string[] | undefined)?.[0] === "auth"));
  }

  @TestMethod
  public async refusesATurnOnAPiOlderThanItNeedsBeforeItStartsIt(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_VERSION: "1.0.9" });

    const result = await host.createAdapter().runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual(Resources.formatPiUnsupported("1.0.9"), result.error);
    Assert.isFalse(result.isSent);
    Assert.areEqual(0, host.records.length);
  }

  @TestMethod
  public async asksAnUnchangedPiForItsVersionOnceAndAChangedOneAgain(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();

    await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);
    await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);
    const unchanged = host.versionReader.reads;
    host.versionReader.stamp = "2";
    await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([1, 2]), JSON.stringify([unchanged, host.versionReader.reads]));
  }

  @TestMethod
  public async stopsWhileItReadsPisVersionAndStartsNoPi(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_VERSION: "hang" });
    const controller = new AbortController();

    const running = host.createAdapter().runTurn(host.createRequest("Hi"), new RecordingTurnListener(), controller.signal);
    await Wait.until(() => host.versionReader.reads === 1, "Pi's version was not read.");
    controller.abort();
    const result = await running;

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual(0, host.records.length);
  }

  @TestMethod
  public async waitsForAPromptByItsOwnTimeRatherThanARequestsSinceAPreRunCompactionCanHoldItsAnswer(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "silent-prompt" });

    const result = await host.createAdapter(host.command, host.timings, undefined, 20).runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual(Resources.formatPiTimedOut("prompt"), result.error);
  }

  @TestMethod
  public async endsAStoppedTurnWithoutWaitingForAPromptPiHasNotAnswered(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "silent-prompt" });
    const controller = new AbortController();

    const running = host.createAdapter().runTurn(host.createRequest("Hi"), new RecordingTurnListener(), controller.signal);
    await Wait.until(() => host.commands("prompt").length === 1, "Pi did not get a prompt command.");
    controller.abort();
    const result = await running;

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual(1, host.commands("abort").length);
  }

  @TestMethod
  public async sendsNoPromptAfterAStopWhileItsAttachmentsAreRead(): Promise<void> {
    await using host = new PiTestHost();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    const image = host.directory.resolve("shot.png");
    writeFileSync(image, Buffer.from([1, 2, 3]));
    listener.onObservedAsync = (): Promise<void> => {
      const observed = Promise.resolve();
      void observed.then(() => queueMicrotask(() => controller.abort()));
      return observed;
    };

    const result = await host.createAdapter().runTurn(host.createRequest("Hi", null, null, null, null, null, [new MessageAttachment("shot.png", "image/png", 3, image)]),
      listener, controller.signal);

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual(0, host.commands("prompt").length);
  }

  @TestMethod
  public async runsNoCompactAfterAStopDuringPisStartup(): Promise<void> {
    await using host = new PiTestHost();
    const session = host.directory.resolve("session.jsonl");
    writeFileSync(session, JSON.stringify(["entry-1"]));
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    listener.onObservedAsync = (): Promise<void> => {
      controller.abort();
      return Promise.resolve();
    };

    const result = await host.createAdapter().runTurn(host.createRequest("Compact", null, session, null, null, null, [], true), listener, controller.signal);

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual(0, host.commands("compact").length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async endsInterruptedWithoutAnErrorWhenAStoppedTurnAlsoFails(afterPrompt: boolean): Promise<void> {
    await using host = new PiTestHost();
    const controller = new AbortController();
    const listener = new RecordingTurnListener();
    if (afterPrompt)
      listener.onUsageAsync = (): Promise<void> => PiAdapterTests.stopAndFailAsync(controller);
    else
      listener.onObservedAsync = (): Promise<void> => PiAdapterTests.stopAndFailAsync(controller);

    const result = await host.createAdapter().runTurn(host.createRequest("Hi"), listener, controller.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, null, null, afterPrompt, afterPrompt ? 1 : 0]),
      JSON.stringify([result.outcome, result.error, result.action, result.isSent, host.commands("prompt").length]));
  }

  @TestMethod
  public async stopsARunningCompactWithoutSayingItFailed(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "compact-held" });
    const session = host.directory.resolve("session.jsonl");
    writeFileSync(session, JSON.stringify(["entry-1"]));
    const controller = new AbortController();
    const listener = new RecordingTurnListener();

    const running = host.createAdapter().runTurn(host.createRequest("Compact", null, session, null, null, null, [], true), listener, controller.signal);
    await Wait.until(() => host.commands("compact").length === 1, "Pi did not get a compact command.");
    controller.abort();
    const result = await running;

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.isNull(result.error);
    Assert.areEqual(0, listener.texts.length);
  }

  @TestMethod
  public async endsAStoppedCompactThatPiDoesNotAnswer(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "compact-silent" });
    const session = host.directory.resolve("session.jsonl");
    writeFileSync(session, JSON.stringify(["entry-1"]));
    const controller = new AbortController();

    const running = host.createAdapter().runTurn(host.createRequest("Compact", null, session, null, null, null, [], true), new RecordingTurnListener(), controller.signal);
    await Wait.until(() => host.commands("compact").length === 1, "Pi did not get a compact command.");
    controller.abort();
    const result = await running;

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
  }

  @TestMethod
  public async leavesNoTemporaryFileWhenItCannotReplaceTheExtensionFile(): Promise<void> {
    await using host = new PiTestHost();
    const folder = host.directory.resolve("extension");
    mkdirSync(join(folder, Resources.piExtensionFile, "taken"), { recursive: true });

    const result = await host.createAdapter().runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual(JSON.stringify([Resources.piExtensionFile]), JSON.stringify(readdirSync(folder)));
  }

  @TestMethod
  public async replacesAStaleExtensionFileWholeAndLeavesACurrentOneAlone(): Promise<void> {
    await using host = new PiTestHost();
    const folder = host.directory.resolve("extension");
    const path = join(folder, Resources.piExtensionFile);
    const old = new Date(1_000_000_000_000);
    mkdirSync(folder, { recursive: true });
    writeFileSync(path, "stale");
    const adapter = host.createAdapter();

    await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);
    const written = readFileSync(path, "utf8");
    utimesSync(path, old, old);
    await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(Resources.piApprovalsExtension, written);
    Assert.areEqual(JSON.stringify([Resources.piExtensionFile]), JSON.stringify(readdirSync(folder)));
    Assert.areEqual(old.getTime(), statSync(path).mtimeMs);
  }

  @TestMethod
  @TestData(null, false)
  @TestData("none", true)
  public async saysSignedOutOnlyWhenPiListsNoModelItHasAKeyForWhateverItsDefaultProviderLacks(models: string | null, expected: boolean): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_AUTH: "not_ready", ...Object.isNull(models) ? {} : { TEAMRUN_FAKE_PI_MODELS: models } });
    const adapter = host.createAdapter();
    const provider = host.createProvider();

    const check = await adapter.checkSignIn(provider);
    const list = await adapter.listModels(provider);

    Assert.areEqual(`${AuthStatus.LoggedOut} ${expected}`, `${check.authStatus} ${list.saysSignedOut}`);
  }

  @TestMethod
  public async doesNotKeepAnEmptyModelList(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_MODELS: "none" });
    const adapter = host.createAdapter();

    const first = await adapter.listModels(null);
    await adapter.listModels(null);

    Assert.isTrue(first.empty);
    Assert.areEqual(2, host.commands("get_available_models").length);
  }

  @TestMethod
  @TestData("1.0.9", true)
  @TestData("0.99.0", true)
  @TestData("1.1.0", false)
  @TestData("2.0.0", false)
  @TestData("dev", false)
  public async refusesAPiOlderThanTheMinimumNamingBothVersions(version: string, refused: boolean): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_VERSION: version });

    const check = await host.createAdapter().checkSignIn(host.createProvider());

    Assert.areEqual(refused ? AuthStatus.Error : AuthStatus.LoggedIn, check.authStatus);
    Assert.areEqual(refused ? Resources.formatPiUnsupported(version) : null, check.error);
  }

  @TestMethod
  public async failsWithoutPiAndFindsItOnceItIsThere(): Promise<void> {
    await using host = new PiTestHost();
    let found = false;
    const adapter = host.createAdapter(null, host.timings, () => found ? host.command : null);

    const missing = await adapter.checkSignIn(host.createProvider());
    const turn = await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);
    found = true;
    const present = await adapter.checkSignIn(host.createProvider());

    Assert.areEqual(JSON.stringify([AuthStatus.Error, Resources.piNotFound]), JSON.stringify([missing.authStatus, missing.error]));
    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.piNotFound]), JSON.stringify([turn.outcome, turn.error]));
    Assert.areEqual(AuthStatus.LoggedIn, present.authStatus);
  }

  @TestMethod
  public async listsOnlyPisBuiltInModelsForAQuestionEvenAfterLoadingThePersonsExtensions(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_MODELS: "extended" });
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const extension = "from-an-extension/model-1";
    const ordinary = await adapter.listModels(provider);
    Assert.isTrue(ordinary.models.some(t => t.id === extension));
    const isolated = await adapter.listModels(provider, false, null, null, true);
    Assert.isFalse(isolated.models.some(t => t.id === extension));
    Assert.isTrue(isolated.models.some(t => t.id === "anthropic/sonnet-9"));
    Assert.isTrue((await adapter.listModels(provider)).models.some(t => t.id === extension));
    Assert.areEqual(2, host.commands("get_available_models").length);
  }

  @TestMethod
  @TestData("models")
  @TestData("none")
  public async listsPisModelsWithTheirThinkingLevelsAndImagesAndKeepsThemUntilARefresh(defaultModel: string): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_DEFAULT: defaultModel });
    const adapter = host.createAdapter();

    const first = await adapter.listModels(null);
    const kept = await adapter.listModels(null);
    const refreshed = await adapter.listModels(null, true);
    const profiled = await adapter.listModels(host.createProvider());

    Assert.areEqual(JSON.stringify([
      ["anthropic/sonnet-9", "Sonnet 9", "anthropic", Resources.piThinkingLevels, defaultModel === "models", true],
      ["openai/gpt-9", "openai/gpt-9", "openai", null, false, false],
      ["openai/gpt-10", "openai/gpt-10", "openai", ["off", "low", "medium", "high", "xhigh"], false, false]]),
    JSON.stringify(first.models.map(t => [t.id, t.displayName, t.description, t.effortLevels, t.isDefault, t.supportsImages])));
    Assert.isTrue(first === kept);
    Assert.isFalse(first === refreshed);
    Assert.areEqual(JSON.stringify(first.models), JSON.stringify(kept.models));
    Assert.areEqual(JSON.stringify([3, "ask", false]), JSON.stringify([host.commands("get_available_models").length, first.defaultMode, first.empty]));
    Assert.areEqual(3, first.modes.length);
    Assert.areEqual(JSON.stringify([3, 3]), JSON.stringify([refreshed.models.length, profiled.models.length]));
    Assert.isTrue(host.records.filter(t => Array.isArray(t["argv"])).every(t => (t["argv"] as string[]).includes("--no-session")));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsNoListOfAnAccountTheProviderLeft(isolated: boolean): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const provider = host.createProvider();
    const listAsync = () => adapter.listModels(provider, false, null, null, isolated);

    const before = await listAsync();
    adapter.leaveAccount(provider);
    const late = listAsync();
    adapter.leaveAccount(provider);
    const old = await late;
    const after = await listAsync();

    Assert.isFalse(before === old);
    Assert.isFalse(old === after);
    Assert.isTrue(after === await listAsync());
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsTheNewAccountsListsAndDefaultWhenAReadOfTheLastAccountEndsAfterThem(isolated: boolean): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_STATE: "hold" });
    const provider = host.createProvider();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const settings = join(provider.profileDir, "settings.json");
    utimesSync(settings, 1, 1);

    const late = adapter.listModels(provider, false, null, null, isolated);
    await Wait.untilOrSettled(() => existsSync(host.directory.resolve("state-held.txt")), late);
    adapter.leaveAccount(provider);
    writeFileSync(settings, JSON.stringify({ defaultProvider: "openai", defaultModel: "gpt-10", defaultThinkingLevel: "high" }));
    utimesSync(settings, 1, 1);
    const ordinary = await adapter.listModels(provider);
    const question = await adapter.listModels(provider, false, null, null, true);
    writeFileSync(host.directory.resolve("state-released.txt"), "");
    await late;

    Assert.isTrue(ordinary === await adapter.listModels(provider));
    Assert.isTrue(question === await adapter.listModels(provider, false, null, null, true));
    Assert.areEqual(3, host.commands("get_available_models").length);
    const first = await adapter.runTurn(host.createRequest("Hi", provider, null, "openai/gpt-9", "low"), listener, new AbortController().signal);
    const back = await adapter.runTurn(host.createRequest("Again", provider, first.nativeSessionId), listener, new AbortController().signal);
    Assert.areEqual(JSON.stringify(["openai/gpt-10", "high"]), JSON.stringify([back.observed.model, back.observed.effort]));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async readsTheDefaultAgainAfterTheAccountChangesAlsoWhileATurnReadsIt(resumes: boolean): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_STATE: "hold" });
    const provider = host.createProvider();
    const listener = new RecordingTurnListener();
    const settings = join(provider.profileDir, "settings.json");
    const held = host.directory.resolve("state-held.txt");
    let adapter = host.createAdapter();
    const turn = (prompt: string, resume: string | null, model: string | null = null, effort: string | null = null): Promise<TurnResult> =>
      adapter.runTurn(host.createRequest(prompt, provider, resume, model, effort), listener, new AbortController().signal);
    const signInAs = (defaultProvider: string, defaultModel: string): void => {
      adapter.leaveAccount(provider);
      writeFileSync(settings, JSON.stringify({ defaultProvider, defaultModel, defaultThinkingLevel: "high" }));
      utimesSync(settings, 1, 1);
    };
    utimesSync(settings, 1, 1);
    writeFileSync(held, "");
    const first = await turn("Hi", null, "openai/gpt-9", "low");
    await adapter.shutdown();
    adapter = host.createAdapter();
    rmSync(held);

    const late = turn("Late", resumes ? first.nativeSessionId : null);
    await Wait.untilOrSettled(() => existsSync(held), late);
    signInAs("openai", "gpt-10");
    writeFileSync(host.directory.resolve("state-released.txt"), "");
    await late;
    const second = await turn("Again", first.nativeSessionId);
    signInAs("anthropic", "sonnet-9");
    const third = await turn("Once more", first.nativeSessionId);

    Assert.areEqual(JSON.stringify([["openai/gpt-10", "high"], ["anthropic/sonnet-9", "high"]]),
      JSON.stringify([second, third].map(t => [t.observed.model, t.observed.effort])));
  }

  @TestMethod
  public async refusesAModelEffortOrSpeedItsModelListDoesNotOfferWithTheOnesItDoes(): Promise<void> {
    await using host = new PiTestHost();
    const label = host.createProvider().label;
    const list = await host.createAdapter().listModels(null);

    Assert.areEqual([
      "null",
      "null",
      "Work doesn't offer the model openai/gpt-11; it offers anthropic/sonnet-9, openai/gpt-9, openai/gpt-10.",
      "Sonnet 9 doesn't offer the effort xhigh; it offers off, minimal, low, medium, high.",
      "openai/gpt-10 doesn't offer the effort minimal; it offers off, low, medium, high, xhigh.",
      "Sonnet 9 has no speeds, so not fast."
    ].join("|"), [
      OfferedSettingsCase.refusalOf(label, list, null, new ChatMemberSettings("anthropic/sonnet-9", "minimal")),
      OfferedSettingsCase.refusalOf(label, list, null, new ChatMemberSettings("openai/gpt-9", "high")),
      OfferedSettingsCase.refusalOf(label, list, null, new ChatMemberSettings("openai/gpt-11", null)),
      OfferedSettingsCase.refusalOf(label, list, null, new ChatMemberSettings(null, "xhigh")),
      OfferedSettingsCase.refusalOf(label, list, "anthropic/sonnet-9", new ChatMemberSettings("openai/gpt-10", "minimal")),
      OfferedSettingsCase.refusalOf(label, list, null, new ChatMemberSettings("anthropic/sonnet-9", null, "fast"))
    ].join("|"));
  }

  @TestMethod
  public async listsModelsAndReadsTheStartingModelWithThePersonsMcpServersSkillsAndContextFilesOff(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "text" });
    const adapter = host.createAdapter();

    await adapter.listModels(null);
    await adapter.checkSignIn(host.createProvider(null));
    await host.programs.endedAt(host.programs.started.length);
    const hidden = host.records.map(t => t["argv"]).filter((t): t is string[] => Array.isArray(t) && t.includes("rpc"));
    const off = ["--no-session", "--no-mcp", "--no-skills", "--no-context-files", "--no-prompt-templates", "--no-themes"];

    Assert.areEqual(JSON.stringify([2, true]), JSON.stringify([hidden.length, hidden.every(t => off.every(u => t.includes(u)))]));
  }

  @TestMethod
  public async runsATurnInTheChatsFolderWithTheModelThinkingRoleAndApprovalsExtensionAndResumesItsSession(): Promise<void> {
    await using host = PiTestHost.withProcesses();
    const provider = host.createProvider();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();

    const first = await adapter.runTurn(host.createRequest("Hi", provider, null, "anthropic/sonnet-9", "high", null, [], false, "Be brief"), listener,
      new AbortController().signal);
    const resumed = await adapter.runTurn(host.createRequest("Again", provider, first.nativeSessionId, null, null, "allow-all"), listener,
      new AbortController().signal);

    const launches = host.records.filter(t => Array.isArray(t["argv"]));
    const extension = launches[0]!["argv"] as string[];
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "entry-1", TurnOutcome.Completed, "entry-2"]), JSON.stringify([first.outcome, first.nativeTurnId,
      resumed.outcome, resumed.nativeTurnId]));
    Assert.areEqual(first.nativeSessionId, resumed.nativeSessionId);
    Assert.areEqual(JSON.stringify([[first.nativeSessionId, false], [first.nativeSessionId, true]]), JSON.stringify(listener.starts.map(t => [t.nativeSessionId,
      t.resumedNativeSession])));
    Assert.areEqual(JSON.stringify(["pi", "anthropic/sonnet-9", "high"]), JSON.stringify([first.observed.kind, first.observed.model, first.observed.effort]));
    Assert.areEqual(Resources.piApprovalsExtension, readFileSync(extension[extension.indexOf("--extension") + 1]!, "utf8"));
    Assert.areEqual(JSON.stringify([[realpathSync(host.directory.path), provider.profileDir, "ask", "from the request", false],
      [realpathSync(host.directory.path), provider.profileDir, "allow-all", "from the request", true]]),
    JSON.stringify(launches.map(t => [realpathSync(String(t["cwd"])), t["agentDir"], t["mode"], t["extra"], (t["argv"] as string[]).includes("--session")])));
    Assert.areEqual(JSON.stringify([{ provider: "anthropic", modelId: "sonnet-9" }, { provider: "anthropic", modelId: "sonnet-9" }]), JSON.stringify(host.commands("set_model").map(t => ({ provider: t["provider"],
      modelId: t["modelId"] }))));
    Assert.areEqual(JSON.stringify([Resources.formatRolePrompt("Be brief", "Hi"), Resources.formatRolePrompt(null, "Again")]),
      JSON.stringify(host.commands("prompt").map(t => t["message"])));
    Assert.areEqual(2, listener.texts.filter(t => t === "Hello there").length);
    Assert.areEqual(2, listener.texts.filter(t => t === "Thinking").length);
    Assert.areEqual(JSON.stringify([100, 20, 0.3, 30, 5, 60000, 200000]), JSON.stringify([listener.usages[0]!.inputTokens, listener.usages[0]!.outputTokens,
      listener.usages[0]!.costUsd, listener.usages[0]!.cacheReadTokens, listener.usages[0]!.cacheWriteTokens, listener.usages[0]!.context?.usedTokens,
      listener.usages[0]!.context?.windowTokens]));
    Assert.areEqual(0, listener.taskStarts.length);
  }

  @TestMethod
  @TestData(false, 0)
  @TestData(true, 1)
  public async setsPisDefaultModelAndThinkingLevelWhenAKeptOrResumedChatOnAnExplicitOneTurnsBackToDefault(restarts: boolean, lookups: number): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider();
    const listener = new RecordingTurnListener();
    let adapter = host.createAdapter();
    const turn = (prompt: string, resume: string | null, model: string | null = null, effort: string | null = null): Promise<TurnResult> =>
      adapter.runTurn(host.createRequest(prompt, provider, resume, model, effort), listener, new AbortController().signal);

    const first = await turn("Hi", null, "openai/gpt-10", "high");
    if (restarts) {
      await adapter.shutdown();
      adapter = host.createAdapter();
    }
    const back = await turn("Again", first.nativeSessionId);
    const again = await turn("Once more", first.nativeSessionId);
    const explicit = await turn("Last", first.nativeSessionId, "openai/gpt-9", "low");

    const looked = host.records.map(t => t["argv"]).filter(t => Array.isArray(t) && t.every(Object.isString) && t.includes("--no-session")).length;
    Assert.areEqual(JSON.stringify([["openai/gpt-10", "high"], ["anthropic/sonnet-9", "medium"], ["anthropic/sonnet-9", "medium"], ["openai/gpt-9", "low"]]),
      JSON.stringify([first, back, again, explicit].map(t => [t.observed.model, t.observed.effort])));
    Assert.areEqual(JSON.stringify(["openai/gpt-10", "anthropic/sonnet-9", "anthropic/sonnet-9", "openai/gpt-9"]),
      JSON.stringify(host.commands("set_model").map(t => `${String(t["provider"])}/${String(t["modelId"])}`)));
    Assert.areEqual(JSON.stringify(["high", "medium", "medium", "low"]), JSON.stringify(host.commands("set_thinking_level").map(t => t["level"])));
    Assert.areEqual(lookups, looked);
  }

  @TestMethod
  public async readsAResumedChatsDefaultFromAPiWithTheProfilesExtensionsWhenOnlyAnIsolatedPiRanBefore(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider({ defaultProvider: "from-an-extension", defaultModel: "model-1", defaultThinkingLevel: "high" });
    const listener = new RecordingTurnListener();
    const first = await host.createAdapter().runTurn(host.createRequest("Hi", provider, null, "openai/gpt-9", "low"), listener, new AbortController().signal);
    const adapter = host.createAdapter();
    const isolated = new TurnRequest(provider, host.directory.path, "Name this chat", new RequestedSettings("pi", null, null, null, null), null, [],
      null, null, {}, false, null, [], null, undefined, SharedMcpValues.none, null, true);

    await adapter.askIsolated(isolated, listener, new AbortController().signal);
    const back = await adapter.runTurn(host.createRequest("Again", provider, first.nativeSessionId), listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify(["from-an-extension/model-1", "high"]), JSON.stringify([back.observed.model, back.observed.effort]));
    Assert.areEqual(JSON.stringify(["openai/gpt-9", "from-an-extension/model-1"]),
      JSON.stringify(host.commands("set_model").map(t => `${String(t["provider"])}/${String(t["modelId"])}`)));
  }

  @TestMethod
  public async readsTheDefaultAgainForAKeptChatOnceTheProfilesSettingsChange(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider();
    const listener = new RecordingTurnListener();
    const adapter = host.createAdapter();
    const turn = (prompt: string, resume: string | null, model: string | null = null, effort: string | null = null): Promise<TurnResult> =>
      adapter.runTurn(host.createRequest(prompt, provider, resume, model, effort), listener, new AbortController().signal);
    const settings = join(provider.profileDir, "settings.json");

    const first = await turn("Hi", null, "openai/gpt-9", "low");
    const back = await turn("Again", first.nativeSessionId);
    writeFileSync(settings, JSON.stringify({ defaultProvider: "openai", defaultModel: "gpt-10", defaultThinkingLevel: "high" }));
    const later = statSync(settings).mtimeMs / 1000 + 60;
    utimesSync(settings, later, later);
    const changed = await turn("Once more", first.nativeSessionId);

    Assert.areEqual(JSON.stringify([["anthropic/sonnet-9", "medium"], ["openai/gpt-10", "high"]]),
      JSON.stringify([back, changed].map(t => [t.observed.model, t.observed.effort])));
  }

  @TestMethod
  @TestData("anthropic/sonnet-9", "[\"low\",\"medium\"]")
  @TestData("openai/gpt-10", "[\"low\"]")
  public async setsTheDefaultThinkingLevelOnAResumedChatWithAnExplicitModelOnlyWhenThatModelIsTheDefault(model: string, levels: string): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider();
    const listener = new RecordingTurnListener();
    const adapter = host.createAdapter();

    const first = await adapter.runTurn(host.createRequest("Hi", provider, null, "openai/gpt-9", "low"), listener, new AbortController().signal);
    await adapter.runTurn(host.createRequest("Again", provider, first.nativeSessionId, model), listener, new AbortController().signal);

    Assert.areEqual(levels, JSON.stringify(host.commands("set_thinking_level").map(t => t["level"])));
  }

  @TestMethod
  @TestData("length", true, false, TurnOutcome.Failed)
  @TestData("length", true, true, TurnOutcome.Failed)
  @TestData("length", false, false, TurnOutcome.Completed)
  @TestData("text", true, false, TurnOutcome.Completed)
  public async requiresWholePiAnswersForOtherPrograms(scenario: string, complete: boolean, structured: boolean, expected: TurnOutcome): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: scenario });
    const request = new TurnRequest(host.createProvider(), host.directory.path, "Question",
      new RequestedSettings("pi", "anthropic/sonnet-9", null, null, null), null, [], null, null, {}, false, null, [], null,
      undefined, SharedMcpValues.none, null, true, null, false, null, [], null, false, undefined, undefined, structured ? { type: "string" } : null, complete);

    const result = await host.createAdapter().askIsolated(request, new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(expected, result?.outcome);
    Assert.areEqual(1, host.commands("prompt").length);
  }

  @TestMethod
  @TestData("text", "anthropic/sonnet-9", "Hello there", "Name this chat")
  @TestData("text", "anthropic/sonnet-9", "Hello there", "Read a file, run a command and send a message.")
  @TestData("error", "anthropic/sonnet-9", null, "Name this chat")
  @TestData("text", "from-an-extension/model-1", null, "Name this chat")
  public async asksForAChatTitleInAPiWithNoSessionToolsOrExtensionsButBuiltInProvidersThatItClosesOnceItAnswers(scenario: string, model: string,
    title: string | null, prompt: string): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: scenario });
    const provider = host.createProvider();
    const adapter = host.createAdapter();
    const request = new TurnRequest(provider, host.directory.path, prompt, new RequestedSettings("pi", model, null, null, null), null, [],
      null, null, {}, false, null, [], null, undefined, SharedMcpValues.none, null, true);

    const answer = await TitleTurn.ask(adapter, request, new AbortController().signal);
    await host.programs.endedAt(host.programs.started.length);

    const launches = host.records.map(t => t["argv"]).filter((t): t is string[] => Array.isArray(t));
    const off = ["--no-session", "--no-tools", "--no-extensions", "--no-mcp", "--no-skills", "--no-context-files", "--no-prompt-templates", "--no-themes"];
    const extensions = (launches.at(0) ?? []).flatMap((t, i, all) => t === "--extension" ? [all[i + 1]] : []);
    Assert.areEqual(title, answer);
    Assert.areEqual(JSON.stringify([1, true, ["builtin:llama.cpp"]]), JSON.stringify([launches.length, off.every(t => launches.at(0)?.includes(t) === true),
      extensions]));
    Assert.areEqual(JSON.stringify(model.startsWith("anthropic/") ? [Resources.formatRolePrompt(null, prompt)] : []),
      JSON.stringify(host.commands("prompt").map(t => t["message"])));
    Assert.areEqual(JSON.stringify([1, 1, 0]), JSON.stringify([host.programs.started.length, host.programs.ended.length, host.idleTimer.pending]));
    Assert.areEqual(0, readdirSync(host.directory.path).filter(t => t.startsWith("session-")).length);
  }

  @TestMethod
  public async keepsPiForTheIdleLimitForTheChatsNextTurnAndResumesTheSessionInANewPiOnceItCloses(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const turn = (resume: string | null): Promise<TurnResult> => adapter.runTurn(host.createRequest("Hi", provider, resume), listener, new AbortController().signal);

    const first = await turn(null);
    host.idleTimer.advance(host.timings.idleLimit - 1);
    const kept = await turn(first.nativeSessionId);
    const before = [host.programs.started.length, host.programs.ended.length, host.idleTimer.pending];
    host.idleTimer.advance(host.timings.idleLimit);
    await host.programs.endedAt(1);
    const reopened = await turn(first.nativeSessionId);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, first.nativeSessionId]), JSON.stringify([kept.outcome, reopened.outcome,
      reopened.nativeSessionId]));
    Assert.areEqual(JSON.stringify([1, 0, 1]), JSON.stringify(before));
    Assert.areEqual(JSON.stringify([false, true]), JSON.stringify(host.records.filter(t => Array.isArray(t["argv"])).map(t => (t["argv"] as string[])
      .includes("--session"))));
    Assert.areEqual(3, host.commands("prompt").length);
  }

  @TestMethod
  public async startsANewSessionInANewPiForATurnThatResumesNothingAfterAResetWhileTheOldSessionsPiIsKept(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider();
    const adapter = host.createAdapter();
    const turn = (resume: string | null): Promise<TurnResult> => adapter.runTurn(host.createRequest("Hi", provider, resume), new RecordingTurnListener(),
      new AbortController().signal);

    const old = await turn(null);
    const reset = await turn(null);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify([old.outcome, reset.outcome]));
    Assert.areNotEqual(old.nativeSessionId, reset.nativeSessionId);
    Assert.areEqual(JSON.stringify([2, 0]), JSON.stringify([host.programs.started.length, host.programs.ended.length]));
    Assert.areEqual(JSON.stringify([false, false]), JSON.stringify(host.records.map(t => JsonReader.fromValue(t)).filter(t => t.hasField("argv"))
      .map(t => t.readStringArray("argv").includes("--session"))));
  }

  @TestMethod
  public async startsANewSessionInANewPiForATurnThatResumesNothingAfterAResetWhileAnotherTurnsPiIsStillRunning(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "hold" });
    const provider = host.createProvider();
    const adapter = host.createAdapter();
    const turn = async (): Promise<{ readonly listener: RecordingTurnListener; readonly finish: () => Promise<TurnResult> }> => {
      const listener = new RecordingTurnListener();
      const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
      listener.onSteerable = t => offers.push(t);
      const running = adapter.runTurn(host.createRequest("Hi", provider), listener, new AbortController().signal);
      await Wait.untilOrSettled(() => offers.length === 1, running);
      return { listener, finish: async () => {
        await offers[0]?.(new TurnSteer("Done", []));
        return running;
      } };
    };

    const running = await turn();
    const reset = await turn();
    const resetResult = await reset.finish();
    const runningResult = await running.finish();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify([resetResult.outcome, runningResult.outcome]));
    Assert.areNotEqual(runningResult.nativeSessionId, resetResult.nativeSessionId);
    Assert.areEqual(JSON.stringify([resetResult.nativeSessionId, false, runningResult.nativeSessionId, false]), JSON.stringify([
      reset.listener.starts[0]?.nativeSessionId, reset.listener.starts[0]?.resumedNativeSession, running.listener.starts[0]?.nativeSessionId,
      running.listener.starts[0]?.resumedNativeSession]));
    Assert.areEqual(JSON.stringify([2, 0]), JSON.stringify([host.programs.started.length, host.programs.ended.length]));
    Assert.areEqual(JSON.stringify([false, false]), JSON.stringify(host.records.map(t => JsonReader.fromValue(t)).filter(t => t.hasField("argv"))
      .map(t => t.readStringArray("argv").includes("--session"))));
  }

  @TestMethod
  public async startsANewSessionInANewPiForATurnThatResumesNothingAfterAResetWhileAnotherTurnsPiIsStillStarting(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_STATE: "hold" });
    const provider = host.createProvider();
    const adapter = host.createAdapter();
    const startingListener = new RecordingTurnListener();
    const resetListener = new RecordingTurnListener();

    const starting = adapter.runTurn(host.createRequest("Hi", provider), startingListener, new AbortController().signal);
    await Wait.untilOrSettled(() => existsSync(host.directory.resolve("state-held.txt")), starting);
    const reset = await adapter.runTurn(host.createRequest("Hi", provider), resetListener, new AbortController().signal);
    const startsBeforeRelease = startingListener.starts.length;
    writeFileSync(host.directory.resolve("state-released.txt"), "");
    const ended = await starting;

    Assert.areEqual(0, startsBeforeRelease);
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify([reset.outcome, ended.outcome]));
    Assert.areNotEqual(ended.nativeSessionId, reset.nativeSessionId);
    Assert.areEqual(JSON.stringify([reset.nativeSessionId, false, ended.nativeSessionId, false]), JSON.stringify([resetListener.starts[0]?.nativeSessionId,
      resetListener.starts[0]?.resumedNativeSession, startingListener.starts[0]?.nativeSessionId, startingListener.starts[0]?.resumedNativeSession]));
    Assert.areEqual(JSON.stringify([2, 0]), JSON.stringify([host.programs.started.length, host.programs.ended.length]));
    Assert.areEqual(JSON.stringify([false, false]), JSON.stringify(host.records.map(t => JsonReader.fromValue(t)).filter(t => t.hasField("argv"))
      .map(t => t.readStringArray("argv").includes("--session"))));
  }

  @TestMethod
  @TestData(true, 1)
  @TestData(false, 2)
  public async keepsPiForATurnWithANewSenderTokenWhenTheTurnAdoptsTheKeptPisToken(adopts: boolean, started: number): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const adopted: string[] = [];
    const turn = (token: string, resume: string | null): Promise<TurnResult> => adapter.runTurn(new TurnRequest(null, host.directory.path, "Hi",
      new RequestedSettings("pi", null, null), resume, [], null, null, { [ProtocolResources.senderTokenVariable]: token }, false, null, [], null, t => {
        adopted.push(t);
        return adopts;
      }), new RecordingTurnListener(), new AbortController().signal);

    const first = await turn("sender-1", null);
    const second = await turn("sender-2", first.nativeSessionId);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, first.nativeSessionId, started, ["sender-1"]]),
      JSON.stringify([second.outcome, second.nativeSessionId, host.programs.started.length, adopted]));
  }

  @TestMethod
  public async givesAPiTeamRunsToolsThroughTheExtensionWithAKeptTokenTheNextTurnAdoptsAndRevokesItOnceThatPiCloses(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_PI_TOOLS_URL: "http://127.0.0.1:4712/mcp", TEAMRUN_PI_TOOLS_TOKEN: "outer-token" });
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    tokens.open("session-1", "c1/t1");
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, [],
      new McpEndpoint("http://127.0.0.1:4711/mcp", tokens, "session-1"));
    const turn = (resume: string | null, served: TurnTools | null): Promise<TurnResult> => adapter.runTurn(new TurnRequest(null, host.directory.path, "Hi",
      new RequestedSettings("pi", null, null), resume, [], null, null, {}, false, served), new RecordingTurnListener(), new AbortController().signal);

    const first = await turn(null, tools);
    const kept = await turn(first.nativeSessionId, tools);
    const launched = host.records.filter(t => Array.isArray(t["argv"]));
    const token = String(launched[0]?.["toolsToken"]);
    const session = tokens.find(token);
    const plain = await turn(first.nativeSessionId, null);
    const launches = host.records.filter(t => Array.isArray(t["argv"]));

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify([first, kept, plain].map(t => t.outcome)));
    Assert.areEqual(JSON.stringify([1, "http://127.0.0.1:4711/mcp", "session-1"]), JSON.stringify([launched.length, launched[0]?.["toolsUrl"], session]));
    Assert.areEqual(JSON.stringify([2, "", "", null]), JSON.stringify([launches.length, launches[1]?.["toolsUrl"], launches[1]?.["toolsToken"], tokens.find(token)]));
  }

  @TestMethod
  public async letsEachFinishedReplyGoWhileItsPiIsKept(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const endpoint = new RecordingMcpEndpoint();
    const replies = new FinishedReplies();
    let sessionId: string | null = null;
    for (let i = 0; i < 4; i++) {
      const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, [], endpoint);
      sessionId = (await replies.runAsync(adapter, new TurnRequest(null, host.directory.path, "Hi", new RequestedSettings("pi", null, null), sessionId,
        [], null, null, {}, false, tools))).nativeSessionId;
    }

    Assert.areEqual(String.empty, await replies.reachableAsync(String.empty));
    Assert.areEqual(1, host.records.filter(t => Array.isArray(t["argv"])).length);
  }

  @TestMethod
  public async startsAnotherPiForTheChatsNextTurnWhenTheServedToolsChangedSinceTheKeptPiListedThem(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    tokens.open("session-1", "c1/t1");
    const served = ["terminal_run"];
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve(served.map(t => ({ name: t }))), callToolAsync: () => Promise.resolve({}) }, [],
      new McpEndpoint("http://127.0.0.1:4711/mcp", tokens, "session-1"));
    const turn = (resume: string | null): Promise<TurnResult> => adapter.runTurn(new TurnRequest(null, host.directory.path, "Hi",
      new RequestedSettings("pi", null, null), resume, [], null, null, {}, false, tools), new RecordingTurnListener(), new AbortController().signal);
    const launches = (): number => host.records.filter(t => Array.isArray(t["argv"])).length;

    const first = await turn(null);
    await turn(first.nativeSessionId);
    const kept = launches();
    served.push("computer_click");
    const changed = await turn(first.nativeSessionId);

    Assert.areEqual(TurnOutcome.Completed, changed.outcome);
    Assert.areEqual(JSON.stringify([1, 2]), JSON.stringify([kept, launches()]));
  }

  @TestMethod
  public async notesInEachCompletedTurnOfAPiThatNeverListedTeamRunsToolsThatTheyArentInTheChatAndNotOnceItListedThem(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const tokens = new SessionTokens();
    tokens.open("session-1", "c1/t1");
    const provider = new Provider("work", "pi", "Work", host.directory.resolve("profile"), AuthStatus.Unknown, null, null, null, null, "2026-11-09T00:00:00.000Z");
    const tools = (listed: boolean): TurnTools => {
      const served = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, [],
        new McpEndpoint("http://127.0.0.1:4711/mcp", tokens, "session-1"));
      if (listed)
        served.markListed();
      return served;
    };
    const turn = async (owner: Provider | null, resume: string | null, served: TurnTools | null): Promise<readonly [TurnResult, readonly unknown[]]> => {
      const listener = new RecordingTurnListener();
      const result = await adapter.runTurn(new TurnRequest(owner, host.directory.path, "Hi", new RequestedSettings("pi", null, null), resume, [], null, null, {},
        false, served), listener, new AbortController().signal);
      return [result, listener.sharedFailures.map(t => [t.providerId, t.providerLabel, t.server, t.kind, t.reason])];
    };

    const [first, unlisted] = await turn(provider, null, tools(false));
    const [, stillUnlisted] = await turn(provider, first.nativeSessionId, tools(false));
    const [listedFirst, listed] = await turn(null, null, tools(true));
    const [, keptListed] = await turn(null, listedFirst.nativeSessionId, tools(false));
    const [, another] = await turn(null, null, tools(false));
    const [, plain] = await turn(null, null, null);

    const note = (id: string, label: string): readonly unknown[] => [id, label, "teamrun", SharedMcpFailureKind.Unlisted, Resources.piTeamRunToolsUnlisted];
    Assert.areEqual(JSON.stringify([[note("work", "Work")], [note("work", "Work")], [], [], [note("pi", "Pi")], []]),
      JSON.stringify([unlisted, stillUnlisted, listed, keptListed, another, plain]));
    Assert.areEqual(3, host.records.filter(t => Array.isArray(t["argv"]) && t["toolsUrl"] !== String.empty).length);
  }

  @TestMethod
  @TestData("error", false)
  @TestData("hold", true)
  public async notesNothingForATurnThatFailsOrIsStoppedWhileItsPiNeverListedTeamRunsTools(scenario: string, stops: boolean): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: scenario });
    const tokens = new SessionTokens();
    tokens.open("session-1", "c1/t1");
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, [],
      new McpEndpoint("http://127.0.0.1:4711/mcp", tokens, "session-1"));
    const listener = new RecordingTurnListener();
    const controller = new AbortController();

    const running = host.createAdapter().runTurn(new TurnRequest(null, host.directory.path, "Hi", new RequestedSettings("pi", null, null), null, [], null, null, {},
      false, tools), listener, controller.signal);
    if (stops) {
      await Wait.until(() => host.commands("prompt").length === 1, "Pi did not get a prompt command.");
      controller.abort();
    }
    const result = await running;

    Assert.areEqual(JSON.stringify([stops ? TurnOutcome.Interrupted : TurnOutcome.Failed, 0]), JSON.stringify([result.outcome, listener.sharedFailures.length]));
    Assert.isFalse(tools.isListed);
  }

  @TestMethod
  public async givesAPiTeamRunsSharedServersThroughTheExtensionReadingTheirValuesFromItsEnvironmentAndStartsAnotherPiWhenTheyChange(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_PI_SHARED_SERVERS: "{\"outer\":{\"command\":\"node\"}}" });
    const adapter = host.createAdapter();
    const turn = (resume: string | null, servers: readonly SharedMcpServerDefinition[]): Promise<TurnResult> => adapter.runTurn(new TurnRequest(null,
      host.directory.path, "Hi", new RequestedSettings("pi", null, null), resume, [], null, null, {}, false, null, servers), new RecordingTurnListener(),
      new AbortController().signal);

    const servers = [PiAdapterTests.search, PiAdapterTests.docs, PiAdapterTests.wiki];
    const first = await turn(null, servers);
    const kept = await turn(first.nativeSessionId, servers);
    const plain = await turn(first.nativeSessionId, []);
    const launches = host.records.filter(t => Array.isArray(t["argv"]));
    const launch = new SharedMcpLaunch();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed, TurnOutcome.Completed, 2]),
      JSON.stringify([...[first, kept, plain].map(t => t.outcome), launches.length]));
    Assert.areEqual(JSON.stringify({
      search: { command: launch.program, args: [launch.script, "--variables", "SEARCH_KEY", "--", "npx", "-y", "search-server"], env: { ELECTRON_RUN_AS_NODE: "1" },
        exposure: "direct" },
      docs: { url: "https://docs.example/mcp", headers: { "X-Team": "${DOCS_TEAM}", Authorization: "Bearer ${DOCS_TOKEN}" }, exposure: "direct" },
      wiki: { url: "https://wiki.example/mcp", headers: {}, exposure: "direct" }
    }), String(launches[0]?.["sharedServers"]));
    Assert.areEqual(String.empty, launches[1]?.["sharedServers"]);
  }

  @TestMethod
  @TestData("teamrun_list_chats", 0, true)
  @TestData("teamrun_send_message", 1, false)
  public async answersItsExtensionsConfirmForAnApprovedTeamRunToolWithoutAskingAndAsksForAnyOther(approved: string, asks: number, confirmed: boolean)
    : Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "approved-tool" });
    const listener = new RecordingTurnListener();
    listener.defaultDecision = "no";
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, [approved],
      new McpEndpoint("http://127.0.0.1:4711/mcp", new SessionTokens(), "session-1"));

    const result = await host.createAdapter().runTurn(new TurnRequest(null, host.directory.path, "Hi", new RequestedSettings("pi", null, null), null, [], null,
      null, {}, false, tools), listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, asks, confirmed]),
      JSON.stringify([result.outcome, listener.asks.length, host.commands("extension_ui_response")[0]?.["confirmed"]]));
  }

  @TestMethod
  public async revokesTheToolsTokenOfATurnWhosePiCannotStart(): Promise<void> {
    await using host = new PiTestHost();
    const tokens = new SessionTokens();
    tokens.open("session-1", "c1/t1");
    const issued: string[] = [];
    const endpoint = new class extends McpEndpoint {
      public override issueKept(): string {
        const token = super.issueKept();
        issued.push(token);
        return token;
      }
    }("http://127.0.0.1:4711/mcp", tokens, "session-1");
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, [], endpoint);

    const result = await host.createAdapter(null, host.timings, () => null).runTurn(new TurnRequest(null, host.directory.path, "Hi",
      new RequestedSettings("pi", null, null), null, [], null, null, {}, false, tools), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.piNotFound, 1, null]),
      JSON.stringify([result.outcome, result.error, issued.length, tokens.find(issued[0] ?? String.empty)]));
  }

  @TestMethod
  public async failsATurnWhoseToolsTeamRunDoesNotServe(): Promise<void> {
    await using host = new PiTestHost();
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, []);

    const result = await host.createAdapter().runTurn(new TurnRequest(null, host.directory.path, "Hi", new RequestedSettings("pi", null, null), null, [], null, null, {},
      false, tools), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, Resources.formatToolsNotServed("Pi")]), JSON.stringify([result.outcome, result.error]));
  }

  @TestMethod
  @TestData("http://127.0.0.1:4711/mcp", "{\"search\":{\"command\":\"node\"}}")
  @TestData("", "")
  public async registersTeamRunsServerAndItsSharedServersFromItsExtensionOnlyWhenTheTurnHasThem(url: string, shared: string): Promise<void> {
    const registered: unknown[] = [];

    await PiAdapterTests.loadExtensionAsync({ TEAMRUN_PI_TOOLS_URL: url, TEAMRUN_PI_TOOLS_TOKEN: "token-1", TEAMRUN_PI_SHARED_SERVERS: shared },
      { on: () => undefined, registerMcpServer: (name: string, config: unknown) => registered.push([name, config]) });

    Assert.areEqual(JSON.stringify(url.length > 0
      ? [["teamrun", { url, exposure: "direct", headers: { authorization: "Bearer token-1" } }], ["search", { command: "node" }]]
      : []), JSON.stringify(registered));
  }

  @TestMethod
  public async takesTeamRunsToolsAddressAndTokenOutOfPisEnvironmentOnceRegisteredAndKeepsTheSenderTokenForItsShell(): Promise<void> {
    const registered: unknown[] = [];

    const left = await PiAdapterTests.loadExtensionAsync({ TEAMRUN_PI_TOOLS_URL: "http://127.0.0.1:4711/mcp", TEAMRUN_PI_TOOLS_TOKEN: "token-1",
      TEAMRUN_SENDER_TOKEN: "sender-1" }, { on: () => undefined, registerMcpServer: (name: string, config: unknown) => registered.push([name, config]) });

    Assert.areEqual(JSON.stringify([["TEAMRUN_SENDER_TOKEN"],
      [["teamrun", { url: "http://127.0.0.1:4711/mcp", exposure: "direct", headers: { authorization: "Bearer token-1" } }]]]),
      JSON.stringify([left, registered]));
  }

  @TestMethod
  public async keepsItsToolCallGateAndTheOtherServersWhenPiRefusesARegistration(): Promise<void> {
    const events: string[] = [];
    const tried: string[] = [];

    await PiAdapterTests.loadExtensionAsync({ TEAMRUN_PI_TOOLS_URL: "http://127.0.0.1:4711/mcp", TEAMRUN_PI_TOOLS_TOKEN: "token-1",
      TEAMRUN_PI_SHARED_SERVERS: "{\"my-api\":{\"command\":\"node\"},\"my_api\":{\"command\":\"node\"},\"docs\":{\"url\":\"https://docs.example.com/mcp\"}}" },
    { on: (event: string) => events.push(event), registerMcpServer: (name: string) => {
      tried.push(name);
      if (name !== "docs")
        throw new Error(`MCP server "${name}" is already registered.`);
    } });

    Assert.areEqual(JSON.stringify([["tool_call"], ["teamrun", "my-api", "my_api", "docs"]]), JSON.stringify([events, tried]));
  }

  private static async loadExtensionAsync(environment: Readonly<Record<string, string>>, pi: object): Promise<readonly string[]> {
    const names = Object.keys(environment);
    const saved = names.map(t => process.env[t]);
    Object.assign(process.env, environment);
    try {
      const extension: { readonly default?: unknown } = await import(`data:text/javascript,${encodeURIComponent(Resources.piApprovalsExtension)}`);
      if (typeof extension.default !== "function")
        throw new Error("The extension exports no function.");
      extension.default(pi);
      return names.filter(t => !Object.isUndefined(process.env[t]));
    }
    finally {
      names.forEach((name, index) => {
        const value = saved[index];
        if (Object.isUndefined(value))
          Reflect.deleteProperty(process.env, name);
        else
          process.env[name] = value;
      });
    }
  }

  @TestMethod
  public async startsNoIdleLimitForAPiThatShutdownClosesWhileItsCompletedTurnEnds(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const closings: Promise<void>[] = [];
    listener.onSteerable = t => {
      if (Object.isNull(t))
        closings.push(adapter.shutdown());
    };

    const result = await adapter.runTurn(host.createRequest("Hi"), listener, new AbortController().signal);
    await Promise.all(closings);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 1, 1, 0]),
      JSON.stringify([result.outcome, closings.length, host.programs.ended.length, host.idleTimer.pending]));
  }

  @TestMethod
  public async keepsEachSessionsPiApartIncludingACompactedOneAndClosesThemAllOnShutdown(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const kept = await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);
    const other = host.directory.resolve("other.jsonl");
    writeFileSync(other, JSON.stringify(["entry-1"]));
    const compacted = await adapter.runTurn(host.createRequest("Compact", null, other, null, null, null, [], true), new RecordingTurnListener(),
      new AbortController().signal);
    const before = [host.programs.started.length, host.programs.ended.length, host.idleTimer.pending];

    await adapter.shutdown();

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify([kept.outcome, compacted.outcome]));
    Assert.areEqual(JSON.stringify([2, 0, 2]), JSON.stringify(before));
    Assert.areEqual(JSON.stringify([2, 0]), JSON.stringify([host.programs.ended.length, host.idleTimer.pending]));
  }

  @TestMethod
  public async sendsTheTurnsImagesAsPiImagesAndLeavesOtherAttachmentsOut(): Promise<void> {
    await using host = new PiTestHost();
    const image = host.directory.resolve("shot.png");
    writeFileSync(image, Buffer.from([1, 2, 3]));
    const listener = new RecordingTurnListener();

    await host.createAdapter().runTurn(host.createRequest("Look", null, null, null, null, null, [new MessageAttachment("shot.png", "image/png", 3, image),
      new MessageAttachment("notes.txt", "text/plain", 3, image)]), listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([[{ type: "image", mimeType: "image/png", data: "AQID" }]]), JSON.stringify(host.commands("prompt").map(t => t["images"])));
    Assert.isTrue(listener.texts.includes("Hello with 1 image"));
  }

  @TestMethod
  public async sendsNoImageThatIsADatabaseTheAppHoldsOpen(): Promise<void> {
    await using host = new PiTestHost();
    const image = host.directory.resolve("shot.png");
    writeFileSync(image, Buffer.from([1, 2, 3]));
    const request = host.createRequest("Look", null, null, null, null, null, [new MessageAttachment("shot.png", "image/png", 3, image)]);
    using _ = new HeldDatabases(() => [image]);

    const result = await host.createAdapter().runTurn(request, new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(`${TurnOutcome.Failed} ${CoreResources.heldDatabaseRefused}`, `${result.outcome} ${result.error}`);
    Assert.areEqual(0, host.commands("prompt").length);
  }

  @TestMethod
  @TestData("allow", "removed", false)
  @TestData("deny", "The person refused this tool in TeamRun.", true)
  public async asksBeforeAToolThroughTheApprovalsExtensionAndRunsOrRefusesIt(decision: string, output: string, isError: boolean): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "approval" });
    const listener = new RecordingTurnListener();
    listener.decisions.push(decision);

    const result = await host.createAdapter().runTurn(host.createRequest("Clean"), listener, new AbortController().signal);

    const ended = listener.details.filter(t => t.providerItemId === "call-1").at(-1)!.payload as Record<string, unknown>;
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify(["bash: rm -rf build"]), JSON.stringify(listener.asks.map(t => t.summary)));
    Assert.areEqual(JSON.stringify([output, isError]), JSON.stringify([ended["output"], ended["isError"]]));
    Assert.areEqual(JSON.stringify([decision === "allow"]), JSON.stringify(host.commands("extension_ui_response").map(t => t["confirmed"])));
  }

  @TestMethod
  public async asksAnExtensionsDialogsThroughTheQuestionCardAndSendsPiTheAnswers(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "dialogs" });
    const listener = new RecordingTurnListener();
    listener.answers.push([new QuestionAnswer("d-1", ["production"], null)], [new QuestionAnswer("d-2", [Resources.yesLabel], null)],
      [new QuestionAnswer("d-3", [], "Atlas")], null);

    const result = await host.createAdapter().runTurn(host.createRequest("Deploy"), listener, new AbortController().signal);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([["select", "", "Which target?"], ["confirm", "Deploy now?", "It restarts the server."], ["input", "", "Release name?"],
      ["editor", "", "Release notes"]]), JSON.stringify(listener.questionAsks.map(t => [t.nativeKind, t.questions[0]?.header, t.questions[0]?.text])));
    Assert.areEqual(JSON.stringify([{ value: "production" }, { confirmed: true }, { value: "Atlas" }, { cancelled: true }].map((t, index) => ({
      type: "extension_ui_response", id: `d-${String(index + 1)}`, ...t }))), JSON.stringify(host.commands("extension_ui_response")));
  }

  @TestMethod
  @TestData("unknown-model", "Failed")
  @TestData("error", "Failed")
  @TestData("exit", "Failed")
  @TestData("flood", "Failed")
  @TestData("refuse-prompt", "Failed")
  @TestData("handled", "Completed")
  @TestData("no-stats", "Completed")
  @TestData("no-context", "Completed")
  @TestData("no-entries", "Completed")
  public async endsTheTurnWithWhatPiReports(scenario: string, outcome: string): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: scenario, TEAMRUN_FAKE_PI_DEFAULT: scenario === "handled" ? "none" : "models" });
    const listener = new RecordingTurnListener();

    const result = await host.createAdapter().runTurn(host.createRequest("Hi", null, null, scenario === "unknown-model" ? "anthropic/none" : null), listener,
      new AbortController().signal);
    const exited = result.error?.startsWith("Pi exited (code 3") === true && result.error.endsWith("Pi crashed");

    const errors: Readonly<Record<string, string>> = {
      "unknown-model": Resources.formatModelUnavailable("Pi", "anthropic/none (Pi refused set_model: Model not found: anthropic/none.)"),
      "error": "The provider failed.",
      "refuse-prompt": "Pi refused prompt: Agent is busy.",
      "flood": Resources.piMessageTooLarge
    };
    if (scenario === "exit")
      Assert.areEqual(JSON.stringify([new ProcessExit(3, null)]), JSON.stringify(listener.programExits));
    Assert.areEqual(outcome, result.outcome);
    Assert.areEqual(scenario === "exit" ? "exited" : errors[scenario] ?? null, exited ? "exited" : result.error);
    Assert.areEqual(scenario === "unknown-model" ? ReplyAction.ChooseModel : null, result.action);
    Assert.areEqual(!["unknown-model", "refuse-prompt"].includes(scenario), result.isSent);
    Assert.areEqual(["no-entries", "handled"].includes(scenario) || outcome === "Failed" && scenario !== "error" ? null : "entry-1", result.nativeTurnId);
    Assert.areEqual(["no-stats", "no-context"].includes(scenario) ? 1 : 0, listener.usages.filter(t => Object.isNull(t.context)).length);
  }

  @TestMethod
  @TestData("hold")
  @TestData("deaf")
  @TestData("approval-held")
  public async abortsTheRunningTurnAndRefusesItsOpenApprovals(scenario: string): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: scenario });
    const listener = new RecordingTurnListener();
    listener.heldDecision = new Promise<string>(() => undefined);
    const controller = new AbortController();

    const running = host.createAdapter(host.command, new ProviderTimings(5000, 5000, 5000, 5000, 100, 300, 500, 500, 200, 1, 20))
      .runTurn(host.createRequest("Hi"), listener, controller.signal);
    await Wait.until(() => host.commands("prompt").length === 1, "Pi did not get a prompt command.");
    await Wait.until(() => scenario !== "approval-held" || listener.asks.length === 1, "The listener did not see a question.");
    controller.abort();
    const result = await running;

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.isNull(result.error);
    Assert.isTrue(result.isSent);
    Assert.areEqual(1, host.commands("abort").length);
    Assert.areEqual(scenario === "approval-held", listener.signals.some(t => t?.aborted === true));
  }

  @TestMethod
  @TestData("refuse-at-abort", false)
  @TestData("refuse-at-abort", true)
  @TestData("refuse-at-end", false)
  @TestData("refuse-at-end", true)
  public async sendsAMessageAgainThatPiRefusedAfterTheStop(scenario: string, ranACommand: boolean): Promise<void> {
    await using host = new PiTestHost();
    await using refusing = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: scenario });
    const first = await host.createAdapter().runTurn(PiAdapterTests.wholeChatRequest(host, null, ranACommand ? "/fix-tests" : null, [], new Map()),
      new RecordingTurnListener(), new AbortController().signal);
    cpSync(host.directory.resolve("extension"), refusing.directory.resolve("extension"), { recursive: true });
    const adapter = refusing.createAdapter();
    const request = PiAdapterTests.wholeChatRequest(host, first.nativeSessionId, null, [], new Map());
    const messages = [];
    const results = [];
    for (const count of [1, 2]) {
      const controller = new AbortController();
      const running = adapter.runTurn(request, new RecordingTurnListener(), controller.signal);
      await Wait.until(() => refusing.commands("prompt").length === count, "Pi did not get a prompt command.");
      controller.abort();
      results.push(await running);
      messages.push(refusing.commands("prompt").at(-1)?.["message"]);
    }

    const expected = Resources.formatRolePrompt("Be brief", ranACommand ? "The whole chat" : "Again");
    Assert.areEqual(JSON.stringify([expected, expected]), JSON.stringify(messages));
    Assert.areEqual(JSON.stringify(results.map(() => [TurnOutcome.Interrupted, false])), JSON.stringify(results.map(t => [t.outcome, t.isSent])));
  }

  @TestMethod
  public async interruptsATurnAbortedBeforeItsPrompt(): Promise<void> {
    await using host = new PiTestHost();
    const controller = new AbortController();
    controller.abort();

    const result = await host.createAdapter().runTurn(host.createRequest("Hi"), new RecordingTurnListener(), controller.signal);
    const missing = await host.createAdapter(null).runTurn(host.createRequest("Hi"), new RecordingTurnListener(), controller.signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Interrupted, TurnOutcome.Interrupted, null]), JSON.stringify([result.outcome, missing.outcome, missing.error]));
    Assert.areEqual(0, host.commands("prompt").length);
  }

  @TestMethod
  @TestData("start", "Completed")
  @TestData("text", "Completed")
  @TestData("compact-fails", "Failed")
  public async compactsAResumedSessionAndHasNothingToCompactWithoutOne(scenario: string, outcome: string): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: scenario });
    const session = host.directory.resolve("session.jsonl");
    writeFileSync(session, JSON.stringify(["entry-1"]));
    const listener = new RecordingTurnListener();

    const result = await host.createAdapter().runTurn(host.createRequest("Compact", null, scenario === "start" ? null : session, null, null, null, [], true), listener,
      new AbortController().signal);

    Assert.areEqual(outcome, result.outcome);
    Assert.areEqual(JSON.stringify(scenario === "start" ? [CoreResources.nothingToCompact] : scenario === "text" ? [Resources.piCompacted] : []), JSON.stringify(listener.texts));
    Assert.areEqual(scenario === "compact-fails" ? "Pi refused compact: Nothing to compact." : null, result.error);
    Assert.areEqual(scenario === "start" ? 0 : 1, host.commands("compact").length);
    Assert.areEqual(0, host.commands("prompt").length);
  }

  @TestMethod
  @TestData("entry-1", "fork", "[\"entry-1\"]")
  @TestData("entry-2", "clone", "[\"entry-1\",\"entry-2\"]")
  public async forksAfterATurnAtTheNextUserMessageOrClonesAfterTheLast(lastTurnId: string, command: string, entries: string): Promise<void> {
    await using host = new PiTestHost();
    const session = host.directory.resolve("session.jsonl");
    writeFileSync(session, JSON.stringify(["entry-1", "entry-2"]));
    const provider = command === "fork" ? host.createProvider() : null;

    const forked = await host.createAdapter().forkSession(new ForkRequest(provider, host.directory.path, session, lastTurnId, new RequestedSettings("pi", null, null)));

    Assert.areEqual(JSON.stringify(["pi", command === "fork" ? "pi-1" : null]), JSON.stringify([forked.kind, forked.providerId]));
    Assert.areNotEqual(session, forked.nativeSessionId);
    Assert.areEqual(entries, readFileSync(forked.nativeSessionId, "utf8"));
    Assert.areEqual(1, host.commands(command).length);
    Assert.areEqual(command === "fork" ? "entry-2" : undefined, host.commands(command)[0]!["entryId"]);
    Assert.areEqual(JSON.stringify([["--no-mcp", "--no-skills", "--no-context-files", "--no-prompt-templates", "--no-themes", "--session", session]]),
      JSON.stringify(host.records.map(t => t["argv"]).filter((t): t is string[] => Array.isArray(t)).map(t => t.slice(2))));
  }

  @TestMethod
  @TestData("missing", "text")
  @TestData("entry-1", "fork-cancelled")
  public async refusesAForkAfterAMessageItDoesNotHaveOrThatAnExtensionCancels(lastTurnId: string, scenario: string): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: scenario });
    const session = host.directory.resolve("session.jsonl");
    writeFileSync(session, JSON.stringify(["entry-1", "entry-2"]));

    const failure = await Assert.throwsAsync(() => host.createAdapter().forkSession(new ForkRequest(null, host.directory.path, session, lastTurnId,
      new RequestedSettings("pi", null, null))), Error);

    Assert.areEqual(scenario === "fork-cancelled" ? Resources.piForkCancelled : Resources.formatPiTurnNotFound("missing"), failure.message);
  }

  @TestMethod
  public async steersTheRunningTurnWithItsImagesAndRefusesASteerOnceTheTurnEnded(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "hold" });
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    listener.onSteerable = t => offers.push(t);
    const image = host.directory.resolve("image.png");
    writeFileSync(image, "png");

    const running = adapter.runTurn(host.createRequest("Hi"), listener, new AbortController().signal);
    await Wait.untilOrSettled(() => offers.length === 1, running);
    const offered = offers[0];
    const taken = await offered?.(new TurnSteer("Look again", [new MessageAttachment("image.png", "image/png", 3, image),
      new MessageAttachment("notes.txt", "text/plain", 1, host.directory.resolve("notes.txt"))]));
    const result = await running;
    const late = await offered?.(new TurnSteer("Too late", []));

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("true|false", [taken, late].join("|"));
    Assert.areEqual("function|null", offers.map(t => Object.isNull(t) ? "null" : typeof t).join("|"));
    Assert.areEqual(JSON.stringify(["Look again", [{ type: "image", mimeType: "image/png", data: Buffer.from("png").toString("base64") }]]),
      JSON.stringify(host.commands("steer").map(t => [t["message"], t["images"]])[0]));
    Assert.isTrue(listener.texts.join("").includes("Hello with 1 image"), listener.texts.join("|"));
  }

  @TestMethod
  public async forgetsAKeptPiWhoseCloseFailsOnceItsIdleLimitPassesAndResumesTheSessionInANewPi(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_STAY: "1" });
    const terminator = new ControlledProcessTerminator(process.platform);
    terminator.stopFailures = 1;
    const adapter = host.createAdapter(undefined, new ProviderTimings(5000, 5000, 5000, 5000, 1000, 300, 50, 500, 200, 1, 20), undefined, undefined, new NodeProcessStarter(terminator));
    const stayed: number[] = [];
    try {
      const first = await adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);
      const kept = host.programs.started.length;
      stayed.push(...host.programs.started.map(t => t.processId));
      host.idleTimer.advance(host.timings.idleLimit - 1);
      const early = terminator.calls;
      host.idleTimer.advance(1);
      await terminator.called;
      const next = await adapter.runTurn(host.createRequest("Again", null, first.nativeSessionId), new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual([TurnOutcome.Completed, first.nativeSessionId, 0, 1, kept + 1].join("|"),
        [next.outcome, next.nativeSessionId, early, terminator.calls, host.programs.started.length].join("|"));
    }
    finally {
      await adapter.shutdown();
      for (const processId of stayed.filter(t => !host.programs.ended.includes(t))) {
        TestProgram.end(processId);
        await host.programs.endOf(processId);
      }
    }
  }

  @TestMethod
  public async closesADeletedChatsKeptPiNowAndItsRunningPiOnceItsTurnEnds(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "hold" });
    const adapter = host.createAdapter();
    const turn = async (): Promise<{ readonly listener: RecordingTurnListener; readonly finish: () => Promise<TurnResult> }> => {
      const listener = new RecordingTurnListener();
      const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
      listener.onSteerable = t => offers.push(t);
      const running = adapter.runTurn(host.createRequest("Hi"), listener, new AbortController().signal);
      await Wait.untilOrSettled(() => offers.length === 1, running);
      return { listener, finish: async () => {
        await offers[0]?.(new TurnSteer("Done", []));
        return running;
      } };
    };

    const kept = await turn();
    await kept.finish();
    const other = await turn();
    await other.finish();
    const running = await turn();
    await adapter.closeSessions([String(kept.listener.starts[0]?.nativeSessionId), String(running.listener.starts[0]?.nativeSessionId), "missing"]);
    await host.programs.endedAt(1);
    const first = [...host.programs.ended];
    const result = await running.finish();
    await host.programs.endedAt(2);

    const [keptPi, , runningPi] = host.programs.started.map(t => t.processId);
    Assert.areEqual(JSON.stringify([[keptPi], [keptPi, runningPi], TurnOutcome.Completed]), JSON.stringify([first, host.programs.ended, result.outcome]));
  }

  @TestMethod
  public async closesEachKeptPiNowAndTheRunningOneAfterItsTurnForAnUpdate(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "hold" });
    const adapter = host.createAdapter();
    const turnAsync = async (): Promise<() => Promise<TurnResult>> => {
      const listener = new RecordingTurnListener();
      const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
      listener.onSteerable = t => offers.push(t);
      const running = adapter.runTurn(host.createRequest("Hi"), listener, new AbortController().signal);
      await Wait.untilOrSettled(() => offers.length === 1, running);
      return async () => {
        await offers[0]?.(new TurnSteer("Done", []));
        return running;
      };
    };
    await (await turnAsync())();
    const finishAsync = await turnAsync();

    await adapter.retireProgramsAsync();
    await host.programs.endedAt(1);
    const first = [...host.programs.ended];
    const result = await finishAsync();
    await host.programs.endedAt(2);

    const [kept, running] = host.programs.started.map(t => t.processId);
    Assert.areEqual(JSON.stringify([[kept], [kept, running], TurnOutcome.Completed]), JSON.stringify([first, host.programs.ended, result.outcome]));
  }

  @TestMethod
  public async leavesASteerPiExitedWithoutAnsweringUnknown(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "hold" });
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    listener.onSteerable = t => offers.push(t);

    const running = adapter.runTurn(host.createRequest("Hi"), listener, new AbortController().signal);
    await Wait.untilOrSettled(() => offers.length === 1, running);
    const offered = offers[0];
    const unread = await offered?.(new TurnSteer("See this", [new MessageAttachment("missing.png", "image/png", 3, host.directory.resolve("missing.png"))]));
    const failure = await Assert.throwsAsync(() => offered?.(new TurnSteer("Answer never", [])) ?? Promise.resolve(false), PiRpcException);
    const result = await running;
    const late = await offered?.(new TurnSteer("Too late", []));

    Assert.areEqual("false|false", [unread, late].join("|"));
    Assert.isFalse(failure instanceof PiRefusedException);
    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.areEqual("Answer never", host.commands("steer").map(t => t["message"]).join());
  }

  @TestMethod
  public async answersFalseToASteerPiRefusesWhileTheTurnRunsAndReportsOnlyTheTakenOneAsRead(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "hold" });
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    listener.onSteerable = t => offers.push(t);
    const read: string[] = [];
    listener.onSteerQueued = (steer, given): void => void given.then(() => read.push(steer.text));

    const running = adapter.runTurn(host.createRequest("Hi"), listener, new AbortController().signal);
    await Wait.untilOrSettled(() => offers.length === 1, running);
    const offered = offers[0];
    const answers = await Promise.all([offered?.(new TurnSteer("Look again", [])), offered?.(new TurnSteer("And again", []))]);
    const result = await running;

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("true|false", answers.join("|"));
    Assert.areEqual(2, host.commands("steer").length);
    Assert.areEqual("Look again", read.join());
  }

  @TestMethod
  public async opensASecondPiOnTheSessionWithTheNewModelAndThinkingForATurnThatResumesItWhileItsTurnRunsAndLeavesTheRunningTurnItsOwn(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "hold" });
    const provider = host.createProvider();
    const adapter = host.createAdapter();

    const running = await SteerableTurn.startAsync(adapter, host.createRequest("Hi", provider, null, "openai/gpt-10", "high"));
    const session = String(running.listener.starts[0]?.nativeSessionId);
    const changed = await SteerableTurn.startAsync(adapter, host.createRequest("Again", provider, session, "openai/gpt-9", "low"));
    const first = await running.finishAsync();
    const second = await changed.finishAsync();

    const launches = host.records.map(t => t["argv"]).filter((t): t is string[] => Array.isArray(t));
    Assert.areEqual(JSON.stringify([[TurnOutcome.Completed, session, "openai/gpt-10", "high"], [TurnOutcome.Completed, session, "openai/gpt-9", "low"]]),
      JSON.stringify([first, second].map(t => [t.outcome, t.nativeSessionId, t.observed.model, t.observed.effort])));
    Assert.areEqual(JSON.stringify([null, session]), JSON.stringify(launches.map(t => t.includes("--session") ? t[t.indexOf("--session") + 1] : null)));
    Assert.areEqual(JSON.stringify(["openai/gpt-10", "openai/gpt-9"]),
      JSON.stringify(host.commands("set_model").map(t => `${String(t["provider"])}/${String(t["modelId"])}`)));
    Assert.areEqual(JSON.stringify(["high", "low"]), JSON.stringify(host.commands("set_thinking_level").map(t => t["level"])));
    Assert.areEqual(JSON.stringify([[false], [true]]), JSON.stringify([running, changed].map(t => t.listener.starts.map(u => u.resumedNativeSession))));
  }

  @TestMethod
  public async stopsTheRunningPiOnShutdown(): Promise<void> {
    await using host = PiTestHost.withProcesses({ TEAMRUN_FAKE_PI_TURN: "hold" });
    const adapter = host.createAdapter();

    const running = adapter.runTurn(host.createRequest("Hi"), new RecordingTurnListener(), new AbortController().signal);
    await host.programs.untilAsync(() => host.commands("prompt").length === 1, "Pi did not get a prompt command.");
    await adapter.shutdown();
    const result = await running;

    Assert.areEqual(TurnOutcome.Failed, result.outcome);
    Assert.isTrue(result.error?.startsWith("Pi exited (code 0") === true);
  }

  @TestMethod
  @TestData("/skill:review src")
  @TestData("/fix-tests")
  @TestData("/bookmark")
  public async sendsACommandPiListsAsItsTextAloneWithoutTheRole(command: string): Promise<void> {
    await using host = new PiTestHost();
    const listener = new RecordingTurnListener();

    const turn = await host.createAdapter().runTurn(PiAdapterTests.commandRequest(host, command), listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 1, [command]]), JSON.stringify([turn.outcome, host.commands("get_commands").length,
      host.commands("prompt").map(t => t["message"])]));
    Assert.areEqual(1, listener.commandsAlone);
    Assert.isFalse(listener.details.some(t => t.kind === DetailKind.Note), JSON.stringify(listener.details));
  }

  @TestMethod
  @TestData("/tmp is full, clean it up", null, "", 0)
  @TestData("/deploy now", "session.jsonl", "", 0)
  @TestData("/skill:review", null, "none", 0)
  @TestData("/fix-tests", null, "", 1)
  public async sendsACommandPiDoesntListOrOneWithFilesInsideItsPromptAsAnyMessage(command: string, resume: string | null, listed: string, files: number): Promise<void> {
    await using host = new PiTestHost(listed.length === 0 ? {} : { TEAMRUN_FAKE_PI_COMMANDS: listed });
    const listener = new RecordingTurnListener();
    if (!Object.isNull(resume))
      writeFileSync(host.directory.resolve(resume), JSON.stringify(["entry-1"]));
    const attachments = Array.from({ length: files }, () => new MessageAttachment("notes.txt", "text/plain", 3, join(host.directory.path, "notes.txt")));

    const turn = await host.createAdapter().runTurn(PiAdapterTests.commandRequest(host, command, resume, attachments), listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, 1 - files, [Resources.formatRolePrompt(null, command)]]), JSON.stringify([turn.outcome,
      host.commands("get_commands").length, host.commands("prompt").map(t => t["message"])]));
    Assert.areEqual(0, listener.commandsAlone);
    Assert.isFalse(listener.details.some(t => t.kind === DetailKind.Note), JSON.stringify(listener.details));
  }

  @TestMethod
  public async sendsTheWholeChatOnceOnTheTurnAfterACommandOpenedTheSession(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const turn = (resume: string | null, command: string | null): Promise<TurnResult> => adapter.runTurn(new TurnRequest(null, host.directory.path, "Again",
      new RequestedSettings("pi", null, null, null, null), resume, [], "Be brief", "The whole chat", {}, false, null, [], null, () => false, SharedMcpValues.none, null, false,
      command), new RecordingTurnListener(), new AbortController().signal);

    const first = await turn(null, "/fix-tests");
    await turn(first.nativeSessionId, null);
    await turn(first.nativeSessionId, "/fix-tests");
    await turn(first.nativeSessionId, null);

    Assert.areEqual(JSON.stringify(["/fix-tests", Resources.formatRolePrompt("Be brief", "The whole chat"), "/fix-tests", Resources.formatRolePrompt("Be brief", "Again")]),
      JSON.stringify(host.commands("prompt").map(t => t["message"])));
  }

  @TestMethod
  public async startsAfreshWithTheWholeChatAndSaysSoWhenTheResumedSessionsFileIsGone(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const gone = host.directory.resolve("gone.jsonl");
    const listener = new RecordingTurnListener();

    const result = await adapter.runTurn(PiAdapterTests.wholeChatRequest(host, gone, null, [], new Map()), listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, true, false, [false]]),
      JSON.stringify([result.outcome, result.isSent, result.nativeSessionId === gone, listener.starts.map(t => t.resumedNativeSession)]));
    Assert.areEqual(JSON.stringify([[Resources.formatResumeFailed(Resources.formatPiSessionGone(gone)), Resources.resumeNotePayload]]),
      JSON.stringify(listener.details.filter(t => t.kind === DetailKind.Note).map(t => [t.text, t.payload])));
    Assert.areEqual(JSON.stringify([Resources.formatRolePrompt("Be brief", "The whole chat")]), JSON.stringify(host.commands("prompt").map(t => t["message"])));
    Assert.isFalse(host.records.some(t => Array.isArray(t["argv"]) && t["argv"].includes("--session")));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async saysNothingOfAGoneFileWhenTheSessionOnlyRanACommand(restarts: boolean): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    const first = await adapter.runTurn(PiAdapterTests.wholeChatRequest(host, null, "/fix-tests", [], new Map()), new RecordingTurnListener(),
      new AbortController().signal);
    await adapter.closeSessions([String(first.nativeSessionId)]);
    rmSync(String(first.nativeSessionId));

    const next = restarts ? host.createAdapter() : adapter;
    const request = PiAdapterTests.wholeChatRequest(host, first.nativeSessionId, null, [], new Map());
    await next.runTurn(request, listener, new AbortController().signal);
    const told = listener.details.filter(t => t.kind === DetailKind.Note).length;
    const later = new RecordingTurnListener();
    await next.runTurn(request, later, new AbortController().signal);

    Assert.areEqual(JSON.stringify([0, 1]), JSON.stringify([told, later.details.filter(t => t.kind === DetailKind.Note).length]));
    Assert.areEqual(JSON.stringify(["/fix-tests", ...[1, 2].map(() => Resources.formatRolePrompt("Be brief", "The whole chat"))]),
      JSON.stringify(host.commands("prompt").map(t => t["message"])));
  }

  @TestMethod
  public async saysNothingOfAGoneFileAlsoAfterAStopBeforeTheMessageWent(): Promise<void> {
    await using host = new PiTestHost();
    const first = await host.createAdapter().runTurn(PiAdapterTests.wholeChatRequest(host, null, "/fix-tests", [], new Map()), new RecordingTurnListener(),
      new AbortController().signal);
    rmSync(String(first.nativeSessionId));
    const adapter = host.createAdapter();
    const request = PiAdapterTests.wholeChatRequest(host, first.nativeSessionId, null, [], new Map());
    const controller = new AbortController();
    const stopped = new RecordingTurnListener();
    const stopping = stopped.onObservedAsync.bind(stopped);
    stopped.onObservedAsync = async observed => {
      await stopping(observed);
      controller.abort();
    };
    const listener = new RecordingTurnListener();

    const results = [await adapter.runTurn(request, stopped, controller.signal), await adapter.runTurn(request, listener, new AbortController().signal)];

    Assert.areEqual(JSON.stringify([[TurnOutcome.Interrupted, false], [TurnOutcome.Completed, true]]), JSON.stringify(results.map(t => [t.outcome, t.isSent])));
    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([stopped, listener].map(t => t.details.filter(d => d.kind === DetailKind.Note).length)));
    Assert.areEqual(Resources.formatRolePrompt("Be brief", "The whole chat"), host.commands("prompt").at(-1)?.["message"]);
  }

  @TestMethod
  @TestData("refuse-prompt", 0)
  @TestData("handled", 1)
  public async marksASessionThatOnlyRanACommandOnceTheCommandWent(scenario: string, marks: number): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: scenario });

    const result = await host.createAdapter().runTurn(PiAdapterTests.wholeChatRequest(host, null, "/fix-tests", [], new Map()), new RecordingTurnListener(),
      new AbortController().signal);

    Assert.areEqual(marks === 1, result.isSent);
    Assert.areEqual(marks, readdirSync(host.directory.resolve("extension", Resources.piChatlessFolder)).length);
  }

  @TestMethod
  public async keepsWhatWasSentWhenTheMarkOfACommandsSessionCantBeRemoved(): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const first = await adapter.runTurn(PiAdapterTests.wholeChatRequest(host, null, "/fix-tests", [], new Map()), new RecordingTurnListener(),
      new AbortController().signal);
    const mark = PiAdapterTests.holdMark(host);
    const request = PiAdapterTests.wholeChatRequest(host, first.nativeSessionId, null, [], new Map());

    const results = [await adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal),
      await adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal)];
    rmSync(mark, { recursive: true });
    writeFileSync(mark, String(first.nativeSessionId));
    results.push(await adapter.runTurn(request, new RecordingTurnListener(), new AbortController().signal));
    const isKept = existsSync(mark);
    results.push(await host.createAdapter().runTurn(request, new RecordingTurnListener(), new AbortController().signal));

    Assert.areEqual(JSON.stringify(results.map(() => [TurnOutcome.Completed, null, true])), JSON.stringify(results.map(t => [t.outcome, t.error, t.isSent])));
    Assert.areEqual(JSON.stringify(["The whole chat", "Again", "Again", "Again"].map(t => Resources.formatRolePrompt("Be brief", t))),
      JSON.stringify(host.commands("prompt").slice(1).map(t => t["message"])));
    Assert.isFalse(isKept);
  }

  @TestMethod
  public async keepsThatACommandWasRefusedWhenTheMarkOfItsSessionCantBeRemoved(): Promise<void> {
    await using host = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "refuse-at-abort" });
    const adapter = host.createAdapter();
    const results: TurnResult[] = [];
    for (const command of ["/fix-tests", null]) {
      const controller = new AbortController();
      const running = adapter.runTurn(PiAdapterTests.wholeChatRequest(host, results[0]?.nativeSessionId ?? null, command, [], new Map()), new RecordingTurnListener(),
        controller.signal);
      await Wait.until(() => host.commands("prompt").length === results.length + 1, "Pi did not get a prompt command.");
      if (!Object.isNull(command))
        PiAdapterTests.holdMark(host);
      controller.abort();
      results.push(await running);
    }

    Assert.areEqual(JSON.stringify(results.map(() => [TurnOutcome.Interrupted, false])), JSON.stringify(results.map(t => [t.outcome, t.isSent])));
    Assert.areEqual(Resources.formatRolePrompt("Be brief", "Again"), host.commands("prompt").at(-1)?.["message"]);
  }

  @TestMethod
  public async hasNothingToCompactWhenTheSessionsFileIsGone(): Promise<void> {
    await using host = new PiTestHost();
    const listener = new RecordingTurnListener();

    const result = await host.createAdapter().runTurn(host.createRequest("Compact", null, host.directory.resolve("gone.jsonl"), null, null, null, [], true), listener,
      new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, null, [CoreResources.nothingToCompact], 0]),
      JSON.stringify([result.outcome, result.nativeSessionId, listener.texts, host.records.length]));
  }

  @TestMethod
  @TestData(false, true)
  @TestData(true, true)
  @TestData(true, false)
  public async sendsTheWholeChatAgainAfterATurnStoppedOrFailedAsItsPromptWasMade(withLostImage: boolean, stops: boolean): Promise<void> {
    await using host = new PiTestHost();
    const adapter = host.createAdapter();
    const edits = new StoppingInstructionEdits();

    const lost = withLostImage ? [new MessageAttachment("lost.png", "image/png", 3, join(host.directory.path, "lost.png"))] : [];

    const first = await adapter.runTurn(PiAdapterTests.wholeChatRequest(host, null, "/fix-tests", [], new Map()), new RecordingTurnListener(),
      new AbortController().signal);
    const stopped = await adapter.runTurn(PiAdapterTests.wholeChatRequest(host, first.nativeSessionId, null, lost, stops ? edits : new Map()),
      new RecordingTurnListener(), edits.controller.signal);
    await adapter.runTurn(PiAdapterTests.wholeChatRequest(host, first.nativeSessionId, null, [], new Map()), new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual(JSON.stringify([stops ? TurnOutcome.Interrupted : TurnOutcome.Failed, first.nativeSessionId, false]),
      JSON.stringify([stopped.outcome, stopped.nativeSessionId, stopped.isSent]));
    Assert.areEqual(JSON.stringify(["/fix-tests", Resources.formatRolePrompt("Be brief", "The whole chat")]),
      JSON.stringify(host.commands("prompt").map(t => t["message"])));
  }

  @TestMethod
  public async answersABuiltInCommandWithWhyItCantRunItBeforeStartingPi(): Promise<void> {
    await using host = new PiTestHost();
    const listener = new RecordingTurnListener();

    const turn = await host.createAdapter().runTurn(PiAdapterTests.commandRequest(host, "/settings", "session.jsonl"), listener, new AbortController().signal);

    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, "session.jsonl", 0, 0]),
      JSON.stringify([turn.outcome, turn.nativeSessionId, host.programs.started.length, listener.starts.length]));
    Assert.areEqual(1, listener.commandsAlone);
    Assert.areEqual(JSON.stringify([[DetailKind.Note, `Pi can't run /settings: ${Resources.piBuiltInCommandsAbility}.`]]),
      JSON.stringify(listener.details.map(t => [t.kind, t.text])));
  }

  @TestMethod
  public async doesOnItsDoubleWhatItsAbilityRowSays(): Promise<void> {
    await using host = new PiTestHost();
    await using approval = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "approval" });
    await using dialogs = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "dialogs" });
    await using hold = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "hold" });
    await using approvedTool = new PiTestHost({ TEAMRUN_FAKE_PI_TURN: "approved-tool" });
    const provider = host.createProvider();
    const adapter = host.createAdapter();
    const scenarios = new Map([["approval", approval.createAdapter()], ["dialogs", dialogs.createAdapter()], ["hold", hold.createAdapter()],
      ["approved-tool", approvedTool.createAdapter()]]);
    const turns = new TurnAbilityProbes(adapter, (prompt, resume, attachments) => host.createRequest(prompt, provider, resume, null, null, null, attachments),
      host.directory.path, prompt => scenarios.get(prompt) ?? adapter);

    await AbilityChecks.runAsync(adapter.descriptor, {
      [ProviderAbility.ExtraFolders]: AbilityChecks.extraFolders,
      ...AbilityChecks.surface(adapter, provider, () => adapter.listModels(provider)),
      ...turns.probes({ [ProviderAbility.Questions]: "dialogs", [ProviderAbility.PlanChecklist]: TurnAbilityProbes.plain, [ProviderAbility.ReplyUsage]: TurnAbilityProbes.plain,
        [ProviderAbility.SubAgentRows]: TurnAbilityProbes.plain, [ProviderAbility.BackgroundCommands]: TurnAbilityProbes.plain,
        [ProviderAbility.GeneratedImages]: TurnAbilityProbes.plain, [ProviderAbility.PermissionCards]: "approval", [ProviderAbility.SteerTurn]: "hold" }),
      [ProviderAbility.Images]: () => turns.sendsAsync("images", "image.png", "image/png", t => t.texts.includes("Hello with 1 image")),
      [ProviderAbility.Files]: () => turns.sendsAsync("files", "notes.txt", "text/plain",
        () => host.commands("prompt").some(t => JSON.stringify(t["message"]).includes("notes.txt"))),
      ...turns.subAgents(TurnAbilityProbes.plain),
      ...turns.command("/skill:review"),
      [ProviderAbility.ApprovedTools]: async () => {
        const { turn, listener } = await turns.approvedTurnAsync("approved-tool");
        return turn.outcome === TurnOutcome.Completed && listener.asks.length === 0;
      }
    });
  }

  @TestMethod
  public async sendsPiThePlanToolRuleAndTheSteeredMessageRuleInEachPromptWithTheTeammatesInstructions(): Promise<void> {
    await using host = new PiTestHost();
    const provider = host.createProvider();
    const adapter = host.createAdapter();
    const instructions = CoreResources.formatTeammateInstructions("Review carefully", null, false, null, null, [], CoreResources.noInstructionEdits,
      adapter.descriptor.takesSteers);

    const first = await adapter.runTurn(host.createRequest("Plan it", provider, null, null, null, null, [], false, instructions), new RecordingTurnListener(),
      new AbortController().signal);
    const second = await adapter.runTurn(host.createRequest("Next step", provider, first.nativeSessionId, null, null, null, [], false, instructions),
      new RecordingTurnListener(), new AbortController().signal);

    Assert.areEqual("Completed:Completed", [first.outcome, second.outcome].join(":"), first.error ?? second.error ?? "");
    Assert.areEqual("true:true", host.commands("prompt").map(t => String(String(t["message"]).includes(CoreResources.planToolInstructions))).join(":"));
    Assert.areEqual("true:true", host.commands("prompt").map(t => String(String(t["message"]).includes(CoreResources.steeredInstructions))).join(":"));
  }

  private static stopAndFailAsync(controller: AbortController): Promise<void> {
    controller.abort();
    return Promise.reject(new Error("The listener failed."));
  }

  private static holdMark(host: PiTestHost): string {
    const folder = host.directory.resolve("extension", Resources.piChatlessFolder);
    const mark = join(folder, String(readdirSync(folder)[0]));
    rmSync(mark);
    mkdirSync(mark);
    writeFileSync(join(mark, "held"), "held");
    return mark;
  }

  private static wholeChatRequest(host: PiTestHost, resume: string | null, command: string | null, attachments: readonly MessageAttachment[],
    edits: ReadonlyMap<string, string>): TurnRequest {
    return new TurnRequest(null, host.directory.path, "Again", new RequestedSettings("pi", null, null, null, null), resume, attachments, "Be brief", "The whole chat",
      {}, false, null, [], null, () => false, SharedMcpValues.none, null, false, command, false, null, [], null, true, edits);
  }

  private static commandRequest(host: PiTestHost, command: string, resume: string | null = null, attachments: readonly MessageAttachment[] = []): TurnRequest {
    const asked = host.createRequest(command, host.createProvider(), resume);
    return new TurnRequest(asked.provider, asked.workingDirectory, asked.prompt, asked.requested, asked.resumeNativeSessionId, attachments, null, null, {},
      false, null, [], null, () => false, asked.sharedValues, null, false, command);
  }
}
