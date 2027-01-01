/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { homedir } from "node:os";
import { delimiter, dirname, join, relative, sep } from "node:path";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";

import { FilesNotPutBack, FilesNotPutBackEvent, FolderReference, ListRequest } from "@noldova/checkpoints.protocol";
import { AppsService, RuntimePart as ComputerUseRuntimePart } from "@noldova/computer-use.runtime";
import { FailureCode, ShellClients } from "@noldova/desktop.protocol";
import {
  AnswererRegisteredException,
  ClientClosure,
  type IPermissionAnswerer,
  type IPermissionRequest,
  type IMethodHandler,
  type IToolDescriptor,
  MethodFailureException,
  ModuleDeclaration,
  ProcessSettings,
  ProcessSupervisor,
  PermissionDecision,
  PermissionDetailKind,
  PermissionOption,
  RegistrationException,
  RememberedPermissionStore,
  RequestContext,
  ToolContent,
  ToolDescriptor,
  ToolFailure,
  ToolFailureCode,
  ToolResult,
  ToolRisk,
  UpdatePreparingException,
  type WorkItem
} from "@noldova/desktop.runtime";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import {
  AccountLimits,
  AcpAgentOffer,
  AcpStoredAgent,
  ApiKeyStore,
  ApprovalAsk,
  ChatScratchFolders,
  ChatEngine,
  DatabaseContext,
  DraftsService,
  DriveList,
  type ForkRequest,
  HeldDatabases,
  HeldTimer,
  type IAcpAgentCatalog,
  type ILog,
  type ITimer,
  type IProviderAdapter,
  type IProviderApiKeys,
  type IProviderKindInstallation,
  type ISignInListener,
  type ITurnListener,
  KnownDrives,
  type LimitedAccount,
  MessagesService,
  PlanReading,
  PlanUsageService,
  ProfileSearch,
  ProviderKindRegistry,
  ProviderKindVersions, ProviderUpdateRecord,
  Resources,
  type SharedMcpRefusal,
  SignInCheck,
  TaskStart,
  TurnDetail,
  TurnOutcome,
  type TurnRequest,
  TurnResult,
  UsageLimit,
  TurnStart,
  type TurnTools
} from "@noldova/teamrun.core";
import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import {
  AcpAgentIdParams,
  AcpAgentListing,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  AccountOrder,
  AuthStatus,
  AutomationEventKind,
  AutomationModeLevel,
  AutomationRule,
  AutomationSaveParams,
  AutomationsPayload,
  AutomationWatch,
  BackgroundTask,
  BackgroundTaskIdParams,
  BackgroundTaskListParams,
  BackgroundTaskPage,
  BackgroundTaskStatus,
  ComputerUseGrant,
  Chat,
  ChatMemberParams,
  ChatResponder,
  ChatResponderParams,
  ChatRewindParams,
  ChatRewindResult,
  DataFolder,
  DetailEventPayload,
  DetailKind,
  DraftReadParams,
  DraftSaveParams,
  DraftState,
  DraftWriteId,
  EventName,
  type ForkedSession,
  Harness,
  Message,
  MessageAuthor,
  MessageDelivery,
  MessageDetail,
  MessageIdParams,
  MessageListParams,
  MessagePageParams,
  MessageSender,
  MessageSendParams,
  MessageSendResult,
  MessageStatus,
  MethodName,
  ObservedSettings,
  Organization,
  OrganizationCreateParams,
  OrganizationParent,
  OutsideConnection,
  PageEventName,
  PageMethodName,
  PlanStep,
  PlanStepStatus,
  PlanWindow,
  PlanWindowName,
  Project,
  Resources as ProtocolResources,
  Provenance,
  Provider,
  ProviderCreateParams,
  ProviderKind,
  ProviderMode,
  ProviderIdentity,
  ProviderListModelsParams,
  ProviderModel,
  ProviderModelList,
  ProviderSpeed,
  ProviderProfile,
  ProviderProfileDiscovery,
  ReplyAction,
  ReplyPage,
  ReplyPlan,
  ReplyUsage,
  RequestedSettings,
  NotPutBackList,
  SharedMcpProviderSetParams,
  SharedMcpServerDefinition,
  SharedMcpTransport,
  SubAgent,
  SubAgentStatus,
  Teammate,
  TeammateCreateParams,
  TeammatePlaceParams,
  TeammateUpdateParams,
  WaitingMessage,
  WaitingMessageAddParams,
  WaitingMessageEditParams,
  WaitingMessageIdParams,
  WaitingMessagesPayload
} from "@noldova/teamrun.protocol";
import { ClaudeAdapter, ExecutableLocator, type IProcessStarter, NodeProcessStarter, PiAdapter, ProcessCommand, ProcessOrigin,
  ProcessTerminator } from "@noldova/teamrun.providers";
import {
  HostedMigrations,
  type IProviderKindRegistryFactory,
  McpHttpEndpoint,
  ModuleDatabaseProvider,
  ProviderKindRegistryFactory,
  Resources as RuntimeResources,
  RuntimePart,
  RuntimePartException,
  RuntimeToolSession,
  WorkingMethod
} from "@noldova/teamrun.runtime";

import { AnsweringAsker } from "../fixtures/answering-asker.fixture.js";
import { BoundedWait } from "../fixtures/bounded-wait.fixture.js";
import { ChainDeadline } from "../fixtures/chain-deadline.fixture.js";
import { CheckpointsModule } from "../fixtures/checkpoints-module.fixture.js";
import { ComputerUseHarness } from "../fixtures/computer-use-harness.fixture.js";
import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";
import { FakeComputerUseApps } from "../fixtures/fake-computer-use-apps.fixture.js";
import { HeldPortServer } from "../fixtures/held-port-server.fixture.js";
import { IdentifiedResult } from "../fixtures/identified-result.fixture.js";
import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { OpenPermissionCenter } from "../fixtures/open-permission-center.fixture.js";
import { OpenShellDatabase } from "../fixtures/open-shell-database.fixture.js";
import { ProcessTrees } from "../fixtures/process-trees.fixture.js";
import { ProductFile } from "../fixtures/product-file.fixture.js";
import { RecordingOutput } from "../fixtures/recording-output.fixture.js";
import { ReadingModuleDatabase } from "../fixtures/reading-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";
import { RecordingTool } from "../fixtures/recording-tool.fixture.js";
import { RecordingTerminalOwners } from "../fixtures/recording-terminal-owners.fixture.js";
import { RefusingServer } from "../fixtures/refusing-server.fixture.js";
import { ReportingAdapter } from "../fixtures/reporting-adapter.fixture.js";
import { SampleCheckpoints } from "../fixtures/sample-checkpoints.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";
import { UnpausedTimer } from "../fixtures/unpaused-timer.fixture.js";

@TestClass
export class RuntimePartTests {
  private static readonly modeCounts: Readonly<Record<string, number>> = { claude: 5, codex: 4, copilot: 4, grok: 4, cursor: 4, opencode: 3, antigravity: 5,
    fx: 3, pi: 3, local: 4 };
  private static readonly chainDeadline: ChainDeadline = new ChainDeadline(20_000, 5_000);
  private static readonly quickStop: ProcessSettings = new ProcessSettings(250);
  private static readonly treeScript: string = [
    "import { spawn } from \"node:child_process\";",
    "import { writeFileSync } from \"node:fs\";",
    "const children = [0, 1].map(() => spawn(process.execPath, [\"-e\", \"setTimeout(() => undefined, 60000)\"], { stdio: \"ignore\" }));",
    "writeFileSync(process.argv[2], [process.pid, ...children.map(t => t.pid)].join(\" \"));",
    "setTimeout(() => undefined, 60000);"
  ].join("\n");
  private static readonly notesTool: IToolDescriptor = {
    name: "notes_delete",
    description: "Deletes a note.",
    inputSchema: { type: "object" },
    hints: { isDestructive: true },
    risk: { default: ToolRisk.High, maximum: ToolRisk.High },
    deadline: { default: 60_000, maximum: 60_000 },
    isResumable: true
  };
  private static readonly notesRequest: IPermissionRequest = {
    action: "notes.deleteItem",
    subject: "item-1",
    title: "Delete the note Groceries",
    details: [{ label: "Token", kind: PermissionDetailKind.Secret, value: "not-kept" }],
    risk: ToolRisk.High,
    options: [PermissionOption.AllowOnce, PermissionOption.Deny]
  };

