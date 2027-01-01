/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { isAbsolute, join, relative } from "node:path";
import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import {
  type AccountOrder,
  AuthStatus,
  ChatMemberParams,
  RequestedSettings,
  Teammate,
  TeammateFallback,
  TeammateUpdateParams,
  type TeammateMoveResult,
  type TeammateMoveToParams,
  AttachmentContent,
  AttachmentInput,
  type AttachmentReadParams,
  type LinkedFolderListParams,
  type LinkedFileReadParams,
  type LinkedFile,
  LinkedPaths,
  Approval,
  type ApprovalDecideParams,
  type Chat,
  ChatCreateParams,
  ChatResponderParams,
  ChatIdParams,
  type ChatListParams,
  type ChatReplySettings,
  type RunningSettings,
  type RunningSettingsParams,
  type ChatRemindersPayload,
  type ChatArchiveParams,
  type ChatWork,
  type OwnReminderCancelParams,
  type OwnReminderListParams,
  type PrivateFolder,
  type PrivateFoldersParams,
  type PrivateFoldersPayload,
  type ReminderCancelParams,
  type WorkCheck,
  type WorkCheckChanges,
  type WorkCheckOptions,
  type WorkCheckSendBackParams,
  type WorkChecksPayload,
  type WorkCheckAcceptParams,
  type WorkCheckStartParams,
  type ChatRewindParams,
  ChatRewindResult,
  type ChatRewindScope,
  DetailEventPayload,
  DetailKind,
  type Draft,
  ErrorCode,
  Event,
  EventName,
  Message,
  type MessageAttachment,
  MessageAuthor,
  MessageDelivery,
  MessageDetail,
  MessageIdParams,
  MessageListParams,
  type MessageIdsParams,
  MessageSendAbandonedPayload,
  MessageSendingPayload,
  MessageSendParams,
  MessageSendOutcome,
  type MessageSendResult,
  MessageSender,
  MessageStatus,
  type ChatPlaceParams,
  ChatSessionResetParams,
  type CommandMoveParams,
  type ChatMemberModeParams,
  ChatMemberSettings,
  ChatMemberSettingsParams,
  type ChatMember,
  OrganizationChat,
  type OrganizationReportParams,
  type PersonAnswerParams,
  type ReportCommandMoveParams,
  type CommandMoveResult,
  type ChatStoppedReply,
  type Project,
  Provenance,
  ModelNames,
  type ProviderMode,
  ProviderModel,
  ProviderModelList,
  type McpToolCallParams,
  type McpToolListParams,
  ReplyPlan,
  type SenderAutomation,
  SenderEnvironment,
  Resources as ProtocolResources,
  type Provider,
  type ProviderIdParams,
  type ProviderRemovalEffect,
  type ProviderUpdateParams,
  type WrittenImageReadParams,
  WrittenImageReader,
  SubAgent,
  type SubAgentStartParams,
  SubAgentStatus,
  type SubAgentStopParams,
  type SubAgentWaitParams,
  SteerHold,
  type BackgroundTask,
  WaitingMessage,
  WaitingMessageAddParams,
  type WaitingMessageEditParams,
  type WaitingMessageIdParams,
  WaitingMessagesPayload,
  WaitingMessagesTaken,
  type WaitingMessagesTakeParams,
  type CommandStartParams,
  SubAgentWaitResult,
  InstructionKey,
  WrittenTime
} from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import { FolderState } from "../../enums/folder-state.js";
import { ModeGatePath } from "../../enums/mode-gate-path.js";
import { PermissionAnswer } from "../../enums/permission-answer.js";
import { ReplyInProgressException } from "../../exceptions/reply-in-progress.exception.js";
import type { IApprovalsService } from "../../interfaces/i-approvals.service.js";
import type { IBackgroundTasksService } from "../../interfaces/i-background-tasks.service.js";
import type { ICheckpointsService } from "../../interfaces/i-checkpoints.service.js";
import type { ICommandStarter } from "../../interfaces/i-command-starter.js";
import type { IPlanUsageService } from "../../interfaces/i-plan-usage.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { IChatEngine } from "../../interfaces/i-chat-engine.js";
import type { ILastingWorkSource } from "../../interfaces/i-lasting-work-source.js";
import type { IOpenedFile } from "../../interfaces/i-opened-file.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IKnownModels } from "../../interfaces/i-known-models.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IReplyTurnsCallbacks } from "../../interfaces/i-reply-turns-callbacks.js";
import type { ISendPlannerCallbacks } from "../../interfaces/i-send-planner-callbacks.js";
import type { IUrgentSendsCallbacks } from "../../interfaces/i-urgent-sends-callbacks.js";
import type { IOutsideMessages } from "../../interfaces/i-outside-messages.js";
import type { IPermissionAsker } from "../../interfaces/i-permission-asker.js";
import type { ISenderCommands } from "../../interfaces/i-sender-commands.js";
import type { ISenderSends } from "../../interfaces/i-sender-sends.js";
import type { ISenderTokens } from "../../interfaces/i-sender-tokens.js";
import type { IProjectsService } from "../../interfaces/i-projects.service.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { ISharedMcpServersService } from "../../interfaces/i-shared-mcp-servers.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { ITurnToolSessions } from "../../interfaces/i-turn-tool-sessions.js";
import { AutomationMode } from "../../models/automation-mode.js";
import { AutomationModes } from "../../models/automation-modes.js";
import type { AutomationSend } from "../../models/automation-send.js";
import type { AutomationUsage } from "../../models/automation-usage.js";
import type { IAutomationEngine } from "../../interfaces/i-automation-engine.js";
import { AnswerLimit } from "../../models/answer-limit.js";
import type { ActiveRun } from "../../models/active-run.js";
import type { CommandAsk } from "../../models/command-ask.js";
import { GroupPlace } from "../../models/group-place.js";
import { Guid } from "../../models/guid.js";
import { ManagerChat } from "../../models/manager-chat.js";
import { MemberSettingsChange } from "../../models/member-settings-change.js";
import { MemberSettingsLine } from "../../models/member-settings-line.js";
import { SessionChangedLine } from "../../models/session-changed-line.js";
import { LoweredMode } from "../../models/lowered-mode.js";
import { UpdatedTeammate } from "../../models/updated-teammate.js";
import { UsageLimit } from "../../models/usage-limit.js";
import { ModeCeiling } from "../../models/mode-ceiling.js";
import { MovedTeammate } from "../../models/moved-teammate.js";
import { OfferedChoice } from "../../models/offered-choice.js";
import { OfferedSettings } from "../../models/offered-settings.js";
import type { OutsideReply } from "../../models/outside-reply.js";
import { PermissionAsk } from "../../models/permission-ask.js";
import type { PlacedMessage } from "../../models/placed-message.js";
import { EndedSession } from "../../models/ended-session.js";
import { SavingSend } from "../../models/saving-send.js";
import { AutomationStart } from "./automation-start.js";
import { DeliveredWake } from "../../models/delivered-wake.js";
import { PlanApproval } from "../../models/plan-approval.js";
import { ReplyProvenance } from "../../models/reply-provenance.js";
import { ReplyEnding } from "../../models/reply-ending.js";
import { ReplyStep } from "../../models/reply-step.js";
import { ReplyStop } from "../../models/reply-stop.js";
import { ReplyWork } from "../../models/reply-work.js";
import { RunningReply } from "../../models/running-reply.js";
import { ReportedSharedMcpFailures } from "../../models/reported-shared-mcp-failures.js";
import { SendAsk } from "../../models/send-ask.js";
import { SettledWork } from "../../models/settled-work.js";
import { SharedMcpSelection } from "../../models/shared-mcp-selection.js";
import { ParticipantContext } from "./participant-context.js";
import { ChatWake } from "../../models/chat-wake.js";
import { PrivateFolders } from "../checks/private-folders.js";
import { WorkChecks } from "../checks/work-checks.js";
import { AccountMoves } from "./account-moves.js";
import { AttachmentStore } from "./attachment-store.js";
import { DefaultNotes } from "../teammates/default-notes.js";
import { UsedTeammates } from "../teammates/used-teammates.js";
import { ChatHeirs } from "./chat-heirs.js";
import { ChatWakes } from "./chat-wakes.js";
import { BusyTimes } from "./busy-times.js";
import { ChildRuns } from "./child-runs.js";
import { LastingWorks } from "./lasting-works.js";
import { ModeGate } from "./mode-gate.js";
import { OrganizationChats } from "./organization-chats.js";
import { OwedComparisons } from "./owed-comparisons.js";
import { OwnCompactions } from "./own-compactions.js";
import { ProviderRemovals } from "./provider-removals.js";
import { ReplyOrigins } from "./reply-origins.js";
import { ReplyPlaces } from "./reply-places.js";
import { ReplyStops } from "./reply-stops.js";
import { ReplySettingsReader } from "./reply-settings.reader.js";
import { ReplySustain } from "./reply-sustain.js";
import { ReplyTurns } from "./reply-turns.js";
import { OwedWakes } from "./owed-wakes.js";
import { RestoreSettlement } from "./restore-settlement.js";
import { RunKeeper } from "./run-keeper.js";
import { ChatWorkReader } from "./chat-work.reader.js";
import { RunningWork } from "./running-work.js";
import { UnreachedLines } from "./unreached-lines.js";
import { UrgentSends } from "./urgent-sends.js";
import { WaitingNotes } from "./waiting-notes.js";
import { UsageHandOffs } from "./usage-hand-offs.js";
import { SavingSends } from "./saving-sends.js";
import { SendPlanner } from "./send-planner.js";
import { TeammateHandOffs } from "./teammate-hand-offs.js";
import { ReplyAccounts } from "./reply-accounts.js";
import { TeammateReplies } from "./teammate-replies.js";
import { WakeTurns } from "./wake-turns.js";
import { WorkFolders } from "./work-folders.js";
import { WaitingSends } from "./waiting-sends.js";
import { FileSystemErrors } from "./file-system-errors.js";
import { ProjectImageReader } from "./project-image.reader.js";
import { SharedImages } from "./shared-images.js";
import { TeammateCommand } from "../../models/teammate-command.js";
import { WorkFolder } from "../../models/work-folder.js";
import { JsonObjects } from "../../models/json-objects.js";
import type { KeptReply } from "../../models/kept-reply.js";
import type { LastingWork } from "../../models/lasting-work.js";
import { LostWake } from "../../models/lost-wake.js";
import { LostWakes } from "../../models/lost-wakes.js";
import { ReplyMode } from "../../models/reply-mode.js";
import { SendAllowance } from "../../models/send-allowance.js";
import { StoppedReply } from "../../models/stopped-reply.js";
import { StoppedSubAgents } from "../../models/stopped-sub-agents.js";
import { WakeReach } from "../../models/wake-reach.js";
import { WakeStart } from "../../models/wake-start.js";
import { ReadProgress } from "../../models/read-progress.js";
import { WrittenImageFolder } from "../../models/written-image-folder.js";
import { WrittenImagePlaces } from "../../models/written-image-places.js";
import { TurnDetail } from "../../models/turn-detail.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { DatabaseDamage } from "../messages/database-damage.js";
import { NodeTimer } from "../node-timer.js";
import { AccountLimits } from "../sustain/account-limits.js";
import { SharedSteps } from "../shared-steps.js";
import { AccountOrders } from "../sustain/account-orders.js";
import { SustainRouter } from "../sustain/sustain-router.js";
import { SustainAttempts } from "../sustain/sustain-attempts.js";
import { HandoverSummaries } from "../sustain/handover-summaries.js";
import { OrganizationService } from "../organization/organization.service.js";
import { ChatAccountConsent } from "../shared-mcp-servers/chat-account-consent.js";
import { GitHubAccountAsks } from "../shared-mcp-servers/github-account-asks.js";
import { EngineServices } from "./engine-services.js";
import { FailedSession } from "./failed-session.js";
import { FolderLeaves } from "./folder-leaves.js";
import { KeptModels } from "./kept-models.js";
import { KeptReplies } from "./kept-replies.js";
import { KeptSessions } from "./kept-sessions.js";
import { McpToolCalls } from "./mcp-tool-calls.js";
import { OutsideMessages } from "./outside-messages.js";
import { PermissionAsks } from "./permission-asks.js";
import { ReplyPictures } from "./reply-pictures.js";
import { FileWithin } from "../projects/file-within.js";
import { ChatTitles } from "./chat-titles.js";
import { ModeGateCeiling } from "../../models/mode-gate-ceiling.js";
import { ModeGateItem } from "../../models/mode-gate-item.js";
import { ModeLevels } from "../../models/mode-levels.js";
import { PlanFirstGate } from "./plan-first-gate.js";
import { ReadOnlyLaunch } from "./read-only-launch.js";
import { ReplyOrder } from "./reply-order.js";
import { ReplyRun } from "./reply-run.js";
import { TurnMemories } from "./turn-memories.js";
import { TurnState } from "./turn-state.js";
import { ReminderClock } from "./reminder-clock.js";
import { SessionReminders } from "./session-reminders.js";
import { ReplyCheckpoints } from "./reply-checkpoints.js";
import { StoppedCommands } from "./stopped-commands.js";

