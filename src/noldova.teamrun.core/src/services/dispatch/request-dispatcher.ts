/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, JsonReader, type JsonValue } from "@noldova/context.json";
import { ServiceException, ServiceResponseInfo } from "@noldova/teamrun.services";
import {
  AccountOrder,
  AutomationAgreeParams,
  AutomationHoldParams,
  AutomationIdParams,
  AutomationSaveParams,
  AutomationSwitchParams,
  AttachmentInput,
  AttachmentReadParams,
  WrittenImageReadParams,
  ChatMemberParams,
  ChatDeleteParams,
  ChatArchiveParams,
  ChatListArchivedParams,
  ChatFindParams,
  ChatWrittenFoldersParams,
  ChatFolderAttachParams,
  ChatMemberModeParams,
  ChatMemberSettings,
  ChatMemberSettingsParams,
  ChatPlanFirstParams,
  TeammateCreateParams,
  TeammateUpdateParams,
  TeammateMoveToParams,
  type Teammate,
  TeammateIdParams,
  TeammateIssueGiveParams,
  TeammateIssueList,
  TeammatePlaceParams,
  SharedMcpProviderSetParams,
  SharedMcpServerDefinition,
  SharedMcpServerIdParams,
  SharedMcpServerUpdateParams,
  SharedMcpSecretSetParams,
  AcpAgentIdParams,
  AcpLocalCommandAddParams,
  ApiKeyCreateParams,
  ApiKeyIdParams,
  ApiKeyRenameParams,
  InstructionEditParams,
  InstructionKeyParams,
  ProviderApiKeySetParams,
  SharedMcpTeammateSetParams,
  ComputerUseGrantIdParams,
  DepartmentCreateParams,
  DepartmentIdParams,
  DepartmentMemberSetParams,
  OrganizationLayoutSaveParams,
  OrganizationCreateParams,
  OrganizationIdParams,
  OrganizationUpdateParams,
  OrganizationMoveParams,
  OrganizationChat,
  OrganizationReportParams,
  ReportCommandMoveParams,
  ChatPlaceParams,
  ChatSessionResetParams,
  DepartmentMoveParams,
  DepartmentUpdateParams,
  NodeTypeCreateParams,
  NodeTypeIdParams,
  NodeTypeUpdateParams,
  WaitingMessageAddParams,
  WaitingMessageEditParams,
  WaitingMessageIdParams,
  WaitingMessagesTakeParams,
  WaitingListParams,
  UsedTeammatesPayload,
  MessageAttachment,
  ApprovalDecideParams,
  ApprovalListParams,
  ApprovalContentReadParams,
  ApprovalPendingParams,
  BackgroundTaskClearParams,
  BackgroundTaskIdParams,
  BackgroundTaskListParams,
  SubAgentStartParams,
  CommandStartParams,
  SubAgentStopParams,
  SubAgentWaitParams,
  ChatCreateParams,
  ChatCancelParams,
  ChatIdParams,
  ChatListParams,
  ChatListPartParams,
  OwnReminderCancelParams,
  OwnReminderListParams,
  PrivateFolder,
  PrivateFoldersParams,
  ReminderCancelParams,
  WorkCheckSendBackParams,
  WorkCheckAcceptParams,
  WorkCheckStartParams,
  RunningSettingsParams,
  ChatMoveParams,
  ChatRenameParams,
  ChatResponderParams,
  ChatRewindParams,
  ChatScratchCleanParams,
  ChatScratchMeasureParams,
  ChatSearchParams,
  ScratchRules,
  ScratchRulesRunParams,
  UnusedCheckpointsDeleteParams,
  UnusedCheckpointsFinishParams,
  UnusedFilesCleanParams,
  UnusedFilesParams,
  DataFolder,
  DraftDiscardParams,
  DraftReadParams,
  DraftSaveParams,
  ErrorCode,
  DetailKind,
  Event,
  EventName,
  LinkedFolderListParams,
  LinkedFileReadParams,
  MessageContentReadParams,
  MessageDetailsAfterParams,
  MessageShapeListParams,
  MessageDetailsPageParams,
  MessageIdParams,
  MessageIdsParams,
  CommandMoveParams,
  MessageListParams,
  MessagePageParams,
  MessageSendParams,
  MethodName,
  PanelAnsweredParams,
  PersonAnswerParams,
  NotPutBackDoneParams,
  NotPutBackList,
  PersonFlagAddParams,
  PersonFlagIdParams,
  PersonFlagList,
  PersonFlagRemoveParams,
  PullRequestEndParams,
  PullRequestsMatchParams,
  PullRequestsOpenParams,
  PullRequestTextParams,
  type Project,
  ProjectIdParams,
  ProjectOpenParams,
  ProjectsLayoutSaveParams,
  ProviderCreateParams,
  ProviderIdParams,
  ProviderProfileDiscoverParams,
  ProviderKindInstallParams,
  ProviderKindParams,
  ProviderKindListParams,
  ProviderUpdateParams,
  ProviderEnabledParams,
  PlanUsageParams,
  UsageResetParams,
  ProviderContextWindows,
  ProviderListModelsParams,
  ProviderModel,
  type ProviderKind,
  ReadingPositionSaveParams,
  RunOutput,
  Resources as ProtocolResources,
  type Request,
  Response,
  ReplyPanel,
  TeammateFallback,
  TeammateFallbackEdit,
  WindowFocusedParams,
  WindowIdParams,
  WorkClearParams
} from "@noldova/teamrun.protocol";

import type { IApprovalsService } from "../../interfaces/i-approvals.service.js";
import type { IBackgroundTasksService } from "../../interfaces/i-background-tasks.service.js";
import type { IBranchPushesService } from "../../interfaces/i-branch-pushes.service.js";
import type { ITeammateIssuesService } from "../../interfaces/i-teammate-issues.service.js";
import type { IChatScratchService } from "../../interfaces/i-chat-scratch.service.js";
import type { IComputerUseGrantsService } from "../../interfaces/i-computer-use-grants.service.js";
import type { IChatEngine } from "../../interfaces/i-chat-engine.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IDraftsService } from "../../interfaces/i-drafts.service.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IAutomationsService } from "../../interfaces/i-automations.service.js";
import type { IPlanUsageService } from "../../interfaces/i-plan-usage.service.js";
import type { IProjectsService } from "../../interfaces/i-projects.service.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { IProviderKindsService } from "../../interfaces/i-provider-kinds.service.js";
import type { IPersonFlagsService } from "../../interfaces/i-person-flags.service.js";
import type { IReadingPositionsService } from "../../interfaces/i-reading-positions.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IAcpAgentsService } from "../../interfaces/i-acp-agents.service.js";
import type { IApiKeysService } from "../../interfaces/i-api-keys.service.js";
import type { IInstructionsService } from "../../interfaces/i-instructions.service.js";
import type { IScratchRulesService } from "../../interfaces/i-scratch-rules.service.js";
import type { IUnusedFilesService } from "../../interfaces/i-unused-files.service.js";
import type { ISharedMcpServersService } from "../../interfaces/i-shared-mcp-servers.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { INotPutBackService } from "../../interfaces/i-not-put-back.service.js";
import type { IOrganizationService } from "../../interfaces/i-organization.service.js";
import type { IWindowsService } from "../../interfaces/i-windows.service.js";
import type { IWorksService } from "../../interfaces/i-works.service.js";
import { OfferedSettings } from "../../models/offered-settings.js";
import { Resources } from "../../resources.js";
import { MovingModels } from "../teammates/moving-models.js";