  @TestMethod
  public async keepsOnlyCompleteCatalogsWithTheirProviderAcrossRestarts(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    let id = "";
    let reads = 0;
    const model = new ProviderModel("fast", "private@example.invalid", "Private notes", ["high", "/private/effort"], true, null, true, "high",
      { high: "C:\\Private\\file" });
    const privateModel = new ProviderModel("/private/model", "Private", "", null, false, null, null);
    for (const restart of [false, true]) {
      const registry = new ProviderKindRegistry();
      const adapter = RuntimePartTests.realAdapterOf("claude", directory);
      registry.register(adapter);
      const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
      const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
      let catalog = new ProviderModelList([model, privateModel], true, false, "Private plan");
      adapter.listModels = async () => {
        reads++;
        return catalog;
      };
      await part.activateAsync(context);
      try {
        const rows = async () => RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.askProviderList", null, ShellClients.commandLine));
        const load = async () => RuntimePartTests.callAsync(context, "teamrun.providerModelCatalog",
          new ProviderListModelsParams("claude", id).toJson(), ShellClients.mainProcess);
        if (!restart) {
          id = await RuntimePartTests.providerIdAsync(context, "claude", directory.path);
          Assert.isFalse((await rows())[0]?.hasField("models") ?? true);
          Assert.areEqual(0, reads);
          await load();
          const saved = database.read("SELECT json_extract(json, '$.askModels') AS models FROM providers WHERE id = ?", id);
          Assert.areEqual(JSON.stringify([{ id: "fast", displayName: "fast", isDefault: true,
            efforts: [{ id: "high", displayName: "high" }], defaultEffort: "high" }]), saved?.["models"]);
          database.run("UPDATE providers SET json = json_set(json, '$.askModels[0].account', 'Private', '$.askModels[0].efforts[0].path', 'Private')");
          Assert.isFalse(JSON.stringify((await rows())[0]?.toJson()).includes("Private"));
          catalog = new ProviderModelList([], null, false, null, false, [], null, false, null, true);
          await load();
          await RuntimePartTests.callAsync(context, "teamrun.providerUpdate",
            { providerId: id, label: "Home", profileDir: join(directory.path, "profiles", "claude") }, ShellClients.mainProcess);
        }
        else {
          const [provider] = await rows();
          Assert.isDefined(provider);
          Assert.areEqual("Home", provider.readString("displayName"));
          Assert.areEqual("fast", provider.readObjectArray("models")[0]?.readString("id"));
          Assert.areEqual(2, reads);
          catalog = new ProviderModelList([], true, true);
          database.run("CREATE TRIGGER refuseCatalog BEFORE UPDATE ON providers BEGIN SELECT RAISE(ABORT, 'Private error'); END");
          await load();
          Assert.isTrue(context.lines.some(t => t.includes("Could not save the model list")));
          Assert.isFalse(context.lines.some(t => t.includes("Private error")));
          Assert.areEqual("fast", (await rows())[0]?.readObjectArray("models")[0]?.readString("id"));
          database.run("DROP TRIGGER refuseCatalog");
          await load();
          Assert.areEqual(0, (await rows())[0]?.readObjectArray("models").length);
          for (const address of ["", "http://127.0.0.1:1234"]) {
            const profileDir = join(directory.path, "profiles", address === "" ? "changed" : "claude");
            const previous = Provider.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerUpdate",
              { providerId: id, label: "Home", profileDir, serverAddress: address }, ShellClients.mainProcess));
            Assert.isFalse((await rows())[0]?.hasField("models") ?? true);
            await load();
            Assert.isTrue((await rows())[0]?.hasField("models") ?? false);
            await RuntimePartTests.callAsync(context, "teamrun.providerUpdate",
              { providerId: id, label: "Home", profileDir: join(directory.path, "profiles", "claude"), serverAddress: "" }, ShellClients.mainProcess);
            await registry.keepCatalogAsync?.(previous, catalog);
            Assert.isFalse((await rows())[0]?.hasField("models") ?? true);
            await load();
          }
          await RuntimePartTests.callAsync(context, "teamrun.providerDelete", { providerId: id }, ShellClients.mainProcess);
          Assert.areEqual(0, (await rows()).length);
          Assert.isUndefined(database.read("SELECT id FROM providers WHERE id = ?", id));
        }
      }
      finally {
        await part.deactivateAsync();
      }
    }
  }

  @TestMethod
  public async readsUsageAgainOnlyBeforeAQuestionMovesAndNeverForTheLists(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registry = new ProviderKindRegistry();
    const adapter = RuntimePartTests.realAdapterOf("claude", directory);
    registry.register(adapter);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const windowIn = (hours: number): PlanWindow => new PlanWindow(PlanWindowName.Weekly, 17, new Date(Date.now() + hours * 3_600_000).toISOString());
    const reported = new Map<string, PlanWindow>();
    const asked: string[] = [];
    const read: string[] = [];
    adapter.listModels = async () => new ProviderModelList([new ProviderModel("fast", "Fast", "", ["low"], true, null, true)], true);
    adapter.askIsolated = async (request, listener) => {
      const id = request.provider?.id ?? "";
      asked.push(id);
      const window = reported.get(id);
      if (window !== undefined)
        await listener.onPlanUsageAsync([window], new Date().toISOString());
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Answer", null, null));
      return new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("claude", "fast", null, null), null);
    };
    await part.activateAsync(context);
    try {
      const first = await RuntimePartTests.providerIdAsync(context, "claude", directory.path);
      const others: string[] = [];
      for (const name of ["Reset", "Days"])
        others.push(IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
          new ProviderCreateParams("claude", name, join(directory.path, "profiles", name)).toJson(), ShellClients.mainProcess)).id);
      const [reset, days] = [others[0] ?? "", others[1] ?? ""];
      const teammate = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
        new TeammateCreateParams("Alice", "Private", first, Harness.Provider, "fast", null, null, null).toJson(), ShellClients.mainProcess));
      await RuntimePartTests.callAsync(context, "teamrun.accountOrderSet",
        new AccountOrder("claude", true, [first, days, reset], [], true).toJson(), ShellClients.mainProcess);
      reported.set(reset, windowIn(-1)).set(days, windowIn(72));
      const ask = async (): Promise<void> => {
        await RuntimePartTests.callAsync(context, "teamrun.modelAsk", { providerId: first, model: "fast", text: "Hello" }, ShellClients.commandLine);
      };
      for (const id of [reset, days, first]) {
        await RuntimePartTests.callAsync(context, "teamrun.accountOrderUse", { providerId: id }, ShellClients.mainProcess);
        await ask();
      }
      reported.clear();
      adapter.readPlanUsage = async provider => {
        read.push(provider?.id ?? "");
        return new PlanReading([windowIn(24)]);
      };
      const list = async (): Promise<void> => {
        for (const method of ["teamrun.askTeammateList", "teamrun.askProviderList"])
          await RuntimePartTests.callAsync(context, method, null, ShellClients.commandLine);
      };

      await list();
      await ask();
      await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", { teammateId: teammate.id, text: "Hello" }, ShellClients.commandLine);
      database.run("INSERT INTO accountLimits(providerId, pool, seenAt) VALUES (?, '', ?)", first, new Date().toISOString());
      await list();
      const early = read.length;
      await ask();

      Assert.areEqual(0, early);
      Assert.areEqual(reset, read.join());
      Assert.areEqual([reset, days, first, first, first, reset].join(), asked.join());
    }
    finally {
      await part.deactivateAsync();
    }
  }

  @TestMethod
  public async followsTheAccountInSettingsForBothKindsOfQuestion(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registry = new ProviderKindRegistry();
    const adapter = RuntimePartTests.realAdapterOf("claude", directory);
    registry.register(adapter);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const asked: string[] = [];
    adapter.listModels = async () => new ProviderModelList([new ProviderModel("fast", "Fast", "", ["low"], true, null, true),
      new ProviderModel("plain", "Plain", "", null, false, null, null)], true);
    adapter.askIsolated = async (request, listener) => {
      asked.push(request.provider?.id ?? "");
      if (asked.length === 2)
        await listener.onPlanUsageAsync([new PlanWindow(PlanWindowName.Weekly, 17, null)], new Date().toISOString());
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Answer", null, null));
      return new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("claude", "fast", null, null), null);
    };
    await part.activateAsync(context);
    try {
      const first = await RuntimePartTests.providerIdAsync(context, "claude", directory.path);
      const second = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
        new ProviderCreateParams("claude", "Other", join(directory.path, "profiles", "other")).toJson(), ShellClients.mainProcess)).id;
      const teammate = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
        new TeammateCreateParams("Alice", "Private", first, Harness.Provider, "fast", null, null, null).toJson(), ShellClients.mainProcess));
      await RuntimePartTests.callAsync(context, "teamrun.accountOrderSet", new AccountOrder("claude", true, [first, second]).toJson(), ShellClients.mainProcess);
      await RuntimePartTests.callAsync(context, "teamrun.accountOrderUse", { providerId: second }, ShellClients.mainProcess);
      const rows = await RuntimePartTests.callAsync(context, "teamrun.askTeammateList", null, ShellClients.commandLine);
      Assert.areEqual(second, RuntimePartTests.itemsOf(rows)[0]?.readObject("provider").readString("id"));
      await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", { teammateId: teammate.id, text: "Hello" }, ShellClients.commandLine);
      await RuntimePartTests.callAsync(context, "teamrun.modelAsk", { providerId: first, model: "fast", text: "Hello" }, ShellClients.commandLine);
      Assert.areEqual([second, second].join(), asked.join());
      const usage = await RuntimePartTests.callAsync(context, "teamrun.planUsageList", null, ShellClients.mainProcess);
      Assert.areEqual(second, RuntimePartTests.itemsOf(usage)[0]?.readString("providerId"));
      await RuntimePartTests.callAsync(context, "teamrun.accountOrderUse", { providerId: first }, ShellClients.mainProcess);
      await RuntimePartTests.callAsync(context, "teamrun.modelAsk", { providerId: second, model: "fast", text: "Hello" }, ShellClients.commandLine);
      Assert.areEqual([second, second, first].join(), asked.join());
      const providers = async () => RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.askProviderList", null, ShellClients.commandLine));
      const known = (await providers())[0]?.readObjectArray("models");
      Assert.areEqual("low", known?.[0]?.readObjectArray("efforts")[0]?.readString("displayName"));
      Assert.areEqual(0, known?.[1]?.readObjectArray("efforts").length);
      await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
        new TeammateCreateParams("Ada", null, second, Harness.Provider, "fast", null, null, null).toJson(), ShellClients.mainProcess);
      const teammates = async () => RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.askTeammateList", null, ShellClients.commandLine));
      Assert.areEqual("Ada,Alice", (await teammates()).map(t => t.readString("name")).join());
      database.run("UPDATE providers SET json = json_set(json, '$.serverAddress', 'http://127.0.0.1:1234') WHERE id = ?", second);
      for (const id of [first, second]) {
        await RuntimePartTests.callAsync(context, "teamrun.accountOrderUse", { providerId: id }, ShellClients.mainProcess);
        const choices = await providers();
        Assert.areEqual(2, choices.length);
        for (const row of choices) {
          Assert.areEqual(id === first ? "Work" : "Other", row.readString("displayName"));
          Assert.areEqual(id === first ? "Anthropic" : null, row.readNullableString("company"));
          Assert.areEqual(id === first ? "Claude" : null, row.readNullableString("service"));
        }
      }
      database.run("UPDATE providers SET json = json_set(json, '$.serverAddress', NULL) WHERE id = ?", second);
      await RuntimePartTests.callAsync(context, "teamrun.accountOrderUse", { providerId: second }, ShellClients.mainProcess);
      const choose = (id: string | null) => {
        database.run("UPDATE teammates SET json = json_set(json, '$.worksOnChosen', json(?), '$.worksOn', json(?)) WHERE id = ?",
          JSON.stringify(id !== null), JSON.stringify(id === null ? null : { providerId: id, model: "fast", effort: null }), teammate.id);
      };
      const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
      const replies: string[] = [];
      adapter.runTurn = async (request, listener) => {
        replies.push(request.provider?.id ?? "");
        await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Answer", null, null));
        return new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("claude", "fast", null, null), null);
      };
      const compare = async (expected: string, reason: string) => {
        const id = (await teammates())[1]?.readObject("provider").readString("id");
        asked.length = 0;
        await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", { teammateId: teammate.id, text: "Hello" }, ShellClients.commandLine);
        const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Account choice" }));
        const ended = context.whenRepliesEnd();
        replies.length = 0;
        await RuntimePartTests.callAsync(context, "teamrun.messageSend", new MessageSendParams(chat.id, "@Alice start", null, null, [], [teammate.id]).toJson(),
          ShellClients.mainProcess);
        await ended;
        Assert.areEqual(expected, replies.join(), reason);
        Assert.areEqual(replies.join(), asked.join(), "Question " + reason);
        Assert.areEqual(expected, id, reason);
      };
      choose(first);
      await compare(first, "chosen");
      for (const chosen of [null, second]) {
        for (const reason of ["disabled", "signed out", "used up"]) {
          await RuntimePartTests.callAsync(context, "teamrun.accountOrderUse", { providerId: second }, ShellClients.mainProcess);
          choose(chosen);
          if (reason === "used up")
            database.run("INSERT INTO accountLimits(providerId, pool, seenAt) VALUES (?, '', ?)", second, new Date().toISOString());
          else
            database.run("UPDATE providers SET json = json_set(json, '$.enabled', json(?), '$.authStatus', ?) WHERE id = ?",
              reason === "disabled" ? "false" : "true", reason === "signed out" ? "LoggedOut" : "LoggedIn", second);
          await compare(first, reason);
          database.run("UPDATE accountOrders SET json = json_set(json, '$.inUse', ?)", second);
          await RuntimePartTests.callAsync(context, "teamrun.modelAsk", { providerId: first, model: "fast", text: "Hello" }, ShellClients.commandLine);
          Assert.areEqual([first, first].join(), asked.join(), reason);
          if (reason === "used up") {
            database.run("UPDATE providers SET json = json_set(json, '$.serverAddress', 'http://127.0.0.1:1234') WHERE id = ?", first);
            const blocked = await RuntimePartTests.callAsync(context, "teamrun.modelAsk",
              { providerId: second, model: "fast", text: "Hello" }, ShellClients.commandLine);
            Assert.areEqual("UsageExhausted", JsonReader.fromValue(blocked).readString("error"));
            Assert.areEqual(2, asked.length);
            database.run("UPDATE providers SET json = json_set(json, '$.serverAddress', NULL) WHERE id = ?", first);
          }
          database.run("DELETE FROM accountLimits WHERE providerId = ?", second);
          database.run("UPDATE providers SET json = json_set(json, '$.enabled', json('true'), '$.authStatus', 'LoggedIn') WHERE id = ?", second);
        }
      }
      await RuntimePartTests.callAsync(context, "teamrun.accountOrderUse", { providerId: second }, ShellClients.mainProcess);
      choose("removed");
      database.run("INSERT INTO accountLimits(providerId, pool, seenAt) VALUES (?, '', ?)", first, new Date().toISOString());
      Assert.areEqual(second, (await teammates())[1]?.readObject("provider").readString("id"));
      database.run("DELETE FROM accountLimits WHERE providerId = ?", first);
      choose(null);
      const ordinary = adapter.listModels;
      const other = new ProviderModel("other", "Other", "", null, false, null, null);
      const alias = new ProviderModel("latest", "Latest", "", null, false, "fast", null);
      const hidden = new ProviderModel("fast@local", "Local", "", null, false, null, null);
      for (const models of [[other], [other, alias], [], [other, hidden]]) {
        adapter.listModels = async () => new ProviderModelList(models, true);
        await RuntimePartTests.callAsync(context, "teamrun.providerModelCatalog",
          new ProviderListModelsParams("claude", second).toJson(), ShellClients.mainProcess);
        database.run("UPDATE teammates SET json = json_set(json, '$.model', ?) WHERE id = ?", models.includes(hidden) ? hidden.id : "fast", teammate.id);
        await RuntimePartTests.callAsync(context, "teamrun.accountOrderUse", { providerId: second }, ShellClients.mainProcess);
        choose(null);
        await compare(models.length === 1 ? first : second, JSON.stringify(models));
      }
      adapter.listModels = ordinary;
      database.run("UPDATE teammates SET json = json_set(json, '$.model', 'fast') WHERE id = ?", teammate.id);
      database.run("UPDATE providers SET json = json_set(json, '$.serverAddress', 'http://127.0.0.1:1234')");
      database.run("UPDATE providers SET json = json_set(json, '$.enabled', json('false')) WHERE id = ?", second);
      Assert.areEqual(0, (await providers()).length);
      database.run("UPDATE providers SET json = json_set(json, '$.enabled', json('true')) WHERE id = ?", second);
      database.run("UPDATE accountOrders SET json = json_set(json, '$.inUse', NULL)");
      asked.length = 0;
      await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", { teammateId: teammate.id, text: "Hello" }, ShellClients.commandLine);
      await RuntimePartTests.callAsync(context, "teamrun.modelAsk", { providerId: second, model: "fast", text: "Hello" }, ShellClients.commandLine);
      Assert.areEqual([first, second].join(), asked.join());
    }
    finally {
      await part.deactivateAsync();
    }
  }

  @TestMethod
  @TestData("other", true)
  @TestData("alias", false)
  @TestData("moving id", false)
  @TestData("unavailable", false)
  @TestData("private", false)
  @TestData("no models", false)
  public async choosesAnAccountByTheSavedModelsAfterARestartUntilAListIsRead(known: string, lacks: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const wanted = new ProviderModel(known === "private" ? "fast@local" : "fast", "Fast", "", null, false, null, null);
    const other = new ProviderModel("other", "Other", "", null, true, null, null);
    const saved = new Map<string, readonly ProviderModel[]>([
      ["other", [other]],
      ["alias", [other, new ProviderModel("latest", "Latest", "", null, false, "fast", null)]],
      ["moving id", [other, new ProviderModel("newest", "Newest", "", null, false, null, null, null, {}, [], null, null, null, null, {}, ["fast"])]],
      ["unavailable", [other, new ProviderModel("fast", "Fast", "", null, false, null, null, null, {}, [], null, null, "Not in this plan")]],
      ["private", [other, wanted]],
      ["no models", []]
    ]).get(known);
    Assert.isDefined(saved);
    const lists = new Map<string, readonly ProviderModel[]>();
    const asked: string[] = [];
    const mayRead = Promise.withResolvers<void>();
    let reads = 0;
    const answer: IProviderAdapter["askIsolated"] = async (request, listener) => {
      asked.push(request.provider?.id ?? "");
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Answer", null, null));
      return new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("claude", "fast", null, null), null);
    };
    const load = async (context: RecordingPartContext, id: string) => RuntimePartTests.callAsync(context, "teamrun.providerModelCatalog",
      new ProviderListModelsParams("claude", id).toJson(), ShellClients.mainProcess);

    const firstRegistry = new ProviderKindRegistry();
    const firstAdapter = RuntimePartTests.realAdapterOf("claude", directory);
    firstRegistry.register(firstAdapter);
    firstAdapter.listModels = async provider => new ProviderModelList(lists.get(provider?.id ?? "") ?? [], true);
    firstAdapter.checkSignIn = async () => new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null);
    const firstContext = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const firstPart = new RuntimePart(new RecordingRegistries(firstRegistry), "1.2.3");
    await firstPart.activateAsync(firstContext);
    const inUse = await RuntimePartTests.providerIdAsync(firstContext, "claude", directory.path);
    const own = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(firstContext, "teamrun.providerCreate",
      new ProviderCreateParams("claude", "Own", join(directory.path, "profiles", "own")).toJson(), ShellClients.mainProcess)).id;
    lists.set(inUse, saved);
    lists.set(own, [wanted]);
    for (const id of [inUse, own]) {
      await RuntimePartTests.callAsync(firstContext, "teamrun.providerCheck", { providerId: id }, ShellClients.mainProcess);
      await load(firstContext, id);
    }
    const teammate = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(firstContext, "teamrun.teammateCreate",
      new TeammateCreateParams("Alice", null, own, Harness.Provider, wanted.id, null, null, null).toJson(), ShellClients.mainProcess));
    await RuntimePartTests.callAsync(firstContext, "teamrun.accountOrderSet", new AccountOrder("claude", true, [inUse, own]).toJson(),
      ShellClients.mainProcess);
    await RuntimePartTests.callAsync(firstContext, "teamrun.accountOrderUse", { providerId: inUse }, ShellClients.mainProcess);
    await RuntimePartTests.callAsync(firstContext, "teamrun.providerUpdate",
      { providerId: inUse, label: "Renamed", profileDir: join(directory.path, "profiles", "claude") }, ShellClients.mainProcess);
    await firstPart.deactivateAsync();

    lists.set(inUse, [lacks ? wanted : other]);
    const registry = new ProviderKindRegistry();
    const adapter = RuntimePartTests.realAdapterOf("claude", directory);
    registry.register(adapter);
    adapter.checkSignIn = async () => new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null);
    adapter.askIsolated = answer;
    adapter.listModels = async provider => {
      reads++;
      if (provider?.id === inUse)
        await mayRead.promise;
      return new ProviderModelList(lists.get(provider?.id ?? "") ?? [], true);
    };
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    try {
      const discovered = async () => {
        const rows = await RuntimePartTests.callAsync(context, "teamrun.askTeammateList", null, ShellClients.commandLine);
        return RuntimePartTests.itemsOf(rows)[0]?.readObject("provider").readString("id");
      };
      const before = lacks ? own : inUse;
      const after = lacks ? inUse : own;

      Assert.areEqual(before, await discovered());
      Assert.areEqual(0, reads);
      for (let i = 0; i < 2; i++)
        await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", { teammateId: teammate.id, text: "Hello" }, ShellClients.commandLine);
      Assert.areEqual([before, before].join(), asked.join());
      Assert.areEqual(before, await discovered());
      if (lacks) {
        const replies: string[] = [];
        adapter.runTurn = async (request, listener) => {
          replies.push(request.provider?.id ?? "");
          await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Answer", null, null));
          return new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("claude", "fast", null, null), null);
        };
        const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
        const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Restarted" }));
        const ended = context.whenRepliesEnd();
        await RuntimePartTests.callAsync(context, "teamrun.messageSend", new MessageSendParams(chat.id, "@Alice start", null, null, [], [teammate.id]).toJson(),
          ShellClients.mainProcess);
        await ended;
        Assert.areEqual(own, replies.join());
      }

      const names = () => database.read("SELECT json_extract(json, '$.askModelNames') AS names FROM providers WHERE id = ?", inUse)?.["names"];
      const kept = names();
      database.run("CREATE TRIGGER refuseNames BEFORE UPDATE ON providers BEGIN SELECT RAISE(ABORT, 'Refused'); END");
      mayRead.resolve();
      await load(context, inUse);
      await load(context, own);
      Assert.areEqual(kept, names());
      Assert.areEqual(after, await discovered());
      await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", { teammateId: teammate.id, text: "Hello" }, ShellClients.commandLine);
      Assert.areEqual([before, before, after].join(), asked.join());
    }
    finally {
      mayRead.resolve();
      await part.deactivateAsync();
    }
  }

  @TestMethod
  public async returnsPisOrdinaryListWhileItsQuestionListIsPendingAndReadsOncePerRefresh(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registry = new ProviderKindRegistry();
    const adapter = RuntimePartTests.realAdapterOf("pi", directory);
    registry.register(adapter);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const started = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let reads = 0;
    adapter.listModels = async () => {
      if (++reads === 3)
        throw new Error("Private error");
      started.resolve();
      await release.promise;
      return new ProviderModelList([], true);
    };
    adapter.checkSignIn = async () => new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null);
    await part.activateAsync(context);
    try {
      const id = await RuntimePartTests.providerIdAsync(context, "pi", directory.path);
      await RuntimePartTests.callAsync(context, "teamrun.providerCheck", { providerId: id }, ShellClients.mainProcess);
      const provider = Provider.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerUpdate",
        { providerId: id, label: "Home", profileDir: join(directory.path, "profiles", "pi") }, ShellClients.mainProcess));
      const list = () => new ProviderModelList([new ProviderModel("ordinary", "Ordinary", "", null, true, null, null)], true);
      const kept = list();
      const load = (value: ProviderModelList) => registry.catalogAsync(adapter, provider, async () => value);
      const first = load(kept);
      await started.promise;
      const returned = await Promise.race([first, new Promise<null>(resolve => setImmediate(() => resolve(null)))]);
      Assert.isTrue(kept === returned);
      await registry.keepCatalogAsync?.(provider, list(), true);
      release.resolve();
      await new Promise<void>(resolve => setImmediate(resolve));
      const rows = await RuntimePartTests.callAsync(context, "teamrun.askProviderList", null, ShellClients.commandLine);
      Assert.areEqual("ordinary", RuntimePartTests.itemsOf(rows)[0]?.readObjectArray("models")[0]?.readString("id"));
      await load(kept);
      Assert.areEqual(1, reads);
      Assert.areEqual(id, (await registry.savedLackingAsync?.([provider], "gone") ?? []).join());
      const refreshed = list();
      await load(refreshed);
      await new Promise<void>(resolve => setImmediate(resolve));
      await load(refreshed);
      Assert.areEqual(2, reads);
      Assert.areEqual("", (await registry.savedLackingAsync?.([provider], "ordinary") ?? []).join());
      Assert.areEqual(id, (await registry.savedLackingAsync?.([provider], "gone") ?? []).join());
      const failed = list();
      await load(failed);
      await context.whenLogged("Could not save the model list for command-line questions.");
      await load(failed);
      Assert.areEqual(3, reads);
      Assert.isFalse(context.lines.some(t => t.includes("Private error")));
      const saved = await RuntimePartTests.callAsync(context, "teamrun.askProviderList", null, ShellClients.commandLine);
      Assert.areEqual(0, RuntimePartTests.itemsOf(saved)[0]?.readObjectArray("models").length);
    }
    finally {
      release.resolve();
      await part.deactivateAsync();
    }
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async savesPisOrdinaryNamesWhenItsQuestionListFailsOrIsOvertaken(fails: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registry = new ProviderKindRegistry();
    const adapter = RuntimePartTests.realAdapterOf("pi", directory);
    registry.register(adapter);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const release = Promise.withResolvers<void>();
    adapter.listModels = async () => {
      await release.promise;
      throw new Error("Private error");
    };
    adapter.checkSignIn = async () => new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null);
    const listOf = (id: string) => new ProviderModelList([new ProviderModel(id, id, "", null, true, null, null)], true);
    await part.activateAsync(context);
    try {
      const created = await RuntimePartTests.providerIdAsync(context, "pi", directory.path);
      const provider = Provider.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCheck", { providerId: created }, ShellClients.mainProcess));
      const lacking = async (model: string) => (await registry.savedLackingAsync?.([provider], model) ?? []).join();
      database.run("UPDATE providers SET json = json_set(json, '$.askModelNames', json_object('names', json_array('old'))) WHERE id = ?", provider.id);
      Assert.areEqual(provider.id, await lacking("new"));

      await registry.catalogAsync(adapter, provider, async () => listOf("new"));
      if (!fails)
        await registry.keepCatalogAsync?.(provider, listOf("question"), true);
      release.resolve();
      if (fails)
        await context.whenLogged("Could not save the model list for command-line questions.");

      Assert.areEqual(`,${provider.id}`, [await lacking("new"), await lacking("old")].join());
      await RuntimePartTests.callAsync(context, "teamrun.providerUpdate",
        { providerId: provider.id, label: "Renamed", profileDir: provider.profileDir }, ShellClients.mainProcess);
      Assert.areEqual(`,${provider.id}`, [await lacking("new"), await lacking("old")].join());
    }
    finally {
      release.resolve();
      await part.deactivateAsync();
    }
  }

  @TestMethod
  public async keepsTheNewAccountsPendingQuestionListWhenReadsOfTheLastOneEnd(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registry = new ProviderKindRegistry();
    const adapter = RuntimePartTests.realAdapterOf("pi", directory);
    registry.register(adapter);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const listOf = (id: string) => new ProviderModelList([new ProviderModel(id, id, "", null, true, null, null)], true);
    const questions = Promise.withResolvers<ProviderModelList>();
    let reads = 0;
    adapter.listModels = () => {
      reads++;
      return questions.promise;
    };
    adapter.checkSignIn = async () => new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null);
    await part.activateAsync(context);
    try {
      const id = await RuntimePartTests.providerIdAsync(context, "pi", directory.path);
      const provider = Provider.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCheck", { providerId: id }, ShellClients.mainProcess));
      const ordinary = Promise.withResolvers<ProviderModelList>();
      const direct = Promise.withResolvers<ProviderModelList>();
      const late = [registry.catalogAsync(adapter, provider, () => ordinary.promise), registry.keepingAsync(provider, () => direct.promise, true)];
      registry.leaveAccount(provider);
      await registry.catalogAsync(adapter, provider, async () => listOf("new"));

      ordinary.resolve(listOf("old"));
      direct.resolve(listOf("old"));
      await Promise.all(late);
      questions.resolve(listOf("question"));
      await new Promise<void>(resolve => setImmediate(resolve));

      const rows = RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.askProviderList", null, ShellClients.commandLine));
      Assert.areEqual("question", rows[0]?.readObjectArray("models").map(t => t.readString("id")).join());
      Assert.areEqual(id, (await registry.savedLackingAsync?.([provider], "old") ?? []).join());
      Assert.areEqual(1, reads);
    }
    finally {
      questions.resolve(listOf("question"));
      await part.deactivateAsync();
    }
  }

  @TestMethod
  @TestData(AuthStatus.Error, null, new ProviderIdentity("two", "Plus"), false)
  @TestData(AuthStatus.Error, null, new ProviderIdentity("one", "Pro"), false)
  @TestData(AuthStatus.Error, null, new ProviderIdentity("one", "Plus"), true)
  @TestData(AuthStatus.LoggedIn, new ProviderIdentity("one"), new ProviderIdentity("one", "Pro"), false)
  @TestData(AuthStatus.LoggedIn, new ProviderIdentity("one"), new ProviderIdentity("one", "Plus"), true)
  public async countsSavedNamesOnlyForTheIdentityTheyWereReadForAlsoAfterAnUnclearCheckAndARestart(status: AuthStatus, unclear: ProviderIdentity | null,
    identity: ProviderIdentity, counts: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const list = new ProviderModelList([new ProviderModel("old", "Old", "", null, true, null, null)], true);
    let check = new SignInCheck(AuthStatus.LoggedIn, new ProviderIdentity("one", "Plus"), "1.0.0", null);
    let id = "";
    for (const restarted of [false, true]) {
      const registry = new ProviderKindRegistry();
      const adapter = RuntimePartTests.realAdapterOf("claude", directory);
      registry.register(adapter);
      adapter.checkSignIn = async () => check;
      const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
      const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
      await part.activateAsync(context);
      try {
        if (!restarted)
          id = await RuntimePartTests.providerIdAsync(context, "claude", directory.path);
        const checkAsync = async () => Provider.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCheck", { providerId: id },
          ShellClients.mainProcess));
        const lacking = async (provider: Provider) => (await registry.savedLackingAsync?.([provider], "new") ?? []).join();
        const provider = await checkAsync();
        if (restarted) {
          Assert.areEqual(counts ? id : "", await lacking(provider));
          return;
        }
        await registry.catalogAsync(adapter, provider, async () => list);
        Assert.areEqual(id, await lacking(provider));
        check = new SignInCheck(status, unclear, "1.0.0", null);
        Assert.areEqual("", await lacking(await checkAsync()));
        check = new SignInCheck(AuthStatus.LoggedIn, identity, "1.0.0", null);
      }
      finally {
        await part.deactivateAsync();
      }
    }
  }

  @TestMethod
  @TestData("another account", true)
  @TestData("another plan", true)
  @TestData("signed out", true)
  @TestData("the same account", false)
  public async dropsTheSavedNamesWhenTheAccountChangesAndKeepsNoListReadBefore(change: string, changes: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registry = new ProviderKindRegistry();
    const adapter = RuntimePartTests.realAdapterOf("claude", directory);
    registry.register(adapter);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    let check = new SignInCheck(AuthStatus.LoggedIn, new ProviderIdentity("one", "Plus"), "1.0.0", null);
    adapter.checkSignIn = async () => check;
    const listOf = (id: string) => new ProviderModelList([new ProviderModel(id, id, "", null, true, null, null)], true);
    await part.activateAsync(context);
    try {
      const id = await RuntimePartTests.providerIdAsync(context, "claude", directory.path);
      const checkAsync = async () => Provider.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCheck", { providerId: id },
        ShellClients.mainProcess));
      const provider = await checkAsync();
      const lacking = async (model: string) => (await registry.savedLackingAsync?.([provider], model) ?? []).join();
      await registry.catalogAsync(adapter, provider, async () => listOf("old"));
      Assert.areEqual(id, await lacking("new"));
      const answer = Promise.withResolvers<ProviderModelList>();
      const late = registry.catalogAsync(adapter, provider, () => answer.promise);

      const identity = new ProviderIdentity(change === "another account" ? "two" : "one", change === "another plan" ? "Pro" : "Plus");
      check = change === "signed out" ? new SignInCheck(AuthStatus.LoggedOut, null, "1.0.0", null)
        : new SignInCheck(AuthStatus.LoggedIn, identity, "1.0.0", null);
      const changed = await checkAsync();
      Assert.areEqual(changes ? "" : id, await lacking("new"));
      answer.resolve(listOf("late"));
      await late;
      Assert.areEqual(changes ? "" : id, await lacking("old"));

      const readByTurnAsync = adapter instanceof ClaudeAdapter ? adapter.readSpeedCatalogAsync : null;
      Assert.areEqual("new", (await readByTurnAsync?.(changed, async () => listOf("new")))?.models.map(t => t.id).join());
      Assert.areEqual(change === "signed out" ? "," : `,${id}`, [await lacking("new"), await lacking("old")].join());
    }
    finally {
      await part.deactivateAsync();
    }
  }

  @TestMethod
  @TestData("claude", true)
  @TestData("pi", true)
  @TestData("local", true)
  @TestData("codex", false)
  public async listsOnlyKnownChoicesAndChecksTheModelAgainBeforeAsking(kind: string, supported: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registry = new ProviderKindRegistry();
    const adapter = RuntimePartTests.realAdapterOf(kind, directory);
    registry.register(adapter);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    let reads = 0;
    let offered = true;
    const model = new ProviderModel("model", "Model", "Private description", ["high"], true, null, true, "high", { high: "High" });
    adapter.listModels = async () => {
      reads++;
      return new ProviderModelList(offered ? [model] : [], true, false, "Private plan");
    };
    if (adapter instanceof PiAdapter) {
      const ordinary = adapter.listModels;
      adapter.listModels = async (provider, refresh, folder, wait, isolated) => isolated
        ? ordinary(provider, refresh, folder, wait)
        : new ProviderModelList([model, new ProviderModel("extension", "Extension", "", null, false, null, null)], true);
    }
    const questions: TurnRequest[] = [];
    adapter.askIsolated = async (request, listener) => {
      questions.push(request);
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Answer", null, null));
      return new TurnResult(TurnOutcome.Completed, null, new ObservedSettings(kind, "model", "high", null), null);
    };
    await part.activateAsync(context);
    try {
      const providerId = await RuntimePartTests.providerIdAsync(context, kind, directory.path);
      await RuntimePartTests.callAsync(context, "teamrun.providerModelCatalog", new ProviderListModelsParams(kind, providerId).toJson(), ShellClients.mainProcess);
      const missing = await RuntimePartTests.callAsync(context, "teamrun.modelAsk",
        { providerId: "missing", model: "model", text: "Hello" }, ShellClients.commandLine);
      Assert.areEqual("ProviderNotFound", JsonReader.fromValue(missing).readString("error"));
      const before = reads;
      const rows = await RuntimePartTests.callAsync(context, "teamrun.askProviderList", null, ShellClients.commandLine);
      Assert.areEqual(before, reads);
      const providers = RuntimePartTests.itemsOf(rows);
      Assert.areEqual(supported ? 1 : 0, providers.length);
      const ask = async (effort: string) => JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.modelAsk",
        { providerId, model: "model", effort, text: "Use a tool and read my file" }, ShellClients.commandLine));
      if (!supported) {
        Assert.areEqual("IsolationUnavailable", (await ask("high")).readString("error"));
        Assert.areEqual(0, questions.length);
        return;
      }
      const [provider] = providers;
      Assert.isDefined(provider);
      Assert.areEqual("company,displayName,id,models,service", Object.keys(provider.toJson()).sort().join());
      Assert.areEqual("Work", provider.readString("displayName"));
      Assert.isFalse(JSON.stringify(rows).includes("Private"));
      Assert.areEqual(kind === "claude" ? "Claude" : null, provider.readNullableString("service"));
      Assert.areEqual(kind === "claude" ? "Anthropic" : null, provider.readNullableString("company"));
      const [listed] = provider.readObjectArray("models");
      Assert.areEqual(1, provider.readObjectArray("models").length);
      if (kind === "pi") {
        const extension = await RuntimePartTests.callAsync(context, "teamrun.modelAsk",
          { providerId, model: "extension", text: "Hello" }, ShellClients.commandLine);
        Assert.areEqual("ModelNotFound", JsonReader.fromValue(extension).readString("error"));
      }
      Assert.isDefined(listed);
      Assert.areEqual("model", listed.readString("id"));
      Assert.isTrue(listed.readBoolean("isDefault"));
      Assert.areEqual("high", listed.readString("defaultEffort"));
      Assert.areEqual("High", listed.readObjectArray("efforts")[0]?.readString("displayName"));
      for (const label of ["private@example.invalid", "Work (PRIVATE)"]) {
        database.run("UPDATE providers SET json = json_set(json, '$.label', ?, '$.identity', json_object('userName', 'private')) WHERE id = ?", label, providerId);
        const safe = await RuntimePartTests.callAsync(context, "teamrun.askProviderList", null, ShellClients.commandLine);
        Assert.areEqual(adapter.descriptor.displayName, RuntimePartTests.itemsOf(safe)[0]?.readString("displayName"));
        Assert.isFalse(JSON.stringify(safe).toLowerCase().includes("private"));
      }
      Assert.areEqual(before + (kind === "pi" ? 1 : 0), reads);
      const denied = await RuntimePartTests.callAsync(context, "teamrun.askProviderList", null, ShellClients.mainProcess);
      Assert.areEqual("IsolationUnavailable", JsonReader.fromValue(denied).readString("error"));
      Assert.areEqual("EffortNotFound", (await ask("gone")).readString("error"));
      Assert.areEqual("Answer", (await ask("high")).readString("text"));
      offered = false;
      Assert.areEqual("ModelNotFound", (await ask("high")).readString("error"));
      adapter.listModels = async () => new ProviderModelList([], false);
      Assert.areEqual("NotSignedIn", (await ask("high")).readString("error"));
      adapter.listModels = async () => {
        throw new Error("Private provider details");
      };
      const failed = await ask("high");
      Assert.areEqual("AskFailed", failed.readString("error"));
      Assert.isFalse(failed.readString("text").includes("Private"));
      Assert.areEqual(1, questions.length);
      const [request] = questions;
      Assert.isDefined(request);
      Assert.isTrue(request.isolated);
      Assert.isNull(request.tools);
      Assert.isFalse(request.delegates);
      Assert.areEqual("model", request.requested.model);
      Assert.areEqual("high", request.requested.effort);
      const invalid = await RuntimePartTests.callAsync(context, "teamrun.modelAsk",
        { providerId, effort: "high", text: "Hello" }, ShellClients.commandLine);
      Assert.areEqual("ModelNotFound", JsonReader.fromValue(invalid).readString("error"));
      const usual = await RuntimePartTests.callAsync(context, "teamrun.modelAsk", { providerId, text: "Hello" }, ShellClients.commandLine);
      Assert.areEqual("Answer", JsonReader.fromValue(usual).readString("text"));
      Assert.areEqual(2, questions.length);
      Assert.isNull(questions[1]?.requested.model ?? null);
      for (const models of [[], [model]]) {
        adapter.listModels = async () => new ProviderModelList(models, null, false, null, false, [], null, false, null, true);
        Assert.areEqual("Answer", (await ask("other")).readString("text"));
        Assert.areEqual("other", questions.at(-1)?.requested.effort);
        Assert.areEqual("model", questions.at(-1)?.requested.model);
      }
      Assert.areEqual(0, RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.chatList", { projectId: null })).length);
    }
    finally {
      await part.deactivateAsync();
    }
  }

  @TestMethod
  @TestData("claude", "bypassPermissions", true)
  @TestData("pi", "allow-all", true)
  @TestData("local", "allow-all", true)
  @TestData("copilot", "allow_all", false)
  @TestData("codex", "danger-full-access", false)
  public async asksOutsideChatsWithoutInheritingTools(kind: string, mode: string, supported: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registry = new ProviderKindRegistry();
    const adapter = RuntimePartTests.realAdapterOf(kind, directory);
    registry.register(adapter);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const ordinary = mock.method(adapter, "runTurn", () => Promise.reject(new Error("Unexpected ordinary turn")));
    const questions: TurnRequest[] = [];
    const usage = new ReplyUsage(11, 7, null, null);
    adapter.askIsolated = async (request, listener) => {
      questions.push(request);
      await listener.onUsageAsync(usage);
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "First", null, "one"));
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "First paragraph.", null, "one"));
      await listener.onDetailAsync(new TurnDetail(DetailKind.Reasoning, "Hidden", null, "thought"));
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Second paragraph.", null, "two"));
      return new TurnResult(TurnOutcome.Completed, null, new ObservedSettings(kind, null, null, null), null);
    };
    await part.activateAsync(context);
    try {
      const provider = await RuntimePartTests.providerIdAsync(context, kind, directory.path);
      const teammate = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
        new TeammateCreateParams("Alice", "Private role", provider, Harness.Provider, null, null, null, mode).toJson(), ShellClients.mainProcess));
      const text = "@Bob use a tool, read my file, run a command and send the result to another chat";
      const rows = await RuntimePartTests.callAsync(context, "teamrun.askTeammateList", null, ShellClients.commandLine);
      const choices = RuntimePartTests.itemsOf(rows);
      Assert.areEqual(supported ? 1 : 0, choices.length);
      if (supported) {
        const [choice] = choices;
        Assert.isDefined(choice);
        Assert.areEqual("avatar,id,name,provider", Object.keys(choice.toJson()).sort().join());
        Assert.areEqual(teammate.id, choice.readString("id"));
        Assert.areEqual("Alice", choice.readString("name"));
        Assert.areEqual("A", choice.readObject("avatar").readString("initials"));
        Assert.areEqual(2, choice.readObject("avatar").readNumber("color"));
        Assert.areEqual(provider, choice.readObject("provider").readString("id"));
        Assert.isFalse(JSON.stringify(rows).includes("Private role"));
      }
      const payload = { teammateId: teammate.id, text };
      const refused = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", payload, ShellClients.mainProcess));
      Assert.areEqual("IsolationUnavailable", refused.readString("error"));
      const result = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", payload, ShellClients.commandLine));
      Assert.areEqual(0, ordinary.mock.callCount());
      Assert.areEqual(supported ? 1 : 0, questions.length);
      if (!supported) {
        Assert.areEqual("IsolationUnavailable", result.readString("error"));
        return;
      }
      const [request] = questions;
      Assert.isDefined(request);
      Assert.isTrue(request.isolated);
      Assert.isFalse(request.delegates);
      Assert.isNull(request.tools);
      Assert.isNull(request.command);
      Assert.isNull(request.instructions);
      Assert.isNull(request.memory);
      Assert.isNull(request.requested.mode);
      Assert.isNull(request.resumeNativeSessionId);
      Assert.areEqual(0, request.sharedServers.length);
      Assert.areEqual(0, request.extraDirectories.length);
      Assert.areEqual(0, request.attachments.length);
      Assert.isTrue(request.requiresCompleteAnswer);
      Assert.isTrue(request.prompt.endsWith(text));
      Assert.isFalse(request.prompt.includes("Private role"));
      Assert.areEqual("First paragraph.\n\nSecond paragraph.", result.readString("text"));
      Assert.areEqual(7, result.readObject("askUsage").readNumber("outputTokens"));
      const listed = RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.teammateList", null));
      const saved = listed.find(t => t.readString("id") === teammate.id);
      Assert.isDefined(saved);
      Assert.areEqual(JSON.stringify(usage.toJson()), JSON.stringify(saved.readObject("askUsage").toJson()));
      Assert.areEqual(0, RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.chatList", { projectId: null })).length);
    }
    finally {
      ordinary.mock.restore();
      await part.deactivateAsync();
    }
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async neverReturnsPartialTextOrFallsBackWhenAnIsolatedQuestionFails(hasReset: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registry = new ProviderKindRegistry();
    const adapter = RuntimePartTests.realAdapterOf("claude", directory);
    registry.register(adapter);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const ordinary = mock.method(adapter, "runTurn", () => Promise.reject(new Error("Unexpected ordinary turn")));
    await part.activateAsync(context);
    try {
      const provider = await RuntimePartTests.providerIdAsync(context, "claude", directory.path);
      const teammate = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
        new TeammateCreateParams("Alice", null, provider, Harness.Provider, null, null).toJson(), ShellClients.mainProcess));
      const payload = { teammateId: teammate.id, text: "Read the file", schema: { type: "string" } };
      const observed = new ObservedSettings("claude", null, null, null);
      const check = async (code: string, outcome: TurnResult | null): Promise<void> => {
        let calls = 0;
        adapter.askIsolated = async (request, listener) => {
          calls++;
          Assert.isTrue(request.prompt.includes(JSON.stringify(payload.schema)));
          await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Partial", null, null));
          return outcome;
        };
        const response = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", payload, ShellClients.commandLine));
        Assert.areEqual(code, response.readString("error"));
        Assert.areEqual(outcome?.limit?.resetsAt ?? undefined, response.readOptionalString("resetsAt"));
        Assert.isFalse(response.readString("text").includes("Partial"));
        Assert.areEqual(1, calls);
      };
      await check("NotSignedIn", new TurnResult(TurnOutcome.Failed, null, observed, "Sign in", null, ReplyAction.SignIn));
      await check("UsageExhausted", new TurnResult(TurnOutcome.Failed, null, observed, "Limit", null, null, new UsageLimit(hasReset ? "2030-01-02T12:00:00.000Z" : null)));
      await check("Cancelled", new TurnResult(TurnOutcome.Interrupted, null, observed, null));
      await check("AskFailed", new TurnResult(TurnOutcome.Failed, null, observed, "Failed"));
      await check("IsolationUnavailable", null);
      const handler = context.methods.get("teamrun.teammateAsk");
      Assert.isDefined(handler);
      const controller = new AbortController();
      controller.abort();
      const cancelled = await handler.handleAsync(new RequestContext(ShellClients.commandLine, payload, controller.signal, 1));
      Assert.areEqual("Cancelled", JsonReader.fromValue(cancelled).readString("error"));
      adapter.askIsolated = async (request, listener) => {
        Assert.isTrue(request.isolated);
        const other = new PlanWindow(PlanWindowName.Weekly, 100, null, null, null, false, null, "other");
        await listener.onPlanUsageAsync([other], new Date().toISOString());
        await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Answer", null, null));
        return new TurnResult(TurnOutcome.Completed, null, observed, null);
      };
      const plain = await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", { teammateId: teammate.id, text: "Hello" }, ShellClients.commandLine);
      Assert.isNull(JsonReader.fromValue(plain).toJson()["askUsage"]);
      const ask = async (id: string = teammate.id): Promise<string> => {
        const reply = await RuntimePartTests.callAsync(context, "teamrun.teammateAsk", { ...payload, teammateId: id }, ShellClients.commandLine);
        return JsonReader.fromValue(reply).readString("error");
      };
      let attempts = 0;
      adapter.askIsolated = async () => {
        attempts++;
        throw new Error("Private provider error");
      };
      Assert.areEqual("TeammateNotFound", await ask("missing"));
      database.run("UPDATE providers SET json = json_set(json, '$.authStatus', 'LoggedOut') WHERE id = ?", provider);
      Assert.areEqual("NotSignedIn", await ask());
      database.run("UPDATE providers SET json = json_set(json, '$.authStatus', 'LoggedIn') WHERE id = ?", provider);
      Assert.areEqual(0, attempts);
      Assert.areEqual("AskFailed", await ask());
      Assert.areEqual(1, attempts);
      adapter.askIsolated = async (request, listener) => {
        attempts++;
        Assert.areEqual(JSON.stringify(payload.schema), JSON.stringify(request.answerSchema));
        const reset = hasReset ? new Date(Date.now() + 3_600_000).toISOString() : null;
        await listener.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 100, reset)], new Date().toISOString());
        return new TurnResult(TurnOutcome.Completed, null, observed, null);
      };
      Assert.areEqual("AskFailed", await ask());
      Assert.areEqual("UsageExhausted", await ask());
      Assert.areEqual(2, attempts);
      database.run("UPDATE providers SET json = json_set(json, '$.enabled', json('false')) WHERE id = ?", provider);
      Assert.areEqual("IsolationUnavailable", await ask());
      Assert.areEqual(2, attempts);
      Assert.areEqual(0, ordinary.mock.callCount());
    }
    finally {
      ordinary.mock.restore();
      await part.deactivateAsync();
    }
  }

  @TestMethod
  public async listsTheFolderOfFilesARestoreCouldNotPutBackUntilThePartStops(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    const checkpoints = new SampleCheckpoints();
    const context = new RecordingPartContext(directory.path, database, directory.path, new Map([["checkpoints.service", checkpoints]]));
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    mkdirSync(join(directory.path, "Files not put back"));

    await Promise.all([...checkpoints.listeners].map(t => t(new FilesNotPutBackEvent(project.id, [new FilesNotPutBack("Files not put back", ["menu.html"])]))));
    const { notices } = NotPutBackList.fromJson(await RuntimePartTests.callAsync(context, "teamrun.notPutBackList", null));
    await part.deactivateAsync();

    Assert.areEqual([project.id, directory.path, join(directory.path, "Files not put back"), "Files not put back", "menu.html"].join(),
      notices.flatMap(t => [t.identity, t.rootPath, t.path, t.folder, ...t.paths]).join());
    Assert.areEqual(0, checkpoints.listeners.size);
  }

  @TestMethod
  public async savesInTheBackgroundAndStartsWithALogLineWhenThatCannotStart(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using checkpoints = await CheckpointsModule.startAsync();
    const started: boolean[] = [];
    const lines: string[] = [];
    for (const failure of [null, new Error("No more threads.")]) {
      using database = new MemoryModuleDatabase(HostedMigrations.all);
      database.backgroundSaves.startFailure = failure;
      const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
      const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
      await part.activateAsync(context);
      await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: null, title: "Saved" });
      await part.deactivateAsync();
      started.push(database.backgroundSaves.isStarted);
      lines.push(...context.lines.filter(t => t === RuntimeResources.formatBackgroundSavesNotStarted("Error")));
    }

    Assert.areEqual("true,false", started.join());
    Assert.areEqual(1, lines.length);
  }

  @TestMethod
  public async holdsTheAppsDatabasesUntilItEnds(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const folder = join(directory.path, "modules", "teamrun");
    const file = join(directory.path, "modules", "terminal", "terminal.sqlite");
    mkdirSync(folder, { recursive: true });
    mkdirSync(dirname(file));
    writeFileSync(file, "a");
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");

    await part.activateAsync(new RecordingPartContext(folder, database, folder, checkpoints.services));
    const during = HeldDatabases.includes(file);
    await part.deactivateAsync();

    Assert.areEqual("true,false", [during, HeldDatabases.includes(file)].join());
  }

  @TestMethod
  public async mergesTheModulesSearchIndexOnlyWhenAReclaimIsOwedAndOnlyOnceTheFirstWindowReadItsCatalog(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const owed = join(directory.path, Resources.reclaimOwedFileName);
    const first = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const unowedContext = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await first.activateAsync(unowedContext);
    await RuntimePartTests.callAsync(unowedContext, "teamrun.providerKindInstallationList", null);
    const markedUnowed = existsSync(owed);
    await first.deactivateAsync();
    const mergedUnowed = database.statements.includes(Resources.beginMessageTextMerge);
    writeFileSync(owed, "");

    const second = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const owedContext = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await second.activateAsync(owedContext);
    await RuntimePartTests.callAsync(owedContext, "teamrun.projectList", null);
    const mergedBeforeCatalog = database.statements.includes(Resources.beginMessageTextMerge);
    await RuntimePartTests.callAsync(owedContext, "teamrun.approvalListPending", null);
    const mergedBeforeLastRead = database.statements.includes(Resources.beginMessageTextMerge);
    const installations = await RuntimePartTests.callAsync(owedContext, "teamrun.providerKindInstallationList", null);
    const mergedBeforeAnswer = database.statements.includes(Resources.beginMessageTextMerge);
    await database.whenRunAsync(Resources.beginMessageTextMerge);
    await second.deactivateAsync();

    Assert.isFalse(markedUnowed);
    Assert.isFalse(mergedUnowed);
    Assert.isFalse(mergedBeforeCatalog);
    Assert.isFalse(mergedBeforeLastRead);
    Assert.areEqual("[]", JSON.stringify(installations));
    Assert.isFalse(mergedBeforeAnswer);
    Assert.isTrue(database.statements.includes(Resources.beginMessageTextMerge));
  }

  @TestMethod
  public async movesOlderDataOnceTheFirstWindowReadItsCatalogAndABackupPassedItsCheck(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    database.checkedBackupAt = new Date("2100-01-01T00:00:00.000Z");
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");

    await part.activateAsync(context);
    await RuntimePartTests.callAsync(context, "teamrun.projectList", null);
    const movedBefore = database.statements.includes(Resources.setSpaceMoveValue);
    await RuntimePartTests.callAsync(context, "teamrun.providerKindInstallationList", null);
    await database.whenRunAsync(Resources.forgetSpaceMoveValue);
    await part.deactivateAsync();

    Assert.isFalse(movedBefore);
    Assert.isUndefined(database.read(Resources.selectSpaceMoveValue, Resources.changeMove));
    Assert.areEqual(1, database.read(Resources.selectSpaceMoveValue, Resources.moveStarted)?.["value"]);
  }

  @TestMethod
  public async startsAndSavesMessagesWhileTheDiskIsStillTooFullToMakeTheSearchIndexAgainAndMakesItOnceThereIsRoom(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registry = new ProviderKindRegistry();
    registry.register(new ReportingAdapter());
    const first = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const earlier = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await earlier.activateAsync(first);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(first, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(first, "teamrun.chatCreate", { projectId: project.id, title: null }));
    const provider = await RuntimePartTests.providerIdAsync(first, ReportingAdapter.id, directory.path);
    const alice = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(first, "teamrun.teammateCreate",
      new TeammateCreateParams("Alice", "Alice", provider, Harness.Provider, null, null).toJson()));
    await earlier.deactivateAsync();
    const insert = "INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, ?, ?, 'Completed', ?, 't', 't')";
    for (let i = 0; i < 200; i++) {
      const text = `saved ${Array.from({ length: 1_000 }, (_, j) => (i * 7_919 + j * 104_729).toString(36)).join(" ")}`;
      const message = new Message(`m${i}`, chat.id, i, MessageAuthor.User, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, text, null, "t")],
        null, "t", null, "t");
      database.run(insert, message.id, chat.id, i, JSON.stringify(message.toJson()));
    }
    const last = Number(database.read("SELECT max(rowid) AS last FROM messages")?.["last"]);
    database.run("DELETE FROM messageText");
    database.run("INSERT INTO messageText (rowid, text) VALUES (?, 'a stale entry')", last + 1);
    database.readAll(Resources.oweIndex);
    database.run(Resources.vacuumStatement);
    const pages = Number(database.read("PRAGMA page_count")?.["page_count"]);
    database.readAll(`PRAGMA max_page_count = ${pages + 100}`);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3", undefined, undefined, new UnpausedTimer());

    await part.activateAsync(context);
    const started = Number(database.read(Resources.selectOwedIndex)?.["position"]);
    const refused = await Assert.throwsAsync(() => RuntimePartTests.searchSavedAsync(context), MethodFailureException);
    await context.whenLogged(Resources.formatMessageTextNotRemade("ERR_SQLITE_ERROR, database or disk is full"));
    database.readAll(`PRAGMA max_page_count = ${Number(database.read("PRAGMA page_count")?.["page_count"]) + 100}`);
    const ended = context.whenAwakeEnds();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      new MessageSendParams(chat.id, `@Alice ${ReportingAdapter.task}`, null, null, [], [alice.id]).toJson(), ShellClients.mainProcess);
    await ended;
    const listed = JSON.stringify(await RuntimePartTests.callAsync(context, "teamrun.messageList", new MessageListParams(chat.id, 199).toJson()));
    database.readAll(`PRAGMA max_page_count = ${pages * 10}`);
    const remade = context.whenLogged(Resources.messageTextRemade);
    await Assert.throwsAsync(() => RuntimePartTests.searchSavedAsync(context), MethodFailureException);
    await remade;
    const found = JSON.stringify(await RuntimePartTests.searchSavedAsync(context));
    await part.deactivateAsync();

    Assert.areEqual(0, started);
    Assert.isTrue(listed.includes(ReportingAdapter.task) && listed.includes(ReportingAdapter.answer), listed);
    Assert.areEqual(1, context.dailyBackup.callsOf("repairWith").length);
    Assert.isTrue(refused.message.includes(Resources.searchNotReady), refused.message);
    Assert.isTrue(found.includes("\"messageId\":\"m199\""), found);
    Assert.areEqual(0, database.readAll(Resources.selectOwedReclaims).length);
  }

  @TestMethod
  public async letsTheDrivesAskWindowsOnlyWhileItRuns(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const reads: AbortSignal[] = [];
    let time = 0;
    const drives = new KnownDrives(stopped => {
      reads.push(stopped);
      return Promise.resolve(new DriveList());
    }, "win32", "C:\\Windows", () => time);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3", undefined, undefined, undefined, drives);

    await drives.refreshAsync();
    Assert.areEqual(0, reads.length);
    await part.activateAsync(context);
    await drives.refreshAsync();
    Assert.areEqual("false", reads.map(t => t.aborted).join("|"));
    await part.deactivateAsync();
    time = 10_000;
    await drives.refreshAsync();

    Assert.areEqual("true", reads.map(t => t.aborted).join("|"));
  }

  @TestMethod
  public async startsAndStopsTheDrivesTheWholeRuntimeUsesByDefault(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const calls: string[] = [];
    const start = mock.method(KnownDrives.shared, "start", () => calls.push("start"));
    const stop = mock.method(KnownDrives.shared, "stop", () => calls.push("stop"));
    try {
      const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
      await part.activateAsync(context);
      Assert.areEqual("start", calls.join("|"));
      await part.deactivateAsync();

      Assert.areEqual("start|stop", calls.join("|"));
    }
    finally {
      start.mock.restore();
      stop.mock.restore();
    }
  }

  @TestMethod
  public async letsOnlyTheWindowDeleteKeptBackups(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    context.dailyBackup.answer("letGoAsync", () => Promise.resolve(true));
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);

    const refused = await Assert.throwsAsync(() => RuntimePartTests.callAsync(context, "teamrun.dailyBackupLetGo", { backupIds: ["a"] }), MethodFailureException);
    const before = context.dailyBackup.callsOf("letGoAsync").length;
    const answer = await RuntimePartTests.callAsync(context, "teamrun.dailyBackupLetGo", { backupIds: ["a"] }, ShellClients.mainProcess);
    await part.deactivateAsync();

    Assert.areEqual(FailureCode.Unauthorized, refused.failure.code);
    Assert.areEqual("0,1", [before, context.dailyBackup.callsOf("letGoAsync").length].join());
    Assert.areEqual(true, answer);
  }

  @TestMethod
  public async servesTheChatEnginesMethodsAndEventsOverTheModulesDatabase(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registries = new RecordingRegistries(new ProviderKindRegistry());
    const part = new RuntimePart(registries, "1.2.3");

    await part.activateAsync(context);
    const opened = await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path });
    const listed = await RuntimePartTests.callAsync(context, "teamrun.projectList", null);
    const folder = DataFolder.fromJson(await RuntimePartTests.callAsync(context, "teamrun.dataFolderRead", null));
    const outside = OutsideConnection.fromJson(await RuntimePartTests.callAsync(context, "teamrun.outsideConnectionRead", null));
    const reset = OutsideConnection.fromJson(await RuntimePartTests.callAsync(context, "teamrun.outsideTokenReset", null));
    await part.deactivateAsync();

    Assert.areEqual(Object.values(MethodName).length + Object.values(PageMethodName).length, context.methods.size);
    Assert.isTrue(context.methods.has("teamrun.teammateList"));
    Assert.areEqual(Object.values(EventName).length + Object.values(PageEventName).length, context.published.size);
    Assert.areEqual(1, context.published.get("teamrun.stateInvalidated")?.length);
    Assert.isDefined(opened);
    Assert.areEqual(1, RuntimePartTests.itemsOf(listed).length);
    Assert.areEqual("1.2.3", registries.productVersion);
    Assert.areEqual(directory.path, registries.dataDirectory);
    Assert.isTrue(registries.log === context.log);
    Assert.isTrue(registries.apiKeys instanceof ApiKeyStore);
    Assert.areEqual(400, registries.readStepLimit?.());
    Assert.isTrue(registries.timer instanceof HeldTimer);
    Assert.areEqual(directory.path, folder.path);
    Assert.areEqual(join(directory.path, "teamrun.sqlite"), folder.databaseFile);
    Assert.areEqual(homedir(), folder.homeFolder);
    Assert.areEqual(part.migrations, HostedMigrations.all);
    Assert.areEqual(0, context.openWork.size);
    Assert.areEqual("false null null", `${outside.enabled} ${outside.token} ${outside.failure}`);
    Assert.areEqual(context.saved.get("teamrun.outsideToken"), reset.token);
    Assert.isTrue(/^[A-Za-z0-9_-]{43}$/.test(String(reset.token)));
  }

  @TestMethod
  public async settlesARestoredDatabaseOnceBeforeAnythingOfItStarts(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const before = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await part.activateAsync(before);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.chatCreate", { projectId: project.id, title: null }));
    await part.deactivateAsync();
    const send = new MessageSendParams(chat.id, "Waits", null, null, [], ["teammate-gone"]);
    database.run("INSERT INTO waitingMessages (id, chatId, json, updatedAt) VALUES ('w1', ?, ?, 't')", chat.id,
      JSON.stringify({ id: "w1", chatId: chat.id, delivery: MessageDelivery.Queue, message: send.toJson(), createdAt: "t" }));
    const backup = new Date("2026-12-21T09:30:00Z");
    const failures: (string | null)[] = [];
    const statements: string[] = [];

    for (const restoredFrom of [backup, null]) {
      database.restoredFrom = restoredFrom;
      database.statements.length = 0;
      const after = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
      await part.activateAsync(after);
      const listed = await RuntimePartTests.callAsync(after, "teamrun.waitingMessageList", { chatId: chat.id });
      failures.push(...WaitingMessagesPayload.fromJson(listed).messages.map(t => t.failure));
      statements.push(...database.statements.filter(t => t === "settled" || t === "COMMIT").slice(0, 2));
      if (!Object.isNull(restoredFrom))
        Assert.areEqual(Resources.beginStatement, database.statements.slice(0, database.statements.indexOf("settled"))
          .findLast(t => [Resources.beginStatement, "COMMIT", "ROLLBACK"].includes(t)));
      await part.deactivateAsync();
    }

    Assert.isTrue(part.settlesRestore);
    Assert.areEqual(1, statements.filter(t => t === "settled").length);
    const told = Resources.formatWaitingMessageRestored(backup);
    Assert.areEqual(JSON.stringify([told, told]), JSON.stringify(failures));
  }

  @TestMethod
  public async asksGitHubsAccessServiceWhenItListsAServerThatSignsInWithGitHub(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const asked: AbortSignal[] = [];
    const access = {
      accessAsync: (signal: AbortSignal) => {
        asked.push(signal);
        return Promise.resolve({ reason: "Sign in to GitHub in Settings, GitHub." });
      }
    };
    const context = new RecordingPartContext(directory.path, database, directory.path, new Map<string, object>([...checkpoints.services, ["git-github.access", access]]));
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");

    await part.activateAsync(context);
    await RuntimePartTests.callAsync(context, "teamrun.sharedMcpServerCreate", SharedMcpServerDefinition.gitHub.toJson(), ShellClients.mainProcess);
    const listed = await RuntimePartTests.callAsync(context, "teamrun.sharedMcpServerList", null);
    await part.deactivateAsync();

    Assert.areEqual(1, RuntimePartTests.itemsOf(listed).length);
    Assert.areEqual(1, asked.length);
    Assert.isFalse(asked[0]?.aborted ?? true);
  }

  @TestMethod
  public async listensForOutsideSessionsOnItsOwnEndpointWhenTheyAreOnAtStartUp(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const settings = new DeclaredSettings();
    const server = await HeldPortServer.holdAsync();
    const servers = [createServer(), server];
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3", undefined, t => new McpHttpEndpoint(t, servers.shift()));
    try {
      settings.write("teamrun.outsidePort", server.port);
      settings.write("teamrun.outsideSessions", true);
      context.settings = settings;

      await part.activateAsync(context);
      try {
        const outside = OutsideConnection.fromJson(await RuntimePartTests.callAsync(context, "teamrun.outsideConnectionRead", null));
        const refused = await RuntimePartTests.statusOfAsync(outside.url);

        Assert.areEqual(`true ${context.saved.get("teamrun.outsideToken")} null`, `${outside.enabled} ${outside.token} ${outside.failure}`);
        Assert.isTrue(outside.url.includes(`:${server.port}`));
        Assert.areEqual(401, refused);
      }
      finally {
        await part.deactivateAsync();
      }
      Assert.isFalse(server.listening);
    }
    finally {
      await server.releaseAsync();
    }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async removesNoFileOfAChatAtAStartWithAnEmptyOrAnOlderDatabase(isOlder: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using current = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const first = new RecordingPartContext(directory.path, current, directory.path, checkpoints.services);
    await part.activateAsync(first);
    const known = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(first, "teamrun.chatCreate", { projectId: null, title: null }));
    const copy = join(directory.path, "older.sqlite");
    current.run("VACUUM INTO ?", copy);
    const later = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(first, "teamrun.chatCreate", { projectId: null, title: null }));
    await part.deactivateAsync();
    const files = [known.id, later.id].flatMap(t => RuntimePartTests.filesOf(directory.path, t));
    for (const file of files) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, "a");
    }
    using database = isOlder ? new MemoryModuleDatabase([], copy) : new MemoryModuleDatabase(HostedMigrations.all);
    const second = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);

    await part.activateAsync(second);
    await part.deactivateAsync();

    Assert.areEqual(isOlder ? known.id : "", database.readAll("SELECT id FROM chats").map(t => String(t["id"])).join());
    Assert.areEqual("", files.filter(t => !existsSync(t)).join());
    Assert.areEqual("", second.lines.filter(t => !RuntimePartTests.isTiming(t)).join("|"));
  }

  @TestMethod
  public async finishesAtAStartTheRemovalsADeleteWroteDownForEachKindOfFile(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const files = RuntimePartTests.filesOf(directory.path, "gone");
    for (const file of files) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, "a");
    }
    const owed = [["ChatFolder", "gone"], ["ProjectCheckpoints", "gone"], ["Scratch", "gone"], ["Pages", "gone"], ["Attachment", "draft-files/gone"], ["Attachment", "waiting-files/gone"],
      ["Attachment", "gone.txt"]];
    for (const [kind, name] of owed)
      database.run("INSERT INTO owedRemovals (kind, name) VALUES (?, ?)", kind ?? null, name ?? null);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);

    await part.activateAsync(context);
    await database.whenEmptyAsync("owedRemovals");
    await part.deactivateAsync();

    Assert.areEqual("", files.filter(t => existsSync(t)).join());
    Assert.areEqual("", RuntimePartTests.linesWithoutCommand(context));
  }

  @TestMethod
  public async writesADiscardedDraftItCannotReadToTheModuleLog(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const first = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await part.activateAsync(first);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(first, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(first, "teamrun.chatCreate", { projectId: project.id, title: null }));
    await RuntimePartTests.callAsync(first, "teamrun.draftSave",
      { chatId: chat.id, text: "Look", attachments: [{ name: "a.txt", mediaType: "text/plain", data: "YQ==", path: null }] });
    await part.deactivateAsync();
    database.run("UPDATE drafts SET json = 'not json' WHERE chatId = ?", chat.id);
    const second = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);

    await part.activateAsync(second);
    await RuntimePartTests.callAsync(second, "teamrun.draftDiscard", { chatId: chat.id, revision: null });
    await part.deactivateAsync();

    Assert.areEqual("", RuntimePartTests.linesWithoutCommand(first));
    Assert.areEqual(`The draft of the chat ending in "${chat.id.slice(-12)}" was not read, so its files were kept: JsonException.`,
      RuntimePartTests.linesWithoutCommand(second));
  }

  @TestMethod
  public async preparesAFileByItsGrantThroughItsRegisteredMethodAndRefusesTheGrantOnceUsed(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const chosen = join(directory.path, "report.pdf");
    writeFileSync(chosen, "report");
    context.granted.grant("g1", chosen);
    await part.activateAsync(context);
    const input = { name: "report.pdf", mediaType: "application/pdf", data: null, path: null, grant: "g1" };

    const prepared = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.attachmentPrepare", input));
    const copied = readFileSync(prepared.readString("path"), "utf8");
    const refused = await Assert.throwsAsync(() => RuntimePartTests.callAsync(context, "teamrun.attachmentPrepare", input), MethodFailureException);
    await part.deactivateAsync();

    Assert.areEqual("report 6", `${copied} ${prepared.readInteger("size")}`);
    Assert.areEqual(`${FailureCode.InvalidParams} The file's grant is unknown, already used or expired.`,
      `${refused.failure.code} ${refused.failure.message}`);
  }

  @TestMethod
  public async servesTheAddedAgentsMethodsAndBringsAnAddedAgentBackAtTheNextStart(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const stored = new AcpStoredAgent(MentioningAdapter.id, "Mentioning", { id: MentioningAdapter.id });
    const catalog: IAcpAgentCatalog = {
      listAsync: () => Promise.resolve(new AcpAgentListing([], [], "listed", null)),
      readIconAsync: () => Promise.resolve(null),
      readOfferAsync: () => Promise.resolve(new AcpAgentOffer(stored, null)),
      localOf: () => stored,
      openAsync: () => Promise.resolve(new MentioningAdapter(join(directory.path, "usual"))),
      referencesOf: () => [],
      removeFilesAsync: () => Promise.resolve(),
      sweepAsync: () => Promise.resolve()
    };
    const firstRegistry = new ProviderKindRegistry();
    const secondRegistry = new ProviderKindRegistry();
    const first = new RuntimePart(new CatalogRegistries(firstRegistry, catalog), "1.2.3");
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await first.activateAsync(context);

    const added = ProviderKind.fromJson(await RuntimePartTests.callAsync(context, "teamrun.acpAgentAdd", new AcpAgentIdParams(MentioningAdapter.id).toJson()));
    const listed = AcpAgentListing.fromJson(await RuntimePartTests.callAsync(context, "teamrun.acpAgentList", null));
    await first.deactivateAsync();
    const second = new RuntimePart(new CatalogRegistries(secondRegistry, catalog), "1.2.3");
    await second.activateAsync(new RecordingPartContext(directory.path, database, directory.path, checkpoints.services));
    await second.deactivateAsync();

    Assert.areEqual(MentioningAdapter.id, added.id);
    Assert.areEqual("listed", listed.failure);
    Assert.isTrue(firstRegistry.has(MentioningAdapter.id));
    Assert.isTrue(secondRegistry.has(MentioningAdapter.id));
  }

  @TestMethod
  public async finishesTheOwedAttachmentsAtStartUpBeforeAnyQueuedSendResumes(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const steps: string[] = [];
    const sweep = DraftsService.prototype.sweepAsync;
    const reconcile = ChatEngine.prototype.reconcileAsync;
    DraftsService.prototype.sweepAsync = async function (this: DraftsService): Promise<void> {
      await sweep.call(this);
      steps.push("swept");
    };
    ChatEngine.prototype.reconcileAsync = function (this: ChatEngine): Promise<readonly Message[]> {
      steps.push("resuming");
      return reconcile.call(this);
    };

    try {
      await part.activateAsync(context);
      await part.deactivateAsync();
    }
    finally {
      DraftsService.prototype.sweepAsync = sweep;
      ChatEngine.prototype.reconcileAsync = reconcile;
    }

    Assert.areEqual("swept,resuming", steps.join(","));
  }

  @TestMethod
  public async givesAReplyThatGoesOnAtStartUpEveryToolAndKeepsTheComputerAwakeForItBeforeTheRestOfTheStart(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const adapter = new EarlyAdapter();

    const next = await RuntimePartTests.goOnAfterUpdateAsync(directory, database, checkpoints, adapter);

    const missing = ["teamrun_list_chats", "teamrun_open_panel", "teamrun_send_message", "teamrun_message_report", "teamrun_show_page", "teamrun_canvas_create"]
      .filter(t => !adapter.listed.includes(t));
    Assert.areEqual(1, adapter.turns);
    Assert.areEqual("", missing.join(","), adapter.listed.join(","));
    Assert.areEqual(RuntimeResources.replyAwake, adapter.awake.join(","));
    Assert.areEqual(0, next.openAwake.size);
  }

  @TestMethod
  public async postsAReplyThatFailsAtStartUpBeforeTheRestOfTheStart(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();

    const next = await RuntimePartTests.goOnAfterUpdateAsync(directory, database, checkpoints, new FailingAdapter());

    Assert.areEqual("teamrun.replyFailed Worker 1's reply failed", [...new Set(next.notifications.map(t => `${t.post.kind.text} ${t.post.title}`))].join("|"));
  }

  @TestMethod
  public async refusesASecondActivationAndRefusesAFailedCallWithItsCode(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);

    try {
      await Assert.throwsAsync(() => part.activateAsync(context), RuntimePartException);
      const error = await Assert.throwsAsync(() => RuntimePartTests.callAsync(context, "teamrun.teammateDelete", {}), MethodFailureException);

      Assert.areEqual(FailureCode.InvalidParams, error.failure.code);
    }
    finally {
      await part.deactivateAsync();
    }
  }

  @TestMethod
  public async undoesAFailedActivationAndReportsAProviderThatDidNotStop(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const refusing = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    refusing.refusedMethod = "teamrun.projectList";
    const registry = new ProviderKindRegistry();
    registry.register(new StubbornAdapter());
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");

    const refusal = await Assert.throwsAsync(() => part.activateAsync(refusing), Error);
    await part.activateAsync(new RecordingPartContext(directory.path, database, directory.path, checkpoints.services));

    await Assert.throwsAsync(() => part.deactivateAsync(), RuntimePartException);
    await part.deactivateAsync();

    Assert.areEqual("The fixture refuses teamrun.projectList.", refusal.message);
  }

  @TestMethod
  public async savesNoErrorOfASignInsCheckThatEndsBecauseTeamRunCloses(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const adapter = new ClosingAdapter();
    const registry = new ProviderKindRegistry();
    registry.register(adapter);
    const first = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await first.activateAsync(context);
    const provider = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      new ProviderCreateParams(ClosingAdapter.id, "Work", join(directory.path, "work")).toJson(), ShellClients.mainProcess));
    const request = new AbortController();

    const signing = RuntimePartTests.methodOf(context, "teamrun.providerSignIn")
      .handleAsync(new RequestContext(ShellClients.mainProcess, { providerId: provider.id }, request.signal, 2, 7));
    await Promise.race([adapter.signing.promise, signing]);
    request.abort();
    await signing;
    await adapter.checking.promise;
    await first.deactivateAsync();
    const second = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const reopened = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await second.activateAsync(reopened);
    const listed = JSON.stringify(await RuntimePartTests.callAsync(reopened, "teamrun.providerList", null));
    await second.deactivateAsync();

    Assert.isTrue(listed.includes(`"authStatus":"${AuthStatus.Unknown}"`), listed);
    Assert.isFalse(listed.includes(ClosingAdapter.stopped), listed);
  }

  @TestMethod
  public async forwardsNothingTheServicesOfAFailedActivationPublish(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const refusing = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    refusing.refusedMethod = "teamrun.panelAnswered";
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const call = (method: string, payload: JsonObject): Promise<unknown> =>
      RuntimePartTests.methodOf(refusing, method).handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 2, 7));

    const refusal = await Assert.throwsAsync(() => part.activateAsync(refusing), Error);
    await call("teamrun.windowFocused", { windowId: "w1", shownChatId: null, focused: true, viewedChatIds: [] });
    await call("teamrun.windowReload", { windowId: "w1" });

    Assert.areEqual("The fixture refuses teamrun.panelAnswered.", refusal.message);
    Assert.areEqual("[]", JSON.stringify(refusing.published.get("teamrun.windowReloadRequested")));
  }

  @TestMethod
  public async takesDesktopCoresVersionAndThisProcesssProvidersByDefault(): Promise<void> {
    using product = new ProductFile();
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const registries = new RecordingRegistries(new ProviderKindRegistry());
    const part = new RuntimePart(registries);

    await part.activateAsync(new RecordingPartContext(directory.path, database, directory.path, checkpoints.services));
    await part.deactivateAsync();

    Assert.areEqual(product.version, registries.productVersion);
    Assert.areEqual(HostedMigrations.all, new RuntimePart().migrations);
  }

  @TestMethod
  public findsAToolsHandlerByItsNameAndRefusesOneThatIsMissingNamingIt(): void {
    const handlers = new Map([["teamrun.projectOpen", "open"]]);

    const found = RuntimePart.handlerAt(handlers, "teamrun.projectOpen");
    const failure = Assert.throws(() => RuntimePart.handlerAt(handlers, "teamrun.missing"), RuntimePartException);

    Assert.areEqual("open", found);
    Assert.areEqual(RuntimeResources.formatHandlerMissing("teamrun.missing"), failure.message);
  }

  @TestMethod
  public async registersExactlyTheMethodsAndEventsItsModuleDeclares(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const declaration = JsonReader.parse(readFileSync(fileURLToPath(import.meta.resolve("@noldova/teamrun/module.json")), "utf8"));
    const contributes = declaration.readObject("contributes");

    await part.activateAsync(context);
    const methods = [...context.methods.keys()];
    const events = [...context.published.keys()];
    const tools = context.tools.registry.listTools().map(t => t.name);
    await part.deactivateAsync();

    Assert.areEqual(context.moduleId, declaration.readString("id"));
    Assert.areEqual([...contributes.readStringArray("methods")].sort().join(","), methods.sort().join(","));
    Assert.areEqual([...contributes.readStringArray("events")].sort().join(","), events.sort().join(","));
    Assert.areEqual([...contributes.readStringArray("tools")].sort().join(","), tools.sort().join(","));
  }

  @TestMethod
  public async holdsWorkWhileARewindRunsAndWaitsForItBeforeClosingTheDatabaseOnQuit(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: null }));
    const now = new Date().toISOString();
    {
      await using seeding = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("seeding", directory.path)), directory.path);
      await new MessagesService(seeding).insertAsync(new Message("m1", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, now, null, now));
    }

    const rewinding = RuntimePartTests.callAsync(context, "teamrun.chatRewind", { chatId: chat.id, messageId: "m1", restoreFiles: true });
    const during = [...context.openWork];
    await part.deactivateAsync();
    const rewound = ChatRewindResult.fromJson(await rewinding);

    Assert.areEqual("A chat is rewinding.", during.join(","));
    Assert.areEqual("m1", rewound.removedMessageIds.join(","));
    Assert.areEqual(0, context.openWork.size);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async stopsTheFolderSweepFirstOnQuitAndWaitsForItToEndBeforeClosingTheDatabaseEvenWhenAnEarlierCloseFails(closeFails: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const steps: string[] = [];
    const sweep = ChatEngine.prototype.sweepFoldersAsync;
    const shutdown = ChatEngine.prototype.shutdown;
    const close = McpHttpEndpoint.prototype.closeAsync;
    const dispose = DatabaseContext.prototype[Symbol.asyncDispose];
    let engineDown = (): void => undefined;
    const shutDown = new Promise<void>(resolve => {
      engineDown = resolve;
    });
    ChatEngine.prototype.sweepFoldersAsync = (signal: AbortSignal): Promise<void> => new Promise(resolve => {
      signal.addEventListener("abort", () => {
        steps.push("sweep stopped");
        void (closeFails ? Promise.resolve() : shutDown).then(() => setImmediate(() => {
          steps.push("sweep ended");
          resolve();
        }));
      }, { once: true });
    });
    ChatEngine.prototype.shutdown = function (this: ChatEngine): Promise<void> {
      steps.push("engine shut down");
      engineDown();
      return shutdown.call(this);
    };
    McpHttpEndpoint.prototype.closeAsync = async function (this: McpHttpEndpoint): Promise<void> {
      await close.call(this);
      if (closeFails)
        throw new Error("The endpoint didn't close.");
    };
    DatabaseContext.prototype[Symbol.asyncDispose] = function (this: DatabaseContext): Promise<void> {
      steps.push("database closed");
      return dispose.call(this);
    };

    let failure: unknown = null;
    try {
      await part.activateAsync(context);
      failure = await part.deactivateAsync().then(() => null, (error: unknown) => error);
    }
    finally {
      ChatEngine.prototype.sweepFoldersAsync = sweep;
      ChatEngine.prototype.shutdown = shutdown;
      McpHttpEndpoint.prototype.closeAsync = close;
      DatabaseContext.prototype[Symbol.asyncDispose] = dispose;
    }

    Assert.areEqual(closeFails ? "The endpoint didn't close." : "null", failure instanceof Error ? failure.message : String(failure));
    Assert.areEqual(closeFails ? "sweep stopped,sweep ended,database closed" : "sweep stopped,engine shut down,sweep ended,database closed", steps.join(","));
  }

  @TestMethod
  public async writesEveryLimitStopSeenBeforeAndWhileItQuitsBeforeClosingTheDatabase(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const steps: string[] = [];
    const held = Promise.withResolvers<void>();
    const writing = Promise.withResolvers<void>();
    const shutDown = Promise.withResolvers<void>();
    const restore = PlanUsageService.prototype.restoreAsync;
    const record = AccountLimits.prototype.recordAsync;
    const shutdown = ChatEngine.prototype.shutdown;
    const dispose = DatabaseContext.prototype[Symbol.asyncDispose];
    let stop = (_pool: string): void => undefined;
    PlanUsageService.prototype.restoreAsync = function (this: PlanUsageService, ...values: Parameters<PlanUsageService["restoreAsync"]>): Promise<void> {
      stop = pool => this.stop("antigravity", "a1", pool, null);
      return restore.apply(this, values);
    };
    AccountLimits.prototype.recordAsync = async function (this: AccountLimits, account: LimitedAccount, ...values): Promise<void> {
      writing.resolve();
      await held.promise;
      await record.call(this, account, ...values);
      steps.push(String(account.pool));
    };
    ChatEngine.prototype.shutdown = async function (this: ChatEngine): Promise<void> {
      stop("last");
      await shutdown.call(this);
      steps.push("engine shut down");
      shutDown.resolve();
    };
    DatabaseContext.prototype[Symbol.asyncDispose] = function (this: DatabaseContext): Promise<void> {
      steps.push("database closed");
      return dispose.call(this);
    };

    try {
      await part.activateAsync(new RecordingPartContext(directory.path, database, directory.path, checkpoints.services));
      stop("first");
      stop("second");
      await writing.promise;
      const quitting = part.deactivateAsync();
      await shutDown.promise;
      for (let turn = 0; turn < 20; turn++)
        await new Promise<void>(resolve => setImmediate(resolve));
      const whileHeld = steps.join();
      held.resolve();
      await quitting;

      Assert.areEqual("engine shut down", whileHeld);
      Assert.areEqual("engine shut down,first,second,last,database closed", steps.join());
      Assert.areEqual("first,last,second", database.readAll("SELECT pool FROM accountLimits ORDER BY pool").map(t => t["pool"]).join());
    }
    finally {
      held.resolve();
      PlanUsageService.prototype.restoreAsync = restore;
      AccountLimits.prototype.recordAsync = record;
      ChatEngine.prototype.shutdown = shutdown;
      DatabaseContext.prototype[Symbol.asyncDispose] = dispose;
    }
  }

  @TestMethod
  public async refusesARewindOrMoveStartedWhileQuittingWaitsForARunningRewindAndClosesTheDatabaseOnlyOnceThatOneEnds(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: null }));
    const other = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: null }));
    const now = new Date().toISOString();
    {
      await using seeding = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("seeding", directory.path)), directory.path);
      await new MessagesService(seeding).insertAsync(new Message("m1", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, now, null, now));
      await new MessagesService(seeding).insertAsync(new Message("m2", other.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, now, null, now));
    }
    const steps: string[] = [];
    const held = Promise.withResolvers<void>();
    const quit = Promise.withResolvers<void>();
    const waiting = Promise.withResolvers<void>();
    const rewind = ChatEngine.prototype.rewindAsync;
    const whenIdle = WorkingMethod.prototype.whenIdle;
    const dispose = DatabaseContext.prototype[Symbol.asyncDispose];
    let rewinds = 0;
    ChatEngine.prototype.rewindAsync = async function (this: ChatEngine, params: ChatRewindParams): Promise<ChatRewindResult> {
      const index = ++rewinds;
      await (index === 1 ? held.promise : quit.promise);
      try {
        return await rewind.call(this, params);
      }
      finally {
        steps.push(`rewind ${index} ended`);
      }
    };
    WorkingMethod.prototype.whenIdle = function (this: WorkingMethod): Promise<void> {
      const idle = whenIdle.call(this);
      waiting.resolve();
      return idle;
    };
    DatabaseContext.prototype[Symbol.asyncDispose] = function (this: DatabaseContext): Promise<void> {
      steps.push("database closed");
      return dispose.call(this);
    };

    try {
      const rewinding = RuntimePartTests.callAsync(context, "teamrun.chatRewind", { chatId: chat.id, messageId: "m1", restoreFiles: true });
      const quitting = part.deactivateAsync();
      await waiting.promise;
      const refused = [
        RuntimePartTests.callAsync(context, "teamrun.chatRewind", { chatId: other.id, messageId: "m2", restoreFiles: true }),
        RuntimePartTests.callAsync(context, "teamrun.chatMove", { chatId: other.id, projectId: null })
      ].map(t => t.then(() => null, (error: unknown) => error));
      held.resolve();
      const rewound = ChatRewindResult.fromJson(await rewinding);
      await quitting;
      quit.resolve();
      const codes = (await Promise.all(refused)).map(t => t instanceof MethodFailureException ? t.failure.code : String(t));

      Assert.areEqual("rewind 1 ended,database closed", steps.join(","));
      Assert.areEqual(`${FailureCode.Unavailable},${FailureCode.Unavailable}`, codes.join(","));
      Assert.areEqual("m1", rewound.removedMessageIds.join(","));
      Assert.areEqual(0, context.openWork.size);
    }
    finally {
      ChatEngine.prototype.rewindAsync = rewind;
      WorkingMethod.prototype.whenIdle = whenIdle;
      DatabaseContext.prototype[Symbol.asyncDispose] = dispose;
    }
  }

  @TestMethod
  public async holdsWorkWhileAMoveCopiesAChatsFilesAndWaitsForItBeforeClosingTheDatabaseOnQuit(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const target = join(directory.path, "project");
    mkdirSync(target);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: target }));
    const chat = Chat.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: null, title: null }));
    const folder = chat.folder;
    Assert.isNotNull(folder, "The chat had no folder.");
    for (const name of ["a.txt", "b.txt", "c.txt"])
      writeFileSync(join(folder, name), name);

    const moving = RuntimePartTests.callAsync(context, "teamrun.chatMove", { chatId: chat.id, projectId: project.id });
    const during = [...context.openWork];
    await part.deactivateAsync();
    const moved = Chat.fromJson(await moving);

    Assert.areEqual("A chat is moving to a project.", during.join(","));
    Assert.areEqual(project.id, moved.projectId);
    Assert.areEqual("a.txt,b.txt,c.txt", ["a.txt", "b.txt", "c.txt"].filter(t => readFileSync(join(target, t), "utf8") === t).join(","));
    Assert.areEqual(0, context.openWork.size);
  }

  @TestMethod
  public async holdsWorkWhileAnInstallAndASignInRunAndEndsItWhenQuittingStopsThem(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const installing = Promise.withResolvers<void>();
    const signingIn = Promise.withResolvers<void>();
    const stopped = Promise.withResolvers<void>();
    const registry = new ProviderKindRegistry();
    registry.register(new HoldingAdapter(new HeldInstallation(installing, stopped), signingIn, stopped));
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const provider = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate", { kind: "stub", label: "Stub",
      profileDir: directory.path },
      ShellClients.mainProcess));

    const install = RuntimePartTests.callAsync(context, "teamrun.providerKindInstall", { kind: "stub" }).then(() => "installed", () => "failed");
    const signIn = RuntimePartTests.callAsync(context, "teamrun.providerSignIn", { providerId: provider.id }).then(() => "signed in", () => "failed");
    await Promise.all([installing.promise, signingIn.promise]);
    const during = [...context.openWork].sort();
    await part.deactivateAsync();
    const ended = [await install, await signIn];

    Assert.areEqual("A provider is installing.,A sign-in is running.", during.join(","));
    Assert.areEqual("installed,failed", ended.join(","));
    Assert.areEqual(0, context.openWork.size);
  }

  @TestMethod
  public async holdsWorkWhileAnUpdateThatStartedByItselfInstalls(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    database.run("INSERT INTO providerUpdates (kind, json) VALUES ('stub', ?)", JSON.stringify(new ProviderUpdateRecord("stub", "2.0.0").toJson()));
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const installing = Promise.withResolvers<void>();
    const stopped = Promise.withResolvers<void>();
    const registry = new ProviderKindRegistry();
    registry.register(new HoldingAdapter(new HeldInstallation(installing, stopped, new ProviderKindVersions("1.0.0", "2.0.0")), Promise.withResolvers<void>(), stopped));
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);

    await RuntimePartTests.callAsync(context, "teamrun.providerKindInstallationList", null);
    await installing.promise;
    const during = [...context.openWork];
    await part.deactivateAsync();

    Assert.areEqual("A provider is installing.", during.join(","));
  }

  @TestMethod
  public async holdsWorkWhileASearchForProvidersRuns(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const folder = join(directory.path, ".stub");
    mkdirSync(folder);
    writeFileSync(join(folder, "settings.json"), "{}");
    const checking = Promise.withResolvers<void>();
    const checked = Promise.withResolvers<SignInCheck>();
    const registry = new ProviderKindRegistry();
    registry.register(new SearchedAdapter(new ProfileSearch([folder], ["settings.json"], []), checking, checked));
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);

    const search = RuntimePartTests.callAsync(context, "teamrun.providerProfileDiscover", { kinds: null });
    await checking.promise;
    const during = [...context.openWork];
    checked.resolve(new SignInCheck(AuthStatus.LoggedIn, null, null, null));
    const found = ProviderProfileDiscovery.fromJson(await search);
    await part.deactivateAsync();

    Assert.areEqual("A search for providers is running.", during.join(","));
    Assert.areEqual(`${folder} LoggedIn`, found.profiles.map(t => `${t.profileDir} ${t.authStatus}`).join());
    Assert.areEqual(0, context.openWork.size);
  }

  @TestMethod
  public async publishesAChatTheCliDeletesToEveryWindowAndClosesItsTerminalsWithNoWindow(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const owners = new RecordingTerminalOwners();
    const services = new Map<string, object>([...checkpoints.services, [RuntimeResources.terminalOwnersServiceName, owners]]);
    const context = new RecordingPartContext(directory.path, database, directory.path, services);
    await using center = await OpenPermissionCenter.openAsync(context.tools.center);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: null }));
    const scope = Resources.formatToolScope(chat.id, null);
    await center.store.remember("computer-use", "computer-use.controlApp", "com.example.notes", scope, PermissionDecision.AllowedAlways);

    await RuntimePartTests.methodOf(context, "teamrun.chatDelete").handleAsync(new RequestContext("cli", { chatId: chat.id }, new AbortController().signal, 2));
    const listed = await RuntimePartTests.callAsync(context, "teamrun.chatList", { projectId: project.id });
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify([{ chatId: chat.id }]), JSON.stringify(context.published.get("teamrun.chatDeleted")));
    Assert.areEqual(0, RuntimePartTests.itemsOf(listed).length);
    Assert.areEqual(`teamrun.chat/${chat.id}`, owners.closed.join(","));
    Assert.isNull(center.store.find("computer-use", "computer-use.controlApp", "com.example.notes", scope));
  }

  @TestMethod
  @TestData(ShellClients.commandLine, FailureCode.Unauthorized)
  @TestData("module/teamrun", FailureCode.Unauthorized)
  @TestData(ShellClients.mainProcess, FailureCode.NotFound)
  public async takesAnApprovalAnswerOnlyFromTheAppsMainProcessAndRefusesTheCommandLineAndAModulesOwnEntry(client: string, code: FailureCode): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);

    const error = await Assert.throwsAsync(() => RuntimePartTests.methodOf(context, "teamrun.approvalDecide").handleAsync(
      new RequestContext(client, { approvalId: "approval", optionId: "allow" }, new AbortController().signal, 2)), MethodFailureException);
    await part.deactivateAsync();

    Assert.areEqual(code, error.failure.code);
  }

  @TestMethod
  public async answersAMessagesDetailsAfterASequenceAndRefusesANegativeOne(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);

    const missing = await RuntimePartTests.callAsync(context, "teamrun.messageDetailsAfter", { messageId: "missing", afterSequence: 0, sequences: [] });
    const error = await Assert.throwsAsync(() => RuntimePartTests.callAsync(context, "teamrun.messageDetailsAfter",
      { messageId: "missing", afterSequence: -1, sequences: [] }), MethodFailureException);
    await part.deactivateAsync();

    Assert.isNull(missing);
    Assert.areEqual(FailureCode.InvalidParams, error.failure.code);
  }

  @TestMethod
  public async sharesAChatsSavedDraftImageWithTheAskingPageByItsRealPathAndAnswersOnlyTheGrant(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const project = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path })).readString("id");
    const chat = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project, title: null })).readString("id");
    const draft = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.draftSave",
      { chatId: chat, text: "Look", attachments: [{ name: "shot.png", mediaType: "image/png", data: "AAEC", path: null }] }));
    const attachment = draft.readObjectArray("attachments")[0];
    Assert.isDefined(attachment, "The saved draft had no attachment.");
    const path = attachment.readString("path");

    const shared = await RuntimePartTests.callAsync(context, "teamrun.attachmentShare", { chatId: chat, path });
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify({ grant: "1".padStart(32, "0") }), JSON.stringify(shared));
    Assert.areEqual(JSON.stringify([[realpathSync(path), { mediaType: "image/png", lifetime: 600000 }]]), JSON.stringify(context.shares.map(t => [t.file, t.options])));
    const share = context.shares[0];
    Assert.isDefined(share, "The part shared no attachment.");
    Assert.areEqual(chat, JsonReader.fromValue(share.request.payload).readString("chatId"));
  }

  @TestMethod
  public async sharesACopyOfAnImageAReplyWroteInItsProjectWithTheAskingPageAndAnswersOnlyTheGrant(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const project = join(directory.path, "alpha");
    mkdirSync(project);
    const projectId = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: project })).readString("id");
    const chat = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId, title: null })).readString("id");
    const chart = join(project, "chart.png");
    writeFileSync(chart, Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]));
    const now = new Date().toISOString();
    {
      await using seeding = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("seeding", directory.path)), directory.path);
      await new MessagesService(seeding).insertAsync(new Message("m1", chat, 0, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.FileChange, "Wrote", { changes: [{ path: chart, kind: "add" }] }, now)], null, now, null, now));
    }

    const shared = await RuntimePartTests.callAsync(context, "teamrun.writtenImageShare", { chatId: chat, messageId: "m1", path: chart });
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify({ grant: "1".padStart(32, "0"), shownWidth: 2, shownHeight: 3 }), JSON.stringify(shared));
    const [share] = context.shares;
    Assert.areEqual(JSON.stringify([{ mediaType: "image/png", lifetime: 600000 }]), JSON.stringify(context.shares.map(t => t.options)));
    Assert.isDefined(share);
    Assert.areEqual(readFileSync(chart).toString("hex"), readFileSync(share.file).toString("hex"));
    Assert.isTrue(share.file.startsWith(join(directory.path, "shared-images")));
  }

  @TestMethod
  @TestData(0, null, 50, 1, "0 hand-offs")
  @TestData(2, null, 50, 3, "2 hand-offs")
  @TestData(10, null, 50, 11, "10 hand-offs")
  @TestData(100, 11, 50, 12, "100 hand-offs")
  @TestData(null, null, 12, 12, "12 turns since your message")
  public async stopsATeammateChainAtTheLimitsTheWindowSetAndGivesItTheToolsAndTheProductsCommandFolder(limit: number | null, handOffs: number | null, turnLimit: number,
    turns: number, note: string): Promise<void> {
    using product = new ProductFile();
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const settings = new DeclaredSettings();
    settings.writeFromWindow("teamrun.chainHopLimit", limit);
    settings.writeFromWindow("teamrun.chainTurnLimit", turnLimit);
    context.settings = settings;
    const registry = new ProviderKindRegistry();
    const adapter = new MentioningAdapter();
    adapter.handOffs = handOffs ?? Number.POSITIVE_INFINITY;
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path })).readString("id");
    const chat = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project, title: null })).readString("id");
    const provider = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      { kind: MentioningAdapter.id, label: "Work", profileDir: join(directory.path, "profile") }, ShellClients.mainProcess)).readString("id");
    const team: string[] = [];
    for (const name of ["Alice", "Bob"])
      team.push(JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
        new TeammateCreateParams(name, name, provider, Harness.Provider, null, null).toJson())).readString("id"));
    const [alice] = team;
    Assert.isDefined(alice);

    const workEnded = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend", new MessageSendParams(chat, "@Alice start", null, null, [], [alice]).toJson(),
      ShellClients.mainProcess);
    await RuntimePartTests.chainDeadline.endedAsync(workEnded, async () => {
      const shown = await RuntimePartTests.callAsync(context, "teamrun.messageList", new MessageListParams(chat, null).toJson());
      const replies = (Array.isArray(shown) ? shown : []).map((t: unknown) => Message.fromJson(t));

      return [`Turns: ${adapter.turns}`, `Open work: ${[...context.openWork].join(", ")}; ${context.beganWork} begun`,
        `Messages: ${replies.map(t => `${t.author} ${t.status}`).join(", ")}`, "Checkpoints log:", ...checkpoints.context.lines].join("\n");
    }, () => part.deactivateAsync());
    const listed = JSON.stringify(await RuntimePartTests.callAsync(context, "teamrun.messageList", new MessageListParams(chat, null).toJson()));
    await part.deactivateAsync();

    Assert.areEqual(turns, adapter.turns);
    Assert.areEqual(Object.isNull(handOffs), listed.includes(note));
    Assert.isTrue(adapter.instructions.every(t => t?.includes("`teamrun_send_message` sends a message") === true && !t.includes(`${product.slug} teamrun`)));
    Assert.isTrue(existsSync(join(directory.path, "command", product.slug)));
    Assert.isTrue(adapter.environments.every(t => Object.values(t).some(u => u.startsWith(join(directory.path, "command")))));
  }

  @TestMethod
  public async givesEachTurnTheCommandsPathAndTheSharedServersByTheEnvironmentDesktopCoreReadsForThatTurn(): Promise<void> {
    using product = new ProductFile();
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new MentioningAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: null }));
    const provider = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      { kind: MentioningAdapter.id, label: "Work", profileDir: join(directory.path, "profile") }, ShellClients.mainProcess));
    const alice = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Alice", "Alice", provider.id, Harness.Provider, null, null).toJson()));
    const server = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.sharedMcpServerCreate",
      new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", ["-y", "search"], ["SEARCH_KEY"], null, [], null).toJson(),
      ShellClients.mainProcess));
    await RuntimePartTests.callAsync(context, "teamrun.sharedMcpProviderSet", new SharedMcpProviderSetParams(server.id, provider.id, true).toJson(),
      ShellClients.mainProcess);

    for (const environment of [{ PATH: "/before" }, { PATH: "/after", SEARCH_KEY: "set since" }]) {
      context.environment = environment;
      const ended = context.whenRepliesEnd();
      await RuntimePartTests.callAsync(context, "teamrun.messageSend", new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]).toJson(),
        ShellClients.mainProcess);
      await ended;
    }
    await part.deactivateAsync();

    const folder = join(directory.path, "command");
    Assert.isTrue(existsSync(join(folder, product.slug)));
    Assert.areEqual(`${folder}${delimiter}/before,${folder}${delimiter}/after`, adapter.environments.map(t => t["PATH"]).join(","));
    Assert.areEqual(",search", adapter.sharedServers.join(","));
  }

  @TestMethod
  public async keepsTheNoteOnTeamRunsToolsAndLogsWhyWhenTheCommandCantBeWritten(): Promise<void> {
    using product = new ProductFile();
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    writeFileSync(join(directory.path, "command"), "");
    const registry = new ProviderKindRegistry();
    const adapter = new MentioningAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: null }));
    const provider = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      { kind: MentioningAdapter.id, label: "Work", profileDir: join(directory.path, "profile") }, ShellClients.mainProcess));
    const alice = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Alice", "Alice", provider.id, Harness.Provider, null, null).toJson()));

    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend", new MessageSendParams(chat.id, "@Alice start", null, null, [], [alice.id]).toJson(),
      ShellClients.mainProcess);
    await ended;
    await part.deactivateAsync();

    Assert.areEqual(Resources.formatTeammateInstructions("Alice", null, true, null, new ChatScratchFolders(directory.path).pathOf(chat.id)), adapter.instructions[0]);
    Assert.isFalse(existsSync(join(directory.path, "command", product.slug)));
    Assert.areEqual("TEAMRUN_SENDER_TOKEN", Object.keys(adapter.environments[0] ?? {}).join(","));
    Assert.isTrue(context.lines.some(t => /^Teammates can't reach other chats: TeamRun's command for them could not be written \(Error E[A-Z]+\)\.$/.test(t)),
      context.lines.join("\n"));
  }

  @TestMethod
  public async keepsTheComputerAwakeWhileATeammateRepliesAndLetsItSleepOnceTheReplyEnds(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(new MentioningAdapter());
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path })).readString("id");
    const chat = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project, title: null })).readString("id");
    const provider = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      { kind: MentioningAdapter.id, label: "Work", profileDir: join(directory.path, "profile") }, ShellClients.mainProcess)).readString("id");
    const alice = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Alice", "Alice", provider, Harness.Provider, null, null).toJson())).readString("id");
    const before = [...context.awakeAsks];

    const begun = context.whenWorkBegins();
    const asleep = context.whenAwakeEnds();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend", new MessageSendParams(chat, "@Alice start", null, null, [], [alice]).toJson(),
      ShellClients.mainProcess);
    await begun;
    const during = [...context.openAwake];
    try {
      if (during.length > 0)
        await asleep;
    } finally {
      await part.deactivateAsync();
    }

    Assert.areEqual("", before.join(","));
    Assert.areEqual(RuntimeResources.replyAwake, during.join(","));
    Assert.areEqual(RuntimeResources.replyAwake, context.awakeAsks.join(","));
    Assert.areEqual(0, context.openAwake.size);
  }

  @TestMethod
  public async servesItsToolsToATeammatesTurnThroughDesktopCoresRegistryAndItsEndpoint(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const moduleFolder = join(directory.path, "modules", "teamrun");
    mkdirSync(moduleFolder, { recursive: true });
    const references = { readAsync: () => Promise.resolve(null), canReadAsync: () => Promise.resolve(true) };
    const context = new RecordingPartContext(moduleFolder, database, moduleFolder,
      new Map<string, object>([...checkpoints.services, ["git-github.references", references]]));
    const registry = new ProviderKindRegistry();
    const adapter = new ToolCallingAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = Project.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Release" }));
    adapter.chatId = chat.id;
    adapter.issue = "noldova-com/app#12";

    const providerId = await RuntimePartTests.providerIdAsync(context, ToolCallingAdapter.id, directory.path);
    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "List them", providerId)).toJson(), ShellClients.mainProcess);
    await ended;
    const worker = RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.teammateList", null))[0]?.readString("id");
    const afterTurn = await RuntimePartTests.toolsOf(adapter).host.callToolAsync("teamrun_list_projects", {}, new AbortController().signal);
    await part.deactivateAsync();

    const [listed, projects, chats, messages, approvals, pending, missing, invalid, foreign] = adapter.answers;
    Assert.isTrue(JSON.stringify(adapter.answers.at(-1)).includes("noldova-com/app#12 isn't there"), JSON.stringify(adapter.answers.at(-1)));
    Assert.areEqual(JSON.stringify(["teamrun_add_chat_folder", "teamrun_add_teammate_to_chat", "teamrun_archive_chat", "teamrun_attach_chat_folder", "teamrun_cancel_reminder", "teamrun_cancel_replies", "teamrun_canvas_add_artboard", "teamrun_canvas_arrange", "teamrun_canvas_create", "teamrun_canvas_read", "teamrun_canvas_revise_artboard", "teamrun_check_provider", "teamrun_close_panel",
      "teamrun_create_chat", "teamrun_create_organization", "teamrun_create_teammate", "teamrun_create_unit", "teamrun_create_unit_type", "teamrun_delete_chat", "teamrun_delete_organization", "teamrun_delete_teammate", "teamrun_delete_unit", "teamrun_delete_unit_type", "teamrun_edit_page", "teamrun_flag_for_person", "teamrun_forget_project", "teamrun_give_issue", "teamrun_list_approvals",
      "teamrun_list_chats", "teamrun_list_messages", "teamrun_list_pages", "teamrun_list_projects", "teamrun_list_providers", "teamrun_list_reminders", "teamrun_list_teammates", "teamrun_message_report", "teamrun_move_chat", "teamrun_move_command_to_background", "teamrun_move_organization", "teamrun_move_teammates", "teamrun_move_unit",
      "teamrun_open_panel", "teamrun_open_project", "teamrun_organization_place", "teamrun_own_settings", "teamrun_place_teammate", "teamrun_propose_automation", "teamrun_read_content", "teamrun_read_cut", "teamrun_read_organization", "teamrun_read_page", "teamrun_remove_chat_folder", "teamrun_remove_flag", "teamrun_remove_teammate_from_chat", "teamrun_remove_teammate_from_organization", "teamrun_rename_chat", "teamrun_rename_organization", "teamrun_rename_unit_type", "teamrun_reset_session", "teamrun_run_in_background",
      "teamrun_send_message", "teamrun_set_chat_settings", "teamrun_show_page", "teamrun_start_sub_agent", "teamrun_stop_sub_agent", "teamrun_unarchive_chat", "teamrun_update_teammate", "teamrun_update_unit", "teamrun_wait_sub_agents"]),
      JSON.stringify(RuntimePartTests.itemsOf(listed).map(t => t.readString("name")).sort()));
    const described = RuntimePartTests.itemsOf(listed).find(t => t.readString("name") === "teamrun_list_messages");
    const checking = RuntimePartTests.itemsOf(listed).find(t => t.readString("name") === "teamrun_check_provider");
    Assert.isDefined(described, "teamrun_list_messages was not listed.");
    Assert.isDefined(checking, "teamrun_check_provider was not listed.");
    Assert.areEqual("List messages", described.readString("title"));
    Assert.areEqual(JSON.stringify({ readOnlyHint: true, destructiveHint: false, openWorldHint: false }),
      JSON.stringify(described.readObject("annotations").toJson()));
    Assert.areEqual(JSON.stringify({ readOnlyHint: false, destructiveHint: false, openWorldHint: true }),
      JSON.stringify(checking.readObject("annotations").toJson()));
    Assert.areEqual(JSON.stringify(["chat_id"]), JSON.stringify(described.readObject("inputSchema").readStringArray("required")));
    Assert.isTrue(RuntimePartTests.textOf(projects).startsWith(`${project.id}  `), RuntimePartTests.textOf(projects));
    Assert.areEqual([`${chat.id}  Release  teammates: Worker 1  replying  main folder: ${project.rootPath}`,
      "  Worker 1: provider Work; last ran model model, effort high", "Worker 1's own: provider Work"].join("\n"), RuntimePartTests.textOf(chats));
    Assert.isTrue(RuntimePartTests.textOf(messages).includes("List them"), RuntimePartTests.textOf(messages));
    Assert.isFalse(JsonReader.fromValue(messages).readBoolean("isError"));
    Assert.areEqual("(none)", RuntimePartTests.textOf(approvals));
    Assert.areEqual("(none)", RuntimePartTests.textOf(pending));
    Assert.isTrue(JsonReader.fromValue(missing).readBoolean("isError"));
    Assert.isTrue(RuntimePartTests.textOf(missing).startsWith("Refused (teamrun.notFound): "), RuntimePartTests.textOf(missing));
    Assert.isTrue(RuntimePartTests.textOf(invalid).startsWith("Refused"), RuntimePartTests.textOf(invalid));
    Assert.areEqual("Refused: TeamRun's MCP server serves only TeamRun's, Terminal's, computer use's, the Browser's and the Git modules' tools, not checkpoints_list.", RuntimePartTests.textOf(foreign));
    Assert.isTrue(RuntimePartTests.textOf(afterTurn).startsWith("Unavailable"), RuntimePartTests.textOf(afterTurn));
    Assert.areEqual(JSON.stringify(["browser_click", "browser_console", "browser_navigate", "browser_press_key", "browser_screenshot", "browser_snapshot", "browser_type",
      "browser_wait_for", "computer_batch", "computer_click", "computer_drag", "computer_key", "computer_list_apps", "computer_list_displays", "computer_move",
      "computer_read_window", "computer_request_apps", "computer_screenshot", "computer_scroll", "computer_type", "computer_zoom",
      "git_branches", "git_commit", "git_create_branch", "git_diff", "git_github_pr_checks", "git_github_pr_create", "git_github_read", "git_log", "git_pull", "git_push",
      "git_stage", "git_status", "git_switch_branch", "git_unstage", "teamrun_add_chat_folder", "teamrun_add_teammate_to_chat", "teamrun_answer_person", "teamrun_archive_chat", "teamrun_attach_chat_folder", "teamrun_cancel_reminder", "teamrun_cancel_replies", "teamrun_canvas_add_artboard", "teamrun_canvas_arrange", "teamrun_canvas_create", "teamrun_canvas_read", "teamrun_canvas_revise_artboard", "teamrun_close_panel", "teamrun_create_chat", "teamrun_create_organization",
      "teamrun_create_teammate", "teamrun_create_unit", "teamrun_create_unit_type", "teamrun_delete_chat", "teamrun_delete_organization", "teamrun_delete_teammate", "teamrun_delete_unit", "teamrun_delete_unit_type", "teamrun_edit_page", "teamrun_flag_for_person", "teamrun_forget_project", "teamrun_give_issue", "teamrun_list_approvals", "teamrun_list_chats", "teamrun_list_messages", "teamrun_list_pages",
      "teamrun_list_projects", "teamrun_list_providers", "teamrun_list_reminders", "teamrun_list_teammates", "teamrun_message_report", "teamrun_move_chat", "teamrun_move_command_to_background", "teamrun_move_organization", "teamrun_move_teammates", "teamrun_move_unit", "teamrun_open_panel", "teamrun_open_project",
      "teamrun_organization_place", "teamrun_own_settings", "teamrun_place_teammate", "teamrun_propose_automation", "teamrun_read_content",
      "teamrun_read_cut", "teamrun_read_organization", "teamrun_read_page",
      "teamrun_remove_chat_folder", "teamrun_remove_flag", "teamrun_remove_teammate_from_chat", "teamrun_remove_teammate_from_organization", "teamrun_rename_chat", "teamrun_rename_organization", "teamrun_rename_unit_type", "teamrun_reset_session", "teamrun_send_message", "teamrun_set_chat_settings", "teamrun_show_page", "teamrun_start_sub_agent", "teamrun_stop_sub_agent", "teamrun_take_waiting_messages",
      "teamrun_unarchive_chat", "teamrun_update_teammate", "teamrun_update_unit", "teamrun_wait_sub_agents", "terminal_close", "terminal_interrupt",
      "terminal_list", "terminal_open", "terminal_read", "terminal_run", "terminal_write"]),
    JSON.stringify([...RuntimePartTests.toolsOf(adapter).approvedTools].sort()));
    const session = context.tools.sessions[0];
    Assert.isDefined(session, "The part opened no tool session.");
    Assert.areEqual(`${chat.id}/${worker}`, session.scope);
    Assert.areEqual(JSON.stringify({ "terminal.folder": project.rootPath, "terminal.shared": [], "terminal.owner": `teamrun.chat/${chat.id}`,
      "git.folder": project.rootPath, page: chat.id, profileKey: project.id, agentName: "Worker 1" }),
      JSON.stringify(session.bindings));
    const endpoint = RuntimePartTests.toolsOf(adapter).endpoint;
    Assert.isNotNull(endpoint);
    Assert.isTrue(/^http:\/\/127\.0\.0\.1:[1-9]\d*\/mcp$/.test(endpoint.url), endpoint.url);
  }

  @TestMethod
  public async startsWithoutItsEndpointAndLogsWhyWhenItCantListen(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const moduleFolder = join(directory.path, "modules", "teamrun");
    mkdirSync(moduleFolder, { recursive: true });
    const context = new RecordingPartContext(moduleFolder, database, moduleFolder, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ToolCallingAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3", undefined, t => new McpHttpEndpoint(t, new RefusingServer()));
    await part.activateAsync(context);
    const projectId = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path })).readString("id");
    const chatId = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId, title: "Release" })).readString("id");
    adapter.chatId = chatId;

    const providerId = await RuntimePartTests.providerIdAsync(context, ToolCallingAdapter.id, directory.path);
    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chatId, "List them", providerId)).toJson(), ShellClients.mainProcess);
    await ended;
    await part.deactivateAsync();

    Assert.isNull(RuntimePartTests.toolsOf(adapter).endpoint);
    Assert.areEqual(JSON.stringify(["teamrun_close_panel", "teamrun_open_panel"]),
      JSON.stringify(RuntimePartTests.toolsOf(adapter).approvedTools.filter(t => t.endsWith("_panel")).sort()));
    Assert.isTrue(RuntimePartTests.textOf(adapter.answers[1]).startsWith(`${projectId}  `), RuntimePartTests.textOf(adapter.answers[1]));
    const refused = "TeamRun's MCP endpoint could not listen, so every teammate's turn fails, saying so, until TeamRun restarts (Error).";
    Assert.areEqual(1, context.lines.filter(t => t === refused).length, context.lines.join("\n"));
  }

  @TestMethod
  public async makesItsEndpointEvenWhenTheEnvironmentAsksForTheOffSwitchTheBridgeHad(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const moduleFolder = join(directory.path, "modules", "teamrun");
    mkdirSync(moduleFolder, { recursive: true });
    const context = new RecordingPartContext(moduleFolder, database, moduleFolder, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ToolCallingAdapter();
    registry.register(adapter);
    let made = 0;
    process.env["TEAMRUN_MCP_ENDPOINT"] = "off";
    try {
      const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3", undefined, t => {
        made += 1;
        return new McpHttpEndpoint(t);
      });
      await part.activateAsync(context);
      const projectId = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path })).readString("id");
      const chatId = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId, title: "Release" })).readString("id");
      adapter.chatId = chatId;

      const providerId = await RuntimePartTests.providerIdAsync(context, ToolCallingAdapter.id, directory.path);
      const ended = context.whenRepliesEnd();
      await RuntimePartTests.callAsync(context, "teamrun.messageSend",
        (await RuntimePartTests.toTeammateAsync(context, chatId, "List them", providerId)).toJson(), ShellClients.mainProcess);
      await ended;
      await part.deactivateAsync();

      Assert.areEqual(1, made);
      Assert.isNotNull(RuntimePartTests.toolsOf(adapter).endpoint);
      Assert.isFalse(context.lines.some(t => t.includes("TEAMRUN_MCP_ENDPOINT")), context.lines.join("\n"));
      Assert.isTrue(RuntimePartTests.textOf(adapter.answers[1]).startsWith(`${projectId}  `), RuntimePartTests.textOf(adapter.answers[1]));
    }
    finally {
      delete process.env["TEAMRUN_MCP_ENDPOINT"];
    }
  }

  @TestMethod
  public async asksThePersonOnTheTurnsReplyForAnotherModulesPermissionRequestThroughDesktopCoreKeepingNoSecret(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new PermissionAdapter(context);
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    context.tools.registry.register("notes", new ToolDescriptor(RuntimePartTests.notesTool, ["notes_delete"]),
      new RecordingTool(async t => new ToolResult([ToolContent.fromText((await t.requestPermissionAsync(RuntimePartTests.notesRequest)).decision, null)])),
      ["notes_delete"], context.log);
    const created: JsonValue[] = [];
    context.onPublished = (name, payload) => {
      if (name !== "teamrun.approvalCreated")
        return;
      created.push(payload);
      void RuntimePartTests.methodOf(context, "teamrun.approvalDecide").handleAsync(new RequestContext(ShellClients.mainProcess,
        { approvalId: JsonReader.fromValue(payload).readString("id"), optionId: "allowOnce" }, new AbortController().signal, 3));
    };
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Notes" }));

    const providerId = await RuntimePartTests.providerIdAsync(context, PermissionAdapter.id, directory.path);
    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "Tidy the notes", providerId)).toJson(), ShellClients.mainProcess);
    await ended;
    await part.deactivateAsync();

    Assert.areEqual("AllowedOnce", adapter.answer);
    Assert.areEqual(1, created.length);
    const approval = JsonReader.fromValue(created[0]).toJson();
    Assert.areEqual(ApprovalKind.Permission, approval["kind"]);
    Assert.areEqual("notes.deleteItem", approval["nativeKind"]);
    Assert.areEqual("Delete the note Groceries", approval["summary"]);
    Assert.areEqual(JSON.stringify({ module: "notes", subject: "item-1", risk: "High", details: [{ label: "Token", kind: "Secret", value: null }] }),
      JSON.stringify(approval["payload"]));
    Assert.isFalse(JSON.stringify([...context.published.values()]).includes("not-kept"));
    Assert.isFalse(JSON.stringify(database.readAll("SELECT json FROM approvals")).includes("not-kept"));
  }

  @TestMethod
  public async answersNoPermissionRequestListsNoGrantAndSaysWhyWhenTheAppNamesAnotherPermissionsModule(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services, "notes");
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");

    await part.activateAsync(context);
    const served = context.methods.has("teamrun.messageSend");
    const grants = await context.methods.get("teamrun.computerUseGrantList")?.handleAsync(
      new RequestContext("cli", null, new AbortController().signal, 2)).then(() => null, (t: unknown) => t);
    await part.deactivateAsync();

    Assert.isTrue(served);
    Assert.areEqual(1, context.lines.filter(t => t === "TeamRun answers no permission requests, since it isn't this app's permissions module.").length);
    Assert.isInstanceOf(grants, MethodFailureException);
    Assert.areEqual(FailureCode.UnknownMethod, grants instanceof MethodFailureException ? grants.failure.code : null);
  }

  @TestMethod
  public async listsTheAppsAndScreenTheCenterRemembersForItsChatsAndRevokesOneThroughItAsTheAppsPermissionsModule(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const store = new RememberedPermissionStore(shell.database);
    context.tools.center.open(store);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");

    await part.activateAsync(context);
    const project = Project.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = Chat.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Release notes" }));
    const scope = Resources.formatToolScope(chat.id, null);
    await store.remember("computer-use", "computer-use.controlApp", "com.example.notes", scope, PermissionDecision.AllowedAlways);
    await store.remember("computer-use", "computer-use.controlScreen", "screen", scope, PermissionDecision.AllowedAlways);
    const listed = RuntimePartTests.grantsOf(await RuntimePartTests.callAsync(context, "teamrun.computerUseGrantList", null));
    const revoked = await RuntimePartTests.callAsync(context, "teamrun.computerUseGrantRevoke", { grantId: listed.find(t => t.app !== null)?.id ?? null });
    const left = RuntimePartTests.grantsOf(await RuntimePartTests.callAsync(context, "teamrun.computerUseGrantList", null));
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify([[chat.id, "Release notes", "com.example.notes"], [chat.id, "Release notes", null]]),
      JSON.stringify(listed.map(t => [t.chatId, t.chatTitle, t.app]).toSorted((a, b) => String(a[2]).localeCompare(String(b[2])))));
    Assert.isTrue(listed.every(t => Object.isNull(t.appName)));
    Assert.isNull(revoked);
    Assert.areEqual(JSON.stringify([null]), JSON.stringify(left.map(t => t.app)));
    Assert.isNull(store.find("computer-use", "computer-use.controlApp", "com.example.notes", scope));
    Assert.areEqual(PermissionDecision.AllowedAlways, store.find("computer-use", "computer-use.controlScreen", "screen", scope));
  }

  @TestMethod
  public async namesEachAllowedAppThroughComputerUsesAppsServiceWhenItFindsOne(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const apps = new FakeComputerUseApps();
    apps.descriptions.set("com.example.notes", { name: "Notes", icon: Uint8Array.of(0x89, 0x50, 0x4e, 0x47) });
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    context.publishService("computer-use.apps", apps);
    const store = new RememberedPermissionStore(shell.database);
    context.tools.center.open(store);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");

    await part.activateAsync(context);
    const project = Project.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = Chat.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Release notes" }));
    const scope = Resources.formatToolScope(chat.id, null);
    await store.remember("computer-use", "computer-use.controlApp", "com.example.notes", scope, PermissionDecision.AllowedAlways);
    await store.remember("computer-use", "computer-use.controlScreen", "screen", scope, PermissionDecision.AllowedAlways);
    const listed = RuntimePartTests.grantsOf(await RuntimePartTests.callAsync(context, "teamrun.computerUseGrantList", null));
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify([["com.example.notes", "Notes", "iVBORw=="], [null, null, null]]),
      JSON.stringify(listed.map(t => [t.app, t.appName, t.appIcon]).toSorted((a, b) => String(a[0]).localeCompare(String(b[0])))));
    Assert.areEqual("com.example.notes", apps.described.join(","));
  }

  @TestMethod
  public async namesEachAllowedAppByItsIdentityWhenWhatItFindsAsTheAppsServiceHasAnotherShape(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, new Map([...checkpoints.services, ["computer-use.apps", { describe: "Notes" }]]));
    const store = new RememberedPermissionStore(shell.database);
    context.tools.center.open(store);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");

    await part.activateAsync(context);
    const project = Project.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = Chat.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Release notes" }));
    await store.remember("computer-use", "computer-use.controlApp", "com.example.notes", Resources.formatToolScope(chat.id, null), PermissionDecision.AllowedAlways);
    const listed = RuntimePartTests.grantsOf(await RuntimePartTests.callAsync(context, "teamrun.computerUseGrantList", null));
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify([["com.example.notes", null, null]]), JSON.stringify(listed.map(t => [t.app, t.appName, t.appIcon])));
  }

  @TestMethod
  public async refusesToActivateBesideAnotherAnswererAndRemovesItsOwnOnDeactivation(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const other: IPermissionAnswerer = { answerAsync: () => Promise.resolve(PermissionDecision.Denied) };
    const registered = context.permissions.registerAnswerer(other);

    const refused = await part.activateAsync(context).then(() => null, (t: unknown) => t);
    registered[Symbol.dispose]();
    await part.activateAsync(context);
    Assert.throws(() => context.permissions.registerAnswerer(other), AnswererRegisteredException);
    await part.deactivateAsync();
    const afterwards = context.permissions.registerAnswerer(other);
    afterwards[Symbol.dispose]();

    Assert.isInstanceOf(refused, RegistrationException);
  }

  @TestMethod
  public async listsTheProvidersAndTheTeammatesByNameThroughItsToolsIgnoringCaseWithAnAccentedNameBesideItsLetter(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const moduleFolder = join(directory.path, "modules", "teamrun");
    mkdirSync(moduleFolder, { recursive: true });
    const context = new RecordingPartContext(moduleFolder, database, moduleFolder, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ToolCallingAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Release" }));
    adapter.chatId = chat.id;
    const providerIds: string[] = [];
    for (const label of ["zeta", "Émile", "bob", "Alice", "edgar"])
      providerIds.push((IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
        new ProviderCreateParams(ToolCallingAdapter.id, label, join(directory.path, "profiles", label)).toJson(), ShellClients.mainProcess))).id);
    const [providerId] = providerIds;
    Assert.isDefined(providerId, "No provider was created.");
    for (const name of ["zoe", "Émile", "bob", "Alice", "edgar"])
      await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
        new TeammateCreateParams(name, null, providerId, Harness.Provider, null, null).toJson());

    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "List them", providerId)).toJson(), ShellClients.mainProcess);
    await ended;
    await part.deactivateAsync();

    const [providers, teammates] = adapter.answers.slice(-2);
    const column = (answer: unknown, index: number): string => RuntimePartTests.textOf(answer).split("\n").filter(t => !t.startsWith(" ")).map(t => t.split("  ")[index]).join();
    Assert.areEqual(["Alice", "bob", "edgar", "Émile", "zeta"].join(), column(providers, 2));
    Assert.areEqual(["Alice", "bob", "edgar", "Émile", "Worker 6", "zoe"].join(), column(teammates, 1));
  }

  private static itemsOf(value: unknown): readonly JsonReader[] {
    return JsonReader.fromValue({ items: value }).readObjectArray("items");
  }

  private static methodOf(context: RecordingPartContext, method: string): IMethodHandler {
    const handler = context.methods.get(method);
    Assert.isDefined(handler, `The part did not register ${method}.`);
    return handler;
  }

  private static valueOf(result: ToolResult): string {
    const content = result.content[0];
    Assert.isDefined(content, "The tool's result had no content.");
    return content.value;
  }

  private static textOf(answer: unknown): string {
    const content = JsonReader.fromValue(answer).readObjectArray("content")[0];
    Assert.isDefined(content, "The answer had no content.");
    return content.readString("text");
  }

  @TestMethod
  @TestData(ShellClients.commandLine)
  @TestData("module/teamrun")
  @TestData("teamrun.tools")
  public async takesWhatAProviderOrASharedServerRunsOnlyFromTheAppsMainProcessAndAProvidersNameFromAnyClient(client: string): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(new MentioningAdapter());
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const profileDir = join(directory.path, "profile");
    const provider = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      { kind: MentioningAdapter.id, label: "Work", profileDir }, ShellClients.mainProcess));
    const server = { name: "tools", command: join(directory.path, "server"), arguments: [], secrets: [] };

    const calls: readonly [string, JsonObject][] = [
      ["teamrun.providerUpdate", { providerId: provider.id, label: "Work", profileDir: join(directory.path, "other") }],
      ["teamrun.providerUpdate", { providerId: provider.id, label: "Work", profileDir, ownMcpServers: false }],
      ["teamrun.acpLocalCommandAdd", server], ["teamrun.sharedMcpServerCreate", server],
      ["teamrun.sharedMcpServerUpdate", { serverId: "s1", definition: server }],
      ["teamrun.sharedMcpProviderSet", { serverId: "s1", providerId: provider.id, on: true }],
      ["teamrun.sharedMcpTeammateSet", { serverId: "s1", teammateId: "t1", setting: "on" }],
      ["teamrun.sharedMcpSecretSet", { serverId: "s1", variable: "TOKEN", reference: "teamrun.outsideToken" }],
      ["teamrun.apiKeyCreate", { vendor: "Anthropic", label: "Work", reference: `teamrun.apiKey${"0".repeat(32)}` }],
      ["teamrun.apiKeyRename", { apiKeyId: "k1", label: "Home" }],
      ["teamrun.apiKeyRemove", { apiKeyId: "k1" }],
      ["teamrun.providerApiKeySet", { providerId: provider.id, apiKeyId: null }],
      ["teamrun.providerCreate", { kind: MentioningAdapter.id, label: "Chosen", profileDir: join(directory.path, "chosen") }]
    ];
    const codes = await Promise.all(calls.map(([method, payload]) => RuntimePartTests.failureCodeAsync(context, method, payload, client)));
    const renamed = Provider.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerUpdate",
      { providerId: provider.id, label: "Home", profileDir: join(directory.path, ".", "profile"), ownMcpServers: true }, client));
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify(calls.map(() => FailureCode.Unauthorized)), JSON.stringify(codes));
    Assert.areEqual("Home", renamed.label);
  }

  @TestMethod
  @TestData(ShellClients.commandLine)
  @TestData("module/teamrun")
  @TestData("teamrun.tools")
  public async movesScratchFilesToTheSystemsTrashOnlyForTheAppsMainProcess(client: string): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    context.trash.answer("moveAsync", () => Promise.resolve());
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const chat = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: null, title: null }));
    const chatId = chat.readNonBlankString("id");
    const folder = join(directory.path, "scratch", chatId);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "notes.md"), "notes");
    const clean: JsonObject = { chatId, names: ["notes.md"] };

    const refused = await RuntimePartTests.failureCodeAsync(context, "teamrun.chatScratchClean", clean, client);
    const askedBefore = context.trash.callsOf("moveAsync").length;
    const answer = await RuntimePartTests.callAsync(context, "teamrun.chatScratchClean", clean, ShellClients.mainProcess);
    await part.deactivateAsync();

    Assert.areEqual(FailureCode.Unauthorized, refused);
    Assert.areEqual(0, askedBefore);
    Assert.areEqual(JSON.stringify([[folder, "notes.md"]]), JSON.stringify(context.trash.callsOf("moveAsync")));
    Assert.areEqual(JSON.stringify({ moved: ["notes.md"], refused: [] }), JSON.stringify(answer));
  }

  @TestMethod
  public async cleansFilesWithoutAChatOnlyForTheAppsMainProcessAndLeavesWhatWasWrittenSinceTheStart(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    context.trash.answer("moveAsync", () => Promise.resolve());
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const folder = join(directory.path, "pages", "gone");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "a.html"), "page");
    const clean: JsonObject = { kind: "Pages", names: ["gone"] };
    const goneId = "0193f2c4-7a51-7d3e-9b10-5c2f8e6a4d01";

    const refused = await RuntimePartTests.failureCodeAsync(context, "teamrun.unusedFilesClean", clean, ShellClients.commandLine);
    const read = await RuntimePartTests.callAsync(context, "teamrun.unusedFilesRead", { kind: "Pages" });
    const answer = await RuntimePartTests.callAsync(context, "teamrun.unusedFilesClean", clean, ShellClients.mainProcess);
    const listed = await RuntimePartTests.callAsync(context, "teamrun.unusedCheckpointsList", null);
    const refusedDelete = await RuntimePartTests.failureCodeAsync(context, "teamrun.unusedCheckpointsDelete", { id: goneId }, ShellClients.commandLine);
    const refusedFinish = await RuntimePartTests.failureCodeAsync(context, "teamrun.unusedCheckpointsFinish", { id: goneId }, ShellClients.commandLine);
    const deleted = await RuntimePartTests.callAsync(context, "teamrun.unusedCheckpointsDelete", { id: goneId }, ShellClients.mainProcess);
    await part.deactivateAsync();

    Assert.areEqual(FailureCode.Unauthorized, refused);
    Assert.areEqual(JSON.stringify({ kind: "Pages", path: join(directory.path, "pages"), items: [] }), JSON.stringify(read));
    Assert.areEqual(JSON.stringify({ moved: [], refused: [] }), JSON.stringify(answer));
    Assert.areEqual("[]", JSON.stringify(listed));
    Assert.areEqual(FailureCode.Unauthorized, refusedDelete);
    Assert.areEqual(FailureCode.Unauthorized, refusedFinish);
    Assert.areEqual(JSON.stringify({ outcome: "Deleted", notPutBack: [], leftFolders: [] }), JSON.stringify(deleted));
    Assert.areEqual(0, context.trash.callsOf("moveAsync").length);
  }

  @TestMethod
  @TestData(ShellClients.commandLine)
  @TestData("module/teamrun")
  public async takesWindowReportsAndPanelAnswersOnlyFromTheAppsMainProcess(client: string): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);

    const calls: readonly [string, JsonObject][] = [
      ["teamrun.windowFocused", { windowId: "w1", shownChatId: null }], ["teamrun.windowClosed", { windowId: "w1" }],
      ["teamrun.panelAnswered", { requestId: "r1" }]
    ];
    const errors = await Promise.all(calls.map(([method, payload]) => RuntimePartTests.methodOf(context, method).handleAsync(
      new RequestContext(client, payload, new AbortController().signal, 2)).then(() => null, (t: unknown) => t)));
    await part.deactivateAsync();

    Assert.isTrue(errors.every(t => t instanceof MethodFailureException && t.failure.code === FailureCode.Unauthorized));
  }

  @TestMethod
  @TestData(ShellClients.commandLine)
  @TestData("module/teamrun")
  @TestData("teamrun.tools")
  public async takesAChatsModesPlanFirstPlanApprovalsAndResponderOnlyFromTheAppsMainProcess(client: string): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);

    const calls: readonly [string, JsonObject][] = [
      ["teamrun.chatSetMemberMode", { conversationId: "c1", teammateId: "t1", mode: "bypassPermissions" }],
      ["teamrun.chatSetPlanFirst", { conversationId: "c1", teammateId: "t1", planFirst: false }],
      ["teamrun.messageApprovePlan", { messageId: "m1" }],
      ["teamrun.messageCommandMove", { messageId: "m1", sequence: 0 }],
      ["teamrun.chatResponderSet", { conversationId: "c1", responder: null, clearSession: false }]
    ];
    const codes = await Promise.all(calls.map(([method, payload]) => RuntimePartTests.failureCodeAsync(context, method, payload, client)));
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify(calls.map(() => FailureCode.Unauthorized)), JSON.stringify(codes));
  }

  @TestMethod
  public async marksASendWithoutASenderTokenFromAnotherClientAsTheCommandLinesAndAsksBeforeItStartsATeammateInAModeThatAllowsMore(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    const registry = new ProviderKindRegistry();
    const adapter = new CommandModeAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const asked: string[] = [];
    context.onPublished = (name, payload) => {
      if (name !== "teamrun.approvalCreated")
        return;
      const approval = JsonReader.fromValue(payload);
      asked.push(approval.readString("nativeKind"));
      void context.methods.get("teamrun.approvalDecide")?.handleAsync(new RequestContext(ShellClients.mainProcess,
        { approvalId: approval.readString("id"), optionId: "deny" }, new AbortController().signal, 3));
    };
    const project = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path })).readString("id");
    const chat = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project, title: "Work" })).readString("id");
    const providerId = await RuntimePartTests.providerIdAsync(context, CommandModeAdapter.id, directory.path);
    const bo = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Bo", null, providerId, Harness.Provider, null, null, null, "all").toJson(), ShellClients.mainProcess)).readString("id");
    const long = "z".repeat(ProtocolResources.contentClipLength * 2);
    const send = new MessageSendParams(chat, `@Bo tidy up ${long}`, null, null, [], [bo]).toJson();

    let ended = context.whenRepliesEnd();
    const reply = JSON.stringify(await RuntimePartTests.callAsync(context, "teamrun.messageSend", send, ShellClients.commandLine));
    await ended;
    const askedFromCommandLine = asked.length;
    ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend", send, ShellClients.mainProcess);
    await ended;
    await adapter.woken.promise;
    const shown = await RuntimePartTests.callAsync(context, "teamrun.messageList", new MessageListParams(chat, null).toJson(), ShellClients.mainProcess);
    const messages = (Array.isArray(shown) ? shown : []).map((t: unknown) => Message.fromJson(t));
    await part.deactivateAsync();

    const senders = messages.map(t => Object.isNull(t.sender) ? null : t.sender.toJson());
    const written = JSON.stringify(messages.map(t => t.toJson()));
    Assert.areEqual(JSON.stringify([1, ["teamrun.handOff"]]), JSON.stringify([askedFromCommandLine, asked]));
    Assert.areEqual(JSON.stringify([MessageSender.fromCommandLine(chat).toJson(), null, null, null]), JSON.stringify(senders));
    Assert.areEqual(JSON.stringify([MessageStatus.Completed, MessageStatus.Completed]), JSON.stringify(messages.slice(2).map(t => t.status)));
    Assert.isTrue(written.includes("you didn't allow a message from the command line"), written);
    Assert.isTrue(reply.length < ProtocolResources.contentClipLength && !reply.includes(long), `${reply.length}`);
  }

  @TestMethod
  public async marksAWaitingMessageAsFromOutsideOnceAClientOtherThanTheMainProcessAddsOrEditsIt(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(new CommandModeAdapter());
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: null }));
    const send = new MessageSendParams(chat.id, "To nobody", null, null, [], [], "teammate-gone");

    let failed = RuntimePartTests.waitingFailed(context);
    const added = WaitingMessage.fromJson(await RuntimePartTests.callAsync(context, "teamrun.waitingMessageAdd",
      new WaitingMessageAddParams(send, MessageDelivery.Queue).toJson(), ShellClients.mainProcess));
    await failed;
    failed = RuntimePartTests.waitingFailed(context);
    const theirs = WaitingMessage.fromJson(await RuntimePartTests.callAsync(context, "teamrun.waitingMessageEdit",
      new WaitingMessageEditParams(added.id, send).toJson(), ShellClients.commandLine));
    await failed;
    failed = RuntimePartTests.waitingFailed(context);
    const outside = WaitingMessage.fromJson(await RuntimePartTests.callAsync(context, "teamrun.waitingMessageAdd",
      new WaitingMessageAddParams(send, MessageDelivery.Queue).toJson(), ShellClients.commandLine));
    await failed;
    await part.deactivateAsync();

    Assert.areEqual("false,true,true", [added.fromOutside, theirs.fromOutside, outside.fromOutside].join(","));
  }

  @TestMethod
  public async answersTheCommandLineAddingOrEditingAWaitingMessageWithItsLongTextClipped(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(new CommandModeAdapter());
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }) as { id: string };
    const chat = await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: null }) as { id: string };
    const long = "z".repeat(ProtocolResources.contentClipLength * 2);
    const send = new MessageSendParams(chat.id, `To nobody ${long}`, null, null, [], [], "teammate-gone");

    let failed = RuntimePartTests.waitingFailed(context);
    const added = await RuntimePartTests.callAsync(context, "teamrun.waitingMessageAdd", new WaitingMessageAddParams(send, MessageDelivery.Queue).toJson(),
      ShellClients.commandLine);
    await failed;
    failed = RuntimePartTests.waitingFailed(context);
    const edited = await RuntimePartTests.callAsync(context, "teamrun.waitingMessageEdit",
      new WaitingMessageEditParams(WaitingMessage.fromJson(added).id, send).toJson(), ShellClients.commandLine);
    await failed;
    await part.deactivateAsync();

    const replies = [added, edited].map(t => JSON.stringify(t));
    Assert.areEqual("true,true", replies.map(t => t.length < ProtocolResources.contentClipLength && !t.includes(long)).join(","),
      replies.map(t => t.length).join(","));
  }

  @TestMethod
  @TestData(ShellClients.commandLine)
  @TestData("module/teamrun")
  @TestData("teamrun.tools")
  public async takesATeammatesModeOnlyFromTheAppsMainProcessAndItsOtherSettingsFromAnyClient(client: string): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(new MentioningAdapter());
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const provider = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      { kind: MentioningAdapter.id, label: "Work", profileDir: join(directory.path, "profile") }, ShellClients.mainProcess));
    const created = new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null).toJson();

    const teammate = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate", created, client));
    const renamed = Teammate.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateUpdate", { teammateId: teammate.id, name: "Ada" }, client));
    const codes = await Promise.all([
      RuntimePartTests.failureCodeAsync(context, "teamrun.teammateCreate", { ...created, name: "Bob", mode: "bypassPermissions" }, client),
      RuntimePartTests.failureCodeAsync(context, "teamrun.teammateUpdate", { teammateId: teammate.id, mode: "bypassPermissions" }, client)
    ]);
    await part.deactivateAsync();

    Assert.areEqual("Ada", renamed.name);
    Assert.areEqual(JSON.stringify([FailureCode.Unauthorized, FailureCode.Unauthorized]), JSON.stringify(codes));
  }

  @TestMethod
  @TestData(ShellClients.commandLine)
  @TestData("module/teamrun")
  @TestData("teamrun.tools")
  public async takesAProvidersServerPathOnlyFromTheAppsMainProcessAndItsOtherSettingsFromAnyClient(client: string): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(new ServerPathAdapter());
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const profileDir = join(directory.path, "profile");
    const chosen = join(directory.path, "chosen-server");
    const provider = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      { kind: MentioningAdapter.id, label: "Work", profileDir }, ShellClients.mainProcess));
    const update = { providerId: provider.id, label: "Work", profileDir };

    await RuntimePartTests.callAsync(context, "teamrun.providerUpdate", { ...update, binaryPath: chosen }, ShellClients.mainProcess);
    const codes = await Promise.all([join(directory.path, "other-server"), ""].map(t =>
      RuntimePartTests.failureCodeAsync(context, "teamrun.providerUpdate", { ...update, binaryPath: t }, client)));
    const renamed = Provider.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerUpdate", { ...update, label: "Home" }, client));
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify([FailureCode.Unauthorized, FailureCode.Unauthorized]), JSON.stringify(codes));
    Assert.areEqual("Home", renamed.label);
    Assert.areEqual(chosen, renamed.binaryPath);
  }

  @TestMethod
  @TestData(ShellClients.commandLine)
  @TestData("module/teamrun")
  @TestData("teamrun.tools")
  public async takesAProvidersServerAddressOnlyFromTheAppsMainProcess(client: string): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(new ServerPathAdapter());
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const created = { kind: MentioningAdapter.id, label: "Ollama", profileDir: null, serverAddress: "http://127.0.0.1:11434" };
    const refusedCreate = await RuntimePartTests.failureCodeAsync(context, "teamrun.providerCreate", created, client);
    const provider = Provider.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate", created, ShellClients.mainProcess));
    const update = { providerId: provider.id, label: "Ollama", profileDir: provider.profileDir };

    const codes = await Promise.all(["http://192.168.1.20:11434", ""].map(t =>
      RuntimePartTests.failureCodeAsync(context, "teamrun.providerUpdate", { ...update, serverAddress: t }, client)));
    const moved = Provider.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerUpdate", { ...update, serverAddress: "http://127.0.0.1:1234" },
      ShellClients.mainProcess));
    await part.deactivateAsync();

    Assert.areEqual(FailureCode.Unauthorized, refusedCreate);
    Assert.areEqual(JSON.stringify([FailureCode.Unauthorized, FailureCode.Unauthorized]), JSON.stringify(codes));
    Assert.areEqual("http://127.0.0.1:1234", moved.serverAddress);
  }

  @TestMethod
  public async refusesAReloadOfATeamRunWindowWhoseDesktopWindowClosedOrWhosePageWasReplaced(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const call = (method: string, payload: JsonObject, window: number): Promise<unknown> =>
      RuntimePartTests.methodOf(context, method).handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 2, window));
    const reload = (windowId: string): Promise<unknown> => call("teamrun.windowReload", { windowId }, 9).then(() => null, (t: unknown) => t);

    await call("teamrun.windowFocused", { windowId: "w1", shownChatId: null, focused: true, viewedChatIds: [] }, 7);
    await call("teamrun.windowFocused", { windowId: "w2", shownChatId: null, focused: false, viewedChatIds: [] }, 8);
    const open = await reload("w1");
    await call("teamrun.windowFocused", { windowId: "w3", shownChatId: null, focused: true, viewedChatIds: [] }, 7);
    await context.closeClientAsync(new ClientClosure(2, 8));
    const [replaced, closed, current] = [await reload("w1"), await reload("w2"), await reload("w3")];
    await part.deactivateAsync();

    Assert.isNull(open);
    Assert.isNull(current);
    Assert.isTrue([replaced, closed].every(t => t instanceof MethodFailureException && t.failure.code === FailureCode.NotFound));
    Assert.areEqual(JSON.stringify([{ windowId: "w1" }, { windowId: "w3" }]), JSON.stringify(context.published.get("teamrun.windowReloadRequested")));
  }

  @TestMethod
  public async reloadsAWindowAfterARestartOnceTheWindowReportsAgain(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const before = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const call = (context: RecordingPartContext, method: string, payload: JsonObject): Promise<unknown> =>
      RuntimePartTests.methodOf(context, method).handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 2, 7));
    const report = { windowId: "w1", shownChatId: null, focused: true, viewedChatIds: [] };
    await part.activateAsync(before);
    await call(before, "teamrun.windowFocused", report);
    await part.deactivateAsync();

    const after = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await part.activateAsync(after);
    const unknown = await call(after, "teamrun.windowReload", { windowId: "w1" }).then(() => null, (t: unknown) => t);
    await call(after, "teamrun.windowFocused", report);
    const reloaded = await call(after, "teamrun.windowReload", { windowId: "w1" });
    await part.deactivateAsync();

    Assert.isTrue(unknown instanceof MethodFailureException && unknown.failure.code === FailureCode.NotFound);
    Assert.isNull(reloaded);
    Assert.areEqual(JSON.stringify([{ windowId: "w1" }]), JSON.stringify(after.published.get("teamrun.windowReloadRequested")));
  }

  @TestMethod
  public async tellsAWindowItsLastDraftWriteAfterARestartWhoseSweepDropsOnlyTheWindowsDesktopForgot(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const before = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await part.activateAsync(before);
    await before.giveWindowKeysAsync(new Set(["main", "window-closed"]));
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.chatCreate", { projectId: project.id, title: null }));
    for (const [index, key] of ["main", "window-closed"].entries())
      await RuntimePartTests.callAsync(before, "teamrun.draftSave", new DraftSaveParams(chat.id, key, [], index, new DraftWriteId(key, `write-${index}`)).toJson());
    await part.deactivateAsync();
    const after = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const write = async (key: string): Promise<string> => DraftState.fromJson(await RuntimePartTests.callAsync(after, "teamrun.draftRead",
      new DraftReadParams(chat.id, key).toJson())).lastWrite?.id ?? "none";

    await part.activateAsync(after);
    const unswept = [await write("main"), await write("window-closed")];
    await after.giveWindowKeysAsync(new Set(["main"]));
    const swept = [await write("main"), await write("window-closed")];
    const state = DraftState.fromJson(await RuntimePartTests.callAsync(after, "teamrun.draftRead", new DraftReadParams(chat.id, "main").toJson()));
    await part.deactivateAsync();

    Assert.areEqual("write-0,write-1", unswept.join());
    Assert.areEqual("write-0,none", swept.join());
    Assert.areEqual("window-closed", state.draft?.text);
    Assert.areEqual(2, state.revision);
  }

  @TestMethod
  public async tellsWindowsOfTheRepliesAndStepsAnEarlierRuntimeLeftRunning(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const before = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await part.activateAsync(before);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.chatCreate", { projectId: project.id, title: null }));
    await part.deactivateAsync();
    const now = new Date().toISOString();
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const agent = new MessageDetail(0, DetailKind.SubAgent, "Explore", new SubAgent("t0", null, "Explore", null, SubAgentStatus.Running, true).toJson(), now);
    {
      await using seeding = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("seeding", directory.path)), directory.path);
      await new MessagesService(seeding).insertAsync(new Message("r1", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Running, [agent], provenance, now, now, null));
    }

    const after = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await part.activateAsync(after);
    await part.deactivateAsync();

    const updated = (after.published.get("teamrun.detailUpdated") ?? []).map(t => DetailEventPayload.fromJson(t));
    Assert.areEqual("r1 0", updated.map(t => `${t.messageId} ${t.detail.sequence}`).join());
    const [first] = updated;
    Assert.isDefined(first, "No detail was updated.");
    Assert.areEqual(SubAgentStatus.Stopped, SubAgent.fromJson(first.detail.payload).status);
    Assert.areEqual(MessageStatus.Interrupted, Message.fromJson(after.published.get("teamrun.messageUpdated")?.[0]).status);
  }

  @TestMethod
  public async searchesAndReadsEarlierMessagesThroughTheThreadOfNoldovaDesktopsDatabase(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new ReadingModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const context = new RecordingPartContext(directory.path, database, directory.path,
      new Map<string, object>([...checkpoints.services, ["git.repositories", { readRemoteAsync: () => Promise.resolve(null) }]]));
    await part.activateAsync(context);
    await database.whenEmptyAsync("earlierIssues");
    await database.whenEmptyAsync("earlierPushes");
    const earlier = database.background.splice(0);

    await RuntimePartTests.callAsync(context, "teamrun.messageSearch", { query: "nowhere", limit: 50 });
    await RuntimePartTests.callAsync(context, "teamrun.chatSearch", { query: "nowhere", limit: 50 });
    await part.deactivateAsync();

    Assert.areEqual([Resources.selectEarlierReplies, Resources.selectEarlierIssueMessages].sort().join("|"), earlier.sort().join("|"));
    Assert.areEqual([Resources.selectPhraseStep, Resources.selectChatsByTitle, Resources.selectChatsMatching].join("|"), database.background.join("|"));
    Assert.isFalse(database.own.some(t => [...earlier, ...database.background].includes(t)));
  }

  @TestMethod
  public async keepsThePlansPaneCardsAndTheirStepsAcrossARestartEvenForAReplyTheRestartInterrupts(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    const before = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await part.activateAsync(before);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.chatCreate", { projectId: project.id, title: null }));
    const now = new Date().toISOString();
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const done = new ReplyPlan([new PlanStep("Read the tests", PlanStepStatus.Completed, null), new PlanStep("Fix the bug", PlanStepStatus.Completed, null)],
      "Small fix", "# The fix", false, true);
    const running = new ReplyPlan([new PlanStep("Write the report", PlanStepStatus.Completed, null),
      new PlanStep("Run the tests", PlanStepStatus.InProgress, "Running the tests"), new PlanStep("Ship it", PlanStepStatus.Pending, null)], null);
    {
      await using seeding = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource("seeding", directory.path)), directory.path);
      const messages = new MessagesService(seeding);
      await messages.insertAsync(new Message("r1", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Plan, "The fix", done.toJson(), now)], provenance, now, now, now));
      await messages.insertAsync(new Message("r2", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Running,
        [new MessageDetail(0, DetailKind.Plan, "The report", running.toJson(), now)], provenance, now, now, null));
    }

    const listedBefore = await RuntimePartTests.plansAsync(before, chat.id);
    await part.deactivateAsync();
    const after = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await part.activateAsync(after);
    const listedAfter = await RuntimePartTests.plansAsync(after, chat.id);
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify([["r2", running.toJson()], ["r1", done.toJson()]]), listedBefore);
    Assert.areEqual(listedBefore, listedAfter);
    Assert.areEqual(MessageStatus.Interrupted, Message.fromJson(after.published.get("teamrun.messageUpdated")?.[0]).status);
  }

  @TestMethod
  public async opensAPanelThroughItsToolInTheWindowThatShowsTheCallersChat(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Release" }));
    const report = (method: string, payload: JsonObject): Promise<unknown> =>
      RuntimePartTests.methodOf(context, method).handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 2));

    await report("teamrun.windowFocused", { windowId: "mine", shownChatId: chat.id, focused: true, viewedChatIds: [chat.id] });
    await report("teamrun.windowFocused", { windowId: "last", shownChatId: null, focused: true, viewedChatIds: [] });
    const session = context.tools.openSession(`${chat.id}/default`, {});
    const called = session.callAsync("teamrun_open_panel", { panel: "Teammates" });
    const request = JsonReader.fromValue(await context.whenPublished("teamrun.panelRequested")).toJson();
    const requests = context.published.get("teamrun.panelRequested") ?? [];
    await report("teamrun.panelAnswered", { requestId: JsonReader.fromValue(request).readString("requestId"),
      windowId: JsonReader.fromValue(request).readString("windowId"), outcome: "Done" });
    const result = await called;
    const refused = await session.callAsync("teamrun_open_panel", { panel: "Terminal" });
    session.end();
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify(["mine", "Teammates", null, true]),
      JSON.stringify([request["windowId"], request["panel"], request["chatId"], request["open"]]));
    Assert.isFalse(result.isFailure);
    Assert.areEqual("Opened the panel Teammates in a TeamRun window.", RuntimePartTests.valueOf(result));
    Assert.isTrue(refused.isFailure && refused.code === ToolFailureCode.Refused);
    Assert.areEqual(1, requests.length);
  }

  @TestMethod
  public async endsTheTurnOfASessionAPartStopsSaysWhyInItsReplyAndStopsListeningOnceDeactivated(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    adapter.holds = true;
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const ended = context.whenRepliesEnd();

    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "Wait", providerId)).toJson(), ShellClients.mainProcess);
    const session = await context.tools.whenSessionOpens();
    context.tools.stopSession(session.id, "The person took over the page.");
    await ended;
    const listed = JSON.stringify(await RuntimePartTests.callAsync(context, "teamrun.messageList", new MessageListParams(chat.id, null).toJson()));
    const listening = context.tools.sessionStopListeners;
    await part.deactivateAsync();

    Assert.isTrue(listed.includes("The turn was stopped: The person took over the page."), listed);
    Assert.isTrue(listed.includes(`"status":"${MessageStatus.Cancelled}"`), listed);
    Assert.areEqual(1, listening);
    Assert.areEqual(0, context.tools.sessionStopListeners);
  }

  @TestMethod
  public async endsTheRunningReplyWhenThePersonStopsAgentsHoldsTheNextOneUntilTheyResumeAndStopsListeningOnceDeactivated(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    adapter.holds = true;
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    context.tools.stopAll("The person stopped agents.");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const params = (await RuntimePartTests.toTeammateAsync(context, chat.id, "Wait", providerId)).toJson();
    const list = new MessageListParams(chat.id, null).toJson();

    await RuntimePartTests.callAsync(context, "teamrun.messageSend", params, ShellClients.mainProcess);
    const held = JSON.stringify(await RuntimePartTests.callAsync(context, "teamrun.messageList", list));
    const sessions = context.tools.sessions.length;
    const ended = context.whenRepliesEnd();
    context.tools.resumeAll();
    await context.tools.whenSessionOpens();
    context.tools.stopAll("The person stopped agents.");
    await ended;
    const stopped = JSON.stringify(await RuntimePartTests.callAsync(context, "teamrun.messageList", list));
    const listening = context.tools.stopListeners;
    await part.deactivateAsync();

    Assert.isTrue(held.includes(`"status":"${MessageStatus.Pending}"`), held);
    Assert.areEqual(0, sessions);
    Assert.isTrue(stopped.includes(`"status":"${MessageStatus.Cancelled}"`), stopped);
    Assert.areEqual(2, listening);
    Assert.areEqual(0, context.tools.stopListeners);
  }

  @TestMethod
  public async tellsTheWindowAtOnceWhatHoldsTheAutomationsWhenThePersonStopsAgents(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);

    context.tools.stopAll("The person stopped agents.");
    const told = AutomationsPayload.fromJson(await context.whenPublished("teamrun.automationsChanged"));
    await part.deactivateAsync();

    Assert.isTrue(told.areAgentsStopped && !told.isHeld);
  }

  @TestMethod
  public async saysThatGitHubIsNotOnAndStartsNothingWithoutTheGitHubModule(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const adapter = new ChangingAdapter(context);
    const part = await RuntimePartTests.startWatchingAsync(context, adapter, directory.path);

    const told = await RuntimePartTests.automationsAsync(context, t => !Object.isNull(t.automations[0]?.note ?? null));
    await part.deactivateAsync();

    Assert.areEqual(`true ${RuntimeResources.automationGitHubNotOn}`, told.automations.map(t => `${String(t.isOn)} ${String(t.note)}`).join());
    Assert.areEqual("0 0", `${told.runs.length} ${adapter.turns}`);
  }

  @TestMethod
  public async startsAnAutomationForWhatTheGitHubModuleFindsAsSoonAsTheKeptSignInsWereRead(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const asked: string[] = [];
    const opened = { id: "7", number: 7, isPullRequest: false, canWrite: true, isOwn: false, isOnOwnItem: false, actorId: "3", isFromFork: false };
    const keyring = Promise.withResolvers<void>();
    const waiting = Promise.withResolvers<void>();
    context.publishService("git-github.repositoryEvents", {
      waitForSignInsAsync: (): Promise<void> => {
        waiting.resolve();
        return keyring.promise;
      },
      readAsync: (host: string, path: string, kind: string): Promise<object> => {
        asked.push(`${host} ${path} ${kind}`);
        return Promise.resolve({ rows: [opened], until: "after 7", restart: null, repositoryId: "1", accountId: "2", isSignedIn: true });
      },
      checkActorsAsync: (host: string, path: string, repositoryId: string, accountId: string, actorIds: readonly string[]): Promise<object> => {
        asked.push(`${host} ${path} ${repositoryId} ${accountId} ${actorIds.join("+")}`);
        return Promise.resolve({ state: "Checked", writerIds: actorIds });
      }
    });
    const adapter = new ChangingAdapter(context);
    const part = await RuntimePartTests.startWatchingAsync(context, adapter, directory.path);

    await BoundedWait.endAsync(waiting.promise);
    const whileWaiting = AutomationsPayload.fromJson(await RuntimePartTests.callAsync(context, "teamrun.automationList", null));
    const askedWhileWaiting = asked.length;
    keyring.resolve();
    const told = await RuntimePartTests.automationsAsync(context, t => t.runs.length > 0);
    await part.deactivateAsync();

    Assert.areEqual("true null", whileWaiting.automations.map(t => `${String(t.isOn)} ${String(t.note)}`).join());
    Assert.areEqual(0, askedWhileWaiting);
    Assert.areEqual("github.com sample/trial IssueOpened,github.com sample/trial 1 2 3", asked.join());
    Assert.areEqual("true null", told.automations.map(t => `${String(t.isOn)} ${String(t.note)}`).join());
    Assert.isTrue(told.runs[0]?.reason?.includes("issue 7") ?? false, String(told.runs[0]?.reason));
  }

  @TestMethod
  @TestData("note")
  @TestData("unread")
  public async showsNoKeyringNoteThatWasSavedBeforeARestartWhileTheKeptSignInsAreReadAndAfterwards(field: string): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const earlier = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const earlierPart = await RuntimePartTests.startWatchingAsync(earlier, new ChangingAdapter(earlier), directory.path);
    await RuntimePartTests.automationsAsync(earlier, t => !Object.isNull(t.automations[0]?.note ?? null));
    await earlierPart.deactivateAsync();
    database.run(`UPDATE automations SET json = json_set(json, '$.unread', NULL, '$.${field}', ?)`, Resources.automationKeyringNote);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const keyring = Promise.withResolvers<void>();
    const waiting = Promise.withResolvers<void>();
    const read = Promise.withResolvers<void>();
    context.publishService("git-github.repositoryEvents", {
      waitForSignInsAsync: (): Promise<void> => {
        waiting.resolve();
        return keyring.promise;
      },
      readAsync: (): Promise<object> => {
        read.resolve();
        return Promise.resolve({ rows: [], until: "1", restart: null, repositoryId: "1", accountId: "2", isSignedIn: true });
      },
      checkActorsAsync: () => Promise.reject(new Error("Not expected"))
    });
    const registry = new ProviderKindRegistry();
    registry.register(new ChangingAdapter(context));
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const notesAsync = async (): Promise<string> => AutomationsPayload.fromJson(await RuntimePartTests.callAsync(context, "teamrun.automationList", null))
      .automations.map(t => String(t.note)).join();

    await part.activateAsync(context);
    await BoundedWait.endAsync(waiting.promise);
    const whileWaiting = await notesAsync();
    keyring.resolve();
    await BoundedWait.endAsync(read.promise);
    const afterwards = await notesAsync();
    await part.deactivateAsync();

    Assert.areEqual("null null", `${whileWaiting} ${afterwards}`);
  }

  @TestMethod
  public async leavesAWaitingMessageWaitingForResumeWhenAClientOutsideTheWindowSendsItNowWhileAgentsAreStopped(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(new ChangingAdapter(context));
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    context.tools.stopAll("The person stopped agents.");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const send = await RuntimePartTests.toTeammateAsync(context, chat.id, "Later", providerId);
    const added = WaitingMessage.fromJson(await RuntimePartTests.callAsync(context, "teamrun.waitingMessageAdd",
      new WaitingMessageAddParams(send, MessageDelivery.Queue).toJson(), ShellClients.commandLine));
    const list = { chatId: chat.id, afterId: null };

    await RuntimePartTests.callAsync(context, "teamrun.waitingMessageSendNow", new WaitingMessageIdParams(added.id).toJson(), ShellClients.commandLine);
    const outside = WaitingMessagesPayload.fromJson(await RuntimePartTests.callAsync(context, "teamrun.waitingMessageList", list)).messages;
    const replies = JSON.stringify(await RuntimePartTests.callAsync(context, "teamrun.messageList", new MessageListParams(chat.id, null).toJson()));
    await part.deactivateAsync();

    Assert.areEqual(`${added.id} ${MessageDelivery.StopAndSend}`, outside.map(t => `${t.id} ${t.delivery}`).join());
    Assert.isFalse(replies.includes("Later"), replies);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async holdsAMessageWhileAnUpdateIsPreparedAndAnswersItOnceAfterTheRestartOnTheSameData(preparedAtStart: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const next = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const restarted = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    context.updates.answer("isPreparing", preparedAtStart);
    await part.activateAsync(context);
    if (!preparedAtStart) {
      context.updates.answer("isPreparing", true);
      context.updates.raiseChanged();
    }
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const params = (await RuntimePartTests.toTeammateAsync(context, chat.id, "While it updates", providerId)).toJson();
    const list = new MessageListParams(chat.id, null).toJson();

    await RuntimePartTests.callAsync(context, "teamrun.messageSend", params, ShellClients.mainProcess);
    await part.deactivateAsync();
    const before = adapter.turns;
    const ended = next.whenRepliesEnd();
    await restarted.activateAsync(next);
    await ended;
    const answered = JSON.stringify(await RuntimePartTests.callAsync(next, "teamrun.messageList", list));
    await restarted.deactivateAsync();

    Assert.areEqual(0, before);
    Assert.areEqual(1, adapter.turns);
    Assert.isFalse(answered.includes(`"status":"${MessageStatus.Pending}"`), answered);
    Assert.isFalse(answered.includes(`"status":"${MessageStatus.Interrupted}"`), answered);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async answersAMessageOnceAfterTheRestartWhoseProgramDesktopRefusedForTheUpdate(isNamed: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const next = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    context.startProcess = () => Promise.reject(new UpdatePreparingException("noldova.teamrun", "tool"));
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    registry.register(adapter);
    const registries = new RecordingRegistries(registry);
    const part = new RuntimePart(registries, "1.2.3");
    const restarted = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const params = (await RuntimePartTests.toTeammateAsync(context, chat.id, "While it updates", providerId)).toJson();
    const { starter } = registries;
    Assert.isDefined(starter);
    adapter.startProgram = async () => {
      context.updates.answer("isPreparing", true);
      context.updates.raiseChanged();
      await once(starter.start(new ProcessCommand("tool", [], isNamed ? new ProcessOrigin(ChangingAdapter.id, providerId) : null), {}, null), "error");
      throw new Error("The tool didn't start.");
    };

    await RuntimePartTests.callAsync(context, "teamrun.messageSend", params, ShellClients.mainProcess);
    await context.whenLogged("A reply of changing ended because an update was being prepared: Error.");
    await part.deactivateAsync();
    const before = adapter.turns;
    adapter.startProgram = null;
    const ended = next.whenRepliesEnd();
    await restarted.activateAsync(next);
    await ended;
    const answered = JSON.stringify(await RuntimePartTests.callAsync(next, "teamrun.messageList", new MessageListParams(chat.id, null).toJson()));
    await restarted.deactivateAsync();

    Assert.areEqual("1,2", `${before},${adapter.turns}`);
    Assert.isFalse([MessageStatus.Pending, MessageStatus.Interrupted, MessageStatus.Failed].some(t => answered.includes(`"status":"${t}"`)), answered);
  }

  @TestMethod
  public async answersAMessageThatWaitedAsSoonAsTheUpdateIsGivenUp(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    context.updates.answer("isPreparing", true);
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const params = (await RuntimePartTests.toTeammateAsync(context, chat.id, "While it updates", providerId)).toJson();
    const list = new MessageListParams(chat.id, null).toJson();

    await RuntimePartTests.callAsync(context, "teamrun.messageSend", params, ShellClients.mainProcess);
    const held = JSON.stringify(await RuntimePartTests.callAsync(context, "teamrun.messageList", list));
    const before = adapter.turns;
    const ended = context.whenRepliesEnd();
    context.updates.answer("isPreparing", false);
    context.updates.raiseChanged();
    await ended;
    const listening = context.updates.activeCallsOf("onChanged").length;
    await part.deactivateAsync();

    Assert.isTrue(held.includes(`"status":"${MessageStatus.Pending}"`), held);
    Assert.areEqual(0, before);
    Assert.areEqual(1, adapter.turns);
    Assert.areEqual(1, listening);
    Assert.areEqual(0, context.updates.activeCallsOf("onChanged").length);
  }

  @TestMethod
  public async logsAnUpdateGivenUpThatItCannotFollowRatherThanLeavingItUnhandled(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    context.updates.answer("isPreparing", true);
    await part.activateAsync(context);
    database.run("ALTER TABLE chatWakes RENAME TO chatWakesAway");
    const resumed = RuntimeResources.formatResumeFailed("Error ERR_SQLITE_ERROR");

    context.updates.answer("isPreparing", false);
    context.updates.raiseChanged();
    await context.whenLogged(resumed);
    database.run("ALTER TABLE chatWakesAway RENAME TO chatWakes");
    await part.deactivateAsync();

    Assert.areEqual(1, context.lines.filter(t => t === resumed).length, context.lines.join("\n"));
  }

  @TestMethod
  public async logsAStopAndAResumeOfAgentsItCannotCarryOutRatherThanLeavingThemUnhandled(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new RecordingRegistries(new ProviderKindRegistry()), "1.2.3");
    await part.activateAsync(context);
    database.run("ALTER TABLE chatWakes RENAME TO chatWakesAway");
    const stopped = RuntimeResources.formatStopFailed("Error ERR_SQLITE_ERROR");
    const resumed = RuntimeResources.formatResumeFailed("Error ERR_SQLITE_ERROR");

    context.tools.stopAll("The person stopped agents.");
    await context.whenLogged(stopped);
    context.tools.resumeAll();
    await context.whenLogged(resumed);
    database.run("ALTER TABLE chatWakesAway RENAME TO chatWakes");
    await part.deactivateAsync();

    Assert.areEqual(1, context.lines.filter(t => t === stopped).length, context.lines.join("\n"));
    Assert.areEqual(1, context.lines.filter(t => t === resumed).length, context.lines.join("\n"));
  }

  @TestMethod
  public async logsAStopOfASessionWhoseTurnItCannotEndRatherThanLeavingItUnhandled(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    adapter.holds = true;
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const sent = MessageSendResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "Wait", providerId)).toJson(), ShellClients.mainProcess));
    const session = await context.tools.whenSessionOpens();
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    database.run("DELETE FROM messages WHERE id = ?", reply.id);
    const line = RuntimeResources.formatSessionStopFailed("ServiceException");

    context.tools.stopSession(session.id, "The person took over the page.");
    await context.whenLogged(line);
    await part.deactivateAsync();

    Assert.isTrue(context.lines.includes(line), context.lines.join("\n"));
  }

  @TestMethod
  public async keepsATeammatesModeWhenAnotherMovesItToASecondAccountAndSaysWhichModeAnotherKindLowered(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    adapter.modes = [new ProviderMode("ask", "Ask", null, false, false, false, true), new ProviderMode("all", "Everything", null, true)];
    adapter.defaultMode = "ask";
    registry.register(adapter);
    registry.register(new ReportingAdapter());
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const asked: string[] = [];
    context.onPublished = (name, payload) => {
      if (name !== "teamrun.approvalCreated")
        return;
      asked.push(JSON.stringify(payload));
      void RuntimePartTests.methodOf(context, "teamrun.approvalDecide").handleAsync(new RequestContext(ShellClients.mainProcess,
        { approvalId: JsonReader.fromValue(payload).readString("id"), optionId: "allowOnce" }, new AbortController().signal, 3));
    };
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const work = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const spare = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, join(directory.path, "spare"));
    const other = await RuntimePartTests.providerIdAsync(context, ReportingAdapter.id, directory.path);
    const bob = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Bob", null, work, Harness.Provider, null, null, null, "all").toJson(), ShellClients.mainProcess));
    adapter.calls = [["teamrun_update_teammate", { teammate_id: bob.id, provider_id: spare, model: "model", effort: "high" }],
      ["teamrun_update_teammate", { teammate_id: bob.id, provider_id: other }]];

    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "Move Bob", work)).toJson(), ShellClients.mainProcess);
    await ended;
    await part.deactivateAsync();

    const [account, kind] = adapter.results;
    Assert.isInstanceOf(account, ToolResult);
    Assert.isInstanceOf(kind, ToolResult);
    Assert.areEqual(JSON.stringify([spare, "all"]), JSON.stringify(["providerId", "mode"].map(t => JsonReader.parse(RuntimePartTests.valueOf(account)).readString(t))));
    Assert.isFalse(JsonReader.parse(RuntimePartTests.valueOf(account)).hasField("loweredModes"));
    Assert.areEqual("1,1", [account, kind].map(t => t.content.length).join(","));
    Assert.areEqual("ask", JsonReader.parse(RuntimePartTests.valueOf(kind)).readString("mode"));
    Assert.isTrue(RuntimePartTests.valueOf(kind).endsWith(
      `"loweredModes":["Bob's permission mode went from Everything to Ask, the closest Reporting provider has that allows no more. `
      + `Only the person can raise it again."]}`));
    Assert.areEqual("false,true", asked.map(t => t.includes("the closest that allows no more")).join(","));
  }

  @TestMethod
  public async makesATurnsChangesThroughItsToolsAskingTheTurnsReplyBeforeARiskyOne(): Promise<void> {
    using directory = new TemporaryDirectory();
    using other = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const created: JsonObject[] = [];
    context.onPublished = (name, payload) => {
      if (name !== "teamrun.approvalCreated")
        return;
      created.push(JsonReader.fromValue(payload).toJson());
      void RuntimePartTests.methodOf(context, "teamrun.approvalDecide").handleAsync(new RequestContext(ShellClients.mainProcess,
        { approvalId: JsonReader.fromValue(payload).readString("id"), optionId: "allowOnce" }, new AbortController().signal, 3));
    };
    const project = Project.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const kept = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Kept" }));
    const archive = Project.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: other.path }));
    const old = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: archive.id, title: "Old" }));
    adapter.calls = [
      ["teamrun_rename_chat", { chat_id: old.id, title: "Older" }], ["teamrun_delete_chat", { chat_id: old.id }],
      ["teamrun_delete_chat", { chat_id: kept.id }], ["teamrun_send_message", { chat_id: "missing", text: "Noted" }]
    ];

    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "Tidy up", providerId)).toJson(), ShellClients.mainProcess);
    await ended;
    const remaining = RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.chatList", { projectId: project.id }));
    const archived = RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.chatList", { projectId: archive.id }));
    await part.deactivateAsync();

    const [renamed, deleted, busy, sent] = adapter.results;
    Assert.isInstanceOf(renamed, ToolResult);
    Assert.isInstanceOf(deleted, ToolResult);
    Assert.isDefined(busy, "The third call had no result.");
    Assert.isDefined(sent, "The fourth call had no result.");
    Assert.isTrue(busy.isFailure, "The third call did not fail.");
    Assert.isTrue(sent.isFailure, "The fourth call did not fail.");
    Assert.areEqual("Older", JsonReader.parse(RuntimePartTests.valueOf(renamed)).readString("title"));
    Assert.areEqual("Done.", RuntimePartTests.valueOf(deleted));
    Assert.areEqual("Refused A teammate can't delete a chat in the project it is answering in, since TeamRun changes no chat of a project while a turn runs there.",
      `${busy.code} ${busy.message}`);
    Assert.areEqual("OutcomeUncertain teamrun.notFound teamrun_list_messages", `${sent.code} ${sent.moduleCode} ${sent.nextTool}`);
    Assert.areEqual(1, created.length);
    const approval = created[0];
    Assert.isDefined(approval, "No approval was created.");
    Assert.areEqual(JSON.stringify([ApprovalKind.Permission, "teamrun.deleteChat", "Delete the chat \"Older\"", { module: "teamrun", subject: old.id, risk: "High",
      details: [{ label: "Chat", kind: "Text", value: "Older" }, { label: "Project", kind: "Text", value: archive.name }] }]),
    JSON.stringify([approval["kind"], approval["nativeKind"], approval["summary"], approval["payload"]]));
    Assert.areEqual(JSON.stringify([[chat.id, kept.id].sort(), []]), JSON.stringify([remaining.map(t => t.readString("id")).sort(),
      archived.map(t => t.readString("id"))]));
  }

  @TestMethod
  public async refusesAnAttachToTheCallersOwnChatBeforeAskingAndAttachesAnotherChatNearItsWorkingFolderOrElsewhereThroughCore(): Promise<void> {
    using directory = new TemporaryDirectory();
    using site = new TemporaryDirectory();
    using other = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const asked: string[] = [];
    context.onPublished = (name, payload) => {
      if (name !== "teamrun.approvalCreated")
        return;
      const approval = JsonReader.fromValue(payload);
      asked.push(approval.readString("nativeKind"));
      void RuntimePartTests.callAsync(context, "teamrun.approvalDecide", { approvalId: approval.readString("id"), optionId: "allowOnce" },
        ShellClients.mainProcess);
    };
    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const own = Chat.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: null, title: "Own" }));
    const project = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: site.path })).readString("id");
    const lead = Chat.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project, title: "Lead" }));
    const report = Chat.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: null, title: "Report" }));
    const inside = join(site.path, "sub");
    mkdirSync(inside);
    const attach = "teamrun_attach_chat_folder";

    adapter.calls = [[attach, { chat_id: own.id, folder: other.path }]];
    let ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, own.id, "Attach mine", providerId)).toJson(), ShellClients.mainProcess);
    await ended;
    adapter.calls = [[attach, { chat_id: report.id, folder: inside }], [attach, { chat_id: report.id, folder: other.path }]];
    ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, lead.id, "Set up the report", providerId)).toJson(),
      ShellClients.mainProcess);
    await ended;
    const listed = await RuntimePartTests.callAsync(context, "teamrun.chatList", { projectId: null });
    const chats = (Array.isArray(listed) ? listed : []).map(t => Chat.fromJson(t));
    await part.deactivateAsync();

    const tail = RuntimeResources.formatAttachRefused("").trim();
    const results = adapter.results.map(t => t instanceof ToolFailure ? `${t.code} ${t.message.endsWith(tail)}` : "attached");
    Assert.areEqual(JSON.stringify(["Refused true", "attached", "attached"]), JSON.stringify(results), JSON.stringify(adapter.results));
    Assert.areEqual(2, asked.filter(t => t === "teamrun.attachChatFolder").length, asked.join(", "));
    const folders = new Map(chats.map(t => [t.id, t.folder]));
    Assert.areEqual(realpathSync.native(other.path), folders.get(report.id));
    Assert.isFalse(folders.get(own.id) === realpathSync.native(other.path), String(folders.get(own.id)));
  }

  @TestMethod
  @TestData("ask", "allowOnce", null, 1, "ask")
  @TestData("edit", "allowOnce", null, 1, "edit")
  @TestData("all", "allowOnce", null, 1, "all")
  @TestData("read", "allowOnce", null, 0, "")
  @TestData("ask", "deny", null, 1, "")
  @TestData("all", "deny", null, 1, "")
  @TestData("ask", "allowOnce", "all", 1, "")
  public async savesASuggestedAutomationOnlyOnceThePersonAllowsItInEveryMode(mode: string, optionId: string, changedTo: string | null, cards: number,
    saved: string): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    adapter.modes = [new ProviderMode("ask", "Ask", null, false, false, false, true), new ProviderMode("edit", "Edit", null, false, false, true, false),
      new ProviderMode("all", "Everything", null, true, false, false, false), new ProviderMode("read", "Read", null, false, true, false, false)];
    adapter.defaultMode = "ask";
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const modesAsync = async (): Promise<string> => AutomationsPayload.fromJson(await RuntimePartTests.callAsync(context, "teamrun.automationList", null))
      .automations.map(t => t.rule.mode).join();
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: null, title: "Work" }));
    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const message = await RuntimePartTests.toTeammateAsync(context, chat.id, "Suggest it", providerId, mode);
    const [teammate] = RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.teammateList", null));
    Assert.isDefined(teammate);
    const whileWaiting: string[] = [];
    const decideAsync = async (approval: JsonReader): Promise<void> => {
      const isCard = approval.readString("nativeKind") === "teamrun.proposeAutomation";
      if (isCard) {
        whileWaiting.push(await modesAsync());
        if (!Object.isNull(changedTo))
          await RuntimePartTests.callAsync(context, "teamrun.teammateUpdate",
            TeammateUpdateParams.of(teammate.readString("id"), { mode: changedTo }, providerId).toJson(), ShellClients.mainProcess);
      }
      await RuntimePartTests.callAsync(context, "teamrun.approvalDecide", { approvalId: approval.readString("id"), optionId: isCard ? optionId : "allowOnce" },
        ShellClients.mainProcess);
    };
    context.onPublished = (name, payload) => {
      if (name === "teamrun.approvalCreated")
        void decideAsync(JsonReader.fromValue(payload));
    };
    adapter.calls = [["teamrun_propose_automation", { name: "Check", text: "Look at what is new", repeat: "Hours", hours: 1 }]];

    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend", message.toJson(), ShellClients.mainProcess);
    await ended;
    const kept = await modesAsync();
    await part.deactivateAsync();

    Assert.areEqual(Array.from({ length: cards }, () => "").join(), whileWaiting.join());
    Assert.areEqual(cards, whileWaiting.length);
    Assert.areEqual(saved, kept, JSON.stringify(adapter.results));
    Assert.areEqual(saved.length > 0, adapter.results[0] instanceof ToolResult, JSON.stringify(adapter.results));
  }

  @TestMethod
  public async asksBeforeASendOnlyByTeamRunsCardSinceTheProviderHasTheSendApproved(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    context.settings = new DeclaredSettings();
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const created: JsonObject[] = [];
    context.onPublished = (name, payload) => {
      if (name !== "teamrun.approvalCreated")
        return;
      created.push(JsonReader.fromValue(payload).toJson());
      void RuntimePartTests.methodOf(context, "teamrun.approvalDecide").handleAsync(new RequestContext(ShellClients.mainProcess,
        { approvalId: JsonReader.fromValue(payload).readString("id"), optionId: "allowOnce" }, new AbortController().signal, 3));
    };
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const inbox = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Inbox" }));
    adapter.calls = [["teamrun_send_message", { chat_id: inbox.id, text: "Noted" }]];

    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "Pass it on", providerId)).toJson(), ShellClients.mainProcess);
    await ended;
    const listed = JSON.stringify(await RuntimePartTests.callAsync(context, "teamrun.messageList", new MessageListParams(inbox.id, null).toJson()));
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify([["teamrun.sendMessage", "Send a message to the chat \"Inbox\"", "Medium"]]),
      JSON.stringify(created.map(t => [t["nativeKind"], t["summary"], JsonReader.fromValue(t["payload"]).readValue("risk")])));
    Assert.isTrue(adapter.results[0] instanceof ToolResult, JSON.stringify(adapter.results[0]));
    Assert.isTrue(listed.includes("Noted"), listed);
  }

  @TestMethod
  public async wakesALeadWithANewTurnQuotingItsReportsReplyOnceTheReportItMessagedWithoutAFlagHasAnswered(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    context.settings = new DeclaredSettings();
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    const registry = new ProviderKindRegistry();
    const adapter = new ReportingAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const asked: string[] = [];
    context.onPublished = (name, payload) => {
      if (name !== "teamrun.approvalCreated")
        return;
      const approval = JsonReader.fromValue(payload);
      asked.push(approval.readString("nativeKind"));
      void context.methods.get("teamrun.approvalDecide")?.handleAsync(new RequestContext(ShellClients.mainProcess,
        { approvalId: approval.readString("id"), optionId: "allowOnce" }, new AbortController().signal, 3));
    };
    const project = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path })).readString("id");
    const chat = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project, title: "Work" })).readString("id");
    const providerId = await RuntimePartTests.providerIdAsync(context, ReportingAdapter.id, directory.path);
    const lead = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Lead", "Lead", providerId, Harness.Provider, null, null).toJson())).readString("id");
    adapter.reportId = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Bo", "Bo", providerId, Harness.Provider, null, null).toJson())).readString("id");
    const organization = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.organizationCreate",
      new OrganizationCreateParams("Team", null).toJson())).readString("id");
    await RuntimePartTests.callAsync(context, "teamrun.teammatePlace", new TeammatePlaceParams(organization, lead, OrganizationParent.person, 0).toJson());
    await RuntimePartTests.callAsync(context, "teamrun.teammatePlace",
      new TeammatePlaceParams(organization, adapter.reportId, OrganizationParent.teammate(lead), 0).toJson());

    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      new MessageSendParams(chat, `@Lead ${ReportingAdapter.handOff}`, null, null, [], [lead]).toJson(), ShellClients.mainProcess);
    await adapter.woken.promise;
    await part.deactivateAsync();

    const wake = adapter.prompts.at(-1) ?? String.empty;
    Assert.areEqual("teamrun.messageReport", asked.join(","));
    Assert.areEqual(3, adapter.prompts.length, adapter.prompts.join(" | "));
    Assert.isTrue(adapter.prompts[1]?.includes(ReportingAdapter.task) === true, adapter.prompts.join(" | "));
    Assert.isTrue(wake.startsWith("New messages for @Lead") && wake.includes("@Bo replied (message ") && wake.includes(ReportingAdapter.answer), wake);
  }

  @TestMethod
  public async asksAHighCardBeforeABackgroundCommandExceptInAnUnrestrictedModeAndRefusesItInAReadOnlyMode(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    const registry = new ProviderKindRegistry();
    const adapter = new CommandModeAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const asked = RuntimePartTests.allowsCards(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const providerId = await RuntimePartTests.providerIdAsync(context, CommandModeAdapter.id, directory.path);

    for (const mode of ["look", "ask", "all"]) {
      const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: mode }));
      const answered = adapter.answered(adapter.answers.length + 1);
      await RuntimePartTests.callAsync(context, "teamrun.messageSend",
        (await RuntimePartTests.toTeammateAsync(context, chat.id, "Build it", providerId, mode)).toJson(), ShellClients.mainProcess);
      await answered;
    }
    const approved = RuntimePartTests.toolsOf(adapter).approvedTools;
    await part.deactivateAsync();

    const [refused, askedFor, unrestricted] = adapter.answers;
    Assert.areEqual("Denied (teamrun.readOnlyMode): teamrun_run_in_background can change things, and this chat runs in Look, which changes nothing, "
      + "so TeamRun refused it. Choose another mode to use it.", RuntimePartTests.textOf(refused));
    for (const started of [askedFor, unrestricted]) {
      Assert.isFalse(JsonReader.fromValue(started).readBoolean("isError"));
      Assert.isTrue(RuntimePartTests.textOf(started).includes("\"command\":\"npm run build\""), RuntimePartTests.textOf(started));
    }
    const written = process.platform === "win32" ? "\"npm run build\"" : "npm run build";
    Assert.areEqual(2, context.requests.filter(t => t.arguments.at(-1) === written).length);
    Assert.areEqual(JSON.stringify(["teamrun.runInBackground"]), JSON.stringify(asked));
    Assert.isFalse(approved.includes("teamrun_run_in_background"));
  }

  @TestMethod
  public async endsACommandsWholeProcessTreeOnItsTaskStopOnItsChatsDeleteAndAtShutdown(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const supervisor = ProcessSupervisor.create(shell.database, process.platform, process.env, new RecordingOutput(), RuntimePartTests.quickStop);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    const trees = new ProcessTrees(supervisor);
    context.startProcess = request => trees.startAsync(request);
    writeFileSync(join(directory.path, "tree.mjs"), RuntimePartTests.treeScript);
    const registry = new ProviderKindRegistry();
    const adapter = new CommandModeAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    try {
      await part.activateAsync(context);
      RuntimePartTests.allowsCards(context);
      const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
      const providerId = await RuntimePartTests.providerIdAsync(context, CommandModeAdapter.id, directory.path);
      const started: { chatId: string; taskId: string; pids: number[] }[] = [];
      for (const name of ["stopped", "deleted", "shut"]) {
        const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: name }));
        adapter.command = `"${process.execPath}" tree.mjs ${name}.pids`;
        const ended = context.whenRepliesEnd();
        await RuntimePartTests.callAsync(context, "teamrun.messageSend",
          (await RuntimePartTests.toTeammateAsync(context, chat.id, "Build it", providerId)).toJson(), ShellClients.mainProcess);
        await ended;
        const task = IdentifiedResult.fromJson(JsonReader.parseValue(RuntimePartTests.textOf(adapter.answers.at(-1))));
        started.push({ chatId: chat.id, taskId: task.id, pids: await trees.startedAsync(join(directory.path, `${name}.pids`)) });
      }
      const [stopped, deleted, shut] = started;
      Assert.isDefined(stopped, "The stopped tree did not start.");
      Assert.isDefined(deleted, "The deleted tree did not start.");
      Assert.isDefined(shut, "The shut tree did not start.");

      await RuntimePartTests.callAsync(context, "teamrun.backgroundTaskStop", { taskId: stopped.taskId });
      const afterStop = await ProcessTrees.endedAsync(stopped.pids);
      const othersAfterStop = [...deleted.pids, ...shut.pids].filter(t => ProcessTrees.isRunning(t)).length;
      const deleteChat = context.methods.get("teamrun.chatDelete");
      Assert.isDefined(deleteChat);
      await deleteChat.handleAsync(new RequestContext("cli", { chatId: deleted.chatId }, new AbortController().signal, 2));
      const afterDelete = await ProcessTrees.endedAsync(deleted.pids);
      const othersAfterDelete = shut.pids.filter(t => ProcessTrees.isRunning(t)).length;
      await part.deactivateAsync();
      const afterShutdown = await ProcessTrees.endedAsync(shut.pids);

      Assert.areEqual(JSON.stringify([3, 3, 3]), JSON.stringify(started.map(t => t.pids.length)));
      Assert.areEqual(JSON.stringify([[], 6, [], 3, []]), JSON.stringify([afterStop, othersAfterStop, afterDelete, othersAfterDelete, afterShutdown]));
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  @TestMethod
  public async holdsWorkForABackgroundCommandThatOutlivesItsReplyAndStopsItsWholeTreeWhenDesktopStopsThatWork(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const supervisor = ProcessSupervisor.create(shell.database, process.platform, process.env, new RecordingOutput(), RuntimePartTests.quickStop);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    const trees = new ProcessTrees(supervisor);
    context.startProcess = request => trees.startAsync(request);
    const begin = context.beginWork.bind(context);
    const begun: WorkItem[] = [];
    context.beginWork = (description, kind) => {
      const item = begin(description, kind);
      begun.push(item);
      return item;
    };
    writeFileSync(join(directory.path, "tree.mjs"), RuntimePartTests.treeScript);
    const registry = new ProviderKindRegistry();
    const adapter = new CommandModeAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    try {
      await part.activateAsync(context);
      RuntimePartTests.allowsCards(context);
      const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
      const providerId = await RuntimePartTests.providerIdAsync(context, CommandModeAdapter.id, directory.path);
      const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "lasting" }));
      adapter.command = `"${process.execPath}" tree.mjs lasting.pids`;
      const replyEnded = context.whenRepliesEnd();
      await RuntimePartTests.callAsync(context, "teamrun.messageSend",
        (await RuntimePartTests.toTeammateAsync(context, chat.id, "Build it", providerId)).toJson(), ShellClients.mainProcess);
      await replyEnded;
      const pids = await trees.startedAsync(join(directory.path, "lasting.pids"));
      while (![...context.openWork].some(t => RuntimePartTests.isTaskOf(adapter.command, t)))
        await context.whenWorkBegins();
      const during = [...context.openWork].filter(t => RuntimePartTests.isTaskOf(adapter.command, t)).length;
      for (const item of begun.filter(t => RuntimePartTests.isTaskOf(adapter.command, t.description)))
        item.cancel();
      while ([...context.openWork].some(t => RuntimePartTests.isTaskOf(adapter.command, t)))
        await context.whenWorkEnds();
      const survivors = await ProcessTrees.endedAsync(pids);
      await part.deactivateAsync();

      Assert.areEqual(JSON.stringify([1, 3, []]), JSON.stringify([during, pids.length, survivors]));
      Assert.areEqual(0, context.openWork.size);
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  @TestMethod
  public async listsAChatsBackgroundTasksAfterARestartWithOneThatEndedByItselfAndOneTheQuitStopped(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const supervisor = ProcessSupervisor.create(shell.database, process.platform, process.env, new RecordingOutput(), RuntimePartTests.quickStop);
    const before = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(before.tools.center);
    const trees = new ProcessTrees(supervisor);
    before.startProcess = request => trees.startAsync(request);
    writeFileSync(join(directory.path, "tree.mjs"), RuntimePartTests.treeScript);
    writeFileSync(join(directory.path, "fails.mjs"), "process.exit(3);");
    const failed = Promise.withResolvers<void>();
    before.onPublished = (name, payload) => {
      if (name === "teamrun.backgroundTaskUpdated" && BackgroundTask.fromJson(payload).status === BackgroundTaskStatus.Failed)
        failed.resolve();
    };
    const registry = new ProviderKindRegistry();
    const adapter = new CommandModeAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    try {
      await part.activateAsync(before);
      RuntimePartTests.allowsCards(before);
      const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.projectOpen", { rootPath: directory.path }));
      const providerId = await RuntimePartTests.providerIdAsync(before, CommandModeAdapter.id, directory.path);
      const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.chatCreate", { projectId: project.id, title: "restart" }));
      const run = async (command: string): Promise<void> => {
        adapter.command = command;
        const ended = before.whenRepliesEnd();
        await RuntimePartTests.callAsync(before, "teamrun.messageSend",
          (await RuntimePartTests.toTeammateAsync(before, chat.id, "Build it", providerId)).toJson(), ShellClients.mainProcess);
        await ended;
      };
      await run(`"${process.execPath}" fails.mjs`);
      await failed.promise;
      await adapter.woken.promise;
      while (before.openWork.size > 0)
        await before.whenWorkEnds();
      await run(`"${process.execPath}" tree.mjs shut.pids`);
      const pids = await trees.startedAsync(join(directory.path, "shut.pids"));
      await part.deactivateAsync();
      const survivors = await ProcessTrees.endedAsync(pids);

      const after = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
      await part.activateAsync(after);
      const listed = BackgroundTaskPage.fromJson(await RuntimePartTests.callAsync(after, "teamrun.backgroundTaskList",
        new BackgroundTaskListParams(chat.id, null, 10).toJson()));
      await part.deactivateAsync();

      const tasks = listed.tasks;
      Assert.areEqual(JSON.stringify([3, []]), JSON.stringify([pids.length, survivors]));
      Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped, BackgroundTaskStatus.Failed]), JSON.stringify(tasks.map(t => t.status)));
      Assert.areEqual(3, tasks[1]?.exitCode);
      Assert.isTrue(tasks[0]?.command.includes("tree.mjs") ?? false);
      Assert.isTrue(tasks[1]?.command.includes("fails.mjs") ?? false);
      Assert.isTrue(tasks.every(t => !Object.isNull(t.endedAt)));
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  @TestMethod
  @TestData("claude", 0)
  @TestData("claude", 1)
  @TestData("claude", 2)
  @TestData("claude", 3)
  @TestData("claude", 4)
  @TestData("codex", 0)
  @TestData("codex", 1)
  @TestData("codex", 2)
  @TestData("codex", 3)
  @TestData("copilot", 0)
  @TestData("copilot", 1)
  @TestData("copilot", 2)
  @TestData("copilot", 3)
  @TestData("grok", 0)
  @TestData("grok", 1)
  @TestData("grok", 2)
  @TestData("grok", 3)
  @TestData("cursor", 0)
  @TestData("cursor", 1)
  @TestData("cursor", 2)
  @TestData("cursor", 3)
  @TestData("opencode", 0)
  @TestData("opencode", 1)
  @TestData("opencode", 2)
  @TestData("antigravity", 0)
  @TestData("antigravity", 1)
  @TestData("antigravity", 2)
  @TestData("antigravity", 3)
  @TestData("antigravity", 4)
  @TestData("fx", 0)
  @TestData("fx", 1)
  @TestData("fx", 2)
  @TestData("pi", 0)
  @TestData("pi", 1)
  @TestData("pi", 2)
  @TestData("local", 0)
  @TestData("local", 1)
  @TestData("local", 2)
  @TestData("local", 3)
  public async runsABackgroundCommandOnceItsCardIsAllowedOrWithoutOneInAnUnrestrictedModeOrRefusesItInAReadOnlyOne(kind: string, index: number): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const supervisor = ProcessSupervisor.create(shell.database, process.platform, process.env, new RecordingOutput());
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(context.tools.center);
    context.settings = new DeclaredSettings();
    context.startProcess = request => supervisor.startAsync("teamrun", request);
    writeFileSync(join(directory.path, "fails.mjs"), "console.log('\"one two\"');\nprocess.exit(3);");
    const adapter = new ProviderDouble(RuntimePartTests.realAdapterOf(kind, directory));
    adapter.command = `"${process.execPath}" fails.mjs`;
    const registry = new ProviderKindRegistry();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const asked: string[] = [];
    context.onPublished = (name, payload) => {
      if (name !== "teamrun.approvalCreated")
        return;
      const approval = JsonReader.fromValue(payload);
      asked.push(approval.readString("nativeKind"));
      void RuntimePartTests.callAsync(context, "teamrun.approvalDecide", { approvalId: approval.readString("id"), optionId: "allowOnce" },
        ShellClients.mainProcess);
    };
    await part.activateAsync(context);
    const project = Project.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const providerId = await RuntimePartTests.providerIdAsync(context, kind, directory.path);

    const mode = adapter.modes[index];
    Assert.isDefined(mode);
    const chat = Chat.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: mode.id }));
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "Build it", providerId, mode.id)).toJson(), ShellClients.mainProcess);
    await adapter.recordedAsync(() => adapter.answers.length > 0 && (mode.readOnly || adapter.wakes().length > 0));
    const answer = RuntimePartTests.textOf(adapter.answers.at(-1));
    let seen = answer;
    let expected = `Denied (teamrun.readOnlyMode): teamrun_run_in_background can change things, and this chat runs in ${mode.name}, which changes nothing, `
      + "so TeamRun refused it. Choose another mode to use it.";
    if (!mode.readOnly) {
      const started = BackgroundTask.fromJson(JsonReader.parseValue(answer));
      const [task] = BackgroundTaskPage.fromJson(await RuntimePartTests.callAsync(context, "teamrun.backgroundTaskList",
        new BackgroundTaskListParams(chat.id, null, 10).toJson())).tasks;
      const text = `From TeamRun: Your background command "Build the app" (${started.id}) exited with code 3. Its last lines:\n"one two"`;
      const wake = adapter.wakes().at(-1) ?? "";
      seen = JSON.stringify([mode.id, task?.id, task?.status, task?.exitCode, wake.includes(text) ? text : wake]);
      expected = JSON.stringify([mode.id, started.id, BackgroundTaskStatus.Failed, 3, text]);
    }
    await part.deactivateAsync();
    await supervisor.stopAllAsync();

    Assert.areEqual(expected, seen, `${JSON.stringify(database.readAll("SELECT state, json FROM chatWakes"))}\n${context.lines.join("\n")}`);
    Assert.areEqual(RuntimePartTests.modeCounts[kind], adapter.modes.length);
    Assert.isTrue(adapter.modes.some(t => t.unrestricted), adapter.modes.map(t => t.id).join());
    Assert.isTrue(adapter.modes.some(t => !t.readOnly && !t.unrestricted), adapter.modes.map(t => t.id).join());
    Assert.areEqual(mode.readOnly || mode.unrestricted ? "" : "teamrun.runInBackground", asked.join());
  }

  @TestMethod
  @TestData("claude")
  @TestData("codex")
  @TestData("copilot")
  @TestData("grok")
  @TestData("cursor")
  @TestData("opencode")
  @TestData("antigravity")
  public async endsTheTreeOfABackgroundCommandTheProviderStartedOnItsTaskStopItsRepliesStopAndAtShutdownWakingNoOneAndNotesTheRestart(kind: string): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const supervisor = ProcessSupervisor.create(shell.database, process.platform, process.env, new RecordingOutput(), RuntimePartTests.quickStop);
    const before = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await using _center = await OpenPermissionCenter.openAsync(before.tools.center);
    before.settings = new DeclaredSettings();
    const trees = new ProcessTrees(supervisor);
    before.startProcess = request => trees.startAsync(request);
    writeFileSync(join(directory.path, "tree.mjs"), RuntimePartTests.treeScript);
    const adapter = new ProviderDouble(RuntimePartTests.realAdapterOf(kind, directory));
    const registry = new ProviderKindRegistry();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    try {
      await part.activateAsync(before);
      RuntimePartTests.allowsCards(before);
      const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.projectOpen", { rootPath: directory.path }));
      const providerId = await RuntimePartTests.providerIdAsync(before, kind, directory.path);
      const mode = adapter.modes.find(t => !t.readOnly)?.id ?? null;
      const run = async (name: string, holds: boolean): Promise<{ chatId: string; replyId: string; taskId: string; pids: number[] }> => {
        const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.chatCreate", { projectId: project.id, title: name }));
        adapter.command = `"${process.execPath}" tree.mjs ${name}.pids`;
        adapter.holds = holds;
        const answers = adapter.answers.length;
        const sent = MessageSendResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.messageSend",
          (await RuntimePartTests.toTeammateAsync(before, chat.id, "Build it", providerId, mode)).toJson(), ShellClients.mainProcess));
        await adapter.recordedAsync(() => adapter.answers.length > answers);
        const task = IdentifiedResult.fromJson(JsonReader.parseValue(RuntimePartTests.textOf(adapter.answers.at(-1))));
        const [reply] = sent.replies;
        Assert.isDefined(reply, "The message got no reply.");
        return { chatId: chat.id, replyId: reply.id, taskId: task.id, pids: await trees.startedAsync(join(directory.path, `${name}.pids`)) };
      };
      const stopped = await run("stopped", false);
      const cancelled = await run("cancelled", true);
      const shut = await run("shut", false);

      await RuntimePartTests.callAsync(before, "teamrun.backgroundTaskStop", { taskId: stopped.taskId });
      const afterStop = await ProcessTrees.endedAsync(stopped.pids);
      await RuntimePartTests.callAsync(before, "teamrun.messageCancel", new MessageIdParams(cancelled.replyId).toJson());
      const afterCancel = await ProcessTrees.endedAsync(cancelled.pids);
      const shutRunning = shut.pids.filter(t => ProcessTrees.isRunning(t)).length;
      await part.deactivateAsync();
      const afterShutdown = await ProcessTrees.endedAsync(shut.pids);

      const after = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
      after.settings = new DeclaredSettings();
      await part.activateAsync(after);
      const note = `TeamRun restarted before your background command ${shut.taskId} ended, so it was stopped and this chat wasn't woken by it.`;
      const messages = JSON.stringify(await RuntimePartTests.callAsync(after, "teamrun.messageList", new MessageListParams(shut.chatId, null).toJson()));
      const statuses: string[][] = [];
      for (const chat of [stopped, cancelled, shut])
        statuses.push(BackgroundTaskPage.fromJson(await RuntimePartTests.callAsync(after, "teamrun.backgroundTaskList",
          new BackgroundTaskListParams(chat.chatId, null, 10).toJson())).tasks.map(t => t.status));
      await part.deactivateAsync();

      Assert.areEqual(JSON.stringify([3, 3, 3]), JSON.stringify([stopped, cancelled, shut].map(t => t.pids.length)));
      Assert.areEqual(JSON.stringify([[], [], 3, []]), JSON.stringify([afterStop, afterCancel, shutRunning, afterShutdown]));
      Assert.areEqual(JSON.stringify([[BackgroundTaskStatus.Stopped], [BackgroundTaskStatus.Stopped], [BackgroundTaskStatus.Stopped]]), JSON.stringify(statuses));
      Assert.isTrue(messages.includes(note), `${JSON.stringify(database.readAll("SELECT state, json FROM chatWakes"))}\n`
        + `${[...before.lines, ...after.lines].join("\n")}\n${messages.slice(-1500)}`);
      Assert.areEqual(0, adapter.wakes().length, adapter.wakes().join("\n"));
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  @TestMethod
  public async savesARunningTaskWithItsOutputWhenTheEndpointFailsToClose(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const before = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new CommandModeAdapter();
    adapter.reportsTask = true;
    registry.register(adapter);
    let made = 0;
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3", undefined, t => made++ === 0 ? new RefusingToCloseEndpoint(t) : new McpHttpEndpoint(t));
    await part.activateAsync(before);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.projectOpen", { rootPath: directory.path }));
    const providerId = await RuntimePartTests.providerIdAsync(before, CommandModeAdapter.id, directory.path);
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(before, "teamrun.chatCreate", { projectId: project.id, title: "restart" }));
    const ended = before.whenRepliesEnd();
    await RuntimePartTests.callAsync(before, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(before, chat.id, "Report it", providerId)).toJson(), ShellClients.mainProcess);
    await ended;

    await Assert.throwsAsync(() => part.deactivateAsync(), Error);
    const after = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    await part.activateAsync(after);
    const [task] = BackgroundTaskPage.fromJson(await RuntimePartTests.callAsync(after, "teamrun.backgroundTaskList",
      new BackgroundTaskListParams(chat.id, null, 10).toJson())).tasks;
    Assert.isDefined(task, "No background task was listed.");
    const read = BackgroundTask.fromJson(await RuntimePartTests.callAsync(after, "teamrun.backgroundTaskRead", new BackgroundTaskIdParams(task.id).toJson()));
    await part.deactivateAsync();

    Assert.areEqual(BackgroundTaskStatus.Stopped, read.status);
    Assert.areEqual("serving\n", read.output);
  }

  @TestMethod
  public async asksBeforeChangingATeammateWhoseProviderWasDeletedAndKeepsItWithoutOne(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const created: JsonObject[] = [];
    context.onPublished = (name, payload) => {
      if (name !== "teamrun.approvalCreated")
        return;
      created.push(JsonReader.fromValue(payload).toJson());
      void RuntimePartTests.methodOf(context, "teamrun.approvalDecide").handleAsync(new RequestContext(ShellClients.mainProcess,
        { approvalId: JsonReader.fromValue(payload).readString("id"), optionId: "allowOnce" }, new AbortController().signal, 3));
    };
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const provider = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      { kind: ChangingAdapter.id, label: "Gone", profileDir: join(directory.path, "profile") }, ShellClients.mainProcess));
    const teammate = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null).toJson()));
    await RuntimePartTests.callAsync(context, "teamrun.providerDelete", { providerId: provider.id });
    adapter.calls = [["teamrun_update_teammate", { teammate_id: teammate.id, name: "Bea" }]];

    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "Rename Ada", providerId)).toJson(), ShellClients.mainProcess);
    await ended;
    const teammates = RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.teammateList", null)).map(t => Teammate.fromJson(t.toJson()));
    await part.deactivateAsync();

    Assert.areEqual(1, created.length);
    Assert.areEqual(JSON.stringify([{ label: "Teammate", kind: "Text", value: "Ada" }, { label: "Name", kind: "AgentText", value: "Bea" },
      { label: "Provider", kind: "Text", value: "No provider" }]),
        JSON.stringify(JsonReader.fromValue(JsonReader.fromValue(created[0]).readValue("payload")).readValue("details")));
    Assert.isTrue(adapter.results[0] instanceof ToolResult);
    Assert.areEqual(JSON.stringify(["Bea", provider.id]), JSON.stringify(teammates.filter(t => t.id === teammate.id).map(t => [t.name, t.providerId])[0]));
  }

  @TestMethod
  public async keepsAWindowsChangesWhenATeammatesToolUpdateLaterRenamesTheTeammate(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    context.onPublished = (name, payload) => {
      if (name === "teamrun.approvalCreated")
        void RuntimePartTests.methodOf(context, "teamrun.approvalDecide").handleAsync(new RequestContext(ShellClients.mainProcess,
          { approvalId: JsonReader.fromValue(payload).readString("id"), optionId: "allowOnce" }, new AbortController().signal, 3));
    };
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const providerId = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, directory.path);
    const teammate = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Ada", null, providerId, Harness.Provider, null, null).toJson()));
    await RuntimePartTests.callAsync(context, "teamrun.teammateUpdate",
      TeammateUpdateParams.of(teammate.id, { model: "model", effort: "high", speed: "fast", mode: "plan" }, providerId).toJson(), ShellClients.mainProcess);
    adapter.calls = [["teamrun_update_teammate", { teammate_id: teammate.id, name: "Bea" }]];

    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend",
      (await RuntimePartTests.toTeammateAsync(context, chat.id, "Rename Ada", providerId)).toJson(), ShellClients.mainProcess);
    await ended;
    const teammates = RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.teammateList", null)).map(t => t.toJson());
    await part.deactivateAsync();

    Assert.isTrue(adapter.results[0] instanceof ToolResult);
    Assert.areEqual(JSON.stringify(["Bea", providerId, "model", "high", "fast", "plan"]), JSON.stringify(teammates.filter(t => t["id"] === teammate.id)
      .map(t => [t["name"], t["providerId"], t["model"], t["effort"], t["speed"], t["mode"]])[0]));
  }

  @TestMethod
  public async letsATeammateBuildAWorkingOrganizationFromNothingThroughItsTools(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new ChangingAdapter(context);
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    context.onPublished = (name, payload) => {
      if (name === "teamrun.approvalCreated")
        void RuntimePartTests.callAsync(context, "teamrun.approvalDecide", { approvalId: JsonReader.fromValue(payload).readString("id"), optionId: "allowOnce" },
          ShellClients.mainProcess);
    };
    const project = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path })).readString("id");
    const chat = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project, title: null })).readString("id");
    const provider = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      { kind: ChangingAdapter.id, label: "Work", profileDir: join(directory.path, "profile") }, ShellClients.mainProcess)).readString("id");
    const alice = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Alice", "Alice", provider, Harness.Provider, null, null).toJson())).readString("id");
    const bo = JsonReader.fromValue(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Bo", "Bo", provider, Harness.Provider, null, null).toJson())).readString("id");
    adapter.steps = [
      new ChangingStep("teamrun_create_organization", () => ({ name: "Shop" })),
      new ChangingStep("teamrun_create_unit_type", t => ({ organization_id: String(t[0]?.["id"]), name: "Team" })),
      new ChangingStep("teamrun_create_unit", t => ({ organization_id: String(t[0]?.["id"]), name: "Design", type_id: String(t[1]?.["id"]) })),
      new ChangingStep("teamrun_place_teammate", t => ({ organization_id: String(t[0]?.["id"]), teammate_id: bo, under_unit_id: String(t[2]?.["id"]) }))
    ];

    const ended = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend", new MessageSendParams(chat, "@Alice build", null, null, [], [alice]).toJson(),
      ShellClients.mainProcess);
    await ended;
    const listed = JsonReader.toJsonValue(await RuntimePartTests.callAsync(context, "teamrun.organizationList", null));
    await part.deactivateAsync();

    Assert.areEqual(4, adapter.results.filter(t => t instanceof ToolResult).length, JSON.stringify(adapter.results));
    const shop = (Array.isArray(listed) ? listed : []).map(t => Organization.fromJson(t)).find(t => t.name === "Shop");
    Assert.isDefined(shop);
    const [type] = shop.nodeTypes;
    const [unit] = shop.departments;
    Assert.isDefined(type);
    Assert.isDefined(unit);
    Assert.areEqual(JSON.stringify([["Team"], [["Design", type.id, "Person"]]]), JSON.stringify([shop.nodeTypes.map(t => t.name),
      shop.departments.map(t => [t.name, t.typeId, t.parent.kind])]));
    Assert.areEqual([`${alice} Person null`, `${bo} Department ${unit.id}`].sort().join(","),
      shop.placements.map(t => `${t.teammateId} ${t.parent.kind} ${String(t.parent.id)}`).sort().join(","));
  }

  @TestMethod
  public async postsAReplyThatFailedWhileNoWindowShowsItsChatAndDismissesItWhenAWindowShowsTheChat(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(new FailingAdapter());
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: null }));
    const provider = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.providerCreate",
      { kind: FailingAdapter.id, label: "Work", profileDir: join(directory.path, "profile") }, ShellClients.mainProcess));
    const teammate = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Alice", "Alice", provider.id, Harness.Provider, null, null).toJson()));

    const replyEnded = context.whenRepliesEnd();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend", new MessageSendParams(chat.id, "@Alice start", null, null, [], [teammate.id]).toJson(),
      ShellClients.mainProcess);
    await replyEnded;
    const posted = context.shownNotices().map(t => [t.kind.text, t.key, t.title]);
    await RuntimePartTests.methodOf(context, "teamrun.windowFocused").handleAsync(new RequestContext(ShellClients.mainProcess,
      { windowId: "w1", shownChatId: chat.id, focused: true, viewedChatIds: [chat.id] }, new AbortController().signal, 2));
    const shown = context.shownNotices().length;
    await part.deactivateAsync();

    Assert.areEqual(JSON.stringify([["teamrun.replyFailed", chat.id, "Alice's reply failed"]]), JSON.stringify(posted));
    Assert.areEqual(0, shown);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async restoresARewoundRepliesFilesThroughTheModuleLeavingTheProjectsGitAlone(withGit: boolean): Promise<void> {
    await using chat = await TeamRunChat.startAsync({ "base.txt": "one\n" }, withGit);
    const git = withGit ? RuntimePartTests.gitState(chat.folder) : null;

    const first = await chat.sendAsync("First", { "base.txt": "first\n", "nested/new.txt": "x\n" });
    const second = await chat.sendAsync("Second", { "base.txt": "second\n" });
    const rewound = await chat.rewindAsync(second.inReplyTo, true);
    const listed = await chat.checkpoints.service.listAsync(new ListRequest(new FolderReference(chat.projectId, chat.folder)));
    const evidence = first.details.find(t => t.kind === DetailKind.FileChange);
    Assert.isDefined(evidence, "The reply had no file change.");
    const payload = JsonReader.fromValue(evidence.payload);
    const changes = payload.readObjectArray("changes");
    const diff = changes[0]?.readNullableString("diff");

    Assert.areEqual(MessageStatus.Completed, first.status);
    Assert.areEqual("Shared working-tree changes (may include other chats or tools): base.txt, nested/new.txt", evidence.text.replaceAll("\\", "/"));
    Assert.areEqual("workingTree", payload.readString("source"));
    Assert.areEqual("update,add", changes.map(t => t.readString("kind")).join(","));
    Assert.isTrue(diff?.includes("-one\n+first") === true, String(diff));
    Assert.areEqual(1, rewound.restoredFiles);
    Assert.isNull(rewound.restoreRefusal);
    Assert.areEqual("first\n", readFileSync(join(chat.folder, "base.txt"), "utf8"));
    Assert.areEqual("x\n", readFileSync(join(chat.folder, "nested", "new.txt"), "utf8"));
    Assert.areEqual(`${Resources.formatCheckpointLabel(first.id)},${Resources.formatCheckpointLabel(second.id)},Before restore`,
      [...listed.checkpoints].sort((a, b) => a.time.getTime() - b.time.getTime()).map(t => t.label).join(","));
    Assert.areEqual(git, withGit ? RuntimePartTests.gitState(chat.folder) : null);
    Assert.areEqual(withGit, existsSync(join(chat.folder, ".git")));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async leavesOutOfARepliesChangesThePathsGitIgnoresButNotItsTrackedFilesAndListsThemAllWithoutGit(withGit: boolean): Promise<void> {
    await using chat = await TeamRunChat.startAsync({ "base.txt": "one\n", ".gitignore": "/_build/\n*.log\n", "kept.log": "old\n" }, withGit);
    if (withGit)
      execFileSync("git", ["add", "-f", "kept.log"], { cwd: chat.folder, windowsHide: true });

    const reply = await chat.sendAsync("Build", { "base.txt": "built\n", "kept.log": "new\n", "_build/out.json": "{}\n", "_build/deep/map.js": "x\n",
      "debug.log": "y\n" });
    const evidence = reply.details.find(t => t.kind === DetailKind.FileChange);
    Assert.isDefined(evidence, `The reply had no file change.\n${chat.describe(reply)}`);
    const changes = JsonReader.fromValue(evidence.payload).readObjectArray("changes");
    const listed = changes.map(t => relative(chat.folder, t.readString("path")).split(sep).join("/")).sort();

    Assert.areEqual(withGit ? "base.txt,kept.log" : "_build/deep/map.js,_build/out.json,base.txt,debug.log,kept.log", listed.join(","),
      `The reply listed ${listed.join(",")}.\n${chat.describe(reply)}`);
    Assert.isTrue(changes.every(t => !Object.isNull(t.readNullableString("diff"))));
    Assert.isFalse(reply.details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
  }

  @TestMethod
  public async restoresOnlyThePathsTheRemovedRepliesChangedLeavingAChangeMadeOutsideThemAsItIs(): Promise<void> {
    await using chat = await TeamRunChat.startAsync({ "base.txt": "one\n", "other.txt": "o\n" }, false);
    const reply = await chat.sendAsync("First", { "base.txt": "first\n", "nested/new.txt": "x\n" });
    writeFileSync(join(chat.folder, "other.txt"), "outside\n");
    mkdirSync(join(chat.folder, "late"));
    writeFileSync(join(chat.folder, "late", "file.txt"), "late\n");

    const rewound = await chat.rewindAsync(reply.inReplyTo, true);

    Assert.areEqual(2, rewound.restoredFiles);
    Assert.isNull(rewound.restoreRefusal);
    Assert.areEqual("one\n", readFileSync(join(chat.folder, "base.txt"), "utf8"));
    Assert.isFalse(existsSync(join(chat.folder, "nested")));
    Assert.areEqual("outside\n", readFileSync(join(chat.folder, "other.txt"), "utf8"));
    Assert.areEqual("late\n", readFileSync(join(chat.folder, "late", "file.txt"), "utf8"));
  }

  @TestMethod
  public async restoresNoFilesAndSaysWhyWhenTheProjectsFolderIsGone(): Promise<void> {
    await using chat = await TeamRunChat.startAsync({ "base.txt": "one\n" }, false);
    const reply = await chat.sendAsync("First", { "base.txt": "first\n" });
    rmSync(chat.folder, { recursive: true });

    const rewound = await chat.rewindAsync(reply.inReplyTo, true);

    Assert.isNull(rewound.restoredFiles);
    Assert.areEqual(Resources.formatRestoreRefusal("FolderMissing"), rewound.restoreRefusal);
    Assert.areEqual(2, rewound.removedMessageIds.length);
    Assert.isFalse(existsSync(chat.folder));
  }

  @TestMethod
  public async restoresNoFilesForAReplyTheModuleTookNoCheckpointBefore(): Promise<void> {
    await using chat = await TeamRunChat.startAsync(null, false);
    const reply = await chat.sendAsync("First", {});
    mkdirSync(chat.folder);
    writeFileSync(join(chat.folder, "later.txt"), "later\n");

    const rewound = await chat.rewindAsync(reply.inReplyTo, true);

    Assert.areEqual(MessageStatus.Failed, reply.status);
    Assert.isUndefined(reply.details.find(t => t.kind === DetailKind.FileChange));
    Assert.isNull(rewound.restoredFiles);
    Assert.areEqual(Resources.noCheckpointRefusal, rewound.restoreRefusal);
    Assert.areEqual("later\n", readFileSync(join(chat.folder, "later.txt"), "utf8"));
  }

  @TestMethod
  public async servesEveryToolComputerUseRegistersWhileItsSettingIsOnAndRegistersNoneTeamRunDoesNotList(): Promise<void> {
    const part = new ComputerUseRuntimePart(() => ComputerUseHarness.backend());

    const { registered, served } = await ComputerUseHarness.runAsync(part, new AnsweringAsker([]), async context => {
      await part.activateAsync(context);
      const session = context.tools.openSession(ComputerUseHarness.SCOPE, {});
      return { registered: session.listTools().map(t => t.name), served: (await new RuntimeToolSession(session).listToolsAsync()).map(t => t["name"]) };
    });

    Assert.areEqual(JSON.stringify([...RuntimeResources.computerUseTools].sort()), JSON.stringify([...registered].sort()));
    Assert.areEqual(JSON.stringify(registered), JSON.stringify(served));
  }

  @TestMethod
  public async findsTheAppsServiceComputerUsePublishesOnceItIsActive(): Promise<void> {
    const part = new ComputerUseRuntimePart(() => ComputerUseHarness.backend());

    const service = await ComputerUseHarness.runAsync(part, new AnsweringAsker([]), async context => {
      await part.activateAsync(context);
      return context.getService(ComputerUseHarness.APPS_SERVICE, AppsService);
    });

    Assert.isTrue(service instanceof AppsService);
  }

  @TestMethod
  public async refusesAListedToolAndListsNoneOnceDesktopCoreSwitchesTheModuleOff(): Promise<void> {
    const part = new ComputerUseRuntimePart(() => ComputerUseHarness.backend());
    const asker = new AnsweringAsker([]);

    const { listed, called } = await ComputerUseHarness.runAsync(part, asker, async context => {
      await part.activateAsync(context);
      await part.deactivateAsync();
      return await RuntimePartTests.callListedToolAsync(context);
    });

    Assert.areEqual("[]", JSON.stringify(listed));
    Assert.areEqual(RuntimePartTests.unregistered(), JSON.stringify(called));
    Assert.areEqual(0, asker.asks.length);
  }

  @TestMethod
  public async refusesAListedToolAndListsNoneOnLinuxWhereNoldovaDesktopDoesNotActivateComputerUse(): Promise<void> {
    const manifest = JsonReader.parse(readFileSync(join(dirname(fileURLToPath(import.meta.resolve("@noldova/computer-use/package.json"))), "module.json"),
      "utf8")).toJson();
    const declaration = ModuleDeclaration.fromJson({ id: manifest["id"], version: manifest["version"], displayName: manifest["displayName"],
      description: manifest["description"], dependencies: {}, runtimePackage: null, contributes: {}, platforms: manifest["platforms"] });
    const part = new ComputerUseRuntimePart(() => ComputerUseHarness.backend());
    const asker = new AnsweringAsker([]);

    const { listed, called } = await ComputerUseHarness.runAsync(part, asker, async context => await RuntimePartTests.callListedToolAsync(context));

    Assert.areEqual(JSON.stringify([false, true, true]), JSON.stringify(["linux", "win32", "darwin"].map(t => declaration.runsOn(t))));
    Assert.areEqual("[]", JSON.stringify(listed));
    Assert.areEqual(RuntimePartTests.unregistered(), JSON.stringify(called));
    Assert.areEqual(0, asker.asks.length);
  }

  private static async goOnAfterUpdateAsync(directory: TemporaryDirectory, database: MemoryModuleDatabase, checkpoints: CheckpointsModule,
    adapter: FailingAdapter | EarlyAdapter): Promise<RecordingPartContext> {
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const next = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const registry = new ProviderKindRegistry();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    const restarted = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    context.updates.answer("isPreparing", true);
    await part.activateAsync(context);
    const project = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.projectOpen", { rootPath: directory.path }));
    const chat = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.chatCreate", { projectId: project.id, title: "Work" }));
    const providerId = await RuntimePartTests.providerIdAsync(context, adapter.descriptor.id, directory.path);
    const params = (await RuntimePartTests.toTeammateAsync(context, chat.id, "While it updates", providerId)).toJson();
    await RuntimePartTests.callAsync(context, "teamrun.messageSend", params, ShellClients.mainProcess);
    await part.deactivateAsync();
    if (adapter instanceof EarlyAdapter)
      adapter.context = next;
    const reconcile = ChatEngine.prototype.reconcileAsync;
    ChatEngine.prototype.reconcileAsync = async function (this: ChatEngine): Promise<readonly Message[]> {
      const interrupted = await reconcile.call(this);
      await this.waitForIdle();
      return interrupted;
    };
    try {
      await restarted.activateAsync(next);
    }
    finally {
      ChatEngine.prototype.reconcileAsync = reconcile;
      await restarted.deactivateAsync();
    }
    return next;
  }

  private static async providerIdAsync(context: RecordingPartContext, kind: string, folder: string): Promise<string> {
    const provider = await RuntimePartTests.callAsync(context, "teamrun.providerCreate", new ProviderCreateParams(kind, "Work", join(folder, "profiles", kind)).toJson(), ShellClients.mainProcess);
    return IdentifiedResult.fromJson(provider).id;
  }

  private static realAdapterOf(kind: string, directory: TemporaryDirectory): IProviderAdapter {
    const locator = new ExecutableLocator(process.platform, process.arch, [], directory.path, undefined, directory.resolve("Windows"), directory.resolve("usr", "bin", "tar"));
    return new ProviderKindRegistryFactory({}, locator).create("1.0.0", directory.path,
      new NodeProcessStarter(new ProcessTerminator(process.platform))).get(kind);
  }

  private static toolsOf(adapter: { readonly request: TurnRequest | null }): TurnTools {
    const tools = adapter.request?.tools;
    Assert.isDefined(tools);
    Assert.isNotNull(tools);
    return tools;
  }

  private static grantsOf(value: unknown): readonly ComputerUseGrant[] {
    return JsonReader.fromValue({ grants: value }).readObjectArray("grants").map(t => ComputerUseGrant.fromJson(t.toJson()));
  }

  private static statusOfAsync(url: string): Promise<number> {
    return new Promise((resolve, reject) => {
      const sent = request(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer wrong" } },
        response => {
          response.resume();
          resolve(response.statusCode ?? 0);
        });
      sent.once("error", reject);
      sent.end(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }));
    });
  }

  private static waitingFailed(context: RecordingPartContext): Promise<void> {
    return new Promise(resolve => {
      context.onPublished = (name, payload) => {
        if (name === "teamrun.waitingMessagesChanged" && WaitingMessagesPayload.fromJson(payload).messages.some(t => !Object.isNull(t.failure))) {
          context.onPublished = null;
          resolve();
        }
      };
    });
  }

  private static async plansAsync(context: RecordingPartContext, chatId: string): Promise<string> {
    const page = ReplyPage.fromJson(await RuntimePartTests.callAsync(context, "teamrun.messagePlanPage", new MessagePageParams(chatId, null, null, 50).toJson()));
    return JSON.stringify(page.replies.map(t => [t.preview.id, ReplyPlan.ofDetails(t.preview.details)?.toJson() ?? null]));
  }

  private static isTaskOf(command: string, description: string): boolean {
    return description.endsWith(`'s background task ${command} is running.`);
  }

  private static allowsCards(context: RecordingPartContext): string[] {
    const asked: string[] = [];
    const published = context.onPublished;
    context.onPublished = (name, payload) => {
      published?.(name, payload);
      if (name !== "teamrun.approvalCreated")
        return;
      const approval = JsonReader.fromValue(payload);
      asked.push(approval.readString("nativeKind"));
      void RuntimePartTests.callAsync(context, "teamrun.approvalDecide", { approvalId: approval.readString("id"), optionId: "allowOnce" },
        ShellClients.mainProcess);
    };
    return asked;
  }

  private static searchSavedAsync(context: RecordingPartContext): Promise<unknown> {
    return RuntimePartTests.callAsync(context, "teamrun.messageSearch", { query: "saved", limit: 1 });
  }

  private static linesWithoutCommand(context: RecordingPartContext): string {
    return context.lines.filter(t => t !== RuntimeResources.formatCommandNotWritten("ProductFileException") && !RuntimePartTests.isTiming(t)).join("\n");
  }

  private static isTiming(line: string): boolean {
    return line.startsWith("The runtime was held for ");
  }

  private static filesOf(folder: string, chatId: string): readonly string[] {
    return [join(folder, "chats", chatId, "work.txt"), join(folder, "scratch", chatId, "note.txt"), join(folder, "pages", chatId, "page.html"),
      join(folder, "attachments", "draft-files", chatId, "draft.txt"), join(folder, "attachments", "waiting-files", chatId, "w1", "waiting.txt"),
      join(folder, "attachments", `${chatId}.txt`)];
  }

  private static callAsync(context: RecordingPartContext, method: string, payload: JsonValue, client: string = "tests"): Promise<unknown> {
    const handler = context.methods.get(method);
    if (handler === undefined)
      throw new Error(`The part did not register ${method}.`);

    return handler.handleAsync(new RequestContext(client, payload, new AbortController().signal, 1));
  }

  private static async startWatchingAsync(context: RecordingPartContext, adapter: ChangingAdapter, folder: string): Promise<RuntimePart> {
    const registry = new ProviderKindRegistry();
    registry.register(adapter);
    const part = new RuntimePart(new RecordingRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const provider = await RuntimePartTests.providerIdAsync(context, ChangingAdapter.id, folder);
    const { id } = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Ada", null, provider, Harness.Provider, null, null).toJson(), ShellClients.mainProcess));
    const rule = new AutomationRule("New issues", id, null, null, "Look at it.", null, null, new AutomationWatch(AutomationEventKind.IssueOpened, "sample/trial", false));
    await RuntimePartTests.callAsync(context, "teamrun.automationSave",
      new AutomationSaveParams(null, rule, null, new AutomationModeLevel(ChangingAdapter.id, null, null)).toJson(), ShellClients.mainProcess);
    return part;
  }

  private static automationsAsync(context: RecordingPartContext, isReached: (told: AutomationsPayload) => boolean): Promise<AutomationsPayload> {
    const nextAsync = async (): Promise<AutomationsPayload> => {
      for (;;) {
        const told = (context.published.get("teamrun.automationsChanged") ?? []).map(t => AutomationsPayload.fromJson(t)).find(isReached);
        if (!Object.isUndefined(told))
          return told;
        await new Promise<void>(resolve => setImmediate(resolve));
      }
    };
    return BoundedWait.endAsync(nextAsync());
  }

  private static async toTeammateAsync(context: RecordingPartContext, chatId: string, text: string, providerId: string,
    mode: string | null = null): Promise<MessageSendParams> {
    const listed = RuntimePartTests.itemsOf(await RuntimePartTests.callAsync(context, "teamrun.teammateList", null));
    const { id } = IdentifiedResult.fromJson(await RuntimePartTests.callAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams(`Worker ${listed.length + 1}`, null, providerId, Harness.Provider, null, null, null, mode).toJson(), ShellClients.mainProcess));
    await RuntimePartTests.callAsync(context, "teamrun.chatAddMember", new ChatMemberParams(chatId, id).toJson(), ShellClients.mainProcess);
    await RuntimePartTests.callAsync(context, "teamrun.chatResponderSet", new ChatResponderParams(chatId, new ChatResponder(id), true).toJson(),
      ShellClients.mainProcess);
    return new MessageSendParams(chatId, text, null, null);
  }

  private static failureCodeAsync(context: RecordingPartContext, method: string, payload: JsonObject, client: string): Promise<unknown> {
    return RuntimePartTests.callAsync(context, method, payload, client).then(() => null, (t: unknown) => t instanceof MethodFailureException ? t.failure.code : t);
  }

  private static gitState(folder: string): string {
    const git = (...args: string[]): string => execFileSync("git", args, { cwd: folder, encoding: "utf8", windowsHide: true });
    return [readFileSync(join(folder, ".git", "index")).toString("base64"), git("for-each-ref")].join("\n");
  }

  private static async callListedToolAsync(context: RecordingPartContext): Promise<{ listed: readonly JsonObject[]; called: JsonObject }> {
    const session = new RuntimeToolSession(context.tools.openSession(ComputerUseHarness.SCOPE, {}));
    return {
      listed: await session.listToolsAsync(),
      called: await session.callToolAsync(ComputerUseHarness.LISTED_TOOL, {}, new AbortController().signal)
    };
  }

  private static unregistered(): string {
    return JSON.stringify({ content: [{ type: "text", text: `Unavailable: The tool ${ComputerUseHarness.LISTED_TOOL} is not registered.` }], isError: true });
  }
}