export class ChatEngine implements IAutomationEngine, IChatEngine, ILastingWorkSource, IOutsideMessages, IPermissionAsker, ISenderCommands, ISenderSends,
  ISenderTokens {
  private readonly adoptedSenders: Map<ReplyWork, string> = new Map();
  private readonly teammates: ITeammatesService;
  private readonly sharedFailures: ReportedSharedMcpFailures = new ReportedSharedMcpFailures();
  private readonly gitHubAccountAsks: GitHubAccountAsks = new GitHubAccountAsks();
  private readonly state: TurnState = new TurnState();
  private readonly memories: TurnMemories;
  private readonly places: ReplyPlaces;
  private readonly completions: Map<string, Promise<void>> = new Map();
  private readonly keptModels: KeptModels;
  private readonly followed: Map<ReplyWork, Promise<ReplyRun>> = new Map();
  private readonly lastRuns: WeakMap<ReplyWork, ReplyRun> = new WeakMap();
  private readonly stoppedCommands: StoppedCommands = new StoppedCommands();
  private readonly reminders: SessionReminders;
  private readonly timer: ITimer;
  private readonly reminderClock: ReminderClock;
  private readonly restoreSettlement: RestoreSettlement;
  private readonly replyHops: Map<string, Map<string, ReplyStep>> = new Map();
  private readonly restrictions: Map<string, number> = new Map();
  private restrictionCount: number = 0;
  private restrictedEverywhere: number = 0;
  private readonly wakes: ChatWakes;
  private readonly context: DatabaseContext;
  private readonly projects: IProjectsService;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly approvals: IApprovalsService;
  private readonly providers: IProvidersService;
  private readonly registry: ProviderKindRegistry;
  private readonly modeGate: ModeGate;
  private readonly events: IEventSink;
  private readonly attachments: AttachmentStore;
  private readonly sharedImages: SharedImages;
  private readonly readHopLimit: () => number;
  private readonly readTurnLimit: () => number;
  private readonly log: ILog | null;
  private readonly tasks: IBackgroundTasksService | null;
  private readonly planUsage: IPlanUsageService | null;
  private readonly sharedServers: ISharedMcpServersService | null;
  private readonly checkpoints: ReplyCheckpoints | null;
  private readonly titles: ChatTitles;
  private readonly outside: OutsideMessages;
  private readonly organization: OrganizationService;
  private readonly toolCalls: McpToolCalls;
  private readonly permissions: PermissionAsks;
  private readonly keptSessions: KeptSessions;
  private readonly folderLeaves: FolderLeaves;
  private readonly waitingSends: WaitingSends;
  private readonly childRuns: ChildRuns;
  private readonly runningWork: RunningWork;
  private readonly chatWork: ChatWorkReader;
  private readonly owedWakes: OwedWakes;
  private readonly replyOrigins: ReplyOrigins;
  private readonly lastingWorks: LastingWorks;
  private readonly privateFolders: PrivateFolders;
  private readonly workChecks: WorkChecks;
  private readonly organizationChats: OrganizationChats;
  private readonly summaries: HandoverSummaries;
  private readonly ownCompactions: OwnCompactions;
  private readonly replyStops: ReplyStops;
  private readonly keptReplies: KeptReplies;
  private readonly owedComparisons: OwedComparisons;
  private readonly savingSends: SavingSends;
  private readonly replySustain: ReplySustain;
  private readonly replySettings: ReplySettingsReader;
  private readonly replyTurns: ReplyTurns;
  private readonly sendPlanner: SendPlanner;
  private readonly teammateHandOffs: TeammateHandOffs;
  private readonly accounts: ReplyAccounts;
  private readonly questionRouter: SustainRouter;
  private readonly orders: AccountOrders;
  private readonly teammateReplies: TeammateReplies;
  private readonly urgentSends: UrgentSends;
  private readonly waitingNotes: WaitingNotes;
  private readonly accountMoves: AccountMoves;
  private readonly providerRemovals: ProviderRemovals;
  private readonly usageHandOffs: UsageHandOffs;
  private readonly wakeTurns: WakeTurns;
  private readonly workFolders: WorkFolders;
  private readonly replyPictures: ReplyPictures;
  private readonly stoppingReads: AbortController = new AbortController();
  private readonly heirs: ChatHeirs;
  private readonly sendingChats: Set<string> = new Set();
  private readonly refusedSends: Set<string> = new Set();
  private readonly resumingChats: Set<string> = new Set();
  private readonly background: Set<Promise<void>> = new Set();

  public constructor(
    context: DatabaseContext,
    projects: IProjectsService,
    chats: IChatsService,
    messages: IMessagesService,
    approvals: IApprovalsService,
    providers: IProvidersService,
    teammates: ITeammatesService,
    registry: ProviderKindRegistry,
    events: IEventSink,
    attachments: AttachmentStore | null = null,
    readHopLimit: () => number = () => Resources.defaultHopLimit,
    log: ILog | null = null,
    readCommand: () => Promise<TeammateCommand | null> = () => Promise.resolve(new TeammateCommand(Resources.defaultCommand)),
    tasks: IBackgroundTasksService | null = null,
    planUsage: IPlanUsageService | null = null,
    tools: ITurnToolSessions | null = null,
    checkpoints: ICheckpointsService | null = null,
    sharedServers: ISharedMcpServersService | null = null,
    sharedImages: SharedImages | null = null,
    commandStarter: ICommandStarter | null = null,
    readTitleModel: () => string = () => String.empty,
    readIdleCompaction: () => boolean = () => true,
    timer: ITimer = new NodeTimer(),
    readTurnLimit: () => number = () => Resources.defaultTurnLimit,
    readMemoryFollowsTeammate: () => boolean = () => true,
    followReturnAsync: ((returned: Promise<void>) => Promise<void>) | null = null,
    models: IKnownModels | null = null) {
    this.context = context;
    this.keptModels = new KeptModels(models, timer);
    this.projects = projects;
    this.chats = chats;
    this.messages = messages;
    this.approvals = approvals;
    this.providers = providers;
    this.teammates = teammates;
    this.registry = registry;
    this.heirs = new ChatHeirs(context, chats, messages, providers, teammates, registry, log, async (chatId, line, transaction) => {
      const placed = await this.insertLineAsync(chatId, line, transaction);
      return () => this.places.tellInserted(placed);
    });
    this.modeGate = new ModeGate(kind => this.registry.get(kind), item => this.modeGateCeilingAsync(item));
    this.events = events;
    this.wakes = new ChatWakes(context, messages, log, () => this.changeWork());
    this.replyOrigins = new ReplyOrigins(messages, this.wakes);
    this.owedWakes = new OwedWakes(t => this.track(t, this.settleWakesAsync(t, [])));
    this.attachments = attachments ?? new AttachmentStore(context.dataDirectory);
    this.sharedImages = sharedImages ?? new SharedImages(join(context.dataDirectory, Resources.sharedImagesDirectoryName), undefined, undefined, undefined, log);
    this.readHopLimit = readHopLimit;
    this.readTurnLimit = readTurnLimit;
    this.log = log;
    try {
      this.sharedImages.clean();
    }
    catch (error) {
      if (!FileSystemErrors.isFileSystemError(error))
        throw error;
      this.log?.write(Resources.formatSharedImagesNotCleaned(Resources.formatFailureKind(error)));
    }
    this.tasks = tasks;
    this.planUsage = planUsage;
    this.sharedServers = sharedServers;
    this.checkpoints = Object.isNull(checkpoints) ? null : new ReplyCheckpoints(checkpoints, timer);
    this.titles = new ChatTitles(chats, providers, registry, events, join(context.dataDirectory, Resources.titleSessionsDirectoryName), readTitleModel,
      () => context.instructionEdits.readTextsAsync(), log);
    this.places = new ReplyPlaces(context, messages, this.wakes, this.state, events);
    this.memories = new TurnMemories(context.dataDirectory, providers, readMemoryFollowsTeammate, log);
    const services = new EngineServices(context, projects, chats, messages, approvals, providers, teammates, registry, events, tools, log,
      this.checkpoints, this.attachments, this.memories, this.places);
    const callbacks: IEngineCallbacks = {
      requireChatAsync: (id, transaction) => this.requireChatAsync(id, transaction),
      goOnAsync: (chatId, chosenId) => this.goOnAsync(chatId, chosenId),
      requireAnswererAsync: chatId => this.requireAnswererAsync(chatId),
      isHeldAsync: chatId => this.isHeldAsync(chatId),
      answeredAsync: (reply, transaction) => this.answeredAsync(reply, transaction),
      requireTeammateAsync: (id, transaction) => this.requireTeammateAsync(id, transaction),
      capEndsTasksAsync: (teammate, chatId, limit) => this.capEndsTasksAsync(teammate, chatId, limit),
      sendMessageAsync: (params, prompt, allowed, signal, outside, commandLine, revoked, queued, place, mark, checkedReplyId) =>
        this.sendPlanner.sendMessageAsync(params, prompt, allowed, signal, outside, commandLine, revoked, queued, place, mark, checkedReplyId),
      toolModeOfAsync: (open, transaction) => this.toolModeOfAsync(open, transaction),
      modeIn: requested => this.modeIn(requested),
      nameOf: reply => this.nameOf(reply),
      isSessionLeft: source => this.keptSessions.isLeft(source.chatId, source.provenance?.nativeSessionId),
      cancelAsync: params => this.cancelAsync(params),
      startedRequestedAsync: (reply, transaction) => this.startedRequestedAsync(reply, transaction),
      currentRequestedAsync: (reply, requested, transaction) => this.currentRequestedAsync(reply, requested, transaction),
      requireMessageAsync: (messageId, transaction) => this.requireMessageAsync(messageId, transaction),
      sendWaitingAsync: chatId => this.waitingSends.sendWaitingAsync(chatId),
      undoSendsAsync: (chatId, transaction) => this.savingSends.undoChatAsync(chatId, transaction),
      keepUnsentAnswerAsync: (params, failure, transaction) => this.waitingSends.keepUnsentAnswerAsync(params, failure, transaction),
      publishWaitingAsync: chatId => this.waitingSends.publishWaitingAsync(chatId),
      findGroup: chatId => this.findGroup(chatId),
      findOpenReplyAsync: chatId => this.savingSends.findOpenReplyAsync(chatId),
      followUrgent: chatId => this.urgentSends.follow(chatId),
      steerableIn: chatId => this.urgentSends.steerableIn(chatId),
      requireWorkFolderAsync: (chat, prepare, transaction) => this.workFolders.requireWorkFolderAsync(chat, prepare, transaction),
      stopForSendAsync: (chatId, group) => this.replyStops.stopForSendAsync(group, t => this.track(chatId, t)),
      isIdleAsync: (chatId, held) => this.isIdleAsync(chatId, undefined, held),
      beginSending: chatId => this.beginSending(chatId),
      endSending: chatId => this.endSending(chatId),
      track: (chatId, work) => this.track(chatId, work),
      settleSafelyAsync: (chatId, settleAsync) => this.settleSafelyAsync(chatId, settleAsync),
      sharedOfAsync: (provider, teammateId, workingDirectory, chatId, run, signal) =>
        this.sharedOfAsync(provider, teammateId, workingDirectory, chatId, run, signal),
      extraFoldersOfAsync: (chat, main) => this.workFolders.extraFoldersOfAsync(chat, main),
      sendWakesAsync: chatId => this.sendWakesAsync(chatId),
      changeWork: () => this.changeWork(),
      requireTurn: token => this.requireTurn(token),
      nextSettingsAsync: member => this.replySettings.nextAsync(member),
      chatModeOfAsync: (teammate, kind, chatId, limit, transaction) => this.chatModeOfAsync(teammate, kind, chatId, limit, transaction),
      unkeptFallbacksAsync: (teammate, chatId, limit, transaction) => this.unkeptFallbacksAsync(teammate, chatId, limit, transaction),
      modeCeilingRefusalAsync: (reply, requested, path, ownerIds) => this.modeGate.passAsync(new ModeGateItem(path, reply, requested.kind, requested.mode,
        requested.planFirst, false, null, ownerIds)),
      answerLimitAsync: (reply, transaction, ownerIds) => this.answerLimitAsync(reply, transaction, ownerIds),
      limitRefusalAsync: (teammate, chatId, limit, transaction) => this.limitRefusalAsync(teammate, chatId, limit, transaction),
      offeredOnAsync: (provider, settings) => this.offeredOnAsync(provider, settings),
      windowOnAsync: (teammate, provider, model) => this.windowOnAsync(teammate, provider, model),
      plansFirstAsync: (chatId, kind, teammateId, transaction) => this.plansFirstAsync(chatId, kind, teammateId, transaction),
      prepareTeammateReplyAsync: (teammate, trigger, sequence, createdAt, hop, turns, chain, continued, transaction) =>
        this.teammateReplies.prepareTeammateReplyAsync(teammate, trigger, sequence, createdAt, hop, turns, chain, continued, transaction),
      teammateSettingsOfAsync: async (teammate, kind, chatId, limit) =>
        this.replySustain.offeredHereAsync(await this.chats.teammateInAsync(teammate, chatId),
          await this.teammateReplies.teammateSettingsOfAsync(teammate, kind, chatId, limit)),
      canReply: provider => this.canReply(provider),
      movedTeammateAsync: (current, next, isModeChosen, transaction) => this.movedTeammateAsync(current, next, isModeChosen, transaction),
      insertLineAsync: (chatId, line, transaction) => this.insertLineAsync(chatId, line, transaction),
      cancelPendingAsync: item => this.replyStops.cancelPendingAsync(item),
      findWorkFolderAsync: (chat, prepare, transaction) => this.workFolders.findWorkFolderAsync(chat, prepare, transaction),
      findProviderAsync: (id, transaction) => this.findProviderAsync(id, transaction),
      wakeRequestedAsync: (source, requested, ownerIds) => this.wakeRequestedAsync(source, requested, ownerIds),
      wakeReachAsync: (source, provenance, ownerIds) => this.wakeReachAsync(source, provenance, ownerIds),
      adoptSender: (token, own) => this.adoptSender(token, own),
      holdWake: (messageId, chatId, folder) => this.holdWake(messageId, chatId, folder),
      interruptUnstartedAsync: reply => this.replyStops.interruptUnstartedAsync(reply),
      runGroup: (key, item, folder, lease) => this.runGroup(key, item, folder, lease),
      createRun: (item, folder, requested, message, handed) => this.createRun(item, folder, requested, message, handed),
      releaseWake: item => this.releaseWake(item),
      endedTaskAsync: (chatId, taskId) => this.tasks?.endedOfAsync(chatId, taskId) ?? Promise.resolve(null),
      runningTasksAsync: chatId => this.runningWork.runningTasksAsync(chatId),
      taskOwnersOf: (chatId, taskIds) => this.tasks?.ownersOf(chatId, taskIds) ?? [],
      restrictionEpochOf: chatId => this.restrictionEpochOf(chatId)
    };
    const limits = new AccountLimits(context);
    const sustain = new SustainRouter(limits, () => this.planUsage?.list() ?? [],
      async (t, transaction) => this.canReply(await this.providers.findAsync(t, transaction)), timer,
      async (t, model, transaction) => this.limitPoolOf(await this.providers.findAsync(t, transaction), model),
      async (t, transaction) => (await this.providers.findAsync(t, transaction))?.kind ?? String.empty);
    this.orders = new AccountOrders(context, providers, t => this.readsLimits(t),
      (accounts, model, transaction) => this.lackingAsync(accounts, model, transaction));
    this.questionRouter = sustain;
    this.accounts = new ReplyAccounts(services, sustain, this.orders, callbacks);
    this.teammateReplies = new TeammateReplies(services, this.accounts, callbacks);
    this.keptReplies = new KeptReplies(services);
    this.owedComparisons = new OwedComparisons(services, this.state.agentStops);
    this.savingSends = new SavingSends(services, timer, followReturnAsync);
    this.replyStops = new ReplyStops(services, this.state, callbacks, this.completions, this.followed, this.savingSends, this.keptReplies);
    this.teammateHandOffs = new TeammateHandOffs(services, this.state, this.teammateReplies, new UnreachedLines(services, this.wakes, t => this.nameOf(t)), readHopLimit,
      readTurnLimit, t => this.urgentSends.isOnItsWay(t));
    this.organization = new OrganizationService(context);
    this.organizationChats = new OrganizationChats(services, callbacks, this.organization);
    this.workFolders = new WorkFolders(services, this.organization);
    this.replyPictures = new ReplyPictures(this.messages, async t => this.writtenImagePlacesOfAsync(await this.requireChatAsync(t)),
      (message, path, places) => this.writtenImageFoldersOf(message, path, places), this.projects, this.log);
    this.folderLeaves = new FolderLeaves(services, (chat, prepare, transaction) => this.workFolders.findWorkFolderAsync(chat, prepare, transaction),
      (chatId, work) => this.track(chatId, work));
    this.outside = new OutsideMessages(services, callbacks, this.organization);
    this.toolCalls = new McpToolCalls(services, this.state, callbacks);
    this.permissions = new PermissionAsks(services, this.state, callbacks);
    const sends: ISendPlannerCallbacks = {
      closeRun: item => this.closeRun(item),
      executeRepliesAsync: (work, folder) => this.executeRepliesAsync(work, folder),
      failPendingRepliesAsync: (work, error) => this.failPendingRepliesAsync(work, error),
      requireUnmovedAsync: (chat, transaction) => this.requireUnmovedAsync(chat, transaction),
      sendQueuedAsync: chatId => this.sendQueuedAsync(chatId),
      settleWakesAsync: (chatId, work) => this.settleWakesAsync(chatId, work),
      deliverUrgentAsync: pending => this.urgentSends.addAsync(pending)
    };
    this.sendPlanner = new SendPlanner(services, this.state, callbacks, sends, this.teammateReplies, this.permissions, this.titles, this.organization,
      this.wakes, this.accounts, this.completions, this.followed, this.savingSends, readHopLimit, readTurnLimit);
    this.summaries = new HandoverSummaries(context, registry, join(context.dataDirectory, Resources.summarySessionsDirectoryName), timer, log);
    const busyTimes = new BusyTimes(timer);
    this.state.timeWith(busyTimes);
    this.reminders = new SessionReminders(context, messages, log, () => this.reminderClock.start(), busyTimes, events);
    this.keptSessions = new KeptSessions(services, callbacks, this.summaries, this.reminders);
    this.waitingSends = new WaitingSends(services, this.state, callbacks, this.wakes, this.savingSends, timer);
    const urgent: IUrgentSendsCallbacks = {
      raisesMode: (item, run) => this.replyTurns.raisesMode(item, run),
      noteStep: item => this.noteStep(item),
      personGoesFirstAsync: (reply, waits) => this.waitingSends.goesFirstAsync(reply, waits),
      tellUnfinishedAsync: work => this.tellUnfinishedAsync(work),
      showWaitingAsync: chatId => this.waitingSends.showWaitingAsync(chatId)
    };
    this.urgentSends = new UrgentSends(services, this.state, callbacks, urgent, this.wakes);
    this.state.watchReplies(t => this.urgentSends.tellSteerable(t));
    this.waitingNotes = new WaitingNotes(services, this.state, callbacks, this.waitingSends, this.urgentSends, timer);
    this.childRuns = new ChildRuns(services, this.state, callbacks, tasks, commandStarter, this.keptSessions, this.wakes, this.stoppedCommands);
    this.privateFolders = new PrivateFolders(context, timer);
    this.workChecks = new WorkChecks(services, this.state, callbacks, this.privateFolders, commandStarter, timer, planUsage);
    this.runningWork = new RunningWork(services, this.state, tasks);
    this.chatWork = new ChatWorkReader(messages, this.runningWork, this.reminders, callbacks.nameOf);
    this.lastingWorks = new LastingWorks(services, this.state, callbacks, tasks, this.childRuns, this.wakes);
    this.replySustain = new ReplySustain(services, this.state, timer, planUsage, new SustainAttempts(context), this.summaries, sustain,
      this.accounts, this.orders, this.keptSessions, this.wakes, callbacks);
    this.replySettings = new ReplySettingsReader(services, this.state, callbacks, this.replySustain);
    this.accountMoves = new AccountMoves(services, sustain, this.orders, timer, callbacks);
    this.providerRemovals = new ProviderRemovals(services, sustain, this.accounts, this.orders, callbacks);
    this.usageHandOffs = new UsageHandOffs(services, this.state, sustain, this.accounts, this.orders, callbacks, this.wakes, readHopLimit, readTurnLimit);
    const turns: IReplyTurnsCallbacks = {
      releaseAdopted: item => this.releaseAdopted(item),
      waitAgainAsync: (item, work) => this.waitAgainAsync(item, work)
    };
    this.ownCompactions = new OwnCompactions(context, messages, chats, registry, this.summaries, this.places, timer, log);
    this.replyTurns = new ReplyTurns(services, this.state, callbacks, turns, this.replySustain, this.keptSessions, this.childRuns, this.toolCalls,
      this.stoppedCommands, this.teammateHandOffs, this.wakes, readCommand, readIdleCompaction, this.ownCompactions, this.reminders);
    this.timer = timer;
    this.reminderClock = new ReminderClock(services, this.state, callbacks, this.reminders, this.wakes, this.accounts, this.replyHops, timer, {
      openSessionAsync: (item, folder, requested, reminder) => this.replyTurns.openSessionAsync(item, folder, requested, reminder),
      showAsync: async (wake, text) => {
        await this.deliverWakeAsync(wake, text, ProtocolResources.wakeNotStartedEnd);
      },
      whenIdleAsync: chatId => this.whenIdleAsync(chatId)
    });
    this.restoreSettlement = new RestoreSettlement(services, this.wakes, this.reminders, this.waitingSends, this.permissions, timer, {
      lostOfAsync: (wake, transaction) => this.lostOfAsync(wake, transaction),
      wakeSenderOfAsync: (wake, transaction) => this.wakeSenderOfAsync(wake, transaction)
    });
    this.wakeTurns = new WakeTurns(services, this.state, callbacks, this.replyHops, this.followed, this.toolCalls, this.childRuns, readIdleCompaction, this.wakes,
      readTurnLimit, this.ownCompactions, this.owedWakes, this.reminders, timer, sustain, this.accounts, this.replyTurns);
  }

  public get activeRunCount(): number {
    return this.state.groups.size;
  }

  public get runningReplies(): readonly RunningReply[] {
    return [...this.state.replyRuns.keys()].filter(t => !t.isEnded).map(t => new RunningReply(t.message.id, this.nameOf(t.message)));
  }

  public onLastingWorkChanged(listener: () => void): () => void {
    return this.lastingWorks.onChanged(listener);
  }

  public readLastingWorkAsync(): Promise<readonly LastingWork[]> {
    return this.lastingWorks.readAsync();
  }

  public prepareAttachment(input: AttachmentInput): MessageAttachment {
    return this.attachments.prepare(input);
  }

  public prepareOpenedAttachmentAsync(input: AttachmentInput, source: IOpenedFile): Promise<MessageAttachment> {
    return this.attachments.prepareOpenedAsync(input, source);
  }

  public discardAttachment(attachment: MessageAttachment): void {
    this.attachments.discardPrepared(attachment);
  }

  public async readAttachmentAsync(params: AttachmentReadParams, draft: Draft | null): Promise<AttachmentContent> {
    const attachment = await this.attachmentOfAsync(params, draft);
    return new AttachmentContent(attachment.name, attachment.mediaType, attachment.size,
      this.attachments.load(attachment).toString(Resources.base64Encoding));
  }

  public async locateAttachmentAsync(params: AttachmentReadParams, draft: Draft | null): Promise<MessageAttachment> {
    return this.attachments.locateSaved(await this.attachmentOfAsync(params, draft));
  }

  public async hasAttachmentAsync(params: AttachmentReadParams): Promise<boolean> {
    const attachment = await this.messages.findAttachmentAsync(params.chatId, params.path);
    if (Object.isNull(attachment))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatAttachmentNotFound(params.path), [params.path]);
    return this.attachments.exists(attachment);
  }

  public async listLinkedFolders(params: LinkedFolderListParams): Promise<LinkedPaths> {
    const root = params.clicked ? null : (await this.workFolders.requireWorkFolderAsync(await this.requireChatAsync(params.chatId), false)).path;
    const candidates = [...new Set(params.paths.filter(t => isAbsolute(t) && !Resources.linkedNetworkPathPattern.test(t)
      && !Resources.linkedControlCharacterPattern.test(t) && (params.clicked || !Object.isNull(root) && FileWithin.isInside(root, t))))]
      .slice(0, Resources.maximumLinkedFolderPaths);
    const states = await Promise.all(candidates.map(t => this.projects.checkLinkedFolderAsync(t, root)));
    return new LinkedPaths(candidates.filter((_, i) => states[i] === FolderState.Present));
  }

  public async readLinkedFileAsync(params: LinkedFileReadParams): Promise<LinkedFile> {
    const chat = await this.requireChatAsync(params.chatId);
    const main = (await this.workFolders.requireWorkFolderAsync(chat, false)).path;
    const path = params.path;
    const isLookedAt = isAbsolute(path) && !Resources.linkedNetworkPathPattern.test(path) && !Resources.linkedControlCharacterPattern.test(path);
    const extras = isLookedAt ? await this.workFolders.extraFoldersOfAsync(chat, main) : [];
    const folders = [main, ...extras];
    const tried = ChatEngine.triedPathsOf(main, extras, path);
    for (const candidate of isLookedAt ? tried : []) {
      const within = folders.find(t => FileWithin.isInside(t, candidate));
      const file = Object.isUndefined(within) ? null : await this.projects.readLinkedFileAsync(candidate, within);
      if (!Object.isNull(file))
        return file;
    }
    throw new ServiceException(ErrorCode.NotFound, Resources.formatLinkedFileNotFound(tried), tried);
  }

  public async readWrittenImageAsync(params: WrittenImageReadParams): Promise<AttachmentContent> {
    return await this.readWrittenImageFileAsync(params, (folder, progress) => ProjectImageReader.readAsync(folder.path, folder.target, progress));
  }

  public async locateWrittenImageAsync(params: WrittenImageReadParams): Promise<MessageAttachment> {
    return await this.readWrittenImageFileAsync(params,
      (folder, progress) => ProjectImageReader.shareAsync(folder.path, folder.target, folder.isStored ? null : this.sharedImages, progress));
  }

  private async readWrittenImageFileAsync<T extends object>(params: WrittenImageReadParams,
    readAsync: (folder: WrittenImageFolder, progress: ReadProgress) => Promise<T>): Promise<T> {
    const chat = await this.requireChatAsync(params.chatId);
    const places = await this.writtenImagePlacesOfAsync(chat);
    const message = await this.messages.findAsync(params.messageId);
    if (Object.isNull(message) || message.chatId !== chat.id)
      throw new ServiceException(ErrorCode.NotFound, Resources.formatWrittenImageNotFound(params.path), [params.path]);
    const folders = this.writtenImageFoldersOf(message, params.path, places);
    for (const folder of folders) {
      if (folder.isStored)
        return await readAsync(folder, new ReadProgress());
      const found = await this.projects.readFileInTurnAsync(folder.path, t => ChatEngine.readWithinAsync(folder, t, readAsync), this.stoppingReads.signal);
      if (Object.isUndefined(found))
        throw new ServiceException(ErrorCode.Unavailable, Resources.formatWrittenImageUnanswered(folder.target), [folder.target]);
      if (!Object.isNull(found))
        return found;
    }
    throw new ServiceException(ErrorCode.NotFound, Resources.formatWrittenImageMissing(folders.map(t => t.target)), folders.map(t => t.target));
  }

  private async writtenImagePlacesOfAsync(chat: Chat): Promise<WrittenImagePlaces> {
    const main = (await this.workFolders.requireWorkFolderAsync(chat, false)).path;
    const extras = await this.workFolders.extraFoldersOfAsync(chat, main);
    const scratch = this.context.chatScratch.findOwn(chat.id);
    return new WrittenImagePlaces(main, extras, Object.isNull(scratch) ? extras : [...extras, scratch]);
  }

  private writtenImageFoldersOf(message: Message, path: string, { main, extras, others }: WrittenImagePlaces): readonly WrittenImageFolder[] {
    const reader = new WrittenImageReader();
    if (message.details.some(t => reader.storedPathOf(t) === path))
      return [new WrittenImageFolder(join(this.context.dataDirectory, Resources.imagesDirectoryName), true, path)];
    const isInMain = reader.pathsOf(message, main).includes(path) || reader.markdownImagePathsOf(message, main).includes(path)
      || reader.markdownLinkImagePathsOf(message, main).includes(path) || message.details.some(t => reader.generatedPathOf(t, main) === path);
    if (!isInMain && !reader.markdownImagePathsIn(message, main, others).includes(path))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatWrittenImageNotFound(path), [path]);
    return isInMain ? [new WrittenImageFolder(main, false, path), ...extras.map(t => new WrittenImageFolder(t, false, join(t, relative(main, path))))]
      : [main, ...others].filter(t => FileWithin.isInside(t, path)).map(t => new WrittenImageFolder(t, false, path));
  }

  public async sendAsync(params: MessageSendParams, signal?: AbortSignal, commandLine: boolean = false): Promise<MessageSendResult> {
    return this.sendPlanner.sendMessageAsync(params, null, null, signal, null, commandLine);
  }

  public async sendOrQueueAsync(params: MessageSendParams, signal?: AbortSignal, commandLine: boolean = false): Promise<MessageSendOutcome> {
    const askedIn = this.state.agentStops.current;
    try {
      return MessageSendOutcome.ofSent(await this.sendAsync(params, signal, commandLine));
    }
    catch (error) {
      if (!(error instanceof ReplyInProgressException) || !Object.isNull(params.senderToken))
        throw error;
    }
    return MessageSendOutcome.ofWaiting(await this.addWaitingAsync(new WaitingMessageAddParams(params, MessageDelivery.Queue), commandLine, signal, askedIn));
  }

  public addWaitingAsync(params: WaitingMessageAddParams, fromOutside: boolean = false, signal?: AbortSignal,
    askedIn: number | null = this.state.agentStops.current): Promise<WaitingMessage> {
    return this.waitingSends.addWaitingAsync(params, fromOutside, signal, askedIn);
  }

  public listRemindersAsync(params: ChatIdParams): Promise<ChatRemindersPayload> {
    return this.reminders.readAsync(params.chatId);
  }

  public cancelReminderAsync(params: ReminderCancelParams): Promise<ChatRemindersPayload> {
    return this.reminders.cancelAsync(params);
  }

  public async listOwnRemindersAsync(params: OwnReminderListParams): Promise<ChatRemindersPayload> {
    const { chatId, teammateId } = this.runningReplyOf(params.senderToken);
    return await this.reminders.readOfAsync(chatId, teammateId);
  }

  public async cancelOwnReminderAsync(params: OwnReminderCancelParams): Promise<ChatRemindersPayload> {
    const { chatId, teammateId } = this.runningReplyOf(params.senderToken);
    return await this.reminders.cancelOfAsync(chatId, teammateId, params.reminderId);
  }

  public listWorkChecksAsync(params: ChatIdParams): Promise<WorkChecksPayload> {
    return this.workChecks.listAsync(params);
  }

  public readWorkCheckAsync(params: MessageIdParams): Promise<WorkCheckOptions> {
    return this.workChecks.readAsync(params);
  }

  public readWorkCheckChangesAsync(params: MessageIdParams): Promise<WorkCheckChanges> {
    return this.workChecks.readChangesAsync(params);
  }

  public startWorkCheckAsync(params: WorkCheckStartParams): Promise<WorkCheck> {
    return this.workChecks.startAsync(params);
  }

  public stopWorkCheckAsync(params: MessageIdParams): Promise<void> {
    return this.workChecks.stopAsync(params);
  }

  public acceptWorkCheckAsync(params: WorkCheckAcceptParams): Promise<WorkCheckChanges | null> {
    return this.workChecks.acceptAsync(params);
  }

  public sendWorkBackAsync(params: WorkCheckSendBackParams): Promise<void> {
    return this.workChecks.sendBackAsync(params);
  }

  public listPrivateFoldersAsync(): Promise<PrivateFoldersPayload> {
    return this.privateFolders.readAsync();
  }

  public removePrivateFolderAsync(folder: PrivateFolder): Promise<void> {
    return this.privateFolders.removeAsync(folder);
  }

  public addPrivateFoldersAsync({ folders }: PrivateFoldersParams): Promise<void> {
    return this.privateFolders.addAsync(folders);
  }

  public keepPrivateFolderAsync(folder: PrivateFolder): Promise<void> {
    return this.privateFolders.keepAsync(folder);
  }

  public freePrivateFolderAsync(folder: PrivateFolder): Promise<void> {
    return this.privateFolders.freeAsync(folder);
  }

  public listWaitingAsync(params: ChatIdParams): Promise<WaitingMessagesPayload> {
    return this.waitingSends.listWaitingAsync(params);
  }

  public editWaitingAsync(params: WaitingMessageEditParams, fromOutside: boolean = false): Promise<WaitingMessage> {
    return this.waitingSends.editWaitingAsync(params, fromOutside);
  }

  public removeWaitingAsync(params: WaitingMessageIdParams): Promise<void> {
    return this.waitingSends.removeWaitingAsync(params);
  }

  public sendWaitingNowAsync(params: WaitingMessageIdParams, fromOutside: boolean = false): Promise<WaitingMessage> {
    return this.waitingSends.sendWaitingNowAsync(params, fromOutside);
  }

  public async describeSendAsync(params: MessageSendParams): Promise<SendAsk | null> {
    try {
      return await this.sendPlanner.askOfAsync(await this.sendPlanner.planSendAsync(params, false), params);
    }
    catch (error) {
      if (error instanceof ServiceException)
        return null;
      throw error;
    }
  }

  public async sendAllowedAsync(params: MessageSendParams, binding: string | null): Promise<MessageSendResult> {
    return this.sendPlanner.sendMessageAsync(params, null, new SendAllowance(binding), undefined);
  }

  public announceSend(params: MessageSendParams): string | null {
    const turn = Object.isNull(params.senderToken) ? undefined : this.state.turns.get(params.senderToken);
    const teammateId = turn?.message.teammateId ?? null;
    if (Object.isUndefined(turn) || Object.isNull(teammateId))
      return null;
    const sendId = Guid.createVersion7().toString();
    this.events.publish(new Event(EventName.MessageSending,
      new MessageSendingPayload(sendId, turn.message.chatId, teammateId, params.chatId).toJson()));
    return sendId;
  }

  public abandonSend(sendId: string): void {
    this.events.publish(new Event(EventName.MessageSendAbandoned, new MessageSendAbandonedPayload(sendId).toJson()));
  }

  public sendOutsideAsync(teammateId: string | null, text: string, label: string, chatId: string | null = null,
    revoked: AbortSignal = new AbortController().signal): Promise<string> {
    return this.outside.sendOutsideAsync(teammateId, text, label, chatId, revoked);
  }

  public createChatAsync(params: ChatCreateParams): Promise<Chat> {
    return this.organizationChats.createChatAsync(params);
  }

  public placeChatAsync(params: ChatPlaceParams): Promise<Chat> {
    return this.organizationChats.placeChatAsync(params);
  }

  public async resetSessionAsync(params: ChatSessionResetParams): Promise<Message> {
    const by = Object.isNull(params.senderToken) ? null : this.requireTurn(params.senderToken);
    if (!Object.isNull(by) && by.message.chatId !== params.chatId)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatSessionResetOutsideChat(params.chatId), [params.chatId]);
    const sender = Object.isNull(by) ? null : await this.sendPlanner.senderOfAsync(by);
    const teammateId = params.teammateId ?? (await this.requireAnswererAsync(params.chatId)).responder?.teammateId ?? null;
    if (Object.isNull(teammateId))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.teammateRequired, [params.chatId]);
    const teammate = await this.requireTeammateAsync(teammateId);
    const ended = await this.context.database.connection.runInTransactionAsync(t => this.endSessionAsync(params, teammate, sender, t));
    this.tellSessionEnded(teammate.id, ended);
    await this.reminders.tellAsync(params.chatId);
    return ended.divider.message;
  }

  private async endSessionAsync(params: ChatSessionResetParams, teammate: Teammate, sender: MessageSender | null,
    transaction: SqlTransaction): Promise<EndedSession> {
    this.ownCompactions.forget(params.chatId);
    const chat = await this.requireChatAsync(params.chatId, transaction);
    const member = new ChatMemberParams(chat.id, teammate.id);
    const joined = await this.chats.findMemberAsync(member, transaction);
    if (Object.isNull(joined))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatMemberNotFound(chat.title), [chat.id, teammate.id]);
    await this.refuseStaleResetAsync(chat, teammate.id, params.nativeSessionId, transaction);
    await this.chats.forgetMemberSessionsAsync(member, transaction);
    await this.reminders.forgetAsync(chat.id, teammate.id, transaction);
    const now = new Date().toISOString();
    const payload = {
      [ProtocolResources.sourceField]: ProtocolResources.sessionResetSource,
      [ProtocolResources.teammateIdField]: teammate.id,
      [ProtocolResources.teammateNameField]: teammate.name,
      [ProtocolResources.byTeammateIdField]: sender?.teammateId ?? null,
      [ProtocolResources.byNameField]: sender?.name ?? null
    };
    const divider = await this.places.insertAsync(chat.id, sequence => new Message(Guid.createVersion7().toString(), chat.id, sequence,
      MessageAuthor.TeamRun, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, Resources.formatSessionReset(teammate.name, sender?.name ?? null), payload, now)], null, now, null, now), transaction);
    return new EndedSession(divider, joined.nativeSessionId);
  }

  private tellSessionEnded(teammateId: string, { divider, nativeSessionId }: EndedSession): void {
    this.places.tellInserted(divider);
    this.log?.write(Resources.formatSessionEnded(divider.message.chatId, teammateId, nativeSessionId, Resources.sessionResetReason));
  }

  private async refuseStaleResetAsync(chat: Chat, teammateId: string, nativeSessionId: string | null, transaction: SqlTransaction): Promise<void> {
    if (Object.isNull(nativeSessionId))
      return;
    const member = await this.chats.findMemberAsync(new ChatMemberParams(chat.id, teammateId), transaction);
    const last = await this.messages.findLastReplyAsync(chat.id, teammateId, Resources.maximumReplySequence, transaction);
    if (member?.nativeSessionId !== nativeSessionId || Object.isNull(last) || FailedSession.of(last) !== nativeSessionId)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatSessionResetStale(chat.title, nativeSessionId), [chat.id]);
  }

  public async setMemberSettingsAsync(params: ChatMemberSettingsParams): Promise<ChatMember> {
    const by = Object.isNull(params.senderToken) ? null : this.requireTurn(params.senderToken);
    if (!Object.isNull(by) && by.message.chatId !== params.chatId)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatMemberSettingsOutsideChat(params.chatId), [params.chatId]);
    const sender = Object.isNull(by) ? null : await this.sendPlanner.senderOfAsync(by);
    const teammate = await this.requireTeammateAsync(params.teammateId);
    const choice = await this.choiceOfAsync(teammate, params.settings, params.chatId);
    const settings = choice?.settings ?? null;
    const providerId = settings?.providerId ?? null;
    const provider = Object.isNull(providerId) ? null : await this.requireProviderAsync(providerId);
    const named = Object.isNull(provider) ? null : Resources.formatSendProvider(provider.label, this.registry.get(provider.kind).descriptor.displayName);
    let isMoved = false;
    const change = await this.context.database.connection.runInTransactionAsync(async (transaction): Promise<MemberSettingsChange> => {
      const chat = await this.requireChatAsync(params.chatId, transaction);
      const member = await this.chats.findMemberAsync(new ChatMemberParams(chat.id, teammate.id), transaction);
      if (Object.isNull(member))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatMemberNotFound(chat.title), [chat.id, teammate.id]);
      if (chat.asksModeOf(teammate.id))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatModeRequired(teammate.name), [chat.id, teammate.id]);
      const held = member.settings;
      isMoved = teammate.inChat(held).providerId !== teammate.inChat(settings).providerId;
      if (!isMoved && held?.model === settings?.model && held?.effort === settings?.effort && held?.speed === settings?.speed
        && held?.usesDefaultEffort === settings?.usesDefaultEffort && held?.usesDefaultSpeed === settings?.usesDefaultSpeed)
        return new MemberSettingsChange(member, null);
      const chosen = new ChatMemberSettingsParams(chat.id, teammate.id, settings);
      const mode = isMoved ? await this.movedModeAsync(teammate, member, provider?.kind ?? null, transaction) : null;
      if (isMoved)
        this.modeChanged(teammate.id, chat.id);
      const updated = isMoved
        ? await this.chats.moveMemberAsync(chosen, mode, transaction)
        : await this.chats.setMemberSettingsAsync(chosen, transaction);
      if (isMoved && !teammate.isOnAnotherProvider(settings))
        await this.teammates.setWorksOnAsync(await this.requireTeammateAsync(teammate.id, transaction),
          new TeammateFallback(teammate.providerId, teammate.model, teammate.effort), transaction);
      const line = new MemberSettingsLine(teammate, sender?.teammateId ?? null, sender?.name ?? null, choice, named, isMoved);
      return new MemberSettingsChange(updated, await this.insertLineAsync(chat.id, line, transaction));
    });
    if (!Object.isNull(change.line))
      this.places.tellInserted(change.line);
    if (isMoved)
      await this.regateAsync(teammate.id, params.chatId);
    return change.member;
  }

  public async previewProviderRemovalAsync(params: ProviderIdParams): Promise<readonly ProviderRemovalEffect[]> {
    return this.providerRemovals.previewAsync(await this.requireProviderAsync(params.providerId));
  }

  public async deleteProviderAsync(params: ProviderIdParams): Promise<void> {
    const lines: PlacedMessage[] = [];
    const windows = await this.providerRemovals.windowsAsync(params.providerId);
    await this.providers.deleteAsync(params, async (provider, transaction) => {
      lines.push(...await this.providerRemovals.sendOnAsync(provider, windows, transaction));
      for (const member of await this.chats.listMembersOnProviderAsync(provider.id, transaction)) {
        const teammate = await this.requireTeammateAsync(member.teammateId, transaction);
        const kind = await this.stricterKindAsync(teammate, member, true, transaction);
        const mode = Object.isNull(kind) ? null : await this.keptModeAsync(teammate, member, kind, transaction);
        if (!Object.isNull(kind) && Object.isNull(mode)) {
          const chat = await this.requireChatAsync(member.chatId, transaction);
          const own = this.registry.get(kind).descriptor.displayName;
          throw new ServiceException(ErrorCode.InvalidParams, Resources.formatRemovalModeNotKept(provider, teammate.name, chat.title, own),
            [provider.id, chat.id, teammate.id]);
        }
        await this.chats.returnMemberAsync(new ChatMemberParams(member.chatId, teammate.id), mode, transaction);
        lines.push(await this.insertLineAsync(member.chatId, new MemberSettingsLine(teammate, null, null, null, null, true), transaction));
      }
    });
    for (const line of lines)
      this.places.tellInserted(line);
  }

  public async updateProviderAsync(params: ProviderUpdateParams): Promise<Provider> {
    const lines: PlacedMessage[] = [];
    const updated = await this.providers.updateAsync(params, async (before, after, members, transaction) => {
      for (const member of members) {
        const teammate = await this.requireTeammateAsync(member.teammateId, transaction);
        if (Object.isNull(member.keptSessionOn(after.id)) || teammate.inChat(member.settings).providerId === after.id)
          lines.push(await this.insertLineAsync(member.chatId, SessionChangedLine.ofMovedProvider(teammate, before, after), transaction));
      }
    });
    for (const line of lines)
      this.places.tellInserted(line);
    return updated;
  }

  public async updateTeammateAsync(params: TeammateUpdateParams, checked: Teammate): Promise<UpdatedTeammate> {
    const lines: PlacedMessage[] = [];
    const answers = new Set<string>();
    const isModeChosen = !Object.isUndefined(params.mode);
    const updated = await this.teammates.updateAsync(params, checked, async (current, next, transaction) => {
      const moved = await this.movedTeammateAsync(current, next, isModeChosen, transaction);
      const provider = await this.requireProviderAsync(next.providerId, transaction);
      const own = await this.loweredModeAsync(current, moved.teammate, isModeChosen, transaction);
      if (!Object.isNull(own))
        answers.add(own.answerOf(next.name));
      for (const member of await this.chats.listMembersOfTeammateAsync(current.id, transaction)) {
        const hasAnswered = !Object.isNull(member.nativeSessionId) || member.keptSessions.length > 0;
        const line = SessionChangedLine.ofOwnProvider(next, provider, !Object.isNull(member.withSessionPutAside().keptSessionOn(provider.id)));
        if (hasAnswered && Object.isNullOrUndefined(member.settings?.providerId))
          lines.push(await this.insertLineAsync(member.chatId, line, transaction));
        const lowered = await this.loweredInChatAsync(current, moved, member, isModeChosen, transaction);
        if (Object.isNull(lowered))
          continue;
        lines.push(await this.insertLineAsync(member.chatId, SessionChangedLine.ofLoweredMode(moved.teammate, lowered), transaction));
        if (lowered.answerOf(next.name) !== own?.answerOf(next.name))
          answers.add(lowered.chatAnswerOf(next.name));
      }
      return moved;
    });
    for (const line of lines)
      this.places.tellInserted(line);
    return new UpdatedTeammate(updated, [...answers]);
  }

  public listAccountOrdersAsync(): Promise<readonly AccountOrder[]> {
    return this.orders.listAsync();
  }

  public async teammateQuestionAccountAsync(teammate: Teammate): Promise<string> {
    const choice = await this.context.database.connection.runInTransactionAsync(transaction =>
      this.accounts.choiceInAsync(ChatEngine.askedOf(teammate), null, AnswerLimit.none, null, [], transaction));
    return choice.entry.providerId;
  }

  public async renewForTeammateQuestionAsync(teammate: Teammate, selected: string): Promise<boolean> {
    const { providerId, sustain, takeOvers, worksOn } = await this.orders.followingAsync(ChatEngine.askedOf(teammate));
    return sustain && selected !== (worksOn?.providerId ?? providerId)
      && await this.planUsage?.renewAsync([providerId, ...takeOvers.map(t => t.providerId)]) === true;
  }

  public async renewForQuestionAsync(order: AccountOrder, providerId: string, selected: string): Promise<boolean> {
    return selected !== (order.inUse ?? providerId) && await this.planUsage?.renewAsync(order.accounts) === true;
  }

  public async questionAccountAsync(order: AccountOrder, providerId: string, model: string | null, lacking: readonly string[]): Promise<string | null> {
    const skip = new Set(lacking);
    for (const provider of await this.providers.listAsync())
      if (provider.authStatus === AuthStatus.Expired || provider.id !== order.inUse && !this.readsLimits(provider))
        skip.add(provider.id);
    const selected = await this.questionRouter.nextInOrderAsync(order, new TeammateFallback(providerId, model), skip);
    return selected?.providerId ?? null;
  }

  public async questionLimitAsync(providerId: string, model: string | null): Promise<UsageLimit | null> {
    const entry = new TeammateFallback(providerId, model);
    return await this.questionRouter.isEntryOutAsync(entry) ? new UsageLimit(await this.questionRouter.resetOfAsync(entry)) : null;
  }

  public saveAccountOrderAsync(order: AccountOrder): Promise<AccountOrder> {
    return this.orders.saveAsync(order);
  }

  public useAccountAsync(params: ProviderIdParams): Promise<AccountOrder> {
    return this.orders.useAsync(params.providerId);
  }

  public moveTeammatesAsync(params: TeammateMoveToParams): Promise<readonly TeammateMoveResult[]> {
    return this.accountMoves.moveAsync(params);
  }

  private static askedOf(teammate: Teammate): Teammate {
    return new Teammate(teammate.id, teammate.name, teammate.role, teammate.providerId, teammate.harness, teammate.model, teammate.effort,
      teammate.createdAt, teammate.updatedAt).withWorksOn(teammate.worksOn, teammate.worksOnChosen);
  }

  private async loweredModeAsync(before: Teammate, after: Teammate, isModeChosen: boolean, transaction: SqlTransaction): Promise<LoweredMode | null> {
    const [source, target] = [await this.ownKindOfAsync(before, transaction), await this.ownKindOfAsync(after, transaction)];
    return Object.isNull(source) || Object.isNull(target) ? null
      : LoweredMode.of(this.registry.get(source), before.mode, this.registry.get(target), after.mode, !isModeChosen);
  }

  private async loweredInChatAsync(current: Teammate, moved: MovedTeammate, member: ChatMember, isModeChosen: boolean,
    transaction: SqlTransaction): Promise<LoweredMode | null> {
    const [before, after] = [current.inChat(member.settings), moved.teammate.inChat(member.settings)];
    const [source, target] = [await this.ownKindOfAsync(before, transaction), await this.ownKindOfAsync(after, transaction)];
    if (Object.isNull(source) || Object.isNull(target))
      return null;
    const [here, there] = [this.registry.get(source), this.registry.get(target)];
    const isReset = Object.isNullOrUndefined(member.settings?.providerId);
    const had = ChatEngine.countsMode(here, member.mode) ? member.mode : await this.followedModeAsync(before, here, member.chatId, transaction);
    const held = moved.chatModes.get(member.chatId) ?? null;
    const has = held ?? (!isReset && ChatEngine.countsMode(there, member.mode) ? member.mode
      : await this.followedModeAsync(after, there, member.chatId, transaction));
    return LoweredMode.of(here, had, there, has, !Object.isNull(held) || !isModeChosen);
  }

  private async movedTeammateAsync(current: Teammate, next: Teammate, isModeChosen: boolean, transaction: SqlTransaction): Promise<MovedTeammate> {
    const kind = await this.ownKindOfAsync(next, transaction);
    const modes = new Map<string, string>();
    if (Object.isNull(kind))
      return new MovedTeammate(next, modes);
    const moved = isModeChosen ? next
      : TeammateUpdateParams.of(next.id, { mode: await this.carriedModeAsync(current, kind, transaction) }, next.providerId)
        .applyTo(next, next.updatedAt);
    for (const member of await this.chats.listMembersOfTeammateAsync(current.id, transaction)) {
      const mode = await this.heldModeAsync(current, moved, member, transaction);
      if (!Object.isNull(mode))
        modes.set(member.chatId, mode);
    }
    return new MovedTeammate(moved, modes);
  }

  private async carriedModeAsync(current: Teammate, kind: string, transaction: SqlTransaction): Promise<string | null> {
    const source = await this.ownKindOfAsync(current, transaction);
    if (source === kind)
      return current.mode;
    const adapter = Object.isNull(source) ? null : this.registry.get(source);
    const level = Object.isNull(adapter) ? Resources.handOffReadOnlyLevel : ModeLevels.levelOf(adapter, current.mode);
    const mode = ModeLevels.translate(this.registry.get(kind), level);
    const isKnown = !Object.isNull(current.mode) || adapter?.modes.some(t => t.id === adapter.defaultMode) === true;
    if (Object.isNull(mode) && isKnown && level < Resources.handOffUnrestrictedLevel)
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatTeammateModeNotKept(current.name, this.registry.get(kind).descriptor.displayName),
        [current.id]);
    return mode;
  }

  private async heldModeAsync(current: Teammate, moved: Teammate, member: ChatMember, transaction: SqlTransaction): Promise<string | null> {
    const isReset = Object.isNullOrUndefined(member.settings?.providerId);
    const [before, after] = [current.inChat(member.settings), isReset ? moved : moved.inChat(member.settings)];
    const [source, kind] = [await this.ownKindOfAsync(before, transaction), await this.ownKindOfAsync(after, transaction)];
    if (Object.isNull(source) || Object.isNull(kind))
      return null;
    const [here, target] = [this.registry.get(source), this.registry.get(kind)];
    const isChosen = ChatEngine.countsMode(here, member.mode);
    if (!isChosen && before === current && after === moved && !await this.outside.isOutsideAsync(member.chatId, transaction))
      return null;
    const mode = (isChosen ? member.mode : await this.followedModeAsync(before, here, member.chatId, transaction)) ?? here.defaultMode;
    const level = ModeLevels.levelOf(here, mode);
    const next = (isReset || !isChosen ? await this.followedModeAsync(after, target, member.chatId, transaction) : member.mode) ?? target.defaultMode;
    const isLooser = (source !== kind || next !== mode) && ModeLevels.mostOf(target, next) > level;
    if (!ChatEngine.countsMode(here, mode) || !isLooser && (!isReset || !isChosen))
      return null;
    const kept = source === kind ? mode : ModeLevels.translate(target, level);
    if (!Object.isNull(kept))
      return kept;
    if (isLooser) {
      const chat = await this.requireChatAsync(member.chatId, transaction);
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatChatModeNotKept(current.name, target.descriptor.displayName, chat.title,
        await this.findProviderAsync(before.providerId, transaction)), [current.id, chat.id]);
    }
    return next;
  }

  private insertLineAsync(chatId: string, line: MemberSettingsLine | SessionChangedLine, transaction: SqlTransaction): Promise<PlacedMessage> {
    const now = new Date().toISOString();
    return this.places.insertAsync(chatId, sequence => new Message(Guid.createVersion7().toString(), chatId, sequence, MessageAuthor.TeamRun, null,
      MessageStatus.Completed, [line.toDetail(now)], null, now, null, now), transaction);
  }

  private async movedModeAsync(teammate: Teammate, member: ChatMember, movedTo: string | null, transaction: SqlTransaction): Promise<string | null> {
    const kind = movedTo ?? await this.stricterKindAsync(teammate, member, false, transaction);
    if (Object.isNull(kind))
      return null;
    const mode = Object.isNull(movedTo) ? await this.keptModeAsync(teammate, member, kind, transaction)
      : await this.chatModeOfAsync(teammate, kind, member.chatId, AnswerLimit.none, transaction);
    const there = teammate.inChat(member.settings);
    if (Object.isNull(mode) && await this.limitsModeAsync(there, member, kind, transaction)) {
      const present = await this.findProviderAsync(there.providerId, transaction);
      throw new ServiceException(ErrorCode.InvalidParams,
        Resources.formatModeNotKept(teammate.name, this.registry.get(kind).descriptor.displayName, present), [teammate.id]);
    }
    return mode;
  }

  private async keptModeAsync(teammate: Teammate, member: ChatMember, kind: string, transaction: SqlTransaction): Promise<string | null> {
    const mode = await this.chatModeOfAsync(teammate, kind, member.chatId, AnswerLimit.none, transaction);
    const source = await this.ownKindOfAsync(teammate.inChat(member.settings), transaction);
    return Object.isNull(mode) && source === kind ? this.registry.get(kind).defaultMode : mode;
  }

  private async limitsModeAsync(teammate: Teammate, member: ChatMember, kind: string, transaction: SqlTransaction): Promise<boolean> {
    const source = await this.ownKindOfAsync(teammate, transaction);
    if (source === kind)
      return false;
    const adapter = Object.isNull(source) ? null : this.registry.get(source);
    const isKnown = !Object.isNull(member.mode ?? teammate.mode) || adapter?.modes.some(t => t.id === adapter.defaultMode) === true;
    return isKnown && await this.modeCeilingOfAsync(teammate, source, member.chatId, AnswerLimit.none, transaction) < Resources.handOffUnrestrictedLevel;
  }

  private async stricterKindAsync(teammate: Teammate, member: ChatMember, isRemoved: boolean, transaction: SqlTransaction): Promise<string | null> {
    const there = teammate.inChat(member.settings);
    const [own, source] = [await this.ownKindOfAsync(teammate, transaction), await this.ownKindOfAsync(there, transaction)];
    if (Object.isNull(own) || Object.isNull(source))
      return null;
    const [adapter, here] = [this.registry.get(own), this.registry.get(source)];
    const mode = await this.ownModeOfAsync(there, source, member.chatId, AnswerLimit.none, transaction) ?? here.defaultMode;
    const follows = await this.followedModeAsync(teammate, adapter, member.chatId, transaction) ?? adapter.defaultMode;
    if (!ChatEngine.countsMode(here, mode) || own === source && mode === follows)
      return null;
    const isUnlisted = adapter.descriptor.learnsModes && !adapter.modes.some(t => t.id === follows);
    const followed = isUnlisted || own === source ? ModeLevels.mostOf(adapter, follows) : ModeLevels.levelOf(adapter, follows);
    const carried = isRemoved || isUnlisted || own === source ? null : ModeLevels.translate(here, followed);
    return ModeLevels.levelOf(here, mode) < (Object.isNull(carried) ? followed : ModeLevels.levelOf(here, carried)) ? own : null;
  }

  private async choiceOfAsync(teammate: Teammate, given: ChatMemberSettings | null, chatId: string): Promise<OfferedChoice | null> {
    if (Object.isNull(given))
      return null;
    const isElsewhere = teammate.isOnAnotherProvider(given);
    if (!isElsewhere && Object.isNull(given.model) && Object.isNull(given.effort) && Object.isNull(given.speed)
      && !given.usesDefaultEffort && !given.usesDefaultSpeed)
      return null;
    const asked = new ChatMemberSettings(given.model, given.effort, given.speed, isElsewhere ? given.providerId : null,
      !isElsewhere && given.usesDefaultEffort, !isElsewhere && given.usesDefaultSpeed);
    const there = teammate.inChat(given);
    const isMoved = there.providerId !== (await this.chats.teammateInAsync(teammate, chatId)).providerId;
    const next = isMoved ? null : await this.replySustain.nextOfKindAsync(there, asked, chatId);
    return await this.requireOfferedAsync(there, asked, next);
  }

  private async requireProviderAsync(id: string, transaction?: SqlTransaction): Promise<Provider> {
    const provider = await this.providers.findAsync(id, transaction);
    if (Object.isNull(provider))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatProviderNotFound(id), [id]);
    return provider;
  }

  public readOrganizationPlaceAsync(teammateId: string): Promise<readonly JsonObject[]> {
    return this.organizationChats.readOrganizationPlaceAsync(teammateId);
  }

  public openReportChatAsync(params: OrganizationReportParams): Promise<JsonObject> {
    return this.organizationChats.openReportChatAsync(params);
  }

  public openOrganizationChatAsync(chat: OrganizationChat): Promise<Chat> {
    return this.organizationChats.openOrganizationChatAsync(chat);
  }

  public listOutsideChatsAsync(): Promise<readonly JsonObject[]> {
    return this.outside.listOutsideChatsAsync();
  }

  public listOutsideAsync(): Promise<readonly JsonObject[]> {
    return this.outside.listOutsideAsync();
  }

  public readOutsideAsync(messageId: string): Promise<OutsideReply> {
    return this.outside.readOutsideAsync(messageId);
  }

  public forgetOutsideAsync(): Promise<void> {
    return this.outside.forgetOutsideAsync();
  }

  public async settleRestoredAsync(restoredFrom: Date, endAsync: (transaction: SqlTransaction) => Promise<void>): Promise<void> {
    const now = new Date().toISOString();
    const left = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const ended = await this.interruptOpenAsync(new Set(), () => Promise.resolve(Resources.formatReplyRestored(restoredFrom)), now, transaction);
      const stopped = await this.stopLeftSubAgentsAsync(transaction);
      const cancelled = await this.cancelLeftApprovalsAsync(now, transaction);
      const settled = await this.restoreSettlement.settleAsync(restoredFrom, transaction);
      await this.owedComparisons.forgetAllAsync(transaction);
      await endAsync(transaction);
      return new SettledWork(ended, stopped, cancelled, settled);
    });
    this.tellEnded(left.ended);
    this.tellStoppedSubAgents(left.stopped);
    this.tellCancelled(left.cancelled);
    await this.restoreSettlement.tellAsync(left.settled);
  }

  public async reconcileAsync(): Promise<readonly Message[]> {
    await this.passOnNotesAsync();
    const waited = await this.keptReplies.takeAsync((await this.messages.listOpenAsync()).filter(t => t.author === MessageAuthor.Provider));
    const kept = new Set([...waited.keys()].map(t => t.id));
    const now = new Date().toISOString();
    const { connection } = this.context.database;
    const ended = await connection.runInTransactionAsync(async transaction =>
      this.interruptOpenAsync(kept, async t => Object.isNull(t.startedAt) ? this.unsentNoteAsync(t, transaction) : Resources.replyInterruptedByStop, now, transaction));
    this.tellEnded(ended);
    this.tellStoppedSubAgents(await connection.runInTransactionAsync(async transaction => this.stopLeftSubAgentsAsync(transaction)));
    this.tellCancelled(await connection.runInTransactionAsync(async transaction => this.cancelLeftApprovalsAsync(now, transaction)));
    this.compareOwed();
    const unsent = new Set<string>();
    const edits = await this.context.instructionEdits.readTextsAsync();
    for (const approval of await this.approvals.listUnsentAnswersAsync()) {
      const queued = this.permissions.answerOf(approval, await this.requireMessageAsync(approval.messageId), edits);
      if (!Object.isNull(queued)) {
        this.permissions.queueAnswer(queued);
        unsent.add(queued.params.chatId);
      }
    }
    await this.dropQuietWakesAsync(null, kept);
    const waiting = (await this.wakes.listAsync(ChatWakeState.Waiting)).filter(t => !t.watchedIds.some(u => kept.has(u)));
    await this.startKeptAsync(waited);
    const folded = new Set<string>();
    for (const wake of waiting) {
      if (folded.has(wake.id))
        continue;
      const together = wake.kind === ChatWakeKind.Reply ? waiting.filter(t => t.kind === ChatWakeKind.Reply && t.chatId === wake.chatId) : [wake];
      for (const each of together)
        folded.add(each.id);
      await this.settleSafelyAsync(wake.chatId, async () => {
        if (together.length > 1) {
          await this.deliverLostWakesAsync(wake.chatId, together);
          return;
        }
        const lost = await this.lostOfAsync(wake);
        await this.deliverWakeAsync(wake.settled(ChatWakeState.Ready, lost.text, null, null), lost.text, lost.end);
      });
    }
    for (const chatId of unsent)
      await this.permissions.sendAnswersAsync(chatId);
    await this.waitingSends.resumeAsync();
    for (const chatId of new Set((await this.wakes.listAsync(ChatWakeState.Ready)).map(t => t.chatId)))
      await this.settleSafelyAsync(chatId, () => this.sendWakesAsync(chatId));
    this.reminderClock.start();

    return ended.map(t => t.message);
  }

  private compareOwed(): void {
    const comparing = this.owedComparisons.settleAsync(this.stoppingReads.signal).finally(() => this.background.delete(comparing));
    this.background.add(comparing);
  }

  public async rewindAsync(params: ChatRewindParams): Promise<ChatRewindResult> {
    this.ownCompactions.forget(params.chatId);
    const rewound = await this.workChecks.rewindAsync(params.chatId, stopAsync => this.keptSessions.rewindAsync(params, stopAsync));
    const removed = new Set(rewound.removedMessageIds);
    this.tasks?.stopReplies(removed);
    this.childRuns.stopReplies(removed);
    return rewound;
  }

  public rewindScopeAsync(params: ChatRewindParams): Promise<ChatRewindScope> {
    return this.keptSessions.rewindScopeAsync(params);
  }

  public async releaseFolderAsync(chatId: string): Promise<void> {
    await this.workChecks.stopChatAsync(chatId);
    await this.keptSessions.releaseFolderAsync(chatId);
  }

  public leaveFolderAsync<T>(chatId: string, change: (leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void>) => Promise<T>): Promise<T> {
    return this.folderLeaves.leaveAsync(chatId, change);
  }

  public releaseProjectAsync(project: Project): Promise<void> {
    return this.keptSessions.releaseProjectAsync(project);
  }

  public countProjectCheckpointsAsync(project: Project): Promise<number | null> {
    return this.keptSessions.countProjectCheckpointsAsync(project);
  }

  public owesWake(chatId: string): boolean {
    return this.owedWakes.owesChat(chatId);
  }

  public async readChatWorkAsync(params: ChatIdParams): Promise<ChatWork> {
    return await this.chatWork.readAsync((await this.requireChatAsync(params.chatId)).id);
  }

  public async archiveChatAsync(params: ChatArchiveParams): Promise<Chat> {
    if (params.anyway)
      return await this.chats.archiveAsync(params.chatId);
    await this.chatWork.requireNoneAsync(params.chatId);
    return await this.chats.archiveAsync(params.chatId, t => this.chatWork.requireNoRepliesAsync(params.chatId, t));
  }

  public requireNothingRunningAsync(chatId: string, change: string): Promise<void> {
    return this.runningWork.requireNothingRunningAsync(chatId, change);
  }

  public sweepFoldersAsync(signal: AbortSignal): Promise<void> {
    return this.keptSessions.sweepFoldersAsync(signal);
  }

  private async attachmentOfAsync(params: AttachmentReadParams, draft: Draft | null): Promise<MessageAttachment> {
    const attachment = await this.messages.findAttachmentAsync(params.chatId, params.path) ?? draft?.attachments.find(t => t.path === params.path);
    if (Object.isNullOrUndefined(attachment))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatAttachmentNotFound(params.path), [params.path]);
    return attachment;
  }

  public async cancelAsync(params: MessageIdParams): Promise<Message> {
    const unsent = this.savingSends.openReplyIds;
    const cancelled = await this.replyStops.cancelAsync(params);
    await this.holdRemindersAsync([cancelled], unsent);
    const group = this.findGroup(cancelled.chatId);
    if (!Object.isNull(group))
      this.track(cancelled.chatId, this.tellUnfinishedAsync(group));
    return cancelled;
  }

  public steerWaitingAsync(params: MessageIdParams): Promise<Message> {
    return this.urgentSends.steerAsync(params);
  }

  public async moveCommandAsync(params: CommandMoveParams): Promise<Message> {
    const work = [...this.state.replyRuns.keys()].find(t => t.message.id === params.messageId && !t.isEnded);
    const run = Object.isUndefined(work) ? undefined : this.state.replyRuns.get(work);
    if (Object.isUndefined(run)) {
      await this.requireMessageAsync(params.messageId);
      throw new ServiceException(ErrorCode.Conflict, Resources.formatReplyNotRunning(params.messageId), [params.messageId]);
    }
    return await run.moveCommandAsync(params.sequence, null);
  }

  public async moveReportCommandsAsync(params: ReportCommandMoveParams): Promise<CommandMoveResult> {
    const turn = this.requireTurn(params.senderToken);
    const sender = await this.sendPlanner.senderOfAsync(turn);
    const report = await this.organizationChats.requireReportAsync(String(sender.teammateId), params.reportId);
    await this.requireChatAsync(params.chatId);
    const work = [...this.state.replyRuns.keys()].find(t => t.message.chatId === params.chatId && t.message.teammateId === report.id && !t.isEnded);
    const run = Object.isUndefined(work) ? undefined : this.state.replyRuns.get(work);
    if (Object.isUndefined(run))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatNoReportReply(report.name, params.chatId), [params.chatId]);
    return await run.moveCommandsAsync(sender.name, () => this.checkMoverAsync(params.senderToken, turn, report.id));
  }

  public async answerPersonAsync(params: PersonAnswerParams): Promise<void> {
    const run = this.state.replyRuns.get(this.requireTurn(params.senderToken));
    if (Object.isUndefined(run) || !await run.answerPersonAsync(params.text))
      throw new ServiceException(ErrorCode.Conflict, Resources.noMessageToAnswer, []);
  }

  public async takeWaitingAsync(params: WaitingMessagesTakeParams): Promise<WaitingMessagesTaken> {
    const reader = this.requireTurn(params.senderToken);
    const run = this.state.replyRuns.get(reader);
    if (Object.isUndefined(run) || this.registry.get(run.requested.kind).takesNotes !== true || run.steerHold === SteerHold.ReplyEnd)
      throw new ServiceException(ErrorCode.Conflict, Resources.takesNoWaiting, []);
    const persons = await this.waitingSends.takeQueuedAsync(reader.message);
    const others = await this.urgentSends.takeAllAsync(reader, persons.left.length > 0);
    return new WaitingMessagesTaken(persons.fromPerson, others.fromOthers, [...persons.left, ...others.left]);
  }

  private async checkMoverAsync(token: string, turn: ReplyWork, reportId: string): Promise<void> {
    const sender = await this.sendPlanner.senderOfAsync(turn);
    await this.organizationChats.requireReportAsync(String(sender.teammateId), reportId);
    if (this.state.turns.get(token) !== turn || turn.run.signal.aborted)
      throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
  }

  public async approvePlanAsync(params: MessageIdParams): Promise<MessageSendOutcome> {
    await this.goOnAsync((await this.requireMessageAsync(params.messageId)).chatId);
    const approval = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const reply = await this.requireMessageAsync(params.messageId, transaction);
      const chat = await this.chats.findAsync(reply.chatId, transaction);
      const plan = ReplyPlan.ofDetails(reply.details);
      const teammateId = reply.teammateId ?? chat?.responder?.teammateId ?? null;
      if (!reply.awaitsPlanApproval(chat) || Object.isNull(plan) || Object.isNull(plan.title) || Object.isNull(teammateId)
        || !await this.messages.isPlanWaitingAsync(reply, transaction))
        throw new ServiceException(ErrorCode.Conflict, Resources.formatPlanNotAwaitingApproval(reply.id), [reply.id]);
      const approval = new PlanApproval(reply, plan.title, plan.text, teammateId);
      await this.messages.updateAsync(approval.approved, transaction);
      await this.chats.approvePlanAsync(reply.chatId, teammateId, transaction);
      return approval;
    });
    const { reply, teammateId } = approval;
    try {
      const prompt = Resources.formatInstruction(InstructionKey.PlanApproved, await this.context.instructionEdits.readTextsAsync());
      const followed = await this.sendOrQueueAsync(new MessageSendParams(reply.chatId, prompt, null, null, [], [], teammateId));
      const stored = await this.messages.findAsync(reply.id);
      if (!Object.isNull(stored))
        this.events.publish(new Event(EventName.MessageUpdated, stored.toJson()));
      this.events.publish(new Event(EventName.StateInvalidated, null));
      return followed;
    }
    catch (error) {
      const reopened = await this.context.database.connection.runInTransactionAsync(async transaction => {
        const stored = await this.messages.findAsync(reply.id, transaction);
        if (Object.isNull(stored) || !await this.messages.isPlanWaitingAsync(reply, transaction))
          return null;
        const waiting = approval.withdrawnFrom(stored);
        await this.messages.updateAsync(waiting, transaction);
        await this.chats.reopenPlanAsync(reply.chatId, teammateId, transaction);
        return approval.hasLaterSteps(stored) ? waiting : null;
      });
      if (!Object.isNull(reopened))
        this.events.publish(new Event(EventName.MessageUpdated, reopened.toJson()));
      throw error;
    }
  }

  public async cancelChatAsync(params: ChatIdParams, senderToken: string | null = null): Promise<readonly ChatStoppedReply[]> {
    const unsent = this.savingSends.openReplyIds;
    const stopped = await this.replyStops.cancelChatAsync(params, Object.isNull(senderToken) ? null : this.teammateWith(senderToken));
    await this.holdRemindersAsync(stopped.filter(t => !t.helpersOnly).map(t => t.reply), unsent);
    return stopped;
  }

  public takeUnsentBack(params: ChatIdParams, sendId: string | null = null): void {
    this.savingSends.takeUnsentBack(params.chatId, sendId);
  }

  private async holdRemindersAsync(stopped: readonly Message[], unsent: ReadonlySet<string>): Promise<readonly Message[]> {
    for (const reply of stopped.filter(t => t.status === MessageStatus.Cancelled && !unsent.has(t.id)))
      await this.reminders.holdAsync(reply.chatId, reply.teammateId);
    return stopped;
  }

  private teammateWith(token: string): string {
    const turn = this.state.turns.get(token);
    return Object.isUndefined(turn) ? Resources.unknownTeammate : this.nameOf(turn.message);
  }

  public async stopRunningAsync(params: MessageIdsParams): Promise<readonly Message[]> {
    const unsent = this.savingSends.openReplyIds;
    return await this.holdRemindersAsync(await this.replyStops.stopRunningAsync(params), unsent);
  }

  public async setResponderAsync(params: ChatResponderParams): Promise<Chat> {
    this.modeGate.changed(null, params.chatId);
    const chosenId = params.responder?.teammateId ?? null;
    const held = await this.goOnAsync(params.chatId, chosenId);
    if (params.chosen && !Object.isNull(chosenId) && !Object.isNull(held.inheritance))
      await this.tellGivenAsync(held, await this.heirs.chooseAsync(params.chatId, chosenId));
    const chat = await this.chats.setResponderAsync(params);
    if (!Object.isNull(held.inheritance) && Object.isNull(chat.inheritance))
      this.track(chat.id, this.resumeSendingAsync(chat.id));
    this.modeGate.changed(null, chat.id);
    await this.withdrawRefusedAsync(null, chat.id);
    return chat;
  }

  public async forgetAsync(chatIds: readonly string[]): Promise<void> {
    this.titles.forget(chatIds);
    for (const chatId of chatIds) {
      this.replyHops.delete(chatId);
      this.restrictions.delete(chatId);
      await this.keptSessions.forgetAsync(chatId);
      this.ownCompactions.forget(chatId);
    }
    for (const item of [...this.state.unsaved.keys()].filter(t => chatIds.includes(t.message.chatId)))
      this.state.unsaved.delete(item);
    this.sharedFailures.forget(chatIds);
    this.stoppedCommands.forget(chatIds);
    this.lastingWorks.forget(chatIds);
    await this.dropQuietWakesAsync(chatIds);
    for (const wake of (await this.wakes.listAsync(ChatWakeState.Waiting)).filter(t => chatIds.includes(t.watchedChatId)))
      await this.settleSafelyAsync(wake.chatId, async () => {
        const text = Resources.formatWakeChatDeleted(wake.watchedChatId, 1, await this.context.instructionEdits.readTextsAsync());
        await this.deliverWakeAsync(wake.settled(ChatWakeState.Ready, text, null, null), text, ProtocolResources.wakeChatDeletedEnd);
      });
  }

  public forgetTeammate(teammateId: string, chatId: string | null): void {
    this.stoppedCommands.forgetTeammate(teammateId, chatId);
  }

  public cancelCommandLaunches(chatId: string | null): void {
    this.childRuns.cancelLaunches(chatId);
  }

  public cancelTeammateLaunches(teammateId: string): void {
    this.childRuns.cancelTeammateLaunches(teammateId);
  }

  public modeChanged(teammateId: string | null, chatId: string | null): void {
    this.modeGate.changed(teammateId, chatId);
  }

  public planFirstRequested(chatId: string): void {
    this.modeGate.planFirst(chatId);
  }

  public async regateAsync(teammateId: string, chatId: string | null): Promise<void> {
    this.modeGate.changed(teammateId, chatId);
    for (const [item, run] of [...this.state.replyRuns])
      if (item.message.teammateId === teammateId && (Object.isNull(chatId) || item.message.chatId === chatId) && run.isDispatched) {
        const refusal = await run.modeRefusalAsync(ModeGatePath.Push);
        if (!Object.isNull(refusal))
          run.stopRefused(refusal);
      }
    await this.withdrawRefusedAsync(teammateId, chatId);
  }

  public restrict(chatId: string | null): void {
    this.restrictionCount++;
    if (Object.isNull(chatId))
      this.restrictedEverywhere = this.restrictionCount;
    else
      this.restrictions.set(chatId, this.restrictionCount);
  }

  public restrictionEpochOf(chatId: string): number {
    const own = this.restrictions.get(chatId);
    return Object.isUndefined(own) ? this.restrictedEverywhere : Math.max(own, this.restrictedEverywhere);
  }

  public async planFirstAsync(chatId: string): Promise<void> {
    this.restrict(chatId);
    const chat = await this.chats.findAsync(chatId);
    if (!Object.isNull(chat)) {
      this.childRuns.planFirst(chat);
      for (const [work, run] of this.state.replyRuns)
        if (work.message.chatId === chatId && chat.plansFirst(work.message.teammateId))
          run.ceiling.planFirst();
    }
    const restricting: Promise<void>[] = [];
    for (const [id, run] of [...this.state.runs]) {
      const reply = await this.messages.findAsync(id);
      const provenance = reply?.provenance;
      const session = provenance?.nativeSessionId;
      if (!run.isOpen || reply?.chatId !== chatId || Object.isNullOrUndefined(provenance) || Object.isNullOrUndefined(session)
        || !await this.plansFirstAsync(chatId, provenance.requested.kind, reply.teammateId))
        continue;
      const adapter = this.registry.get(provenance.requested.kind);
      if (!ReadOnlyLaunch.isReadOnly(provenance.requested, adapter) || ReplyPlan.ofDetails(reply.details)?.approved === true)
        restricting.push(this.restrictSessionAsync(reply, adapter, session));
    }
    await Promise.all(restricting);
    await this.withdrawRefusedAsync(null, chatId);
  }

  private async restrictSessionAsync(reply: Message, adapter: IProviderAdapter, session: string): Promise<void> {
    if (await PlanFirstGate.confirmsAsync(adapter, session, this.log))
      return;
    const run = this.state.runs.get(reply.id);
    if (run?.isOpen !== true)
      return;
    await this.stopStepAsync(reply, this.releaseSessionAsync(reply, session));
    await this.stopStepAsync(reply, this.stopUnplannedAsync(reply, run, adapter));
    if (!Object.isUndefined(adapter.closeSessions))
      await this.stopStepAsync(reply, adapter.closeSessions([session]));
  }

  private async releaseSessionAsync(reply: Message, session: string): Promise<void> {
    if (await this.holdsSessionAsync(reply, session))
      await this.resetSessionAsync(new ChatSessionResetParams(reply.chatId, reply.teammateId));
  }

  private async holdsSessionAsync(reply: Message, session: string): Promise<boolean> {
    return !Object.isNull(reply.teammateId)
      && (await this.chats.findMemberAsync(new ChatMemberParams(reply.chatId, reply.teammateId)))?.nativeSessionId === session;
  }

  private async stopStepAsync(reply: Message, step: Promise<unknown>): Promise<void> {
    try {
      await step;
    }
    catch (error) {
      this.log?.write(Resources.formatPlanFirstStopFailed(reply.id, Resources.formatFailureKind(error)));
    }
  }

  private async stopUnplannedAsync(reply: Message, run: ActiveRun, adapter: IProviderAdapter): Promise<void> {
    const text = Resources.formatPlanFirstNotConfirmed(adapter.descriptor.displayName);
    run.noteStop(text);
    const stopped = await this.cancelAsync(new MessageIdParams(reply.id));
    if (stopped.details.some(t => t.kind === DetailKind.Note && t.text === text))
      return;
    const now = new Date().toISOString();
    const noted = stopped.withDetail(new MessageDetail(stopped.details.length, DetailKind.Note, text, null, now));
    await this.messages.updateEndedAsync(noted);
    this.events.publish(new Event(EventName.MessageUpdated, noted.toJson()));
  }

  public decideAsync(params: ApprovalDecideParams): Promise<Approval> {
    return this.permissions.decideAsync(params, this.modeGate.planVersion);
  }

  public async stopAgentsAsync(): Promise<void> {
    this.state.agentStops.stop();
    this.savingSends.noteAgentsStopped();
    const working = [...this.state.groups.values()].flat().filter(t => !t.isEnded);
    const stop = new ReplyStop();
    for (const item of working)
      item.run.noteStopper(stop);
    const ids = new Set(working.map(t => t.message.id));
    const lasting = [...this.state.runs.values()].filter(t => t.isOpen && !ids.has(t.messageId));
    const ended = await Promise.allSettled([
      ...working.map(t => this.replyStops.stopAsync(t)),
      ...lasting.map(t => t.cancelAfterTurn()),
      ...[...this.state.unsaved.values()].map(t => t()),
      this.workChecks.stopAllAsync(),
      this.childRuns.stopSubAgentsAsync(),
      this.ownCompactions.stopAllAsync()
    ]);
    for (const stop of ended)
      if (stop.status === "rejected")
        this.log?.write(Resources.formatAgentNotStopped(Resources.formatFailureKind(stop.reason)));
    for (const chatId of new Set((await this.wakes.listAsync(ChatWakeState.Ready)).map(t => t.chatId)))
      await this.waitingSends.showWaitingAsync(chatId);
  }

  public prepareUpdate(): void {
    this.state.agentStops.prepareUpdate();
  }

  public noteProgramRefused(kind: string | null, providerId: string | null): void {
    this.state.agentStops.noteRefused(kind, providerId);
  }

  public giveUpUpdateAsync(): Promise<void> {
    this.state.agentStops.endUpdate();
    return this.sendHeldAsync();
  }

  public resumeAgentsAsync(): Promise<void> {
    this.state.agentStops.resume();
    return this.sendHeldAsync();
  }

  private async sendHeldAsync(): Promise<void> {
    const ready = (await this.wakes.listAsync(ChatWakeState.Ready)).map(t => t.chatId);
    for (const chatId of new Set(ready))
      await this.waitingSends.showWaitingAsync(chatId);
    for (const chatId of new Set([...this.permissions.answerChatIds, ...await this.waitingSends.chatIdsAsync(), ...ready]))
      if (!this.resumingChats.has(chatId))
        this.track(chatId, this.resumeSendingAsync(chatId));
  }

  public stopSessionAsync(session: string, reason: string): Promise<void> {
    return this.toolCalls.stopSessionAsync(session, reason);
  }

  public listMcpToolsAsync(params: McpToolListParams, signal: AbortSignal = new AbortController().signal): Promise<readonly JsonObject[]> {
    return this.toolCalls.listMcpToolsAsync(params, signal);
  }

  public callMcpToolAsync(params: McpToolCallParams, signal: AbortSignal = new AbortController().signal): Promise<JsonObject> {
    return this.toolCalls.callMcpToolAsync(params, signal);
  }

  public acceptsSessionTokenAsync(token: string): Promise<boolean> {
    return this.toolCalls.acceptsSessionTokenAsync(token);
  }

  public senderTokenOf(session: string): string | null {
    return this.toolCalls.senderTokenOf(session);
  }

  public async waitForIdle(): Promise<void> {
    await Promise.all([...this.completions.values()]);
    while (this.background.size > 0)
      await Promise.all([...this.background]);
    await this.ownCompactions.idleAsync();
  }

  public get areAgentsStopped(): boolean {
    return this.state.agentStops.isStopped;
  }

  public async isChatBusyAsync(chatId: string): Promise<boolean> {
    return !await this.isIdleAsync(chatId) || await this.isHeldAsync(chatId);
  }

  public async sendAutomationAsync(send: AutomationSend, stopped: AbortSignal,
    keepAsync: (reply: Message, transaction: SqlTransaction) => Promise<void>): Promise<MessageSendResult> {
    const sender = new MessageSender(send.chatId, null, send.name, false, false, send.automation);
    const teammate = await this.requireTeammateAsync(send.teammateId);
    const refusal = await this.limitRefusalAsync(teammate, send.chatId, AnswerLimit.of(sender));
    if (!Object.isNull(refusal))
      throw new ServiceException(ErrorCode.Conflict, refusal, [send.teammateId]);
    if (await this.capEndsTasksAsync(teammate, send.chatId, AnswerLimit.of(sender)))
      throw new ServiceException(ErrorCode.Conflict, Resources.automationEndsTasks, [send.chatId]);
    const params = new MessageSendParams(send.chatId, send.text, null, null, [], [], teammate.id);
    const start = new AutomationStart(send.startsAnew
      ? t => this.endSessionAsync(new ChatSessionResetParams(send.chatId, teammate.id), teammate, null, t) : null, keepAsync,
    ended => this.tellSessionEnded(teammate.id, ended), stopped);
    const saving = new SavingSend(send.chatId, null, false, null, start);
    const result = await this.savingSends.followAsync(saving, undefined,
      () => this.sendPlanner.sendMessageAsync(params, null, null, undefined, sender, false, stopped, saving));
    if (send.startsAnew)
      await this.reminders.tellAsync(send.chatId);
    return result;
  }

  public async listAutomationRepliesAsync(automationId: string | null): Promise<readonly Message[]> {
    const replies: Message[] = [];
    for (const reply of (await this.messages.listOpenAsync()).filter(t => t.author === MessageAuthor.Provider)) {
      const { automation } = await this.answerLimitAsync(reply);
      if (!Object.isNull(automation) && (Object.isNull(automationId) || automation.automationId === automationId))
        replies.push(reply);
    }
    return replies;
  }

  public async automationModeAsync(teammateId: string, chatId: string | null, mode: string | null): Promise<AutomationMode> {
    const called = await this.requireTeammateAsync(teammateId);
    const teammate = Object.isNull(chatId) ? called : await this.chats.teammateInAsync(called, chatId);
    const kind = await this.ownKindOfAsync(teammate);
    if (Object.isNull(kind))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatAutomationProviderMissing(teammate.name), [teammateId]);
    const adapter = this.registry.get(kind);
    const own = (Object.isNull(chatId) ? teammate.mode : await this.ownModeOfAsync(teammate, kind, chatId, AnswerLimit.none)) ?? adapter.defaultMode;
    const id = mode ?? own;
    if (Object.isNull(id) && adapter.modes.length > 0)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatAutomationModeUnknown(teammate.name), [teammateId]);
    if (id !== own && !adapter.modes.some(t => t.id === id && t.id !== adapter.planMode))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatAutomationModeUnkept(adapter.descriptor.displayName), [String(id)]);
    if (id !== own && !AutomationModes.isLower(adapter, id, own))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatAutomationModeTooHigh(teammate.name), [teammateId]);
    return new AutomationMode(kind, id, AutomationModes.levelOf(adapter, id), adapter.modes.find(t => t.id === id)?.name ?? null);
  }

  public automationUsageAsync(teammateId: string, chatId: string | null, automation: SenderAutomation): Promise<AutomationUsage | null> {
    return this.usageHandOffs.usageOfAsync(teammateId, chatId, new AnswerLimit(false, automation));
  }

  public async startedByItselfAsync(senderToken: string): Promise<boolean> {
    return !Object.isNull((await this.answerLimitAsync(this.runningReplyOf(senderToken))).automation);
  }

  public askPermissionAsync(session: string, module: string, ask: PermissionAsk, signal: AbortSignal): Promise<PermissionAnswer> {
    return this.permissions.askPermissionAsync(session, module, ask, signal);
  }

  public startSubAgentAsync(params: SubAgentStartParams): Promise<SubAgent> {
    return this.childRuns.startSubAgentAsync(params);
  }

  public waitSubAgents(params: SubAgentWaitParams): Promise<SubAgentWaitResult> {
    return this.childRuns.waitSubAgents(params);
  }

  public stopSubAgent(params: SubAgentStopParams): Promise<SubAgent> {
    return this.childRuns.stopSubAgent(params);
  }

  public startCommandAsync(params: CommandStartParams, signal?: AbortSignal): Promise<BackgroundTask> {
    return this.childRuns.startCommandAsync(params, signal);
  }

  public startAskedCommandAsync(params: CommandStartParams, signal: AbortSignal, askAsync: (ask: CommandAsk) => Promise<void>): Promise<BackgroundTask> {
    return this.childRuns.startCommandAsync(params, signal, askAsync);
  }

  private async unsentNoteAsync(reply: Message, transaction: SqlTransaction): Promise<string> {
    const trigger = Object.isNull(reply.inReplyTo) ? null : await this.messages.findAsync(reply.inReplyTo, transaction);
    if (trigger?.author !== MessageAuthor.User)
      return Resources.replyMaybeNotSent;
    const later = await this.messages.listAsync(new MessageListParams(trigger.chatId, trigger.sequence), transaction);
    return later.some(t => t.inReplyTo === trigger.id && !Object.isNull(t.startedAt)) ? Resources.replyMaybeNotSent : Resources.replyNotSent;
  }

  public async shutdown(): Promise<void> {
    this.state.close();
    this.replyPictures.close();
    this.stoppingReads.abort();
    this.folderLeaves.close();
    this.owedWakes.clear();
    this.context.projectActivity.releaseWaiting();
    this.context.scratchActivity.releaseWaiting();
    this.state.agentStops.endUpdate();
    this.state.agentStops.resume();
    await this.reminderClock.stopAsync();
    await this.workChecks.stopAllAsync();
    await this.titles.shutdown();
    await this.childRuns.stopAllAsync();
    await this.ownCompactions.stopAllAsync();
    await this.savingSends.closeAsync();
    await this.waitForIdle();
  }

  private async requireTeammateAsync(id: string | null, transaction?: SqlTransaction): Promise<Teammate> {
    const teammate = await this.teammates.findAsync(id, transaction);
    if (Object.isNull(teammate))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatTeammateNotFound(String(id)), [String(id)]);
    return teammate;
  }

  private async requireOfferedAsync(teammate: Teammate, settings: ChatMemberSettings, next: TeammateFallback | null): Promise<OfferedChoice> {
    const own = new ChatMemberSettings(teammate.model, teammate.effort, teammate.speed);
    const listed = Object.isNull(next) ? own : new ChatMemberSettings(next.model, next.effort);
    const nextOwn = Object.isNull(settings.model) ? listed : own;
    const offered = await this.offeredOfAsync(next?.providerId ?? teammate.providerId, nextOwn, settings);
    if (!Object.isString(offered))
      return offered;
    const kept = Object.isNull(next) ? offered : await this.offeredOfAsync(teammate.providerId, own, settings);
    if (!Object.isString(kept))
      return kept;
    throw new ServiceException(ErrorCode.InvalidParams, offered, [teammate.id]);
  }

  private async offeredOfAsync(providerId: string, own: ChatMemberSettings, settings: ChatMemberSettings): Promise<OfferedChoice | string> {
    const provider = await this.providers.findAsync(providerId);
    const list = Object.isNull(provider) || !this.registry.has(provider.kind) ? null
      : await this.listModelsAsync(provider).catch(() => null);
    if (Object.isNull(provider) || Object.isNull(list) || list.partial)
      return new OfferedChoice(settings, own.model, new ModelNames([]));
    return OfferedSettings.refusalOf(provider.label, list, own.model, settings, own.effort, own.speed)
      ?? new OfferedChoice(new ChatMemberSettings(ProviderModel.exactIdIn(list.models, settings.model), settings.effort, settings.speed, settings.providerId,
        settings.usesDefaultEffort, settings.usesDefaultSpeed), own.model, new ModelNames(list.models));
  }

  private readsLimits(provider: Provider): boolean {
    return Object.isNull(provider.serverAddress) && this.registry.has(provider.kind) && this.registry.get(provider.kind).descriptor.reportsLimits;
  }

  private async lackingAsync(accounts: readonly Provider[], model: string, transaction?: SqlTransaction): Promise<readonly string[]> {
    const lacking: string[] = [];
    const unknown: Provider[] = [];
    for (const provider of accounts) {
      if (Object.isUndefined(transaction) && this.canReply(provider))
        void this.keptModels.ofAsync(provider);
      const models = this.keptModels.knownOf(provider);
      if (models.length === 0)
        unknown.push(provider);
      else if (Object.isUndefined(ProviderModel.findIn(models, model)))
        lacking.push(provider.id);
    }
    const saved = unknown.length === 0 ? [] : await this.registry.savedLackingAsync?.(unknown, model, transaction) ?? [];
    return [...lacking, ...saved];
  }

  private async offeredOnAsync(provider: Provider, settings: ChatMemberSettings): Promise<ChatMemberSettings | null> {
    const models = await this.keptModels.ofAsync(provider);
    if (models.length === 0)
      return settings;
    const list = new ProviderModelList(models, null);
    const withoutSpeed = new ChatMemberSettings(settings.model, settings.effort);
    const offered = [settings, withoutSpeed].find(t => Object.isNull(OfferedSettings.refusalOf(provider.label, list, null, t)));
    return Object.isUndefined(offered) ? null
      : new ChatMemberSettings(ProviderModel.exactIdIn(models, offered.model), offered.effort, offered.speed);
  }

  private async windowOnAsync(teammate: Teammate, provider: Provider, model: string | null): Promise<number | null> {
    const chosen = teammate.contextWindow;
    if (Object.isNull(chosen) || model === teammate.model && (await this.providers.findAsync(teammate.providerId))?.kind === provider.kind)
      return chosen;
    const models = await this.keptModels.ofAsync(provider);
    const window = models.length === 0 ? chosen : ProviderModel.findIn(models, model)?.contextWindows?.largestUpTo(chosen) ?? null;
    const own = Object.isNull(window) ? null : await this.messages.findOwnWindowTokensAsync(provider.id, model);
    return !Object.isNull(window) && !Object.isNull(own) && window >= own ? null : window;
  }

  private canReply(provider: Provider | null): boolean {
    return !Object.isNull(provider) && provider.enabled && provider.authStatus !== AuthStatus.LoggedOut && this.registry.has(provider.kind);
  }

  private async chatModeOfAsync(called: Teammate, kind: string, chatId: string, limit: AnswerLimit, transaction?: SqlTransaction): Promise<string | null> {
    const teammate = await this.chats.teammateInAsync(called, chatId, transaction);
    const source = await this.ownKindOfAsync(teammate, transaction);
    if (source === kind)
      return this.ownModeOfAsync(teammate, kind, chatId, limit, transaction);
    return ModeLevels.translate(this.registry.get(kind), await this.carriedCeilingOfAsync(teammate, source, chatId, limit, transaction));
  }

  private async unkeptFallbacksAsync(teammate: Teammate, chatId: string, limit: AnswerLimit,
    transaction?: SqlTransaction): Promise<ReadonlySet<string>> {
    const unkept = new Set<string>();
    for (const fallback of teammate.takeOvers) {
      const provider = await this.providers.findAsync(fallback.providerId, transaction);
      if (!Object.isNull(provider) && this.registry.has(provider.kind) && !await this.keepsModeAsync(teammate, provider.kind, chatId, limit, transaction))
        unkept.add(provider.id);
    }
    return unkept;
  }

  private async keepsModeAsync(called: Teammate, kind: string, chatId: string, limit: AnswerLimit, transaction?: SqlTransaction): Promise<boolean> {
    const teammate = await this.chats.teammateInAsync(called, chatId, transaction);
    const source = await this.ownKindOfAsync(teammate, transaction);
    return source === kind
      || !Object.isNull(ModeLevels.translate(this.registry.get(kind), await this.carriedCeilingOfAsync(teammate, source, chatId, limit, transaction)));
  }

  private async withdrawRefusedAsync(teammateId: string | null, chatId: string | null): Promise<void> {
    for (const [item, run] of [...this.state.replyRuns])
      if ((Object.isNull(teammateId) || item.message.teammateId === teammateId) && (Object.isNull(chatId) || item.message.chatId === chatId))
        await run.withdrawRefusedAsync();
  }

  private async readsLeftAsync(run: ReplyRun, reply: Message, requested: RequestedSettings): Promise<readonly string[] | null> {
    const open = this.state.sessions.find(t => t.run === run);
    const mode = await this.toolModeOfAsync(open ?? new ReplyMode(reply, this.modeIn(requested), run));
    return mode?.readOnly === true ? open?.session.readTools() ?? [] : null;
  }

  private async modeGateCeilingAsync(item: ModeGateItem): Promise<ModeGateCeiling | null> {
    const reply = item.reply;
    const called = await this.teammates.findAsync(reply.teammateId);
    if (Object.isNull(called))
      return null;
    const teammate = await this.chats.teammateInAsync(called, reply.chatId);
    const ownKind = await this.ownKindOfAsync(teammate);
    const limit = await this.answerLimitAsync(reply, undefined, item.ownerIds);
    const level = item.kind === ownKind ? await this.modeCeilingOfAsync(teammate, ownKind, reply.chatId, limit)
      : await this.carriedCeilingOfAsync(teammate, ownKind, reply.chatId, limit);
    const ownMode = Object.isNull(ownKind) ? null : await this.ownModeOfAsync(teammate, ownKind, reply.chatId, limit);
    const planner = item.planner;
    const plansFirst = Object.isNull(planner) ? await this.plansFirstAsync(reply.chatId, item.kind, teammate.id)
      : await this.plansFirstAsync(reply.chatId, planner.kind, planner.teammateId);
    return new ModeGateCeiling(teammate.name, level, plansFirst, ownKind, ownMode);
  }

  private async ownKindOfAsync(teammate: Teammate, transaction?: SqlTransaction): Promise<string | null> {
    const provider = await this.providers.findAsync(teammate.providerId, transaction);
    return Object.isNull(provider) || !this.registry.has(provider.kind) ? null : provider.kind;
  }

  private async modeCeilingOfAsync(teammate: Teammate, source: string | null, chatId: string, limit: AnswerLimit,
    transaction?: SqlTransaction): Promise<number> {
    return Object.isNull(source) ? Resources.handOffReadOnlyLevel
      : ModeLevels.levelOf(this.registry.get(source), await this.ownModeOfAsync(teammate, source, chatId, limit, transaction));
  }

  private async carriedCeilingOfAsync(teammate: Teammate, source: string | null, chatId: string, limit: AnswerLimit,
    transaction?: SqlTransaction): Promise<number> {
    if (Object.isNull(limit.automation) || Object.isNull(source))
      return this.modeCeilingOfAsync(teammate, source, chatId, limit, transaction);
    const adapter = this.registry.get(source);
    const mode = await this.ownModeOfAsync(teammate, source, chatId, limit, transaction);
    return AutomationModes.levelOf(adapter, mode ?? adapter.defaultMode) ?? Resources.handOffReadOnlyLevel;
  }

  private async ownModeOfAsync(teammate: Teammate, kind: string, chatId: string, limit: AnswerLimit, transaction?: SqlTransaction): Promise<string | null> {
    const mode = await this.cappedModeOfAsync(teammate, kind, chatId, limit, transaction);
    return Object.isNull(limit.automation) ? mode : AutomationModes.requireWithin(this.registry.get(kind), mode, limit.automation);
  }

  private async limitRefusalAsync(called: Teammate, chatId: string, limit: AnswerLimit, transaction?: SqlTransaction): Promise<string | null> {
    const teammate = await this.chats.teammateInAsync(called, chatId, transaction);
    const kind = await this.ownKindOfAsync(teammate, transaction);
    if (Object.isNull(limit.automation) || Object.isNull(kind))
      return null;
    const adapter = this.registry.get(kind);
    const mode = await this.cappedModeOfAsync(teammate, kind, chatId, limit, transaction);
    return AutomationModes.within(adapter, mode, limit.automation).length === 0 ? AutomationModes.refusalOf(adapter, limit.automation) : null;
  }

  private async cappedModeOfAsync(teammate: Teammate, kind: string, chatId: string, limit: AnswerLimit, transaction?: SqlTransaction): Promise<string | null> {
    const chosen = (await this.chats.findMemberAsync(new ChatMemberParams(chatId, teammate.id), transaction))?.mode ?? null;
    const adapter = this.registry.get(kind);
    const own = await this.outside.isOutsideAsync(chatId, transaction);
    const mode = ChatEngine.countsMode(adapter, chosen) ? chosen : await this.followedModeAsync(teammate, adapter, chatId, transaction);
    const isCapped = adapter.descriptor.learnsModes ? !Object.isNull(mode) : adapter.modes.some(t => t.id === mode && t.unrestricted);
    return limit.isOutside && !own && isCapped ? adapter.defaultMode : mode;
  }

  private async followedModeAsync(teammate: Teammate, adapter: IProviderAdapter, chatId: string, transaction?: SqlTransaction): Promise<string | null> {
    return await this.outside.isOutsideAsync(chatId, transaction) ? adapter.defaultMode : teammate.mode;
  }

  private async capEndsTasksAsync(called: Teammate, chatId: string, limit: AnswerLimit = AnswerLimit.outside): Promise<boolean> {
    if ((await this.runningWork.runningTasksAsync(chatId)).length === 0)
      return false;
    const teammate = await this.chats.teammateInAsync(called, chatId);
    for (const provider of await this.providers.listAsync())
      if (provider.id === teammate.providerId && this.registry.has(provider.kind)
        && await this.chatModeOfAsync(teammate, provider.kind, chatId, limit) !== await this.chatModeOfAsync(teammate, provider.kind, chatId, AnswerLimit.none))
        return true;
    return false;
  }

  private async answerLimitAsync(reply: Message, transaction?: SqlTransaction, ownerIds: readonly string[] = []): Promise<AnswerLimit> {
    return AnswerLimit.lowestOf((await this.originsOfAsync(reply, ownerIds, transaction)).map(t => AnswerLimit.ofMessage(t)));
  }

  private async originsOfAsync(message: Message, ownerIds: readonly string[], transaction?: SqlTransaction): Promise<readonly Message[]> {
    const others = await this.foundAsync(ownerIds.filter(t => t !== message.id), transaction);
    const found = others.length === 0 || ownerIds.includes(message.id) ? [message, ...others] : [...others];
    const origins: Message[] = [];
    for (const each of found) {
      const triggers = await this.triggersOfAsync(each, transaction);
      if (triggers.length === 0)
        origins.push(each);
      found.push(...triggers.filter(t => !found.some(u => u.id === t.id)));
    }
    return origins;
  }

  private async triggersOfAsync(message: Message, transaction?: SqlTransaction): Promise<readonly Message[]> {
    const payloads = message.details.map(t => t.payload).filter(JsonObjects.is);
    const ownerIds = payloads.flatMap(t => ChatWakes.ownerIdsOf(t));
    const owners = await this.foundAsync(ownerIds, transaction);
    if (owners.length < new Set(ownerIds).size && AnswerLimit.isKeptBy(message))
      return [];
    if (owners.length > 0)
      return owners;
    const sources = payloads.flatMap(t => [t[Resources.wakeSourceMessageField], t[Resources.checkedReplyField]]);
    return (await this.foundAsync([message.inReplyTo, ...sources].filter(Object.isString), transaction)).slice(0, 1);
  }

  private async foundAsync(ids: readonly string[], transaction?: SqlTransaction): Promise<readonly Message[]> {
    const found: Message[] = [];
    for (const id of new Set(ids)) {
      const message = await this.messages.findAsync(id, transaction);
      if (!Object.isNull(message))
        found.push(message);
    }
    return found;
  }

  private async startedRequestedAsync(reply: Message, transaction?: SqlTransaction): Promise<RequestedSettings> {
    return await this.currentRequestedAsync(reply, ReplyProvenance.of(reply).requested, transaction);
  }

  private async currentRequestedAsync(reply: Message, requested: RequestedSettings, transaction?: SqlTransaction,
    ownerIds: readonly string[] = []): Promise<RequestedSettings> {
    const teammate = await this.teammates.findAsync(reply.teammateId, transaction);
    const planFirst = await this.plansFirstAsync(reply.chatId, requested.kind, reply.teammateId, transaction);
    if (Object.isNull(teammate))
      return requested.withPlanFirst(planFirst);
    const limit = await this.answerLimitAsync(reply, transaction, ownerIds);
    const mode = await this.chatModeOfAsync(teammate, requested.kind, reply.chatId, limit, transaction);
    return (mode === requested.mode ? requested : new RequestedSettings(requested.kind, requested.model, requested.effort, requested.speed, mode, false,
      requested.contextWindow))
      .withPlanFirst(planFirst);
  }

  private async wakeRequestedAsync(source: Message, requested: RequestedSettings, ownerIds: readonly string[]): Promise<RequestedSettings> {
    const { mode } = await this.currentRequestedAsync(source, ReplyProvenance.of(source).requested, undefined, ownerIds);
    return mode === requested.mode ? requested
      : new RequestedSettings(requested.kind, requested.model, requested.effort, requested.speed, mode, requested.planFirst, requested.contextWindow);
  }

  private async wakeReachAsync(source: Message, provenance: Provenance, ownerIds: readonly string[]): Promise<WakeReach> {
    const requested = await this.wakeRequestedAsync(source, provenance.requested, ownerIds);
    const planFirst = await this.plansFirstAsync(source.chatId, requested.kind, source.teammateId);
    const provider = await this.wakeProviderAsync(source);
    if (this.registry.has(requested.kind) && ReadOnlyLaunch.isReadOnly(requested.withPlanFirst(planFirst), this.registry.get(requested.kind)))
      return new WakeReach(true, ReadOnlyLaunch.providerOf(provider), []);
    const reached = await this.reachingServersAsync(provider, source.teammateId);
    return new WakeReach(false, provider, reached.servers, reached.values);
  }

  private async wakeProviderAsync(source: Message): Promise<Provider | null> {
    const teammate = await this.teammates.findAsync(source.teammateId);
    return Object.isNull(teammate) ? null : (await this.accounts.nextInAsync(teammate, source.chatId, await this.answerLimitAsync(source))).provider;
  }

  private async reachingServersAsync(provider: Provider | null, teammateId: string | null): Promise<SharedMcpSelection> {
    if (Object.isNull(provider) || Object.isNull(this.sharedServers))
      return SharedMcpSelection.none;
    return await this.sharedServers.selectAsync(provider, teammateId, null, null);
  }

  private async plansFirstAsync(chatId: string, kind: string, teammateId: string | null, transaction?: SqlTransaction): Promise<boolean> {
    return (await this.chats.findAsync(chatId, transaction))?.plansFirst(teammateId) === true
      && !String.isNullOrWhitespace(this.registry.get(kind).planMode ?? null);
  }

  private async toolModeOfAsync(open: ReplyMode, transaction?: SqlTransaction): Promise<ProviderMode | null> {
    if (!Object.isUndefined(transaction))
      return await this.toolModeNowAsync(open, transaction);
    for (;;) {
      await open.run.modeSettledAsync();
      const mode = await this.toolModeNowAsync(open);
      if (open.run.isModeSettled)
        return mode;
    }
  }

  private async toolModeNowAsync(open: ReplyMode, transaction?: SqlTransaction): Promise<ProviderMode | null> {
    const requested = await this.startedRequestedAsync(open.reply, transaction);
    const current = this.modeIn(requested);
    const approved = ReplyPlan.ofDetails((await this.requireMessageAsync(open.reply.id, transaction)).details)?.approved === true;
    const isPlan = !Object.isNull(open.mode) && open.mode.id === this.registry.get(requested.kind).planMode;
    const started = ReadOnlyLaunch.toolModeOf(isPlan && !approved ? open.mode : open.run.workMode, requested.planFirst && !approved);
    if (started?.readOnly === true || current?.readOnly === true)
      return started?.readOnly === true ? started : current;
    return started?.unrestricted === true ? current : started;
  }

  private modeIn(requested: RequestedSettings): ProviderMode | null {
    const adapter = this.registry.get(requested.kind);
    const id = requested.planFirst ? adapter.planMode : requested.mode;
    return adapter.modes.find(t => t.id === id) ?? adapter.modes.find(t => t.id === adapter.defaultMode) ?? null;
  }

  private async isIdleAsync(chatId: string, transaction?: SqlTransaction, held: boolean = false): Promise<boolean> {
    return !this.permissions.hasAnswers(chatId) && Object.isNull(await this.savingSends.findOpenReplyAsync(chatId, transaction))
      && Object.isNull(this.findGroup(chatId))
      && (held || !this.sendingChats.has(chatId));
  }

  private beginSending(chatId: string): boolean {
    if (this.sendingChats.has(chatId)) {
      this.refusedSends.add(chatId);
      return false;
    }
    this.sendingChats.add(chatId);
    return true;
  }

  private endSending(chatId: string): void {
    this.sendingChats.delete(chatId);
    if (this.refusedSends.has(chatId) && !this.resumingChats.has(chatId))
      this.track(chatId, this.resumeSendingAsync(chatId));
  }

  private track(chatId: string, work: Promise<void>): void {
    const tracked = work.catch((error: unknown) => {
      this.log?.write(Resources.formatChatSendingStopped(chatId, Resources.formatFailureKind(error)));
    }).finally(() => this.background.delete(tracked));
    this.background.add(tracked);
  }

  private async resumeSendingAsync(chatId: string): Promise<void> {
    this.resumingChats.add(chatId);
    try {
      do {
        this.refusedSends.delete(chatId);
        await this.sendQueuedAsync(chatId);
        await this.settleSafelyAsync(chatId, () => this.sendWakesAsync(chatId));
      } while (this.refusedSends.has(chatId) && !this.sendingChats.has(chatId));
    }
    finally {
      this.resumingChats.delete(chatId);
    }
  }

  private async whenIdleAsync(chatId: string): Promise<void> {
    for (let group = this.findGroup(chatId); !Object.isNull(group); group = this.findGroup(chatId))
      await Promise.all(group.map(t => t.ended));
  }

  private async sendQueuedAsync(chatId: string): Promise<void> {
    await this.permissions.sendAnswersAsync(chatId).catch((error: unknown) => {
      this.log?.write(Resources.formatQuestionReplyNotSent(chatId, Resources.formatFailureKind(error)));
    });
    await this.sendWaitingSafelyAsync(chatId);
  }

  private async sendWaitingSafelyAsync(chatId: string): Promise<void> {
    await this.waitingSends.sendWaitingAsync(chatId).catch((error: unknown) => {
      this.log?.write(Resources.formatWaitingMessageNotSent(chatId, Resources.formatFailureKind(error)));
    });
  }

  private findGroup(chatId: string): ReplyWork[] | null {
    return [...this.state.groups.values()].find(t => t[0]?.message.chatId === chatId) ?? null;
  }

  public runningReplyOf(senderToken: string): Message {
    return this.requireTurn(senderToken).message;
  }

  public async listMembersAsync(params: ChatIdParams): Promise<readonly ChatMember[]> {
    const listed: ChatMember[] = [];
    const followsDefaultMode = await this.outside.isOutsideAsync(params.chatId);
    for (const member of await this.chats.listMembersAsync(params)) {
      const teammate = await this.teammates.findAsync(member.teammateId);
      listed.push(Object.isNull(teammate) || !teammate.sustain ? member
        : member.withUnfitProviders(await this.unkeptFallbacksAsync(teammate.inChat(member.settings), member.chatId, AnswerLimit.none)));
    }
    return followsDefaultMode ? listed.map(t => t.followingDefaultMode()) : listed;
  }

  public listReplySettingsAsync(params: ChatListParams, models: IKnownModels): Promise<readonly ChatReplySettings[]> {
    return this.replySettings.listAsync(params, models);
  }

  public readRunningSettingsAsync(params: RunningSettingsParams, models: IKnownModels): Promise<RunningSettings> {
    return this.replySettings.readRunningAsync(params, models);
  }

  private requireTurn(token: string): ReplyWork {
    const turn = this.state.turns.get(token);
    if (Object.isUndefined(turn))
      throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
    return turn;
  }

  private async requireChatAsync(id: string, transaction?: SqlTransaction): Promise<Chat> {
    const chat = await this.chats.findAsync(id, transaction);
    if (Object.isNull(chat))
      throw new ServiceException(ErrorCode.NotFound, Resources.chatNotFound, [id]);
    return chat;
  }

  public async goOnAsync(chatId: string, chosenId: string | null = null): Promise<Chat> {
    const chat = await this.requireChatAsync(chatId);
    return Object.isNull(chat.inheritance) ? chat : await this.tellGivenAsync(chat, await this.heirs.goOnAsync(chatId, chosenId));
  }

  private async tellGivenAsync(chat: Chat, given: Chat | null): Promise<Chat> {
    const chatId = chat.id;
    if (Object.isNull(given) || (!Object.isNull(given.inheritance) && given.inheritance.heirId === chat.inheritance?.heirId))
      return chat;
    this.events.publish(new Event(EventName.StateInvalidated, null));
    this.events.publish(new Event(EventName.PersonFlagsChanged, (await this.context.personFlags.ofChatAsync(chatId)).toJson()));
    await this.reminders.tellAsync(chatId);
    return this.requireChatAsync(chatId);
  }

  private async requireAnswererAsync(chatId: string): Promise<Chat> {
    const chat = await this.goOnAsync(chatId);
    if (Object.isNull(chat.inheritance))
      return chat;
    const asked = await this.teammates.findAsync(chat.inheritance.heirId);
    throw new ServiceException(ErrorCode.InvalidParams, Object.isNull(asked) ? Resources.teammateRequired : Resources.formatModeRequired(asked.name), [chatId]);
  }

  public async setMemberModeAsync(params: ChatMemberModeParams): Promise<ChatMember> {
    const runs = [...this.state.replyRuns.values()]
      .filter(t => t.latest.chatId === params.chatId && t.latest.teammateId === params.teammateId && t.isDispatched);
    const ends = runs.map(t => t.beginModeChoice());
    let member: ChatMember;
    try {
      member = await this.saveMemberModeAsync(params);
      for (const run of runs)
        await run.takeModeInTurnAsync(() => this.followModeAsync(run, params.mode));
    }
    finally {
      for (const end of ends)
        end();
    }
    for (const run of runs)
      await run.allowModeAsksAsync();
    return member;
  }

  private async followModeAsync(run: ReplyRun, chosen: string | null): Promise<void> {
    const requested = await this.startedRequestedAsync(run.latest);
    const mode = this.modeIn(requested);
    if (!Object.isNull(mode))
      run.restrictMode(mode);
    if (!requested.planFirst && mode?.id === this.modeIn(run.requested)?.id)
      return;
    if (requested.planFirst || Object.isNull(mode) || mode.id !== chosen) {
      run.lowerMode();
      return;
    }
    await run.switchModeAsync(mode);
  }

  private async requireListedModeAsync(params: ChatMemberModeParams, chat: Chat): Promise<void> {
    const teammate = await this.teammates.findAsync(params.teammateId);
    const inherited = chat.asksModeOf(params.teammateId) ? chat.inheritance?.requested?.kind : undefined;
    const kind = inherited
      ?? (Object.isNull(teammate) ? null : await this.ownKindOfAsync(await this.chats.teammateInAsync(teammate, params.chatId)));
    if (!Object.isNull(params.mode) && !Object.isNull(teammate)
      && (Object.isNull(kind) || !this.registry.has(kind) || !this.registry.get(kind).modes.some(t => t.id === params.mode)))
      throw new ServiceException(ErrorCode.Conflict, Resources.automationModeOutdated, [params.chatId, params.teammateId]);
  }

  private async saveMemberModeAsync(params: ChatMemberModeParams): Promise<ChatMember> {
    const chat = await this.requireChatAsync(params.chatId);
    await this.requireListedModeAsync(params, chat);
    if (!chat.asksModeOf(params.teammateId))
      return await this.chats.setMemberModeAsync(params);
    const given = await this.tellGivenAsync(chat, await this.heirs.chooseModeAsync(params));
    if (!Object.isNull(given.inheritance))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatModeRequired((await this.requireTeammateAsync(params.teammateId)).name),
        [chat.id, params.teammateId]);
    const member = await this.chats.setMemberModeAsync(params);
    this.track(chat.id, this.resumeSendingAsync(chat.id));
    return member;
  }

  private async isHeldAsync(chatId: string): Promise<boolean> {
    const chat = await this.chats.findAsync(chatId);
    return !Object.isNull(chat) && !Object.isNull(chat.inheritance) && !Object.isNull((await this.goOnAsync(chatId)).inheritance);
  }

  public listUsedTeammatesAsync(): Promise<readonly string[]> {
    return new UsedTeammates(this.context).listAsync();
  }

  public passOnNotesAsync(): Promise<void> {
    return this.memories.passOnAsync(new DefaultNotes(this.context));
  }

  public async releaseHeldAsync(): Promise<void> {
    const waiting = new Set([...await this.waitingSends.chatIdsAsync(), ...this.permissions.chatIds, ...(await this.wakes.listAsync(ChatWakeState.Ready)).map(t => t.chatId)]);
    for (const chatId of waiting)
      this.track(chatId, this.resumeSendingAsync(chatId));
  }

  private async requireUnmovedAsync(chat: Chat, transaction: SqlTransaction): Promise<void> {
    if ((await this.requireChatAsync(chat.id, transaction)).projectId !== chat.projectId)
      throw new ServiceException(ErrorCode.Conflict, Resources.chatMovedWhileSent, [chat.id]);
  }

  private async executeRepliesAsync(work: ReplyWork[], folder: WorkFolder): Promise<void> {
    const context = new ParticipantContext(this.messages, this.teammates, this.chats, this.context.instructionEdits, this.context.personFlags);
    const checks: Map<string, Promise<FolderState>> = new Map();
    const failures: unknown[] = [];
    const started: Set<ReplyWork> = new Set();
    const asking: Map<ReplyWork, Promise<void>> = new Map();
    const told: Set<ReplyWork> = new Set();
    try {
      for (;;) {
        const joined = Promise.withResolvers<void>();
        this.state.groupJoins.set(work, joined.resolve);
        this.state.passed.delete(work);
        const asks = [...asking.values()];
        const busy = new Set([...asking.keys()].map(t => t.message.teammateId));
        const item = work.find(t => !started.has(t) && !busy.has(t.message.teammateId));
        const handing = Object.isUndefined(item) ? null : this.urgentSends.handingOf(item);
        if (!Object.isNull(handing)) {
          await handing;
          continue;
        }
        const stopping = [...asking].filter(([t]) => t.run.isCancelled).map(([, t]) => t);
        if (!Object.isUndefined(item) && stopping.length > 0) {
          await Promise.race([...stopping, joined.promise]);
          continue;
        }
        const isOpen = work.some(t => !t.isEnded && !t.run.isCancelled && (!started.has(t) || asking.has(t)));
        if (isOpen && await this.joinEarlierAsync(work, item ?? null, busy))
          continue;
        if (Object.isUndefined(item)) {
          if (asks.length === 0)
            break;
          await Promise.race([...asks, joined.promise]);
          continue;
        }
        if (this.state.agentStops.holds(item)) {
          if (this.state.agentStops.isUpdating)
            await this.keptReplies.keepAsync(work);
          await Promise.race([this.state.agentStops.waitAsync(), item.run.released, joined.promise, ...asks]);
          continue;
        }
        for (const waiting of [...asking.keys()].filter(t => !told.has(t))) {
          told.add(waiting);
          await this.noteWentAheadAsync(waiting);
        }
        started.add(item);
        const running = this.runReplyAsync(item, work, folder, context, checks, failures).then(() => this.tellUnfinishedAsync(work));
        if (await Promise.race([running.then(() => false), item.run.asked.then(() => true)])) {
          asking.set(item, running.finally(() => asking.delete(item)));
          await this.tellManagerAsync(item);
        }
        if (!item.isStarted && !item.isEnded)
          started.delete(item);
      }
      if (failures.length > 0)
        throw failures[0];
    }
    finally {
      this.state.groupJoins.delete(work);
      this.state.passed.delete(work);
      this.closeGroup(work);
    }
  }

  private async joinEarlierAsync(work: ReplyWork[], next: ReplyWork | null, busy: ReadonlySet<string | null>): Promise<boolean> {
    const chatId = work[0]?.message.chatId;
    if (this.state.closing || Object.isUndefined(chatId) || (!Object.isNull(next) && ReplyOrder.staysNext(next) && !this.state.agentStops.waits(next)))
      return false;
    const place = new GroupPlace(work, next);
    try {
      if (await this.isHeldAsync(chatId))
        return false;
      if (await this.waitingSends.joinNextAsync(await this.requireChatAsync(chatId), place, busy))
        return true;
    }
    catch (error) {
      this.waitingSends.joinAgainLater(place, error);
      this.log?.write(Resources.formatWaitingMessageNotSent(chatId, Resources.formatFailureKind(error)));
    }
    if (this.state.agentStops.isStopped)
      return false;
    let joined = false;
    await this.settleSafelyAsync(chatId, async () => {
      const wake = await this.findReadyWakeAsync(chatId, busy);
      if (Object.isNull(wake) || !ReplyOrder.goesBefore(wake, next))
        return;
      await this.deliverWakeAsync(wake, ChatEngine.readyTextOf(wake), null, place);
      joined = true;
    });
    return joined;
  }

  private async sourceOfAsync(wake: ChatWake, transaction?: SqlTransaction): Promise<Message | null> {
    const source = await this.messages.findAsync(wake.sourceMessageId, transaction);
    return Object.isNull(source) ? null : this.answeredAsync(source, transaction);
  }

  private async answeredAsync(reply: Message, transaction?: SqlTransaction): Promise<Message> {
    const chat = !Object.isNull(reply.teammateId) || reply.author !== MessageAuthor.Provider ? null : await this.chats.findAsync(reply.chatId, transaction);
    const teammateId = Object.isNull(chat?.inheritance ?? null) ? chat?.responder?.teammateId ?? null : null;
    const teammate = await this.teammates.findAsync(teammateId, transaction);
    return Object.isNull(teammate) ? reply : reply.withTeammate(teammate.id, teammate.name);
  }

  private static countsMode(adapter: IProviderAdapter, mode: string | null): boolean {
    return !Object.isNull(mode) && (adapter.descriptor.learnsModes || adapter.modes.some(t => t.id === mode));
  }

  private static answererOf(chat: Chat, wake: ChatWake, source: Message | null): string | null {
    return chat.organizationChat?.teammateId ?? wake.recipientId ?? source?.teammateId ?? null;
  }

  private async findReadyWakeAsync(chatId: string, busy: ReadonlySet<string | null>): Promise<ChatWake | null> {
    const chat = await this.requireChatAsync(chatId);
    for (const wake of (await this.wakes.listAsync(ChatWakeState.Ready)).filter(t => t.chatId === chatId)) {
      const source = await this.sourceOfAsync(wake);
      if (Object.isNull(source) || !busy.has(ChatEngine.answererOf(chat, wake, source)))
        return wake;
    }
    return null;
  }

  private static readyTextOf(wake: ChatWake): string {
    if (Object.isNull(wake.text))
      throw new ServiceException(ErrorCode.Internal, Resources.formatReadyWakeWithoutText(wake.id), [wake.id]);
    return wake.text;
  }

  private async noteWentAheadAsync(item: ReplyWork): Promise<void> {
    const run = this.state.replyRuns.get(item);
    try {
      if (!Object.isUndefined(run))
        await run.recordDetailAsync(new TurnDetail(DetailKind.Note, Resources.wentAheadNote, { source: Resources.wentAheadSource }, null));
    }
    catch (error) {
      this.log?.write(Resources.formatWaitingNotTold(item.message.chatId, Resources.formatFailureKind(error)));
    }
  }

  private async tellManagerAsync(item: ReplyWork): Promise<void> {
    try {
      const teammateId = item.message.teammateId;
      const name = item.message.teammateName;
      const chat = await this.requireChatAsync(item.message.chatId);
      const organizationChat = chat.organizationChat;
      if (Object.isNull(teammateId) || Object.isNull(name) || Object.isNull(organizationChat))
        return;
      const [managerId] = (await this.organization.listAsync()).filter(t => t.id === organizationChat.organizationId).map(t => t.managerOf(teammateId));
      if (Object.isNullOrUndefined(managerId))
        return;
      const now = new Date().toISOString();
      const text = Resources.formatWaitingOnPerson(name, chat.title, chat.id);
      const note = await this.context.database.connection.runInTransactionAsync(async transaction => {
        const managerChat = await this.chats.findOrganizationChatAsync(new OrganizationChat(organizationChat.organizationId, managerId), transaction);
        if (Object.isNull(managerChat))
          return null;
        return this.places.insertAsync(managerChat.id, sequence => new Message(Guid.createVersion7().toString(), managerChat.id, sequence, MessageAuthor.TeamRun,
          null, MessageStatus.Completed,
          [new MessageDetail(0, DetailKind.Note, text, { source: Resources.wentAheadSource, [Resources.chatIdField]: chat.id,
            [ProtocolResources.messageIdField]: item.message.id, [ProtocolResources.teammateNameField]: name }, now)],
          null, now, null, now), transaction);
      });
      if (!Object.isNull(note))
        this.places.tellInserted(note);
    }
    catch (error) {
      this.log?.write(Resources.formatWaitingNotTold(item.message.chatId, Resources.formatFailureKind(error)));
    }
  }

  private async runReplyAsync(item: ReplyWork, work: ReplyWork[], folder: WorkFolder, context: ParticipantContext, checks: Map<string, Promise<FolderState>>,
    failures: unknown[]): Promise<void> {
    const reply = item.message;
    try {
      if (!item.run.isCancelled && !item.isEnded && Object.isNull(item.wake)) {
        await SharedSteps.joinAsync(this.messages);
        const chat = await this.chats.findAsync(reply.chatId);
        const checked = checks.get(folder.path) ?? (Object.isNullOrUndefined(chat?.attachedFolder)
          ? this.projects.checkFolderAsync(folder.path, chat?.projectId ?? null) : this.projects.checkAttachedFolderAsync(folder.path));
        checks.set(folder.path, checked);
        const state = await checked;
        await SharedSteps.joinAsync(this.messages);
        await this.replyTurns.failIfUnableAsync(item, folder, state, !Object.isNullOrUndefined(chat?.attachedFolder));
      }
      if (item.run.isCancelled)
        await this.replyStops.stopAsync(item);
      if (item.isEnded) {
        this.releaseWake(item);
        return;
      }
      if (this.state.passed.has(work) && !ReplyOrder.staysNext(item))
        return;
      this.noteStep(item);
      item.start();
      await this.keptReplies.startAsync(reply.id);
      if (!this.followed.has(item) && !item.keepsPlace)
        await this.places.startAsync(item);
      this.places.letWakeEnd(item);
      if (!Object.isNull(item.wake)) {
        const run = await (this.followed.get(item) ?? this.wakeTurns.followWithToolsAsync(item, item.wake, folder));
        this.followed.delete(item);
        this.releaseWake(item);
        await this.replyTurns.endWakeAsync(item, run, work);
        return;
      }
      if (await this.usageHandOffs.handOffUsageAsync(item, work, work.indexOf(item)))
        return;
      if (!item.standsAside) {
        item.beginTurn(item.run.startOnce(new Date().toISOString()));
        await this.messages.updateAsync(item.message);
        this.events.publish(new Event(EventName.MessageUpdated, item.message.toJson()));
      }
      const leaveScratch = await this.context.scratchActivity.enterAsync(reply.chatId, item.run.signal);
      try {
        await this.replyTurns.runTurnAsync(item, work, folder, context);
      }
      finally {
        leaveScratch();
      }
    }
    catch (error) {
      this.followed.delete(item);
      this.releaseWake(item);
      failures.push(error);
      try {
        await this.failPendingRepliesAsync([item], error);
      }
      catch (unwritten) {
        failures.push(unwritten);
      }
      finally {
        item.end();
      }
    }
  }

  private async followSteeringAsync(chatId: string, isHoldChanged: boolean): Promise<void> {
    try {
      await this.waitingSends.followSteeringAsync(chatId, isHoldChanged);
    }
    finally {
      this.urgentSends.follow(chatId);
      this.urgentSends.tellSteerable(chatId);
      for (const reader of [...this.state.replyRuns.keys()].filter(t => t.message.chatId === chatId))
        this.waitingNotes.offer(reader);
    }
  }

  private noteStep(item: ReplyWork): void {
    const { id, chatId } = item.message;
    this.replyHops.set(chatId, (this.replyHops.get(chatId) ?? new Map<string, ReplyStep>()).set(id, new ReplyStep(item.hop, item.turns)));
  }

  private closeRun(item: ReplyWork): void {
    item.run.close();
    if (item.run.isOpen)
      this.keepRun(item);
    else
      this.endRun(item.message);
  }

  private keepRun(item: ReplyWork): void {
    if (this.state.kept.has(item))
      return;
    this.state.kept.add(item);
    void this.endKeptAsync(item);
  }

  private async endKeptAsync(item: ReplyWork): Promise<void> {
    let released: Promise<void>;
    do {
      released = item.run.released;
      await released;
    } while (item.run.released !== released);
    this.state.kept.delete(item);
    this.endRun(item.message);
    this.track(item.message.chatId, this.settleWakesAsync(item.message.chatId, []));
  }

  private keepAgain(item: ReplyWork): boolean {
    if (this.state.closing)
      return false;
    this.state.follow(item);
    this.keepRun(item);
    return true;
  }

  private noteUnsaved(item: ReplyWork, repair: (() => Promise<void>) | null): void {
    if (Object.isNull(repair))
      this.state.unsaved.delete(item);
    else
      this.state.unsaved.set(item, repair);
  }

  private endRun(reply: Message): void {
    this.state.runs.delete(reply.id);
    this.track(reply.chatId, this.replyPictures.keepSizesAsync(reply.chatId, reply.id));
  }

  private closeGroup(work: ReplyWork[]): void {
    for (const [key, group] of this.state.groups)
      if (group === work)
        this.state.groups.delete(key);
  }

  private createRun(item: ReplyWork, folder: WorkFolder | null, requested: RequestedSettings, message: Message = item.message,
    handed: RequestedSettings = requested): ReplyRun {
    const provenance = item.provenance;
    const providerId = item.provider?.id ?? provenance.providerId;
    const started = requested === provenance.requested && providerId === provenance.providerId ? provenance
      : new Provenance(providerId, requested, provenance.observed, provenance.nativeSessionId, provenance.resumedNativeSession, provenance.nativeTurnId,
        provenance.roleApplied, provenance.usage, provenance.commandAlone, provenance.awaitsAccount);
    const run = new ReplyRun(message, started, item.run, this.messages, this.approvals, this.events, this.context.dataDirectory,
      this.chats, this.log, this.tasks, this.planUsage, (source, wake, stoppedTaskIds, planAccount) =>
        this.wakeTurns.startWakeAsync(source, wake, stoppedTaskIds, planAccount),
      this.checkpoints, folder,
      this.sharedFailures, this.titles, isHoldChanged => this.followSteeringAsync(item.message.chatId, isHoldChanged),
      Object.isNull(item.provider) ? null : this.replySustain.stoppedAccountOf(item.provider, requested.model), item.chain, this.owedWakes,
      ModeCeiling.of(this.registry.all(), handed), (reply, session) => this.releaseSessionAsync(reply, session),
      this.limitPoolOf(item.provider, requested.model), (source, report) => this.reminders.keepAsync(source, requested.kind,
        item.hop, item.turns, report), (source, prompts) => this.reminders.refusesAsync(source, prompts, this.timer.now(),
        t => this.registry.get(requested.kind).sessionOpenedAt?.(t) ?? null));
    this.lastRuns.set(item, run);
    run.timeWith(this.timer);
    run.guardMode(this.modeGate);
    run.watchLevel(() => this.urgentSends.tellSteerable(item.message.chatId));
    run.watchTools(() => this.waitingNotes.offer(item));
    run.followWait(() => item.standsAside);
    run.countUses(this.registry.uses);
    run.followUpdates(this.state.agentStops, item, this.owedComparisons);
    run.keepWith(new RunKeeper(() => this.keepAgain(item), repair => this.noteUnsaved(item, repair)));
    run.followReads(() => this.readsLeftAsync(run, item.message, requested));
    return run;
  }

  private listModelsAsync(provider: Provider): Promise<ProviderModelList> {
    const adapter = this.registry.get(provider.kind);
    return this.registry.catalogAsync(adapter, provider, () => adapter.listModels(provider));
  }

  private limitPoolOf(provider: Provider | null, model: string | null): string | null {
    return Object.isNull(provider) || !this.registry.has(provider.kind) ? null : this.registry.get(provider.kind).descriptor.limitPoolOf(model);
  }

  private async waitAgainAsync(item: ReplyWork, work: ReplyWork[]): Promise<void> {
    const waiting = item.again();
    await this.keptReplies.keepAgainAsync(waiting);
    if (item.run.isCancelled && !item.run.isStoppedByUpdate) {
      await this.replyStops.cancelPendingAsync(item);
      return;
    }
    work.splice(work.indexOf(item), 1, waiting);
    if (this.state.closing)
      waiting.run.stopForUpdate();
    this.state.follow(waiting);
    this.urgentSends.resume([waiting]);
    item.end();
  }

  private async startKeptAsync(waited: ReadonlyMap<Message, KeptReply>): Promise<void> {
    for (const chatId of new Set([...waited.keys()].map(t => t.chatId))) {
      const waiting = new Map([...waited].filter(([t]) => t.chatId === chatId).toSorted(([t], [u]) => t.sequence - u.sequence));
      try {
        await this.startKeptInAsync(chatId, waiting);
      }
      catch (error) {
        this.log?.write(Resources.formatKeptReplyNotStarted(chatId, Resources.formatFailureKind(error)));
        for (const reply of waiting.keys())
          await this.replyStops.endForUpdateAsync(reply);
        await this.settleWakesAsync(chatId, []);
      }
    }
  }

  private async startKeptInAsync(chatId: string, waiting: ReadonlyMap<Message, KeptReply>): Promise<void> {
    const work: ReplyWork[] = [];
    await this.goOnAsync(chatId);
    for (const [kept, { hop, turns, chain, senders, isChosenHere }] of waiting) {
      const reply = await this.answeredAsync(kept);
      if (Object.isNull(reply.teammateId))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.teammateRequired, [chatId]);
      if (reply !== kept)
        await this.messages.updateAsync(reply);
      const teammate = await this.teammates.findAsync(reply.teammateId);
      const provider = await this.findProviderAsync(ReplyProvenance.of(reply).providerId);
      const trigger = await this.requireMessageAsync(String(reply.inReplyTo));
      const item = new ReplyWork(reply, provider, teammate?.role ?? null, trigger, hop, null, chain, null, turns,
        isChosenHere ?? await this.teammateReplies.isChosenHereAsync(chatId, reply.teammateId));
      const handOffs: Message[] = [];
      for (const handOff of senders.handOffs)
        handOffs.push(await this.messages.findAsync(handOff.id) ?? handOff);
      item.takeSenders(handOffs, senders.standsFor, senders.sentBy, senders.hasUnknown);
      item.keepPlace();
      work.push(item);
    }
    const folder = await this.workFolders.requireWorkFolderAsync(await this.requireChatAsync(chatId), true);
    const lease = this.context.projectActivity.enterTurn(folder.path);
    for (const item of work)
      this.state.follow(item);
    this.urgentSends.resume(work);
    this.runWork(chatId, chatId, work, folder, lease);
  }

  private runGroup(key: string, item: ReplyWork, folder: WorkFolder, lease: string): void {
    this.runWork(key, item.message.chatId, [item], folder, lease);
  }

  private runWork(key: string, chatId: string, work: ReplyWork[], folder: WorkFolder, lease: string): void {
    this.state.groups.set(key, work);
    const execution = this.executeRepliesAsync(work, folder).catch(ChatEngine.ignore).finally(async () => {
      for (const done of work) {
        done.end();
        this.closeRun(done);
        this.releaseWake(done);
        this.followed.delete(done);
      }
      this.state.groups.delete(key);
      this.completions.delete(key);
      this.context.projectActivity.leave(lease);
      await this.sendQueuedAsync(chatId);
      await this.settleWakesAsync(chatId, work);
    });
    this.completions.set(key, execution);
  }

  private static ignore(): void { }

  private async sharedOfAsync(provider: Provider | null, teammateId: string | null, workingDirectory: string, chatId: string, run: ReplyRun, signal: AbortSignal)
    : Promise<SharedMcpSelection> {
    const consent = new ChatAccountConsent(chatId, this.chats, run, this.gitHubAccountAsks, signal);
    const selection = await this.sharedServers?.selectAsync(provider, teammateId, workingDirectory, consent, run.secretWaitOn(signal));
    return Object.isUndefined(selection) || signal.aborted ? SharedMcpSelection.none : selection;
  }

  private releaseWake(item: ReplyWork): void {
    const token = Object.isNull(item.wake) ? null : SenderEnvironment.read(item.wake.environment);
    if (!Object.isNull(token))
      this.state.turns.delete(token);
    this.releaseAdopted(item);
  }

  private releaseAdopted(item: ReplyWork): void {
    const adopted = this.adoptedSenders.get(item);
    if (!Object.isUndefined(adopted))
      this.state.turns.delete(adopted);
    this.adoptedSenders.delete(item);
  }

  private adoptSender(token: string, own: string): boolean {
    const item = this.state.turns.get(own);
    if (Object.isUndefined(item) || this.state.turns.has(token))
      return false;
    this.state.turns.set(token, item);
    this.adoptedSenders.set(item, token);
    return true;
  }

  private async failPendingRepliesAsync(work: readonly ReplyWork[], error: unknown): Promise<void> {
    const unsaved: unknown[] = [];
    for (const item of work) {
      const failed = await this.saveFailedAsync(item, error).catch((failure: unknown) => {
        unsaved.push(failure);
        return ChatEngine.failedOf(this.lastRuns.get(item)?.latest ?? item.message, item, error);
      });
      if (Object.isNull(failed))
        continue;
      this.events.publish(new Event(EventName.MessageUpdated, failed.toJson()));
      if (!Object.isNull(failed.provenance))
        this.log?.write(Resources.formatReplyFailed(failed.provenance.requested.kind, failed.provenance.providerId, Resources.formatFailureKind(error)));
    }
    if (unsaved.length > 0)
      throw unsaved[0];
  }

  private saveFailedAsync(item: ReplyWork, error: unknown): Promise<Message | null> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.messages.findAsync(item.message.id, transaction);
      if (Object.isNull(current) || !Object.isNull(current.endedAt))
        return null;
      const failed = ChatEngine.failedOf(current, item, error);
      await this.messages.updateAsync(failed, transaction);
      return failed;
    });
  }

  private static failedOf(reply: Message, item: ReplyWork, error: unknown): Message {
    const now = new Date().toISOString();
    const text = error instanceof Error ? error.message : String(error);
    const last = reply.details.at(-1);
    const isTold = last?.kind === DetailKind.Error && last.text.includes(text);
    return (isTold ? reply : reply.withDetail(new MessageDetail(reply.details.length, DetailKind.Error, text, DatabaseDamage.payloadOf(error), now)))
      .withStatus(item.run.isCancelled ? MessageStatus.Cancelled : MessageStatus.Failed, now);
  }

  private findProviderAsync(id: string | null, transaction?: SqlTransaction): Promise<Provider | null> {
    return Object.isNull(id) ? Promise.resolve(null) : this.providers.findAsync(id, transaction);
  }

  private async requireMessageAsync(messageId: string, transaction?: SqlTransaction): Promise<Message> {
    const message = await this.messages.findAsync(messageId, transaction);
    if (Object.isNull(message))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatMessageNotFound(messageId), [messageId]);

    return message;
  }

  private async interruptOpenAsync(kept: ReadonlySet<string>, noteAsync: (open: Message) => Promise<string>, now: string,
    transaction: SqlTransaction): Promise<readonly StoppedReply[]> {
    const stopped: StoppedReply[] = [];
    for (const open of (await this.messages.listOpenAsync(transaction)).filter(t => t.author === MessageAuthor.Provider && !kept.has(t.id))) {
      const note = new MessageDetail(open.details.length, DetailKind.Note, await noteAsync(open), null, now);
      const withoutSubAgents = ChatEngine.stopSubAgents(open);
      const message = withoutSubAgents.withDetail(note).withStatus(MessageStatus.Interrupted, now);
      const cancelled = (await this.approvals.listPendingAsync(open.id, transaction)).filter(t => Object.isNull(ReplyRun.replyToOf(t)))
        .map(t => t.withCancellation(now));
      await this.messages.updateAsync(message, transaction);
      for (const approval of cancelled)
        await this.approvals.updateAsync(approval, transaction);
      stopped.push(new StoppedReply(open, withoutSubAgents, message, cancelled));
    }
    await this.messages.endUnreadAsync([...kept], transaction);
    return stopped;
  }

  private async stopLeftSubAgentsAsync(transaction: SqlTransaction): Promise<readonly StoppedSubAgents[]> {
    const stopped: StoppedSubAgents[] = [];
    for (const running of (await this.messages.listWithRunningSubAgentsAsync(transaction)).filter(t => t.author === MessageAuthor.Provider)) {
      const message = ChatEngine.stopSubAgents(running);
      await this.messages.updateAsync(message, transaction);
      stopped.push(new StoppedSubAgents(running, message));
    }
    return stopped;
  }

  private async cancelLeftApprovalsAsync(now: string, transaction: SqlTransaction): Promise<readonly Approval[]> {
    const cancelled = (await this.approvals.listPendingAllAsync(transaction)).filter(t => Object.isNull(ReplyRun.replyToOf(t)))
      .map(t => t.withCancellation(now));
    for (const approval of cancelled)
      await this.approvals.updateAsync(approval, transaction);
    return cancelled;
  }

  private tellEnded(ended: readonly StoppedReply[]): void {
    for (const { open, withoutSubAgents, message, cancelled } of ended) {
      this.publishStopped(open, withoutSubAgents);
      this.events.publish(new Event(EventName.MessageUpdated, message.toJson()));
      this.tellCancelled(cancelled);
    }
  }

  private tellStoppedSubAgents(stopped: readonly StoppedSubAgents[]): void {
    for (const { running, message } of stopped) {
      this.publishStopped(running, message);
      this.events.publish(new Event(EventName.MessageUpdated, message.toJson()));
    }
  }

  private tellCancelled(cancelled: readonly Approval[]): void {
    for (const approval of cancelled)
      this.events.publish(new Event(EventName.ApprovalUpdated, approval.toJson()));
  }

  private publishStopped(before: Message, after: Message): void {
    for (const [index, detail] of after.details.entries())
      if (detail !== before.details[index])
        this.events.publish(new Event(EventName.DetailUpdated, new DetailEventPayload(after.id, detail).toJson()));
  }

  private static stopSubAgents(message: Message): Message {
    return message.withDetails(message.details.map(t => {
      if (t.kind !== DetailKind.SubAgent)
        return t;
      try {
        const agent = SubAgent.fromJson(t.payload);
        return agent.isRunning
          ? new MessageDetail(t.sequence, t.kind, t.text, agent.with({ status: SubAgentStatus.Stopped }).toJson(), t.createdAt, t.parentSequence)
          : t;
      }
      catch {
        return t;
      }
    }));
  }

  private async tellUnfinishedAsync(work: readonly ReplyWork[]): Promise<void> {
    const open = work.find(t => !t.isEnded && !t.run.isCancelled);
    if (!Object.isUndefined(open))
      await this.settleWakesAsync(open.message.chatId, work, true);
  }

  private async dropQuietWakesAsync(watchedChatIds: readonly string[] | null, kept: ReadonlySet<string> = new Set()): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      for (const wake of await this.wakes.listAsync(ChatWakeState.Waiting, transaction))
        if (wake.isQuiet && !wake.watchedIds.some(t => kept.has(t))
          && (Object.isNull(watchedChatIds) ? !await this.isUnfinishedAsync(wake, transaction) : watchedChatIds.includes(wake.watchedChatId)))
          await this.wakes.updateAsync(wake.settled(ChatWakeState.Undeliverable, Resources.wakeNotNeeded, wake.hop, wake.turnsSoFar), transaction);
    });
  }

  private async splitUnfinishedAsync(wake: ChatWake, transaction: SqlTransaction): Promise<ChatWake> {
    if (wake.watchedIds.length === 1 || await this.watchedEndedAsync(wake, transaction))
      return wake;
    const unfinished: string[] = [];
    for (const id of wake.watchedIds) {
      const part = wake.only([id]);
      if (await this.isUnfinishedAsync(part, transaction) && await this.watchedEndedAsync(part, transaction))
        unfinished.push(id);
    }
    if (unfinished.length === 0)
      return wake;
    const told = wake.only(unfinished, Guid.createVersion7().toString());
    await this.wakes.addAsync(told, transaction);
    await this.wakes.updateAsync(wake.only(wake.watchedIds.filter(t => !unfinished.includes(t))), transaction);
    return told;
  }

  private async isUnfinishedAsync(wake: ChatWake, transaction: SqlTransaction): Promise<boolean> {
    for (const id of wake.watchedIds) {
      const reply = await this.messages.findAsync(id, transaction);
      if (!Object.isNull(reply) && !Object.isNull(await this.endingOfAsync(reply, [], transaction)))
        return true;
    }
    return false;
  }

  private async endingOfAsync(reply: Message, work: readonly ReplyWork[], transaction?: SqlTransaction, askedId: string | null = reply.inReplyTo): Promise<ReplyEnding | null> {
    const last = reply.details.at(-1);
    if (last?.kind === DetailKind.Note && JsonObjects.is(last.payload) && last.payload[ProtocolResources.handedOffField] === false)
      return new ReplyEnding(Resources.replyNotStartedEnding, last.text);
    const words = Resources.unfinishedReplyEndings.get(reply.status);
    if (Object.isUndefined(words))
      return null;
    if (reply.status === MessageStatus.Interrupted)
      return new ReplyEnding(words);
    const failure = reply.status === MessageStatus.Failed ? reply.details.findLast(t => t.kind === DetailKind.Error) : undefined;
    const stop = last?.kind === DetailKind.Note && Object.isNull(last.payload) ? last.text : null;
    const reason = reply.status === MessageStatus.Failed ? failure?.text ?? null : stop;
    const stopped = Object.isNull(reason) ? work.find(t => t.message.id === reply.id)?.run.stop ?? null : null;
    const trigger = Object.isNull(askedId) ? null : await this.messages.findAsync(askedId, transaction);
    const asked = Object.isNull(trigger) || Object.isNull(trigger.sender) || ChatEngine.isWakeMessage(trigger) ? null : ChatEngine.quoteOf(trigger);
    return new ReplyEnding(words, reason, stopped, asked, Object.isNull(reply.startedAt) && !Object.isNull(asked),
      WrittenTime.ofPayload(failure?.payload ?? null));
  }

  private static isWakeMessage(message: Message): boolean {
    return message.details.some(t => JsonObjects.is(t.payload) && t.payload[ProtocolResources.sourceField] === ProtocolResources.chatWakeSource);
  }

  private async settleWakesAsync(chatId: string, work: readonly ReplyWork[], isEarly: boolean = false): Promise<void> {
    await this.settleSafelyAsync(chatId, async () => {
      const group = work.length === 0 ? this.findGroup(chatId) ?? [] : work;
      const settled = await this.context.database.connection.runInTransactionAsync(async transaction => {
        const ready: ChatWake[] = [];
        for (const stored of (await this.wakes.listAsync(ChatWakeState.Waiting, transaction))
          .filter(t => t.kind === ChatWakeKind.Reply && t.watchedChatId === chatId)) {
          const wake = await this.splitUnfinishedAsync(stored, transaction);
          const isUnfinished = await this.isUnfinishedAsync(wake, transaction);
          if (isEarly && !isUnfinished || !await this.watchedEndedAsync(wake, transaction))
            continue;
          if (wake.isQuiet && !isUnfinished) {
            await this.wakes.updateAsync(wake.settled(ChatWakeState.Delivered, Resources.wakeNotNeeded, wake.hop, wake.turnsSoFar), transaction);
            continue;
          }
          const counted = isEarly || wake.isQuiet ? group.filter(t => wake.watchedIds.includes(t.message.id)) : work;
          const wakeTurns = Math.max(0, wake.turnsSoFar - 1, ...counted.map(t => t.turns)) + 1;
          if (!isUnfinished && wake.continued.some(t => !t.isMove) && await this.sentToAskerAsync(wake, transaction)) {
            await this.wakes.updateAsync(wake.settled(ChatWakeState.Delivered, Resources.wakeSentByItself, wake.hop, wakeTurns), transaction);
            continue;
          }
          await this.wakes.updateAsync(wake.settled(ChatWakeState.Ready, await this.wakeTextOfAsync(wake, group, transaction, wake.id !== stored.id), wake.hop, wakeTurns,
            await this.wakeViewOfAsync(wake, null, transaction, group)), transaction);
          ready.push(wake);
        }
        return ready;
      });
      for (const wake of [...settled, ...await this.watchUnwatchedAsync(group)])
        await this.sendWakesAsync(wake.chatId);
      if (!isEarly)
        await this.sendWakesAsync(chatId);
    });
  }

  private async watchUnwatchedAsync(work: readonly ReplyWork[]): Promise<readonly ChatWake[]> {
    const added: ChatWake[] = [];
    let isChatMade = false;
    for (const item of work.filter(t => t.isEnded)) {
      const { teammateId } = item.message;
      const told = await this.context.database.connection.runInTransactionAsync(async transaction => {
        const reply = await this.messages.findAsync(item.message.id, transaction);
        if (Object.isNull(reply) || Object.isNull(await this.endingOfAsync(reply, work, transaction)))
          return null;
        const origin = await this.replyOrigins.findAsync(reply, transaction);
        if (Object.isNull(origin))
          return null;
        const { watch } = origin;
        const manager = Object.isNull(watch) && !Object.isNull(teammateId) ? await this.managerChatOfAsync(reply.chatId, teammateId, transaction) : null;
        const chatId = watch?.chatId ?? manager?.opening.chat.id;
        if (Object.isUndefined(chatId))
          return null;
        const wake = new ChatWake(Guid.createVersion7().toString(), ChatWakeKind.Reply, chatId, watch?.sourceMessageId ?? reply.id, reply.chatId, [reply.id],
          ChatWakeState.Waiting, null, item.hop, new Date().toISOString(), null, item.turns + 1, [], null, null, true, watch?.recipientId ?? manager?.teammateId ?? null);
        isChatMade ||= manager?.opening.made === true;
        await this.wakes.addAsync(wake, transaction);
        await this.wakes.updateAsync(wake.settled(ChatWakeState.Ready, await this.wakeTextOfAsync(wake, work, transaction), wake.hop, wake.turnsSoFar,
          await this.wakeViewOfAsync(wake, null, transaction, work)), transaction);
        return wake;
      });
      if (!Object.isNull(told))
        added.push(told);
    }
    if (isChatMade)
      this.events.publish(new Event(EventName.StateInvalidated, null));
    return added;
  }

  private async managerChatOfAsync(chatId: string, teammateId: string, transaction: SqlTransaction): Promise<ManagerChat | null> {
    const chat = await this.requireChatAsync(chatId, transaction);
    const home = chat.organizationChat?.organizationId ?? chat.place?.organizationId;
    const organizations = (await this.organization.listAsync(transaction)).toSorted((t, u) => Number(u.id === home) - Number(t.id === home));
    for (const organization of organizations) {
      const managerId = organization.managerOf(teammateId);
      if (!Object.isNull(managerId))
        return new ManagerChat(await this.organizationChats.openInAsync(new OrganizationChat(organization.id, managerId), transaction), managerId);
    }
    return null;
  }

  private async sentToAskerAsync(wake: ChatWake, transaction: SqlTransaction): Promise<boolean> {
    const sent = (await this.messages.listOutlinesAsync(wake.chatId, null, transaction)).filter(t => t.sender?.chatId === wake.watchedChatId);
    for (const id of wake.watchedIds) {
      const reply = await this.messages.findAsync(id, transaction);
      if (!Object.isNull(reply) && sent.some(t => t.sender?.teammateId === reply.teammateId && t.createdAt >= reply.createdAt))
        return true;
    }
    return false;
  }

  private async watchedEndedAsync(wake: ChatWake, transaction: SqlTransaction): Promise<boolean> {
    for (const id of wake.watchedIds)
      if (!this.watchedReplyEnded(await this.messages.findAsync(id, transaction)))
        return false;
    if (wake.continued.some(t => this.state.runs.has(t.from) || this.owedWakes.owes(t.from)))
      return false;
    const open = [...await this.wakes.listAsync(ChatWakeState.Waiting, transaction), ...await this.wakes.listAsync(ChatWakeState.Ready, transaction)];
    return !open.some(t => !t.isQuiet && ChatEngine.continues(t, wake));
  }

  private watchedReplyEnded(reply: Message | null): boolean {
    if (Object.isNull(reply) || reply.status !== MessageStatus.Completed)
      return ChatEngine.hasEnded(reply);
    return ChatEngine.hasEnded(reply) && !this.state.runs.has(reply.id) && !this.owedWakes.owes(reply.id);
  }

  private async followWakeAsync(wake: ChatWake, item: ReplyWork | null, turns: number, transaction: SqlTransaction): Promise<readonly ChatWake[]> {
    const settled: ChatWake[] = [];
    for (const above of (await this.wakes.listAsync(ChatWakeState.Waiting, transaction)).filter(t => ChatEngine.continues(wake, t)
      && (Object.isNull(item) || !t.watchedIds.includes(item.message.id)))) {
      if (!Object.isNull(item))
        await this.wakes.updateAsync(above.continuedBy(wake.sourceMessageId, item.message.id), transaction);
      else if (await this.watchedEndedAsync(above, transaction)) {
        if (above.isQuiet && !await this.isUnfinishedAsync(above, transaction)) {
          await this.wakes.updateAsync(above.settled(ChatWakeState.Delivered, Resources.wakeNotNeeded, above.hop, above.turnsSoFar), transaction);
          continue;
        }
        await this.wakes.updateAsync(above.settled(ChatWakeState.Ready, await this.wakeTextOfAsync(above, [], transaction), above.hop, turns,
          await this.wakeViewOfAsync(above, null, transaction)), transaction);
        settled.push(above);
      }
    }
    return settled;
  }

  private static continues(below: ChatWake, above: ChatWake): boolean {
    return below.kind !== ChatWakeKind.Unreached && below.chatId === above.watchedChatId && above.isContinuedFrom(below.sourceMessageId);
  }

  private async settleSafelyAsync(chatId: string, settleAsync: () => Promise<void>): Promise<void> {
    if (this.state.closing)
      return;
    try {
      await settleAsync();
    }
    catch (error) {
      this.log?.write(Resources.formatWakesNotSettled(chatId, Resources.formatFailureKind(error)));
    }
  }

  private async sendWakesAsync(chatId: string): Promise<void> {
    if (this.state.agentStops.isStopped)
      await this.waitingSends.showWaitingAsync(chatId);
    while (!this.state.closing && !this.state.agentStops.isStopped && await this.isIdleAsync(chatId, undefined, true)) {
      if (this.sendingChats.has(chatId)) {
        this.refusedSends.add(chatId);
        return;
      }
      const next = (await this.wakes.listAsync(ChatWakeState.Ready)).find(t => t.chatId === chatId);
      if (Object.isUndefined(next) || await this.isHeldAsync(chatId))
        return;
      if (await this.deliverWakeAsync(next, ChatEngine.readyTextOf(next), null))
        return;
    }
    this.state.lookAgain(this.findGroup(chatId));
  }

  private async deliverWakeAsync(wake: ChatWake, text: string, end: string | null, place: GroupPlace | null = null): Promise<boolean> {
    const startsTurn = Object.isNull(end);
    const chat = await this.requireChatAsync(wake.chatId);
    const folder = await this.workFolders.requireWorkFolderAsync(chat, true);
    const activity = this.context.projectActivity;
    const starts = startsTurn && Object.isNull(place);
    const lease = starts ? activity.tryEnterTurn(folder.path) : null;
    if (starts && Object.isNull(lease)) {
      const release = this.holdWake(wake.sourceMessageId, wake.chatId, folder.path);
      void activity.whenReleasedAsync().then(() => {
        release();
        return this.settleSafelyAsync(chat.id, () => this.sendWakesAsync(chat.id));
      });
      return true;
    }
    const leave = (): void => {
      if (!Object.isNull(lease))
        activity.leave(lease);
    };
    const delivered = await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.requireUnmovedAsync(chat, transaction);
      const open = [...await this.wakes.listAsync(ChatWakeState.Waiting, transaction), ...await this.wakes.listAsync(ChatWakeState.Ready, transaction)];
      const current = open.find(t => t.id === wake.id);
      if (Object.isUndefined(current) || (starts && !await this.isIdleAsync(chat.id, transaction)))
        return null;
      const source = await this.sourceOfAsync(wake, transaction);
      const now = new Date().toISOString();
      const room = await this.places.beforeWaitingAsync(chat.id, transaction);
      const sequence = room.sequence;
      const together = startsTurn ? await this.sharingTurnAsync(wake, source, open, transaction) : [wake];
      const isTasks = together.length > 1 && wake.kind !== ChatWakeKind.Reply;
      const told = ChatEngine.toldOnceOf(together);
      const view = isTasks ? { [ProtocolResources.wakeTasksField]: together.map(t => t.view) }
        : together.length > 1 ? { [ProtocolResources.wakeChatField]: wake.watchedChatId, [ProtocolResources.wakeRepliesField]: told.flatMap(t => ChatEngine.repliesOf(t)) }
        : await this.wakeViewOfAsync(wake, end, transaction);
      const own = together.length > 1 && !isTasks ? ChatEngine.joinedTextOf(told) : text;
      const watched = Object.isNull(view) ? null : await this.chats.findAsync(wake.watchedChatId, transaction);
      const body = isTasks ? together.map(t => ChatEngine.readyTextOf(t)).join(Resources.transcriptSeparator)
        : Object.isNull(view) || !Object.isNull(end) || !Object.isNull(watched) ? own
        : [own, Resources.formatInstruction(InstructionKey.WakeChatDeletedSince, await this.context.instructionEdits.readTextsAsync(transaction))]
          .join(Resources.transcriptSeparator);
      const id = Guid.createVersion7().toString();
      const sender = await this.wakeSenderOfAsync(wake, transaction);
      const limit = await this.joinedLimitAsync(together, transaction);
      const messageOf = (reply: string | null): Message => new Message(id, chat.id, sequence, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, body, {
          source: ProtocolResources.chatWakeSource, [Resources.wakeIdField]: wake.id, [Resources.wakeSourceMessageField]: wake.sourceMessageId, ...view,
          ...ChatWakes.startedByOf(wake.sourceMessageId, together.flatMap(t => t.starterIds), together.flatMap(t => t.ownerIds)), ...limit.kept,
          ...Object.isNull(reply) ? {} : { [ProtocolResources.wakeReplyField]: reply }
        }, now)], null, now, null, now, [], null, null, [], sender);
      const message = messageOf(null);
      const hopLimit = this.readHopLimit();
      const turnLimit = this.readTurnLimit();
      const hop = Math.max(...together.map(t => ChatEngine.hopOf(t)));
      const turns = Math.max(...together.map(t => ChatEngine.turnsOf(t)));
      const received = Object.isNull(view) ? null
        : new MessageDetail(0, DetailKind.Note, wake.kind === ChatWakeKind.Reply ? Resources.formatWakeReceived(watched?.title ?? null)
          : wake.kind === ChatWakeKind.Reminder ? Resources.reminderNote : wake.kind === ChatWakeKind.Unreached ? Resources.unreachedNote
          : Resources.formatTasksWakeReceived(together.length),
          { source: ProtocolResources.wakeReceivedSource, ...view }, now);
      const started = startsTurn ? await this.wakeStartOfAsync(chat, source, ChatEngine.answererOf(chat, wake, source), message, sequence + 1, now, hop, turns, hop > hopLimit || turns > turnLimit,
        received, transaction)
        : new WakeStart(null, null, false);
      const isAwaited = open.some(t => t.state === ChatWakeState.Waiting && !t.isQuiet && t.chatId !== chat.id && together.some(u => ChatEngine.continues(u, t)));
      const item = isAwaited && !Object.isNull(started.work) ? started.work.withAwaited() : started.work;
      const stop = hop > hopLimit ? Resources.formatChainStopped(hopLimit) : Resources.formatChainTurnsStopped(turnLimit);
      const note = started.stopped ? new MessageDetail(1, DetailKind.Note, stop, { source: Resources.handOffSource }, now)
        : Object.isNull(started.reason) ? null : new MessageDetail(1, DetailKind.Note, Resources.formatWakeNotStarted(started.reason), null, now);
      const shown = Object.isNull(item) || Object.isNull(view) ? message : messageOf(item.message.id);
      const stored = Object.isNull(note) ? shown : shown.withDetail(note);
      const moved = await this.places.makeRoomAsync(room, Object.isNull(item) ? 1 : 2, transaction);
      await this.messages.insertAsync(stored, transaction);
      if (wake.kind === ChatWakeKind.Reminder)
        await this.chats.unarchiveAsync(chat.id, transaction);
      if (!Object.isNull(item))
        await this.messages.insertAsync(item.message, transaction);
      for (const each of together.map(t => t.id === current.id ? current : t))
        await this.wakes.updateAsync(each.settled(Object.isNull(item) ? ChatWakeState.Undeliverable : ChatWakeState.Delivered,
          together.length > 1 ? ChatEngine.readyTextOf(each) : body, hop, turns), transaction);
      const returned: Message[] = [];
      if (!Object.isNull(item) && wake.kind === ChatWakeKind.Reply && wake.watchedChatId !== chat.id)
        for (const each of told)
          returned.push(...await this.markReturnedAsync(each, item.message, transaction));
      const followed: ChatWake[] = [];
      for (const each of together)
        followed.push(...await this.followWakeAsync(each, item, turns, transaction));
      return new DeliveredWake(stored, item, moved, followed, returned, started.joined);
    }).catch((error: unknown) => {
      leave();
      throw error;
    });
    if (Object.isNull(delivered)) {
      leave();
      return false;
    }
    const { stored, item, moved, settled } = delivered;
    this.places.tell(moved, Object.isNull(item) ? [stored] : [stored, item.message]);
    this.events.publish(new Event(EventName.MessageCreated, stored.toJson()));
    for (const reply of delivered.returned)
      this.events.publish(new Event(EventName.MessageUpdated, reply.toJson()));
    if (Object.isNull(item)) {
      leave();
      for (const chatId of new Set(settled.map(t => t.chatId)))
        await this.sendWakesAsync(chatId);
      return false;
    }
    this.state.follow(item, Resources.replyInterruptedByStop);
    this.events.publish(new Event(EventName.MessageCreated, item.message.toJson()));
    if (delivered.joined)
      this.events.publish(new Event(EventName.StateInvalidated, null));
    item.moveToPlace(moved.placeOf(ReplyOrder.placeOf(wake)));
    if (!Object.isNull(place))
      this.state.join(place.work, [item], place.before);
    else if (!Object.isNull(lease))
      this.runGroup(stored.id, item, folder, lease);
    return true;
  }

  private async joinedLimitAsync(wakes: readonly ChatWake[], transaction: SqlTransaction): Promise<AnswerLimit> {
    const limits: AnswerLimit[] = [];
    for (const wake of wakes) {
      const source = await this.sourceOfAsync(wake, transaction);
      limits.push(Object.isNull(source) ? AnswerLimit.outside : await this.answerLimitAsync(source, transaction, wake.ownerIds));
    }
    return AnswerLimit.lowestOf(limits);
  }

  private async sharingTurnAsync(wake: ChatWake, source: Message | null, open: readonly ChatWake[], transaction: SqlTransaction): Promise<readonly ChatWake[]> {
    const others = open.filter(t => t.id !== wake.id && t.chatId === wake.chatId && t.recipientId === wake.recipientId && t.state === ChatWakeState.Ready
      && this.mayShareTurn(wake) && this.mayShareTurn(t) && ChatEngine.endsAlike(wake, t));
    if (!Object.isNull(wake.recipientId))
      return ReplyOrder.sortWakes([wake, ...others]);
    if (Object.isNull(source))
      return [wake];
    const sharing = [wake];
    for (const other of others) {
      const started = await this.sourceOfAsync(other, transaction);
      if (!Object.isNull(started) && await this.startsSameTurnAsync(wake, source, other, started, transaction))
        sharing.push(other);
    }
    return ReplyOrder.sortWakes(sharing);
  }

  private mayShareTurn(wake: ChatWake): boolean {
    return wake.kind !== ChatWakeKind.Reminder && wake.kind !== ChatWakeKind.Unreached && !Object.isNull(wake.view) && !Object.isNull(wake.text) && ChatEngine.hopOf(wake) <= this.readHopLimit()
      && ChatEngine.turnsOf(wake) <= this.readTurnLimit();
  }

  private static endsAlike(wake: ChatWake, other: ChatWake): boolean {
    if (wake.kind !== ChatWakeKind.Reply || other.kind !== ChatWakeKind.Reply)
      return wake.kind !== ChatWakeKind.Reply && other.kind !== ChatWakeKind.Reply;
    return other.watchedChatId === wake.watchedChatId
      && (ChatEngine.hasUnfinished(wake) && ChatEngine.hasUnfinished(other) || ChatEngine.tellsAll(wake, other) || ChatEngine.tellsAll(other, wake));
  }

  private static tellsAll(wake: ChatWake, other: ChatWake): boolean {
    return wake.kind === ChatWakeKind.Reply && other.watchedIds.every(t => wake.watchedIds.includes(t)) && !ChatEngine.hasUnfinished(wake)
      && !ChatEngine.hasUnfinished(other);
  }

  private static toldOnceOf(wakes: readonly ChatWake[]): readonly ChatWake[] {
    return wakes.filter((wake, index) => !wakes.some((other, place) => place !== index && ChatEngine.tellsAll(other, wake)
      && (place < index || !ChatEngine.tellsAll(wake, other))));
  }

  private static repliesOf(wake: ChatWake): readonly JsonValue[] {
    return [wake.view?.[ProtocolResources.wakeRepliesField]].filter(t => Array.isArray(t)).flat();
  }

  private static hasUnfinished(wake: ChatWake): boolean {
    return ChatEngine.repliesOf(wake).some(t => JsonObjects.is(t) && Object.isString(t[ProtocolResources.endingField]));
  }

  private static joinedTextOf(wakes: readonly ChatWake[]): string {
    const texts = wakes.map(t => ChatEngine.readyTextOf(t).split(Resources.transcriptSeparator));
    const opening = texts.slice(0, 1).flatMap(t => t.slice(0, 1));
    const closing = texts.slice(0, 1).flatMap(t => t.slice(-1));
    return [...opening, ...texts.flatMap(t => t.slice(1, -1)), ...closing].join(Resources.transcriptSeparator);
  }

  private async startsSameTurnAsync(wake: ChatWake, source: Message, other: ChatWake, started: Message, transaction: SqlTransaction): Promise<boolean> {
    return source.teammateId === started.teammateId
      && (await this.answerLimitAsync(source, transaction, wake.ownerIds)).equals(await this.answerLimitAsync(started, transaction, other.ownerIds));
  }

  private static hopOf(wake: ChatWake): number {
    return wake.hop ?? 0;
  }

  private static turnsOf(wake: ChatWake): number {
    return wake.turns ?? ChatEngine.hopOf(wake) + 1;
  }

  private async wakeStartOfAsync(chat: Chat, source: Message | null, teammateId: string | null, trigger: Message, sequence: number, createdAt: string, hop: number,
    turns: number, stopped: boolean, received: MessageDetail | null, transaction?: SqlTransaction): Promise<WakeStart> {
    if (Object.isNull(source) || Object.isNull(source.provenance))
      return new WakeStart(null, Resources.wakeSenderGone, false);
    const teammate = await this.teammates.findAsync(teammateId, transaction);
    if (Object.isNull(teammate))
      return new WakeStart(null, Resources.wakeTeammateGone, false);
    const member = new ChatMemberParams(chat.id, teammate.id);
    const isOutside = Object.isNull(await this.chats.findMemberAsync(member, transaction));
    if (isOutside && Object.isNull(chat.organizationChat))
      return new WakeStart(null, Resources.wakeTeammateGone, false);
    if (stopped)
      return new WakeStart(null, null, true);
    const work = await this.teammateReplies.prepareTeammateReplyAsync(teammate, trigger, sequence, createdAt, hop, turns, null, null, transaction);
    if (Object.isNull(work)) {
      const refusal = await this.limitRefusalAsync(teammate, chat.id, await this.answerLimitAsync(trigger, transaction), transaction);
      return new WakeStart(null, refusal ?? Resources.wakeProviderUnavailable, false);
    }
    if (isOutside)
      await this.chats.addMemberAsync(member, transaction);
    return new WakeStart(Object.isNull(received) ? work
      : new ReplyWork(work.message.withDetail(received), work.provider, work.instructions, work.trigger, work.hop, work.wake, work.chain, work.continued,
        work.turns, work.isChosenHere),
        null, false, isOutside);
  }

  private async markReturnedAsync(wake: ChatWake, recipient: Message, transaction: SqlTransaction): Promise<readonly Message[]> {
    const sender = new MessageSender(recipient.chatId, recipient.teammateId, this.nameOf(recipient));
    const returned: Message[] = [];
    for (const id of wake.watchedIds) {
      const reply = await this.messages.findAsync(id, transaction);
      if (reply?.status !== MessageStatus.Completed || reply.chatId !== wake.watchedChatId)
        continue;
      const answer = ChatEngine.lastTextOf(reply);
      if (Object.isNull(answer))
        continue;
      const payload = { ...JsonObjects.is(answer.payload) ? answer.payload : {}, [ProtocolResources.replyToField]: sender.toJson() };
      const marked = new MessageDetail(answer.sequence, answer.kind, answer.text, payload, answer.createdAt, answer.parentSequence, answer.clips, answer.cuts);
      const updated = reply.withDetails(reply.details.map(t => t === answer ? marked : t));
      await this.messages.updateAsync(updated, transaction);
      returned.push(updated);
    }
    return returned;
  }

  private async wakeViewOfAsync(wake: ChatWake, end: string | null, transaction?: SqlTransaction, work: readonly ReplyWork[] = []): Promise<JsonObject | null> {
    if (wake.kind !== ChatWakeKind.Reply)
      return Object.isNull(wake.view) ? null : { [ProtocolResources.wakeTaskField]: wake.view, ...Object.isNull(end) ? {} : { [ProtocolResources.wakeEndField]: end } };
    if (!Object.isNull(end))
      return { [ProtocolResources.wakeChatField]: wake.watchedChatId, [ProtocolResources.wakeRepliesField]: [], [ProtocolResources.wakeEndField]: end };
    if (!Object.isNull(wake.view))
      return wake.view;
    const replies: JsonObject[] = [];
    for (const id of wake.watchedIds) {
      const reply = await this.messages.findAsync(id, transaction);
      if (!Object.isNull(reply)) {
        const quote = ChatEngine.quoteOf(reply);
        const ending = await this.endingOfAsync(reply, work, transaction, wake.askedId ?? undefined);
        replies.push({
          [ProtocolResources.nameField]: this.nameOf(reply),
          [ProtocolResources.statusField]: reply.status,
          [ProtocolResources.textField]: Object.isNull(quote) ? null : Resources.formatWakeQuote(quote),
          ...ending?.toJson() ?? {}
        });
      }
    }
    return { [ProtocolResources.wakeChatField]: wake.watchedChatId, [ProtocolResources.wakeRepliesField]: replies };
  }

  private async wakeSenderOfAsync(wake: ChatWake, transaction?: SqlTransaction): Promise<MessageSender> {
    const from = wake.kind === ChatWakeKind.Reply ? await this.messages.findAsync(wake.firstWatchedId, transaction) : null;
    return new MessageSender(wake.watchedChatId, from?.teammateId ?? null, Object.isNull(from) ? Resources.wakeSenderName : this.nameOf(from));
  }

  private async wakeTextOfAsync(wake: ChatWake, work: readonly ReplyWork[], transaction?: SqlTransaction, othersRun: boolean = false): Promise<string> {
    const edits = await this.context.instructionEdits.readTextsAsync(transaction);
    const replies: string[] = [];
    for (const id of wake.watchedIds) {
      const reply = await this.messages.findAsync(id, transaction);
      if (!Object.isNull(reply))
        replies.push(Resources.formatWakeReply(this.nameOf(reply), reply.id, (await this.endingOfAsync(reply, work, transaction, wake.askedId ?? undefined))?.text ?? null, ChatEngine.quoteOf(reply), edits));
    }
    const handOffs = work.filter(t => t.isEnded && !wake.watchedIds.includes(t.message.id) && t.trigger.author === MessageAuthor.Provider)
      .map(t => Resources.formatWakeHandOff(this.nameOf(t.message), t.message.id));
    const { title } = await this.requireChatAsync(wake.watchedChatId, transaction);
    return [Object.isNull(wake.recipientId) ? Resources.formatWakeHeader(title, wake.watchedChatId, edits) : Resources.formatManagerNoticeHeader(title, wake.watchedChatId), ...replies,
      ...handOffs.length === 0 ? [] : [Resources.formatWakeHandOffs(handOffs.join(Resources.listSeparator), edits)],
      ...othersRun ? [Resources.wakeOthersRun] : [],
      Resources.formatInstruction(InstructionKey.WakeReadWhole, edits)]
      .join(Resources.transcriptSeparator);
  }

  private async lostOfAsync(wake: ChatWake, transaction?: SqlTransaction): Promise<LostWake> {
    const edits = await this.context.instructionEdits.readTextsAsync(transaction);
    switch (wake.kind) {
      case ChatWakeKind.SubAgent:
        return new LostWake(Resources.formatSubAgentWakeLost(wake.watchedIds.join(Resources.listSeparator), edits), ProtocolResources.wakeLostEnd);
      case ChatWakeKind.Command:
        return new LostWake(Resources.formatCommandWakeLost(wake.watchedIds.join(Resources.listSeparator), edits), ProtocolResources.wakeLostEnd);
      case ChatWakeKind.Reminder:
      case ChatWakeKind.Unreached:
        return new LostWake(ChatEngine.readyTextOf(wake), ProtocolResources.wakeNotStartedEnd);
      case ChatWakeKind.Reply: {
        const watched = await this.chats.findAsync(wake.watchedChatId, transaction);
        return Object.isNull(watched) ? new LostWake(Resources.formatWakeChatDeleted(wake.watchedChatId, 1, edits), ProtocolResources.wakeChatDeletedEnd)
          : new LostWake(Resources.formatWakeLost(watched.title, wake.watchedChatId, 1, edits), ProtocolResources.wakeLostEnd);
      }
    }
  }

  private async deliverLostWakesAsync(chatId: string, wakes: readonly ChatWake[]): Promise<void> {
    const delivered = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const chat = await this.requireChatAsync(chatId, transaction);
      await this.requireUnmovedAsync(chat, transaction);
      const open = (await this.wakes.listAsync(ChatWakeState.Waiting, transaction)).map(t => t.id);
      const lost = wakes.filter(t => open.includes(t.id));
      const first = lost.at(0);
      if (Object.isUndefined(first))
        return null;
      const edits = await this.context.instructionEdits.readTextsAsync(transaction);
      const chats: JsonObject[] = [];
      const lines: string[] = [];
      const texts: string[] = [];
      for (const watchedChatId of new Set(lost.map(t => t.watchedChatId))) {
        const count = lost.filter(t => t.watchedChatId === watchedChatId).length;
        const watched = await this.chats.findAsync(watchedChatId, transaction);
        chats.push({ [ProtocolResources.wakeChatField]: watchedChatId, [ProtocolResources.countField]: count,
          [ProtocolResources.wakeEndField]: Object.isNull(watched) ? ProtocolResources.wakeChatDeletedEnd : ProtocolResources.wakeLostEnd });
        lines.push(Object.isNull(watched) ? Resources.formatDeletedChatLine(watchedChatId) : Resources.formatLostChatLine(watched.title, watchedChatId, count));
        texts.push(Object.isNull(watched) ? Resources.formatWakeChatDeleted(watchedChatId, count, edits)
          : Resources.formatWakeLost(watched.title, watchedChatId, count, edits));
      }
      const alone = chats.length === 1;
      const text = alone ? texts.join(Resources.lineSeparator) : Resources.formatWakesLost(lines, edits);
      const view = alone ? { ...chats.at(0), [ProtocolResources.wakeRepliesField]: [] }
        : { [ProtocolResources.wakeChatsField]: chats, [ProtocolResources.wakeEndField]: ProtocolResources.wakeLostEnd };
      const now = new Date().toISOString();
      const sender = alone ? await this.wakeSenderOfAsync(first, transaction) : new MessageSender(chat.id, null, Resources.wakeSenderName);
      const placed = await this.places.insertAsync(chat.id, sequence => new Message(Guid.createVersion7().toString(), chat.id, sequence, MessageAuthor.User, null,
        MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, text, {
          source: ProtocolResources.chatWakeSource, [Resources.wakeIdField]: first.id, [Resources.wakeSourceMessageField]: first.sourceMessageId, ...view
        }, now)], null, now, null, now, [], null, null, [], sender), transaction);
      const settled: ChatWake[] = [];
      for (const wake of lost) {
        const hop = wake.hop ?? 0;
        const turns = wake.turns ?? hop + 1;
        await this.wakes.updateAsync(wake.settled(ChatWakeState.Undeliverable, text, hop, turns), transaction);
        settled.push(...await this.followWakeAsync(wake, null, turns, transaction));
      }
      return new LostWakes(placed, settled);
    });
    if (Object.isNull(delivered))
      return;
    this.places.tellInserted(delivered.placed);
    for (const watching of new Set(delivered.settled.map(t => t.chatId)))
      await this.sendWakesAsync(watching);
  }

  private changeWork(): void {
    this.lastingWorks.change();
  }

  private holdWake(messageId: string, chatId: string, folder: string): () => void {
    return this.lastingWorks.holdWake(messageId, chatId, folder);
  }

  private nameOf(reply: Message): string {
    return reply.teammateName ?? this.registry.get(ReplyProvenance.of(reply).requested.kind).descriptor.displayName;
  }

  private static hasEnded(message: Message | null): boolean {
    return Object.isNull(message)
      || [MessageStatus.Completed, MessageStatus.Failed, MessageStatus.Moved, MessageStatus.Cancelled, MessageStatus.Interrupted].includes(message.status);
  }

  private static quoteOf(reply: Message): string | null {
    return ChatEngine.lastTextOf(reply)?.text ?? null;
  }

  private static lastTextOf(reply: Message): MessageDetail | null {
    const last = reply.details.findLast(t => t.kind === DetailKind.Text);
    return Object.isUndefined(last) || String.isNullOrWhitespace(last.text) ? null : last;
  }

  private static async readWithinAsync<T extends object>(folder: WrittenImageFolder, progress: ReadProgress,
    readAsync: (folder: WrittenImageFolder, progress: ReadProgress) => Promise<T>): Promise<T | null> {
    return Object.isNull(await FileWithin.findAsync(folder.path, folder.target, progress)) ? null : await readAsync(folder, progress);
  }

  private static triedPathsOf(main: string, extras: readonly string[], path: string): readonly string[] {
    return FileWithin.isInside(main, path) ? [path, ...extras.map(t => join(t, relative(main, path)))] : [path];
  }
}