export class RequestDispatcher {
  private static readonly catalogMutations: ReadonlySet<string> = new Set([
    MethodName.TeammateCreate, MethodName.TeammateUpdate, MethodName.TeammateMoveTo, MethodName.TeammateDelete, MethodName.ChatAddMember,
    MethodName.ChatRemoveMember, MethodName.ChatSetMemberMode, MethodName.ChatSetMemberSettings,
    MethodName.ChatSetPlanFirst,
    MethodName.ProjectOpen, MethodName.ProjectForget, MethodName.ChatCreate, MethodName.ChatRename, MethodName.ChatTouch,
    MethodName.ChatResponderSet, MethodName.ChatMove, MethodName.ChatPlace, MethodName.ChatSessionReset, MethodName.ChatDelete, MethodName.ChatArchive, MethodName.ChatUnarchive,
    MethodName.ChatArchiveSeen,
    MethodName.ChatFolderAttach, MethodName.ChatFolderDetach,
    MethodName.ChatFolderAdd, MethodName.ChatFolderRemove,
    MethodName.ProviderCreate, MethodName.ProviderUpdate,
    MethodName.ProviderSetEnabled, MethodName.AccountOrderSet, MethodName.AccountOrderUse, MethodName.ProviderDelete,
    MethodName.SharedMcpServerCreate, MethodName.SharedMcpServerUpdate,
    MethodName.SharedMcpServerDelete, MethodName.SharedMcpProviderSet, MethodName.SharedMcpTeammateSet, MethodName.SharedMcpSecretSet,
    MethodName.SharedMcpSignOut, MethodName.OrganizationDelete, MethodName.ApiKeyRemove, MethodName.ProviderApiKeySet,
    MethodName.PrivateFolderAdd, MethodName.PrivateFolderKeep, MethodName.PrivateFolderRemove, MethodName.PrivateFolderFree
  ]);
  private static readonly modeChanges: ReadonlySet<string> = new Set([
    MethodName.TeammateUpdate, MethodName.TeammateDelete, MethodName.ChatRemoveMember,
    MethodName.ChatSetMemberMode, MethodName.ChatSetMemberSettings, MethodName.ChatSetPlanFirst, MethodName.ChatResponderSet
  ]);
  private readonly events: IEventSink | null;
  private readonly kinds: IProviderKindsService;
  private readonly providers: IProvidersService;
  private readonly projects: IProjectsService;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly approvals: IApprovalsService;
  private readonly engine: IChatEngine;
  private readonly teammates: ITeammatesService;
  private readonly drafts: IDraftsService | null;
  private readonly dataFolder: DataFolder | null;
  private readonly tasks: IBackgroundTasksService | null;
  private readonly planUsage: IPlanUsageService | null;
  private readonly readingPositions: IReadingPositionsService | null;
  private readonly windows: IWindowsService | null;
  private readonly sharedServers: ISharedMcpServersService | null;
  private readonly acpAgents: IAcpAgentsService | null;
  private readonly organization: IOrganizationService | null;
  private readonly computerUseGrants: IComputerUseGrantsService | null;
  private readonly log: ILog | null;
  private readonly apiKeys: IApiKeysService | null;
  private readonly instructions: IInstructionsService | null;
  private readonly personFlags: IPersonFlagsService | null;
  private readonly branchPushes: IBranchPushesService | null;
  private readonly scratch: IChatScratchService | null;
  private readonly scratchRules: IScratchRulesService | null;
  private readonly unusedFiles: IUnusedFilesService | null;
  private readonly notPutBack: INotPutBackService | null;
  private readonly issues: ITeammateIssuesService | null;
  private readonly automations: IAutomationsService | null;
  private readonly works: IWorksService | null;

  public constructor(
    kinds: IProviderKindsService,
    providers: IProvidersService,
    projects: IProjectsService,
    chats: IChatsService,
    messages: IMessagesService,
    approvals: IApprovalsService,
    engine: IChatEngine,
    teammates: ITeammatesService,
    events: IEventSink | null = null,
    drafts: IDraftsService | null = null,
    dataFolder: DataFolder | null = null,
    tasks: IBackgroundTasksService | null = null,
    planUsage: IPlanUsageService | null = null,
    readingPositions: IReadingPositionsService | null = null,
    windows: IWindowsService | null = null,
    sharedServers: ISharedMcpServersService | null = null,
    computerUseGrants: IComputerUseGrantsService | null = null,
    acpAgents: IAcpAgentsService | null = null,
    organization: IOrganizationService | null = null,
    log: ILog | null = null,
    apiKeys: IApiKeysService | null = null,
    instructions: IInstructionsService | null = null,
    personFlags: IPersonFlagsService | null = null,
    branchPushes: IBranchPushesService | null = null,
    scratch: IChatScratchService | null = null,
    scratchRules: IScratchRulesService | null = null,
    unusedFiles: IUnusedFilesService | null = null,
    notPutBack: INotPutBackService | null = null,
    issues: ITeammateIssuesService | null = null, automations: IAutomationsService | null = null, works: IWorksService | null = null) {
    this.automations = automations;
    this.works = works;
    this.log = log;
    this.apiKeys = apiKeys;
    this.instructions = instructions;
    this.personFlags = personFlags;
    this.branchPushes = branchPushes;
    this.scratch = scratch;
    this.scratchRules = scratchRules;
    this.unusedFiles = unusedFiles;
    this.notPutBack = notPutBack;
    this.issues = issues;
    this.acpAgents = acpAgents;
    this.organization = organization;
    this.events = events;
    this.kinds = kinds;
    this.providers = providers;
    this.projects = projects;
    this.chats = chats;
    this.messages = messages;
    this.approvals = approvals;
    this.engine = engine;
    this.teammates = teammates;
    this.drafts = drafts;
    this.dataFolder = dataFolder;
    this.tasks = tasks;
    this.planUsage = planUsage;
    this.readingPositions = readingPositions;
    this.windows = windows;
    this.sharedServers = sharedServers;
    this.computerUseGrants = computerUseGrants;
  }

  public async dispatch(request: Request, signal?: AbortSignal): Promise<Response> {
    try {
      const payload = await this.invoke(request.method, request.payload, signal);
      if (RequestDispatcher.catalogMutations.has(request.method))
        this.publish(new Event(EventName.StateInvalidated, null));
      return Response.success(request.id, payload);
    }
    catch (error) {
      return Response.failure(request.id, RequestDispatcher.describe(error));
    }
    finally {
      if (RequestDispatcher.modeChanges.has(request.method))
        this.engine.restrict(null);
    }
  }

  public static describe(error: unknown): ServiceResponseInfo {
    if (error instanceof ServiceException)
      return error.info;
    if (error instanceof JsonException)
      return new ServiceResponseInfo(ErrorCode.InvalidParams, error.message, [error.path]);
    if (error instanceof ArgumentException)
      return new ServiceResponseInfo(ErrorCode.InvalidParams, error.message, [error.parameterName].filter((t): t is string => !Object.isUndefined(t)));

    return new ServiceResponseInfo(ErrorCode.Internal, error instanceof Error ? error.message : String(error));
  }

  private async readContentAsync(method: string, params: MessageContentReadParams): Promise<JsonValue> {
    try {
      if (method === MethodName.MessageCutRead)
        return (await this.messages.readCutAsync(params)).toJson();
      return (await this.messages.readContentAsync(params)).toJson();
    }
    catch (error) {
      if (!Object.isNull(this.log))
        this.log.write(Resources.formatContentReadFailed(method, params.path, RequestDispatcher.describe(error).name,
          error instanceof ServiceException ? error.info.message : Resources.formatFailureKind(error)));
      throw error;
    }
  }