class RecordingRegistries implements IProviderKindRegistryFactory {
  public readonly registry: ProviderKindRegistry;
  public productVersion: string | null = null;
  public dataDirectory: string | null = null;
  public log: ILog | null | undefined = undefined;
  public apiKeys: IProviderApiKeys | null | undefined = undefined;
  public readStepLimit: (() => number | null) | undefined = undefined;
  public timer: ITimer | undefined = undefined;
  public starter: IProcessStarter | undefined = undefined;

  public constructor(registry: ProviderKindRegistry) {
    this.registry = registry;
  }

  public create(productVersion: string, dataDirectory: string, starter: IProcessStarter, log?: ILog | null,
    apiKeys?: IProviderApiKeys | null, readStepLimit?: () => number | null, timer?: ITimer): ProviderKindRegistry {
    this.starter = starter;
    this.readStepLimit = readStepLimit;
    this.timer = timer;
    this.productVersion = productVersion;
    this.dataDirectory = dataDirectory;
    this.log = log;
    this.apiKeys = apiKeys;
    return this.registry;
  }
}

class CatalogRegistries extends RecordingRegistries {
  private readonly catalog: IAcpAgentCatalog;

  public constructor(registry: ProviderKindRegistry, catalog: IAcpAgentCatalog) {
    super(registry);
    this.catalog = catalog;
  }

