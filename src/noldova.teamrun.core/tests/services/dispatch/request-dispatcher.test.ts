/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { mock } from "node:test";

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, type JsonObject, JsonReader } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AppLook, ApprovalAsk, ChatEngine, type IAcpAgentsService, type ITurnListener, PlanReading, ProfileSearch,
  ProviderKindVersions, RememberedAppGrant, ReminderReport, RequestDispatcher, Resources, SharedMcpAccess, SignInCheck, TaskEnd, TaskStart, TurnDetail, TurnReminder
} from "@noldova/teamrun.core";
import { AccountOrder, AcpAgentIdParams, AcpAgentListing, AcpLocalCommandAddParams, ChatRemindersPayload, OwnReminderCancelParams, OwnReminderListParams, ReminderCancelParams, ComputerUseGrant, ComputerUseGrantIdParams, ProviderContextWindows, ProviderSignInCommand,
  type ITeammateChanges, TeammateFallback } from "@noldova/teamrun.protocol";
import { ChatPosition, ModelListSource, ObservedSettings, PanelAnsweredParams, PanelName, PanelOutcome, PanelRequestedPayload, PlanUsage, PlanUsageParams, PlanWindow,
  PlanWindowName, Provenance, ReadingPositionSaveParams, ReplyUsage, RunOutput, TeammateChatSettings, TeammateLastReply, TeammateUsage, TeammateWork, UsageResetAnswer, UsageResetParams, WindowFocusedParams, WindowIdParams } from "@noldova/teamrun.protocol";
import { SharedMcpProviderSetParams, SharedMcpSecretSetParams, SharedMcpServer, SharedMcpServerDefinition, SharedMcpServerIdParams, SharedMcpServerListing,
  SharedMcpServerUpdateParams, SharedMcpSetting, SharedMcpSignInStarted, SharedMcpTeammateSetParams, SharedMcpTransport } from "@noldova/teamrun.protocol";
import {
  PrivateFoldersParams, PrivateFoldersPayload, WorkCheck, WorkCheckAcceptParams, WorkCheckChanges, WorkCheckOptions, WorkCheckSendBackParams, WorkChecksPayload,
  WorkCheckState
} from "@noldova/teamrun.protocol";
import { SqlQuery } from "@noldova/context.data.sql";
import { InstructionsService } from "@noldova/teamrun.core";
import { Instruction, InstructionEditParams, InstructionKey, InstructionKeyParams } from "@noldova/teamrun.protocol";
import {
  ApiKey,
  ApiKeyCreateParams,
  ApiKeyIdParams,
  ApiKeyRenameParams,
  ApiKeyVendor,
  PlansClearedPayload,
  ProviderApiKeySetParams
} from "@noldova/teamrun.protocol";
import { MessageDelivery, WaitingListParams, WaitingMessage, WaitingMessageAddParams, WaitingMessageEditParams, WaitingMessageIdParams, WaitingMessagesPayload }
  from "@noldova/teamrun.protocol";
import { ChatMemberModeParams, ChatMemberSettings, ChatMemberSettingsParams, ChatPlanFirstParams, ChatMember, ChatMemberParams, EventName, Harness,
  Teammate, TeammateCreateParams, TeammateUpdateParams, TeammateIdParams, ProjectsLayoutSaveParams,
  ChatInheritance, UsedTeammatesPayload } from "@noldova/teamrun.protocol";
import { Department, DepartmentCreateParams, DepartmentIdParams, DepartmentMemberSetParams, DepartmentMoveParams, DepartmentUpdateParams, NodeType, NodeTypeCreateParams,
  NodeTypeIdParams, NodeTypeUpdateParams, Organization, OrganizationParent, TeammatePlaceParams, ChatPlace } from "@noldova/teamrun.protocol";
import { OrganizationChat, OrganizationCreateParams, OrganizationIdParams, OrganizationMoveParams, OrganizationUpdateParams } from "@noldova/teamrun.protocol";
import { OrganizationLayoutSaveParams } from "@noldova/teamrun.protocol";
import { SenderEnvironment, SubAgent, SubAgentStartParams, SubAgentStatus, SubAgentStopParams, SubAgentWaitParams, SubAgentWaitResult } from "@noldova/teamrun.protocol";
import {
  AttachmentContent,
  AttachmentInput,
  AttachmentReadParams,
  LinkedFolderListParams,
  LinkedFileReadParams,
  LinkedFile,
  ChatFolderAttachParams,
  MessageAttachment,
  Approval,
  ApprovalDecideParams,
  ApprovalListParams,
  ApprovalPendingParams,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  AuthStatus,
  BackgroundTask,
  BackgroundTaskClearParams,
  BackgroundTaskIdParams,
  BackgroundTaskListParams,
  BackgroundTaskPage,
  BackgroundTasksClearedPayload,
  BackgroundTaskStatus,
  Chat,
  ChatCreateParams,
  ChatIdParams,
  ChatMoveParams,
  DataFolder,
  Draft,
  DraftDiscardParams,
  DraftReadParams,
  DraftSaveParams,
  DraftState,
  DraftWriteId,
  ChatRenameParams,
  ChatResponderParams,
  ChatResponder,
  ChatRewindParams,
  ChatRewindResult,
  ChatRewindScope,
  ChatSearchParams,
  ChatSearchResult,
  ChatFindParams,
  ChatFindResult,
  ChatWrittenFolders,
  ChatWrittenFoldersParams,
  CreatedPullRequest,
  CreatedPullRequestList,
  MessageSearchResult,
  ErrorCode,
  Message,
  MessageContentReadParams,
  MessageDetailsAfterParams,
  MessageDetailsPageParams,
  MessageIdParams,
  MessageIdsParams,
  MessageListParams,
  ReplyPage,
  ReplySummary,
  MessagePage,
  MessagePageParams,
  MessageSendParams,
  MessageSendResult,
  MethodName,
  Project,
  ProjectIdParams,
  ProjectOpenParams,
  Provider,
  ProviderCreateParams,
  ProviderIdParams,
  ProviderProfileDiscoverParams,
  ProviderProfileDiscovery,
  ProviderSignIns,
  ProviderEnabledParams,
  ProviderUpdateParams,
  ProviderKind,
  ProviderKindParams,
  ProviderKindListParams,
  ProviderKindInstallation,
  ProviderKindInstallState,
  ProviderModelList,
  ProviderListModelsParams,
  ProviderTool,
  FirstLaunch,
  Request,
  RequestedSettings,
  type Response
} from "@noldova/teamrun.protocol";

import { DetailKind, MessageAuthor, MessageDetail, MessageStatus, ReplyPlan, WrittenImageReader, WrittenImageReadParams } from "@noldova/teamrun.protocol";
import { OwnMcpServer, OwnMcpServerState } from "@noldova/teamrun.protocol";
import { BoundingWork } from "../../fixtures/bounding-work.fixture.js";
import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CheckedChat } from "../../fixtures/checked-chat.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { FakeProviderKindInstallation } from "../../fixtures/fake-provider-kind-installation.fixture.js";
import { FakeTurnToolSessions } from "../../fixtures/fake-turn-tool-sessions.fixture.js";
import { OldChat } from "../../fixtures/old-chat.fixture.js";
import { RecordingApiKeysService } from "../../fixtures/recording-api-keys-service.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { StoredFacts } from "../../fixtures/stored-facts.fixture.js";
import { ToldReplies } from "../../fixtures/told-replies.fixture.js";

class RecordingEngine extends ChatEngine {
  public readonly forgotten: string[] = [];
  public readonly planning: string[] = [];
  public readonly restricted: (string | null)[] = [];
  public readonly released: string[] = [];
  public forgetFailure: Error | null = null;
  public releaseFailure: Error | null = null;

  public static of(host: CoreHost): RecordingEngine {
    return new RecordingEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, host.attachments, undefined, host.log, undefined, host.tasks, host.planUsage, null, host.checkpoints, host.sharedServers, null, null, undefined,
      undefined, host.timer);
  }

  public override async forgetAsync(chatIds: readonly string[]): Promise<void> {
    this.forgotten.push([...chatIds].sort().join(","));
    if (!Object.isNull(this.forgetFailure))
      throw this.forgetFailure;
    await super.forgetAsync(chatIds);
  }

  public override async releaseFolderAsync(chatId: string): Promise<void> {
    this.released.push(chatId);
    if (!Object.isNull(this.releaseFailure))
      throw this.releaseFailure;
    await super.releaseFolderAsync(chatId);
  }

  public override restrict(chatId: string | null): void {
    this.restricted.push(chatId);
    super.restrict(chatId);
  }

  public override async planFirstAsync(chatId: string): Promise<void> {
    this.planning.push(chatId);
    await super.planFirstAsync(chatId);
  }
}

class MethodCall {
  public readonly method: MethodName;
  public readonly payload: JsonObject;

  public constructor(method: MethodName, payload: JsonObject) {
    this.method = method;
    this.payload = payload;
  }
}

class ChatSeat {
  public readonly chat: Chat;
  public readonly teammate: Teammate;

  public constructor(chat: Chat, teammate: Teammate) {
    this.chat = chat;
    this.teammate = teammate;
  }
}

class TaskTeam {
  public readonly chat: Chat;
  public readonly other: Chat;
  public readonly ada: Teammate;
  public readonly stopped: string[];
  public readonly listeners: ITurnListener[];

  public constructor(chat: Chat, other: Chat, ada: Teammate, stopped: string[], listeners: ITurnListener[]) {
    this.chat = chat;
    this.other = other;
    this.ada = ada;
    this.stopped = stopped;
    this.listeners = listeners;
  }
}

@TestClass
export class RequestDispatcherTests {
  private static readonly mine: string = Resources.defaultOrganizationId;
  private static readonly unplaced: string = "unplaced";