  private async invoke(method: string, payload: JsonValue, signal: AbortSignal | undefined): Promise<JsonValue> {
    switch (method) {
      case MethodName.TeammateList:
        return (await this.teammates.listAsync()).map(t => t.toJson());
      case MethodName.TeammateCreate: {
        const params = await this.exactCreateAsync(TeammateCreateParams.fromJson(payload));
        await this.requireOffered(params.providerId, null, new ChatMemberSettings(params.model, params.effort, params.speed));
        await this.requireContextWindow(params.providerId, params.model, params.contextWindow);
        await this.requireSustain(params.providerId, params.model, params.effort, params.sustain, params.fallbacks, params.usageHandOffs, []);
        const created = await this.teammates.createAsync(params);
        await this.engine.passOnNotesAsync();
        await this.engine.releaseHeldAsync();
        return created.toJson();
      }
      case MethodName.TeammateUpdate: {
        const given = TeammateUpdateParams.fromJson(payload);
        const checks = [given.providerId, given.model, given.contextWindow, given.effort, given.speed, given.sustain, given.fallbacks, given.usageHandOffs]
          .some(t => !Object.isUndefined(t));
        const current = checks ? await this.exactTeammateAsync(given.teammateId) : null;
        if (Object.isNull(current))
          return this.narrowedLaunches(given, await this.regatedAsync(given.teammateId, null, () => this.teammates.updateAsync(given))).toJson();
        const params = await this.exactUpdateAsync(given, current.providerId);
        const next = params.applyTo(current, current.updatedAt);
        const isMoved = next.providerId !== current.providerId || next.model !== current.model;
        await this.requireOffered(next.providerId, isMoved ? null : next.model, new ChatMemberSettings(isMoved ? next.model : null,
          isMoved || next.effort !== current.effort ? next.effort : null, isMoved || next.speed !== current.speed ? next.speed : null));
        if (isMoved || next.contextWindow !== current.contextWindow)
          await this.requireContextWindow(next.providerId, next.model, next.contextWindow);
        await this.requireSustain(next.providerId, next.model, next.effort, next.sustain, next.fallbacks, next.usageHandOffs, current.fallbacks);
        const updated = await this.regatedAsync(params.teammateId, null, () => this.engine.updateTeammateAsync(params, current));
        this.narrowedLaunches(params, updated.teammate);
        return updated.toJson();
      }
      case MethodName.TeammateMoveTo:
        return (await this.engine.moveTeammatesAsync(TeammateMoveToParams.fromJson(payload))).map(t => t.toJson());
      case MethodName.TeammateDelete: {
        const params = TeammateIdParams.fromJson(payload);
        const departed = await this.teammates.deleteAsync(params);
        this.engine.cancelTeammateLaunches(params.teammateId);
        if (!Object.isNull(this.organization))
          for (const organizationId of departed)
            await this.publishOrganizationAsync(this.organization, organizationId);
        this.tasks?.stopTeammate(params.teammateId, null);
        this.engine.forgetTeammate(params.teammateId, null);
        return null;
      }
      case MethodName.OrganizationList:
      case MethodName.OrganizationCreate:
      case MethodName.OrganizationUpdate:
      case MethodName.OrganizationMove:
      case MethodName.OrganizationDelete:
      case MethodName.DepartmentCreate:
      case MethodName.DepartmentUpdate:
      case MethodName.DepartmentMove:
      case MethodName.DepartmentDelete:
      case MethodName.DepartmentMemberSet:
      case MethodName.NodeTypeCreate:
      case MethodName.NodeTypeUpdate:
      case MethodName.NodeTypeDelete:
      case MethodName.TeammatePlace:
      case MethodName.OrganizationLayoutRead:
      case MethodName.OrganizationLayoutSave:
        return await this.organizeAsync(RequestDispatcher.require(this.organization, method), method, payload);
      case MethodName.OrganizationChatOpen:
        return (await this.engine.openOrganizationChatAsync(OrganizationChat.fromJson(payload))).toJson();
      case MethodName.OrganizationPlaceRead:
        return [...await this.engine.readOrganizationPlaceAsync(TeammateIdParams.fromJson(payload).teammateId)];
      case MethodName.OrganizationReportChatOpen:
        return await this.engine.openReportChatAsync(OrganizationReportParams.fromJson(payload));
      case MethodName.ReportCommandMove:
        return (await this.engine.moveReportCommandsAsync(ReportCommandMoveParams.fromJson(payload))).toJson();
      case MethodName.SharedMcpServerList:
        return (await RequestDispatcher.require(this.sharedServers, method).listAsync()).map(t => t.toJson());
      case MethodName.SharedMcpServerCreate:
        return (await RequestDispatcher.require(this.sharedServers, method).createAsync(SharedMcpServerDefinition.fromJson(payload))).toJson();
      case MethodName.SharedMcpServerUpdate:
        return (await RequestDispatcher.require(this.sharedServers, method).updateAsync(SharedMcpServerUpdateParams.fromJson(payload))).toJson();
      case MethodName.SharedMcpServerDelete:
        await RequestDispatcher.require(this.sharedServers, method).deleteAsync(SharedMcpServerIdParams.fromJson(payload));
        return null;
      case MethodName.SharedMcpProviderSet:
        return (await RequestDispatcher.require(this.sharedServers, method).setProviderAsync(SharedMcpProviderSetParams.fromJson(payload))).toJson();
      case MethodName.SharedMcpTeammateSet:
        return (await RequestDispatcher.require(this.sharedServers, method).setTeammateAsync(SharedMcpTeammateSetParams.fromJson(payload))).toJson();
      case MethodName.SharedMcpSecretSet:
        return (await RequestDispatcher.require(this.sharedServers, method).setSecretAsync(SharedMcpSecretSetParams.fromJson(payload))).toJson();
      case MethodName.SharedMcpSignInStart:
        return (await RequestDispatcher.require(this.sharedServers, method).startSignInAsync(SharedMcpServerIdParams.fromJson(payload))).toJson();
      case MethodName.SharedMcpSignOut:
        return (await RequestDispatcher.require(this.sharedServers, method).signOutOfAsync(SharedMcpServerIdParams.fromJson(payload))).toJson();
      case MethodName.AcpAgentList:
        return (await RequestDispatcher.require(this.acpAgents, method).listAsync()).toJson();
      case MethodName.AcpAgentIcon:
        return await RequestDispatcher.require(this.acpAgents, method).readIconAsync(AcpAgentIdParams.fromJson(payload));
      case MethodName.AcpAgentAdd:
        return await this.releasedAsync(RequestDispatcher.require(this.acpAgents, method).addAsync(AcpAgentIdParams.fromJson(payload)));
      case MethodName.AcpLocalCommandAdd:
        return await this.releasedAsync(RequestDispatcher.require(this.acpAgents, method).addLocalAsync(AcpLocalCommandAddParams.fromJson(payload)));
      case MethodName.AcpAgentRemove:
        await RequestDispatcher.require(this.acpAgents, method).removeAsync(AcpAgentIdParams.fromJson(payload));
        return null;
      case MethodName.ApiKeyList:
        return (await RequestDispatcher.require(this.apiKeys, method).listAsync()).map(t => t.toJson());
      case MethodName.ApiKeyCreate:
        return (await RequestDispatcher.require(this.apiKeys, method).createAsync(ApiKeyCreateParams.fromJson(payload))).toJson();
      case MethodName.ApiKeyRename:
        return (await RequestDispatcher.require(this.apiKeys, method).renameAsync(ApiKeyRenameParams.fromJson(payload))).toJson();
      case MethodName.ApiKeyRemove:
        await RequestDispatcher.require(this.apiKeys, method).removeAsync(ApiKeyIdParams.fromJson(payload));
        return null;
      case MethodName.ProviderApiKeySet:
        return (await RequestDispatcher.require(this.apiKeys, method).setProviderKeyAsync(ProviderApiKeySetParams.fromJson(payload))).toJson();
      case MethodName.InstructionList:
        return (await RequestDispatcher.require(this.instructions, method).listAsync()).map(t => t.toJson());
      case MethodName.InstructionEdit:
        return (await RequestDispatcher.require(this.instructions, method).editAsync(InstructionEditParams.fromJson(payload))).toJson();
      case MethodName.InstructionReset:
        await RequestDispatcher.require(this.instructions, method).resetAsync(InstructionKeyParams.fromJson(payload));
        return null;
      case MethodName.InstructionKeep:
        return (await RequestDispatcher.require(this.instructions, method).keepAsync(InstructionKeyParams.fromJson(payload))).toJson();
      case MethodName.ComputerUseGrantList:
        return (await RequestDispatcher.require(this.computerUseGrants, method).listAsync(signal)).map(t => t.toJson());
      case MethodName.ComputerUseGrantRevoke:
        await RequestDispatcher.require(this.computerUseGrants, method).revokeAsync(ComputerUseGrantIdParams.fromJson(payload));
        return null;
      case MethodName.UsedTeammateList:
        return new UsedTeammatesPayload(await this.engine.listUsedTeammatesAsync()).toJson();
      case MethodName.ChatListMembers:
        return (await this.engine.listMembersAsync(ChatIdParams.fromJson(payload))).map(t => t.toJson());
      case MethodName.ChatAddMember:
        return (await this.chats.addMemberAsync(ChatMemberParams.fromJson(payload))).toJson();
      case MethodName.ChatRemoveMember: {
        const params = ChatMemberParams.fromJson(payload);
        await this.chats.removeMemberAsync(params);
        this.tasks?.stopTeammate(params.teammateId, params.chatId);
        this.engine.forgetTeammate(params.teammateId, params.chatId);
        this.publish(new Event(EventName.RemindersChanged, (await this.engine.listRemindersAsync(new ChatIdParams(params.chatId))).toJson()));
        this.engine.cancelCommandLaunches(params.chatId);
        return null;
      }
      case MethodName.ChatSetMemberMode: {
        const params = ChatMemberModeParams.fromJson(payload);
        const member = await this.regatedAsync(params.teammateId, params.chatId, () => this.engine.setMemberModeAsync(params));
        this.engine.cancelCommandLaunches(params.chatId);
        return member.toJson();
      }
      case MethodName.ChatSetMemberSettings: {
        const params = ChatMemberSettingsParams.fromJson(payload);
        const member = await this.engine.setMemberSettingsAsync(params);
        this.engine.cancelCommandLaunches(params.chatId);
        return member.toJson();
      }
      case MethodName.ChatSetPlanFirst: {
        const params = ChatPlanFirstParams.fromJson(payload);
        this.engine.modeChanged(null, params.chatId);
        if (params.planFirst)
          this.engine.planFirstRequested(params.chatId);
        const chat = await this.chats.setPlanFirstAsync(params);
        this.engine.modeChanged(null, params.chatId);
        if (params.planFirst) {
          this.engine.cancelCommandLaunches(params.chatId);
          await this.engine.planFirstAsync(params.chatId);
        }
        return chat.toJson();
      }
      case MethodName.AttachmentPrepare:
        return this.engine.prepareAttachment(AttachmentInput.fromJson(payload)).toJson();
      case MethodName.AttachmentDiscard:
        this.engine.discardAttachment(MessageAttachment.fromJson(payload));
        return null;
      case MethodName.AttachmentRead: {
        const params = AttachmentReadParams.fromJson(payload);
        return (await this.engine.readAttachmentAsync(params, await RequestDispatcher.require(this.drafts, method).readAsync(new ChatIdParams(params.chatId)))).toJson();
      }
      case MethodName.AttachmentShare: {
        const params = AttachmentReadParams.fromJson(payload);
        return (await this.engine.locateAttachmentAsync(params, await RequestDispatcher.require(this.drafts, method).readAsync(new ChatIdParams(params.chatId)))).toJson();
      }
      case MethodName.AttachmentExists:
        return await this.engine.hasAttachmentAsync(AttachmentReadParams.fromJson(payload));
      case MethodName.LinkedFolderList:
        return (await this.engine.listLinkedFolders(LinkedFolderListParams.fromJson(payload))).toJson();
      case MethodName.LinkedFileRead:
        return (await this.engine.readLinkedFileAsync(LinkedFileReadParams.fromJson(payload))).toJson();
      case MethodName.WrittenImageRead:
        return (await this.engine.readWrittenImageAsync(WrittenImageReadParams.fromJson(payload))).toJson();
      case MethodName.WrittenImageShare:
        return (await this.engine.locateWrittenImageAsync(WrittenImageReadParams.fromJson(payload))).toJson();
      case MethodName.DraftSave:
        return (await RequestDispatcher.require(this.drafts, method).saveAsync(DraftSaveParams.fromJson(payload))).toJson();
      case MethodName.DraftRead:
        return (await RequestDispatcher.require(this.drafts, method).readStateAsync(DraftReadParams.fromJson(payload))).toJson();
      case MethodName.DraftDiscard:
        return (await RequestDispatcher.require(this.drafts, method).discardAsync(DraftDiscardParams.fromJson(payload))).toJson();
      case MethodName.ReadingPositionList:
        return (await RequestDispatcher.require(this.readingPositions, method).listAsync()).map(t => t.toJson());
      case MethodName.ReadingPositionSave:
        await RequestDispatcher.require(this.readingPositions, method).saveAsync(ReadingPositionSaveParams.fromJson(payload));
        return null;
      case MethodName.RunOutputList:
        return (await this.chats.listRunOutputsAsync(ChatIdParams.fromJson(payload))).map(t => t.toJson());
      case MethodName.RunOutputSave:
        await this.chats.saveRunOutputAsync(RunOutput.fromJson(payload));
        return null;
      case MethodName.DataFolderRead:
        return RequestDispatcher.require(this.dataFolder, method).toJson();
      case MethodName.FirstLaunchRead:
        return (await this.providers.readFirstLaunchAsync()).toJson();
      case MethodName.FirstLaunchFinish:
        return (await this.providers.finishFirstLaunchAsync()).toJson();
      case MethodName.ProviderKindList:
        return (await this.kinds.listAsync(ProviderKindListParams.fromJson(payload).refresh)).map(t => t.toJson());
      case MethodName.ProviderListModels:
        return [...await this.kinds.listModelsAsync(ProviderListModelsParams.fromJson(payload))];
      case MethodName.ProviderModelCatalog:
        return (await this.kinds.modelCatalogAsync(ProviderListModelsParams.fromJson(payload))).toJson();
      case MethodName.ProviderKindInstallationList:
        return (await this.kinds.listInstallations()).map(t => t.toJson());
      case MethodName.ProviderKindInstallationCheck:
        return (await this.kinds.checkInstallationsAsync()).map(t => t.toJson());
      case MethodName.ProviderToolList:
        return (await this.kinds.listTools()).map(t => t.toJson());
      case MethodName.ProviderKindInstall:
        return (await this.kinds.install(ProviderKindInstallParams.fromJson(payload))).toJson();
      case MethodName.ProviderKindInstallCancel:
        this.kinds.cancelInstall(ProviderKindParams.fromJson(payload));
        return null;
      case MethodName.ProviderList:
        return (await this.providers.listAsync()).map(t => t.toJson());
      case MethodName.ProviderCreate:
        return (await this.providers.createAsync(ProviderCreateParams.fromJson(payload))).toJson();
      case MethodName.ProviderUpdate:
        return (await this.engine.updateProviderAsync(ProviderUpdateParams.fromJson(payload))).toJson();
      case MethodName.AccountOrderList:
        return (await this.engine.listAccountOrdersAsync()).map(t => t.toJson());
      case MethodName.AccountOrderSet:
        return (await this.engine.saveAccountOrderAsync(AccountOrder.fromJson(payload))).toJson();
      case MethodName.AccountOrderUse:
        return (await this.engine.useAccountAsync(ProviderIdParams.fromJson(payload))).toJson();
      case MethodName.ProviderSetEnabled:
        return (await this.providers.setEnabledAsync(ProviderEnabledParams.fromJson(payload))).toJson();
      case MethodName.ProviderCheck:
        return (await this.providers.checkAsync(ProviderIdParams.fromJson(payload))).toJson();
      case MethodName.ProviderSignIn:
        return (await this.providers.signInAsync(ProviderIdParams.fromJson(payload), signal)).toJson();
      case MethodName.ProviderSignInCommand:
        return (await this.providers.readSignInCommandAsync(ProviderIdParams.fromJson(payload)))?.toJson() ?? null;
      case MethodName.ProviderSignInCancel:
        this.providers.cancelSignIn(ProviderIdParams.fromJson(payload));
        return null;
      case MethodName.ModelListWaitList:
        return this.kinds.listModelListWaits().map(t => t.toJson());
      case MethodName.ProviderSignInList:
        return this.providers.listSignIns().toJson();
      case MethodName.ProviderSignOut:
        return (await this.providers.signOutAsync(ProviderIdParams.fromJson(payload))).toJson();
      case MethodName.ProviderProfileDiscover:
        return (await this.providers.discoverAsync(ProviderProfileDiscoverParams.fromJson(payload))).toJson();
      case MethodName.ProviderOwnMcpServerList:
        return (await this.providers.listOwnMcpServersAsync(ProviderIdParams.fromJson(payload))).toJson();
      case MethodName.ProviderRemovalPreview:
        return (await this.engine.previewProviderRemovalAsync(ProviderIdParams.fromJson(payload))).map(t => t.toJson());
      case MethodName.ProviderDelete:
        await this.engine.deleteProviderAsync(ProviderIdParams.fromJson(payload));
        return null;
      case MethodName.ProjectList:
        return (await this.projects.listAsync()).map(t => t.toJson());
      case MethodName.ProjectOpen:
        return (await this.projects.openAsync(ProjectOpenParams.fromJson(payload))).toJson();
      case MethodName.ProjectForget: {
        const params = ProjectIdParams.fromJson(payload);
        const project = await this.requireProjectAsync(params.projectId);
        await this.publishDeletedAsync(await this.projects.forgetAsync(params), () => this.engine.releaseProjectAsync(project));
        return null;
      }
      case MethodName.ProjectCheckpointCount:
        return await this.engine.countProjectCheckpointsAsync(await this.requireProjectAsync(ProjectIdParams.fromJson(payload).projectId));
      case MethodName.ProjectsLayoutRead:
        return await this.projects.readLayoutAsync();
      case MethodName.ProjectsLayoutSave: {
        const layout = await this.projects.saveLayoutAsync(ProjectsLayoutSaveParams.fromJson(payload));
        this.publish(new Event(EventName.ProjectsLayoutUpdated, layout));
        return layout;
      }
      case MethodName.ChatList:
        return (await this.chats.listAsync(ChatListParams.fromJson(payload))).map(t => t.toJson());
      case MethodName.ChatListPart:
        return await this.chats.listPartAsync(ChatListPartParams.fromJson(payload));
      case MethodName.ChatListArchived:
        return await this.chats.listArchivedAsync(ChatListArchivedParams.fromJson(payload));
      case MethodName.ChatWorkRead:
        return (await this.engine.readChatWorkAsync(ChatIdParams.fromJson(payload))).toJson();
      case MethodName.ChatArchive:
        return (await this.engine.archiveChatAsync(ChatArchiveParams.fromJson(payload))).toJson();
      case MethodName.ChatArchiveSeen:
        return (await this.chats.seeArchivedAsync(ChatIdParams.fromJson(payload).chatId)).toJson();
      case MethodName.ChatRead: {
        const { chatId } = ChatIdParams.fromJson(payload);
        const chat = await this.chats.findAsync(chatId);
        if (Object.isNull(chat))
          throw new ServiceException(ErrorCode.NotFound, Resources.chatNotFound, [chatId]);
        return chat.toJson();
      }
      case MethodName.ChatUnarchive:
        return (await this.chats.unarchiveAsync(ChatIdParams.fromJson(payload).chatId)).toJson();
      case MethodName.ChatListEmpty:
        return (await this.chats.listEmptyAsync(ChatListParams.fromJson(payload))).map(t => t.toJson());
      case MethodName.ChatCreate:
        return (await this.engine.createChatAsync(ChatCreateParams.fromJson(payload))).toJson();
      case MethodName.ChatPlace:
        return (await this.engine.placeChatAsync(ChatPlaceParams.fromJson(payload))).toJson();
      case MethodName.ChatSessionReset:
        return (await this.engine.resetSessionAsync(ChatSessionResetParams.fromJson(payload))).toJson();
      case MethodName.ChatRename:
        return (await this.chats.renameAsync(ChatRenameParams.fromJson(payload))).toJson();
      case MethodName.ChatTouch:
        return (await this.chats.touchAsync(ChatIdParams.fromJson(payload))).toJson();
      case MethodName.ChatGoOn:
        return (await this.engine.goOnAsync(ChatIdParams.fromJson(payload).chatId)).toJson();
      case MethodName.ChatResponderSet: {
        const params = ChatResponderParams.fromJson(payload);
        const chat = await this.engine.setResponderAsync(params);
        this.engine.cancelCommandLaunches(params.chatId);
        return chat.toJson();
      }
      case MethodName.ChatMove: {
        const params = ChatMoveParams.fromJson(payload);
        const guardAsync = (): Promise<void> => this.engine.requireNothingRunningAsync(params.chatId, Resources.chatMoveChange);
        await guardAsync();
        const moved = await this.engine.leaveFolderAsync(params.chatId, leavingAsync => this.chats.moveAsync(params, guardAsync, leavingAsync));
        await this.engine.releaseFolderAsync(moved.id);
        return moved.toJson();
      }
      case MethodName.ChatDelete: {
        const params = ChatDeleteParams.fromJson(payload);
        await this.engine.leaveFolderAsync(params.chatId,
          leavingAsync => this.chats.deleteAsync(new ChatIdParams(params.chatId), undefined, params.expectedFiles, leavingAsync));
        await this.publishDeletedAsync([params.chatId], () => this.engine.releaseFolderAsync(params.chatId));
        return null;
      }
      case MethodName.ChatFolderCount:
        return await this.chats.countFolderFilesAsync(ChatIdParams.fromJson(payload));
      case MethodName.ChatFolderAttach: {
        const params = ChatFolderAttachParams.fromJson(payload);
        const guardAsync = (): Promise<void> => this.engine.requireNothingRunningAsync(params.chatId, Resources.chatAttachChange);
        await guardAsync();
        const attached = await this.engine.leaveFolderAsync(params.chatId,
          leavingAsync => this.chats.attachFolderAsync(params, t => this.projects.checkAttachedFolderAsync(t), guardAsync, leavingAsync));
        return attached.toJson();
      }
      case MethodName.ChatFolderAdd:
        return (await this.chats.addFolderAsync(ChatFolderAttachParams.fromJson(payload), t => this.projects.checkFolderAsync(t, null))).toJson();
      case MethodName.ChatFolderRemove:
        return (await this.chats.removeFolderAsync(ChatFolderAttachParams.fromJson(payload))).toJson();
      case MethodName.AttachedFolderList:
        return (await this.projects.listAttachedFoldersAsync()).map(t => t.toJson());
      case MethodName.ChatFolderCheck:
        return (await this.chats.checkFoldersAsync(ChatIdParams.fromJson(payload), t => this.projects.checkFolderAsync(t, null))).toJson();
      case MethodName.ChatFolderDetach: {
        const params = ChatFolderAttachParams.fromJson(payload);
        const guardAsync = (): Promise<void> => this.engine.requireNothingRunningAsync(params.chatId, Resources.chatDetachChange);
        await guardAsync();
        return (await this.engine.leaveFolderAsync(params.chatId, leavingAsync => this.chats.detachFolderAsync(params, guardAsync, leavingAsync))).toJson();
      }
      case MethodName.ChatRewind:
        return (await this.engine.rewindAsync(ChatRewindParams.fromJson(payload))).toJson();
      case MethodName.ChatRewindScope:
        return (await this.engine.rewindScopeAsync(ChatRewindParams.fromJson(payload))).toJson();
      case MethodName.ChatScratchList:
        return (await RequestDispatcher.require(this.scratch, method).listAsync(signal)).map(t => t.toJson());
      case MethodName.ChatScratchRead:
        return (await RequestDispatcher.require(this.scratch, method).readAsync(ChatIdParams.fromJson(payload))).toJson();
      case MethodName.ChatScratchMeasure:
        return await RequestDispatcher.require(this.scratch, method).measureAsync(ChatScratchMeasureParams.fromJson(payload), signal);
      case MethodName.ChatScratchClean:
        return (await RequestDispatcher.require(this.scratch, method).cleanAsync(ChatScratchCleanParams.fromJson(payload))).toJson();
      case MethodName.ScratchRulesRead:
        return (await RequestDispatcher.require(this.scratchRules, method).readAsync()).toJson();
      case MethodName.ScratchRulesSave:
        return (await RequestDispatcher.require(this.scratchRules, method).saveAsync(ScratchRules.fromJson(payload))).toJson();
      case MethodName.ScratchRulesPlan:
        return (await RequestDispatcher.require(this.scratchRules, method).planAsync(signal)).map(t => t.toJson());
      case MethodName.ScratchRulesRun:
        return (await RequestDispatcher.require(this.scratchRules, method).runAsync(ScratchRulesRunParams.fromJson(payload))).toJson();
      case MethodName.UnusedFilesRead:
        return (await RequestDispatcher.require(this.unusedFiles, method).readAsync(UnusedFilesParams.fromJson(payload), signal)).toJson();
      case MethodName.UnusedFilesClean:
        return (await RequestDispatcher.require(this.unusedFiles, method).cleanAsync(UnusedFilesCleanParams.fromJson(payload))).toJson();
      case MethodName.UnusedCheckpointsList:
        return (await RequestDispatcher.require(this.unusedFiles, method).listCheckpointsAsync(signal)).map(t => t.toJson());
      case MethodName.UnusedCheckpointsFinish:
        return (await RequestDispatcher.require(this.unusedFiles, method).finishCheckpointsAsync(UnusedCheckpointsFinishParams.fromJson(payload))).toJson();
      case MethodName.UnusedCheckpointsDelete:
        return (await RequestDispatcher.require(this.unusedFiles, method).deleteCheckpointsAsync(UnusedCheckpointsDeleteParams.fromJson(payload))).toJson();
      case MethodName.ChatSearch:
        return (await this.chats.searchAsync(ChatSearchParams.fromJson(payload))).toJson();
      case MethodName.ChatFind:
        return (await this.chats.findChatsAsync(ChatFindParams.fromJson(payload), signal)).toJson();
      case MethodName.ChatWrittenFolders: {
        const params = ChatWrittenFoldersParams.fromJson(payload);
        return (await this.messages.listWrittenFoldersAsync(params.chatId, params.messageId, params.isShown)).toJson();
      }
      case MethodName.CreatedPullRequestList:
        return (await this.chats.listPullRequestsAsync()).toJson();
      case MethodName.PushedRepositoryList:
        return (await RequestDispatcher.require(this.branchPushes, method).listRepositoriesAsync()).toJson();
      case MethodName.PullRequestsMatch:
        return (await RequestDispatcher.require(this.branchPushes, method).matchAsync(PullRequestsMatchParams.fromJson(payload))).toJson();
      case MethodName.PullRequestsOpen:
        return (await RequestDispatcher.require(this.branchPushes, method).noteOpenAsync(PullRequestsOpenParams.fromJson(payload))).toJson();
      case MethodName.PullRequestEnd:
        await RequestDispatcher.require(this.branchPushes, method).endAsync(PullRequestEndParams.fromJson(payload));
        return null;
      case MethodName.TeammatePullRequestList:
        return (await RequestDispatcher.require(this.branchPushes, method).listOfTeammateAsync(TeammateIdParams.fromJson(payload).teammateId)).toJson();
      case MethodName.PullRequestTextSave:
        await RequestDispatcher.require(this.issues, method).saveTextAsync(PullRequestTextParams.fromJson(payload));
        return null;
      case MethodName.WorkList:
        return (await RequestDispatcher.require(this.works, method).listAsync()).toJson();
      case MethodName.WorkClear:
        await RequestDispatcher.require(this.works, method).clearAsync(WorkClearParams.fromJson(payload));
        return null;
      case MethodName.AutomationList:
        return (await RequestDispatcher.require(this.automations, method).listAsync()).toJson();
      case MethodName.AutomationSave:
        return (await RequestDispatcher.require(this.automations, method).saveAsync(AutomationSaveParams.fromJson(payload))).toJson();
      case MethodName.AutomationRemove:
        return (await RequestDispatcher.require(this.automations, method).removeAsync(AutomationIdParams.fromJson(payload))).toJson();
      case MethodName.AutomationSwitch:
        return (await RequestDispatcher.require(this.automations, method).switchAsync(AutomationSwitchParams.fromJson(payload))).toJson();
      case MethodName.AutomationRunNow:
        return (await RequestDispatcher.require(this.automations, method).runNowAsync(AutomationIdParams.fromJson(payload))).toJson();
      case MethodName.AutomationStop:
        return (await RequestDispatcher.require(this.automations, method).stopAsync(AutomationIdParams.fromJson(payload))).toJson();
      case MethodName.AutomationAgree:
        return (await RequestDispatcher.require(this.automations, method).agreeAsync(AutomationAgreeParams.fromJson(payload))).toJson();
      case MethodName.AutomationHold:
        return (await RequestDispatcher.require(this.automations, method).holdAsync(AutomationHoldParams.fromJson(payload))).toJson();
      case MethodName.TeammateIssueList:
        return (await RequestDispatcher.require(this.issues, method).listAsync()).toJson();
      case MethodName.TeammateIssueGive:
        await RequestDispatcher.require(this.issues, method).giveAsync(TeammateIssueGiveParams.fromJson(payload));
        return null;
      case MethodName.IssuesSettle:
        await RequestDispatcher.require(this.issues, method).settleAsync(TeammateIssueList.fromJson(payload));
        return null;
      case MethodName.MessageSearch:
        return (await this.chats.searchMessagesAsync(ChatSearchParams.fromJson(payload), signal)).toJson();
      case MethodName.MessageList:
        return (await this.messages.listFirstAsync(MessageListParams.fromJson(payload))).map(t => t.toJson());
      case MethodName.MessageListOpen:
        return (await this.messages.listOpenAsync()).map(t => t.toJson());
      case MethodName.MessagePage:
        return (await this.messages.pageAsync(MessagePageParams.fromJson(payload), undefined, signal)).toJson();
      case MethodName.MessageShapeList:
        return (await this.messages.listShapesAsync(MessageShapeListParams.fromJson(payload))).toJson();
      case MethodName.MessageActivityPage:
        return (await this.messages.replyPageAsync(MessagePageParams.fromJson(payload), ReplyPanel.Activity)).toJson();
      case MethodName.MessageChangesPage:
        return (await this.messages.replyPageAsync(MessagePageParams.fromJson(payload), ReplyPanel.Changes)).toJson();
      case MethodName.MessagePlanPage:
        return (await this.messages.replyPageAsync(MessagePageParams.fromJson(payload), ReplyPanel.Plan)).toJson();
      case MethodName.MessageSubAgentsPage:
        return (await this.messages.replyPageAsync(MessagePageParams.fromJson(payload), ReplyPanel.SubAgents)).toJson();
      case MethodName.MessageSummary:
        return (await this.messages.findSummaryAsync(MessageIdParams.fromJson(payload).messageId))?.toJson() ?? null;
      case MethodName.MessageDetails: {
        const message = await this.messages.findAsync(MessageIdParams.fromJson(payload).messageId);
        return Object.isNull(message) ? null : message.withDetails(message.details.filter(t => t.kind !== DetailKind.Text)).toJson();
      }
      case MethodName.MessageContentRead:
      case MethodName.MessageCutRead:
        return this.readContentAsync(method, MessageContentReadParams.fromJson(payload));
      case MethodName.MessageDetailsPage:
        return (await this.messages.readDetailsPageAsync(MessageDetailsPageParams.fromJson(payload)))?.toJson() ?? null;
      case MethodName.MessageDetailsAfter: {
        const params = MessageDetailsAfterParams.fromJson(payload);
        const message = await this.messages.findAsync(params.messageId);
        const changed = new Set(params.sequences);
        return Object.isNull(message) ? null : message.withDetails(message.details.filter(t => t.kind !== DetailKind.Text
          && (t.sequence > params.afterSequence || changed.has(t.sequence)))).toJson();
      }
      case MethodName.MessageSend:
        return (await this.engine.sendOrQueueAsync(MessageSendParams.fromJson(payload), signal)).toJson();
      case MethodName.MessageCommandMove:
        return (await this.engine.moveCommandAsync(CommandMoveParams.fromJson(payload))).toJson();
      case MethodName.MessageCancel:
        return (await this.engine.cancelAsync(MessageIdParams.fromJson(payload))).toJson();
      case MethodName.MessageSteer:
        return (await this.engine.steerWaitingAsync(MessageIdParams.fromJson(payload))).toJson();
      case MethodName.MessageApprovePlan:
        return (await this.engine.approvePlanAsync(MessageIdParams.fromJson(payload))).toJson();
      case MethodName.ChatCancel: {
        const params = ChatCancelParams.fromJson(payload);
        const chat = new ChatIdParams(params.chatId);
        if (!params.unsentOnly)
          return (await this.engine.cancelChatAsync(chat, RequestDispatcher.senderTokenOf(payload))).map(t => t.toJson());
        this.engine.takeUnsentBack(chat, params.sendId);
        return [];
      }
      case MethodName.RunningRepliesStop:
        return (await this.engine.stopRunningAsync(MessageIdsParams.fromJson(payload))).map(t => t.toJson());
      case MethodName.WaitingMessageAdd:
        return (await this.engine.addWaitingAsync(WaitingMessageAddParams.fromJson(payload), false, signal)).toJson();
      case MethodName.WaitingMessageList: {
        const params = WaitingListParams.fromJson(payload);
        return (await this.engine.listWaitingAsync(new ChatIdParams(params.chatId))).after(params.afterId).toJson();
      }
      case MethodName.WaitingMessageEdit:
        return (await this.engine.editWaitingAsync(WaitingMessageEditParams.fromJson(payload))).toJson();
      case MethodName.WaitingMessageRemove:
        await this.engine.removeWaitingAsync(WaitingMessageIdParams.fromJson(payload));
        return null;
      case MethodName.WaitingMessageSendNow:
        return (await this.engine.sendWaitingNowAsync(WaitingMessageIdParams.fromJson(payload))).toJson();
      case MethodName.ApprovalList: {
        const params = ApprovalListParams.fromJson(payload);
        return (await this.approvals.listAsync(new ChatIdParams(params.chatId), params.afterId, params.messageId)).map(t => t.toJson());
      }
      case MethodName.ApprovalListPending:
        return (await this.approvals.listPendingAllAsync(undefined, ApprovalPendingParams.fromJson(payload).afterId)).map(t => t.toJson());
      case MethodName.ApprovalContentRead:
        return (await this.approvals.readContentAsync(ApprovalContentReadParams.fromJson(payload))).map(t => t.toJson());
      case MethodName.ApprovalDecide:
        return (await this.engine.decideAsync(ApprovalDecideParams.fromJson(payload))).toJson();
      case MethodName.PlanUsageList:
        return RequestDispatcher.require(this.planUsage, method).list().map(t => t.toJson());
      case MethodName.PlanUsageRead:
        return (await this.kinds.readPlanUsageAsync(PlanUsageParams.fromJson(payload)))?.toJson() ?? null;
      case MethodName.UsageResetUse:
        return this.kinds.useUsageResetAsync(UsageResetParams.fromJson(payload));
      case MethodName.TeammateUsageList:
        return (await this.messages.listTeammateUsageAsync()).map(t => t.toJson());
      case MethodName.TeammateLastReplyList:
        return (await this.messages.listTeammateLastRepliesAsync()).map(t => t.toJson());
      case MethodName.TeammateChatSettingsList:
        return (await this.chats.listTeammateSettingsAsync(TeammateIdParams.fromJson(payload))).map(t => t.toJson());
      case MethodName.ChatReplySettingsList:
        return (await this.engine.listReplySettingsAsync(ChatListParams.fromJson(payload), this.kinds)).map(t => t.toJson());
      case MethodName.RunningSettingsRead:
        return (await this.engine.readRunningSettingsAsync(RunningSettingsParams.fromJson(payload), this.kinds)).toJson();
      case MethodName.TeammateWorkRead:
        return (await this.messages.readTeammateWorkAsync(TeammateIdParams.fromJson(payload).teammateId)).toJson();
      case MethodName.BackgroundTaskList:
        return (await RequestDispatcher.require(this.tasks, method).pageAsync(BackgroundTaskListParams.fromJson(payload))).toJson();
      case MethodName.BackgroundTaskRead:
        return (await RequestDispatcher.require(this.tasks, method).readAsync(BackgroundTaskIdParams.fromJson(payload))).toJson();
      case MethodName.BackgroundTaskStop:
        return (await RequestDispatcher.require(this.tasks, method).stop(BackgroundTaskIdParams.fromJson(payload))).toJson();
      case MethodName.BackgroundTaskClearFinished:
        return (await RequestDispatcher.require(this.tasks, method).clearFinishedAsync(BackgroundTaskClearParams.fromJson(payload))).toJson();
      case MethodName.ReminderList:
        return (await this.engine.listRemindersAsync(ChatIdParams.fromJson(payload))).toJson();
      case MethodName.ReminderCancel:
        return (await this.engine.cancelReminderAsync(ReminderCancelParams.fromJson(payload))).toJson();
      case MethodName.WorkCheckList:
        return (await this.engine.listWorkChecksAsync(ChatIdParams.fromJson(payload))).toJson();
      case MethodName.WorkCheckRead:
        return (await this.engine.readWorkCheckAsync(MessageIdParams.fromJson(payload))).toJson();
      case MethodName.WorkCheckChanges:
        return (await this.engine.readWorkCheckChangesAsync(MessageIdParams.fromJson(payload))).toJson();
      case MethodName.WorkCheckStart:
        return (await this.engine.startWorkCheckAsync(WorkCheckStartParams.fromJson(payload))).toJson();
      case MethodName.WorkCheckStop:
        await this.engine.stopWorkCheckAsync(MessageIdParams.fromJson(payload));
        return null;
      case MethodName.WorkCheckAccept:
        return (await this.engine.acceptWorkCheckAsync(WorkCheckAcceptParams.fromJson(payload)))?.toJson() ?? null;
      case MethodName.WorkCheckSendBack:
        await this.engine.sendWorkBackAsync(WorkCheckSendBackParams.fromJson(payload));
        return null;
      case MethodName.PrivateFolderList:
        return (await this.engine.listPrivateFoldersAsync()).toJson();
      case MethodName.PrivateFolderRemove:
        await this.engine.removePrivateFolderAsync(PrivateFolder.fromJson(payload));
        return null;
      case MethodName.PrivateFolderAdd:
        await this.engine.addPrivateFoldersAsync(PrivateFoldersParams.fromJson(payload));
        return null;
      case MethodName.PrivateFolderKeep:
        await this.engine.keepPrivateFolderAsync(PrivateFolder.fromJson(payload));
        return null;
      case MethodName.PrivateFolderFree:
        await this.engine.freePrivateFolderAsync(PrivateFolder.fromJson(payload));
        return null;
      case MethodName.OwnReminderList:
        return (await this.engine.listOwnRemindersAsync(OwnReminderListParams.fromJson(payload))).toJson();
      case MethodName.OwnReminderCancel:
        return (await this.engine.cancelOwnReminderAsync(OwnReminderCancelParams.fromJson(payload))).toJson();
      case MethodName.PlanClearFinished: {
        const chatId = ChatIdParams.fromJson(payload).chatId;
        const chat = await this.chats.findAsync(chatId);
        if (Object.isNull(chat))
          throw new ServiceException(ErrorCode.NotFound, Resources.chatNotFound, [chatId]);
        const cleared = await this.messages.clearFinishedPlansAsync(chat);
        if (cleared.messageIds.length > 0)
          this.publish(new Event(EventName.PlansCleared, cleared.toJson()));
        return cleared.toJson();
      }
      case MethodName.SubAgentStart:
        return (await this.engine.startSubAgentAsync(SubAgentStartParams.fromJson(payload))).toJson();
      case MethodName.SubAgentWait:
        return (await this.engine.waitSubAgents(SubAgentWaitParams.fromJson(payload))).toJson();
      case MethodName.SubAgentStop:
        return (await this.engine.stopSubAgent(SubAgentStopParams.fromJson(payload))).toJson();
      case MethodName.PersonAnswer:
        await this.engine.answerPersonAsync(PersonAnswerParams.fromJson(payload));
        return null;
      case MethodName.WaitingMessagesTake:
        return (await this.engine.takeWaitingAsync(WaitingMessagesTakeParams.fromJson(payload))).toJson();
      case MethodName.PersonFlagList:
        return new PersonFlagList(await RequestDispatcher.require(this.personFlags, method).listAsync()).toJson();
      case MethodName.PersonFlagAdd: {
        const params = PersonFlagAddParams.fromJson(payload);
        const reply = this.engine.runningReplyOf(params.senderToken);
        return (await RequestDispatcher.require(this.personFlags, method).addAsync(reply, params.line, params.suggestedAnswer)).toJson();
      }
      case MethodName.PersonFlagRemove: {
        const params = PersonFlagRemoveParams.fromJson(payload);
        await RequestDispatcher.require(this.personFlags, method).removeAsync(this.engine.runningReplyOf(params.senderToken), params.flagId);
        return null;
      }
      case MethodName.PersonFlagDone:
        await RequestDispatcher.require(this.personFlags, method).endAsync(PersonFlagIdParams.fromJson(payload));
        return null;
      case MethodName.NotPutBackList:
        return new NotPutBackList(await RequestDispatcher.require(this.notPutBack, method).listAsync()).toJson();
      case MethodName.NotPutBackDone:
        await RequestDispatcher.require(this.notPutBack, method).endAsync(NotPutBackDoneParams.fromJson(payload));
        return null;
      case MethodName.CommandStart:
        return (await this.engine.startCommandAsync(CommandStartParams.fromJson(payload), signal)).toJson();
      case MethodName.WindowFocused:
        RequestDispatcher.require(this.windows, method).focus(WindowFocusedParams.fromJson(payload));
        return null;
      case MethodName.WindowClosed:
        RequestDispatcher.require(this.windows, method).close(WindowIdParams.fromJson(payload));
        return null;
      case MethodName.WindowReload:
        RequestDispatcher.require(this.windows, method).reload(WindowIdParams.fromJson(payload));
        return null;
      case MethodName.PanelAnswered:
        RequestDispatcher.require(this.windows, method).answer(PanelAnsweredParams.fromJson(payload));
        return null;
      default:
        throw new ServiceException(ErrorCode.UnknownMethod, Resources.formatUnknownMethod(method), [method]);
    }
  }