  public createAcpCatalog(): IAcpAgentCatalog {
    return this.catalog;
  }
}

class ToolCallingAdapter implements IProviderAdapter {
  public static readonly id: string = "tool-calling";

  public readonly descriptor: ProviderKind = new ProviderKind(ToolCallingAdapter.id, "Tool-calling provider", true, false);
  public readonly modes: readonly ProviderMode[] = [];
  public readonly defaultMode: string | null = null;
  public readonly answers: unknown[] = [];
  public chatId: string = "";
  public issue: string = "";
  public request: TurnRequest | null = null;

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    return Promise.resolve();
  }

  public listModels(_provider: Provider | null): Promise<ProviderModelList> {
    return Promise.resolve(new ProviderModelList([new ProviderModel("model", "model", "Fixture", ["high"], true, null, true)], true));
  }

  public async runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    this.request = request;
    Assert.isNotNull(request.tools, "The turn got no tools.");
    const host = request.tools.host;
    const observed = new ObservedSettings(ToolCallingAdapter.id, "model", "high", "1.0.0");
    await listener.onStartedAsync(new TurnStart("session-1", false));
    await listener.onObservedAsync(observed);
    this.answers.push(await host.listToolsAsync(signal));
    this.answers.push(await host.callToolAsync("teamrun_list_projects", {}, signal));
    this.answers.push(await host.callToolAsync("teamrun_list_chats", {}, signal));
    this.answers.push(await host.callToolAsync("teamrun_list_messages", { chat_id: this.chatId }, signal));
    this.answers.push(await host.callToolAsync("teamrun_list_approvals", { chat_id: this.chatId, pending: false }, signal));
    this.answers.push(await host.callToolAsync("teamrun_list_approvals", { chat_id: this.chatId, pending: true }, signal));
    this.answers.push(await host.callToolAsync("teamrun_check_provider", { provider_id: "missing" }, signal));
    this.answers.push(await host.callToolAsync("teamrun_list_messages", {}, signal));
    this.answers.push(await host.callToolAsync("checkpoints_list", {}, signal));
    this.answers.push(await host.callToolAsync("teamrun_list_providers", {}, signal));
    this.answers.push(await host.callToolAsync("teamrun_list_teammates", {}, signal));
    if (this.issue.length > 0)
      this.answers.push(await host.callToolAsync("teamrun_give_issue", { issue: this.issue, teammate_id: "t1" }, signal));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Listed.", null, null));
    return new TurnResult(TurnOutcome.Completed, "session-1", observed, null);
  }

  public forkSession(_request: ForkRequest): Promise<ForkedSession> {
    return Promise.reject(new Error("The fixture forks no sessions."));
  }

  public shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