  @TestMethod
  public async servesTheChecksOfReplies(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([], []);
    const reply = await work.replyAsync();
    const params = new MessageIdParams(reply.id).toJson();
    const chat = new ChatIdParams(work.chat.id).toJson();
    const start = (await work.startOfAsync(reply)).toJson();

    const options = WorkCheckOptions.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WorkCheckRead, params));
    const started = WorkCheck.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WorkCheckStart, start));
    const { at } = await work.endedAsync(reply);
    const { files } = WorkCheckChanges.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WorkCheckChanges, params));
    const stopped = await RequestDispatcherTests.succeed(host, MethodName.WorkCheckStop, params);
    work.write({ "src/cart.ts": "other\n" });
    const unseen = WorkCheckChanges.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WorkCheckAccept,
      new WorkCheckAcceptParams(reply.id, at).toJson()));
    const accepted = await RequestDispatcherTests.succeed(host, MethodName.WorkCheckAccept, new WorkCheckAcceptParams(reply.id, at, unseen.filesKey).toJson());
    const listed = WorkChecksPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WorkCheckList, chat));
    const sent = await RequestDispatcherTests.succeed(host, MethodName.WorkCheckSendBack, new WorkCheckSendBackParams(reply.id, at, "Once more.").toJson());
    await host.engine.waitForIdle();
    const folders = new PrivateFoldersParams([work.folder]).toJson();
    const told = [host.listener.count(EventName.StateInvalidated)];
    const added = await RequestDispatcherTests.succeed(host, MethodName.PrivateFolderAdd, folders);
    told.push(host.listener.count(EventName.StateInvalidated));
    const hidden = WorkChecksPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WorkCheckList, chat));
    const { folders: [shown] } = PrivateFoldersPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.PrivateFolderList, null));
    const kept = await RequestDispatcherTests.succeed(host, MethodName.PrivateFolderKeep, shown?.toJson() ?? null);
    told.push(host.listener.count(EventName.StateInvalidated));
    const removed = await RequestDispatcherTests.succeed(host, MethodName.PrivateFolderRemove, shown?.toJson() ?? null);
    told.push(host.listener.count(EventName.StateInvalidated));
    const read = PrivateFoldersPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.PrivateFolderList, null));
    const freed = await RequestDispatcherTests.succeed(host, MethodName.PrivateFolderFree, shown?.toJson() ?? null);
    told.push(host.listener.count(EventName.StateInvalidated));

    Assert.areEqual(work.checker.id, options.candidates.map(t => t.teammateId).join());
    Assert.areEqual(`${WorkCheckState.Running} 0`, `${started.state} ${files.length}`);
    Assert.areEqual("src/cart.ts", unseen.files.join());
    Assert.areEqual("Accepted true 0 false", [listed.checks.map(t => t.state).join(), listed.isOffered, hidden.checks.length, hidden.isOffered].join(" "));
    Assert.areEqual("true 0 0", [read.isReadable, read.folders.length, read.goneFolders.length].join(" "));
    Assert.areEqual("1 1 1 1", told.slice(1).map((t, i) => t - (told[i] ?? 0)).join(" "));
    Assert.isTrue([stopped, accepted, sent, added, kept, removed, freed].every(t => Object.isNull(t)));
    await host.engine.shutdown();
  }

  @TestMethod
  public async routesAProvidersOwnMcpServerListing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.listOwnMcpServers = () => Promise.resolve([new OwnMcpServer("docs", OwnMcpServerState.Configured)]);
    const provider = await host.createProviderAsync();

    const listed = await RequestDispatcherTests.succeed(host, MethodName.ProviderOwnMcpServerList, new ProviderIdParams(provider.id).toJson());

    Assert.areEqual(JSON.stringify({ providerId: provider.id, servers: [{ name: "docs", state: "Configured" }] }), JSON.stringify(listed));
  }

  @TestMethod
  public async knowsNoMcpToolMethodsSinceTeammatesReachTheToolsOnlyAtTheEndpoint(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, new FakeTurnToolSessions());

    const listed = await host.dispatcher.dispatch(new Request("list", "McpToolList", { token: "member" }));
    const called = await host.dispatcher.dispatch(new Request("call", "McpToolCall", { token: "member", name: "teamrun_list_chats", arguments: {} }));

    Assert.areEqual(JSON.stringify([ErrorCode.UnknownMethod, "McpToolList", ErrorCode.UnknownMethod, "McpToolCall"]),
      JSON.stringify([listed.info?.name, listed.info?.arguments[0], called.info?.name, called.info?.arguments[0]]));
  }

  @TestMethod
  public async routesTeammateAndMembershipOperationsAndInvalidatesOnlyMutations(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    const provider = await host.createProviderAsync();
    const chat = await host.createChatAsync();
    const created = Teammate.fromJson(await RequestDispatcherTests.succeed(host, MethodName.TeammateCreate,
      new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null).toJson()));
    const changed = Teammate.fromJson(await RequestDispatcherTests.succeed(host, MethodName.TeammateUpdate,
      new TeammateUpdateParams(created.id, "Bob", null, provider.id, Harness.Provider, null, null).toJson()));
    Assert.areEqual("Bob", changed.name);
    const misspelt = await host.dispatcher.dispatch(new Request("r1", MethodName.TeammateUpdate, { teammateId: created.id, nmae: "Carol" }));
    const empty = await host.dispatcher.dispatch(new Request("r2", MethodName.TeammateUpdate, { teammateId: created.id }));
    Assert.areEqual(JSON.stringify([[ErrorCode.InvalidParams, "nmae"], [ErrorCode.InvalidParams, "teammateId"], "Bob"]),
      JSON.stringify([[misspelt.info?.name, misspelt.info?.arguments[0]], [empty.info?.name, empty.info?.arguments[0]], (await host.teammates.findAsync(created.id))?.name]));
    Assert.areEqual(1, RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.TeammateList, null)).length);
    const params = new ChatMemberParams(chat.id, created.id).toJson();
    const member = ChatMember.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatAddMember, params));
    Assert.areEqual(created.id, member.teammateId);
    Assert.areEqual(1, RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ChatListMembers,
      new ChatIdParams(chat.id).toJson())).length);
    Assert.areEqual("plan", ChatMember.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatSetMemberMode,
      new ChatMemberModeParams(chat.id, created.id, "plan").toJson())).mode);
    const planning = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, created.id));
    Assert.isNotNull(planning);
    Assert.areEqual("plan", planning.mode);
    const setting = ChatMember.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatSetMemberSettings,
      new ChatMemberSettingsParams(chat.id, created.id, new ChatMemberSettings(null, "high")).toJson()));
    Assert.isNotNull(setting.settings);
    Assert.areEqual("high", setting.settings.effort);
    const set = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, created.id));
    Assert.isNotNull(set);
    Assert.isNotNull(set.settings);
    Assert.areEqual("high", set.settings.effort);
    Assert.isTrue(Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatSetPlanFirst,
      new ChatPlanFirstParams(chat.id, true).toJson())).planFirst);
    const planFirst = await host.chats.findAsync(chat.id);
    Assert.isNotNull(planFirst);
    Assert.isTrue(planFirst.planFirst);
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.ChatRemoveMember, params));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.TeammateDelete, new TeammateIdParams(created.id).toJson()));
    Assert.areEqual(8, host.listener.count(EventName.StateInvalidated));
    const invalid = await host.dispatcher.dispatch(new Request("bad", MethodName.TeammateCreate,
      { name: "bad  name", providerId: provider.id, harness: "provider", role: null, model: null, effort: null }));
    Assert.isTrue(invalid.hasErrors);
    Assert.areEqual(8, host.listener.count(EventName.StateInvalidated));
  }

  @TestMethod
  public async routesOrganizationMethodsAndPublishesTheWholeOrganizationAfterEachChangeInvalidatingTheCatalogOnlyAfterALeaderIsSetOrAUnitDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const type = await host.typeAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const changes = (): readonly Organization[] => host.listener.events.filter(t => t.name === EventName.OrganizationChanged).map(t => Organization.fromJson(t.payload));

    const design = Department.fromJson(await RequestDispatcherTests.succeed(host, MethodName.DepartmentCreate, new DepartmentCreateParams(RequestDispatcherTests.mine, "Design", type, OrganizationParent.person).toJson()));
    const web = Department.fromJson(await RequestDispatcherTests.succeed(host, MethodName.DepartmentCreate, new DepartmentCreateParams(RequestDispatcherTests.mine, "Web", type, OrganizationParent.person).toJson()));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.DepartmentMemberSet, new DepartmentMemberSetParams(RequestDispatcherTests.mine, ada.id, design.id).toJson()));
    const led = Department.fromJson(await RequestDispatcherTests.succeed(host, MethodName.DepartmentUpdate,
      new DepartmentUpdateParams(RequestDispatcherTests.mine, design.id, "Product", ada.id).toJson()));
    const moved = Department.fromJson(await RequestDispatcherTests.succeed(host, MethodName.DepartmentMove, new DepartmentMoveParams(RequestDispatcherTests.mine, web.id, OrganizationParent.department(design.id), 0).toJson()));
    const [listed] = RequestDispatcherTests.organizations(await RequestDispatcherTests.succeed(host, MethodName.OrganizationList, null));
    const refused = await host.dispatcher.dispatch(new Request("r", MethodName.DepartmentMove,
      new DepartmentMoveParams(RequestDispatcherTests.mine, design.id, OrganizationParent.department(web.id), 0).toJson()));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.DepartmentDelete, new DepartmentIdParams(RequestDispatcherTests.mine, web.id).toJson()));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.TeammatePlace, new TeammatePlaceParams(RequestDispatcherTests.mine, bob.id, OrganizationParent.teammate(ada.id), 0).toJson()));

    Assert.areEqual(`Product,${ada.id},${design.id}`, `${led.name},${led.leaderId},${moved.parentId}`);
    Assert.areEqual(JSON.stringify(listed?.toJson()), JSON.stringify(changes()[4]?.toJson()));
    Assert.areEqual(7, changes().length);
    Assert.areEqual(1, changes().at(-1)?.departments.length);
    Assert.areEqual(ada.id, changes().at(-1)?.managerOf(bob.id));
    Assert.areEqual(ErrorCode.InvalidParams, refused.info?.name);
    Assert.areEqual(2, host.listener.count(EventName.StateInvalidated));
  }

  @TestMethod
  public async invalidatesTheCatalogAfterTheOrganizationWhenAUnitDeleteOrATeammatesRemovalMovesTheChatsPlacedUnderItButNotWhenATeammateMoves(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const type = await host.typeAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null));
    const design = await host.organization.createAsync(new DepartmentCreateParams(RequestDispatcherTests.mine, "Design", type, OrganizationParent.person));
    const web = await host.organization.createAsync(new DepartmentCreateParams(RequestDispatcherTests.mine, "Web", type,
      OrganizationParent.department(design.id)));
    await host.organization.placeAsync(new TeammatePlaceParams(RequestDispatcherTests.mine, ada.id, OrganizationParent.department(design.id), 0));
    const inWeb = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatCreate,
      new ChatCreateParams(null, "Site", null, new ChatPlace(RequestDispatcherTests.mine, OrganizationParent.department(web.id))).toJson()));
    const underAda = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatCreate,
      new ChatCreateParams(null, "Plan", null, new ChatPlace(RequestDispatcherTests.mine, OrganizationParent.teammate(ada.id))).toJson()));
    const start = host.listener.names().length;

    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.DepartmentDelete,
      new DepartmentIdParams(RequestDispatcherTests.mine, web.id).toJson()));
    const movedPlace = await RequestDispatcherTests.placeOfAsync(host, inWeb.id);
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.TeammatePlace,
      new TeammatePlaceParams(RequestDispatcherTests.mine, ada.id, OrganizationParent.person, 0).toJson()));
    const keptPlace = await RequestDispatcherTests.placeOfAsync(host, underAda.id);
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.TeammatePlace,
      new TeammatePlaceParams(RequestDispatcherTests.mine, ada.id, null, 0).toJson()));
    const clearedPlace = await RequestDispatcherTests.placeOfAsync(host, underAda.id);
    const published = host.listener.names().slice(start).filter(t => t === EventName.OrganizationChanged || t === EventName.StateInvalidated);

    Assert.areEqual(JSON.stringify(new ChatPlace(RequestDispatcherTests.mine, OrganizationParent.department(design.id)).toJson()), movedPlace);
    Assert.areEqual(JSON.stringify(new ChatPlace(RequestDispatcherTests.mine, OrganizationParent.teammate(ada.id)).toJson()), keptPlace);
    Assert.areEqual(RequestDispatcherTests.unplaced, clearedPlace);
    Assert.areEqual([EventName.OrganizationChanged, EventName.StateInvalidated, EventName.OrganizationChanged, EventName.OrganizationChanged,
      EventName.StateInvalidated].join(","), published.join(","));
  }

  @TestMethod
  public async routesNodeTypeMethodsAndPublishesTheOrganizationAfterEach(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const changes = (): readonly Organization[] => host.listener.events.filter(t => t.name === EventName.OrganizationChanged).map(t => Organization.fromJson(t.payload));

    const team = NodeType.fromJson(await RequestDispatcherTests.succeed(host, MethodName.NodeTypeCreate, new NodeTypeCreateParams(RequestDispatcherTests.mine, "Team", "groups").toJson()));
    const squad = NodeType.fromJson(await RequestDispatcherTests.succeed(host, MethodName.NodeTypeUpdate,
      new NodeTypeUpdateParams(RequestDispatcherTests.mine, team.id, "Squad", undefined, "#00ff00").toJson()));
    const named = changes().map(t => t.nodeTypes.map(u => u.name).join("+"));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.NodeTypeDelete, new NodeTypeIdParams(RequestDispatcherTests.mine, team.id).toJson()));

    Assert.areEqual("Team|Squad|groups|#00ff00", [team.name, squad.name, String(squad.icon), String(squad.color)].join("|"));
    Assert.areEqual("Team,Squad", named.join(","));
    Assert.areEqual(0, changes().at(-1)?.nodeTypes.length);
    Assert.areEqual(0, host.listener.count(EventName.StateInvalidated));
  }

  @TestMethod
  public async opensATeammatesOrganizationChatInTheDefaultOrganizationOnceWithThatTeammateAsItsResponderAndReturnsTheSameChatAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null));

    const opened = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationChatOpen, new OrganizationChat(RequestDispatcherTests.mine, ada.id).toJson()));
    const again = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationChatOpen, new OrganizationChat(RequestDispatcherTests.mine, ada.id).toJson()));
    const defaulted = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatResponderSet,
      new ChatResponderParams(opened.id, new ChatResponder(null, new RequestedSettings(provider.kind, null, null), provider.id)).toJson()));
    await RequestDispatcherTests.succeed(host, MethodName.ChatResponderSet, new ChatResponderParams(opened.id, null, true).toJson());
    const kept = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationChatOpen, new OrganizationChat(RequestDispatcherTests.mine, ada.id).toJson()));

    Assert.isNotNull(opened.organizationChat);
    Assert.areEqual(`${ada.id} ${opened.id} ${ada.id} ${ada.id} ${ada.id} ${ada.id}`,
      [opened.organizationChat.teammateId, again.id, opened.responder?.teammateId, again.responder?.teammateId, defaulted.responder?.teammateId,
        kept.responder?.teammateId].map(t => String(t)).join(" "));
  }

  @TestMethod
  public async retitlesATeammatesOrganizationChatWhenTheTeammateIsRenamedAndKeepsATitleAPersonChose(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const adaChat = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationChatOpen, new OrganizationChat(RequestDispatcherTests.mine, ada.id).toJson()));
    const bobChat = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationChatOpen, new OrganizationChat(RequestDispatcherTests.mine, bob.id).toJson()));
    await RequestDispatcherTests.succeed(host, MethodName.ChatRename, new ChatRenameParams(bobChat.id, "Bob's desk").toJson());
    const plain = await host.createChatAsync();
    const reloads = host.listener.count(EventName.StateInvalidated);

    await RequestDispatcherTests.succeed(host, MethodName.TeammateUpdate, new TeammateUpdateParams(ada.id, "Adele", null, provider.id, Harness.Provider, null, null).toJson());
    await RequestDispatcherTests.succeed(host, MethodName.TeammateUpdate, new TeammateUpdateParams(bob.id, "Robert", null, provider.id, Harness.Provider, null, null).toJson());
    const titles = await Promise.all([adaChat.id, bobChat.id, plain.id].map(t => RequestDispatcherTests.titleAsync(host, t)));

    Assert.areEqual("Organization · Ada", adaChat.title);
    Assert.areEqual("Organization · Adele|Bob's desk|" + plain.title, titles.join("|"));
    Assert.areEqual(reloads + 2, host.listener.count(EventName.StateInvalidated));
  }

  @TestMethod
  public async publishesTheOrganizationWhenADeletedTeammateLeavesItsDepartmentAndKnowsNoOrganizationMethodWithoutIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const type = await host.typeAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const design = await host.organization.createAsync(new DepartmentCreateParams(RequestDispatcherTests.mine, "Design", type, OrganizationParent.person));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(RequestDispatcherTests.mine, ada.id, design.id));
    await host.organization.updateAsync(new DepartmentUpdateParams(RequestDispatcherTests.mine, design.id, undefined, ada.id));

    await RequestDispatcherTests.succeed(host, MethodName.TeammateDelete, new TeammateIdParams(bob.id).toJson());
    const outside = host.listener.count(EventName.OrganizationChanged);
    await RequestDispatcherTests.succeed(host, MethodName.TeammateDelete, new TeammateIdParams(ada.id).toJson());
    const published = host.listener.events.filter(t => t.name === EventName.OrganizationChanged).map(t => Organization.fromJson(t.payload));
    const without = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, host.engine, host.teammates, host.events);
    const unknown = await without.dispatch(new Request("r", MethodName.OrganizationList, null));
    const carol = await host.teammates.createAsync(new TeammateCreateParams("Carol", null, provider.id, Harness.Provider, null, null));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(RequestDispatcherTests.mine, carol.id, design.id));
    const deleted = await without.dispatch(new Request("r", MethodName.TeammateDelete, new TeammateIdParams(carol.id).toJson()));

    Assert.areEqual(0, outside);
    Assert.areEqual(1, published.length);
    const organization = published[0];
    Assert.isDefined(organization);
    const department = organization.departments[0];
    Assert.isDefined(department);
    Assert.isNull(department.leaderId);
    Assert.areEqual(0, organization.members.length);
    Assert.areEqual(ErrorCode.UnknownMethod, unknown.info?.name);
    Assert.isFalse(deleted.hasErrors);
    Assert.areEqual(1, host.listener.count(EventName.OrganizationChanged));
  }

  @TestMethod
  public async createsRenamesAndDeletesOrganizationsPublishingEachAndOpensAChatInEach(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null));
    await host.organization.placeAsync(new TeammatePlaceParams(RequestDispatcherTests.mine, ada.id, OrganizationParent.person, 0));

    const studio = Organization.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationCreate, new OrganizationCreateParams("Studio", null).toJson()));
    const renamed = Organization.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationUpdate,
      new OrganizationUpdateParams(studio.id, "Design studio", "/work/studio").toJson()));
    const listed = RequestDispatcherTests.organizations(await RequestDispatcherTests.succeed(host, MethodName.OrganizationList, null));
    const mine = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationChatOpen,
      new OrganizationChat(RequestDispatcherTests.mine, ada.id).toJson()));
    const other = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationChatOpen, new OrganizationChat(studio.id, ada.id).toJson()));
    const again = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationChatOpen, new OrganizationChat(studio.id, ada.id).toJson()));
    const invalidated = host.listener.count(EventName.StateInvalidated);
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.OrganizationDelete, new OrganizationIdParams(studio.id).toJson()));
    const invalidatedByDelete = host.listener.count(EventName.StateInvalidated) - invalidated;
    const unknown = await host.dispatcher.dispatch(new Request("r", MethodName.OrganizationChatOpen, new OrganizationChat(studio.id, ada.id).toJson()));
    const storedOther = await host.chats.findAsync(other.id);
    const storedMine = await host.chats.findAsync(mine.id);
    const last = await RequestDispatcherTests.succeed(host, MethodName.OrganizationDelete, new OrganizationIdParams(RequestDispatcherTests.mine).toJson());
    const none = RequestDispatcherTests.organizations(await RequestDispatcherTests.succeed(host, MethodName.OrganizationList, null));

    Assert.areEqual("My organization,Design studio", listed.map(t => t.name).join(","));
    Assert.areEqual("/work/studio", renamed.folder);
    Assert.areEqual("Studio,Design studio", host.listener.events.filter(t => t.name === EventName.OrganizationChanged).map(t => Organization.fromJson(t.payload).name).join(","));
    Assert.areEqual(JSON.stringify([{ organizationId: studio.id }, { organizationId: RequestDispatcherTests.mine }]),
      JSON.stringify(host.listener.events.filter(t => t.name === EventName.OrganizationRemoved).map(t => t.payload)));
    Assert.areNotEqual(mine.id, other.id);
    Assert.areEqual(other.id, again.id);
    Assert.isNotNull(storedOther);
    Assert.isNotNull(storedMine);
    Assert.isNull(storedOther.organizationChat);
    Assert.isNotNull(storedMine.organizationChat);
    Assert.areEqual(RequestDispatcherTests.mine, storedMine.organizationChat.organizationId);
    Assert.areEqual(1, invalidatedByDelete);
    Assert.areEqual(ErrorCode.NotFound, unknown.info?.name);
    Assert.isNull(last);
    Assert.areEqual(0, none.length);
  }

  @TestMethod
  public async movesAnOrganizationPublishingEachOneWhosePlaceChangedAndNothingForAMoveToWhereItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const studio = Organization.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationCreate, new OrganizationCreateParams("Studio", null).toJson()));
    const lab = Organization.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationCreate, new OrganizationCreateParams("Lab", null).toJson()));
    const created = host.listener.count(EventName.OrganizationChanged);

    const moved = Organization.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationMove, new OrganizationMoveParams(lab.id, 0).toJson()));
    const published = host.listener.events.filter(t => t.name === EventName.OrganizationChanged).slice(created).map(t => Organization.fromJson(t.payload));
    const unmoved = Organization.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationMove, new OrganizationMoveParams(studio.id, 9).toJson()));
    const unknown = await host.dispatcher.dispatch(new Request("r", MethodName.OrganizationMove, new OrganizationMoveParams("gone", 0).toJson()));

    Assert.areEqual("Lab:0", `${moved.name}:${moved.order}`);
    Assert.areEqual("Lab:0,My organization:1,Studio:2", published.map(t => `${t.name}:${t.order}`).join(","));
    Assert.areEqual("Studio:2", `${unmoved.name}:${unmoved.order}`);
    Assert.areEqual(created + 3, host.listener.count(EventName.OrganizationChanged));
    Assert.areEqual(ErrorCode.NotFound, unknown.info?.name);
  }

  @TestMethod
  public async answersNothingForAnOrganizationMovedAndDeletedAtOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const studio = Organization.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationCreate, new OrganizationCreateParams("Studio", null).toJson()));

    const [moved, deleted] = await Promise.all([
      RequestDispatcherTests.succeed(host, MethodName.OrganizationMove, new OrganizationMoveParams(studio.id, 0).toJson()),
      RequestDispatcherTests.succeed(host, MethodName.OrganizationDelete, new OrganizationIdParams(studio.id).toJson())
    ]);

    Assert.isNull(moved);
    Assert.isNull(deleted);
    Assert.areEqual("My organization", RequestDispatcherTests.organizations(await RequestDispatcherTests.succeed(host, MethodName.OrganizationList, null))
      .map(t => t.name).join(","));
  }

  @TestMethod
  public async answersNothingAndPublishesNoChangeForAnOrganizationDeletedBeforeItsChangeIsRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const studio = Organization.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OrganizationCreate, new OrganizationCreateParams("Studio", null).toJson()));
    const published = host.listener.count(EventName.OrganizationChanged);

    const [renamed, deleted] = await Promise.all([
      RequestDispatcherTests.succeed(host, MethodName.OrganizationUpdate, new OrganizationUpdateParams(studio.id, "Design studio", null).toJson()),
      RequestDispatcherTests.succeed(host, MethodName.OrganizationDelete, new OrganizationIdParams(studio.id).toJson())
    ]);

    Assert.isNull(renamed);
    Assert.isNull(deleted);
    Assert.areEqual(published, host.listener.count(EventName.OrganizationChanged));
  }

  @TestMethod
  public async createsATeammateWithAnySizeAModelWithNoReportedMaximumTakesAndNamesOnlyItsMinimumBelowIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    host.adapter.contextWindows = { "fake-small": new ProviderContextWindows([128_000, 256_000, 500_000], 64_000, null, false),
      "fake-large": new ProviderContextWindows([], 100_000, null, false) };
    const create = async (name: string, model: string, window: number): Promise<string> =>
      RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateCreate,
        JsonReader.toJsonValue(new TeammateCreateParams(name, null, provider.id, Harness.Provider, model, null, null, null, window).toJson()))));
    const outcomes = [await create("Ada", "fake-small", 400_000), await create("Bo", "fake-small", 900_000), await create("Cy", "fake-large", 5_000_000),
      await create("Di", "fake-large", 99_999)];

    Assert.areEqual(["ok", "ok", "ok", `${ErrorCode.InvalidParams} contextWindow ${Resources.formatContextWindowOutOfBounds(99_999, "100K", null)}`].join("|"),
      outcomes.join("|"));
    Assert.areEqual("Ada 400000,Bo 900000,Cy 5000000", (await host.teammates.listAsync()).map(t => `${t.name} ${String(t.contextWindow)}`).join(","));
  }

  @TestMethod
  public async savesAModelGivenByAMovingNameAsTheExactIdTheProviderListsNowAndAnswersWithIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const saved: unknown[] = [];
    for (const version of ["opus-5", "opus-6"]) {
      host.adapter.models = [version];
      host.adapter.movingIds = { [version]: ["opus"] };
      const created = Teammate.fromJson(await RequestDispatcherTests.succeed(host, MethodName.TeammateCreate,
        new TeammateCreateParams(`Ada ${version}`, null, provider.id, Harness.Provider, "opus", null).toJson()));
      host.adapter.models = [`${version}-next`, version];
      host.adapter.movingIds = { [`${version}-next`]: ["opus"] };
      const updated = Teammate.fromJson(await RequestDispatcherTests.succeed(host, MethodName.TeammateUpdate,
        TeammateUpdateParams.of(created.id, { model: "opus" }, provider.id).toJson()));
      saved.push([created.model, updated.model]);
    }

    Assert.areEqual(JSON.stringify([["opus-5", "opus-5-next"], ["opus-6", "opus-6-next"]]), JSON.stringify(saved));
  }

  @TestMethod
  public async readsTheListAgainForAListedNameThatCanMoveAndSavesTheVersionItHasByThen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.isMovingModel = (_provider, model) => model === "opus";
    const provider = await host.createProviderAsync();
    host.adapter.models = ["opus", "opus-4"];
    await host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", provider.id));

    host.adapter.models = ["opus-5", "opus-4"];
    host.adapter.movingIds = { "opus-5": ["opus"] };
    const created = Teammate.fromJson(await RequestDispatcherTests.succeed(host, MethodName.TeammateCreate,
      new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "opus", null).toJson()));
    host.adapter.models = ["opus-6", "opus-5", "opus-4"];
    host.adapter.movingIds = { "opus-6": ["opus"] };
    const second = Teammate.fromJson(await RequestDispatcherTests.succeed(host, MethodName.TeammateCreate,
      new TeammateCreateParams("Bo", null, provider.id, Harness.Provider, "opus", null).toJson()));

    Assert.areEqual("opus-5 opus-6 opus-5", [created.model, second.model, (await host.teammates.findAsync(created.id))?.model].join(" "));
  }

  @TestMethod
  public async changesATeammateSavedUnderAMovingNameOnTheVersionThatNameHadNow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.movingIds = { "fake-large": ["large"] };
    const provider = await host.createProviderAsync();
    const old = await host.teammates.createAsync(new TeammateCreateParams("Old", null, provider.id, Harness.Provider, "large", null, null, null, null, [], false,
      [new TeammateFallback(provider.id, "fake-large")]));

    const updated = Teammate.fromJson(await RequestDispatcherTests.succeed(host, MethodName.TeammateUpdate,
      TeammateUpdateParams.of(old.id, { effort: "high" }, provider.id).toJson()));

    Assert.areEqual("fake-large high 0", [updated.model, updated.effort, updated.fallbacks.length].join(" "));
  }

  @TestMethod
  public async refusesOnlyWhatAnUpdateSetsOrAddsWhenATeammatesModelAndATakeOverEntryLeftTheList(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.registry.register(new FakeProviderAdapter("limited", false, false, null, null, false, null, false, true));
    const work = await host.createProviderAsync("limited", "Work");
    const kept = new TeammateFallback(work.id, "gone-too");
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, work.id, Harness.Provider, "gone", "max", null, null, 200_000, [], false, [kept]));
    const update = (changes: ITeammateChanges): Promise<string> => RequestDispatcherTests.updateOutcomeAsync(host, TeammateUpdateParams.of(ada.id, changes, work.id));

    const taken = [await update({ effort: "medium" }), await update({ model: "gone", effort: "high" }), await update({ sustain: true }),
      await update({ fallbacks: [new TeammateFallback(work.id, "gone-too", "medium"), new TeammateFallback(work.id, "fake-large")] })];
    const refused = [await update({ model: "gone-too" }), await update({ fallbacks: [kept, new TeammateFallback(work.id, "gone-as-well")] }),
      await update({ contextWindow: 100_000 })];
    const saved = await host.teammates.findAsync(ada.id);

    Assert.areEqual("ok|ok|ok|ok", taken.join("|"));
    Assert.areEqual([`${ErrorCode.InvalidParams} model ${Resources.formatModelNotOffered("Work", "gone-too", ["fake-small", "fake-large"])}`,
      `${ErrorCode.InvalidParams} fallbacks ${Resources.formatSustainEntryModelUnlisted("gone-as-well", "Fake provider")}`,
      `${ErrorCode.InvalidParams} contextWindow ${Resources.contextWindowUnavailable}`].join("|"), refused.join("|"));
    Assert.areEqual("gone high 200000 true gone-too,fake-large", [saved?.model, saved?.effort, saved?.contextWindow, saved?.sustain, saved?.fallbacks.map(t => t.model).join()].join(" "));
  }

  @TestMethod
  public async refusesASecondTakeOverEntryForAModelThatLeftTheListInEitherOrderAndTakesAnEffortChangeOfTheFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.registry.register(new FakeProviderAdapter("limited", false, false, null, null, false, null, false, true));
    const work = await host.createProviderAsync("limited", "Work");
    const [high, medium] = [new TeammateFallback(work.id, "gone", "high"), new TeammateFallback(work.id, "gone", "medium")];
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, work.id, Harness.Provider, null, null, null, null, null, [], false, [high]));
    const update = (...fallbacks: TeammateFallback[]): Promise<string> =>
      RequestDispatcherTests.updateOutcomeAsync(host, TeammateUpdateParams.of(ada.id, { fallbacks }, work.id));

    const outcomes = [await update(high, medium), await update(medium, high), await update(medium)];

    const refusal = `${ErrorCode.InvalidParams} fallbacks ${Resources.formatSustainEntryModelUnlisted("gone", "Fake provider")}`;
    Assert.areEqual([refusal, refusal, "ok"].join("|"), outcomes.join("|"));
    Assert.areEqual("gone medium", (await host.teammates.findAsync(ada.id))?.fallbacks.map(t => `${t.model} ${t.effort}`).join());
  }

  @TestMethod
  public async createsATeammateWithAnySizeAModelWithNoReportedMinimumTakesAndNamesOnlyItsMaximumAboveIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    host.adapter.contextWindows = { "fake-small": new ProviderContextWindows([], null, 200_000, true) };
    const create = async (name: string, window: number): Promise<string> =>
      RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateCreate,
        JsonReader.toJsonValue(new TeammateCreateParams(name, null, provider.id, Harness.Provider, "fake-small", null, null, null, window).toJson()))));
    const outcomes = [await create("Ada", 1_000), await create("Bo", 200_001)];

    Assert.areEqual(["ok", `${ErrorCode.InvalidParams} contextWindow ${Resources.formatContextWindowOutOfBounds(200_001, null, "200K")}`].join("|"),
      outcomes.join("|"));
    Assert.areEqual("Ada 1000", (await host.teammates.listAsync()).map(t => `${t.name} ${String(t.contextWindow)}`).join(","));
  }

  @TestMethod
  public async createsATeammateWithAContextWindowOnlyWhenItsModelOffersThatSizeAndNamesTheBoundsOtherwise(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    host.adapter.contextWindows = { "fake-small": new ProviderContextWindows([200_000], 100_000, 200_000, true) };
    const create = async (name: string, model: string | null, window: number | null, providerId: string = provider.id): Promise<string> =>
      RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateCreate,
        JsonReader.toJsonValue(new TeammateCreateParams(name, null, providerId, Harness.Provider, model, null, null, null, window).toJson()))));
    const outcomes = [await create("Ada", "fake-small", 100_000), await create("Bo", null, 200_000), await create("Cy", "fake-large", null),
      await create("Di", "fake-small", 99_999), await create("Ed", "fake-small", 200_001), await create("Flo", "fake-large", 200_000),
      await create("Gus", "unlisted", 200_000), await create("Hal", "fake-small", 100_000, "missing")];

    Assert.areEqual(["ok", "ok", "ok", `${ErrorCode.InvalidParams} contextWindow ${Resources.formatContextWindowOutOfBounds(99_999, "100K", "200K")}`,
      `${ErrorCode.InvalidParams} contextWindow ${Resources.formatContextWindowOutOfBounds(200_001, "100K", "200K")}`,
      `${ErrorCode.InvalidParams} contextWindow ${Resources.contextWindowUnavailable}`,
      `${ErrorCode.InvalidParams} model ${Resources.formatModelNotOffered("Work", "unlisted", ["fake-small", "fake-large"])}`,
      `${ErrorCode.NotFound} missing ${Resources.formatProviderNotFound("missing")}`].join("|"), outcomes.join("|"));
    Assert.areEqual("Ada 100000,Bo 200000,Cy null", (await host.teammates.listAsync()).map(t => `${t.name} ${String(t.contextWindow)}`).join(","));
  }

  @TestMethod
  public async refusesATeammateModelOrEffortItsProvidersFixedCatalogDoesntListAndNamesWhatItOffers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const offered = ["fake-small", "fake-large"];

    const created = [
      await RequestDispatcherTests.createOutcomeAsync(host, new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "fake-large", "high")),
      await RequestDispatcherTests.createOutcomeAsync(host, new TeammateCreateParams("Bo", null, provider.id, Harness.Provider, null, "medium")),
      await RequestDispatcherTests.createOutcomeAsync(host, new TeammateCreateParams("Cy", null, provider.id, Harness.Provider, "list-models-please", null)),
      await RequestDispatcherTests.createOutcomeAsync(host, new TeammateCreateParams("Di", null, provider.id, Harness.Provider, "fake-small", "low"))];
    const ada = (await host.teammates.listAsync()).find(t => t.name === "Ada")?.id ?? "missing";
    const updated = [
      await RequestDispatcherTests.updateOutcomeAsync(host, new TeammateUpdateParams(ada, undefined, undefined, undefined, undefined, "fake-huge", undefined,
        undefined, undefined, provider.id)),
      await RequestDispatcherTests.updateOutcomeAsync(host, new TeammateUpdateParams(ada, undefined, undefined, undefined, undefined, undefined, "low",
        undefined, undefined, provider.id)),
      await RequestDispatcherTests.updateOutcomeAsync(host, new TeammateUpdateParams(ada, undefined, undefined, undefined, undefined, "fake-small", "medium",
        undefined, undefined, provider.id))];

    Assert.areEqual(["ok", "ok", `${ErrorCode.InvalidParams} model ${Resources.formatModelNotOffered("Work", "list-models-please", offered)}`,
      `${ErrorCode.InvalidParams} effort ${Resources.formatEffortNotOffered("fake-small", "low", ["medium", "high"])}`].join("|"), created.join("|"));
    Assert.areEqual([`${ErrorCode.InvalidParams} model ${Resources.formatModelNotOffered("Work", "fake-huge", offered)}`,
      `${ErrorCode.InvalidParams} effort ${Resources.formatEffortNotOffered("fake-large", "low", ["medium", "high"])}`, "ok"].join("|"), updated.join("|"));
    Assert.areEqual("Ada fake-small medium,Bo null medium",
      (await host.teammates.listAsync()).map(t => `${t.name} ${String(t.model)} ${String(t.effort)}`).join(","));
  }

  @TestMethod
  public async takesAnyTeammateModelUntilAProviderThatLearnsItsModelsListsThemOrWhileItsListIsPartialThenRefusesAnUnlistedOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    host.adapter.models = [];

    const unlearned = await RequestDispatcherTests.createOutcomeAsync(host,
      new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "fake-huge", null));
    host.adapter.models = ["claude-sonnet-4.5", "gpt-5"];
    host.adapter.listModelsPartial = true;
    const partial = await RequestDispatcherTests.createOutcomeAsync(host,
      new TeammateCreateParams("Bo", null, provider.id, Harness.Provider, "fake-huge", null));
    host.adapter.listModelsPartial = false;
    const learned = await RequestDispatcherTests.createOutcomeAsync(host,
      new TeammateCreateParams("Cy", null, provider.id, Harness.Provider, "fake-huge", null));
    const listed = await RequestDispatcherTests.createOutcomeAsync(host, new TeammateCreateParams("Di", null, provider.id, Harness.Provider, "gpt-5", null));

    Assert.areEqual(["ok", "ok",
      `${ErrorCode.InvalidParams} model ${Resources.formatModelNotOffered("Work", "fake-huge", ["claude-sonnet-4.5", "gpt-5"])}`, "ok"]
      .join("|"), [unlearned, partial, learned, listed].join("|"));
  }

  @TestMethod
  public async refusesAnEffortAListedModelDoesntOfferAsCopilotsKimiK3OffersOnlyLowHighAndMax(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    host.adapter.models = ["kimi-k3"];
    host.adapter.effortLevels = ["low", "high", "max"];

    const outcomes = [
      await RequestDispatcherTests.createOutcomeAsync(host, new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "kimi-k3", "medium")),
      await RequestDispatcherTests.createOutcomeAsync(host, new TeammateCreateParams("Bo", null, provider.id, Harness.Provider, "kimi-k3", "high"))];
    const bo = (await host.teammates.listAsync()).find(t => t.name === "Bo")?.id ?? "missing";
    outcomes.push(await RequestDispatcherTests.updateOutcomeAsync(host,
      new TeammateUpdateParams(bo, undefined, undefined, undefined, undefined, undefined, "medium", undefined, undefined, provider.id)));

    Assert.areEqual([`${ErrorCode.InvalidParams} effort ${Resources.formatEffortNotOffered("kimi-k3", "medium", ["low", "high", "max"])}`, "ok",
      `${ErrorCode.InvalidParams} effort ${Resources.formatEffortNotOffered("kimi-k3", "medium", ["low", "high", "max"])}`].join("|"), outcomes.join("|"));
    Assert.areEqual("Bo kimi-k3 high", (await host.teammates.listAsync()).map(t => `${t.name} ${String(t.model)} ${String(t.effort)}`).join(","));
  }

  @TestMethod
  public async takesAnyTeammateModelWhenItsProvidersModelListCantBeReadAndRefusesASpeedTheModelDoesntOffer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    host.adapter.listModelsFailure = new Error("The CLI didn't start.");

    const created = await RequestDispatcherTests.createOutcomeAsync(host,
      new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "fake-huge", "low"));
    const ada = (await host.teammates.listAsync()).find(t => t.name === "Ada")?.id ?? "missing";
    const unread = [created, await RequestDispatcherTests.updateOutcomeAsync(host,
      new TeammateUpdateParams(ada, undefined, undefined, undefined, undefined, "fake-tiny", undefined, undefined, undefined, provider.id))];
    host.adapter.listModelsFailure = null;
    host.adapter.speeds = { "fake-small": ["fast"] };
    const speeds = [
      await RequestDispatcherTests.createOutcomeAsync(host, new TeammateCreateParams("Bo", null, provider.id, Harness.Provider, "fake-small", null, "slow")),
      await RequestDispatcherTests.createOutcomeAsync(host, new TeammateCreateParams("Cy", null, provider.id, Harness.Provider, "fake-small", null, "fast"))];

    Assert.areEqual("ok|ok", unread.join("|"));
    Assert.areEqual([`${ErrorCode.InvalidParams} speed ${Resources.formatSpeedNotOffered("fake-small", "slow", ["fast"])}`, "ok"].join("|"), speeds.join("|"));
    Assert.areEqual("Ada fake-tiny,Cy fake-small", (await host.teammates.listAsync()).map(t => `${t.name} ${String(t.model)}`).join(","));
  }

  @TestMethod
  public async createsATeammateWithSustainEntriesOnlyWhenEachIsAnAccountWhoseLimitsAreReadAndNamesTheEntryOtherwise(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.registry.register(new FakeProviderAdapter("limited", false, false, null, null, false, null, false, true));
    const unread = await host.createProviderAsync("fake", "Unread");
    const work = await host.createProviderAsync("limited", "Work");
    const personal = await host.createProviderAsync("limited", "Personal");
    const off = await host.createProviderAsync("limited", "Off");
    await host.providers.setEnabledAsync(new ProviderEnabledParams(off.id, false));
    host.registry.register(new FakeProviderAdapter("gone", false, false, null, null, false, null, false, true));
    const gone = await host.createProviderAsync("gone", "Gone");
    host.registry.unregister("gone");
    const create = async (name: string, providerId: string, sustain: boolean, ...fallbacks: TeammateFallback[]): Promise<string> =>
      RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateCreate, JsonReader.toJsonValue(new TeammateCreateParams(name,
        null, providerId, Harness.Provider, "fake-small", "high", null, null, null, [], sustain, fallbacks).toJson()))));
    const outcomes = [await create("Ada", work.id, true, new TeammateFallback(personal.id, "fake-large"), new TeammateFallback(work.id, "fake-small")),
      await create("Bo", unread.id, true), await create("Cy", unread.id, false, new TeammateFallback(work.id)), await create("Di", work.id, false,
        new TeammateFallback("missing")), await create("Ed", work.id, false, new TeammateFallback(unread.id)), await create("Flo", work.id, false,
        new TeammateFallback(work.id, "fake-small", "high")), await create("Gus", work.id, false, new TeammateFallback(personal.id), new TeammateFallback(personal.id)),
      await create("Hal", work.id, false, new TeammateFallback(personal.id, "unlisted")), await create("Ivy", work.id, false, new TeammateFallback(off.id, "unlisted")),
      await create("Jo", work.id, false, new TeammateFallback(gone.id))];

    Assert.areEqual(["ok", `${ErrorCode.InvalidParams} sustain ${Resources.formatSustainLimitsUnread("Fake provider")}`, "ok",
      `${ErrorCode.NotFound} fallbacks ${Resources.sustainEntryProviderMissing}`,
      `${ErrorCode.InvalidParams} fallbacks ${Resources.formatSustainEntryLimitsUnread(2, "Fake provider")}`,
      `${ErrorCode.InvalidParams} fallbacks ${Resources.formatSustainEntryRepeated(2, 1, "Fake provider · Work", "fake-small", null, "high")}`,
      `${ErrorCode.InvalidParams} fallbacks ${Resources.formatSustainEntryRepeated(3, 2, "Fake provider · Personal", null, null, null)}`,
      `${ErrorCode.InvalidParams} fallbacks ${Resources.formatSustainEntryModelUnlisted("unlisted", "Fake provider")}`, "ok",
      `${ErrorCode.InvalidParams} fallbacks ${Resources.formatSustainEntryLimitsUnread(2, "gone")}`].join("|"), outcomes.join("|"));
    Assert.areEqual("Ada true 2,Cy false 1,Ivy false 1", (await host.teammates.listAsync()).map(t => `${t.name} ${String(t.sustain)} ${t.fallbacks.length}`).join(","));
  }

  @TestMethod
  public async refusesSustainAndHandOffsOnAProviderOnAModelServerWhoseKindReadsLimits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.registry.register(new FakeProviderAdapter("limited", false, false, null, null, false, null, false, true, [], true));
    const work = await host.createProviderAsync("limited", "Work");
    const served = await host.providers.createAsync(new ProviderCreateParams("limited", "Ollama", join(host.directory.path, "served"),
      "http://127.0.0.1:11434"));
    const bo = await host.teammates.createAsync(new TeammateCreateParams("Bo", null, work.id, Harness.Provider, "fake-small", "high", null, null, null, [],
      false, []));
    const create = async (name: string, providerId: string, sustain: boolean, handOffs: readonly string[], ...fallbacks: TeammateFallback[]): Promise<string> =>
      RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateCreate,
        JsonReader.toJsonValue(new TeammateCreateParams(name, null, providerId, Harness.Provider, "fake-small", "high", null, null, null, [...handOffs],
          sustain, fallbacks).toJson()))));
    const outcomes = [await create("Ada", served.id, true, []), await create("Cy", served.id, false, [bo.id]),
      await create("Di", work.id, false, [], new TeammateFallback(served.id)), await create("Ed", served.id, false, [])];

    Assert.areEqual([`${ErrorCode.InvalidParams} sustain ${Resources.formatSustainLimitsUnread("Ollama")}`,
      `${ErrorCode.InvalidParams} usageHandOffs ${Resources.formatSustainLimitsUnread("Ollama")}`,
      `${ErrorCode.InvalidParams} fallbacks ${Resources.formatSustainEntryLimitsUnread(2, "Fake provider")}`, "ok"].join("|"), outcomes.join("|"));
  }

  @TestMethod
  public async refusesHandOffsForATeammateWhoseOwnProviderLimitsArentReadOnCreateAndUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.registry.register(new FakeProviderAdapter("limited", false, false, null, null, false, null, false, true));
    const unread = await host.createProviderAsync("fake", "Unread");
    const work = await host.createProviderAsync("limited", "Work");
    const bo = await host.teammates.createAsync(new TeammateCreateParams("Bo", null, work.id, Harness.Provider, "fake-small", "high", null, null, null, [], false, []));
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, work.id, Harness.Provider, "fake-small", "high", null, null, null, [bo.id], false, []));
    const create = async (name: string, providerId: string): Promise<string> =>
      RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateCreate, JsonReader.toJsonValue(new TeammateCreateParams(name,
        null, providerId, Harness.Provider, "fake-small", "high", null, null, null, [bo.id], false, []).toJson()))));
    const update = async (changes: ITeammateChanges): Promise<string> =>
      RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateUpdate,
        JsonReader.toJsonValue(TeammateUpdateParams.of(ada.id, changes, (await host.teammates.findAsync(ada.id))?.providerId).toJson()))));
    const outcomes = [await create("Cy", unread.id), await create("Di", work.id), await update({ providerId: unread.id, model: null }),
      await update({ providerId: unread.id, model: null, usageHandOffs: [] })];

    Assert.areEqual([`${ErrorCode.InvalidParams} usageHandOffs ${Resources.formatSustainLimitsUnread("Fake provider")}`, "ok",
      `${ErrorCode.InvalidParams} usageHandOffs ${Resources.formatSustainLimitsUnread("Fake provider")}`, "ok"].join("|"), outcomes.join("|"));
    Assert.areEqual(`${unread.id} 0`, `${(await host.teammates.findAsync(ada.id))?.providerId} ${(await host.teammates.findAsync(ada.id))?.usageHandOffs.length}`);
  }

  @TestMethod
  public async refusesHandOffsSetAloneByAnUpdateForATeammateWhoseOwnProviderLimitsArentRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const unread = await host.createProviderAsync("fake", "Unread");
    const bo = await host.teammates.createAsync(new TeammateCreateParams("Bo", null, unread.id, Harness.Provider, "fake-small", "high", null, null, null, [], false, []));
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, unread.id, Harness.Provider, "fake-small", "high", null, null, null, [], false, []));
    const response = await host.dispatcher.dispatch(new Request("r", MethodName.TeammateUpdate,
      JsonReader.toJsonValue(TeammateUpdateParams.of(ada.id, { usageHandOffs: [bo.id] }, unread.id).toJson())));

    Assert.areEqual(`${ErrorCode.InvalidParams} usageHandOffs ${Resources.formatSustainLimitsUnread("Fake provider")}`, RequestDispatcherTests.outcome(response));
    Assert.areEqual("Ada 0,Bo 0", (await host.teammates.listAsync()).map(t => `${t.name} ${t.usageHandOffs.length}`).sort().join(","));
  }

  @TestMethod
  public async checksAnUpdatedTeammatesSustainEntriesAgainstItsOwnChoiceAndRefusesAMoveToAnAccountWhoseLimitsArentReadWhileSustainIsOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.registry.register(new FakeProviderAdapter("limited", false, false, null, null, false, null, false, true));
    const unread = await host.createProviderAsync("fake", "Unread");
    const work = await host.createProviderAsync("limited", "Work");
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, work.id, Harness.Provider, "fake-small", "high", null, null, null, [], true,
      [new TeammateFallback(work.id, "fake-small", "medium")]));
    const update = async (changes: ITeammateChanges): Promise<string> =>
      RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateUpdate,
        JsonReader.toJsonValue(TeammateUpdateParams.of(ada.id, changes, (await host.teammates.findAsync(ada.id))?.providerId).toJson()))));
    const outcomes = [await update({ effort: "medium" }), await update({ providerId: unread.id, model: null }), await update({ name: "Bo" }),
      await update({ sustain: false, providerId: unread.id, model: null }), await update({ sustain: true })];

    Assert.areEqual([
      `${ErrorCode.InvalidParams} fallbacks ${Resources.formatSustainEntryRepeated(2, 1, "Fake provider · Work", "fake-small", null, "medium")}`,
      `${ErrorCode.InvalidParams} sustain ${Resources.formatSustainLimitsUnread("Fake provider")}`, "ok", "ok",
      `${ErrorCode.InvalidParams} sustain ${Resources.formatSustainLimitsUnread("Fake provider")}`].join("|"), outcomes.join("|"));
    Assert.areEqual(`Bo ${unread.id} false 1`, [(await host.teammates.findAsync(ada.id))?.name, (await host.teammates.findAsync(ada.id))?.providerId, String((await host.teammates.findAsync(ada.id))?.sustain),
      (await host.teammates.findAsync(ada.id))?.fallbacks.length].join(" "));
  }

  @TestMethod
  public async checksAnUpdatedTeammatesContextWindowAgainstTheModelItWillRunOnlyWhenTheUpdateChangesEither(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    host.adapter.contextWindows = { "fake-small": new ProviderContextWindows([200_000], 100_000, 200_000, true), "fake-large": new ProviderContextWindows([], 100_000, 150_000, true) };
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "fake-small", null, null, null, 200_000));
    const update = async (model: string | null | undefined, window: number | null | undefined, name?: string, teammateId: string = ada.id): Promise<string> =>
      RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateUpdate,
        JsonReader.toJsonValue(new TeammateUpdateParams(teammateId, name, undefined, undefined, undefined, model, undefined, undefined, undefined,
          Object.isUndefined(model) && Object.isUndefined(window) ? undefined : provider.id, window).toJson()))));
    const read = host.adapter.refreshes.length;
    const renamed = await update(undefined, undefined, "Bo");
    const unread = host.adapter.refreshes.length === read;
    const outcomes = [renamed, await update(undefined, 200_001), await update("fake-large", undefined), await update("fake-large", 150_000), await update(undefined, null),
      await update(undefined, 100_000, undefined, "missing")];

    Assert.isTrue(unread);
    Assert.areEqual(["ok", `${ErrorCode.InvalidParams} contextWindow ${Resources.formatContextWindowOutOfBounds(200_001, "100K", "200K")}`,
      `${ErrorCode.InvalidParams} contextWindow ${Resources.formatContextWindowOutOfBounds(200_000, "100K", "150K")}`, "ok", "ok",
      `${ErrorCode.NotFound} missing ${Resources.formatTeammateNotFound("missing")}`].join("|"), outcomes.join("|"));
    Assert.areEqual("Bo fake-large null", [(await host.teammates.findAsync(ada.id))?.name, (await host.teammates.findAsync(ada.id))?.model, String((await host.teammates.findAsync(ada.id))?.contextWindow)].join(" "));
  }

  @TestMethod
  public async refusesAnUpdateWhoseTeammateMovedToAnotherModelOrWindowWhileItsContextWindowWasChecked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    host.adapter.contextWindows = { "fake-small": new ProviderContextWindows([200_000], 100_000, 200_000, true), "fake-large": new ProviderContextWindows([], 100_000, 150_000, true) };
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "fake-small", null, null, null, null));
    const update = (model: string | undefined, window: number | undefined): Promise<string> =>
      host.dispatcher.dispatch(new Request("r", MethodName.TeammateUpdate, JsonReader.toJsonValue(new TeammateUpdateParams(ada.id, undefined, undefined,
        undefined, undefined, model, undefined, undefined, undefined, provider.id, window).toJson()))).then(t => RequestDispatcherTests.outcome(t));
    const race = async (window: number, other: () => Promise<string>): Promise<string> => {
      const check = Promise.withResolvers<void>();
      const read = host.adapter.refreshes.length;
      host.adapter.listModelsHold = check.promise;
      const held = update(undefined, window);
      await host.until("the model list refresh", () => host.adapter.refreshes.length > read, new BoundingWork("the update", held));
      host.adapter.listModelsHold = null;
      const first = await other();
      check.resolve();
      return `${first} ${await held}`;
    };
    const outcomes = [await race(200_000, () => update("fake-large", undefined)), await race(150_000, () => update(undefined, 100_000))];

    Assert.areEqual([`ok ${ErrorCode.Conflict} ${ada.id} ${Resources.formatTeammateChangedWhileChecked("Ada")}`,
      `ok ${ErrorCode.Conflict} ${ada.id} ${Resources.formatTeammateChangedWhileChecked("Ada")}`].join("|"), outcomes.join("|"));
    Assert.areEqual("fake-large 100000", [(await host.teammates.findAsync(ada.id))?.model, String((await host.teammates.findAsync(ada.id))?.contextWindow)].join(" "));
  }

  @TestMethod
  public async readsAndSavesTheOrganizationLayoutAndTellsEveryWindowWithoutAnOrganizationChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const layout = { collapsed: ["d1"], cardsShow: { usage: true } };

    const mine = new OrganizationIdParams(RequestDispatcherTests.mine).toJson();

    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.OrganizationLayoutRead, mine));
    Assert.areEqual(JSON.stringify(layout), JSON.stringify(await RequestDispatcherTests.succeed(host, MethodName.OrganizationLayoutSave,
      new OrganizationLayoutSaveParams(RequestDispatcherTests.mine, layout).toJson())));
    Assert.areEqual(JSON.stringify(layout), JSON.stringify(await RequestDispatcherTests.succeed(host, MethodName.OrganizationLayoutRead, mine)));
    Assert.areEqual(JSON.stringify([{ organizationId: RequestDispatcherTests.mine, layout }]),
      JSON.stringify(host.listener.events.filter(t => t.name === EventName.OrganizationLayoutUpdated).map(t => t.payload)));
    Assert.areEqual(0, host.listener.count(EventName.OrganizationChanged));

    Assert.isTrue((await host.dispatcher.dispatch(new Request("bad", MethodName.OrganizationLayoutSave, { organizationId: RequestDispatcherTests.mine, layout: ["d1"] }))).hasErrors);
    Assert.areEqual(ErrorCode.NotFound, (await host.dispatcher.dispatch(new Request("gone", MethodName.OrganizationLayoutRead, { organizationId: "gone" }))).info?.name);
    Assert.areEqual(1, host.listener.count(EventName.OrganizationLayoutUpdated));
  }

  @TestMethod
  public async readsAndSavesTheProjectsLayoutAndTellsEveryWindowWithoutInvalidatingTheCatalog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const layout = { pinnedChats: ["c1"], projectOrder: ["p2", "p1"] };

    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.ProjectsLayoutRead, null));
    Assert.areEqual(JSON.stringify(layout), JSON.stringify(await RequestDispatcherTests.succeed(host, MethodName.ProjectsLayoutSave,
      new ProjectsLayoutSaveParams(layout).toJson())));
    Assert.areEqual(JSON.stringify(layout), JSON.stringify(await RequestDispatcherTests.succeed(host, MethodName.ProjectsLayoutRead, null)));
    Assert.areEqual(JSON.stringify([layout]), JSON.stringify(host.listener.events.filter(t => t.name === EventName.ProjectsLayoutUpdated).map(t => t.payload)));
    Assert.areEqual(0, host.listener.count(EventName.StateInvalidated));

    Assert.isTrue((await host.dispatcher.dispatch(new Request("bad", MethodName.ProjectsLayoutSave, { layout: ["c1"] }))).hasErrors);
    Assert.areEqual(1, host.listener.count(EventName.ProjectsLayoutUpdated));
    Assert.areEqual(JSON.stringify(layout), JSON.stringify(await RequestDispatcherTests.succeed(host, MethodName.ProjectsLayoutRead, null)));
  }

  @TestMethod
  public async listsTheTeammatesUsedLastFirstAndTellsEveryWindowWhenAnotherIsUsed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const [ada, bo] = [await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null)),
      await host.teammates.createAsync(new TeammateCreateParams("Bo", null, provider.id, Harness.Provider, null, null))];
    const chat = await host.createChatAsync();
    const listAsync = async (): Promise<string> =>
      UsedTeammatesPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.UsedTeammateList, null)).teammateIds.join();
    const told = (): string => host.listener.events.filter(t => t.name === EventName.UsedTeammatesChanged)
      .map(t => UsedTeammatesPayload.fromJson(t.payload).teammateIds.join()).join("|");
    const before = await listAsync();

    for (const _ of [1, 2]) {
      await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada Hi", null, null, [], [ada.id]));
      await host.engine.waitForIdle();
    }

    Assert.areEqual([bo.id, ada.id].join(), before);
    Assert.areEqual([ada.id, bo.id].join(), await listAsync());
    Assert.areEqual([ada.id, bo.id].join(), told());
  }

  @TestMethod
  public async givesAnOldChatToItsHeirWhenItIsOpenedAndReturnsAnyOtherAsItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const old = await OldChat.createAsync(host, new ChatInheritance(new RequestedSettings("fake", "fake-large", null), provider.id));
    const goOnAsync = async (chatId: string): Promise<Chat> =>
      Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatGoOn, new ChatIdParams(chatId).toJson()));
    const nobody = await goOnAsync(old.id);
    const told = host.listener.count(EventName.StateInvalidated);
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null));

    const given = await goOnAsync(old.id);
    const again = await goOnAsync(old.id);
    const missing = await host.dispatcher.dispatch(new Request("missing", MethodName.ChatGoOn, new ChatIdParams("missing").toJson()));

    Assert.areEqual("none true", `${nobody.responder?.teammateId ?? "none"} ${String(!Object.isNull(nobody.inheritance))}`);
    Assert.areEqual(`${ada.id} false`, `${given.responder?.teammateId ?? "none"} ${String(!Object.isNull(given.inheritance))}`);
    Assert.areEqual(JSON.stringify(given.toJson()), JSON.stringify(again.toJson()));
    Assert.areEqual("0,1", [told, host.listener.count(EventName.StateInvalidated)].join());
    Assert.areEqual(ErrorCode.NotFound, missing.info?.name);
  }

  @TestMethod
  public async returnsModelMetadataWhileKeepingTheNamesOnlyEndpoint(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const params = new ProviderListModelsParams("fake", null).toJson();
    const response = await host.dispatcher.dispatch(new Request("catalog", MethodName.ProviderModelCatalog, params));
    const catalog = ProviderModelList.fromJson(response.payload);
    Assert.areEqual("fake-small,fake-large", catalog.models.map(t => t.id).join(","));
    Assert.areEqual("medium,high", catalog.models[0]?.effortLevels?.join(","));
    Assert.areEqual(true, catalog.signedIn);
    host.adapter.signedIn = false;
    const signedOut = await host.dispatcher.dispatch(new Request("signed-out", MethodName.ProviderModelCatalog, params));
    Assert.areEqual(false, ProviderModelList.fromJson(signedOut.payload).signedIn);
    const names = await host.dispatcher.dispatch(new Request("names", MethodName.ProviderListModels, params));
    Assert.areEqual('["fake-small","fake-large"]', JSON.stringify(names.payload));
  }
  @TestMethod
  public async listsInstallsAndCancelsAProvidersInstallation(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const adapter = new FakeProviderAdapter("agy");
    const installation = new FakeProviderKindInstallation();
    adapter.installation = installation;
    host.registry.register(adapter);
    const params = new ProviderKindParams("agy").toJson();

    const listed = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ProviderKindInstallationList, null));
    const installing = RequestDispatcherTests.succeed(host, MethodName.ProviderKindInstall, params);
    await host.until("the install", () => installation.installs === 1, new BoundingWork("the install request", installing));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.ProviderKindInstallCancel, params));

    Assert.areEqual(ProviderKindInstallState.NotInstalled, ProviderKindInstallation.fromJson(listed[0]?.toJson()).state);
    Assert.areEqual(ProviderKindInstallState.NotInstalled, ProviderKindInstallation.fromJson(await installing).state);
    Assert.isNotNull(installation.signal);
    Assert.isTrue(installation.signal.aborted);
  }

  @TestMethod
  public async checksAProvidersInstallationForItsLatestVersion(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const adapter = new FakeProviderAdapter("agy");
    const installation = new FakeProviderKindInstallation();
    installation.isInstalled = true;
    installation.versions = new ProviderKindVersions("2.1.211", "2.1.212");
    adapter.installation = installation;
    host.registry.register(adapter);

    const checked = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ProviderKindInstallationCheck, null));

    const found = ProviderKindInstallation.fromJson(checked[0]?.toJson());
    Assert.areEqual("1 Installed 2.1.211 2.1.212", `${checked.length} ${found.state} ${found.version} ${found.update}`);
    Assert.areEqual("true", installation.checks.join(","));
  }

  @TestMethod
  public async readsAndFinishesTheFirstLaunch(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const before = FirstLaunch.fromJson(await RequestDispatcherTests.succeed(host, MethodName.FirstLaunchRead, null));
    const finished = FirstLaunch.fromJson(await RequestDispatcherTests.succeed(host, MethodName.FirstLaunchFinish, null));
    const after = FirstLaunch.fromJson(await RequestDispatcherTests.succeed(host, MethodName.FirstLaunchRead, null));

    Assert.isFalse(before.isFinished);
    Assert.isTrue(finished.isFinished);
    Assert.areEqual(finished.finishedAt, after.finishedAt);
  }

  @TestMethod
  public async listsEachKindsToolAsFound(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const adapter = new FakeProviderAdapter("grok");
    const tool = new ProviderTool("grok", false, null, "curl -fsSL https://x.ai/cli/install.sh | bash");
    host.registry.register(adapter, { check: (): Promise<ProviderTool> => Promise.resolve(tool) });

    const listed = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ProviderToolList, null));

    Assert.areEqual(JSON.stringify([tool.toJson()]), JSON.stringify(listed.map(t => ProviderTool.fromJson(t.toJson()).toJson())));
  }

  @TestMethod
  public async listsEachKindAtOnceForANullOrAnEmptyAskWhileItsDescriptorIsRefreshedAndSaysTheKindsChangedOnceARefreshChangesOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<void>();
    const refreshed = new FakeProviderAdapter("refreshed");
    let calls = 0;
    refreshed.refreshDescriptorAsync = async () => {
      calls += 1;
      await (calls === 1 ? first.promise : calls === 2 ? second.promise : null);
      refreshed.descriptor = new ProviderKind("refreshed", "Refreshed provider", true, false, null);
    };
    const failing = new FakeProviderAdapter("failing");
    failing.refreshDescriptorAsync = () => Promise.reject(new Error("The environment couldn't be read."));
    const refusing = new FakeProviderAdapter("refusing");
    refusing.refreshDescriptorAsync = () => Promise.reject("refused");
    host.registry.register(refreshed);
    host.registry.register(failing);
    host.registry.register(refusing);
    const pending = [await RequestDispatcherTests.kindsOfAsync(host, null), await RequestDispatcherTests.kindsOfAsync(host, {}), calls,
      host.listener.count(EventName.ProviderKindsChanged)];
    first.resolve();
    await host.until("the changed descriptor's event", () => host.listener.count(EventName.ProviderKindsChanged) === 1);
    const changed = await RequestDispatcherTests.kindsOfAsync(host);
    await host.until("a second refresh", async () => (await RequestDispatcherTests.kindsOfAsync(host)).length > 0 && calls === 2);
    second.resolve();
    await host.until("the unchanged refresh's end", async () => (await RequestDispatcherTests.kindsOfAsync(host)).length > 0 && calls >= 3);

    Assert.areEqual(JSON.stringify(["fake:Fake provider,refreshed:Fake provider,failing:Fake provider,refusing:Fake provider",
      "fake:Fake provider,refreshed:Fake provider,failing:Fake provider,refusing:Fake provider", 1, 0]), JSON.stringify(pending));
    Assert.areEqual("fake:Fake provider,refreshed:Refreshed provider,failing:Fake provider,refusing:Fake provider", changed);
    Assert.areEqual(1, host.listener.count(EventName.ProviderKindsChanged));
    Assert.areEqual(JSON.stringify([Resources.formatDescriptorNotRefreshed("failing", "Error"), Resources.formatDescriptorNotRefreshed("refusing", "string")]),
      JSON.stringify(host.log.lines.slice(0, 2)));
  }

  @TestMethod
  public async listsEachKindOnceItsDescriptorIsRebuiltWhenAskedToRefreshAfterARebuildAlreadyRunningEvenOneThatFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const held = Promise.withResolvers<void>();
    const moving = new FakeProviderAdapter("moving");
    let calls = 0;
    moving.refreshDescriptorAsync = async () => {
      calls += 1;
      if (calls === 1) {
        await held.promise;
        throw new Error("The environment couldn't be read.");
      }
      moving.descriptor = new ProviderKind("moving", "Moved provider", true, false, null);
    };
    const failing = new FakeProviderAdapter("failing");
    failing.refreshDescriptorAsync = () => Promise.reject(new Error("The environment couldn't be read."));
    host.registry.register(moving);

    const quick = await RequestDispatcherTests.kindsOfAsync(host);
    const fresh = RequestDispatcherTests.kindsOfAsync(host, new ProviderKindListParams(true).toJson());
    await host.until("the first rebuild", () => calls === 1);
    const waiting = calls;
    held.resolve();
    const refreshed = await fresh;
    const rebuilt = calls;
    host.registry.register(failing);
    const kept = await RequestDispatcherTests.kindsOfAsync(host, new ProviderKindListParams(true).toJson());

    Assert.areEqual(JSON.stringify(["fake:Fake provider,moving:Fake provider", 1, "fake:Fake provider,moving:Moved provider", 2,
      "fake:Fake provider,moving:Moved provider,failing:Fake provider", 1]),
      JSON.stringify([quick, waiting, refreshed, rebuilt, kept, host.listener.count(EventName.ProviderKindsChanged)]));
    Assert.areEqual(JSON.stringify([Resources.formatDescriptorNotRefreshed("moving", "Error"), Resources.formatDescriptorNotRefreshed("failing", "Error")]),
      JSON.stringify(host.log.lines));
  }

  @TestMethod
  public async answersEveryMethodOfTheCatalog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.approvalAsk = new ApprovalAsk("req-1", ApprovalKind.Command, "commandExecution", "Run", null, [new ApprovalOption("accept", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]);

    const kinds = await RequestDispatcherTests.succeed(host, MethodName.ProviderKindList, new ProviderKindListParams(false).toJson());
    const prepared = MessageAttachment.fromJson(await RequestDispatcherTests.succeed(host, MethodName.AttachmentPrepare,
      new AttachmentInput("notes.txt", "text/plain", "YQ==", null).toJson()));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.AttachmentDiscard, prepared.toJson()));
    const models = await RequestDispatcherTests.succeed(host, MethodName.ProviderListModels, new ProviderListModelsParams("fake", null).toJson());
    const provider = Provider.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProviderCreate, new ProviderCreateParams("fake", "Work", join(host.directory.path, "p")).toJson()));
    const checked = Provider.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProviderCheck, new ProviderIdParams(provider.id).toJson()));
    const providers = await RequestDispatcherTests.succeed(host, MethodName.ProviderList, null);
    mkdirSync(join(host.directory.path, "alpha"));
    const project = Project.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProjectOpen, new ProjectOpenParams(join(host.directory.path, "alpha")).toJson()));
    const projects = await RequestDispatcherTests.succeed(host, MethodName.ProjectList, null);
    const chat = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatCreate, new ChatCreateParams(project.id, "Chat").toJson()));
    const empty = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ChatListEmpty, new ProjectIdParams(project.id).toJson()));
    Assert.areEqual(chat.id, Chat.fromJson(empty[0]?.toJson()).id);
    const renamed = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatRename, new ChatRenameParams(chat.id, "Renamed").toJson()));
    const touched = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatTouch, new ChatIdParams(chat.id).toJson()));
    Assert.areEqual(renamed.title, touched.title);
    const cleared = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatResponderSet,
      new ChatResponderParams(chat.id, null).toJson()));
    Assert.areEqual([touched.updatedAt, "null"].join(","), [cleared.updatedAt, String(cleared.responder)].join(","));
    const moveParams = new ChatMoveParams(chat.id, project.id);
    const moved = Chat.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatMove, moveParams.toJson()));
    Assert.areEqual(project.id, moved.projectId);
    const chats = await RequestDispatcherTests.succeed(host, MethodName.ChatList, new ProjectIdParams(project.id).toJson());
    Assert.areEqual(0, RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ChatListEmpty, new ProjectIdParams(project.id).toJson())).length);
    const sendParams = await host.askAsync(new MessageSendParams(chat.id, "Hello", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    const sent = MessageSendResult.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageSend, sendParams.toJson()));
    const firstReply = sent.replies[0];
    Assert.isDefined(firstReply);
    const pageParams = new MessagePageParams(chat.id, null, null, 1);
    const page = MessagePage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessagePage, pageParams.toJson()));
    Assert.areEqual(1, page.messages.length);
    Assert.isTrue(page.hasEarlier);
    Assert.areEqual(0, RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ChatListEmpty, new ProjectIdParams(project.id).toJson())).length);
    await host.until("the approval", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const open = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.MessageListOpen, null));
    const pending = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ApprovalListPending, null));
    Assert.areEqual(firstReply.id, Message.fromJson(open[0]?.toJson()).id);
    Assert.areEqual(1, pending.length);
    const approvals = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ApprovalList, new ChatIdParams(chat.id).toJson()));
    const approvalId = Approval.fromJson(approvals[0]?.toJson()).id;
    Assert.areEqual(0, RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ApprovalList, new ApprovalListParams(chat.id, approvalId).toJson())).length);
    Assert.areEqual(0, RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ApprovalListPending, new ApprovalPendingParams(approvalId).toJson())).length);
    const decided = Approval.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ApprovalDecide, new ApprovalDecideParams(approvalId, "accept").toJson()));
    await host.engine.waitForIdle();
    const activityPage = ReplyPage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageActivityPage, pageParams.toJson()));
    const changesPage = ReplyPage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageChangesPage, pageParams.toJson()));
    Assert.isTrue(activityPage.replies.length <= 1);
    Assert.isTrue(changesPage.replies.length <= 1);
    Assert.areEqual(0, ReplyPage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessagePlanPage, pageParams.toJson())).replies.length);
    Assert.areEqual(0, ReplyPage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageSubAgentsPage, pageParams.toJson())).replies.length);
    const summary = ReplySummary.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageSummary,
      new MessageIdParams(firstReply.id).toJson()));
    const details = Message.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageDetails, new MessageIdParams(firstReply.id).toJson()));
    Assert.areEqual(firstReply.id, summary.preview.id);
    Assert.areEqual(firstReply.id, details.id);
    Assert.isFalse(details.details.some(t => t.kind === "Text"));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.MessageSummary, new MessageIdParams("missing").toJson()));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.MessageDetails, new MessageIdParams("missing").toJson()));
    const messages = await RequestDispatcherTests.succeed(host, MethodName.MessageList, new MessageListParams(chat.id, null).toJson());
    const found = ChatSearchResult.fromJson(
      await RequestDispatcherTests.succeed(host, MethodName.ChatSearch, new ChatSearchParams(renamed.title, 5).toJson()));
    Assert.areEqual(chat.id, found.hits[0]?.chatId);
    const titled = ChatFindResult.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatFind, new ChatFindParams(renamed.title, 5).toJson()));
    const messagesFound = MessageSearchResult.fromJson(
      await RequestDispatcherTests.succeed(host, MethodName.MessageSearch, new ChatSearchParams("zzz-none", 5).toJson()));
    Assert.areEqual(`${chat.id}:0`, `${titled.hits[0]?.chatId}:${messagesFound.total}`);
    const scope = ChatRewindScope.fromJson(
      await RequestDispatcherTests.succeed(host, MethodName.ChatRewindScope, new ChatRewindParams(chat.id, sent.sent.id, false).toJson()));
    const rewound = ChatRewindResult.fromJson(
      await RequestDispatcherTests.succeed(host, MethodName.ChatRewind, new ChatRewindParams(chat.id, sent.sent.id, false).toJson()));
    const deleted = await RequestDispatcherTests.succeed(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());
    const forgotten = await RequestDispatcherTests.succeed(host, MethodName.ProjectForget, new ProjectIdParams(project.id).toJson());
    const removed = await RequestDispatcherTests.succeed(host, MethodName.ProviderDelete, new ProviderIdParams(provider.id).toJson());

    Assert.areEqual("fake", RequestDispatcherTests.objects(kinds).map(t => ProviderKind.fromJson(t.toJson()).id).join(","));
    Assert.areEqual("[\"fake-small\",\"fake-large\"]", JSON.stringify(models));
    Assert.areEqual("LoggedIn", checked.authStatus);
    Assert.areEqual(1, RequestDispatcherTests.objects(providers).length);
    Assert.areEqual(1, RequestDispatcherTests.objects(projects).length);
    Assert.areEqual("Renamed", renamed.title);
    Assert.isNull(scope.wholeFolderReason);
    Assert.areEqual(1, RequestDispatcherTests.objects(chats).length);
    Assert.areEqual("Hello", sent.sent.details[0]?.text);
    Assert.areEqual("Working", RequestDispatcherTests.objects(messages).map(t => Message.fromJson(t.toJson()))[1]?.details[0]?.text);
    Assert.areEqual(1, approvals.length);
    Assert.areEqual(ApprovalStatus.Approved, decided.status);
    Assert.areEqual(2, rewound.removedMessageIds.length);
    Assert.isNull(rewound.restoredFiles);
    Assert.isNull(deleted);
    Assert.isNull(forgotten);
    Assert.isNull(removed);
  }

  @TestMethod
  public async readsOnlyTheNonTextDetailsAfterASequenceAndTheNamedOnesThatChanged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const details = [DetailKind.Text, DetailKind.Command, DetailKind.Command, DetailKind.Text, DetailKind.Command, DetailKind.Command]
      .map((t, index) => new MessageDetail(index, t, `step ${index}`, null, "t"));
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Running, details, provenance, "t", "t", null));
    const read = async (afterSequence: number, sequences: readonly number[]): Promise<string> => {
      const message = Message.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageDetailsAfter,
        new MessageDetailsAfterParams("reply", afterSequence, sequences).toJson()));
      return `${message.id} ${message.status} [${message.details.map(t => t.sequence).join(",")}]`;
    };

    Assert.areEqual("reply Running [4,5]", await read(3, []));
    Assert.areEqual("reply Running [1,4,5]", await read(3, [3, 1, 0]));
    Assert.areEqual("reply Running []", await read(5, []));
    Assert.areEqual("reply Running [2]", await read(5, [2]));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.MessageDetailsAfter, new MessageDetailsAfterParams("missing", 0, []).toJson()));
    const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.MessageDetailsAfter, { messageId: "reply", afterSequence: -1, sequences: [] }));
    Assert.areEqual(ErrorCode.InvalidParams, refused.info?.name);
  }

  @TestMethod
  public async readsEveryKindOfDetailBeforeASequenceOrFromTheLast(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const details = [DetailKind.Text, DetailKind.Command, DetailKind.Text].map((t, index) => new MessageDetail(index, t, `step ${index}`, null, "t"));
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Running, details, provenance, "t", "t", null));

    Assert.areEqual("reply false [0,1,2]", await RequestDispatcherTests.detailsPageOf(host, null));
    Assert.areEqual("reply false [0,1]", await RequestDispatcherTests.detailsPageOf(host, 2));
    Assert.areEqual("reply false []", await RequestDispatcherTests.detailsPageOf(host, 0));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.MessageDetailsPage, new MessageDetailsPageParams("missing", null).toJson()));
    const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.MessageDetailsPage, { messageId: "reply", beforeSequence: -1 }));
    Assert.areEqual(ErrorCode.InvalidParams, refused.info?.name);
  }

  @TestMethod
  public async readsAClippedValueThroughItsMethodAndLogsAFailedRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Running,
      [new MessageDetail(0, DetailKind.Command, "$ run", { output: "full output" }, "t")], provenance, "t", "t", null));

    const read = await RequestDispatcherTests.succeed(host, MethodName.MessageContentRead,
      new MessageContentReadParams("reply", 0, "$.\"payload\".\"output\"", 5).toJson());
    const log = new RecordingLog();
    const logged = RequestDispatcherTests.cleaningDispatcher(host, RecordingEngine.of(host), log);
    const missing = await logged.dispatch(new Request("r1", MethodName.MessageContentRead,
      new MessageContentReadParams("reply", 0, "$.\"payload\".\"other\"", 0).toJson()));
    const refused = await host.dispatcher.dispatch(new Request("r2", MethodName.MessageContentRead, { messageId: "reply", sequence: 0, path: "payload", offset: 0 }));

    Assert.areEqual(JSON.stringify({ text: "output", next: 11, isEnd: true }), JSON.stringify(read));
    Assert.areEqual(ErrorCode.NotFound, missing.info?.name);
    Assert.areEqual(Resources.formatContentReadFailed(MethodName.MessageContentRead, "$.\"payload\".\"other\"", ErrorCode.NotFound,
      Resources.formatContentNotFound("reply", 0, "$.\"payload\".\"other\"")), log.lines.join(" | "));
    Assert.areEqual(ErrorCode.InvalidParams, refused.info?.name);
  }

  @TestMethod
  public async readsAnApprovalsTextByItsPath(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.messages.insertAsync(new Message("asking", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Hi", null, "t")], null, "t", null, "t"));
    await host.approvals.insertAsync(new Approval("a1", "asking", ApprovalKind.Command, "commandExecution", "Run", { command: "npm test" },
      [new ApprovalOption("accept", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null));

    const read = await RequestDispatcherTests.succeed(host, MethodName.ApprovalContentRead,
      { approvalId: "a1", paths: ["$.\"payload\".\"command\""], offset: 4 });

    Assert.areEqual(JSON.stringify([{ text: "test", next: 8, isEnd: true }]), JSON.stringify(read));
  }

  @TestMethod
  public async logsAReadThatFailsForAnotherReasonByItsKindAloneSinceItsMessageMayQuoteTheContent(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const log = new RecordingLog();
    const failing = mock.method(host.messages, "readContentAsync", () => Promise.reject(new SyntaxError("Unexpected \"diff --git\" in JSON.")));
    const path = "$.\"payload\".\"output\"";

    const logged = RequestDispatcherTests.cleaningDispatcher(host, RecordingEngine.of(host), log);
    const failed = await logged.dispatch(new Request("r1", MethodName.MessageContentRead, new MessageContentReadParams("reply", 0, path, 0).toJson()));
    const silent = await host.dispatcher.dispatch(new Request("r2", MethodName.MessageContentRead, new MessageContentReadParams("reply", 0, path, 0).toJson()));
    failing.mock.restore();

    Assert.areEqual(ErrorCode.Internal, failed.info?.name);
    Assert.areEqual(ErrorCode.Internal, silent.info?.name);
    Assert.areEqual(Resources.formatContentReadFailed(MethodName.MessageContentRead, path, ErrorCode.Internal, "SyntaxError"), log.lines.join(" | "));
  }

  @TestMethod
  public async readsACutArrayThroughItsMethodAndLogsAFailedRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Running,
      [new MessageDetail(0, DetailKind.Command, "$ run", { cells: [1, 2, 3] }, "t")], provenance, "t", "t", null));

    const read = await RequestDispatcherTests.succeed(host, MethodName.MessageCutRead, new MessageContentReadParams("reply", 0, "$.\"payload\".\"cells\"", 1).toJson());
    const log = new RecordingLog();
    const logged = RequestDispatcherTests.cleaningDispatcher(host, RecordingEngine.of(host), log);
    const missing = await logged.dispatch(new Request("r1", MethodName.MessageCutRead,
      new MessageContentReadParams("reply", 0, "$.\"payload\".\"other\"", 0).toJson()));

    Assert.areEqual(JSON.stringify({ value: [2, 3], next: 3, isEnd: true }), JSON.stringify(read));
    Assert.areEqual(ErrorCode.NotFound, missing.info?.name);
    Assert.areEqual(Resources.formatContentReadFailed(MethodName.MessageCutRead, "$.\"payload\".\"other\"", ErrorCode.NotFound,
      Resources.formatCutNotFound("reply", 0, "$.\"payload\".\"other\"")), log.lines.join(" | "));
  }

  @TestMethod
  public async dispatchesASignInAndItsCancel(): Promise<void> {
    await using host = await CoreHost.createAsync(false, true);
    const provider = await host.createProviderAsync();
    const params = new ProviderIdParams(provider.id).toJson();

    const signedIn = Provider.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProviderSignIn, params));
    host.adapter.holdSignInUntilAbort = true;
    const signing = RequestDispatcherTests.succeed(host, MethodName.ProviderSignIn, params);
    await host.until("the second sign-in", () => host.adapter.signedInProviders.length === 2, new BoundingWork("the sign-in request", signing));
    const cancelled = await RequestDispatcherTests.succeed(host, MethodName.ProviderSignInCancel, params);

    Assert.areEqual(AuthStatus.LoggedIn, signedIn.authStatus);
    Assert.isNull(cancelled);
    Assert.areEqual(provider.id, Provider.fromJson(await signing).id);
    Assert.areEqual(2, host.adapter.signedInProviders.length);
  }

  @TestMethod
  public async dispatchesASignOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const adapter = new FakeProviderAdapter("leaving", false, false, null, null, true);
    host.registry.register(adapter);
    const provider = await host.createProviderAsync("leaving");
    adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);

    const signedOut = Provider.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProviderSignOut, new ProviderIdParams(provider.id).toJson()));

    Assert.areEqual(AuthStatus.LoggedOut, signedOut.authStatus);
    Assert.areEqual(provider.id, adapter.signedOutProviders[0]?.id);
  }

  @TestMethod
  public async dispatchesAProfileSearchForTheGivenKindsAndRefusesBlankOnes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = join(host.directory.path, "home", ".found");
    const adapter = new FakeProviderAdapter("found", false, false, folder);
    adapter.profileSearch = new ProfileSearch([folder], ["settings.json"]);
    host.registry.register(adapter);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "settings.json"), "{}");

    const found = ProviderProfileDiscovery.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProviderProfileDiscover,
      new ProviderProfileDiscoverParams(["found"]).toJson()));
    const blank = await host.dispatcher.dispatch(new Request("bad", MethodName.ProviderProfileDiscover, { kinds: [" "] }));

    Assert.areEqual(`found ${folder} true`, found.profiles.map(t => `${t.kind} ${t.profileDir} ${t.usual}`).join());
    Assert.isTrue(blank.hasErrors);
  }

  @TestMethod
  public async dispatchesTheRunningSignIns(): Promise<void> {
    await using host = await CoreHost.createAsync(false, true);
    const provider = await host.createProviderAsync();
    const params = new ProviderIdParams(provider.id).toJson();
    host.adapter.holdSignInUntilAbort = true;

    const signing = RequestDispatcherTests.succeed(host, MethodName.ProviderSignIn, params);
    await host.until("the sign-in", () => host.adapter.signedInProviders.length === 1, new BoundingWork("the sign-in request", signing));
    const running = ProviderSignIns.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProviderSignInList, null));
    await RequestDispatcherTests.succeed(host, MethodName.ProviderSignInCancel, params);
    await signing;
    const ended = ProviderSignIns.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProviderSignInList, null));

    Assert.areEqual(provider.id, running.providerIds.join(","));
    Assert.areEqual(0, ended.providerIds.length);
  }

  @TestMethod
  public async dispatchesTheModelListsThatWait(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const secret = Promise.withResolvers<void>();
    host.adapter.listModelsSecret = secret.promise;

    const before = await RequestDispatcherTests.succeed(host, MethodName.ModelListWaitList, null);
    const reading = host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", provider.id));
    await host.until("the wait for the secret", () => host.timer.pending === 1, new BoundingWork("the model list", reading));
    host.timer.advance(Resources.secretWaitDelay);
    await host.until("the event of the wait", () => host.listener.count(EventName.ModelListWaitsChanged) === 1);
    const during = await RequestDispatcherTests.succeed(host, MethodName.ModelListWaitList, null);
    secret.resolve();
    await reading;

    Assert.areEqual("[]", JSON.stringify(before));
    Assert.areEqual(JSON.stringify([new ModelListSource(provider.id, null).toJson()]), JSON.stringify(during));
  }

  @TestMethod
  public async readsNoPageOfMessagesWhenItsRequestIsCancelled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const request = new Request("r", MethodName.MessagePage, new MessagePageParams(chat.id, null, null, 5).toJson());
    const controller = new AbortController();

    const read = await host.dispatcher.dispatch(request, controller.signal);
    controller.abort();
    const refused = await host.dispatcher.dispatch(request, controller.signal);

    Assert.areEqual("false true", `${String(read.hasErrors)} ${String(refused.hasErrors)}`);
  }

  @TestMethod
  public async stopsASignInWhenItsRequestsSignalAborts(): Promise<void> {
    await using host = await CoreHost.createAsync(false, true);
    const provider = await host.createProviderAsync();
    host.adapter.holdSignInUntilAbort = true;
    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
    const controller = new AbortController();

    const signing = host.dispatcher.dispatch(new Request("r", MethodName.ProviderSignIn, new ProviderIdParams(provider.id).toJson()), controller.signal);
    await host.until("the sign-in", () => host.adapter.signedInProviders.length === 1, new BoundingWork("the sign-in request", signing));
    controller.abort();
    const response = await signing;
    await host.until("the check", () => host.listener.count(EventName.ProviderUpdated) === 1);

    Assert.isFalse(response.hasErrors);
    Assert.areEqual(AuthStatus.Unknown, Provider.fromJson(response.payload).authStatus);
    Assert.areEqual(1, host.adapter.checkedProviders.length);
  }

  @TestMethod
  public async updatesAProviderAndInvalidatesTheState(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();

    const updated = Provider.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProviderUpdate,
      new ProviderUpdateParams(provider.id, "Personal", provider.profileDir).toJson()));

    Assert.areEqual("Personal", updated.label);
    Assert.areEqual(1, host.listener.count(EventName.StateInvalidated));
    Assert.areEqual(1, host.listener.count(EventName.ProviderUpdated));
  }

  @TestMethod
  public async savesAnOrderOfAccountsListsItAndUsesOneOfThemAndInvalidatesTheState(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.reportLimits();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const none = await RequestDispatcherTests.succeed(host, MethodName.AccountOrderList, null);

    const saved = AccountOrder.fromJson(await RequestDispatcherTests.succeed(host, MethodName.AccountOrderSet,
      new AccountOrder("fake", true, [spare.id, work.id]).toJson()));
    const used = AccountOrder.fromJson(await RequestDispatcherTests.succeed(host, MethodName.AccountOrderUse, new ProviderIdParams(work.id).toJson()));

    Assert.areEqual("[]", JSON.stringify(none));
    Assert.areEqual([spare.id, work.id].join(), [saved.inUse, used.inUse].join());
    Assert.areEqual(JSON.stringify([used.toJson()]), JSON.stringify(await RequestDispatcherTests.succeed(host, MethodName.AccountOrderList, null)));
    Assert.areEqual(2, host.listener.count(EventName.StateInvalidated));
  }

  @TestMethod
  public async disablesAProviderAndInvalidatesTheState(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();

    const disabled = Provider.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProviderSetEnabled,
      new ProviderEnabledParams(provider.id, false).toJson()));

    Assert.isFalse(disabled.enabled);
    const stored = await host.providers.findAsync(provider.id);
    Assert.isNotNull(stored);
    Assert.isFalse(stored.enabled);
    Assert.areEqual(1, host.listener.count(EventName.StateInvalidated));
    Assert.areEqual(1, host.listener.count(EventName.ProviderUpdated));
  }

  @TestMethod
  public async cancelsAndDecidesThroughTheCatalog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Wait", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    const [reply] = sent.replies;
    Assert.isDefined(reply);

    const cancelled = await host.dispatcher.dispatch(new Request("r1", MethodName.MessageCancel, new MessageIdParams(reply.id).toJson()));
    const decided = await host.dispatcher.dispatch(new Request("r2", MethodName.ApprovalDecide, new ApprovalDecideParams("nope", "accept").toJson()));
    const approved = await host.dispatcher.dispatch(new Request("r3", MethodName.MessageApprovePlan, new MessageIdParams(reply.id).toJson()));

    Assert.isFalse(cancelled.hasErrors);
    Assert.areEqual("Cancelled", Message.fromJson(cancelled.payload).status);
    Assert.isTrue(decided.hasErrors);
    Assert.areEqual(ErrorCode.NotFound, decided.info?.name);
    Assert.areEqual(ErrorCode.Conflict, approved.info?.name);
  }

  @TestMethod
  public async approvesAPlanFirstReplysPlanThroughTheCatalog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Plan, "Tidy", new ReplyPlan([], null, "# Tidy").toJson(), "plan-text")];
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Tidy", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    host.adapter.extraDetails = [];
    const [reply] = sent.replies;
    Assert.isDefined(reply);

    const followed = MessageSendResult.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageApprovePlan, new MessageIdParams(reply.id).toJson()));
    await host.engine.waitForIdle();
    const stored = await host.messages.findAsync(reply.id);

    Assert.areEqual(1, followed.replies.length);
    Assert.isNotNull(stored);
    Assert.isTrue(ReplyPlan.ofDetails(stored.details)?.approved === true);
  }

  @TestMethod
  public async clearsAChatsFinishedPlansPublishingTheClearOnceAndMarksTheirSummaries(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const plan = new MessageDetail(0, DetailKind.Plan, "plan", { steps: [], explanation: null, text: "# Done" }, "t");
    await host.messages.insertAsync(new Message("reply-1", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Completed, [plan],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t2"));

    const cleared = PlansClearedPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.PlanClearFinished, new ChatIdParams(chat.id).toJson()));
    const again = PlansClearedPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.PlanClearFinished, new ChatIdParams(chat.id).toJson()));
    const summary = ReplySummary.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageSummary, new MessageIdParams("reply-1").toJson()));
    const missing = await host.dispatcher.dispatch(new Request("r", MethodName.PlanClearFinished, new ChatIdParams("missing").toJson()));

    Assert.areEqual(`${chat.id}:reply-1`, `${cleared.chatId}:${cleared.messageIds.join(",")}`);
    Assert.areEqual(0, again.messageIds.length);
    Assert.areEqual(JSON.stringify([cleared.toJson()]), JSON.stringify(host.listener.events.filter(t => t.name === EventName.PlansCleared).map(t => t.payload)));
    Assert.isTrue(summary.planCleared);
    Assert.areEqual(0, ReplyPage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessagePlanPage,
      new MessagePageParams(chat.id, null, null, 10).toJson())).replies.length);
    Assert.areEqual(ErrorCode.NotFound, missing.info?.name);
  }

  @TestMethod
  public async listsAndStopsAReplysBackgroundTasksAfterTheReplyEndsAndForgetsThemWithTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.afterDetails = () => RequestDispatcherTests.listenerOf(host).onTaskStartedAsync(new TaskStart("item-1", "npm run dev", () =>
      RequestDispatcherTests.listenerOf(host).onTaskEndedAsync(new TaskEnd("item-1", BackgroundTaskStatus.Stopped, 143))));
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Start the server", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const reply = sent.replies[0];
    Assert.isDefined(reply);
    RequestDispatcherTests.listenerOf(host).onTaskOutput("item-1", "ready on 5173\n");
    await host.until("the task output event", () => host.listener.count(EventName.BackgroundTaskOutput) === 1);

    const page = BackgroundTaskPage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.BackgroundTaskList,
      new BackgroundTaskListParams(chat.id, null, 10).toJson()));
    const listed = page.tasks;
    const task = listed[0];
    Assert.isDefined(task);
    const read = BackgroundTask.fromJson(await RequestDispatcherTests.succeed(host, MethodName.BackgroundTaskRead,
      new BackgroundTaskIdParams(task.id).toJson()));
    const stopped = BackgroundTask.fromJson(await RequestDispatcherTests.succeed(host, MethodName.BackgroundTaskStop,
      new BackgroundTaskIdParams(task.id).toJson()));
    const missing = await host.dispatcher.dispatch(new Request("r", MethodName.BackgroundTaskStop, new BackgroundTaskIdParams("missing").toJson()));
    const replyStatus = (await host.messages.findAsync(reply.id))?.status;
    const cleared = BackgroundTasksClearedPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.BackgroundTaskClearFinished,
      new BackgroundTaskClearParams(chat.id, String(stopped.endedAt)).toJson()));
    const afterClear = BackgroundTaskPage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.BackgroundTaskList,
      new BackgroundTaskListParams(chat.id, null, 10).toJson()));
    await RequestDispatcherTests.succeed(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());
    const afterDelete = BackgroundTaskPage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.BackgroundTaskList,
      new BackgroundTaskListParams(chat.id, null, 10).toJson()));

    Assert.areEqual("Completed", replyStatus);
    Assert.areEqual("1:false:0", [listed.length, page.hasLater, page.count].join(":"));
    Assert.areEqual(reply.id, task.messageId);
    Assert.areEqual("fake", task.kind);
    Assert.areEqual(BackgroundTaskStatus.Running, task.status);
    Assert.isNull(task.output);
    Assert.areEqual("ready on 5173\n", read.output);
    Assert.areEqual(BackgroundTaskStatus.Stopped, stopped.status);
    Assert.areEqual(143, stopped.exitCode);
    Assert.areEqual(ErrorCode.NotFound, missing.info?.name);
    Assert.areEqual(`${chat.id}:1`, [cleared.chatId, cleared.count].join(":"));
    Assert.areEqual("0:0:0:0", [afterClear.tasks.length, afterClear.count, afterDelete.tasks.length, afterDelete.count].join(":"));
  }

  @TestMethod
  public async listsAndCancelsAChatsRemindersAndTellsTheWindowsWhenTheirTeammateLeaves(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice set two reminders", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    const session = (await host.messages.findAsync(reply.id))?.provenance?.nativeSessionId;
    const due = host.timer.now() + 3_600_000;
    await RequestDispatcherTests.listenerOf(host).onRemindersAsync?.(new ReminderReport(session ?? "none", 0, host.timer.now(),
      [new TurnReminder("late", "0 7 * * *", false, "Write the summary", true, due + 60_000), new TurnReminder("soon", "0 * * * *", true, "Check the runs", true, due)]));
    const texts = (payload: ChatRemindersPayload): string => payload.reminders.map(t => t.text).join(",");
    const told = (): string => host.listener.events.filter(t => t.name === EventName.RemindersChanged).map(t => texts(ChatRemindersPayload.fromJson(t.payload))).at(-1) ?? "none";

    const listed = ChatRemindersPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ReminderList, new ChatIdParams(chat.id).toJson()));
    const [first] = listed.reminders;
    Assert.isDefined(first);
    const left = ChatRemindersPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ReminderCancel,
      new ReminderCancelParams(chat.id, first.id).toJson()));
    const afterCancel = told();
    await RequestDispatcherTests.succeed(host, MethodName.ChatRemoveMember, new ChatMemberParams(chat.id, alice.id).toJson());

    Assert.areEqual("Check the runs,Write the summary", texts(listed));
    Assert.areEqual([chat.id, alice.id, new Date(due).toISOString(), true].join("|"), [listed.chatId, first.teammateId, first.dueAt, first.repeats].join("|"));
    Assert.areEqual("Write the summary|Write the summary|", [texts(left), afterCancel, told()].join("|"));
    await host.engine.shutdown();
  }

  @TestMethod
  public async listsAndCancelsARunningTeammatesOwnReminders(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    const texts: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment) ?? "none";
      await RequestDispatcherTests.listenerOf(host).onRemindersAsync?.(new ReminderReport("session-1", 0, host.timer.now(),
        ["Check the runs", "Write the summary"].map((t, index) => new TurnReminder(t, "0 * * * *", true, t, true, host.timer.now() + (index + 1) * 3_600_000))));
      const listed = ChatRemindersPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OwnReminderList, new OwnReminderListParams(token).toJson()));
      const left = ChatRemindersPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.OwnReminderCancel,
        new OwnReminderCancelParams(token, listed.reminders[0]?.id ?? "none").toJson()));
      texts.push(...[listed, left].map(t => t.reminders.map(u => u.text).join(",")));
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice tidy up", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("Check the runs,Write the summary|Write the summary", texts.join("|"));
    await host.engine.shutdown();
  }

  @TestMethod
  public async stopsAChatThroughTheCatalog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Wait", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));

    const stopped = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatCancel, new ChatIdParams(chat.id).toJson()));
    const idle = await host.dispatcher.dispatch(new Request("r2", MethodName.ChatCancel, new ChatIdParams(chat.id).toJson()));

    Assert.isFalse(stopped.hasErrors);
    Assert.areEqual("Cancelled", RequestDispatcherTests.objects(stopped.payload).map(t => Message.fromJson(t.toJson()).status).join(","));
    Assert.isTrue(idle.hasErrors);
    Assert.areEqual(ErrorCode.Conflict, idle.info?.name);
  }

  @TestMethod
  public async stopsTheRunningRepliesThroughTheCatalog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Wait", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    await host.adapter.requested(1);

    const stopped = await host.dispatcher.dispatch(new Request("r1", MethodName.RunningRepliesStop, new MessageIdsParams([reply.id]).toJson()));
    const idle = await host.dispatcher.dispatch(new Request("r2", MethodName.RunningRepliesStop, new MessageIdsParams([reply.id]).toJson()));

    Assert.areEqual(MessageStatus.Cancelled, RequestDispatcherTests.objects(stopped.payload).map(t => Message.fromJson(t.toJson()).status).join(","));
    Assert.isFalse(idle.hasErrors);
    Assert.areEqual(0, RequestDispatcherTests.objects(idle.payload).length);
  }

  @TestMethod
  public async keepsAChatsWaitingMessagesThroughTheCatalog(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();
    const providerId = (await host.providerOfAsync()).id;
    const send = (text: string): Promise<MessageSendParams> => host.askAsync(new MessageSendParams(chat.id, text, null, null),
      new RequestedSettings("fake", null, null), providerId);
    const running = await host.engine.sendAsync(await send("Wait"));
    await host.adapter.requested(1);

    const added = WaitingMessage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WaitingMessageAdd,
      new WaitingMessageAddParams(await send("Later"), MessageDelivery.Queue).toJson()));
    await RequestDispatcherTests.succeed(host, MethodName.WaitingMessageAdd, new WaitingMessageAddParams(await send("Never"), MessageDelivery.Queue).toJson());
    const listed = WaitingMessagesPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WaitingMessageList,
      new ChatIdParams(chat.id).toJson()));
    const after = WaitingMessagesPayload.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WaitingMessageList,
      new WaitingListParams(chat.id, added.id).toJson()));
    const edited = WaitingMessage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WaitingMessageEdit,
      new WaitingMessageEditParams(added.id, await send("Sooner")).toJson()));
    const never = listed.messages[1];
    Assert.isDefined(never);
    const removed = await RequestDispatcherTests.succeed(host, MethodName.WaitingMessageRemove, new WaitingMessageIdParams(never.id).toJson());
    const now = WaitingMessage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.WaitingMessageSendNow, new WaitingMessageIdParams(added.id).toJson()));
    await host.adapter.requested(2);
    await host.engine.shutdown();

    Assert.areEqual("Later,Never", listed.messages.map(t => t.message.text).join(","));
    Assert.areEqual("Never", after.messages.map(t => t.message.text).join(","));
    Assert.areEqual(`Sooner|true|${MessageDelivery.StopAndSend}`, [edited.message.text, Object.isNull(removed), now.delivery].join("|"));
    const runningReply = running.replies[0];
    Assert.isDefined(runningReply);
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(runningReply.id))?.status);
    Assert.isTrue(host.adapter.requests[1]?.prompt.includes("Sooner") === true, String(host.adapter.requests[1]?.prompt));
  }

  @TestMethod
  public async describesEveryKindOfFailure(): Promise<void> {
    await using host = await CoreHost.createAsync();

    const unknown = await host.dispatcher.dispatch(new Request("r1", "project/explode", null));
    const invalidJson = await host.dispatcher.dispatch(new Request("r2", MethodName.ProjectOpen, { rootPath: 42 }));
    const invalidArgument = await host.dispatcher.dispatch(new Request("r3", MethodName.MessageList, { chatId: "c", afterSequence: -5, kinds: [] }));
    const notFound = await host.dispatcher.dispatch(new Request("r4", MethodName.ProjectForget, new ProjectIdParams("nope").toJson()));
    host.adapter.listModelsFailure = new Error("boom");
    const internal = await host.dispatcher.dispatch(new Request("r5", MethodName.ProviderListModels, new ProviderListModelsParams("fake", null).toJson()));
    host.adapter.listModelsFailure = "plain text";
    const plain = await host.dispatcher.dispatch(new Request("r6", MethodName.ProviderListModels, new ProviderListModelsParams("fake", null).toJson()));

    Assert.areEqual(ErrorCode.UnknownMethod, unknown.info?.name);
    Assert.areEqual("project/explode", unknown.info?.arguments[0]);
    Assert.areEqual(ErrorCode.InvalidParams, invalidJson.info?.name);
    Assert.areEqual("$.rootPath", invalidJson.info?.arguments[0]);
    Assert.areEqual(ErrorCode.InvalidParams, invalidArgument.info?.name);
    Assert.areEqual("afterSequence", invalidArgument.info?.arguments[0]);
    Assert.areEqual(ErrorCode.NotFound, notFound.info?.name);
    Assert.areEqual(ErrorCode.Internal, internal.info?.name);
    Assert.areEqual("boom", internal.info?.message);
    Assert.areEqual("plain text", plain.info?.message);
    Assert.areEqual("r6", plain.id);
  }

  @TestMethod
  public describesFailuresForOtherDispatchers(): void {
    const service = RequestDispatcher.describe(new ServiceException(ErrorCode.Conflict, "Busy.", ["t1"]));
    const json = RequestDispatcher.describe(new JsonException("Not a string.", "$.data"));
    const named = RequestDispatcher.describe(new ArgumentException("Blank.", "terminalId"));
    const unnamed = RequestDispatcher.describe(new ArgumentException("Blank."));
    const other = RequestDispatcher.describe(new Error("Broken."));

    Assert.areEqual(ErrorCode.Conflict, service.name);
    Assert.areEqual("t1", service.arguments[0]);
    Assert.areEqual(ErrorCode.InvalidParams, json.name);
    Assert.areEqual("$.data", json.arguments[0]);
    Assert.areEqual(ErrorCode.InvalidParams, named.name);
    Assert.areEqual("terminalId", named.arguments[0]);
    Assert.areEqual(ErrorCode.InvalidParams, unnamed.name);
    Assert.areEqual(0, unnamed.arguments.length);
    Assert.areEqual(ErrorCode.Internal, other.name);
    Assert.areEqual("Broken.", other.message);
  }

  @TestMethod
  public async readsTheChatsMessageAndDraftAttachmentsAndNoOtherFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    const notes = new AttachmentInput("notes.txt", "text/plain", Buffer.from("hello").toString("base64"), null);
    const sendParams = await host.askAsync(new MessageSendParams(chat.id, "Hi", null, null, [notes]),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    const sent = MessageSendResult.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageSend, sendParams.toJson()));
    await host.engine.waitForIdle();
    const draftParams = new DraftSaveParams(chat.id, "Later", [new AttachmentInput("draft.png", "image/png", "AAEC", null)]);
    const draft = Draft.fromJson(await RequestDispatcherTests.succeed(host, MethodName.DraftSave, draftParams.toJson()));
    const prepared = MessageAttachment.fromJson(await RequestDispatcherTests.succeed(host, MethodName.AttachmentPrepare,
      new AttachmentInput("prepared.txt", "text/plain", "YQ==", null).toJson()));
    const sentAttachment = sent.sent.attachments[0];
    const draftAttachment = draft.attachments[0];
    Assert.isDefined(sentAttachment);
    Assert.isDefined(draftAttachment);
    const saved = sentAttachment.path;

    const message = await RequestDispatcherTests.succeed(host, MethodName.AttachmentRead, new AttachmentReadParams(chat.id, saved).toJson());
    const drafted = await RequestDispatcherTests.succeed(host, MethodName.AttachmentRead,
      new AttachmentReadParams(chat.id, draftAttachment.path).toJson());

    Assert.areEqual(JSON.stringify(new AttachmentContent("notes.txt", "text/plain", 5, "aGVsbG8=").toJson()), JSON.stringify(AttachmentContent.fromJson(message).toJson()));
    Assert.areEqual(JSON.stringify(new AttachmentContent("draft.png", "image/png", 3, "AAEC").toJson()), JSON.stringify(AttachmentContent.fromJson(drafted).toJson()));
    for (const params of [new AttachmentReadParams(chat.id, prepared.path), new AttachmentReadParams(other.id, saved),
      new AttachmentReadParams("missing", saved)]) {
      const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.AttachmentRead, params.toJson()));
      Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
    }
  }

  @TestMethod
  public async locatesTheChatsMessageAndDraftAttachmentsToShareWithoutTheirBytesAndNoOtherFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    const notes = new AttachmentInput("notes.txt", "text/plain", Buffer.from("hello").toString("base64"), null);
    const sendParams = await host.askAsync(new MessageSendParams(chat.id, "Hi", null, null, [notes]),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    const sent = MessageSendResult.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageSend, sendParams.toJson()));
    await host.engine.waitForIdle();
    const draftParams = new DraftSaveParams(chat.id, "Later", [new AttachmentInput("draft.png", "image/png", "AAEC", null)]);
    const draft = Draft.fromJson(await RequestDispatcherTests.succeed(host, MethodName.DraftSave, draftParams.toJson()));
    const prepared = MessageAttachment.fromJson(await RequestDispatcherTests.succeed(host, MethodName.AttachmentPrepare,
      new AttachmentInput("prepared.txt", "text/plain", "YQ==", null).toJson()));
    const sentAttachment = sent.sent.attachments[0];
    const draftAttachment = draft.attachments[0];
    Assert.isDefined(sentAttachment);
    Assert.isDefined(draftAttachment);
    const saved = sentAttachment.path;

    const message = await RequestDispatcherTests.succeed(host, MethodName.AttachmentShare, new AttachmentReadParams(chat.id, saved).toJson());
    const drafted = await RequestDispatcherTests.succeed(host, MethodName.AttachmentShare,
      new AttachmentReadParams(chat.id, draftAttachment.path).toJson());

    Assert.areEqual(JSON.stringify({ ...sentAttachment.toJson(), path: realpathSync(saved) }), JSON.stringify(message));
    Assert.areEqual(JSON.stringify({ ...draftAttachment.toJson(), path: realpathSync(draftAttachment.path) }), JSON.stringify(drafted));
    for (const params of [new AttachmentReadParams(chat.id, prepared.path), new AttachmentReadParams(other.id, saved),
      new AttachmentReadParams("missing", saved)]) {
      const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.AttachmentShare, params.toJson()));
      Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
    }
  }

  @TestMethod
  public async saysWhetherAChatsMessageAttachmentIsStillSavedAndRefusesAnyOtherFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    const inputs = ["notes.txt", "todo.txt", "plan.txt"].map(t => new AttachmentInput(t, "text/plain", Buffer.from("hello").toString("base64"), null));
    const sendParams = await host.askAsync(new MessageSendParams(chat.id, "Hi", null, null, inputs),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    const sent = MessageSendResult.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageSend, sendParams.toJson()));
    await host.engine.waitForIdle();
    const draftParams = new DraftSaveParams(chat.id, "Later", [new AttachmentInput("draft.txt", "text/plain", "YQ==", null)]);
    const draft = Draft.fromJson(await RequestDispatcherTests.succeed(host, MethodName.DraftSave, draftParams.toJson()));
    const [kept, moved, linked] = sent.sent.attachments.map(t => t.path);
    const drafted = draft.attachments.at(0)?.path;
    if (Object.isUndefined(kept) || Object.isUndefined(moved) || Object.isUndefined(linked) || Object.isUndefined(drafted))
      throw new Error("The message and the draft saved no attachments.");
    renameSync(moved, `${moved}.moved`);
    const outside = join(dirname(kept), "outside.txt");
    writeFileSync(outside, "not attached");
    rmSync(linked);
    const folder = `${outside}.folder`;
    mkdirSync(folder);
    symlinkSync(folder, linked, "junction");

    const answers: unknown[] = [];
    for (const path of [kept, moved, linked])
      answers.push(await RequestDispatcherTests.succeed(host, MethodName.AttachmentExists, new AttachmentReadParams(chat.id, path).toJson()));

    Assert.areEqual(JSON.stringify([true, false, false]), JSON.stringify(answers));
    for (const params of [new AttachmentReadParams(chat.id, outside), new AttachmentReadParams(chat.id, drafted),
      new AttachmentReadParams(other.id, kept), new AttachmentReadParams("missing", kept)]) {
      const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.AttachmentExists, params.toJson()));
      Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
    }
  }

  @TestMethod
  public async listsTheLinkedPathsThatAreFoldersAndLooksAtNoOtherPath(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const folder = join(project.rootPath, "icon-preview");
    const file = join(project.rootPath, "notes.md");
    const isPosix = process.platform !== "win32";
    const network = isPosix ? `/${folder}` : "//server/share/icon-preview";
    const control = `${folder}\u0007`;
    mkdirSync(folder, { recursive: true });
    if (isPosix)
      mkdirSync(control);
    writeFileSync(file, "notes");
    const paths = [file, folder, join(project.rootPath, "gone"), "icon-preview", network, control, project.rootPath];
    const before = host.folderStat.paths.length;

    const answer = await RequestDispatcherTests.succeed(host, MethodName.LinkedFolderList, new LinkedFolderListParams("chat", paths, true).toJson());

    Assert.areEqual(JSON.stringify({ paths: [folder, project.rootPath] }), JSON.stringify(answer));
    Assert.areEqual(JSON.stringify([file, folder, join(project.rootPath, "gone"), project.rootPath]), JSON.stringify(host.folderStat.paths.slice(before)));
    Assert.areEqual(JSON.stringify({ paths: [] }),
      JSON.stringify(await RequestDispatcherTests.succeed(host, MethodName.LinkedFolderList, new LinkedFolderListParams("chat", [], true).toJson())));
  }

  @TestMethod
  public async leavesOutALinkedFolderThatDoesntAnswerWithinTheDeadlineWhileOtherRequestsAreAnswered(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const share = join(project.rootPath, "share");
    const local = join(project.rootPath, "local");
    mkdirSync(share);
    mkdirSync(local);
    host.folderStat.hold(share);
    host.folderStat.hold(local);

    const listing = RequestDispatcherTests.succeed(host, MethodName.LinkedFolderList, new LinkedFolderListParams("chat", [share, local], true).toJson());
    const projects = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ProjectList, null));
    Assert.isTrue(host.folderStat.paths.includes(local));
    host.folderStat.release(local, true);
    await new Promise(resolve => setImmediate(resolve));
    host.timer.advance(1_000);

    Assert.areEqual(JSON.stringify({ paths: [local] }), JSON.stringify(await listing));
    Assert.areEqual(1, projects.length);
  }

  @TestMethod
  public async readsTwoOfFourLinksOnAStalledShareAndAnswersALaterListingWithoutAReadWhileProjectsAreChecked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const share = join(project.rootPath, "share");
    const local = join(project.rootPath, "local");
    const links = ["a", "b", "c", "d"].map(t => join(share, t));
    mkdirSync(local);
    for (const link of links) {
      mkdirSync(link, { recursive: true });
      host.folderStat.hold(link);
    }
    const before = host.folderStat.paths.length;

    const listing = RequestDispatcherTests.succeed(host, MethodName.LinkedFolderList, new LinkedFolderListParams("chat", links, true).toJson());
    const projects = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ProjectList, null));
    host.timer.advance(1_000);
    const first = await listing;
    const later = await RequestDispatcherTests.succeed(host, MethodName.LinkedFolderList, new LinkedFolderListParams("chat", [local], true).toJson());
    const read = host.folderStat.paths.slice(before);

    Assert.areEqual(JSON.stringify([{ paths: [] }, { paths: [] }]), JSON.stringify([first, later]));
    Assert.areEqual(links.slice(0, Resources.maximumLinkedFolderChecks).join(), read.filter(t => t.startsWith(share)).join());
    Assert.areEqual(JSON.stringify([project.rootPath]), JSON.stringify(read.filter(t => !t.startsWith(share))));
    Assert.areEqual(1, projects.length);
  }

  @TestMethod
  public async looksOnlyInTheChatsFolderWithoutFollowingALinkWhenAReplyIsShownAndAnywhereWhenThePersonClicks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const inside = join(project.rootPath, "inside");
    const outside = join(dirname(project.rootPath), "outside");
    const link = join(project.rootPath, "link");
    const behind = join(link, "behind");
    mkdirSync(inside);
    mkdirSync(join(outside, "behind"), { recursive: true });
    symlinkSync(outside, link, "junction");
    const paths = [inside, outside, link, behind];
    const before = host.folderStat.paths.length;

    const shown = await RequestDispatcherTests.succeed(host, MethodName.LinkedFolderList, new LinkedFolderListParams(chat.id, paths, false).toJson());
    const read = host.folderStat.paths.slice(before);
    const clicked = await RequestDispatcherTests.succeed(host, MethodName.LinkedFolderList, new LinkedFolderListParams(chat.id, paths, true).toJson());
    const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.LinkedFolderList, new LinkedFolderListParams("gone", paths, false).toJson()));

    Assert.areEqual(JSON.stringify([{ paths: [inside] }, [], { paths }]), JSON.stringify([shown, read, clicked]));
    Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
  }

  @TestMethod
  public async readsTheHeadOfAFileInTheChatsFolderOrOneAddedToItAndNoOtherPath(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const added = join(dirname(project.rootPath), "added");
    const outside = join(dirname(project.rootPath), "outside");
    const notes = join(added, "notes.md");
    mkdirSync(join(project.rootPath, "documents"));
    mkdirSync(added);
    mkdirSync(outside);
    writeFileSync(join(project.rootPath, "documents", "ARCHITECTURE.md"), "# Architecture\n");
    writeFileSync(notes, "Notes\n");
    writeFileSync(join(outside, "secret.md"), "Secret\n");
    await RequestDispatcherTests.succeed(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, added).toJson());
    const network = process.platform === "win32" ? "//server/share/notes.md" : `/${notes}`;
    const refusedPaths = [join(outside, "secret.md"), "documents/ARCHITECTURE.md", network, `${notes}\u0007`];

    const main = LinkedFile.fromJson(await RequestDispatcherTests.succeed(host, MethodName.LinkedFileRead,
      new LinkedFileReadParams(chat.id, join(project.rootPath, "documents", "ARCHITECTURE.md")).toJson()));
    const extra = LinkedFile.fromJson(await RequestDispatcherTests.succeed(host, MethodName.LinkedFileRead, new LinkedFileReadParams(chat.id, notes).toJson()));
    const refused = await Promise.all([...refusedPaths.map(t => new LinkedFileReadParams(chat.id, t)), new LinkedFileReadParams("gone", notes)]
      .map(t => host.dispatcher.dispatch(new Request("r", MethodName.LinkedFileRead, t.toJson()))));

    Assert.areEqual(`${basename(project.rootPath)}/documents ARCHITECTURE.md # Architecture`, `${main.folder} ${main.name} ${main.lines}`);
    Assert.areEqual("added notes.md Notes", `${extra.folder} ${extra.name} ${extra.lines}`);
    Assert.areEqual(refused.map(() => ErrorCode.NotFound).join(), refused.map(t => t.info?.name).join());
  }

  @TestMethod
  public async readsARelativeLinkTheMainFolderLacksFromTheFirstExtraFolderThatHasIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const first = join(dirname(project.rootPath), "first");
    const second = join(dirname(project.rootPath), "second");
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);
    for (const folder of [first, second])
      mkdirSync(join(folder, "captures"), { recursive: true });
    writeFileSync(join(second, "captures", "search.png"), png);
    writeFileSync(join(first, "captures", "notes.md"), "First\n");
    writeFileSync(join(second, "captures", "notes.md"), "Second\n");
    for (const folder of [first, second])
      await RequestDispatcherTests.succeed(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, folder).toJson());
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "See ![search](captures/search.png) and [notes](captures/notes.md).", null, "t")], null, "t", null, "t"));
    const image = RequestDispatcherTests.found(new WrittenImageReader().markdownImagePathOf("captures/search.png", project.rootPath));

    const read = await RequestDispatcherTests.succeed(host, MethodName.WrittenImageRead, new WrittenImageReadParams(chat.id, "reply", image).toJson());
    const file = LinkedFile.fromJson(await RequestDispatcherTests.succeed(host, MethodName.LinkedFileRead,
      new LinkedFileReadParams(chat.id, join(project.rootPath, "captures", "notes.md")).toJson()));

    Assert.areEqual(JSON.stringify(new AttachmentContent("search.png", "image/png", png.length, png.toString("base64")).toJson()),
      JSON.stringify(AttachmentContent.fromJson(read).toJson()));
    Assert.areEqual(`first/captures notes.md First ${join(first, "captures", "notes.md")}`, `${file.folder} ${file.name} ${file.lines} ${file.path}`);
  }

  @TestMethod
  public async namesEveryPathTriedForARelativeLinkNoneOfTheChatsFoldersHas(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const added = join(dirname(project.rootPath), "added");
    mkdirSync(added);
    await RequestDispatcherTests.succeed(host, MethodName.ChatFolderAdd, new ChatFolderAttachParams(chat.id, added).toJson());
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "See ![search](captures/search.png).", null, "t")], null, "t", null, "t"));
    const image = RequestDispatcherTests.found(new WrittenImageReader().markdownImagePathOf("captures/search.png", project.rootPath));
    const file = join(project.rootPath, "captures", "notes.md");

    const missingImage = await host.dispatcher.dispatch(new Request("r1", MethodName.WrittenImageRead,
      new WrittenImageReadParams(chat.id, "reply", image).toJson()));
    const missingFile = await host.dispatcher.dispatch(new Request("r2", MethodName.LinkedFileRead, new LinkedFileReadParams(chat.id, file).toJson()));

    Assert.areEqual(`${ErrorCode.NotFound} No image file is at "${image}" or "${join(added, "captures", "search.png")}".`,
      `${missingImage.info?.name} ${missingImage.info?.message}`);
    Assert.areEqual(`${ErrorCode.NotFound} No file in the chat's folders can be read at "${file}" or "${join(added, "captures", "notes.md")}".`,
      `${missingFile.info?.name} ${missingFile.info?.message}`);
  }

  @TestMethod
  public async checksAtMostFortyDistinctLinkedPathsOfAListing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const folders = Array.from({ length: Resources.maximumLinkedFolderPaths + 5 }, (_, index) => join(project.rootPath, `folder-${index}`));
    for (const folder of folders)
      mkdirSync(folder);
    const checked = folders.slice(0, Resources.maximumLinkedFolderPaths);
    const before = host.folderStat.paths.length;

    const listed = await RequestDispatcherTests.succeed(host, MethodName.LinkedFolderList,
      new LinkedFolderListParams("chat", [...folders.slice(0, 1), ...folders], true).toJson());

    Assert.areEqual(JSON.stringify({ paths: checked }), JSON.stringify(listed));
    Assert.areEqual(checked.join(), host.folderStat.paths.slice(before).join());
  }

  @TestMethod
  public async readsAnImageAReplyWroteInItsProjectAndNoOtherFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    mkdirSync(join(project.rootPath, "out"), { recursive: true });
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);
    const chart = join(project.rootPath, "out", "chart.png");
    const unnamed = join(project.rootPath, "out", "unnamed.png");
    writeFileSync(chart, png);
    writeFileSync(unnamed, png);
    const detail = new MessageDetail(0, DetailKind.FileChange, "Wrote the chart", { changes: [{ path: chart, kind: "add" }] }, "t");
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [detail], null, "t", null, "t"));
    await host.messages.insertAsync(new Message("elsewhere", other.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [detail], null, "t", null, "t"));

    const read = await RequestDispatcherTests.succeed(host, MethodName.WrittenImageRead, new WrittenImageReadParams(chat.id, "reply", chart).toJson());

    Assert.areEqual(JSON.stringify(new AttachmentContent("chart.png", "image/png", png.length, png.toString("base64")).toJson()),
      JSON.stringify(AttachmentContent.fromJson(read).toJson()));
    for (const params of [new WrittenImageReadParams(chat.id, "reply", unnamed), new WrittenImageReadParams(chat.id, "elsewhere", chart),
      new WrittenImageReadParams(chat.id, "missing", chart), new WrittenImageReadParams("missing", "reply", chart)]) {
      const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.WrittenImageRead, params.toJson()));
      Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
    }
    await host.context.database.connection.executeAsync(new SqlQuery("PRAGMA foreign_keys = OFF"));
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM projects WHERE id = ?", [project.id]));
    const orphaned = await host.dispatcher.dispatch(new Request("r2", MethodName.WrittenImageRead,
      new WrittenImageReadParams(chat.id, "reply", chart).toJson()));
    Assert.areEqual(ErrorCode.NotFound, orphaned.info?.name);
  }

  @TestMethod
  public async readsAnImageAReplysMarkdownDrawsFromItsProjectAndNoOtherFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    mkdirSync(join(project.rootPath, "out"), { recursive: true });
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);
    for (const name of ["drawn.png", "other.png"])
      writeFileSync(join(project.rootPath, "out", name), png);
    writeFileSync(join(project.rootPath, "out", "fake.png"), "not an image");
    const text = "Drew ![chart](./out/drawn.png), ![gone](out/missing.png) and ![fake](out/fake.png).";
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, "t")], null, "t", null, "t"));
    const reader = new WrittenImageReader();

    const read = await RequestDispatcherTests.succeed(host, MethodName.WrittenImageRead,
      new WrittenImageReadParams(chat.id, "reply", RequestDispatcherTests.found(reader.markdownImagePathOf("./out/drawn.png", project.rootPath))).toJson());

    Assert.areEqual(JSON.stringify(new AttachmentContent("drawn.png", "image/png", png.length, png.toString("base64")).toJson()),
      JSON.stringify(AttachmentContent.fromJson(read).toJson()));
    for (const path of [join(project.rootPath, "out", "other.png"), RequestDispatcherTests.found(reader.markdownImagePathOf("out/missing.png", project.rootPath)),
      RequestDispatcherTests.found(reader.markdownImagePathOf("out/fake.png", project.rootPath))]) {
      const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.WrittenImageRead, new WrittenImageReadParams(chat.id, "reply", path).toJson()));
      Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
    }
  }

  @TestMethod
  public async readsAnImageAReplysMarkdownLinksToInItsProjectAndNoOtherFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    mkdirSync(join(project.rootPath, "out"), { recursive: true });
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);
    for (const name of ["linked.png", "other.png"])
      writeFileSync(join(project.rootPath, "out", name), png);
    writeFileSync(join(project.rootPath, "out", "notes.md"), "notes");
    const text = "See [the chart](out/linked.png), [notes](out/notes.md) and `[code](out/other.png)`.";
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, "t")], null, "t", null, "t"));
    const reader = new WrittenImageReader();

    const read = await RequestDispatcherTests.succeed(host, MethodName.WrittenImageRead,
      new WrittenImageReadParams(chat.id, "reply", RequestDispatcherTests.found(reader.linkedPathOf("out/linked.png", project.rootPath))).toJson());

    Assert.areEqual(JSON.stringify(new AttachmentContent("linked.png", "image/png", png.length, png.toString("base64")).toJson()),
      JSON.stringify(AttachmentContent.fromJson(read).toJson()));
    for (const path of [RequestDispatcherTests.found(reader.linkedPathOf("out/other.png", project.rootPath)), RequestDispatcherTests.found(reader.linkedPathOf("out/notes.md", project.rootPath))]) {
      const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.WrittenImageRead, new WrittenImageReadParams(chat.id, "reply", path).toJson()));
      Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
    }
  }

  @TestMethod
  public async readsTheCopyOfAGeneratedImageTeamRunStoredOrTheFileItSavedInItsProjectAndNoOther(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const elsewhere = await host.openProjectAsync("beta");
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);
    const images = join(host.directory.path, "images");
    for (const folder of [project.rootPath, elsewhere.rootPath, images])
      mkdirSync(folder, { recursive: true });
    const stored = join(images, "reply-0.png");
    const saved = join(project.rootPath, "gen.png");
    const outside = join(elsewhere.rootPath, "gen.png");
    for (const file of [stored, saved, outside])
      writeFileSync(file, png);
    const generated = (sequence: number, savedPath: string, storedPath: string | null): MessageDetail => new MessageDetail(sequence, DetailKind.Note,
      `Generated image (completed): ${savedPath}`, { itemType: "imageGeneration", status: "completed", savedPath, storedPath, imageData: null, mediaType: "image/png" }, "t");
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [generated(0, "C:\\Users\\me\\.codex\\generated_images\\sun.png", stored), generated(1, saved, null), generated(2, outside, outside)], null, "t", null, "t"));

    const reads = await Promise.all([stored, saved].map(t => RequestDispatcherTests.succeed(host, MethodName.WrittenImageRead,
      new WrittenImageReadParams(chat.id, "reply", t).toJson())));
    const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.WrittenImageRead,
      new WrittenImageReadParams(chat.id, "reply", outside).toJson()));

    Assert.areEqual(JSON.stringify(["reply-0.png", "gen.png"].map(t => new AttachmentContent(t, "image/png", png.length, png.toString("base64")).toJson())),
      JSON.stringify(reads.map(t => AttachmentContent.fromJson(t).toJson())));
    Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
  }

  @TestMethod
  public async sharesAWrittenImageAsACheckedCopyOrTheStoredCopyOfAGeneratedOneAndRefusesAnSvgOrAnotherFile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);
    const images = join(host.directory.path, "images");
    for (const folder of [project.rootPath, images])
      mkdirSync(folder, { recursive: true });
    const stored = join(images, "reply-0.png");
    const chart = join(project.rootPath, "chart.png");
    const drawing = join(project.rootPath, "drawing.svg");
    writeFileSync(stored, png);
    writeFileSync(chart, png);
    writeFileSync(drawing, "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 2 1\"/>");
    const changes = new MessageDetail(0, DetailKind.FileChange, "Wrote", { changes: [{ path: chart, kind: "add" }, { path: drawing, kind: "add" }] }, "t");
    const generated = new MessageDetail(1, DetailKind.Note, `Generated image (completed): ${stored}`, { itemType: "imageGeneration", status: "completed",
      savedPath: join(project.rootPath, "gone.png"), storedPath: stored, imageData: null, mediaType: "image/png" }, "t");
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [changes, generated], null, "t", null, "t"));

    const [copied, kept] = await Promise.all([chart, stored].map(async t => MessageAttachment.fromJson(await RequestDispatcherTests.succeed(host,
      MethodName.WrittenImageShare, new WrittenImageReadParams(chat.id, "reply", t).toJson()))));
    const refused = await Promise.all([drawing, join(project.rootPath, "other.png")].map(t => host.dispatcher.dispatch(new Request("r1",
      MethodName.WrittenImageShare, new WrittenImageReadParams(chat.id, "reply", t).toJson()))));

    Assert.isDefined(copied);
    Assert.isDefined(kept);
    Assert.areEqual(`chart.png:image/png:${png.length}`, `${copied.name}:${copied.mediaType}:${copied.size}`);
    Assert.areEqual(join(host.directory.path, "shared-images"), dirname(copied.path));
    Assert.areEqual(png.toString("hex"), readFileSync(copied.path).toString("hex"));
    Assert.areEqual(realpathSync.native(stored), kept.path);
    Assert.areEqual("NotFound,NotFound", refused.map(t => t.info?.name).join(","));
  }

  @TestMethod
  public async savesReadsAndDiscardsDraftsAndKnowsNoneWithoutTheService(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const file = new AttachmentInput("notes.txt", "text/plain", "YQ==", null);

    const saved = Draft.fromJson(await RequestDispatcherTests.succeed(host, MethodName.DraftSave,
      new DraftSaveParams(chat.id, "Hi", [file], 0, new DraftWriteId("main", "save-1")).toJson()));
    const read = DraftState.fromJson(await RequestDispatcherTests.succeed(host, MethodName.DraftRead, new DraftReadParams(chat.id, "main").toJson()));
    const discarded = await RequestDispatcherTests.succeed(host, MethodName.DraftDiscard,
      new DraftDiscardParams(chat.id, saved.revision, new DraftWriteId("main", "discard-1")).toJson());
    const empty = await RequestDispatcherTests.succeed(host, MethodName.DraftRead, new DraftReadParams(chat.id, "main").toJson());
    const unknown = await host.dispatcher.dispatch(new Request("r1", MethodName.DraftRead, new DraftReadParams("missing", "main").toJson()));
    const without = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, host.engine, host.teammates, host.events);
    const unsupported = await without.dispatch(new Request("r2", MethodName.DraftSave, new DraftSaveParams(chat.id, "Hi").toJson()));

    Assert.areEqual(JSON.stringify(saved.toJson()), JSON.stringify(read.draft?.toJson()));
    Assert.areEqual("save-1", read.lastWrite?.id);
    Assert.areEqual(1, saved.attachments.length);
    Assert.areEqual(JSON.stringify({ revision: 2, draft: null, lastWrite: { id: "discard-1", revision: 2, attachments: [] } }), JSON.stringify(discarded));
    Assert.areEqual(JSON.stringify(discarded), JSON.stringify(empty));
    Assert.areEqual(ErrorCode.NotFound, unknown.info?.name);
    Assert.areEqual(ErrorCode.UnknownMethod, unsupported.info?.name);
    Assert.areEqual(MethodName.DraftSave, unsupported.info?.arguments[0]);
  }

  @TestMethod
  public async savesAndListsAChatsRunOutputsOutsideTheChangeFeedAndRefusesAMessageOfAnotherChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Hello", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const replyMessage = (await host.messages.listAsync(new MessageListParams(chat.id, null)))[1];
    Assert.isDefined(replyMessage);
    const reply = replyMessage.id;
    const output = new RunOutput(chat.id, reply, "body", 0, { lines: [], cutLines: 3 });
    const changes = (await host.context.database.changeFeed.readAfterAsync(0)).length;

    const saved = await RequestDispatcherTests.succeed(host, MethodName.RunOutputSave, output.toJson());
    const listed = await RequestDispatcherTests.succeed(host, MethodName.RunOutputList, new ChatIdParams(chat.id).toJson());
    const elsewhere = await host.dispatcher.dispatch(new Request("r", MethodName.RunOutputSave,
      new RunOutput(other.id, reply, "body", 0, {}).toJson()));

    Assert.isNull(saved);
    Assert.areEqual(JSON.stringify([output.toJson()]), JSON.stringify(listed));
    Assert.areEqual(changes, (await host.context.database.changeFeed.readAfterAsync(0)).length);
    Assert.areEqual(`${ErrorCode.NotFound} ${reply}`, RequestDispatcherTests.outcome(elsewhere).split(" ").slice(0, 2).join(" "));
  }

  @TestMethod
  public async savesAndListsReadingPositionsOutsideTheChangeFeedAndKnowsNoneWithoutTheService(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const changes = (await host.context.database.changeFeed.readAfterAsync(0)).length;
    const save = (params: ReadingPositionSaveParams): Promise<unknown> => RequestDispatcherTests.succeed(host, MethodName.ReadingPositionSave, params.toJson());
    const list = async (): Promise<string> => JSON.stringify(await RequestDispatcherTests.succeed(host, MethodName.ReadingPositionList, null));

    Assert.isNull(await save(new ReadingPositionSaveParams([new ChatPosition(first.id, "m1", 0, 12), new ChatPosition(second.id, "m4", 3, -8)])));
    Assert.areEqual(JSON.stringify([new ChatPosition(first.id, "m1", 0, 12), new ChatPosition(second.id, "m4", 3, -8)]
      .sort((a, b) => a.chatId < b.chatId ? -1 : 1).map(t => t.toJson())), await list());
    await save(new ReadingPositionSaveParams([new ChatPosition(first.id, "m2", 1, 0), new ChatPosition("missing", "m1", 0, 0)], [second.id]));
    Assert.areEqual(JSON.stringify([new ChatPosition(first.id, "m2", 1, 0).toJson()]), await list());
    Assert.areEqual(changes, (await host.context.database.changeFeed.readAfterAsync(0)).length);

    const without = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, host.engine, host.teammates, host.events);
    const unsupported = await without.dispatch(new Request("r1", MethodName.ReadingPositionList, null));
    Assert.areEqual(ErrorCode.UnknownMethod, unsupported.info?.name);
    Assert.areEqual(MethodName.ReadingPositionList, unsupported.info?.arguments[0]);
  }

  @TestMethod
  public async publishesTheDeletionOfAChatAndOfEachChatItsProjectTakesWithIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [first, second, third] = [await host.createChatAsync(project), await host.createChatAsync(project), await host.createChatAsync(project)];
    await host.createChatAsync(await host.openProjectAsync("beta"));

    await RequestDispatcherTests.succeed(host, MethodName.ChatDelete, new ChatIdParams(first.id).toJson());
    const refused = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatDelete, new ChatIdParams(first.id).toJson()));
    await RequestDispatcherTests.succeed(host, MethodName.ProjectForget, new ProjectIdParams(project.id).toJson());

    const deleted = host.listener.events.filter(t => t.name === EventName.ChatDeleted).map(t => ChatIdParams.fromJson(t.payload).chatId);
    Assert.isTrue(refused.hasErrors);
    Assert.areEqual(first.id, deleted[0]);
    Assert.areEqual([second.id, third.id].sort().join(","), deleted.slice(1).sort().join(","));
    Assert.areEqual([EventName.ChatDeleted, EventName.StateInvalidated, EventName.ChatDeleted, EventName.ChatDeleted, EventName.StateInvalidated].join(","),
      host.listener.names().filter(t => t === EventName.ChatDeleted || t === EventName.StateInvalidated).join(","));
  }

  @TestMethod
  public async hasTheEngineForgetADeletedChatAndEachChatOfAForgottenProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const engine = RecordingEngine.of(host);
    const dispatcher = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, engine, host.teammates, host.events);
    const project = await host.openProjectAsync();
    const deleted = await host.createChatAsync(project);
    const kept = [await host.createChatAsync(project), await host.createChatAsync(project)];

    const deletion = await dispatcher.dispatch(new Request("r1", MethodName.ChatDelete, new ChatIdParams(deleted.id).toJson()));
    const forgetting = await dispatcher.dispatch(new Request("r2", MethodName.ProjectForget, new ProjectIdParams(project.id).toJson()));

    Assert.isFalse(deletion.hasErrors);
    Assert.isFalse(forgetting.hasErrors);
    Assert.areEqual(JSON.stringify([deleted.id, kept.map(t => t.id).sort().join(",")]), JSON.stringify(engine.forgotten));
  }

  @TestMethod
  public async finishesTheCleanupAfterADeletedChatWhenTheEnginesForgetFailsAndLogsTheFailure(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const engine = RecordingEngine.of(host);
    const log = new RecordingLog();
    const dispatcher = RequestDispatcherTests.cleaningDispatcher(host, engine, log);
    const chat = await host.createChatAsync();
    host.rememberedGrants.grants = [new RememberedAppGrant("g1", "com.example.notes", Resources.formatToolScope(chat.id, null),
      new Date("2026-10-29T10:00:00.000Z"))];
    engine.forgetFailure = new Error("forget failed");

    const deletion = await dispatcher.dispatch(new Request("r1", MethodName.ChatDelete, new ChatIdParams(chat.id).toJson()));

    Assert.isFalse(deletion.hasErrors);
    Assert.isNull(await host.chats.findAsync(chat.id));
    Assert.areEqual(0, host.rememberedGrants.grants.length);
    Assert.areEqual(chat.id, engine.released.join(","));
    Assert.areEqual(1, host.listener.count(EventName.ChatDeleted));
    Assert.areEqual(Resources.formatDeleteCleanupFailed("Error"), log.lines.join(" | "));
  }

  @TestMethod
  public async finishesTheCleanupAfterADeletedChatWhenTheTasksForgetFailsAndLogsTheFailure(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const engine = RecordingEngine.of(host);
    const log = new RecordingLog();
    const dispatcher = RequestDispatcherTests.cleaningDispatcher(host, engine, log);
    const chat = await host.createChatAsync();
    host.rememberedGrants.grants = [new RememberedAppGrant("g1", "com.example.notes", Resources.formatToolScope(chat.id, null),
      new Date("2026-10-29T10:00:00.000Z"))];
    host.tasks.forget = (): void => {
      throw new RangeError("tasks failed");
    };

    const deletion = await dispatcher.dispatch(new Request("r1", MethodName.ChatDelete, new ChatIdParams(chat.id).toJson()));

    Assert.isFalse(deletion.hasErrors);
    Assert.areEqual(chat.id, engine.forgotten.join(","));
    Assert.areEqual(0, host.rememberedGrants.grants.length);
    Assert.areEqual(chat.id, engine.released.join(","));
    Assert.areEqual(1, host.listener.count(EventName.ChatDeleted));
    Assert.areEqual(Resources.formatDeleteCleanupFailed("RangeError"), log.lines.join(" | "));
  }

  @TestMethod
  public async answersADeletedChatAsDoneWhenItsFolderIsNotReleasedAndNoLogIsGiven(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const engine = RecordingEngine.of(host);
    const dispatcher = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, engine, host.teammates, host.events);
    const chat = await host.createChatAsync();
    engine.releaseFailure = new Error("release failed");

    const deletion = await dispatcher.dispatch(new Request("r1", MethodName.ChatDelete, new ChatIdParams(chat.id).toJson()));

    Assert.isFalse(deletion.hasErrors);
    Assert.areEqual(chat.id, engine.released.join(","));
    Assert.areEqual(1, host.listener.count(EventName.ChatDeleted));
  }

  @TestMethod
  public async hasTheEngineTellTheProvidersOnlyWhenAChatsPlanFirstTurnsOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const engine = RecordingEngine.of(host);
    const dispatcher = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, engine, host.teammates, host.events);
    const chat = await host.createChatAsync();

    const on = await dispatcher.dispatch(new Request("r1", MethodName.ChatSetPlanFirst, new ChatPlanFirstParams(chat.id, true).toJson()));
    const off = await dispatcher.dispatch(new Request("r2", MethodName.ChatSetPlanFirst, new ChatPlanFirstParams(chat.id, false).toJson()));

    Assert.isFalse(on.hasErrors || off.hasErrors);
    Assert.areEqual(JSON.stringify([chat.id]), JSON.stringify(engine.planning));
    const stored = await host.chats.findAsync(chat.id);
    Assert.isNotNull(stored);
    Assert.isFalse(stored.planFirst);
  }

  @TestMethod
  public async restrictsEveryChatAfterEachRequestThatMayChangeAModeEvenOneThatFailsButAfterNoOtherRequest(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const engine = RecordingEngine.of(host);
    const dispatcher = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, engine, host.teammates, host.events);
    const changes = [MethodName.TeammateUpdate, MethodName.TeammateDelete, MethodName.ChatRemoveMember, MethodName.ChatSetMemberMode, MethodName.ChatSetMemberSettings, MethodName.ChatSetPlanFirst, MethodName.ChatResponderSet];

    for (const method of changes) {
      const before = engine.restricted.length;
      const response = await dispatcher.dispatch(new Request(method, method, {}));
      Assert.isTrue(response.hasErrors);
      Assert.areEqual(JSON.stringify([null]), JSON.stringify(engine.restricted.slice(before)));
    }
    await dispatcher.dispatch(new Request("list", MethodName.ChatList, {}));
    await dispatcher.dispatch(new Request("create", MethodName.ChatCreate, {}));

    Assert.areEqual(changes.length, engine.restricted.length);
  }

  @TestMethod
  public async readsTheDataFolderItWasGivenAndKnowsNoneWithoutIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = new DataFolder("/data/modules/teamrun", "/data/modules/teamrun/teamrun.sqlite", "/home/ada");
    const given = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, host.engine, host.teammates, host.events, null, folder);

    const read = await given.dispatch(new Request("r1", MethodName.DataFolderRead, null));
    const unsupported = await host.dispatcher.dispatch(new Request("r2", MethodName.DataFolderRead, null));

    Assert.areEqual(JSON.stringify(folder.toJson()), JSON.stringify(DataFolder.fromJson(read.payload).toJson()));
    Assert.areEqual(ErrorCode.UnknownMethod, unsupported.info?.name);
    Assert.areEqual(MethodName.DataFolderRead, unsupported.info?.arguments[0]);
  }

  @TestMethod
  public async listsAndReadsPlanUse(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const params = new PlanUsageParams("fake", null).toJson();
    host.adapter.readPlanUsage = () => Promise.resolve(new PlanReading([new PlanWindow(PlanWindowName.Weekly, 3, null)]));

    const empty = await RequestDispatcherTests.succeed(host, MethodName.PlanUsageList, null);
    const read = PlanUsage.fromJson(await RequestDispatcherTests.succeed(host, MethodName.PlanUsageRead, params));
    const listed = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.PlanUsageList, null)).map(t => PlanUsage.fromJson(t.toJson()));
    host.adapter.readPlanUsage = () => Promise.resolve(null);
    const none = await RequestDispatcherTests.succeed(host, MethodName.PlanUsageRead, params);
    const provider = await host.createProviderAsync();
    host.adapter.useUsageResetAsync = () => Promise.resolve(UsageResetAnswer.Used);
    const used = await RequestDispatcherTests.succeed(host, MethodName.UsageResetUse, new UsageResetParams("fake", provider.id, null).toJson());
    const without = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, host.engine, host.teammates, host.events);
    const unsupported = await without.dispatch(new Request("r2", MethodName.PlanUsageList, null));

    Assert.areEqual("[]", JSON.stringify(empty));
    Assert.areEqual(JSON.stringify([read.toJson()]), JSON.stringify(listed.map(t => t.toJson())));
    Assert.areEqual(PlanWindowName.Weekly, read.windows[0]?.name);
    Assert.isNull(none);
    Assert.areEqual(UsageResetAnswer.Used, used);
    Assert.areEqual(ErrorCode.UnknownMethod, unsupported.info?.name);
  }

  @TestMethod
  public async keepsTheWindowsAndTheirAnswersAndKnowsNoneWithoutTheService(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const invalidated = host.listener.count(EventName.StateInvalidated);
    const ask = async (): Promise<PanelRequestedPayload> => {
      const requested = host.listener.next(EventName.PanelRequested);
      const opened = host.windows.requestAsync(PanelName.Providers, null, true, chat.id);
      const payload = PanelRequestedPayload.fromJson((await requested).payload);
      Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.PanelAnswered, new PanelAnsweredParams(payload.requestId, payload.windowId, PanelOutcome.Done).toJson()));
      Assert.areEqual(payload.windowId, await opened);
      return payload;
    };

    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.WindowFocused, new WindowFocusedParams("w1", chat.id, true, [chat.id]).toJson()));
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.WindowFocused, new WindowFocusedParams("w2", null, true, []).toJson()));
    const showing = await ask();
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.WindowClosed, new WindowIdParams("w1").toJson()));
    const remaining = await ask();
    const reload = host.listener.next(EventName.WindowReloadRequested);
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.WindowReload, new WindowIdParams("w2").toJson()));
    Assert.areEqual(JSON.stringify({ windowId: "w2" }), JSON.stringify((await reload).payload));
    const closed = await host.dispatcher.dispatch(new Request("r1", MethodName.WindowReload, new WindowIdParams("w1").toJson()));
    Assert.areEqual(JSON.stringify([ErrorCode.NotFound, ["w1"]]), JSON.stringify([closed.info?.name, closed.info?.arguments]));
    const without = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, host.engine, host.teammates, host.events);
    const unsupported = await without.dispatch(new Request("r1", MethodName.WindowFocused, new WindowFocusedParams("w1", null, true, []).toJson()));

    Assert.areEqual(JSON.stringify(["w1", "w2"]), JSON.stringify([showing.windowId, remaining.windowId]));
    Assert.areEqual(invalidated, host.listener.count(EventName.StateInvalidated));
    Assert.areEqual(ErrorCode.UnknownMethod, unsupported.info?.name);
    Assert.areEqual(MethodName.WindowFocused, unsupported.info?.arguments[0]);
  }

  @TestMethod
  public async listsEachTeammatesLastReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, (await host.createProviderAsync()).id, Harness.Provider, null, null));
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);

    const empty = await RequestDispatcherTests.succeed(host, MethodName.TeammateLastReplyList, null);
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Done.", null, "t")], provenance, "t", "t", "t2", [], ada.id, "Ada"));
    const listed = await RequestDispatcherTests.succeed(host, MethodName.TeammateLastReplyList, null);

    Assert.areEqual("[]", JSON.stringify(empty));
    Assert.areEqual(JSON.stringify([new TeammateLastReply(ada.id, chat.id, "reply", "Done.", "t2").toJson()]), JSON.stringify(listed));
  }

  @TestMethod
  public async listsATeammatesChatsWithItsOwnModeAndModelInEachTheLastUpdatedFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const [ada, bo] = [await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null)),
      await host.teammates.createAsync(new TeammateCreateParams("Bo", null, provider.id, Harness.Provider, null, null))];
    const [first, second, plain] = [await host.createChatAsync(), await host.createChatAsync(), await host.createChatAsync()];
    for (const chat of [first, second, plain])
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, ada.id));
    await host.chats.addMemberAsync(new ChatMemberParams(plain.id, bo.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(plain.id, bo.id, "plan"));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(first.id, ada.id, "plan"));
    await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(second.id, ada.id, new ChatMemberSettings("fake-large", "high")));
    const settled = Date.now();
    while (Date.now() <= settled)
      await Promise.resolve();
    await host.chats.renameAsync(new ChatRenameParams(first.id, "Fix login"));
    await host.context.database.connection.executeAsync(new SqlQuery(Resources.upsertPreference,
      [Resources.outsideChatsPreference, JSON.stringify({ [ada.id]: plain.id }), new Date().toISOString()]));

    const listed = await RequestDispatcherTests.succeed(host, MethodName.TeammateChatSettingsList, new TeammateIdParams(ada.id).toJson());
    const unknown = await RequestDispatcherTests.succeed(host, MethodName.TeammateChatSettingsList, new TeammateIdParams("nobody").toJson());

    Assert.areEqual(JSON.stringify([new TeammateChatSettings(first.id, "Fix login", "plan", null).toJson(),
      new TeammateChatSettings(plain.id, plain.title, null, null, true).toJson(),
      new TeammateChatSettings(second.id, second.title, null, new ChatMemberSettings("fake-large", "high")).toJson()]), JSON.stringify(listed));
    Assert.areEqual("[]", JSON.stringify(unknown));
  }

  @TestMethod
  public async listsTeammateUsage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, (await host.createProviderAsync()).id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, ada.id));
    const usage = new ReplyUsage(12, 3, null, null);
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false,
      null, null, usage);

    const empty = await RequestDispatcherTests.succeed(host, MethodName.TeammateUsageList, null);
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Completed, [], provenance, "t", "t", "t2",
      [], ada.id, "Ada"));
    const listed = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.TeammateUsageList, null))
      .map(t => TeammateUsage.fromJson(t.toJson()));

    Assert.areEqual("[]", JSON.stringify(empty));
    Assert.areEqual(JSON.stringify([new TeammateUsage(ada.id, chat.id, "reply", "t", "t2", usage).toJson()]),
      JSON.stringify(listed.map(t => t.toJson())));
  }

  @TestMethod
  public async readsATeammatesWorkAndRefusesParamsWithoutATeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Completed, [], provenance, "t", "t",
      "2026-11-20T09:00:00.000Z", [], "tm-ada", "Ada"));

    const work = TeammateWork.fromJson(await RequestDispatcherTests.succeed(host, MethodName.TeammateWorkRead, new TeammateIdParams("tm-ada").toJson()));
    const refused = await host.dispatcher.dispatch(new Request("r", MethodName.TeammateWorkRead, {}));

    Assert.areEqual(JSON.stringify(new TeammateWork("tm-ada", project.rootPath, [project.rootPath], []).toJson()), JSON.stringify(work.toJson()));
    Assert.areEqual(ErrorCode.InvalidParams, refused.info?.name);
  }

  @TestMethod
  public async readsTheShownChatsWrittenFoldersBeforeThoseThatWait(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chats = [await host.createChatAsync(project), await host.createChatAsync(project), await host.createChatAsync(project)];
    for (const [index, chat] of chats.entries())
      await host.messages.insertAsync(ToldReplies.reply(chat.id, index + 1, MessageStatus.Completed, [ToldReplies.changed]));
    await StoredFacts.forgetFoldersAsync(host.context.database.connection);
    const ended: number[] = [];

    await Promise.all(chats.map(async (chat, i) => {
      await RequestDispatcherTests.succeed(host, MethodName.ChatWrittenFolders, new ChatWrittenFoldersParams(chat.id, null, i === 2).toJson());
      ended.push(i);
    }));

    Assert.areEqual("2,0,1", ended.join());
  }

  @TestMethod
  public async listsTheFoldersAChatOrOneOfItsRepliesWroteInAndRefusesParamsWithoutAChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await host.messages.insertAsync(new Message("reply", chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.FileChange, "Changed files", { changes: [{ path: "src/app.ts", kind: "update", diff: null }] }, "t")], provenance, "t", "t",
      "2026-11-20T09:00:00.000Z", [], "tm-ada", "Ada"));

    const folders = ChatWrittenFolders.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatWrittenFolders, new ChatWrittenFoldersParams(chat.id, null).toJson()));
    const reply = ChatWrittenFolders.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatWrittenFolders, new ChatWrittenFoldersParams(chat.id, "reply").toJson()));
    const other = ChatWrittenFolders.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ChatWrittenFolders, new ChatWrittenFoldersParams(chat.id, "other").toJson()));
    const refused = await host.dispatcher.dispatch(new Request("r", MethodName.ChatWrittenFolders, {}));

    Assert.areEqual([join(project.rootPath, "src"), join(project.rootPath, "src"), String.empty].join(":"),
      [folders.folders.join("|"), reply.folders.join("|"), other.folders.join("|")].join(":"));
    Assert.areEqual(ErrorCode.InvalidParams, refused.info?.name);
  }

  @TestMethod
  public async listsThePullRequestsTeammatesOpenedInEveryChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const created = new CreatedPullRequest(chat.id, "github.com", "noldova-com/app", 7, "feature", "https://github.com/noldova-com/app/pull/7",
      "2026-12-11T08:00:00.000Z");
    await host.chats.recordPullRequestAsync(created, null);

    const listed = CreatedPullRequestList.fromJson(await RequestDispatcherTests.succeed(host, MethodName.CreatedPullRequestList, null));

    Assert.areEqual(JSON.stringify(new CreatedPullRequestList([created]).toJson()), JSON.stringify(listed.toJson()));
  }

  @TestMethod
  public async handsTheAddedAgentsMethodsToTheirServiceAndKnowsNoneWithoutIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const kind = new FakeProviderAdapter("droid").descriptor;
    const asked: string[] = [];
    const service: IAcpAgentsService = {
      listAsync: () => Promise.resolve(new AcpAgentListing([], [], "listed", null)),
      readIconAsync: params => Promise.resolve(`icon of ${params.id}`),
      addAsync: params => {
        asked.push(`add ${params.id}`);
        return Promise.resolve(kind);
      },
      addLocalAsync: params => {
        asked.push(`local ${params.name}`);
        return Promise.resolve(kind);
      },
      removeAsync: params => {
        asked.push(`remove ${params.id}`);
        return Promise.resolve();
      }
    };
    const dispatcher = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages, host.approvals, host.engine, host.teammates, host.events, host.drafts,
      null, host.tasks, host.planUsage, host.readingPositions, host.windows, host.sharedServers, host.computerUseGrants, service);
    const answer = async (method: MethodName, payload: unknown): Promise<unknown> => (await dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)))).payload;
    const id = new AcpAgentIdParams("droid").toJson();

    Assert.areEqual("listed", AcpAgentListing.fromJson(await answer(MethodName.AcpAgentList, null)).failure);
    Assert.areEqual("icon of droid", await answer(MethodName.AcpAgentIcon, id));
    Assert.areEqual("droid", ProviderKind.fromJson(await answer(MethodName.AcpAgentAdd, id)).id);
    Assert.areEqual("droid", ProviderKind.fromJson(await answer(MethodName.AcpLocalCommandAdd, new AcpLocalCommandAddParams("Mine", "node", [], []).toJson())).id);
    Assert.isNull(await answer(MethodName.AcpAgentRemove, id));
    Assert.areEqual("add droid,local Mine,remove droid", asked.join(","));

    for (const method of [MethodName.AcpAgentList, MethodName.AcpAgentIcon, MethodName.AcpAgentAdd, MethodName.AcpLocalCommandAdd, MethodName.AcpAgentRemove]) {
      const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(method === MethodName.AcpLocalCommandAdd ? new AcpLocalCommandAddParams("Mine", "node", [], []).toJson() : id)));

      Assert.areEqual(ErrorCode.UnknownMethod, response.info?.name, method);
      Assert.areEqual(method, response.info?.arguments[0], method);
    }
  }

  @TestMethod
  public async handsTheApiKeyMethodsToTheirServiceInvalidatesStateWhenProvidersChangeAndKnowsNoneWithoutIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync("fake", "Work");
    const key = new ApiKey("k1", ApiKeyVendor.Anthropic, "Work", "t", "t");
    const service = new RecordingApiKeysService(key, provider);
    const dispatcher = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages, host.approvals, host.engine,
      host.teammates, host.events, host.drafts, null, null, null, null, null, null, null, null, null, null, service);
    const payloads = new Map<MethodName, unknown>([[MethodName.ApiKeyList, null],
      [MethodName.ApiKeyCreate, new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Work", `teamrun.apiKey${"0".repeat(32)}`).toJson()],
      [MethodName.ApiKeyRename, new ApiKeyRenameParams("k1", "Home").toJson()], [MethodName.ApiKeyRemove, new ApiKeyIdParams("k1").toJson()],
      [MethodName.ProviderApiKeySet, new ProviderApiKeySetParams(provider.id, "k1").toJson()]]);

    const listed = await RecordingApiKeysService.answerAsync(dispatcher, MethodName.ApiKeyList, null);
    const created = await RecordingApiKeysService.answerAsync(dispatcher, MethodName.ApiKeyCreate, payloads.get(MethodName.ApiKeyCreate));
    const renamed = await RecordingApiKeysService.answerAsync(dispatcher, MethodName.ApiKeyRename, payloads.get(MethodName.ApiKeyRename));
    const invalidated = host.listener.names().filter(t => t === EventName.StateInvalidated).length;
    const removed = await RecordingApiKeysService.answerAsync(dispatcher, MethodName.ApiKeyRemove, payloads.get(MethodName.ApiKeyRemove));
    const set = await RecordingApiKeysService.answerAsync(dispatcher, MethodName.ProviderApiKeySet, payloads.get(MethodName.ProviderApiKeySet));

    Assert.areEqual(JSON.stringify([key.toJson()]), JSON.stringify(listed));
    Assert.areEqual("k1:k1", [ApiKey.fromJson(created).id, ApiKey.fromJson(renamed).id].join(":"));
    Assert.isNull(removed);
    Assert.areEqual("k1", Provider.fromJson(set).apiKeyId);
    Assert.areEqual(invalidated + 2, host.listener.names().filter(t => t === EventName.StateInvalidated).length);
    Assert.areEqual("create Work,rename Home,remove k1,set k1", service.asked.join(","));

    for (const [method, payload] of payloads) {
      const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));

      Assert.areEqual(ErrorCode.UnknownMethod, response.info?.name, method);
    }
  }

  @TestMethod
  public async handsTheInstructionMethodsToTheirServiceAndKnowsNoneWithoutIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const service = new InstructionsService(host.context, host.events);
    const dispatcher = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages, host.approvals, host.engine,
      host.teammates, host.events, host.drafts, null, null, null, null, null, null, null, null, null, null, null, service);
    const text = `${Resources.instructionDefaultOf(InstructionKey.Scratch)} Now.`;
    const payloads = new Map<MethodName, unknown>([[MethodName.InstructionList, null],
      [MethodName.InstructionEdit, new InstructionEditParams(InstructionKey.Scratch, text).toJson()],
      [MethodName.InstructionKeep, new InstructionKeyParams(InstructionKey.Scratch).toJson()],
      [MethodName.InstructionReset, new InstructionKeyParams(InstructionKey.Scratch).toJson()]]);

    const listed = await RecordingApiKeysService.answerAsync(dispatcher, MethodName.InstructionList, null);
    const known = (await service.listAsync()).map(t => t.toJson());
    const edited = await RecordingApiKeysService.answerAsync(dispatcher, MethodName.InstructionEdit, payloads.get(MethodName.InstructionEdit));
    const kept = await RecordingApiKeysService.answerAsync(dispatcher, MethodName.InstructionKeep, payloads.get(MethodName.InstructionKeep));
    const reset = await RecordingApiKeysService.answerAsync(dispatcher, MethodName.InstructionReset, payloads.get(MethodName.InstructionReset));

    Assert.areEqual(JSON.stringify(known), JSON.stringify(listed));
    Assert.areEqual(`${text}|${text}`, [Instruction.fromJson(edited).text, Instruction.fromJson(kept).text].join("|"));
    Assert.isNull(reset);
    Assert.areEqual(JSON.stringify(known), JSON.stringify((await service.listAsync()).map(t => t.toJson())));

    for (const [method, payload] of payloads) {
      const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));

      Assert.areEqual(ErrorCode.UnknownMethod, response.info?.name, method);
    }
  }

  @TestMethod
  public async asksAProvidersAdapterForItsTerminalSignInAndHasNoneWhenItCantSay(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const params = new ProviderIdParams(provider.id).toJson();

    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.ProviderSignInCommand, params));
    host.adapter.readSignInCommand = () => Promise.resolve(null);
    Assert.isNull(await RequestDispatcherTests.succeed(host, MethodName.ProviderSignInCommand, params));
    host.adapter.readSignInCommand = () => Promise.resolve(new ProviderSignInCommand("droid login", {}));
    Assert.areEqual("droid login", ProviderSignInCommand.fromJson(await RequestDispatcherTests.succeed(host, MethodName.ProviderSignInCommand, params)).command);
  }

  @TestMethod
  public async keepsTheSharedMcpServersAndTheirSwitchesAndKnowsNoneWithoutTheService(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const definition = (name: string): SharedMcpServerDefinition => new SharedMcpServerDefinition(name, SharedMcpTransport.Stdio, "npx", [], [], null, [], null);

    const created = SharedMcpServer.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SharedMcpServerCreate, definition("search").toJson()));
    const updated = SharedMcpServer.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SharedMcpServerUpdate,
      new SharedMcpServerUpdateParams(created.id, definition("web")).toJson()));
    const on = SharedMcpServer.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SharedMcpProviderSet,
      new SharedMcpProviderSetParams(created.id, provider.id, true).toJson()));
    const off = SharedMcpServer.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SharedMcpTeammateSet,
      new SharedMcpTeammateSetParams(created.id, alice.id, SharedMcpSetting.Off).toJson()));
    const listed = RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.SharedMcpServerList, null)).map(t => SharedMcpServerListing.fromJson(t.toJson()));
    const invalidations = host.listener.count(EventName.StateInvalidated);
    const deleted = await RequestDispatcherTests.succeed(host, MethodName.SharedMcpServerDelete, new SharedMcpServerIdParams(created.id).toJson());

    Assert.areEqual("web", updated.definition.name);
    Assert.areEqual(JSON.stringify([provider.id]), JSON.stringify(on.providerIds));
    Assert.areEqual(SharedMcpSetting.Off, off.settingOf(alice.id));
    Assert.areEqual(JSON.stringify(off.toJson()), JSON.stringify(listed[0]?.server.toJson()));
    Assert.isNull(deleted);
    Assert.areEqual(invalidations + 1, host.listener.count(EventName.StateInvalidated));
    Assert.areEqual(0, RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.SharedMcpServerList, null)).length);
    const without = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, host.engine, host.teammates, host.events);
    const unsupported = await without.dispatch(new Request("r1", MethodName.SharedMcpServerList, null));
    Assert.areEqual(ErrorCode.UnknownMethod, unsupported.info?.name);
    Assert.areEqual(MethodName.SharedMcpServerList, unsupported.info?.arguments[0]);
  }

  @TestMethod
  public async setsWhereASharedServersVariableTakesItsValueByReferenceAndInvalidatesTheState(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const created = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], ["GITHUB_TOKEN"], null, [], null));
    const reference = "teamrun.mcpSecret0123456789abcdef0123456789abcdef";
    const invalidations = host.listener.count(EventName.StateInvalidated);

    const saved = SharedMcpServer.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SharedMcpSecretSet,
      new SharedMcpSecretSetParams(created.id, "GITHUB_TOKEN", reference).toJson()));
    const environment = SharedMcpServer.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SharedMcpSecretSet,
      new SharedMcpSecretSetParams(created.id, "GITHUB_TOKEN", null).toJson()));

    Assert.areEqual(reference, saved.referenceOf("GITHUB_TOKEN"));
    Assert.isNull(environment.referenceOf("GITHUB_TOKEN"));
    Assert.areEqual(JSON.stringify([reference]), JSON.stringify(host.secrets.removed));
    Assert.areEqual(invalidations + 2, host.listener.count(EventName.StateInvalidated));
  }

  @TestMethod
  public async startsASharedServersSignInInvalidatingTheStateOnceForItsWaitAndSignsItOutInvalidatingIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const created = await host.sharedServers.createAsync(new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example.com/mcp", [], null,
      true));
    const invalidations = host.listener.count(EventName.StateInvalidated);

    const started = SharedMcpSignInStarted.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SharedMcpSignInStart,
      new SharedMcpServerIdParams(created.id).toJson()));
    const afterStart = host.listener.count(EventName.StateInvalidated);
    host.signIns.started[0]?.finished(SharedMcpAccess.granted("access-token-5b2e8d", null));
    const signedOut = SharedMcpServer.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SharedMcpSignOut, new SharedMcpServerIdParams(created.id).toJson()));

    Assert.areEqual("https://auth.example.com/authorize?state=1", started.url);
    Assert.areEqual(invalidations + 1, afterStart);
    Assert.isNull(signedOut.signIn);
    Assert.areEqual(invalidations + 3, host.listener.count(EventName.StateInvalidated));
  }

  @TestMethod
  public async listsAndRevokesComputerUseGrantsOnlyWhereTheAppGivesTheService(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync(), "Release notes");
    host.rememberedGrants.grants = [new RememberedAppGrant("g1", "com.example.notes", Resources.formatToolScope(chat.id, null), new Date("2026-10-29T10:00:00.000Z"))];
    host.appDescriptions.looks = new Map([["com.example.notes", new AppLook("Notes", "iVBORw0KGgo=")]]);
    const controller = new AbortController();

    const answer = await host.dispatcher.dispatch(new Request("r0", MethodName.ComputerUseGrantList, null), controller.signal);
    const listed = RequestDispatcherTests.objects(answer.payload).map(t => ComputerUseGrant.fromJson(t.toJson()));
    const revoked = await RequestDispatcherTests.succeed(host, MethodName.ComputerUseGrantRevoke, new ComputerUseGrantIdParams("g1").toJson());
    const again = await host.dispatcher.dispatch(new Request("r1", MethodName.ComputerUseGrantRevoke, new ComputerUseGrantIdParams("g1").toJson()));
    const without = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages,
      host.approvals, host.engine, host.teammates, host.events);
    const unsupported = await without.dispatch(new Request("r2", MethodName.ComputerUseGrantList, null));

    Assert.areEqual(JSON.stringify([["g1", "Release notes", "com.example.notes", "Notes", "iVBORw0KGgo="]]),
      JSON.stringify(listed.map(t => [t.id, t.chatTitle, t.app, t.appName, t.appIcon])));
    const describing = host.appDescriptions.signals[0];
    Assert.isDefined(describing);
    Assert.isFalse(describing.aborted);
    Assert.isNull(revoked);
    Assert.areEqual(0, host.rememberedGrants.grants.length);
    Assert.areEqual(JSON.stringify([ErrorCode.NotFound, ["g1"]]), JSON.stringify([again.info?.name, again.info?.arguments]));
    Assert.areEqual(JSON.stringify([ErrorCode.UnknownMethod, MethodName.ComputerUseGrantList]), JSON.stringify([unsupported.info?.name, unsupported.info?.arguments[0]]));
    controller.abort();
    Assert.isTrue(describing.aborted);
  }

  @TestMethod
  public async revokesTheComputerUseGrantsOfADeletedChatAndOfEachChatItsProjectTakesWithIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [first, second] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const kept = await host.createChatAsync(await host.openProjectAsync("beta"));
    const date = new Date("2026-10-29T10:00:00.000Z");
    host.rememberedGrants.grants = [first, second, kept].map((t, i) =>
      new RememberedAppGrant(`g${i + 1}`, "com.example.notes", Resources.formatToolScope(t.id, null), date));

    await RequestDispatcherTests.succeed(host, MethodName.ChatDelete, new ChatIdParams(first.id).toJson());
    const afterDelete = host.rememberedGrants.grants.map(t => t.id).join(",");
    await RequestDispatcherTests.succeed(host, MethodName.ProjectForget, new ProjectIdParams(project.id).toJson());

    Assert.areEqual("g2,g3", afterDelete);
    Assert.areEqual("g3", host.rememberedGrants.grants.map(t => t.id).join(","));
  }

  @TestMethod
  public async answersARevokeOnlyOnceItIsSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const save = Promise.withResolvers<void>();
    const steps: string[] = [];
    host.rememberedGrants.grants = [new RememberedAppGrant("g1", "com.example.notes", Resources.formatToolScope("c1", null),
      new Date("2026-10-29T10:00:00.000Z"))];
    host.rememberedGrants.saveAsync = () => save.promise;

    const revoking = host.dispatcher.dispatch(new Request("r1", MethodName.ComputerUseGrantRevoke, new ComputerUseGrantIdParams("g1").toJson())).then(t => {
      steps.push("answered");
      return t;
    });
    await host.until("the revoke", () => host.rememberedGrants.revoked.length === 1);
    await new Promise(resolve => setImmediate(resolve));
    steps.push("saved");
    save.resolve();
    const answer = await revoking;

    Assert.areEqual("saved,answered", steps.join(","));
    Assert.isFalse(answer.hasErrors);
  }

  @TestMethod
  public async tellsOfADeletedChatAndReleasesItsFolderWhileItsRevokedGrantsAreSavedAndAnswersOnceTheyAre(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const engine = RecordingEngine.of(host);
    const log = new RecordingLog();
    const dispatcher = RequestDispatcherTests.cleaningDispatcher(host, engine, log);
    const chat = await host.createChatAsync();
    const save = Promise.withResolvers<void>();
    const steps: string[] = [];
    host.rememberedGrants.grants = [new RememberedAppGrant("g1", "com.example.notes", Resources.formatToolScope(chat.id, null),
      new Date("2026-10-29T10:00:00.000Z"))];
    host.rememberedGrants.saveAsync = () => save.promise;

    const deleting = dispatcher.dispatch(new Request("r1", MethodName.ChatDelete, new ChatIdParams(chat.id).toJson())).then(t => {
      steps.push("answered");
      return t;
    });
    await host.until("the revoke", () => host.rememberedGrants.revoked.length === 1);
    await new Promise(resolve => setImmediate(resolve));
    const whileSaving = [host.rememberedGrants.grants.length, host.listener.count(EventName.ChatDeleted), engine.released.length];
    steps.push("saved");
    save.resolve();
    const deletion = await deleting;

    Assert.areEqual("0,1,1", whileSaving.join(","));
    Assert.areEqual("saved,answered", steps.join(","));
    Assert.isFalse(deletion.hasErrors);
    Assert.areEqual("", log.lines.join(" | "));
  }

  @TestMethod
  public async deletesAChatAndLogsTheFailureWhenTheWaitForItsRevokedGrantsFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const engine = RecordingEngine.of(host);
    const log = new RecordingLog();
    const dispatcher = RequestDispatcherTests.cleaningDispatcher(host, engine, log);
    const chat = await host.createChatAsync();
    host.rememberedGrants.grants = [new RememberedAppGrant("g1", "com.example.notes", Resources.formatToolScope(chat.id, null),
      new Date("2026-10-29T10:00:00.000Z"))];
    host.rememberedGrants.saveAsync = () => Promise.reject(new RangeError("The wait failed."));

    const deletion = await dispatcher.dispatch(new Request("r1", MethodName.ChatDelete, new ChatIdParams(chat.id).toJson()));

    Assert.isFalse(deletion.hasErrors);
    Assert.isNull(await host.chats.findAsync(chat.id));
    Assert.areEqual(0, host.rememberedGrants.grants.length);
    Assert.areEqual(1, host.listener.count(EventName.ChatDeleted));
    Assert.areEqual(chat.id, engine.released.join(","));
    Assert.areEqual(Resources.formatDeleteCleanupFailed("RangeError"), log.lines.join(" | "));
  }

  @TestMethod
  public async stopsTheRunningTasksOfATeammateRemovedFromAChatThroughItsProviderAndLeavesItsOtherChatsAndOtherTeammates(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, other, ada, stopped } = await RequestDispatcherTests.teamWithTasks(host);

    await RequestDispatcherTests.succeed(host, MethodName.ChatRemoveMember, new ChatMemberParams(chat.id, ada.id).toJson());

    Assert.areEqual(JSON.stringify(["task-1"]), JSON.stringify(stopped));
    Assert.areEqual(JSON.stringify([["run task-2", "Running"], ["run task-1", "Stopped"]]), JSON.stringify(await RequestDispatcherTests.tasksOfAsync(host, chat.id)));
    Assert.areEqual(JSON.stringify([["run task-3", "Running"]]), JSON.stringify(await RequestDispatcherTests.tasksOfAsync(host, other.id)));
  }

  @TestMethod
  public async stopsADeletedTeammatesRunningTasksInEveryChatThroughItsProviderAndLeavesOtherTeammates(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, other, ada, stopped } = await RequestDispatcherTests.teamWithTasks(host);

    await RequestDispatcherTests.succeed(host, MethodName.TeammateDelete, new TeammateIdParams(ada.id).toJson());

    Assert.areEqual(JSON.stringify(["task-1", "task-3"]), JSON.stringify(stopped));
    Assert.areEqual(JSON.stringify([["run task-2", "Running"], ["run task-1", "Stopped"]]), JSON.stringify(await RequestDispatcherTests.tasksOfAsync(host, chat.id)));
    Assert.areEqual(JSON.stringify([["run task-3", "Stopped"]]), JSON.stringify(await RequestDispatcherTests.tasksOfAsync(host, other.id)));
  }

  @TestMethod
  public async stopsAtOnceATaskAReplyReportsAfterItsTeammateWasRemovedFromTheChatOrDeletedEvenWhenTheStopIsRefusedAndKeepsOtherTeammates(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, other, ada, stopped, listeners } = await RequestDispatcherTests.teamWithTasks(host);
    const lateAsync = (listener: ITurnListener, id: string, refused: boolean = false): Promise<void> => listener.onTaskStartedAsync(new TaskStart(id, `run ${id}`, () => {
      stopped.push(id);
      return refused ? Promise.reject(new Error("No such task.")) : Promise.resolve();
    }));

    await RequestDispatcherTests.succeed(host, MethodName.ChatRemoveMember, new ChatMemberParams(chat.id, ada.id).toJson());
    const adaInChat = listeners[0];
    const bobInChat = listeners[1];
    const adaInOther = listeners[2];
    Assert.isDefined(adaInChat);
    Assert.isDefined(bobInChat);
    Assert.isDefined(adaInOther);
    await lateAsync(adaInChat, "late-1");
    await RequestDispatcherTests.succeed(host, MethodName.TeammateDelete, new TeammateIdParams(ada.id).toJson());
    await lateAsync(adaInOther, "late-2", true);
    await lateAsync(bobInChat, "bob-late");

    Assert.areEqual(JSON.stringify(["task-1", "late-1", "task-3", "late-2"]), JSON.stringify(stopped));
    Assert.areEqual(JSON.stringify([["run bob-late", "Running"], ["run task-2", "Running"], ["run task-1", "Stopped"]]),
      JSON.stringify(await RequestDispatcherTests.tasksOfAsync(host, chat.id)));
    Assert.areEqual(JSON.stringify([["run task-3", "Stopped"]]), JSON.stringify(await RequestDispatcherTests.tasksOfAsync(host, other.id)));
  }

  @TestMethod
  @TestData(false, 1)
  @TestData(true, 2)
  public async stopsAHelperThatStartsAfterAStopAndItsTeammatesRemovalOnceAndAgainOnlyWhenTheStopIsRefused(refuses: boolean, asked: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, ada, listeners } = await RequestDispatcherTests.teamWithTasks(host);
    const [listener] = listeners;
    const reply = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.teammateId === ada.id);
    Assert.isDefined(listener);
    Assert.isDefined(reply);
    const stops: string[] = [];

    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await RequestDispatcherTests.succeed(host, MethodName.ChatRemoveMember, new ChatMemberParams(chat.id, ada.id).toJson());
    await listener.onTaskStartedAsync(new TaskStart("helper", "Explore", () => {
      stops.push("helper");
      ChangeSignal.notify();
      return refuses && stops.length === 1 ? Promise.reject(new RangeError("still busy")) : Promise.resolve();
    }, "helper"));
    await host.until("the helper's stops", () => stops.length >= asked);
    await host.engine.waitForIdle();

    Assert.areEqual(asked, stops.length);
  }

  @TestMethod
  public async routesTheSubAgentMethodsToTheEngineWhichRefusesATokenOfNoRunningTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const requests = [new MethodCall(MethodName.SubAgentStart, new SubAgentStartParams("gone", "helper", "Check", "Run the tests.").toJson()),
      new MethodCall(MethodName.SubAgentWait, new SubAgentWaitParams("gone", [], 0).toJson()), new MethodCall(MethodName.SubAgentStop, new SubAgentStopParams("gone", "s1").toJson())];

    const refused = await Promise.all(requests.map(t => host.dispatcher.dispatch(new Request("r", t.method, t.payload))));

    Assert.areEqual(JSON.stringify([ErrorCode.Unauthorized, ErrorCode.Unauthorized, ErrorCode.Unauthorized]), JSON.stringify(refused.map(t => t.info?.name)));
  }

  @TestMethod
  public async startsWaitsForAndStopsAHelperOfARunningTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const rows: SubAgent[] = [];
    const waits: SubAgentWaitResult[] = [];
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return signal.aborted ? undefined : new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
      const started = SubAgent.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SubAgentStart,
        new SubAgentStartParams(token, "helper", "Check", "Run the tests.").toJson()));
      Assert.isNotNull(started.toolUseId);
      waits.push(SubAgentWaitResult.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SubAgentWait, new SubAgentWaitParams(token, [], 0).toJson())));
      rows.push(started, SubAgent.fromJson(await RequestDispatcherTests.succeed(host, MethodName.SubAgentStop,
        new SubAgentStopParams(token, started.toolUseId).toJson())));
      return undefined;
    };

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Check", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([SubAgentStatus.Running, SubAgentStatus.Stopped]), JSON.stringify(rows.map(t => t.status)));
    Assert.areEqual(JSON.stringify([[[], [rows.at(0)?.toolUseId]]]), JSON.stringify(waits.map(t => [t.ended, t.running])));
  }

  private static async titleAsync(host: CoreHost, chatId: string): Promise<string> {
    const chat = await host.chats.findAsync(chatId);
    Assert.isNotNull(chat);
    return chat.title;
  }

  private static async kindsOfAsync(host: CoreHost, params: JsonObject | null = new ProviderKindListParams(false).toJson()): Promise<string> {
    return RequestDispatcherTests.objects(await RequestDispatcherTests.succeed(host, MethodName.ProviderKindList, params))
      .map(t => ProviderKind.fromJson(t.toJson())).map(t => `${t.id}:${t.displayName}`).join(",");
  }

  private static async teamWithTasks(host: CoreHost): Promise<TaskTeam> {
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const seats = [new ChatSeat(chat, ada), new ChatSeat(chat, bob), new ChatSeat(other, ada)];
    for (const seat of seats)
      await host.chats.addMemberAsync(new ChatMemberParams(seat.chat.id, seat.teammate.id));
    const stopped: string[] = [];
    const listeners: ITurnListener[] = [];
    let count = 0;
    host.adapter.afterDetails = async () => {
      const listener = RequestDispatcherTests.listenerOf(host);
      listeners.push(listener);
      const id = `task-${String(++count)}`;
      await listener.onTaskStartedAsync(new TaskStart(id, `run ${id}`, async () => {
        stopped.push(id);
        await listener.onTaskEndedAsync(new TaskEnd(id, BackgroundTaskStatus.Stopped, 143));
      }));
    };
    for (const seat of seats) {
      await host.engine.sendAsync(new MessageSendParams(seat.chat.id, "Start the server", null, null, [], [], seat.teammate.id));
      await host.engine.waitForIdle();
    }
    return new TaskTeam(chat, other, ada, stopped, listeners);
  }

  private static found(path: string | null): string {
    Assert.isNotNull(path);
    return path;
  }

  private static listenerOf(host: CoreHost): ITurnListener {
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    return listener;
  }

  private static async tasksOfAsync(host: CoreHost, chatId: string): Promise<string[][]> {
    return (await host.tasks.listAsync(new ChatIdParams(chatId))).map(t => [t.command, t.status]);
  }

  private static async placeOfAsync(host: CoreHost, chatId: string): Promise<string> {
    const chat = await host.chats.findAsync(chatId);
    Assert.isNotNull(chat);
    return Object.isNull(chat.place) ? RequestDispatcherTests.unplaced : JSON.stringify(chat.place.toJson());
  }

  private static organizations(value: unknown): readonly Organization[] {
    return JsonReader.fromValue({ organizations: value }).readObjectArray("organizations").map(t => Organization.fromJson(t.toJson(), t.path));
  }

  private static cleaningDispatcher(host: CoreHost, engine: RecordingEngine, log: RecordingLog): RequestDispatcher {
    return new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages, host.approvals, engine, host.teammates,
      host.events, null, null, host.tasks, null, null, null, null, host.computerUseGrants, null, null, log);
  }

  private static async detailsPageOf(host: CoreHost, beforeSequence: number | null): Promise<string> {
    const params = new MessageDetailsPageParams("reply", beforeSequence);
    const message = Message.fromJson(await RequestDispatcherTests.succeed(host, MethodName.MessageDetailsPage, params.toJson()));
    return `${message.id} ${String(message.hasEarlierDetails)} [${message.details.map(t => t.sequence).join(",")}]`;
  }

  private static async succeed(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response: Response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }

  private static async createOutcomeAsync(host: CoreHost, params: TeammateCreateParams): Promise<string> {
    return RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateCreate, JsonReader.toJsonValue(params.toJson()))));
  }

  private static async updateOutcomeAsync(host: CoreHost, params: TeammateUpdateParams): Promise<string> {
    return RequestDispatcherTests.outcome(await host.dispatcher.dispatch(new Request("r", MethodName.TeammateUpdate, JsonReader.toJsonValue(params.toJson()))));
  }

  private static outcome(response: Response): string {
    return response.hasErrors ? [response.info?.name, response.info?.arguments[0], response.info?.message].join(" ") : "ok";
  }

  private static objects(value: unknown): readonly JsonReader[] {
    return JsonReader.fromValue({ items: value }).readObjectArray("items");
  }
}