  private async exactCreateAsync(params: TeammateCreateParams): Promise<TeammateCreateParams> {
    return new TeammateCreateParams(params.name, params.role, params.providerId, params.harness, await this.kinds.exactModelAsync(params.providerId, params.model),
      params.effort, params.speed, params.mode, params.contextWindow, params.usageHandOffs, params.sustain, await this.exactFallbacksAsync(params.fallbacks),
      params.resetsSoonestFirst, params.temporary);
  }

  private async exactTeammateAsync(teammateId: string): Promise<Teammate | null> {
    const saved = await this.teammates.findAsync(teammateId);
    if (Object.isNull(saved))
      return null;
    const model = await this.kinds.exactModelAsync(saved.providerId, saved.model);
    return MovingModels.keptTeammate(saved, model, await this.exactFallbacksAsync(saved.fallbacks), saved.updatedAt);
  }

  private async exactUpdateAsync(params: TeammateUpdateParams, ownProviderId: string): Promise<TeammateUpdateParams> {
    const model = Object.isUndefined(params.model) ? undefined : await this.kinds.exactModelAsync(params.providerId ?? ownProviderId, params.model);
    const fallbacks = Object.isUndefined(params.fallbacks) ? undefined : await this.exactFallbacksAsync(params.fallbacks);
    const edits: TeammateFallbackEdit[] = [];
    for (const edit of params.fallbackEdits)
      edits.push(new TeammateFallbackEdit(edit.from, await this.exactFallbackAsync(edit.to)));
    return new TeammateUpdateParams(params.teammateId, params.name, params.role, params.providerId, params.harness, model, params.effort, params.speed, params.mode,
      params.expectedProviderId, params.contextWindow, params.usageHandOffs, params.sustain, fallbacks, params.resetsSoonestFirst, edits);
  }