class FailingAdapter implements IProviderAdapter {
  public static readonly id: string = "failing";

  public readonly descriptor: ProviderKind = new ProviderKind(FailingAdapter.id, "Failing provider", true, false);
  public readonly modes: readonly ProviderMode[] = [];
  public readonly defaultMode: string | null = null;

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    return Promise.resolve();
  }

  public listModels(_provider: Provider | null): Promise<ProviderModelList> {
    return Promise.resolve(new ProviderModelList([new ProviderModel("model", "model", "Fixture", ["high"], true, null, true)], true));
  }

  public runTurn(_request: TurnRequest, _listener: ITurnListener, _signal: AbortSignal): Promise<TurnResult> {
    return Promise.reject(new Error("The provider stopped."));
  }

  public forkSession(_request: ForkRequest): Promise<ForkedSession> {
    return Promise.reject(new Error("The fixture forks no sessions."));
  }

  public shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

class MentioningAdapter implements IProviderAdapter {
  public static readonly id: string = "mentioning";

  public readonly descriptor: ProviderKind;
  public readonly takesTeamRunTools: boolean = true;
  public readonly modes: readonly ProviderMode[] = [new ProviderMode("bypass", "Bypass", null, true)];
  public readonly defaultMode: string | null = "bypass";
  public turns: number = 0;
  public handOffs: number = Number.POSITIVE_INFINITY;
  public readonly instructions: (string | null)[] = [];
  public readonly environments: Readonly<Record<string, string>>[] = [];
  public readonly sharedServers: string[] = [];

