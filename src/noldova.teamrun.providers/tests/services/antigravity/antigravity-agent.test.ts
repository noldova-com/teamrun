/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { InstructionKey, AuthStatus, Provider, RequestedSettings } from "@noldova/teamrun.protocol";
import { AntigravityAgent, AntigravityProfile, AntigravityServer, ExecutableNotFoundException, ExecutableSource, ProcessCommand, Resources }
  from "@noldova/teamrun.providers";

import { AntigravityLimitsRecording } from "../../fixtures/antigravity-limits.recording.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class AntigravityAgentTests {
  @TestMethod
  public readsTheServerAndToolOfACallMcpToolCallFromItsRawInputAndNothingForAnyOtherCallOrAMissingOrBlankName(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    const input: JsonObject = { Arguments: { text: "hi" }, ServerName: "probe", ToolName: "echo" };
    const recorded: JsonObject = { toolCallId: "call_7091828408544384224", name: "call_mcp_tool", kind: "execute", title: "MCP Tool echo", rawInput: input };
    const refused: readonly JsonObject[] = [
      { toolCallId: "call_7091828408544384224", kind: "execute", title: "MCP Tool echo", rawInput: input },
      { toolCallId: "call_7091828408544384224", name: "call_mcp_tool", kind: "execute", title: "MCP Tool echo" },
      { ...recorded, name: "run_command" }, { ...recorded, name: null }, { ...recorded, name: "CALL_MCP_TOOL" }, { ...recorded, name: 5 },
      { ...recorded, rawInput: null }, { ...recorded, rawInput: [] }, { ...recorded, rawInput: "probe" }, { ...recorded, rawInput: { ToolName: "echo" } },
      { ...recorded, rawInput: { ServerName: "probe" } }, { ...recorded, rawInput: { ServerName: " ", ToolName: "echo" } },
      { ...recorded, rawInput: { ServerName: "probe", ToolName: "" } }, { ...recorded, rawInput: { ServerName: 5, ToolName: "echo" } },
      { ...recorded, rawInput: { ServerName: "probe", ToolName: null } },
      { ...recorded, name: "run_command", _meta: { mcp: { server: "probe", tool: "echo" } } }];

    Assert.areEqual(JSON.stringify({ server: "probe", tool: "echo", input: { text: "hi" }, dispatcher: "call_mcp_tool" }),
      AntigravityAgentTests.mcpTool(agent, recorded));
    Assert.areEqual(JSON.stringify({ server: "teamrun", tool: "teamrun_list_chats", input: {}, dispatcher: "call_mcp_tool" }),
      AntigravityAgentTests.mcpTool(agent, { ...recorded, rawInput: { ServerName: "teamrun", ToolName: "teamrun_list_chats" } }));
    for (const call of refused)
      Assert.areEqual("null", AntigravityAgentTests.mcpTool(agent, call), JSON.stringify(call));
  }

  @TestMethod
  public readsNoModelLevelFromAnOptionValueBecauseItsLevelsComeFromItsThoughtLevelOption(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    Assert.isNull(agent.memberOf("gemini-3-pro-high", "Gemini 3 Pro (High)"));
    Assert.isNull(agent.memberOf("gemini-3-flash", "Gemini 3 Flash"));
    Assert.isNull(agent.memberOf("", ""));
  }

  @TestMethod
  public tellsItsTeammatesTheirBackgroundSubAgentsEndWithTheirTurn(): void {
    Assert.areEqual(InstructionKey.SubAgentsAcp, new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp").backgroundSubAgentsNote);
  }

  @TestMethod
  public refusesTeamRunSubAgentsSinceNoLaunchTurnsItsOwnInvokeSubagentOff(): void {
    Assert.areEqual(Resources.acpSubAgentUnavailable, new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp").subAgentUnavailable);
  }

  @TestMethod
  public leavesItsQuestionsToTheElicitationFormsEveryAcpTurnReads(): void {
    Assert.isNull(new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp").questions);
  }

  @TestMethod
  public startsATitleSessionInItsDefaultModeWhichAsksBeforeEditsAndCommands(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    Assert.areEqual(Resources.antigravityDefaultMode, agent.isolatedMode);
    Assert.areEqual(agent.defaultMode, agent.isolatedMode);
  }

  @TestMethod
  public offersItsDefaultAcceptEditsAutoPlanAndYoloModesWithYoloTheUnrestrictedModeItStartsWithItsSkipPermissionsFlag(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");

    Assert.areEqual(JSON.stringify([
      [Resources.antigravityDefaultMode, Resources.antigravityDefaultModeName, Resources.antigravityDefaultModeDescription, false, false, false, true],
      [Resources.antigravityAcceptEditsMode, Resources.antigravityAcceptEditsModeName, Resources.antigravityAcceptEditsModeDescription, false, false, true,
        false],
      [Resources.antigravityAutoMode, Resources.antigravityAutoModeName, Resources.antigravityAutoModeDescription, false, false, true, false],
      [Resources.antigravityPlanMode, Resources.antigravityPlanModeName, Resources.antigravityPlanModeDescription, false, false, false, true],
      [Resources.antigravityYoloMode, Resources.antigravityYoloModeName, Resources.antigravityYoloModeDescription, true, false, false, false]]),
    JSON.stringify(agent.modes.map(t => [t.id, t.name, t.description, t.unrestricted, t.readOnly, t.editsUnasked, t.asksBeforeEdits])));
    Assert.areEqual("default,accept-edits,auto,plan,yolo", agent.modes.map(t => t.id).join(","));
    Assert.areEqual("plan:yolo:default", [agent.planMode, agent.launchMode, agent.defaultMode].join(":"));
    Assert.areEqual(Resources.antigravityPlanMode, agent.planMode);
    Assert.areEqual(Resources.antigravityYoloMode, agent.launchMode);
    Assert.isNull(agent.permissionSwitch);
  }

  @TestMethod
  public worksWithTheMinimumServerOrAnyNewerOneOnly(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    Assert.areEqual("1.5.28", Resources.antigravityMinimumVersion);
    for (const version of ["1.5.28", "1.5.29", "1.5.100", "1.6.0", "2.0.0", "11.5.28"])
      Assert.isNull(agent.formatUnsupported(version), version);
    for (const version of ["1.5.27", "1.5.9", "1.4.99", "1.3.0", "0.9.9", "1.5", "1.5.28-beta", "v1.5.28", "", null])
      Assert.areEqual(Resources.formatAntigravityUnsupported(version), agent.formatUnsupported(version), String(version));
    Assert.isTrue(agent.formatUnsupported(null)!.includes("of an unknown version"));
  }

  @TestMethod
  public signsInInteractively(): void {
    Assert.isTrue(new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp").interactiveSignIn);
  }

  @TestMethod
  public sharesOnePairOfLimitsAmongItsGeminiModelsAndAnotherAmongTheRest(): void {
    const kind = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp").descriptor;

    Assert.isTrue(kind.reportsLimits);
    Assert.areEqual("gemini:Gemini,3p:Claude and GPT", kind.limitPools.map(t => `${t.id}:${t.displayName}`).join(","));
    Assert.areEqual("gemini,gemini,3p,3p,gemini", ["gemini-4-neon", "gemini-pro-orchestrator", "claude-opus-5-5", "gpt-oss", null].map(t => kind.limitPoolOf(t)).join(","));
  }

  @TestMethod
  @TestData("3h20m50s", 12_050_000)
  @TestData("2d1h", 176_400_000)
  @TestData("0s", 0)
  @TestData("45s", 45_000)
  @TestData("59.5s", 59_500)
  @TestData("7m", 420_000)
  public readsTheClisLimitNoticeAndTheTimeToItsReset(wait: string, milliseconds: number): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    const notice = AntigravityAgentTests.notice(wait);

    Assert.isTrue(agent.isLimitNotice(notice), notice);
    Assert.areEqual(milliseconds, AntigravityAgent.resetDelayOf(notice));
  }

  @TestMethod
  public readsALimitNoticeThatNamesNoReset(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    const notice = AntigravityAgentTests.notice("1h").replace(" Resets in 1h.", "");

    Assert.isTrue(agent.isLimitNotice(notice), notice);
    Assert.isNull(AntigravityAgent.resetDelayOf(notice));
  }

  @TestMethod
  public takesNoOtherTextForTheClisLimitNotice(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    const notice = AntigravityAgentTests.notice("3h20m50s");

    for (const text of [notice.trim(), notice.trimStart(), notice.trimEnd(), `The CLI said:${notice}`, `${notice}I stopped there.`, AntigravityAgentTests.notice(""),
      AntigravityAgentTests.notice("a while"), notice.replace("\u26A0 ", ""), notice.replace("Resets", "\nResets"),
      "\n\u26A0 Individual quota reached. This is an example from the manual.\n", "\n\u26A0 Individual quota reached.\n",
      notice.replace(" Resets", " Try later. Resets"), notice.replace("3h20m50s.", "3h20m50s"), notice.replace("3h20m50s.", "3h20m50s!"),
      notice.replace("3h20m50s.", "3h20m50s. Then go on."), notice.replace("Resets in", "It resets in"), notice.replace("3h20m50s", "20m3h"),
      notice.replace(" Resets in 3h20m50s.", " Resets soon."), notice.replace(" Resets in 3h20m50s.", " ")])
      Assert.isFalse(agent.isLimitNotice(text), text);
    Assert.isNull(AntigravityAgent.resetDelayOf("Done"));
  }

  @TestMethod
  public readsThePlansNameFromASessionAndNoneWhereItNamesNone(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    const named = (session: JsonObject): string | null => {
      agent.readSession(JsonReader.fromValue(session));
      return agent.planName;
    };

    Assert.isNull(agent.planName);
    Assert.areEqual("Google AI Pro", named(AntigravityLimitsRecording.sessionNew));
    for (const session of [{}, { _meta: null }, { _meta: {} }, { _meta: { antigravity: {} } }, { _meta: { antigravity: { tier: null } } },
      { _meta: { antigravity: { tier: { name: " " } } } }, { _meta: { antigravity: { tier: { name: 5 } } } }])
      Assert.isNull(named(session), JSON.stringify(session));
  }

  @TestMethod
  public givesEachModelTheLevelsItsSessionListsForIt(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    const models = ["gemini-4-neon", "gemini-4-carbon", "gemini-pro-orchestrator", "gemini-pro-orchestrator-neon"];
    for (const levels of [["low", "medium", "high", "xhigh"], ["low", "medium", "high"], []]) {
      const read = agent.readLevels(JsonReader.fromValue(AntigravityLimitsRecording.sessionNew), models, levels);

      Assert.areEqual("gemini-4-neon:low/medium/high/xhigh,gemini-4-carbon:low/medium/high,gemini-pro-orchestrator:,gemini-pro-orchestrator-neon:",
        models.map(t => `${t}:${read.get(t)?.join("/")}`).join(","));
      Assert.areEqual(4, read.size);
    }
    Assert.areEqual(0, agent.readLevels(JsonReader.fromValue({}), models, ["low"]).size);
  }

  @TestMethod
  public keepsALevelOnlyTheOptionNamesAfterTheOnesItKnows(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    const session = { models: { availableModels: ["neon-ultra", "neon-high", "neon-preview"].map(t => ({ modelId: t, name: t })) } };

    Assert.areEqual("high/ultra", agent.readLevels(JsonReader.fromValue(session), ["neon"], ["ultra", "high"]).get("neon")?.join("/"));
  }

  @TestMethod
  public leavesTheSignInCheckToItsSessionListAndSignsInTheSameWayForEveryProfile(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");

    Assert.isFalse(agent.authenticates);
    Assert.areEqual("session/list", agent.signInProbe);
    Assert.areEqual(Resources.acpSessionList, agent.signInProbe);
    Assert.isNull(agent.isSignedIn(null));
    Assert.isNull(agent.isSignedIn(AntigravityAgentTests.provider("/data/profiles/antigravity/a1")));
    Assert.areEqual(Resources.antigravitySignIn, agent.formatSignIn(null));
    Assert.areEqual(Resources.antigravitySignIn, agent.formatSignIn(AntigravityAgentTests.provider("/data/profiles/antigravity/a1")));
    Assert.isFalse("forgetSignIn" in agent);
  }

  @TestMethod
  public leavesCredentialLookingFilesInTheProfileUnchangedAndInPlaceWhenItLaunchesOrChecksTheSignIn(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    const hidden = join(profile, ".teamrun-hidden-home");
    const files = [join(profile, "antigravity-acp", "acp_token.json"), join(profile, "oauth_creds.json")];
    const written = new Date("2026-01-02T03:04:05.000Z");
    AntigravityAgentTests.manage(profile);
    for (const file of files) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, `{"access_token":"fixture-${files.indexOf(file)}"}`);
      utimesSync(file, written, written);
    }
    const before = files.map(t => readFileSync(t, "utf8")).join("|");
    const agent = AntigravityAgentTests.agent(directory, directory.resolve("person", ".gemini"), new RecordingLog());

    const signedIn = [agent.isSignedIn(AntigravityAgentTests.provider(profile)), agent.isSignedIn(null)];
    agent.launch(AntigravityAgentTests.provider(profile));
    AntigravityAgentTests.chat(agent, profile);
    agent.launch(AntigravityAgentTests.provider(profile), new RequestedSettings("antigravity", null, null, null, Resources.antigravityYoloMode));

    Assert.areEqual(JSON.stringify([null, null]), JSON.stringify(signedIn));
    Assert.areEqual(before, files.map(t => readFileSync(t, "utf8")).join("|"));
    Assert.areEqual(JSON.stringify([written.getTime(), written.getTime()]), JSON.stringify(files.map(t => statSync(t).mtimeMs)));
    Assert.areEqual(0, readdirSync(hidden).length, readdirSync(hidden).join(","));
  }

  @TestMethod
  public startsTheCliUnchangedAsAnAcpServerOverTheProvidersProfileWithoutCredentialVariablesAndWithItsOwnTemporaryFolder(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    const hidden = join(profile, ".teamrun-hidden-home");
    const tempRoot = directory.resolve("tmp");
    const base = { PATH: "/bin", HOME: "/people/person-1", GEMINI_API_KEY: "fixture", GOOGLE_CLOUD_PROJECT: "p", GEMINI_HOME: "/people/person-1/.gemini",
      AGY_ACP_ENABLE_OAUTH: "1", ANTIGRAVITY_HARNESS_PATH: "/x", AGY_ACP_FORCE_FILE_STORAGE: "1", PYTHONUNBUFFERED: "1", BROWSER: "firefox", TMPDIR: "/tmp",
      TEMP: "C:/Temp", TMP: "C:/Tmp", GITHUB_TOKEN: "fixture", ELECTRON_RUN_AS_NODE: "1", DB_PASS: "db", MYSQL_PWD: "mysql", SESSION_COOKIE: "cookie",
      API_JWT: "jwt", MY_BEARER: "bearer", OPENAI_API_KEY: "openai", AWS_PROFILE: "aws", GOOGLE_APPLICATION_CREDENTIALS: "/people/person-1/key.json" };
    const server = new ProcessCommand("/data/providers/antigravity/1.5.28/agy", []);
    const linux = new AntigravityAgent(() => new AntigravityServer(server, ExecutableSource.Managed), "linux", base, "/data/default", tempRoot)
      .launch(AntigravityAgentTests.provider(profile), null, null, null, base, true);
    const temporary = new AntigravityProfile(profile, tempRoot).tempDirectory;
    Assert.areEqual(server.executable, linux.command.executable);
    Assert.areEqual(JSON.stringify(["acp", "--gemini-dir", profile]), JSON.stringify(linux.command.arguments));
    Assert.areEqual(profile, linux.directory);
    Assert.areEqual(JSON.stringify({ PATH: "/bin", HOME: "/people/person-1", TMPDIR: temporary }), JSON.stringify(linux.environment));
    Assert.areEqual(tempRoot, dirname(temporary));
    Assert.areEqual(12, temporary.slice(tempRoot.length + 1).length);
    Assert.isTrue(existsSync(temporary));
    const windows = new AntigravityAgent(() => new AntigravityServer(server, ExecutableSource.Path), "win32", base, "/data/default", tempRoot)
      .launch(AntigravityAgentTests.provider(profile));
    Assert.areEqual(JSON.stringify(["acp", "--gemini-dir", hidden]), JSON.stringify(windows.command.arguments));
    Assert.areEqual(JSON.stringify({ PATH: "/bin", HOME: "/people/person-1", TEMP: temporary, TMP: temporary }), JSON.stringify(windows.environment));
    Assert.isUndefined(windows.environment["TMPDIR"]);
    Assert.isUndefined(windows.environment[Resources.antigravityHomeVariable]);
    Assert.areNotEqual(temporary, new AntigravityProfile(directory.resolve("other"), tempRoot).tempDirectory);
  }

  @TestMethod
  public skipsItsPermissionsOnlyWhenTheTurnAsksForItsYoloLaunchModeAndKeepsAnyArgumentsTheFoundCommandAlreadyHas(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    const hidden = join(profile, ".teamrun-hidden-home");
    const agent = new AntigravityAgent(() => new AntigravityServer(new ProcessCommand("/agy/run.cmd", ["/c", "agy"]), ExecutableSource.LocalBin), "darwin",
      { HOME: directory.resolve("person"), USERPROFILE: directory.resolve("person") }, directory.resolve("default"), directory.resolve("tmp"));
    const provider = AntigravityAgentTests.provider(profile);

    const unrestricted = agent.launch(provider, new RequestedSettings("antigravity", null, null, null, Resources.antigravityYoloMode));
    const chat = agent.launch(provider, new RequestedSettings("antigravity", "gemini-3-pro", "high", null, "yolo"), null, null, agent.baseEnvironment, true);

    Assert.areEqual(JSON.stringify(["/c", "agy", "acp", "--gemini-dir", hidden, "--dangerously-skip-permissions"]),
      JSON.stringify(unrestricted.command.arguments));
    Assert.areEqual(JSON.stringify(["/c", "agy", "acp", "--gemini-dir", profile, Resources.antigravityUnrestrictedArgument]),
      JSON.stringify(chat.command.arguments));
    for (const mode of [null, Resources.antigravityDefaultMode, "accept-edits", "auto", Resources.antigravityPlanMode, "YOLO"])
      Assert.areEqual(JSON.stringify(["/c", "agy", "acp", "--gemini-dir", hidden]),
        JSON.stringify(agent.launch(provider, new RequestedSettings("antigravity", null, null, null, mode)).command.arguments), String(mode));
    Assert.areEqual(JSON.stringify(["/c", "agy", "acp", "--gemini-dir", hidden]), JSON.stringify(agent.launch(provider, null).command.arguments));
  }

  @TestMethod
  public clearsWhatEarlierServersLeftInItsTemporaryRootAtItsFirstLaunchOnly(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    const tempRoot = directory.resolve("tmp");
    const left = join(tempRoot, "left-by-a-stopped-server", "payload.bin");
    mkdirSync(dirname(left), { recursive: true });
    writeFileSync(left, "x");
    Assert.throws(() => new AntigravityAgent(() => null, "darwin", {}, profile, tempRoot).launch(null), Error);
    Assert.isTrue(existsSync(left));
    const agent = new AntigravityAgent(() => new AntigravityServer(new ProcessCommand("/agy/agy", []), ExecutableSource.Managed), "darwin", {}, profile,
      tempRoot);

    agent.launch(null);
    Assert.isFalse(existsSync(left));
    Assert.isTrue(existsSync(new AntigravityProfile(profile, tempRoot).tempDirectory));
    mkdirSync(dirname(left), { recursive: true });
    writeFileSync(left, "x");
    agent.launch(null);
    Assert.isTrue(existsSync(left));
  }

  @TestMethod
  public usesTheDefaultProfileForTheTeammateWithoutAProvider(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("default");
    const agent = new AntigravityAgent(() => new AntigravityServer(new ProcessCommand("/agy/agy", []), ExecutableSource.Managed), "darwin", {}, profile,
      directory.resolve("tmp"));
    const launch = agent.launch(null);
    Assert.areEqual(profile, launch.directory);
    Assert.areEqual(JSON.stringify(["acp", "--gemini-dir", join(profile, ".teamrun-hidden-home")]), JSON.stringify(launch.command.arguments));
    Assert.isTrue(existsSync(join(profile, ".teamrun-managed-profile")));
  }

  @TestMethod
  public refusesToStartWithoutTheServerOrInAFolderTeamRunDoesntManageAndMakesAFreshProfileItsOwn(): void {
    using directory = new TemporaryDirectory();
    const server = new ProcessCommand("/agy/agy", []);
    Assert.areEqual(Resources.antigravityNotFound,
      Assert.throws(() => new AntigravityAgent(() => null, "linux", {}, directory.resolve("default"), directory.resolve("tmp")).launch(null), Error).message);
    const fresh = directory.resolve("fresh");
    const agent = new AntigravityAgent(() => new AntigravityServer(server, ExecutableSource.Path), "linux", {}, directory.resolve("default"),
      directory.resolve("tmp"));
    Assert.areEqual(fresh, agent.launch(AntigravityAgentTests.provider(fresh)).directory);
    Assert.areEqual(JSON.stringify([".teamrun-hidden-home", ".teamrun-managed-profile"]), JSON.stringify(readdirSync(fresh).sort()));
    Assert.areEqual(Resources.antigravityProfileMarkerValue, readFileSync(join(fresh, ".teamrun-managed-profile"), "utf8"));
    const existing = directory.resolve("existing");
    mkdirSync(existing);
    writeFileSync(join(existing, "settings.json"), "{}");
    Assert.areEqual(Resources.antigravityProfileNotManaged, Assert.throws(() => agent.launch(AntigravityAgentTests.provider(existing)), Error).message);
  }

  @TestMethod
  public runsTheServerItsProviderChoseAndSaysSoWhenItIsMissing(): void {
    using directory = new TemporaryDirectory();
    const asked: (string | null)[] = [];
    const chosen = "/opt/agy/agy";
    const server = new AntigravityServer(new ProcessCommand(chosen, []), ExecutableSource.Override);
    const agent = new AntigravityAgent(t => {
      asked.push(t);
      return Object.isNull(t) ? null : server;
    }, "darwin", {}, directory.resolve("default"), directory.resolve("tmp"));
    const provider = new Provider("a1", "antigravity", "Work", directory.resolve("work"), AuthStatus.Unknown, null, null, null, null, "t", true, false, chosen);
    const missing = new Provider("a2", "antigravity", "Home", directory.resolve("home"), AuthStatus.Unknown, null, null, null, null, "t", true, false, null);

    Assert.areEqual(chosen, agent.launch(provider).command.executable);
    Assert.areEqual(Resources.antigravityNotFound, Assert.throws(() => agent.launch(missing), ExecutableNotFoundException).message);
    Assert.areEqual(Resources.formatAntigravityChosenNotFound("/elsewhere/agy"),
      Assert.throws(() => new AntigravityAgent(() => null, "darwin", {}, directory.resolve("default"), directory.resolve("tmp"))
        .launch(provider.withBinaryPath("/elsewhere/agy")), Error).message);
    Assert.areEqual(JSON.stringify([chosen, null]), JSON.stringify(asked));
    Assert.isTrue(agent.descriptor.choosesServerPath);
    Assert.areEqual(Resources.antigravityOneAccountPerComputer, agent.descriptor.singleAccount);
  }

  @TestMethod
  public readsItsVersionFromAgentInfoAndLeavesModelsAndEffortToTheSession(): void {
    const agent = new AntigravityAgent(() => null, "linux", {}, "/data/default", "/data/tmp");
    Assert.areEqual("1.5.28", agent.readVersion(JsonReader.fromValue({ agentInfo: { name: "antigravity", version: "1.5.28" } })));
    Assert.isNull(agent.readVersion(JsonReader.fromValue({ agentInfo: null })));
    Assert.isNull(agent.readVersion(JsonReader.fromValue({})));
    const initialized = JsonReader.fromValue({ authMethods: [{ id: "oauth-personal", name: "Google" }] });
    Assert.isNull(agent.readModels(initialized));
    Assert.areEqual("oauth-personal", agent.readSignInMethod(initialized));
    Assert.isNull(agent.readEffort(JsonReader.fromValue({ sessionId: "s-1" })));
    Assert.isNull(agent.sessionMeta());
    Assert.areEqual("oauth-personal", agent.authMethod);
    Assert.isNull(agent.authMeta);
    Assert.areEqual("refusal", agent.stopReasons.join(","));
    Assert.isTrue(agent.prefersResume);
    Assert.isFalse(agent.sendsResourceLinks);
    Assert.areEqual("antigravity:Antigravity:true:true:false:true", [agent.descriptor.id, agent.descriptor.displayName, agent.descriptor.supportsResume,
      agent.descriptor.supportsSignInCheck, agent.descriptor.supportsFork, agent.descriptor.supportsSignIn].join(":"));
    Assert.areEqual(JSON.stringify({ variable: "GEMINI_HOME", signInCommand: null, usualFolder: "/data/default", toolCommand: null, signInVariables: {},
      signInValues: {}, personFolders: [] }),
      JSON.stringify(agent.descriptor.profile?.toJson()));
    Assert.areEqual(`0 ${Resources.profileMarker}`, `${agent.profileSearch.folders.length} ${agent.profileSearch.entries.join()}`);
    Assert.areEqual(`${agent.descriptor.displayName} can't switch on its own MCP servers here: ${Resources.antigravityOwnServersSwitchAbility}.`,
      agent.descriptor.ownMcpServersUnavailable);
    Assert.areEqual("Antigravity tool", agent.toolTitle);
    Assert.areEqual(Resources.antigravitySignInUnavailable, agent.signInUnavailable);
    Assert.areEqual("true:null:null:true", [agent.descriptor.supportsSignOut, agent.descriptor.signOutCommand ?? "null", agent.signOut ?? "null", agent.logsOut]
      .join(":"));
    Assert.areEqual("Antigravity stopped before completing the turn: refusal.", agent.formatStopped("refusal"));
  }

  @TestMethod
  public readsThePersonsInstructionFilesForTheTurnWhileTheirSettingsStayOutsideTheProfileItLaunchesIn(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    const gemini = directory.resolve("person", ".gemini");
    mkdirSync(gemini, { recursive: true });
    writeFileSync(join(gemini, "GEMINI.md"), "person-rule-fixture");
    writeFileSync(join(gemini, "settings.json"), "{\"mcpServers\":{\"person-server-fixture\":{}},\"hooks\":{\"person-hook-fixture\":[]}}");
    const agent = new AntigravityAgent(() => new AntigravityServer(new ProcessCommand("/agy/agy", []), ExecutableSource.Managed), "linux",
      { HOME: directory.resolve("person"), GEMINI_HOME: gemini }, directory.resolve("default"), directory.resolve("tmp"));

    const launch = agent.launch(AntigravityAgentTests.provider(profile), null, null, null, agent.baseEnvironment, true);
    const instructions = agent.readHomeInstructions(agent.baseEnvironment) ?? "";

    Assert.isTrue(instructions.includes(`Contents of ${join(gemini, "GEMINI.md")}:\n\nperson-rule-fixture`));
    Assert.areEqual(JSON.stringify({ home: ["acp", "--gemini-dir", profile], settings: false, server: false }), JSON.stringify({
      home: launch.command.arguments, settings: existsSync(join(profile, "settings.json")), server: instructions.includes("person-server-fixture") }));
  }

  @TestMethod
  public readsThePersonsInstructionFilesFromThePassedEnvironmentAndNotTheOneItWasBuiltWith(): void {
    using directory = new TemporaryDirectory();
    const built = directory.resolve("built");
    const passed = directory.resolve("passed");
    mkdirSync(built, { recursive: true });
    mkdirSync(passed, { recursive: true });
    writeFileSync(join(built, "GEMINI.md"), "built-rule-fixture");
    writeFileSync(join(passed, "GEMINI.md"), "passed-rule-fixture");
    const agent = new AntigravityAgent(() => new AntigravityServer(new ProcessCommand("/agy/agy", []), ExecutableSource.Managed), "linux",
      { HOME: directory.resolve("person"), GEMINI_HOME: built }, directory.resolve("default"), directory.resolve("tmp"));

    const instructions = agent.readHomeInstructions({ HOME: directory.resolve("person"), GEMINI_HOME: passed }) ?? "";

    Assert.isTrue(instructions.includes(`Contents of ${join(passed, "GEMINI.md")}:\n\npassed-rule-fixture`), instructions);
    Assert.isFalse(instructions.includes("built-rule-fixture"), instructions);
  }

  @TestMethod
  public linksThePersonsSkillFoldersIntoTheProfileAndReadsTheirSkillsThroughThemWithoutWritingInTheirHome(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    const gemini = directory.resolve("person", ".gemini");
    mkdirSync(join(gemini, "config", "skills", "review"), { recursive: true });
    mkdirSync(join(gemini, "antigravity-cli", "skills", "deploy"), { recursive: true });
    writeFileSync(join(gemini, "config", "skills", "review", "SKILL.md"), "review-skill-fixture");
    writeFileSync(join(gemini, "antigravity-cli", "skills", "deploy", "SKILL.md"), "deploy-skill-fixture");
    const before = AntigravityAgentTests.listing(gemini);
    const log = new RecordingLog();

    AntigravityAgentTests.chat(AntigravityAgentTests.agent(directory, gemini, log), profile);

    Assert.areEqual(JSON.stringify([true, true, "review-skill-fixture", "deploy-skill-fixture"]), JSON.stringify([
      lstatSync(join(profile, "config", "skills")).isSymbolicLink(), lstatSync(join(profile, "antigravity-cli", "skills")).isSymbolicLink(),
      readFileSync(join(profile, "config", "skills", "review", "SKILL.md"), "utf8"),
      readFileSync(join(profile, "antigravity-cli", "skills", "deploy", "SKILL.md"), "utf8")]));
    Assert.areEqual(before, AntigravityAgentTests.listing(gemini));
    Assert.areEqual(0, log.lines.length, log.lines.join(" | "));
  }

  @TestMethod
  public linksTheSkillFoldersOnEitherPlatformAndPassesThePersonsAndTheProjectsFilesAsText(): void {
    for (const platform of ["linux", "win32"]) {
      using directory = new TemporaryDirectory();
      const profile = directory.resolve("profile");
      const gemini = directory.resolve("person", ".gemini");
      const work = directory.resolve("work");
      mkdirSync(join(gemini, "config", "skills"), { recursive: true });
      mkdirSync(join(work, ".agents", "skills", "local"), { recursive: true });
      writeFileSync(join(gemini, "GEMINI.md"), "person-gemini-fixture");
      writeFileSync(join(gemini, "AGENTS.md"), "person-agents-fixture");
      writeFileSync(join(work, "GEMINI.md"), "project-gemini-fixture");
      const log = new RecordingLog();
      const agent = AntigravityAgentTests.agent(directory, gemini, log, platform);

      AntigravityAgentTests.chat(agent, profile, work);
      const instructions = agent.readHomeInstructions(agent.baseEnvironment, work) ?? "";

      Assert.areEqual(JSON.stringify({ skills: realpathSync(join(gemini, "config", "skills")), notes: 0, gemini: true, agents: true, project: true,
        profile: [".teamrun-managed-profile", "config"] }), JSON.stringify({ skills: realpathSync(join(profile, "config", "skills")),
        notes: log.lines.length, gemini: instructions.includes("person-gemini-fixture"), agents: instructions.includes("person-agents-fixture"),
        project: instructions.includes("project-gemini-fixture"), profile: readdirSync(profile).sort() }), `${platform}: ${log.lines.join(" | ")}`);
    }
  }

  @TestMethod
  public skipsAMissingSourceRemovesTheLinkAnEarlierLaunchLeftForItAndRelinksAMovedOne(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    const first = directory.resolve("first", ".gemini");
    const second = directory.resolve("second", ".gemini");
    mkdirSync(join(first, "config", "skills"), { recursive: true });
    mkdirSync(join(first, "antigravity-cli", "skills"), { recursive: true });
    mkdirSync(join(second, "antigravity-cli", "skills"), { recursive: true });
    const log = new RecordingLog();
    const agent = AntigravityAgentTests.agent(directory, first, log);

    AntigravityAgentTests.chat(agent, profile);
    const linked = [realpathSync(join(profile, "config", "skills")), realpathSync(join(profile, "antigravity-cli", "skills"))];
    AntigravityAgentTests.chat(agent, profile, null, { HOME: directory.resolve("second"), USERPROFILE: directory.resolve("second"), GEMINI_HOME: second });

    Assert.areEqual(JSON.stringify([realpathSync(join(first, "config", "skills")), realpathSync(join(first, "antigravity-cli", "skills"))]),
      JSON.stringify(linked));
    Assert.areEqual(JSON.stringify([false, realpathSync(join(second, "antigravity-cli", "skills"))]),
      JSON.stringify([existsSync(join(profile, "config", "skills")), realpathSync(join(profile, "antigravity-cli", "skills"))]));
    Assert.isTrue(existsSync(join(first, "config", "skills")));
    Assert.areEqual(0, log.lines.length, log.lines.join(" | "));
  }

  @TestMethod
  public keepsALinkAlreadyThereReplacesAnEmptyFolderAndNotesAnythingElseWithoutFailingTheLaunch(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    const gemini = directory.resolve("person", ".gemini");
    AntigravityAgentTests.manage(profile);
    mkdirSync(join(gemini, "config", "skills"), { recursive: true });
    mkdirSync(join(gemini, "antigravity-cli", "skills"), { recursive: true });
    writeFileSync(join(gemini, "GEMINI.md"), "person-gemini-fixture");
    mkdirSync(join(profile, "antigravity-cli", "skills"), { recursive: true });
    mkdirSync(join(profile, "config", "skills", "own"), { recursive: true });
    const log = new RecordingLog();
    const agent = AntigravityAgentTests.agent(directory, gemini, log);

    AntigravityAgentTests.chat(agent, profile);
    const linked = realpathSync(join(profile, "antigravity-cli", "skills"));
    AntigravityAgentTests.chat(agent, profile);

    Assert.areEqual(JSON.stringify([true, realpathSync(join(gemini, "antigravity-cli", "skills")), false, true]), JSON.stringify([
      lstatSync(join(profile, "antigravity-cli", "skills")).isSymbolicLink(), linked, lstatSync(join(profile, "config", "skills")).isSymbolicLink(),
      existsSync(join(profile, "config", "skills", "own"))]));
    const note = Resources.formatAntigravityNotLinked(join(profile, "config", "skills"), join(gemini, "config", "skills"), Resources.antigravityNotALink);
    Assert.areEqual(JSON.stringify([note, note]), JSON.stringify(log.lines));
    Assert.isTrue((agent.readHomeInstructions(agent.baseEnvironment) ?? "").includes("person-gemini-fixture"));
  }

  @TestMethod
  public runsAnyLaunchButAChatTurnOverAnEmptyHiddenHomeWithNoneOfThePersonsSkills(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    const gemini = directory.resolve("person", ".gemini");
    const hidden = join(profile, ".teamrun-hidden-home");
    mkdirSync(join(gemini, "config", "skills", "review"), { recursive: true });
    const log = new RecordingLog();
    const agent = AntigravityAgentTests.agent(directory, gemini, log);

    const first = agent.launch(AntigravityAgentTests.provider(profile));
    const skipped = existsSync(join(profile, "config", "skills"));
    AntigravityAgentTests.chat(agent, profile);
    const title = agent.launch(AntigravityAgentTests.provider(profile));

    Assert.areEqual(JSON.stringify([hidden, hidden, false, [], true, profile]), JSON.stringify([first.command.arguments[2], title.command.arguments[2], skipped,
      readdirSync(hidden), existsSync(join(profile, "config", "skills", "review")), title.directory]));
    Assert.areEqual(JSON.stringify(["acp", "--gemini-dir", hidden]), JSON.stringify(title.command.arguments));
    Assert.areEqual(0, log.lines.length, log.lines.join(" | "));
  }

  @TestMethod
  public makesTheHiddenHomeForAFreshProfileAndKeepsWhatTheCliLeftInItOnTheNextLaunch(): void {
    using directory = new TemporaryDirectory();
    const fresh = directory.resolve("fresh");
    const hidden = join(fresh, ".teamrun-hidden-home");
    const agent = AntigravityAgentTests.agent(directory, directory.resolve("person", ".gemini"), new RecordingLog());

    agent.launch(AntigravityAgentTests.provider(fresh));
    const made = [lstatSync(hidden).isDirectory(), readdirSync(hidden).length];
    mkdirSync(join(hidden, "antigravity-cli", "conversations"), { recursive: true });
    writeFileSync(join(hidden, "antigravity-cli", "conversations", "c-1.pb"), "left-by-the-cli");
    const again = agent.launch(AntigravityAgentTests.provider(fresh));

    Assert.areEqual(JSON.stringify([true, 0]), JSON.stringify(made));
    Assert.areEqual(hidden, new AntigravityProfile(fresh, directory.resolve("tmp")).hiddenHome);
    Assert.areEqual(JSON.stringify(["acp", "--gemini-dir", hidden]), JSON.stringify(again.command.arguments));
    Assert.areEqual("left-by-the-cli", readFileSync(join(hidden, "antigravity-cli", "conversations", "c-1.pb"), "utf8"));
  }

  @TestMethod
  public linksNothingWhenThePersonsGeminiHomeIsTheProfileItself(): void {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    AntigravityAgentTests.manage(profile);
    mkdirSync(join(profile, "config", "skills"), { recursive: true });
    const log = new RecordingLog();

    AntigravityAgentTests.chat(AntigravityAgentTests.agent(directory, profile, log), profile);

    Assert.isFalse(lstatSync(join(profile, "config", "skills")).isSymbolicLink());
    Assert.areEqual(0, log.lines.length, log.lines.join(" | "));
  }

  private static notice(wait: string): string {
    return `\n\u26A0 Individual quota reached. Please upgrade your subscription to increase your limits. Resets in ${wait}.\n`;
  }

  private static agent(directory: TemporaryDirectory, gemini: string, log: RecordingLog, platform: string = process.platform): AntigravityAgent {
    return new AntigravityAgent(() => new AntigravityServer(new ProcessCommand("/agy/agy", []), ExecutableSource.Managed), platform,
      { HOME: directory.resolve("person"), USERPROFILE: directory.resolve("person"), GEMINI_HOME: gemini }, directory.resolve("default"),
      directory.resolve("tmp"), log);
  }

  private static chat(agent: AntigravityAgent, profile: string, work: string | null = null, environment: NodeJS.ProcessEnv = agent.baseEnvironment): void {
    agent.launch(AntigravityAgentTests.provider(profile), null, work, null, environment, true);
  }

  private static listing(folder: string): string {
    return JSON.stringify(readdirSync(folder, { recursive: true }).map(String).sort());
  }

  private static manage(profile: string): void {
    mkdirSync(profile, { recursive: true });
    writeFileSync(join(profile, ".teamrun-managed-profile"), Resources.antigravityProfileMarkerValue);
  }

  private static mcpTool(agent: AntigravityAgent, call: JsonValue): string {
    return JSON.stringify(agent.mcpToolOf(JsonReader.fromValue(call)));
  }

  private static provider(directory: string): Provider {
    return new Provider("a1", "antigravity", "Work", directory, AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z");
  }
}