  private async exactFallbacksAsync(fallbacks: readonly TeammateFallback[]): Promise<readonly TeammateFallback[]> {
    const exact: TeammateFallback[] = [];
    for (const fallback of fallbacks)
      exact.push(await this.exactFallbackAsync(fallback));
    return exact;
  }

  private async exactFallbackAsync(fallback: TeammateFallback): Promise<TeammateFallback> {
    return new TeammateFallback(fallback.providerId, await this.kinds.exactModelAsync(fallback.providerId, fallback.model), fallback.effort);
  }

  private async requireOffered(providerId: string, ownModel: string | null, settings: ChatMemberSettings): Promise<void> {
    const provider = await this.providers.findAsync(providerId);
    if (Object.isNull(provider) || !provider.enabled || [settings.model, settings.effort, settings.speed].every(t => Object.isNull(t)))
      return;
    const list = await this.kinds.modelCatalogAsync(new ProviderListModelsParams(provider.kind, provider.id)).catch(() => null);
    const refusal = Object.isNull(list) ? null : OfferedSettings.settingRefusalOf(provider.label, list, ownModel, settings);
    if (!Object.isNull(refusal))
      throw new ServiceException(ErrorCode.InvalidParams, refusal.reason, [refusal.field]);
  }

  private narrowedLaunches(params: TeammateUpdateParams, updated: Teammate): Teammate {
    if (!Object.isUndefined(params.mode) || !Object.isUndefined(params.providerId))
      this.engine.cancelTeammateLaunches(params.teammateId);
    return updated;
  }