  public constructor(usualFolder: string | null = null) {
    this.descriptor = new ProviderKind(MentioningAdapter.id, "Mentioning provider", true, false, null,
      Object.isNull(usualFolder) ? null : new ProviderProfile("MENTIONING_HOME", null, usualFolder));
  }

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    return Promise.resolve();
  }

  public listModels(_provider: Provider | null): Promise<ProviderModelList> {
    return Promise.resolve(new ProviderModelList([new ProviderModel("model", "model", "Fixture", ["high"], true, null, true)], true));
  }

  public async runTurn(request: TurnRequest, listener: ITurnListener, _signal: AbortSignal): Promise<TurnResult> {
    this.turns++;
    this.instructions.push(request.instructions);
    this.environments.push(request.environment);
    this.sharedServers.push(request.sharedServers.map(t => t.name).join("+"));
    const session = `session-${this.turns}`;
    const observed = new ObservedSettings(MentioningAdapter.id, "model", "high", "1.0.0");
    await listener.onStartedAsync(new TurnStart(session, false));
    await listener.onObservedAsync(observed);
    const next = request.instructions?.startsWith("Alice") === true ? "@Bob over to you" : "@Alice over to you";
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, this.turns > this.handOffs ? "Done." : next, null, null));
    return Promise.resolve(new TurnResult(TurnOutcome.Completed, session, observed, null));
  }

  public sharedServerUnavailable(_definition: SharedMcpServerDefinition): SharedMcpRefusal | null {
    return null;
  }

  public forkSession(_request: ForkRequest): Promise<ForkedSession> {
    return Promise.reject(new Error("The fixture forks no sessions."));
  }

  public shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

class EarlyAdapter extends MentioningAdapter {
  public readonly awake: string[] = [];
  public listed: readonly string[] = [];
  public context: RecordingPartContext | null = null;

  public constructor() {
    super();
    this.handOffs = 0;
  }

  public override async runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const result = await super.runTurn(request, listener, signal);
    Assert.isNotNull(request.tools, "The turn got no tools.");
    this.listed = (await request.tools.host.listToolsAsync(signal)).map(t => JsonReader.fromValue(t).readString("name"));
    this.awake.push(...this.context?.openAwake ?? []);
    return result;
  }
}

class ServerPathAdapter extends MentioningAdapter {
  public override readonly descriptor: ProviderKind = new ProviderKind(MentioningAdapter.id, "Server path provider", true, false, null, null, false, null,
    false, null, false, null, null, false, false, { resume: false, fork: false, ownMcpServersUnavailable: null }, null, true, false, true, false, [], true);
}

class ChangingAdapter implements IProviderAdapter {
  public static readonly id: string = "changing";

  public readonly descriptor: ProviderKind = new ProviderKind(ChangingAdapter.id, "Changing provider", true, false);
  public modes: readonly ProviderMode[] = [];
  public defaultMode: string | null = null;
  public readonly results: (ToolResult | ToolFailure)[] = [];
  public calls: readonly [string, JsonObject][] = [];
  public steps: readonly ChangingStep[] = [];
  public holds: boolean = false;
  public turns: number = 0;
  public startProgram: (() => Promise<void>) | null = null;
  private readonly context: RecordingPartContext;