  private async requireContextWindow(providerId: string, model: string | null, contextWindow: number | null): Promise<void> {
    const provider = await this.providers.findAsync(providerId);
    if (Object.isNull(contextWindow) || Object.isNull(provider))
      return;
    const list = await this.kinds.modelCatalogAsync(new ProviderListModelsParams(provider.kind, provider.id));
    const windows = ProviderModel.findIn(list.models, model)?.contextWindows ?? null;
    if (Object.isNull(windows))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.contextWindowUnavailable, [ProtocolResources.contextWindowField]);
    if (!windows.allows(contextWindow))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatContextWindowOutOfBounds(contextWindow,
        RequestDispatcher.windowNameOf(windows.minimum), RequestDispatcher.windowNameOf(windows.maximum)), [ProtocolResources.contextWindowField]);
  }

  private static senderTokenOf(payload: JsonValue): string | null {
    const reader = JsonReader.fromValue(payload);
    return reader.hasField(ProtocolResources.senderTokenField) ? reader.readNonBlankString(ProtocolResources.senderTokenField) : null;
  }

  private static windowNameOf(tokens: number | null): string | null {
    return Object.isNull(tokens) ? null : ProviderContextWindows.nameOf(tokens);
  }

  private async requireSustain(providerId: string, model: string | null, effort: string | null, sustain: boolean,
    fallbacks: readonly TeammateFallback[], usageHandOffs: readonly string[], kept: readonly TeammateFallback[]): Promise<void> {
    const own = await this.providers.findAsync(providerId);
    const ownKind = Object.isNull(own) ? null : this.kindOf(own.kind);
    const unread = Object.isNull(own) || Object.isNull(own.serverAddress) ? null : own.label;
    const ownUnread = ownKind?.reportsLimits === false ? ownKind.displayName : unread;
    if (sustain && !Object.isNull(ownUnread))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatSustainLimitsUnread(ownUnread), [ProtocolResources.sustainField]);
    if (usageHandOffs.length > 0 && !Object.isNull(ownUnread))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatSustainLimitsUnread(ownUnread), [ProtocolResources.usageHandOffsField]);
    const entries = [new TeammateFallback(providerId, model, effort), ...fallbacks];
    for (const [index, entry] of fallbacks.entries()) {
      const number = index + 2;
      const provider = await this.providers.findAsync(entry.providerId);
      if (Object.isNull(provider))
        throw new ServiceException(ErrorCode.NotFound, Resources.sustainEntryProviderMissing, [ProtocolResources.fallbacksField]);
      const kind = this.kindOf(provider.kind);
      const kindName = kind?.displayName ?? provider.kind;
      if (kind?.reportsLimits !== true || !Object.isNull(provider.serverAddress))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatSustainEntryLimitsUnread(number, kindName), [ProtocolResources.fallbacksField]);
      const list = provider.enabled ? await this.kinds.modelCatalogAsync(new ProviderListModelsParams(provider.kind, provider.id)) : null;
      const listed = Object.isNull(entry.model) || Object.isNull(list) ? undefined : ProviderModel.findIn(list.models, entry.model);
      const isSameModel = (other: TeammateFallback): boolean => other.providerId === entry.providerId && other.model === entry.model;
      const isKept = fallbacks.slice(0, index).filter(isSameModel).length < kept.filter(isSameModel).length;
      if (!isKept && !Object.isNull(entry.model) && !Object.isNull(list) && !list.partial && Object.isUndefined(listed))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatSustainEntryModelUnlisted(entry.model, kindName), [ProtocolResources.fallbacksField]);
      const earlier = entries.findIndex(t => t.equals(entry)) + 1;
      if (earlier < number)
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatSustainEntryRepeated(number, earlier, `${kindName} · ${provider.label}`,
          listed?.displayName ?? entry.model, Object.isNull(entry.effort) ? null : listed?.effortNames[entry.effort] ?? null, entry.effort),
          [ProtocolResources.fallbacksField]);
    }
  }

  private kindOf(kind: string): ProviderKind | null {
    return this.kinds.list().find(t => t.id === kind) ?? null;
  }

  private async releasedAsync(adding: Promise<ProviderKind>): Promise<JsonValue> {
    const added = await adding;
    await this.engine.releaseHeldAsync();
    return added.toJson();
  }

  private async regatedAsync<T>(teammateId: string, chatId: string | null, change: () => Promise<T>): Promise<T> {
    this.engine.modeChanged(teammateId, chatId);
    const changed = await change();
    await this.engine.regateAsync(teammateId, chatId);
    return changed;
  }

  private async publishDeletedAsync(chatIds: readonly string[], releaseAsync: () => Promise<void>): Promise<void> {
    await this.cleanUpAsync(() => this.tasks?.forget(chatIds));
    await this.cleanUpAsync(() => this.engine.forgetAsync(chatIds));
    const savingGrants = this.cleanUpAsync(() => this.computerUseGrants?.forgetAsync(chatIds));
    for (const chatId of chatIds)
      this.publish(new Event(EventName.ChatDeleted, new ChatIdParams(chatId).toJson()));
    await this.cleanUpAsync(releaseAsync);
    await savingGrants;
  }

  private async organizeAsync(organization: IOrganizationService, method: string, payload: JsonValue): Promise<JsonValue> {
    switch (method) {
      case MethodName.OrganizationList:
        return (await organization.listAsync()).map(t => t.toJson());
      case MethodName.OrganizationCreate: {
        const created = await organization.createOrganizationAsync(OrganizationCreateParams.fromJson(payload));
        this.publish(new Event(EventName.OrganizationChanged, created.toJson()));
        return created.toJson();
      }
      case MethodName.OrganizationUpdate: {
        const params = OrganizationUpdateParams.fromJson(payload);
        await organization.updateOrganizationAsync(params);
        return await this.publishOrganizationAsync(organization, params.organizationId);
      }
      case MethodName.OrganizationMove: {
        const params = OrganizationMoveParams.fromJson(payload);
        for (const organizationId of await organization.moveOrganizationAsync(params))
          await this.publishOrganizationAsync(organization, organizationId);
        return (await organization.findAsync(params.organizationId))?.toJson() ?? null;
      }
      case MethodName.OrganizationDelete: {
        const params = OrganizationIdParams.fromJson(payload);
        await organization.deleteOrganizationAsync(params);
        this.publish(new Event(EventName.OrganizationRemoved, params.toJson()));
        return null;
      }
      case MethodName.OrganizationLayoutRead:
        return await organization.readLayoutAsync(OrganizationIdParams.fromJson(payload));
      case MethodName.OrganizationLayoutSave: {
        const params = OrganizationLayoutSaveParams.fromJson(payload);
        const layout = await organization.saveLayoutAsync(params);
        this.publish(new Event(EventName.OrganizationLayoutUpdated, params.toJson()));
        return layout;
      }
      case MethodName.DepartmentCreate: {
        const params = DepartmentCreateParams.fromJson(payload);
        const department = await organization.createAsync(params);
        await this.publishOrganizationAsync(organization, params.organizationId);
        if (!Object.isNull(params.leaderId))
          this.publish(new Event(EventName.StateInvalidated, null));
        return department.toJson();
      }
      case MethodName.DepartmentUpdate: {
        const params = DepartmentUpdateParams.fromJson(payload);
        const department = await organization.updateAsync(params);
        await this.publishOrganizationAsync(organization, params.organizationId);
        if (!Object.isNullOrUndefined(params.leaderId))
          this.publish(new Event(EventName.StateInvalidated, null));
        return department.toJson();
      }
      case MethodName.DepartmentMove: {
        const params = DepartmentMoveParams.fromJson(payload);
        const department = await organization.moveAsync(params);
        await this.publishOrganizationAsync(organization, params.organizationId);
        return department.toJson();
      }
      case MethodName.DepartmentDelete: {
        const params = DepartmentIdParams.fromJson(payload);
        await organization.deleteAsync(params);
        await this.publishOrganizationAsync(organization, params.organizationId);
        this.publish(new Event(EventName.StateInvalidated, null));
        return null;
      }
      case MethodName.NodeTypeCreate: {
        const params = NodeTypeCreateParams.fromJson(payload);
        const type = await organization.createNodeTypeAsync(params);
        await this.publishOrganizationAsync(organization, params.organizationId);
        return type.toJson();
      }
      case MethodName.NodeTypeUpdate: {
        const params = NodeTypeUpdateParams.fromJson(payload);
        const type = await organization.updateNodeTypeAsync(params);
        await this.publishOrganizationAsync(organization, params.organizationId);
        return type.toJson();
      }
      case MethodName.NodeTypeDelete: {
        const params = NodeTypeIdParams.fromJson(payload);
        await organization.deleteNodeTypeAsync(params);
        await this.publishOrganizationAsync(organization, params.organizationId);
        return null;
      }
      case MethodName.TeammatePlace: {
        const params = TeammatePlaceParams.fromJson(payload);
        const isBack = await organization.placeAsync(params);
        await this.publishOrganizationAsync(organization, params.organizationId);
        if (isBack || Object.isNull(params.parent))
          this.publish(new Event(EventName.StateInvalidated, null));
        return null;
      }
      default: {
        const params = DepartmentMemberSetParams.fromJson(payload);
        const isBack = await organization.setMemberAsync(params);
        await this.publishOrganizationAsync(organization, params.organizationId);
        if (isBack)
          this.publish(new Event(EventName.StateInvalidated, null));
        return null;
      }
    }
  }

  private async publishOrganizationAsync(organization: IOrganizationService, organizationId: string): Promise<JsonValue> {
    const found = await organization.findAsync(organizationId);
    if (Object.isNull(found))
      return null;
    const json = found.toJson();
    this.publish(new Event(EventName.OrganizationChanged, json));
    return json;
  }

  private async cleanUpAsync(step: () => Promise<void> | void): Promise<void> {
    try {
      await step();
    }
    catch (error) {
      this.log?.write(Resources.formatDeleteCleanupFailed(Resources.formatFailureReason(error)));
    }
  }

  private publish(event: Event): void {
    this.events?.publish(event);
  }

  private async requireProjectAsync(projectId: string): Promise<Project> {
    const project = await this.projects.findAsync(projectId);
    if (Object.isNull(project))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatProjectNotFound(projectId), [projectId]);
    return project;
  }

  private static require<T>(service: T | null, method: string): T {
    if (Object.isNull(service))
      throw new ServiceException(ErrorCode.UnknownMethod, Resources.formatUnknownMethod(method), [method]);
    return service;
  }
}