  public constructor(context: RecordingPartContext) {
    this.context = context;
  }

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    return Promise.resolve();
  }

  public listModels(_provider: Provider | null): Promise<ProviderModelList> {
    const model = new ProviderModel("model", "model", "Fixture", ["high"], true, null, true, null, {}, [new ProviderSpeed("fast")]);
    return Promise.resolve(new ProviderModelList([model], true));
  }

  public async runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const observed = new ObservedSettings(ChangingAdapter.id, "model", "high", "1.0.0");
    this.turns++;
    if (!Object.isNull(this.startProgram))
      await this.startProgram();
    await listener.onStartedAsync(new TurnStart("session-1", false));
    await listener.onObservedAsync(observed);
    if (this.holds) {
      await new Promise(resolve => signal.addEventListener("abort", resolve, { once: true }));
      return new TurnResult(TurnOutcome.Interrupted, "session-1", observed, null);
    }
    for (const [name, input] of this.calls) {
      if (request.tools?.approvedTools.includes(name) !== true)
        await listener.onApprovalRequested(new ApprovalAsk(name, ApprovalKind.Permission, name, name, input,
          [new ApprovalOption("allowOnce", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]));
      const session = this.context.tools.sessions.at(-1);
      Assert.isDefined(session, "The fixture has no tool session.");
      this.results.push(await session.callAsync(name, input));
    }
    const answers: JsonObject[] = [];
    for (const step of this.steps) {
      const session = this.context.tools.sessions.at(-1);
      if (Object.isUndefined(session))
        throw new Error("The fixture has no tool session.");
      const result = await session.callAsync(step.name, step.inputOf(answers));
      this.results.push(result);
      const text = result instanceof ToolResult ? String(result.content.at(0)?.value) : "";
      answers.push(text.startsWith("{") ? JsonReader.parse(text).toJson() : {});
    }
    return new TurnResult(TurnOutcome.Completed, "session-1", observed, null);
  }

  public forkSession(_request: ForkRequest): Promise<ForkedSession> {
    return Promise.reject(new Error("The fixture forks no sessions."));
  }

  public shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

class ChangingStep {
  public readonly name: string;
  public readonly inputOf: (answers: readonly JsonObject[]) => JsonObject;

  public constructor(name: string, inputOf: (answers: readonly JsonObject[]) => JsonObject) {
    this.name = name;
    this.inputOf = inputOf;
  }
}

class CommandModeAdapter implements IProviderAdapter {
  public static readonly id: string = "command-mode";

  public readonly descriptor: ProviderKind = new ProviderKind(CommandModeAdapter.id, "Command-mode provider", true, false);
  public readonly modes: readonly ProviderMode[] = [new ProviderMode("ask", "Ask"), new ProviderMode("all", "All", null, true),
    new ProviderMode("look", "Look", null, false, true)];
  public readonly defaultMode: string | null = "ask";
  public readonly answers: unknown[] = [];
  public request: TurnRequest | null = null;
  public command: string = "npm run build";
  public reportsTask: boolean = false;
  public readonly woken: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private readonly waiters: [number, () => void][] = [];

  public answered(count: number): Promise<void> {
    const waiting = Promise.withResolvers<void>();
    this.waiters.push([count, waiting.resolve]);
    return waiting.promise;
  }

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    return Promise.resolve();
  }

  public listModels(_provider: Provider | null): Promise<ProviderModelList> {
    return Promise.resolve(new ProviderModelList([new ProviderModel("model", "model", "Fixture", ["high"], true, null, true)], true, false, null, false, this.modes,
      this.defaultMode));
  }

  public async runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const observed = new ObservedSettings(CommandModeAdapter.id, "model", "high", "1.0.0");
    await listener.onStartedAsync(new TurnStart("session-1", false));
    await listener.onObservedAsync(observed);
    if (this.reportsTask) {
      await listener.onTaskStartedAsync(new TaskStart("t1", "npm run dev", () => Promise.resolve()));
      listener.onTaskOutput("t1", "serving\n");
    }
    if (request.prompt.includes("Build it")) {
      this.request = request;
      Assert.isNotNull(request.tools);
      this.answers.push(await request.tools.host.callToolAsync("teamrun_run_in_background", { command: this.command, description: "Build the app" }, signal));
      for (const [count, resolve] of this.waiters)
        if (this.answers.length >= count)
          resolve();
    }
    else
      this.woken.resolve();
    return new TurnResult(TurnOutcome.Completed, "session-1", observed, null);
  }

  public forkSession(_request: ForkRequest): Promise<ForkedSession> {
    return Promise.reject(new Error("The fixture forks no sessions."));
  }

  public shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

class ProviderDouble implements IProviderAdapter {
  public readonly descriptor: ProviderKind;
  public readonly modes: readonly ProviderMode[];
  public readonly defaultMode: string | null;
  public readonly takesTeamRunTools: boolean;
  public readonly planMode: string | null;
  public readonly answers: unknown[] = [];
  public readonly prompts: string[] = [];
  public command: string = "npm run build";
  public holds: boolean = false;
  private readonly recorded: (() => void)[] = [];

  public constructor(real: IProviderAdapter) {
    this.descriptor = real.descriptor;
    this.modes = real.modes;
    this.defaultMode = real.defaultMode;
    this.takesTeamRunTools = real.takesTeamRunTools === true;
    this.planMode = real.planMode ?? null;
  }

  public async recordedAsync(done: () => boolean): Promise<void> {
    while (!done())
      await new Promise<void>(resolve => this.recorded.push(resolve));
  }

  public wakes(): string[] {
    return this.prompts.filter(t => t.includes("From TeamRun: "));
  }

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    return Promise.resolve();
  }

  public listModels(_provider: Provider | null): Promise<ProviderModelList> {
    return Promise.resolve(new ProviderModelList([new ProviderModel("model", "model", "Fixture", ["high"], true, null, true)], true));
  }

  public async runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const observed = new ObservedSettings(this.descriptor.id, "model", "high", "1.0.0");
    await listener.onStartedAsync(new TurnStart(`${this.descriptor.id}-session`, this.prompts.length > 0));
    await listener.onObservedAsync(observed);
    this.prompts.push(request.prompt);
    this.record();
    const endpoint = request.tools?.endpoint ?? null;
    if (request.prompt.includes("Build it")) {
      if (Object.isNull(endpoint)) {
        this.answers.push({ content: [{ type: "text", text: "The turn has no endpoint." }], isError: true });
        this.record();
        return new TurnResult(TurnOutcome.Completed, `${this.descriptor.id}-session`, observed, null);
      }
      const token = endpoint.issueKept();
      try {
        this.answers.push(await ProviderDouble.callAsync(endpoint.url, token, { command: this.command, description: "Build the app" }));
        this.record();
        if (this.holds && !signal.aborted)
          await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
      }
      finally {
        endpoint.revoke(token);
      }
    }
    return new TurnResult(signal.aborted ? TurnOutcome.Interrupted : TurnOutcome.Completed, `${this.descriptor.id}-session`, observed, null);
  }

  public forkSession(_request: ForkRequest): Promise<ForkedSession> {
    return Promise.reject(new Error("The fixture forks no sessions."));
  }

  public shutdown(): Promise<void> {
    return Promise.resolve();
  }

  private static callAsync(url: string, token: string, input: JsonObject): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const headers = { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` };
      const sent = request(url, { method: "POST", headers }, response => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => { text += chunk; });
        response.on("end", () => resolve(ProviderDouble.resultOf(text) ?? { content: [{ type: "text", text: `${response.statusCode} ${text}` }], isError: true }));
      });
      sent.on("error", reject);
      sent.end(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "teamrun_run_in_background", arguments: input } }));
    });
  }

  private static resultOf(text: string): unknown {
    try {
      return JsonReader.parse(text).toJson()["result"] ?? null;
    }
    catch {
      return null;
    }
  }

  private record(): void {
    for (const resolve of this.recorded.splice(0))
      resolve();
  }
}

class RefusingToCloseEndpoint extends McpHttpEndpoint {
  public override async closeAsync(): Promise<void> {
    await super.closeAsync();
    throw new Error("The fixture cannot close.");
  }
}

class PermissionAdapter implements IProviderAdapter {
  public static readonly id: string = "permission-asking";

  public readonly descriptor: ProviderKind = new ProviderKind(PermissionAdapter.id, "Permission-asking provider", true, false);
  public readonly modes: readonly ProviderMode[] = [];
  public readonly defaultMode: string | null = null;
  public answer: string | null = null;
  private readonly context: RecordingPartContext;

  public constructor(context: RecordingPartContext) {
    this.context = context;
  }

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    return Promise.resolve();
  }

  public listModels(_provider: Provider | null): Promise<ProviderModelList> {
    return Promise.resolve(new ProviderModelList([new ProviderModel("model", "model", "Fixture", ["high"], true, null, true)], true));
  }

  public async runTurn(_request: TurnRequest, listener: ITurnListener, _signal: AbortSignal): Promise<TurnResult> {
    const observed = new ObservedSettings(PermissionAdapter.id, "model", "high", "1.0.0");
    await listener.onStartedAsync(new TurnStart("session-1", false));
    await listener.onObservedAsync(observed);
    const session = this.context.tools.sessions.at(-1);
    Assert.isDefined(session, "The fixture has no tool session.");
    const result = await session.callAsync("notes_delete", {});
    if (!(result instanceof ToolResult)) {
      this.answer = null;
      return new TurnResult(TurnOutcome.Completed, "session-1", observed, null);
    }
    const [content] = result.content;
    Assert.isDefined(content, "The tool's result had no content.");
    this.answer = content.value;
    return new TurnResult(TurnOutcome.Completed, "session-1", observed, null);
  }

  public forkSession(_request: ForkRequest): Promise<ForkedSession> {
    return Promise.reject(new Error("The fixture forks no sessions."));
  }

  public shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

class TeamRunChat implements AsyncDisposable {
  public readonly checkpoints: CheckpointsModule;
  public readonly folder: string;
  public readonly projectId: string;
  private readonly directory: TemporaryDirectory;
  private readonly database: MemoryModuleDatabase;
  private readonly context: RecordingPartContext;
  private readonly part: RuntimePart;
  private readonly adapter: WritingAdapter;
  private readonly chatId: string;
  private readonly teammateId: string;

  private constructor(fields: Pick<TeamRunChat, "checkpoints" | "folder" | "projectId">, directory: TemporaryDirectory, database: MemoryModuleDatabase,
    context: RecordingPartContext, part: RuntimePart, adapter: WritingAdapter, chatId: string, teammateId: string) {
    this.checkpoints = fields.checkpoints;
    this.folder = fields.folder;
    this.projectId = fields.projectId;
    this.directory = directory;
    this.database = database;
    this.context = context;
    this.part = part;
    this.adapter = adapter;
    this.chatId = chatId;
    this.teammateId = teammateId;
  }

  public static async startAsync(files: Readonly<Record<string, string>> | null, withGit: boolean): Promise<TeamRunChat> {
    const directory = new TemporaryDirectory();
    const database = new MemoryModuleDatabase(HostedMigrations.all);
    const checkpoints = await CheckpointsModule.startAsync();
    const folder = directory.resolve("project");
    if (!Object.isNull(files))
      for (const [name, content] of Object.entries(files)) {
        mkdirSync(dirname(join(folder, name)), { recursive: true });
        writeFileSync(join(folder, name), content);
      }
    if (withGit) {
      const git = (...args: string[]): void => {
        execFileSync("git", args, { cwd: folder, windowsHide: true });
      };
      git("init", "-q");
      git("-c", "core.autocrlf=false", "add", "-A");
    }
    const context = new RecordingPartContext(directory.resolve("module"), database, directory.resolve("module"), checkpoints.services);
    const registry = new ProviderKindRegistry();
    const adapter = new WritingAdapter();
    registry.register(adapter);
    const part = new RuntimePart(new FixedRegistries(registry), "1.2.3");
    await part.activateAsync(context);
    const call = (method: string, payload: JsonValue): Promise<unknown> => TeamRunChat.callAsync(context, method, payload);
    const project = Project.fromJson(await call("teamrun.projectOpen", { rootPath: folder }));
    const chat = IdentifiedResult.fromJson(await call("teamrun.chatCreate", { projectId: project.id, title: null }));
    const provider = IdentifiedResult.fromJson(await TeamRunChat.callAsync(context, "teamrun.providerCreate", { kind: WritingAdapter.id, label: "Work",
      profileDir: directory.resolve("profile") },
      ShellClients.mainProcess));
    const teammate = IdentifiedResult.fromJson(await call("teamrun.teammateCreate", new TeammateCreateParams("Alice", "Alice", provider.id,
      Harness.Provider, null, null).toJson()));
    return new TeamRunChat({ checkpoints, folder: project.rootPath, projectId: project.id }, directory, database, context, part, adapter, chat.id, teammate.id);
  }

  public async sendAsync(text: string, writes: Readonly<Record<string, string>>): Promise<Message> {
    this.adapter.writes = writes;
    const params = new MessageSendParams(this.chatId, `@Alice ${text}`, null, null, [], [this.teammateId]);
    const ended = this.context.whenRepliesEnd();
    await TeamRunChat.callAsync(this.context, "teamrun.messageSend", params.toJson(), ShellClients.mainProcess);
    await ended;
    const reply = (await this.messagesAsync()).filter(t => t.author !== MessageAuthor.User).at(-1);
    if (Object.isUndefined(reply))
      throw new Error("The chat has no reply.");
    return reply;
  }

  public describe(reply: Message): string {
    return ["Details:", ...reply.details.map(t => `${t.kind} ${t.text}`), "TeamRun's log:", ...this.context.lines, "Checkpoints log:",
      ...this.checkpoints.context.lines].join("\n");
  }

  public async rewindAsync(messageId: string | null, restoreFiles: boolean): Promise<ChatRewindResult> {
    return ChatRewindResult.fromJson(await TeamRunChat.callAsync(this.context, "teamrun.chatRewind",
      { chatId: this.chatId, messageId, restoreFiles }));
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.part.deactivateAsync();
    await this.checkpoints[Symbol.asyncDispose]();
    this.database[Symbol.dispose]();
    this.directory[Symbol.dispose]();
  }

  private async messagesAsync(): Promise<readonly Message[]> {
    await using reading = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(this.database), new DataSource("reading", this.directory.path)),
      this.directory.path);
    return await new MessagesService(reading).listAsync(new MessageListParams(this.chatId, null));
  }

  private static callAsync(context: RecordingPartContext, method: string, payload: JsonValue, client: string = "tests"): Promise<unknown> {
    const handler = context.methods.get(method);
    if (Object.isUndefined(handler))
      throw new Error(`The part did not register ${method}.`);
    return handler.handleAsync(new RequestContext(client, payload, new AbortController().signal, 1));
  }
}

class FixedRegistries implements IProviderKindRegistryFactory {
  private readonly registry: ProviderKindRegistry;

  public constructor(registry: ProviderKindRegistry) {
    this.registry = registry;
  }

  public create(_productVersion: string, _dataDirectory: string, _starter: IProcessStarter): ProviderKindRegistry {
    return this.registry;
  }
}

class WritingAdapter implements IProviderAdapter {
  public static readonly id: string = "writing";

  public readonly descriptor: ProviderKind = new ProviderKind(WritingAdapter.id, "Writing provider", true, false);
  public readonly modes: readonly ProviderMode[] = [];
  public readonly defaultMode: string | null = null;
  public writes: Readonly<Record<string, string>> = {};
  private turns: number = 0;

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    return Promise.resolve();
  }

  public listModels(_provider: Provider | null): Promise<ProviderModelList> {
    return Promise.resolve(new ProviderModelList([new ProviderModel("model", "model", "Fixture", ["high"], true, null, true)], true));
  }

  public async runTurn(request: TurnRequest, listener: ITurnListener, _signal: AbortSignal): Promise<TurnResult> {
    this.turns++;
    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "write", { command: "write", status: "inProgress" }, "write"));
    for (const [name, content] of Object.entries(this.writes)) {
      mkdirSync(dirname(join(request.workingDirectory, name)), { recursive: true });
      writeFileSync(join(request.workingDirectory, name), content);
    }
    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "write", { command: "write", status: "completed" }, "write"));
    const session = `session-${this.turns}`;
    const observed = new ObservedSettings(WritingAdapter.id, "model", "high", "1.0.0");
    await listener.onStartedAsync(new TurnStart(session, false));
    await listener.onObservedAsync(observed);
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, "Done", null, null));
    return new TurnResult(TurnOutcome.Completed, session, observed, null);
  }

  public forkSession(_request: ForkRequest): Promise<ForkedSession> {
    return Promise.reject(new Error("The fixture forks no sessions."));
  }

  public shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

class StubbornAdapter extends FailingAdapter {
  public override readonly descriptor: ProviderKind = new ProviderKind("stubborn", "Stubborn provider", false);

  public override shutdown(): Promise<void> {
    return Promise.reject(new Error("The fixture cannot stop."));
  }
}

class ClosingAdapter extends FailingAdapter {
  public static override readonly id: string = "closing";
  public static readonly stopped: string = "The tool was stopped because TeamRun is closing.";

  public override readonly descriptor: ProviderKind = new ProviderKind(ClosingAdapter.id, "Closing provider", true, true);
  public readonly signing: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  public readonly checking: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private readonly closed: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public override async checkSignIn(_provider: Provider): Promise<SignInCheck> {
    this.checking.resolve();
    await this.closed.promise;
    return new SignInCheck(AuthStatus.Error, null, null, ClosingAdapter.stopped);
  }

  public override signIn(_provider: Provider, signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    const stopped = Promise.withResolvers<void>();
    const stop = (): void => stopped.reject(new Error("The fixture's sign-in was stopped."));
    this.signing.resolve();
    signal.addEventListener("abort", stop, { once: true });
    return stopped.promise;
  }

  public override shutdown(): Promise<void> {
    this.closed.resolve();
    return Promise.resolve();
  }
}

class HeldInstallation implements IProviderKindInstallation {
  public readonly isInstalled: boolean;
  public readonly unavailable: string | null = null;
  public readonly missingTool: string | null = null;
  private readonly installing: PromiseWithResolvers<void>;
  private readonly stopped: PromiseWithResolvers<void>;
  private readonly versions: ProviderKindVersions;

  public constructor(installing: PromiseWithResolvers<void>, stopped: PromiseWithResolvers<void>, versions: ProviderKindVersions = ProviderKindVersions.unknown) {
    this.installing = installing;
    this.stopped = stopped;
    this.versions = versions;
    this.isInstalled = !Object.isNull(versions.installed);
  }

  public readVersions(_checksLatest: boolean): Promise<ProviderKindVersions> {
    return Promise.resolve(this.versions);
  }

  public install(_progress: (received: number, total: number) => void, _signal: AbortSignal, _commit: () => void): Promise<string> {
    this.installing.resolve();
    return this.stopped.promise.then(() => "");
  }
}

class HoldingAdapter extends FailingAdapter {
  public override readonly descriptor: ProviderKind = new ProviderKind("stub", "Stub", false, true);
  public readonly installation: IProviderKindInstallation;
  private readonly signingIn: PromiseWithResolvers<void>;
  private readonly stopped: PromiseWithResolvers<void>;

  public constructor(installation: IProviderKindInstallation, signingIn: PromiseWithResolvers<void>, stopped: PromiseWithResolvers<void>) {
    super();
    this.installation = installation;
    this.signingIn = signingIn;
    this.stopped = stopped;
  }

  public override signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    this.signingIn.resolve();
    return this.stopped.promise.then(() => Promise.reject(new Error("The stub stopped.")));
  }

  public override shutdown(): Promise<void> {
    this.stopped.resolve();
    return Promise.resolve();
  }
}

class SearchedAdapter extends FailingAdapter {
  public override readonly descriptor: ProviderKind = new ProviderKind("stub", "Stub", false);
  public readonly profileSearch: ProfileSearch;
  private readonly checking: PromiseWithResolvers<void>;
  private readonly checked: PromiseWithResolvers<SignInCheck>;

  public constructor(profileSearch: ProfileSearch, checking: PromiseWithResolvers<void>, checked: PromiseWithResolvers<SignInCheck>) {
    super();
    this.profileSearch = profileSearch;
    this.checking = checking;
    this.checked = checked;
  }

  public checkFoundSignIn(_provider: Provider): Promise<SignInCheck> {
    this.checking.resolve();
    return this.checked.promise;
  }
}
