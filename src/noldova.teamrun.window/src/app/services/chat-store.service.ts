/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type FactoryProvider, InjectionToken, type Signal, type WritableSignal, computed, inject, signal, untracked } from "@angular/core";

import "@noldova/context.core";
import { JsonException, JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";
import { CommandRun, FailureCode, NotificationAction, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import { type IWindowPartContext, LinkPlace, RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { type LaunchedTerminal, TerminalLaunch, TerminalLauncher, type TerminalShellKind } from "@noldova/terminal.window";
import {
  ApiKey,
  ApiKeyCreateParams,
  ApiKeyIdParams,
  ApiKeyRenameParams,
  type ApiKeyVendor,
  Instruction,
  InstructionEditParams,
  type InstructionKey,
  InstructionKeyParams,
  AccountOrder,
  Approval,
  ApprovalDecideParams,
  ApprovalKind,
  ApprovalListParams,
  ApprovalPendingParams,
  ApprovalStatus,
  AttachedFolderState,
  AttachmentContent,
  type AttachmentInput,
  AttachmentReadParams,
  AttachmentShare,
  AuthStatus,
  ChatArchiveParams,
  ChatFolderAttachParams,
  ChatCancelParams,
  ChatIdParams,
  ChatMemberModeParams,
  ChatMemberSettings,
  ChatMemberSettingsParams,
  ChatMissingFolders,
  type ChatInheritance,
  type ChatPlace,
  ChatPlanFirstParams,
  ChatSessionResetParams,
  ComputerUseGrant,
  ComputerUseGrantIdParams,
  Chat,
  ChatCreateParams,
  ChatListArchivedParams,
  ChatListParams,
  ChatListPartParams,
  ChatMember,
  ChatMemberParams,
  ChatMoveParams,
  ChatPosition,
  ChatRenameParams,
  ChatResponder,
  ChatResponderParams,
  ChatRewindParams,
  ChatRewindResult,
  ChatRewindScope,
  ChatRewoundPayload,
  type ChatSearchHit,
  ChatSearchParams,
  ChatWork,
  ChatFindParams,
  ChatFindResult,
  MessageSearchResult,
  CommandMoveParams,
  DailyBackup,
  DataFolder,
  DetailEventPayload,
  type DiscoveredProfile,
  Draft,
  DraftDiscardParams,
  DraftReadParams,
  type DraftSaveParams,
  DraftState,
  DraftWriteId,
  Event,
  ErrorCode,
  EventName,
  FirstLaunch,
  type LimitPool,
  LinkedFolderListParams,
  LinkedFile,
  LinkedFileReadParams,
  LinkedPaths,
  Message,
  MessageAttachment,
  MessageAuthor,
  MessageDelivery,
  type MessageDetail,
  MessageDetailsPageParams,
  MessageIdParams,
  MessageIdsParams,
  MessagePage,
  MessagePageParams,
  MessageShapeListParams,
  MessageShapes,
  MessageSendParams,
  MessageSendOutcome,
  MessagesMovedPayload,
  MessageStatus,
  MethodName,
  ModelListSource,
  NameOrder,
  OutsideConnection,
  type OwnMcpServer,
  type Organization,
  PlanUsage,
  PlanUsageParams,
  PlanWait,
  PersonFlagsPayload,
  Project,
  ProjectFolderChange,
  ProjectIdParams,
  ProjectListing,
  ProjectOpenParams,
  ProfileFolderPath,
  Provider,
  ProviderCreateParams,
  ProviderEnabledParams,
  ProviderIdParams,
  ProviderSignIns,
  ProviderMcpServerList,
  ProviderApiKeySetParams,
  ProviderUpdateParams,
  ProviderKind,
  ProviderKindInstallParams,
  ProviderKindParams,
  ProviderKindInstallation,
  ProviderKindListParams,
  ProviderKindInstallState,
  ProviderListModelsParams,
  ProviderModel,
  ProviderModelList,
  type ProviderProfile,
  ProviderProfileDiscoverParams,
  ProviderRemovalEffect,
  ProviderProfileDiscovery,
  ProviderTool,
  type QuestionAnswer,
  ReadingPositionSaveParams,
  ReplySummary,
  Resources as ProtocolResources,
  type SentWaitingMessage,
  SharedMcpProviderSetParams,
  SharedMcpSecret,
  SharedMcpSecretSetParams,
  SharedMcpSignInStarted,
  AcpAgentIdParams,
  AcpAgentListing,
  AcpLocalCommandAddParams,
  ProviderSignInCommand,
  SharedMcpServer,
  type SharedMcpServerDefinition,
  SharedMcpServerIdParams,
  SharedMcpServerListing,
  SharedMcpServerUpdateParams,
  type SharedMcpSetting,
  SharedMcpTeammateSetParams,
  SignInLinkPayload,
  Teammate,
  TeammateChatSettings,
  type TeammateCreateParams,
  TeammateFallback,
  TeammateIdParams,
  TeammateMoveResult,
  TeammateMoveToParams,
  TeammateUpdateParams,
  TeammateUsage,
  WaitingListParams,
  WaitingMessage,
  WaitingMessageAddParams,
  WaitingMessageEditParams,
  WaitingMessageIdParams,
  WaitingMessagesPayload,
  type WaitingNotice,
  ReplyRetryingPayload,
  WindowIdParams,
  WrittenImageReadParams,
  UsageResetAnswer,
  UsageResetParams,
  UsedTeammatesPayload
} from "@noldova/teamrun.protocol";
import { LinkGesture } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { ChatAction } from "../enums/chat-action";
import { EditOutcome } from "../enums/edit-outcome";
import { HistoryRead } from "../enums/history-read";
import { SendKey } from "../enums/send-key";
import { TeammateStopReason } from "../enums/teammate-stop-reason";
import { TerminalStep } from "../enums/terminal-step";
import { DraftStaleException } from "../exceptions/draft-stale.exception";
import { FileGrantException } from "../exceptions/file-grant.exception";
import { ListNotArrayException } from "../exceptions/list-not-array.exception";
import { ModelCatalogUnavailableException } from "../exceptions/model-catalog-unavailable.exception";
import { TeammateProviderMissingException } from "../exceptions/teammate-provider-missing.exception";
import type { IIdentified } from "../interfaces/i-identified";
import type { ITerminalLauncher } from "../interfaces/i-terminal-launcher";
import type { AcpLocalVariable } from "../models/acp-local-variable";
import { ApprovalAnswer } from "../models/approval-answer";
import { ChatContext } from "../models/chat-context";
import { ChatSpeed } from "../models/chat-speed";
import { ChatThread } from "../models/chat-thread";
import { KeyedSignals } from "../models/keyed-signals";
import { LastReply } from "../models/last-reply";
import { LearnedMessages } from "../models/learned-messages";
import { ConversationHistorySource } from "../models/conversation-history-source";
import { ConversationWindow } from "../models/conversation-window";
import { FailedCheck } from "../models/failed-check";
import { FileShare } from "../models/file-share";
import { HiddenKeys } from "../models/hidden-keys";
import { ImageDimensions } from "../models/image-dimensions";
import { MembersReads } from "../models/members-reads";
import { MessageControlState } from "../models/message-control-state";
import { MessageFocus } from "../models/message-focus";
import { MessageIndex } from "../models/message-index";
import type { MessageIndexEntry } from "../models/message-index-entry";
import type { ModelCatalog } from "../models/model-catalog";
import { MovedTeammate } from "../models/moved-teammate";
import { ReplySession } from "../models/reply-session";
import { OpenSend } from "../models/open-send";
import { PageRead } from "../models/page-read";
import type { ProviderChoice } from "../models/provider-choice";
import { ReadingPosition } from "../models/reading-position";
import { ResetNote } from "../models/reset-note";
import { RewoundDraft } from "../models/rewound-draft";
import { SentMessage } from "../models/sent-message";
import { SessionResetNote } from "../models/session-reset-note";
import { SourceChoices } from "../models/source-choices";
import { TeammateColor } from "../models/teammate-color";
import { TeammateModelSettings } from "../models/teammate-model-settings";
import type { TerminalName } from "../models/terminal-name";
import { UnsentMessage } from "../models/unsent-message";
import type { ProviderAction } from "../types/provider-action";
import { BackgroundTaskStoreService } from "./background-task-store.service";
import { ChatDetails } from "./chat-details";
import { ChatListReading } from "./chat-list-reading";
import { ClippedContentService } from "./clipped-content.service";
import { ClockService } from "./clock.service";
import { ErrorNotices } from "./error-notices";
import { FormatterService } from "./formatter.service";
import { ModelCatalogCache } from "./model-catalog-cache";
import { OrganizationCatalog } from "./organization-catalog";
import { PlanReads } from "./plan-reads";
import { StepTextBudget } from "./step-text-budget";
import { WorkCheckStoreService } from "./work-check-store.service";

export class ChatStoreService {
  public static readonly terminals: InjectionToken<ITerminalLauncher> =
    new InjectionToken<ITerminalLauncher>(Resources.terminalLauncherToken, { factory: (): ITerminalLauncher => TerminalLauncher });
  public static readonly provider: FactoryProvider = {
    provide: ChatStoreService,
    useFactory: (): ChatStoreService => ChatStoreService.of(inject(WindowPartTokens.context), inject(ChatStoreService.terminals))
  };

  private static readonly ACTIVE_STATUSES: readonly MessageStatus[] = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval];
  private static readonly REPLY_MARK_EVENTS: readonly string[] = [EventName.ReplyThinking, EventName.ReplyCheckpointStarted, EventName.ReplyCheckpointEnded,
    EventName.ReplyCompactionStarted, EventName.ReplyCompactionEnded, EventName.ReplyRetrying, EventName.ReplyRetryEnded];
  private static readonly stores: WeakMap<IWindowPartContext, ChatStoreService> = new WeakMap();
  private static readonly sustainFields: readonly string[] = [ProtocolResources.sustainField, ProtocolResources.fallbacksField, ProtocolResources.resetsSoonestFirstField];

  private readonly context: IWindowPartContext;
  private readonly terminals: ITerminalLauncher;
  private readonly notices: ErrorNotices;
  private readonly stepTexts: StepTextBudget;
  private readonly retries: Map<string, () => Promise<unknown>> = new Map();
  private readonly unsent: Map<string, UnsentMessage> = new Map();
  private readonly openSends: Set<OpenSend> = new Set();
  private readonly actionChats: Map<string, string> = new Map();
  private readonly kindsSignal: WritableSignal<readonly ProviderKind[]> = signal([]);
  private readonly kindsFailedSignal: WritableSignal<boolean> = signal(false);
  private readonly kindsLoadedSignal: WritableSignal<boolean> = signal(false);
  private readonly kindLoadsSignal: WritableSignal<number> = signal(0);
  private readonly welcomingSignal: WritableSignal<boolean> = signal(false);
  private readonly firstTeammateStepSignal: WritableSignal<boolean> = signal(false);
  private readonly providersSignal: WritableSignal<readonly Provider[]> = signal([]);
  private readonly accountOrdersSignal: WritableSignal<readonly AccountOrder[]> = signal([]);
  private readonly apiKeysSignal: WritableSignal<readonly ApiKey[] | null> = signal(null);
  private readonly instructionsSignal: WritableSignal<readonly Instruction[] | null> = signal(null);
  private readonly signingInSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly signInLinksSignal: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly terminalSessionsSignal: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly terminalSignInsSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly signInCommandsSignal: WritableSignal<ReadonlyMap<string, string | null>> = signal(new Map());
  private readonly unfinishedSignInsSignal: WritableSignal<ReadonlyMap<string, string | null>> = signal(new Map());
  private readonly failedChecksSignal: WritableSignal<ReadonlyMap<string, FailedCheck>> = signal(new Map());
  private readonly openSignInTerminalsSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly terminalStops: Map<string, () => Promise<void>> = new Map();
  private readonly terminalSignOutsSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly signOutStops: Map<string, () => Promise<void>> = new Map();
  private readonly signOutRuns: Map<string, Promise<boolean | null>> = new Map();
  private readonly installStops: Map<string, () => Promise<void>> = new Map();
  private readonly leavingProviders: Set<string> = new Set();
  private readonly runningSignInsSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly modelListWaitsSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly installationsSignal: WritableSignal<ReadonlyMap<string, ProviderKindInstallation>> = signal(new Map());
  private readonly foundKindsSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly signedOutFoldersSignal: WritableSignal<ReadonlyMap<string, ReadonlySet<string>>> = signal(new Map());
  private readonly providerSightings: Map<string, number> = new Map();
  private foundKindSearches: number = 0;
  private readonly toolsSignal: WritableSignal<ReadonlyMap<string, ProviderTool>> = signal(new Map());
  private readonly toolInstallsSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly installChecksSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly teammatesSignal: WritableSignal<readonly Teammate[]> = signal([]);
  private readonly memberMovesSignal: WritableSignal<ReadonlyMap<string, ProviderChoice>> = signal(new Map());
  private readonly teammateEdits: Map<string, Promise<boolean>> = new Map();
  private readonly memberEdits: Map<string, Promise<boolean>> = new Map();
  private readonly movedTeammates: WeakMap<ChatMemberSettings, MovedTeammate> = new WeakMap();
  private readonly usedTeammatesSignal: WritableSignal<readonly string[]> = signal([]);
  private readonly inheritedSettings: WeakMap<ChatInheritance, ChatMemberSettings> = new WeakMap();
  private readonly askedHeirs: Signal<ReadonlyMap<string, ChatInheritance>> = computed(() => {
    const asked = new Map<string, ChatInheritance>();
    for (const { id, inheritance } of [...this.conversationsByProjectSignal().values()].flat())
      if (!Object.isNull(inheritance) && !Object.isNull(inheritance.heirId))
        asked.set(id, inheritance);
    return asked;
  }, { equal: (a, b) => a.size === b.size && [...a].every(([id, t]) => b.get(id) === t) });
  private readonly unansweredSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly goingOnSignal: WritableSignal<ReadonlyMap<string, Promise<void>>> = signal(new Map());
  private readonly planUsagesSignal: WritableSignal<readonly PlanUsage[]> = signal([]);
  private readonly chatContextsSignal: WritableSignal<readonly ChatContext[]> = signal([]);
  private readonly chatSpeedsSignal: WritableSignal<readonly ChatSpeed[]> = signal([]);
  private readonly chatThreadsSignal: WritableSignal<readonly ChatThread[]> = signal([]);
  private readonly replySessionsSignal: WritableSignal<readonly ReplySession[]> = signal([]);
  private readonly lastRepliesSignal: WritableSignal<readonly LastReply[]> = signal([]);
  private readonly sessionResetsSignal: WritableSignal<readonly SessionResetNote[]> = signal([]);
  private readonly steersSignal: WritableSignal<readonly Message[]> = signal([]);
  private readonly planReads: Set<string> = new Set();
  private readonly askedChecks: Map<string, Promise<void>> = new Map();
  private readonly checksAskedAt: Map<string, number> = new Map();
  private readonly membersSignal: WritableSignal<readonly ChatMember[]> = signal([]);
  private readonly membersLoadedSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly membersKnownSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly keptMembers: string[] = [];
  private readonly membersReadsSignal: WritableSignal<ReadonlyMap<string, MembersReads>> = signal(new Map());
  private readonly projectsSignal: WritableSignal<readonly Project[]> = signal([]);
  private readonly missingFoldersSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly dataFolderSignal: WritableSignal<DataFolder | null> = signal(null);
  private readonly missingAttachedFoldersSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly setAsideConversationIdSignal: WritableSignal<string | null> = signal(null);
  private readonly openingConversationIdSignal: WritableSignal<string | null> = signal(null);
  private readonly organizationInViewSignal: WritableSignal<string | null> = signal(null);
  private readonly isTodayInViewSignal: WritableSignal<boolean> = signal(false);
  private readonly teammateColors: Signal<ReadonlyMap<string, number>> = computed(() => TeammateColor.byCreation(this.teammatesSignal()),
    { equal: (t, u) => t.size === u.size && [...t.keys()].every(id => u.get(id) === t.get(id)) });
  private readonly conversationsByProjectSignal: WritableSignal<ReadonlyMap<string | null, readonly Chat[]>> = signal(new Map());
  private readonly windowsSignal: WritableSignal<ReadonlyMap<string, ConversationWindow>> = signal(new Map());
  private readonly messageIndexes: Map<string, MessageIndex> = new Map();
  private readonly sourceChoices: Map<string, SourceChoices> = new Map();
  private readonly positions: Map<string, ReadingPosition> = new Map();
  private readonly unsavedPositions: Set<string> = new Set();
  private readonly droppedPositions: Map<string, ReadingPosition> = new Map();
  private readonly forgottenPositions: Set<string> = new Set();
  private savingPositions: Promise<void> | null = null;
  private readonly responderWrites: Map<string, Promise<Chat>> = new Map();
  private readonly deletionWatchers: Set<(conversationId: string) => void> = new Set();
  private readonly replyEndWatchers: Set<(message: Message) => void> = new Set();
  private readonly shownWatchers: Set<(conversationId: string | null) => void> = new Set();
  private readonly viewWatchers: Set<() => void> = new Set();
  private readonly viewed: string[] = [];
  private readonly kindWatchers: Set<() => void> = new Set();
  private announcedShownId: string | null = null;
  private readonly deletedSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private archiveReads: number = 0;
  private isArchiveRead: boolean = false;
  private readonly confirmations: Map<string, Promise<boolean>> = new Map();
  private readonly approvalsSignal: WritableSignal<readonly Approval[]> = signal([]);
  private readonly approvalsByMessage: Signal<ReadonlyMap<string, readonly Approval[]>> = computed(() => ChatStoreService.byMessage(this.approvalsSignal()));
  private readonly approvalSignals: Map<string, Signal<readonly Approval[]>> = new Map();
  private readonly steerSignals: Map<string, Signal<readonly Message[]>> = new Map();
  private readonly askedSignals: Map<string, Signal<boolean>> = new Map();
  private readonly approvals: KeyedSignals<string, readonly Approval[]> = new KeyedSignals((messageId: string): readonly Approval[] =>
    this.approvalsByMessage().get(messageId) ?? [], this.approvalSignals, KeyedSignals.areSame);
  private readonly steers: KeyedSignals<string, readonly Message[]> = new KeyedSignals((replyId: string): readonly Message[] =>
    this.steersSignal().filter(t => FormatterService.steeredIntoOf(t) === replyId), this.steerSignals, KeyedSignals.areSame);
  private readonly asked: KeyedSignals<string, boolean> = new KeyedSignals((replyId: string): boolean =>
    this.approvalsOf(replyId).length > 0 || [...this.windowsSignal().values()].some(t => t.askedReplyIds().has(replyId)), this.askedSignals);
  private readonly answersSignal: WritableSignal<ReadonlyMap<string, ApprovalAnswer>> = signal(new Map());
  private readonly selectedProjectIdSignal: WritableSignal<string | null> = signal(null);
  private readonly selectedConversationIdSignal: WritableSignal<string | null> = signal(null);
  private readonly cancellingSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly steeringSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly steerableSignal: WritableSignal<ReadonlyMap<string, readonly string[]>> = signal(new Map());
  private readonly sentWaitingSignal: WritableSignal<ReadonlyMap<string, readonly SentWaitingMessage[]>> = signal(new Map());
  private readonly stoppingSignal: WritableSignal<ReadonlyMap<string, readonly string[]>> = signal(new Map());
  private readonly slowSendsSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly slowQueuesSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly takingBackSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly unreadRestsSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly conversationsInViewSignal: WritableSignal<readonly string[]> = signal([]);
  private readonly focusSignal: WritableSignal<MessageFocus | null> = signal(null);
  private readonly planFocusSignal: WritableSignal<MessageFocus | null> = signal(null);
  private readonly subAgentFocusSignal: WritableSignal<MessageFocus | null> = signal(null);
  private readonly rewoundDraftSignal: WritableSignal<RewoundDraft | null> = signal(null);
  private readonly workingSignal: WritableSignal<ReadonlyMap<string, Message>> = signal(new Map());
  private readonly replyChatsSignal: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly replyTeammatesSignal: WritableSignal<ReadonlyMap<string, string | null>> = signal(new Map());
  private readonly resolvingChats: Set<string> = new Set();
  private readonly completingMessages: Set<string> = new Set();
  private readonly recompletingMessages: Set<string> = new Set();
  private readonly waitingReads: Map<string, number> = new Map();
  private readonly waitingAnswers: Map<string, number> = new Map();
  private readonly waitingChanges: Map<string, readonly (() => void)[]> = new Map();
  private readonly arrivedMessages: Map<string, string> = new Map();
  private readonly waitingReplies: Signal<readonly string[]> = computed(() => {
    const working = this.workingSignal();
    const asking = [...working.values()].filter(t => t.status === MessageStatus.AwaitingApproval).map(t => t.id);
    return [...new Set([...asking, ...this.pendingApprovals().map(t => t.messageId).filter(t => !working.has(t))])];
  });
  private readonly waitingChatOwners: Signal<readonly (string | undefined)[]> = computed(() => {
    const chats = this.replyChatsSignal();
    const waiting = new Set(this.waitingReplies().map(t => chats.get(t)));
    return [...this.conversationsByProjectSignal().values()].flat().filter(t => waiting.has(t.id)).map(t => t.organizationChat?.teammateId);
  });
  private readonly workingTabs: Map<string, () => void> = new Map();
  private readonly waitingTabs: Map<string, () => void> = new Map();
  private readonly thinkingSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly savingCheckpointSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly compactingSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly retryingSignal: WritableSignal<ReadonlyMap<string, ReplyRetryingPayload>> = signal(new Map());
  private readonly actionsSignal: WritableSignal<readonly (string | null)[]> = signal([]);
  private readonly stopsSignal: WritableSignal<readonly (string | null)[]> = signal([]);
  private readonly choosingModeSignal: WritableSignal<readonly string[]> = signal([]);
  private readonly chatLoadsSignal: WritableSignal<readonly string[]> = signal([]);
  private readonly reloadsSignal: WritableSignal<readonly (string | null)[]> = signal([]);
  private readonly loadedSignal: WritableSignal<boolean> = signal(false);
  private readonly loadWaiters: (() => void)[] = [];
  private readonly resyncsSignal: WritableSignal<number> = signal(0);
  private readonly invalidationsSignal: WritableSignal<number> = signal(0);
  private readonly sendKeySignal: WritableSignal<SendKey> = signal(SendKey.Enter);
  private readonly whileReplyingSignal: WritableSignal<MessageDelivery> = signal(MessageDelivery.Steer);
  private readonly noticesSignal: WritableSignal<ReadonlyMap<string, readonly WaitingNotice[]>> = signal(new Map());
  private readonly waitingSignal: WritableSignal<ReadonlyMap<string, readonly WaitingMessage[]>> = signal(new Map());
  private readonly followedSignal: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly followedAtEvents: WeakMap<Event, ReadonlyMap<string, string>> = new WeakMap();
  private readonly snapshots: Set<Map<string, Event>> = new Set();
  private readonly pageReads: Set<PageRead> = new Set();
  private readonly learnedMessages: LearnedMessages = new LearnedMessages();
  private readonly answeredHere: Set<string> = new Set();
  private readonly readReplies: Set<string> = new Set();
  private readonly refusedAnswersSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly terminalNamesSignal: WritableSignal<ReadonlyMap<string, ReadonlyMap<string, TerminalName>>> = signal(new Map());
  private readonly namedReplies: Map<string, string> = new Map();
  private readonly terminalRevisions: Map<string, number> = new Map();
  private readonly linkedFolders: Map<string, Map<string, Promise<boolean>>> = new Map();
  private dataFolderRead: Promise<void> | null = null;
  private readonly linkedFiles: Map<string, Map<string, Promise<LinkedFile | null>>> = new Map();
  private readonly membersTickets: Map<string, number> = new Map();
  private membersGeneration: number = 0;
  private selectionGeneration: number = 0;
  private openTicket: number = 0;
  private shownOpenTicket: number = 0;
  private messageOpenTicket: number = 0;
  private messageShowTicket: number = 0;
  private messageShowConversationId: string | null = null;
  private messageShowCut: number = Number.POSITIVE_INFINITY;
  private messageOpenConversationId: string | null = null;
  private requestedConversationId: string | null = null;
  private requestedWindow: ConversationWindow | null = null;
  private selectedWindow: ConversationWindow | null = null;
  private openingWindow: ConversationWindow | null = null;
  private hasTabBefore: boolean = false;
  private selecting: Promise<unknown> = Promise.resolve();
  private catalogReload: Promise<boolean> | null = null;
  private kindLoad: Promise<void> | null = null;
  private kindRequests: number = 0;
  private kindsApplied: number = 0;
  private freshKindsApplied: number = 0;
  private catalogDirty: boolean = false;
  private resyncRequested: boolean = false;
  private disposed: boolean = false;
  private subscriptions: readonly (() => void)[] = [];
  private watchSubscriptions: readonly (() => void)[] = [];
  private watchedMessages: Map<string, Message> | null = null;

  public readonly windowId: string = crypto.randomUUID();
  public readonly kinds: Signal<readonly ProviderKind[]> = this.kindsSignal.asReadonly();
  public readonly invalidations: Signal<number> = this.invalidationsSignal.asReadonly();
  public readonly kindsFailed: Signal<boolean> = this.kindsFailedSignal.asReadonly();
  public readonly welcoming: Signal<boolean> = this.welcomingSignal.asReadonly();
  public readonly firstTeammateStep: Signal<boolean> = this.firstTeammateStepSignal.asReadonly();
  public readonly providersTitle: Signal<string> = computed(() => this.firstTeammateStep() ? Resources.firstTeammateStepTitle : Resources.providersTitle);
  public readonly kindsLoaded: Signal<boolean> = this.kindsLoadedSignal.asReadonly();
  public readonly loadingKinds: Signal<boolean> = computed(() => this.kindLoadsSignal() > 0);
  public readonly accountOrders: Signal<readonly AccountOrder[]> = this.accountOrdersSignal.asReadonly();
  public readonly providers: Signal<readonly Provider[]> = computed(() =>
    AccountOrder.sort(NameOrder.sort(this.providersSignal(), t => t.label), this.accountOrdersSignal()));
  public readonly providersByKind: Signal<readonly Provider[]> = computed(() => {
    const kinds = this.kinds();
    return AccountOrder.sort(NameOrder.sort(this.providers(), t => kinds.find(u => u.id === t.kind)?.displayName ?? t.kind, t => t.label),
      this.accountOrdersSignal());
  });
  public readonly enabledProviders: Signal<readonly Provider[]> = computed(() => this.providersByKind().filter(t => t.enabled));
  private readonly signedOutKinds: Signal<readonly ProviderKind[]> = computed(() => this.kinds()
    .filter(t => this.signedOutFoldersSignal().has(t.id) && this.installations().get(t.id)?.state === ProviderKindInstallState.Installed));
  public readonly signedOutKindNames: Signal<readonly string[]> = computed(() => this.signedOutKinds().map(t => t.displayName));
  public readonly foundKindNames: Signal<readonly string[]> = computed(() => this.kinds()
    .filter(t => !this.signedOutKinds().includes(t)
      && (this.foundKindsSignal().has(t.id) || this.installations().get(t.id)?.state === ProviderKindInstallState.Installed)).map(t => t.displayName));
  public readonly apiKeys: Signal<readonly ApiKey[] | null> = computed(() => {
    const keys = this.apiKeysSignal();
    return Object.isNull(keys) ? null : NameOrder.sort(keys, t => t.label);
  });
  public readonly instructions: Signal<readonly Instruction[] | null> = this.instructionsSignal.asReadonly();
  public readonly modelListWaits: Signal<ReadonlySet<string>> = this.modelListWaitsSignal.asReadonly();
  public readonly signingIn: Signal<ReadonlySet<string>> = computed(() => new Set([...this.signingInSignal(), ...this.runningSignInsSignal()]));
  public readonly installations: Signal<ReadonlyMap<string, ProviderKindInstallation>> = this.installationsSignal.asReadonly();
  public readonly tools: Signal<ReadonlyMap<string, ProviderTool>> = this.toolsSignal.asReadonly();
  public readonly toolInstalls: Signal<ReadonlySet<string>> = this.toolInstallsSignal.asReadonly();
  public readonly installChecks: Signal<ReadonlySet<string>> = this.installChecksSignal.asReadonly();
  public readonly signInLinks: Signal<ReadonlyMap<string, string>> = this.signInLinksSignal.asReadonly();
  public readonly terminalSessions: Signal<ReadonlyMap<string, string>> = this.terminalSessionsSignal.asReadonly();
  public readonly terminalSignIns: Signal<ReadonlySet<string>> = this.terminalSignInsSignal.asReadonly();
  public readonly signInCommands: Signal<ReadonlyMap<string, string | null>> = this.signInCommandsSignal.asReadonly();
  public readonly unfinishedSignIns: Signal<ReadonlyMap<string, string | null>> = this.unfinishedSignInsSignal.asReadonly();
  public readonly failedChecks: Signal<ReadonlyMap<string, FailedCheck>> = this.failedChecksSignal.asReadonly();
  public readonly openSignInTerminals: Signal<ReadonlySet<string>> = this.openSignInTerminalsSignal.asReadonly();
  public readonly terminalSignOuts: Signal<ReadonlySet<string>> = this.terminalSignOutsSignal.asReadonly();
  public readonly teammates: Signal<readonly Teammate[]> = computed(() => NameOrder.sort(this.teammatesSignal(), t => t.name));
  public readonly memberMoves: Signal<ReadonlyMap<string, ProviderChoice>> = this.memberMovesSignal.asReadonly();
  public readonly lastUsedTeammate: Signal<Teammate | null> = computed(() => {
    const teammates = this.teammatesSignal().filter(t => !t.temporary);
    const last = this.usedTeammatesSignal().find(t => teammates.some(u => u.id === t));
    return teammates.find(t => t.id === last) ?? teammates.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)).at(0) ?? null;
  });
  public readonly homeFolder: Signal<string | null> = computed(() => this.dataFolderSignal()?.homeFolder ?? null);
  public readonly projects: Signal<readonly Project[]> = this.projectsSignal.asReadonly();
  public readonly conversations: Signal<readonly Chat[]> = computed(() => this.conversationsOf(this.selectedProjectId()));
  public readonly history: Signal<ConversationHistorySource | null> = computed(() => this.historyOf(this.selectedConversationId()));
  public readonly messageIndex: Signal<readonly MessageIndexEntry[]> = computed(() => this.messageIndexOf(this.selectedConversationId()));
  public readonly pendingPosition: Signal<ReadingPosition | null> = computed(() => this.pendingPositionOf(this.selectedConversationId()));
  public readonly selectedProjectId: Signal<string | null> = this.selectedProjectIdSignal.asReadonly();
  public readonly selectedConversationId: Signal<string | null> = this.selectedConversationIdSignal.asReadonly();
  public readonly shownConversationId: Signal<string | null> = computed(() => {
    const id = this.selectedConversationIdSignal();
    const open = this.conversationsInViewSignal();
    return !Object.isNull(id) && open.includes(id) ? id : open.at(-1) ?? null;
  });
  public readonly markedConversationId: Signal<string | null> = computed(() => {
    const shown = this.shownConversationId();
    const isPageInView = this.isTodayInViewSignal() || !Object.isNull(this.organizationInViewSignal());
    return this.openingConversationIdSignal() ?? (isPageInView || shown === this.setAsideConversationIdSignal() ? null : shown);
  });
  public readonly isTodayMarked: Signal<boolean> = computed(() =>
    this.isTodayInViewSignal() && Object.isNull(this.openingConversationIdSignal()) && Object.isNull(this.organizationInViewSignal()));
  public readonly organizationInView: Signal<string | null> = this.organizationInViewSignal.asReadonly();
  public readonly screenConversationId: Signal<string | null> = computed(() => {
    const shown = this.shownConversationId();
    return !Object.isNull(shown) && shown === this.setAsideConversationIdSignal() ? shown : this.selectedConversationId();
  });
  public readonly rewoundDraft: Signal<RewoundDraft | null> = this.rewoundDraftSignal.asReadonly();
  public readonly loaded: Signal<boolean> = this.loadedSignal.asReadonly();
  public readonly wantedAutomationId: WritableSignal<string | null> = signal(null);
  public readonly waitingControls: MessageControlState = new MessageControlState();
  public readonly resyncs: Signal<number> = this.resyncsSignal.asReadonly();
  public readonly sendKey: Signal<SendKey> = this.sendKeySignal.asReadonly();
  public readonly whileReplying: Signal<MessageDelivery> = this.whileReplyingSignal.asReadonly();
  public readonly modelCatalogs: ModelCatalogCache = new ModelCatalogCache((kind, providerId, refresh, workingDirectory) => this.listModels(kind, providerId, refresh, workingDirectory),
    () => performance.now());
  public readonly focus: Signal<MessageFocus | null> = this.focusSignal.asReadonly();
  public readonly planFocus: Signal<MessageFocus | null> = this.planFocusSignal.asReadonly();
  public readonly subAgentFocus: Signal<MessageFocus | null> = this.subAgentFocusSignal.asReadonly();
  public readonly isBusy: Signal<boolean> = computed(() =>
    [this.actionsSignal(), this.stopsSignal(), this.reloadsSignal(), this.chatLoadsSignal()].some(t => t.length > 0));
  public readonly selectedProject: Signal<Project | null> = computed(() => this.projects().find(t => t.id === this.selectedProjectId()) ?? null);
  public readonly selectedConversation: Signal<Chat | null> = computed(() => this.findConversation(this.selectedConversationId()));
  public readonly screenConversation: Signal<Chat | null> = computed(() => this.findConversation(this.screenConversationId()));
  public readonly recentConversations: Signal<readonly Chat[]> = computed(() =>
    ChatStoreService.newestFirst([...this.conversationsByProjectSignal().values()].flat().filter(t => !t.isArchived)).slice(0, Resources.recentCount));
  public readonly archivedConversations: Signal<readonly Chat[]> = computed(() =>
    ChatStoreService.lastArchivedFirst([...this.conversationsByProjectSignal().values()].flat()));
  public readonly pendingApprovals: Signal<readonly Approval[]> = computed(() => this.approvalsSignal().filter(t => t.status === ApprovalStatus.Pending));
  public readonly waitingTeammates: Signal<ReadonlySet<string>> = computed(() => {
    const teammates = this.replyTeammatesSignal();
    const asking = [...this.workingSignal().values()].filter(t => t.status === MessageStatus.AwaitingApproval).map(t => t.id);
    const own = [...asking, ...this.pendingApprovals().map(t => t.messageId)].map(t => teammates.get(t));
    return new Set([...own, ...this.waitingChatOwners()].filter(t => Object.isString(t)));
  });
  public readonly workingReplies: Signal<readonly Message[]> = computed(() => [...this.workingSignal().values()]);
  public readonly thinkingReplies: Signal<ReadonlySet<string>> = this.thinkingSignal.asReadonly();
  public readonly plans: PlanReads = new PlanReads((t, u) => this.readProviderPlan(t, u));
  public readonly savingCheckpointReplies: Signal<ReadonlySet<string>> = this.savingCheckpointSignal.asReadonly();
  public readonly compactingReplies: Signal<ReadonlySet<string>> = this.compactingSignal.asReadonly();
  public readonly retryingReplies: Signal<ReadonlyMap<string, ReplyRetryingPayload>> = this.retryingSignal.asReadonly();
  public readonly runningReply: Signal<Message | null> = computed(() => this.runningReplyOf(this.screenConversationId()));

  public constructor(context: IWindowPartContext, terminals: ITerminalLauncher = TerminalLauncher) {
    this.context = context;
    this.terminals = terminals;
    this.notices = new ErrorNotices(context);
    this.stepTexts = new StepTextBudget(new ClockService(), () => this.heldHistories(), t => this.opensSteps(t), ClippedContentService.of(context));
  }

  public static of(context: IWindowPartContext, terminals: ITerminalLauncher = TerminalLauncher): ChatStoreService {
    const found = ChatStoreService.stores.get(context);
    if (!Object.isUndefined(found) && found.watchSubscriptions.length === 0)
      return found;
    const store = found ?? new ChatStoreService(context, terminals);
    ChatStoreService.stores.set(context, store);
    void untracked(() => store.initialize());
    return store;
  }

  public static organizationIdOf(conversation: Chat): string | null {
    return conversation.organizationChat?.organizationId ?? conversation.place?.organizationId ?? null;
  }

  public static watch(context: IWindowPartContext): ChatStoreService {
    const found = ChatStoreService.stores.get(context);
    if (!Object.isUndefined(found))
      return found;
    const store = new ChatStoreService(context);
    ChatStoreService.stores.set(context, store);
    store.watchSubscriptions = [
      ...[EventName.MessageCreated, EventName.MessageUpdated].map(t => context.onEvent(Resources.formatQualifiedName(t), u => store.watchMessage(Message.fromJson(u)))),
      ...[EventName.StateInvalidated, EventName.StateResyncRequested].map(t => context.onEvent(Resources.formatQualifiedName(t), () => void store.readWorking()))
    ];
    void store.readWorking();
    return store;
  }

  public static release(context: IWindowPartContext): void {
    ChatStoreService.stores.get(context)?.dispose();
    ChatStoreService.stores.delete(context);
  }

  public static resync(context: IWindowPartContext): Promise<boolean> {
    return ChatStoreService.stores.get(context)?.resync() ?? Promise.resolve(true);
  }

  public static missingPathsOf(error: unknown): readonly string[] {
    return ChatStoreService.refusedIds(error, ErrorCode.NotFound);
  }

  public static isUnanswered(error: unknown): boolean {
    return ChatStoreService.refusedIds(error, ErrorCode.Unavailable).length > 0;
  }

  public static refusesAttachmentLink(error: unknown): boolean {
    return error instanceof RuntimeRequestException && ChatStoreService.refusedArguments(error).includes(ProtocolResources.attachmentLinkRefusal);
  }

  public async initialize(): Promise<void> {
    this.disposed = false;
    if (this.subscriptions.length === 0) {
      this.unwatch();
      this.subscriptions = [
        ...Object.values(EventName).map(t => this.context.onEvent(Resources.formatQualifiedName(t), u => this.apply(new Event(t, u)))),
        this.context.onSettingChanged(Resources.sendKeySetting, t => this.applySendKey(t)),
        this.context.onSettingChanged(Resources.whileReplyingSetting, t => this.applyWhileReplying(t)),
        this.context.registerSave(() => this.savePositions()),
        this.context.onDocumentClosed(Resources.conversationDocumentName, t => this.conversationClosed(t))
      ];
      this.applySendKey(this.context.readSetting(Resources.sendKeySetting));
      this.applyWhileReplying(this.context.readSetting(Resources.whileReplyingSetting));
    }
    this.kindLoadsSignal.update(t => t + 1);
    try {
      await this.perform(async () => {
        await this.loadPositions();
        await this.loadKinds();
        await this.reloadCatalog();
      }, this.loadFailed(Resources.kindsLoad, Resources.kindsNotLoaded, null, () => this.initialize()));
    }
    finally {
      this.kindLoadsSignal.update(t => t - 1);
    }
    const first = this.projects()[0];
    if (!Object.isUndefined(first) && Object.isNull(this.selectedProjectId()))
      this.selectedProjectIdSignal.set(first.id);
  }

  public resync(): Promise<boolean> {
    this.modelCatalogs.expire();
    if (this.watchSubscriptions.length > 0)
      return this.readWorking();
    this.resyncRequested = true;
    return this.reloadCatalog();
  }

  public dispose(): void {
    this.disposed = true;
    this.stepTexts.dispose();
    WorkCheckStoreService.release(this.context);
    this.selectionGeneration += 1;
    this.snapshots.clear();
    this.messageIndexes.clear();
    this.sourceChoices.clear();
    for (const window of this.windowsSignal().values())
      window.generation += 1;
    this.requestedWindow = null;
    this.selectedWindow = null;
    this.openingWindow = null;
    this.windowsSignal.set(new Map());
    this.memberMovesSignal.set(new Map());
    this.unwatch();
    for (const unsubscribe of this.subscriptions)
      unsubscribe();
    this.subscriptions = [];
    for (const clear of [...this.workingTabs.values(), ...this.waitingTabs.values()])
      clear();
    this.workingTabs.clear();
    this.waitingTabs.clear();
    this.retries.clear();
    this.notices.dismiss(Resources.loadFailedNotice, () => true);
    this.notices.dismiss(Resources.chatActionFailedNotice, t => t === Resources.formatNoticeKey(ChatAction.ShowTerminals, this.windowId));
  }

  public async prepareAttachment(input: AttachmentInput): Promise<MessageAttachment> {
    try {
      return MessageAttachment.fromJson(await this.request(MethodName.AttachmentPrepare, input.toJson()));
    }
    catch (error) {
      if (!Object.isNull(input.grant))
        this.context.discardFileGrants([input.grant]);
      throw error;
    }
  }

  public async grantFile(file: File): Promise<string> {
    const granted = (await this.context.grantFilesAsync([file])).files[0];
    if (Object.isUndefined(granted))
      throw new FileGrantException(file.name);
    return granted.grant;
  }

  public async discardAttachment(attachment: MessageAttachment): Promise<void> {
    try {
      await this.request(MethodName.AttachmentDiscard, attachment.toJson());
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRequest(error);
    }
  }

  public async readAttachment(conversationId: string, path: string): Promise<AttachmentContent> {
    return AttachmentContent.fromJson(await this.request(MethodName.AttachmentRead, new AttachmentReadParams(conversationId, path).toJson()));
  }

  public async shareAttachment(conversationId: string, path: string): Promise<FileShare> {
    return this.fileShareOf(await this.request(MethodName.AttachmentShare, new AttachmentReadParams(conversationId, path).toJson()));
  }

  public async shareWrittenImage(conversationId: string, messageId: string, path: string): Promise<FileShare> {
    return this.fileShareOf(await this.request(MethodName.WrittenImageShare, new WrittenImageReadParams(conversationId, messageId, path).toJson()));
  }

  public async hasAttachment(conversationId: string, path: string): Promise<boolean> {
    return await this.request(MethodName.AttachmentExists, new AttachmentReadParams(conversationId, path).toJson()) !== false;
  }

  public async readShapesAsync(chatId: string, before: number, limit: number, abort: AbortSignal): Promise<MessageShapes> {
    return MessageShapes.fromJson(await this.request(MethodName.MessageShapeList, new MessageShapeListParams(chatId, before, limit).toJson(), abort));
  }

  public readLinkedFileAsync(chatId: string, path: string): Promise<LinkedFile | null> {
    const known = this.linkedFiles.get(chatId);
    const files = Object.isUndefined(known) ? new Map<string, Promise<LinkedFile | null>>() : known;
    const cached = files.get(path);
    if (!Object.isUndefined(cached))
      return cached;
    const read = this.request(MethodName.LinkedFileRead, new LinkedFileReadParams(chatId, path).toJson()).then(t => LinkedFile.fromJson(t), () => {
      files.delete(path);
      return null;
    });
    this.linkedFiles.set(chatId, files.set(path, read));
    return read;
  }

  public async locateLinkedFileAsync(chatId: string, path: string): Promise<LinkedFile> {
    return LinkedFile.fromJson(await this.request(MethodName.LinkedFileRead, new LinkedFileReadParams(chatId, path).toJson()));
  }

  public async isLinkedFolderAsync(chatId: string, path: string): Promise<boolean> {
    return (await this.linkedFoldersAsync(chatId, [path], true)).has(path);
  }

  public async linkedFoldersAsync(chatId: string, paths: readonly string[], clicked: boolean = false): Promise<ReadonlySet<string>> {
    const known = this.linkedFolders.get(chatId) ?? new Map<string, Promise<boolean>>();
    this.linkedFolders.set(chatId, known);
    const unknown = [...new Set(paths.filter(t => !known.has(t)))];
    if (unknown.length > 0) {
      const asked = this.request(MethodName.LinkedFolderList, new LinkedFolderListParams(chatId, unknown, clicked).toJson())
        .then(t => LinkedPaths.fromJson(t).paths, (): readonly string[] => []);
      for (const path of unknown)
        known.set(path, asked.then(t => {
          const isFolder = t.includes(path);
          if (!isFolder)
            known.delete(path);
          return isFolder;
        }));
    }
    const folders = await Promise.all(paths.map(t => known.get(t)));
    return new Set(paths.filter((_, i) => folders[i] === true));
  }

  public async readWrittenImage(conversationId: string, messageId: string, path: string): Promise<AttachmentContent> {
    return AttachmentContent.fromJson(await this.request(MethodName.WrittenImageRead, new WrittenImageReadParams(conversationId, messageId, path).toJson()));
  }

  public async readDataFolder(): Promise<DataFolder> {
    return DataFolder.fromJson(await this.request(MethodName.DataFolderRead, null));
  }

  public async readDailyBackup(): Promise<DailyBackup> {
    return DailyBackup.fromJson(await this.request(MethodName.DailyBackupRead, null));
  }

  public learnDataFolder(): Promise<void> {
    if (!Object.isNull(this.dataFolderSignal()))
      return Promise.resolve();
    this.dataFolderRead ??= this.readDataFolder().then(t => this.dataFolderSignal.set(t), () => undefined)
      .finally(() => this.dataFolderRead = null);
    return this.dataFolderRead;
  }

  public scratchFolderOf(conversationId: string): string | null {
    const dataFolder = this.dataFolderSignal();
    return Object.isNull(dataFolder) ? null : Resources.formatScratchFolder(dataFolder.path, conversationId);
  }

  public otherFoldersOf(conversationId: string): readonly string[] {
    const extras = this.conversation(conversationId)?.extraFolders ?? [];
    const scratch = this.scratchFolderOf(conversationId);
    return Object.isNull(scratch) ? extras : [...extras, scratch];
  }

  public createDraftWriteId(): DraftWriteId {
    return new DraftWriteId(this.context.windowKey, crypto.randomUUID());
  }

  public async readDraft(conversationId: string, unansweredId: string | null): Promise<DraftState> {
    return DraftState.fromJson(await this.request(MethodName.DraftRead, new DraftReadParams(conversationId, this.context.windowKey, unansweredId).toJson()));
  }

  public async saveDraft(params: () => Promise<DraftSaveParams>, report: (reason: string) => void): Promise<Draft | null> {
    const answer = await this.writeDraft(MethodName.DraftSave, params,
      (t, error) => report(ChatStoreService.refusesAttachmentLink(error) ? Resources.attachmentLinkRefused : t));
    return Object.isNull(answer) ? null : Draft.fromJson(answer);
  }

  public reportDraftNotSaved(conversationId: string, reason: string): void {
    this.actionFailed(ChatAction.SaveDraft, conversationId, conversationId)(Resources.formatDraftNotSaved(reason));
  }

  public dismissDraftNotSaved(conversationId: string): void {
    this.notices.dismiss(Resources.chatActionFailedNotice, t => t === Resources.formatNoticeKey(ChatAction.SaveDraft, conversationId));
  }

  public async discardDraft(params: DraftDiscardParams): Promise<DraftState | null> {
    const answer = await this.writeDraft(MethodName.DraftDiscard, () => Promise.resolve(params),
      this.actionFailed(ChatAction.DiscardDraft, params.chatId, params.chatId));
    return Object.isNull(answer) ? null : DraftState.fromJson(answer);
  }

  public isDeleted(conversationId: string): boolean {
    return this.deletedSignal().has(conversationId);
  }

  public confirmConversation(conversationId: string): Promise<boolean> {
    if (this.deletedSignal().has(conversationId))
      return Promise.resolve(false);
    if (this.hasConversation(conversationId))
      return Promise.resolve(true);
    const pending = this.confirmations.get(conversationId);
    if (!Object.isUndefined(pending))
      return pending;
    const confirmation = this.askConversation(conversationId).finally(() => this.confirmations.delete(conversationId));
    this.confirmations.set(conversationId, confirmation);
    return confirmation;
  }

  public hasConversation(conversationId: string): boolean {
    return !Object.isNull(this.findConversation(conversationId));
  }

  public conversation(conversationId: string): Chat | null {
    return this.findConversation(conversationId);
  }

  public chatPathsOf(conversationId: string, paths: readonly string[]): readonly string[] {
    const main = this.folderOf(conversationId);
    const folders = [...Object.isNull(main) ? [] : [main], ...this.conversation(conversationId)?.extraFolders ?? []]
      .map(t => t.replace(Resources.linkedPathTrailingSeparatorsPattern, String.empty));
    return paths.filter(t => folders.some(u => t.startsWith(u) && Resources.linkedPathLeadingSeparatorsPattern.test(t.slice(u.length))));
  }

  public linkedFoldersKeyOf(conversationId: string): string {
    return JSON.stringify([this.folderOf(conversationId), ...this.conversation(conversationId)?.extraFolders ?? []]);
  }

  public folderOf(conversationId: string): string | null {
    const conversation = this.findConversation(conversationId);
    if (Object.isNull(conversation))
      return null;
    const root = this.projects().find(t => t.id === conversation.projectId)?.rootPath ?? null;
    return conversation.mainFolderIn(root, Object.isNull(ChatStoreService.organizationIdOf(conversation)) ? [] : this.organizations());
  }

  public isFolderMissing(projectId: string): boolean {
    return this.missingFoldersSignal().has(projectId);
  }

  public isAttachedFolderMissing(conversation: Chat): boolean {
    return !Object.isNull(conversation.attachedFolder) && this.missingAttachedFoldersSignal().has(conversation.attachedFolder);
  }

  public conversationsOf(projectId: string | null): readonly Chat[] {
    return (this.conversationsByProjectSignal().get(projectId) ?? []).filter(t => !t.isArchived);
  }

  public organizationChatOf(organizationId: string, teammateId: string): Chat | null {
    return this.organizationChatsByTeammate(organizationId).get(teammateId) ?? null;
  }

  public placedChats(organizationId: string): readonly (Chat & { readonly place: ChatPlace })[] {
    return ChatStoreService.newestFirst([...this.conversationsByProjectSignal().values()]
      .flatMap(t => t.filter((u): u is Chat & { readonly place: ChatPlace } => u.place?.organizationId === organizationId && !u.isArchived)));
  }

  public everyOrganizationChat(): readonly Chat[] {
    return [...this.conversationsByProjectSignal().values()].flatMap(t => t.filter(u => !Object.isNull(u.organizationChat)));
  }

  public organizationChats(organizationId: string): readonly Chat[] {
    return [...this.conversationsByProjectSignal().values()].flatMap(t => t.filter(u => u.organizationChat?.organizationId === organizationId));
  }

  public showOrganization(organizationId: string, active: boolean): void {
    if (active) {
      this.markOpening(null);
      this.organizationInViewSignal.set(organizationId);
    }
    else if (this.organizationInViewSignal() === organizationId)
      this.organizationInViewSignal.set(null);
  }

  public showToday(active: boolean): void {
    if (active)
      this.markOpening(null);
    this.isTodayInViewSignal.set(active);
  }

  public leaveOrganization(): void {
    this.organizationInViewSignal.set(null);
  }

  public teammateColor(teammateId: string | null): number | null {
    return Object.isNull(teammateId) ? null : this.teammateColorOf(teammateId);
  }

  public teammateColorOf(teammateId: string): number {
    return TeammateColor.ofTeammate(teammateId, this.teammateColors());
  }

  public organizationChatsByTeammate(organizationId: string): ReadonlyMap<string, Chat> {
    const chats = new Map<string, Chat>();
    for (const chat of [...this.conversationsByProjectSignal().values()].flat())
      if (chat.organizationChat?.organizationId === organizationId)
        chats.set(chat.organizationChat.teammateId, chat);
    return chats;
  }

  public async latestMessageOf(conversationId: string): Promise<Message | null> {
    return (await this.fetchPage(conversationId, null, null, 1)).messages.at(-1) ?? null;
  }

  public newestConversationsOf(projectId: string | null): readonly Chat[] {
    return ChatStoreService.newestFirst(this.conversationsOf(projectId));
  }

  public runningReplyOf(conversationId: string | null): Message | null {
    const replies = [...this.workingSignal().values()].filter(t => t.chatId === conversationId).sort((a, b) => a.sequence - b.sequence);
    return replies.find(t => t.status !== MessageStatus.Pending) ?? replies[0] ?? null;
  }

  public startedReplyOf(conversationId: string | null, teammateId: string): Message | null {
    return [...this.workingSignal().values()]
      .find(t => t.chatId === conversationId && t.teammateId === teammateId && t.status !== MessageStatus.Pending) ?? null;
  }

  public isChoosingMode(conversationId: string): boolean {
    return this.choosingModeSignal().includes(conversationId);
  }

  public terminalNameOf(conversationId: string, terminalId: string): string | null {
    const working = [...this.workingSignal().values()].filter(t => t.chatId === conversationId);
    return HiddenKeys.namesIn(working, this.terminalNamesSignal().get(conversationId)).get(terminalId)?.title ?? null;
  }

  public async sequenceOfAsync(messageId: string): Promise<number | null> {
    const working = this.workingSignal().get(messageId);
    if (!Object.isUndefined(working))
      return working.sequence;
    try {
      const summary = await this.request(MethodName.MessageSummary, new MessageIdParams(messageId).toJson());
      return Object.isNull(summary) ? null : ReplySummary.fromJson(summary).preview.sequence;
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRead(error);
      return null;
    }
  }

  public async readTerminalNames(conversationId: string, messageId: string): Promise<void> {
    if (this.namedReplies.has(messageId))
      return;
    this.namedReplies.set(messageId, conversationId);
    try {
      const summary = await this.request(MethodName.MessageSummary, new MessageIdParams(messageId).toJson());
      if (!Object.isNull(summary))
        await this.fetchPage(conversationId, ReplySummary.fromJson(summary).preview.sequence + 1, null);
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRead(error);
      this.namedReplies.delete(messageId);
    }
  }

  public runningRepliesOf(conversationId: string | null): readonly Message[] {
    return [...this.workingSignal().values()].filter(t => t.chatId === conversationId && t.status === MessageStatus.Running);
  }

  public takeArrived(messageId: string): boolean {
    return this.arrivedMessages.delete(messageId);
  }

  public isWorking(conversationId: string): boolean {
    return [...this.workingSignal().values()].some(t => t.chatId === conversationId);
  }

  public isAwaitingApproval(conversationId: string): boolean {
    return this.waitingRepliesOf(conversationId).length > 0;
  }

  public isAwaitingAnswer(conversationId: string): boolean {
    const waiting = this.waitingRepliesOf(conversationId);
    return waiting.length > 0 && waiting.every(t => this.isAsking(t));
  }

  public isAsking(messageId: string): boolean {
    const pending = this.pendingApprovalsOf(messageId);
    return pending.length > 0 && pending.every(t => t.kind === ApprovalKind.Question);
  }

  public focusPlan(message: Message): void {
    this.planFocusSignal.set(new MessageFocus(message.chatId, message.id, message.sequence));
  }

  public showPlan(focus: MessageFocus): void {
    this.planFocusSignal.set(focus);
    this.focusMessage(focus);
  }

  public clearPlanFocus(): void {
    this.planFocusSignal.set(null);
  }

  public showSubAgent(focus: MessageFocus): void {
    this.subAgentFocusSignal.set(focus);
    this.focusMessage(focus);
  }

  public clearSubAgentFocus(): void {
    this.subAgentFocusSignal.set(null);
  }

  public focusMessage(focus: MessageFocus | null): void {
    if (!Object.isNull(focus))
      this.leaveMessageAsked();
    this.focusSignal.set(focus);
  }

  public historyOf(conversationId: string | null): ConversationHistorySource | null {
    return this.windowOf(conversationId)?.history() ?? null;
  }

  public leaveMessageShow(conversationId: string): void {
    if (conversationId === this.messageShowConversationId)
      this.leaveMessageAsked();
    if (conversationId === this.focus()?.conversationId)
      this.focusMessage(null);
  }

  public async showLatest(conversationId: string, isWanted: () => boolean): Promise<boolean> {
    const window = this.windowOf(conversationId);
    if (Object.isNull(window) || !window.isLoaded())
      return false;
    while (!Object.isNull(window.loading))
      await Promise.allSettled([window.loading]);
    if (!isWanted() || !this.isHeld(window) || window.history()?.holdsNewest() !== false)
      return false;
    let isShown = false;
    const generation = ++window.generation;
    const report = this.actionFailed(ChatAction.ShowLatest, conversationId, conversationId);
    await this.attempt(async () => {
      isShown = await this.readLatest(window, generation, isWanted);
    }, message => {
      if (isWanted() && this.isCurrent(window, generation))
        report(message);
    });
    return isShown;
  }

  public messageIndexOf(conversationId: string | null): readonly MessageIndexEntry[] {
    return this.windowOf(conversationId)?.index() ?? [];
  }

  public pendingPositionOf(conversationId: string | null): ReadingPosition | null {
    return this.windowOf(conversationId)?.pendingPosition() ?? null;
  }

  public isHistoryLoaded(conversationId: string | null): boolean {
    return this.windowOf(conversationId)?.isLoaded() ?? false;
  }

  public openingReadAsync(instance: string | undefined): Promise<void> | undefined {
    if (this.hasTabBefore && instance === this.openingConversationIdSignal() && !this.isHistoryLoaded(instance))
      return this.historyReadAsync(instance);
    return undefined;
  }

  public async historyReadAsync(conversationId: string): Promise<void> {
    await Promise.resolve();
    const window = this.windowOf(conversationId);
    if (!Object.isNull(window) && !Object.isNull(window.loading))
      await window.loading.catch(() => false);
  }

  public onConversationDeleted(watcher: (conversationId: string) => void): () => void {
    this.deletionWatchers.add(watcher);
    return () => void this.deletionWatchers.delete(watcher);
  }

  public onReplyEnded(watcher: (message: Message) => void): () => void {
    this.replyEndWatchers.add(watcher);
    return () => void this.replyEndWatchers.delete(watcher);
  }

  public onKindsChanged(watcher: () => void): () => void {
    this.kindWatchers.add(watcher);
    return () => void this.kindWatchers.delete(watcher);
  }

  public onShownConversationChanged(watcher: (conversationId: string | null) => void): () => void {
    this.shownWatchers.add(watcher);
    return () => void this.shownWatchers.delete(watcher);
  }

  public onViewedChanged(watcher: () => void): () => void {
    this.viewWatchers.add(watcher);
    return () => void this.viewWatchers.delete(watcher);
  }

  public viewedConversations(): readonly string[] {
    return [...new Set(this.viewed)];
  }

  public viewConversation(conversationId: string): () => void {
    this.viewed.push(conversationId);
    this.announceViewed();
    return () => {
      this.viewed.splice(this.viewed.indexOf(conversationId), 1);
      this.announceViewed();
    };
  }

  public showConversation(conversationId: string): () => void {
    const window = this.holdWindow(conversationId);
    if (this.hasConversation(conversationId))
      void this.loadChat(conversationId, async () => {
        await this.waitLoaded(window);
      });
    let isHeld = true;
    return () => {
      if (isHeld)
        this.releaseWindow(window);
      isHeld = false;
    };
  }

  public messageControlsOf(conversationId: string, messageId: string): MessageControlState | null {
    this.windowOf(conversationId)?.index();
    return this.messageIndexes.get(conversationId)?.find(messageId)?.controls ?? null;
  }

  public sourceChoicesOf(conversationId: string): SourceChoices {
    const known = this.sourceChoices.get(conversationId);
    if (!Object.isUndefined(known))
      return known;
    const choices = new SourceChoices();
    this.sourceChoices.set(conversationId, choices);
    return choices;
  }

  public rememberMessageControls(messageId: string, controls: MessageControlState, conversationId: string | null = this.selectedConversationId()): void {
    if (Object.isNull(conversationId))
      return;
    const entry = this.messageIndexes.get(conversationId)?.find(messageId) ?? null;
    if (!Object.isNull(entry)) {
      entry.controls = controls.hasChanges ? controls : null;
      return;
    }
    const message = this.windowOf(conversationId)?.history()?.find(messageId) ?? null;
    if (!Object.isNull(message) && controls.hasChanges)
      this.indexFor(conversationId).keep(message, controls);
  }

  public async showMessage(hit: ChatSearchHit, text: string | null = null): Promise<void> {
    if (Object.isNull(hit.messageId) || Object.isNull(hit.sequence)) {
      await this.selectConversation(hit.chatId);
      return;
    }
    const focus = new MessageFocus(hit.chatId, hit.messageId, hit.sequence, false, null, text);
    await this.openAtMessageAsync(hit.chatId, () => this.showFoundAsync(focus));
  }

  public async showKeptAsync(focus: MessageFocus): Promise<void> {
    await this.openAtMessageAsync(focus.conversationId, async () => {
      if (focus.conversationId === this.selectedConversationId())
        await this.focusFoundAsync(this.messageShowTicket, focus);
    });
  }

  public async showWhenReadAsync(conversationId: string, reading: Promise<MessageFocus | null>): Promise<void> {
    const selecting = this.selectForMessage(conversationId);
    const ticket = this.messageShowTicket;
    const [focus] = await Promise.all([reading, selecting]);
    if (Object.isNull(focus) || ticket !== this.messageShowTicket || conversationId !== this.selectedConversationId())
      return;
    if (focus.sequence < this.messageShowCut)
      this.focusMessage(focus);
    else
      await this.focusFoundAsync(ticket, focus);
  }

  public selectForMessage(conversationId: string): Promise<void> {
    return this.openAtMessageAsync(conversationId, () => Promise.resolve());
  }

  public opensAtMessage(conversationId: string): boolean {
    return this.messageOpenConversationId === conversationId || this.focus()?.conversationId === conversationId;
  }

  public rememberPosition(conversationId: string, position: ReadingPosition | null): void {
    const wasAtEnd = this.positions.get(conversationId)?.isFollowing ?? true;
    if (Object.isNull(position))
      this.positions.delete(conversationId);
    else
      this.positions.set(conversationId, position);
    if (!wasAtEnd || !(position?.isFollowing ?? true))
      this.unsavedPositions.add(conversationId);
  }

  public forgetPosition(conversationId: string): void {
    this.positions.delete(conversationId);
    this.unsavedPositions.add(conversationId);
    this.messageIndexes.delete(conversationId);
    this.sourceChoices.delete(conversationId);
  }

  public async savePositions(): Promise<void> {
    while (!Object.isNull(this.savingPositions))
      await this.savingPositions;
    if (this.unsavedPositions.size === 0 && this.droppedPositions.size === 0)
      return;
    const saving = this.writePositions();
    this.savingPositions = saving;
    try {
      await saving;
    }
    finally {
      this.savingPositions = null;
    }
  }

  public consumePosition(conversationId: string | null = this.selectedConversationId()): void {
    this.windowOf(conversationId)?.pendingPosition.set(null);
  }

  public reportFailure(action: ChatAction, target: string, text: string, conversationId: string | null): void {
    this.actionFailed(action, target, conversationId)(text);
  }

  public reportNotice(action: ChatAction, target: string, text: string, conversationId: string | null): void {
    this.actionFailed(action, target, conversationId, NotificationSeverity.Info)(text);
  }

  public hasFailedLoads(): boolean {
    return this.retries.size > 0;
  }

  public async reload(): Promise<void> {
    await Promise.all([...this.retries.values()].map(t => t()));
  }

  public async reloadIn(windowId: string | null, noticeKey: string | null = null): Promise<void> {
    if (Object.isNull(windowId) || windowId === this.windowId) {
      await this.reload();
      return;
    }
    try {
      await this.request(MethodName.WindowReload, new WindowIdParams(windowId).toJson());
    }
    catch (error) {
      if (Object.isNull(noticeKey) || !ChatStoreService.isRefusalOver(error, ErrorCode.NotFound, windowId))
        throw error;
      this.notices.post(Resources.loadFailedNotice, noticeKey, Resources.windowClosedTitle, Resources.windowClosedText, null);
    }
  }

  public async openProject(rootPath: string, report: (message: string) => void = this.actionFailed(ChatAction.OpenProject, rootPath)): Promise<Project | null> {
    let opened: Project | null = null;
    const ticket = ++this.openTicket;
    await this.perform(async () => {
      const project = Project.fromJson(await this.request(MethodName.ProjectOpen, new ProjectOpenParams(rootPath).toJson()));
      this.projectsSignal.update(t => ChatStoreService.upsert(t, project));
      await this.loadConversations(project.id);
      if (ticket > this.shownOpenTicket) {
        this.shownOpenTicket = ticket;
        await this.showProject(project.id);
      }
      opened = project;
    }, report);
    return opened;
  }

  public async selectProject(projectId: string): Promise<void> {
    this.shownOpenTicket = this.openTicket;
    if (projectId === this.selectedProjectId())
      return;
    await this.perform(() => this.showProject(projectId), this.actionFailed(ChatAction.ShowProject, projectId));
  }

  public async forgetProject(projectId: string): Promise<void> {
    await this.perform(async () => {
      await this.request(MethodName.ProjectForget, new ProjectIdParams(projectId).toJson());
      this.projectsSignal.update(t => t.filter(u => u.id !== projectId));
      this.conversationsByProjectSignal.update(t => {
        const next = new Map(t);
        next.delete(projectId);
        return next;
      });
      if (this.selectedProjectId() === projectId) {
        this.selectedProjectIdSignal.set(null);
        this.deselectConversation();
      }
    }, this.actionFailed(ChatAction.ForgetProject, projectId));
  }

  public async createConversation(title: string | null, projectId: string | null = this.selectedProjectId(),
    teammateId: string | null = null, report: (message: string) => void = this.actionFailed(ChatAction.StartChat, projectId ?? String.empty)): Promise<Chat | null> {
    this.shownOpenTicket = this.openTicket;
    let created: Chat | null = null;
    await this.perform(async () => {
      const params = new ChatCreateParams(projectId, title, teammateId);
      const conversation = Chat.fromJson(await this.request(MethodName.ChatCreate, params.toJson()));
      this.storeConversation(conversation);
      this.selectedProjectIdSignal.set(projectId);
      await this.loadMessages(conversation.id);
      if (!Object.isNull(teammateId))
        await this.loadMembers(conversation.id);
      created = conversation;
    }, report);
    return created;
  }

  public teammate(id: string | null): Teammate | null {
    return this.teammates().find(t => t.id === id) ?? null;
  }

  public teammateIn(conversationId: string | null, id: string | null): Teammate | null {
    const own = this.teammate(id);
    const chosen = this.membersOf(conversationId).find(t => t.teammateId === id)?.settings ?? null;
    if (Object.isNull(own) || Object.isNull(chosen) || !own.isOnAnotherProvider(chosen))
      return own;
    const known = this.movedTeammates.get(chosen);
    if (known?.own === own)
      return known.there;
    const there = own.inChat(chosen);
    this.movedTeammates.set(chosen, new MovedTeammate(own, there));
    return there;
  }

  public answererOf(conversationId: string): Teammate | null {
    const chat = this.conversation(conversationId);
    const owner = chat?.organizationChat?.teammateId ?? null;
    if (!Object.isNull(owner))
      return this.teammateIn(conversationId, owner);
    const id = chat?.responder?.teammateId ?? null;
    return this.areMembersLoaded(conversationId) && !this.membersOf(conversationId).some(t => t.teammateId === id) ? null : this.teammateIn(conversationId, id);
  }

  public isGoingOn(conversationId: string): boolean {
    return this.goingOnSignal().has(conversationId) || (this.canGoOn(conversationId) && !this.unansweredSignal().has(conversationId));
  }

  public canGoOn(conversationId: string): boolean {
    return this.teammatesSignal().length > 0 && !Object.isNull(this.conversation(conversationId)?.inheritance ?? null);
  }

  public goOn(conversationId: string): Promise<void> {
    const running = this.goingOnSignal().get(conversationId);
    if (!Object.isUndefined(running))
      return running;
    const search = this.findHeir(conversationId).finally(() => this.goingOnSignal.update(t => new Map([...t].filter(([u]) => u !== conversationId))));
    this.goingOnSignal.update(t => new Map(t).set(conversationId, search));
    return search;
  }

  private async findHeir(conversationId: string): Promise<void> {
    await this.attempt(async () => {
      const chat = Chat.fromJson(await this.request(MethodName.ChatGoOn, new ChatIdParams(conversationId).toJson()));
      if (!Object.isNull(chat.inheritance) && Object.isNull(chat.inheritance.heirId))
        return;
      await this.loadMembers(conversationId);
      this.storeConversation(chat);
    }, this.actionFailed(ChatAction.SetResponder, conversationId, conversationId));
    if (this.canGoOn(conversationId))
      this.unansweredSignal.update(t => new Set(t).add(conversationId));
  }

  public async chooseResponder(conversationId: string, teammateId: string, report?: (message: string) => void): Promise<boolean> {
    if (!this.membersOf(conversationId).some(t => t.teammateId === teammateId) && !await this.addMember(conversationId, teammateId, report))
      return false;
    await this.setResponder(conversationId, new ChatResponder(teammateId));
    return true;
  }

  public planUsagesOf(kind: string, providerId: string | null): readonly PlanUsage[] {
    const pools = this.limitPoolsOf(kind).map(t => t.id);
    return this.planUsagesSignal().filter(t => t.kind === kind && t.providerId === providerId)
      .toSorted((a, b) => pools.indexOf(String(a.pool)) - pools.indexOf(String(b.pool)));
  }

  public limitPoolOf(kind: string, model: string | null): string | null {
    return this.kinds().find(t => t.id === kind)?.limitPoolOf(model) ?? null;
  }

  public planUsageOf(kind: string, providerId: string | null, model: string | null): PlanUsage | null {
    const pool = this.limitPoolOf(kind, model);
    return this.planUsagesSignal().find(t => t.kind === kind && t.providerId === providerId && t.pool === pool) ?? null;
  }

  public planUsageOfProvider(providerId: string, model: string | null): PlanUsage | null {
    const any = this.planUsagesSignal().find(t => t.providerId === providerId);
    return Object.isUndefined(any) ? null : this.planUsageOf(any.kind, providerId, model);
  }

  public limitPoolNameOf(kind: string, pool: string | null): string | null {
    return this.limitPoolsOf(kind).find(t => t.id === pool)?.displayName ?? null;
  }

  public poolNameOfModel(kind: string, model: string | null): string | null {
    return this.limitPoolNameOf(kind, this.kinds().find(t => t.id === kind)?.limitPoolOf(model) ?? null);
  }

  public poolNameOf(usage: PlanUsage | null): string | null {
    return Object.isNull(usage) ? null : this.limitPoolNameOf(usage.kind, usage.pool);
  }

  private limitPoolsOf(kind: string): readonly LimitPool[] {
    return this.kinds().find(t => t.id === kind)?.limitPools ?? [];
  }

  public contextOf(conversationId: string, teammateId: string | null): ChatContext | null {
    const context = this.chatContextsSignal().find(t => t.conversationId === conversationId && t.teammateId === teammateId) ?? null;
    const reset = this.sessionResetOf(conversationId, teammateId);
    if (!Object.isNull(context) && !Object.isNull(reset) && (Object.isNull(context.startedAt) || context.startedAt < reset.createdAt))
      return null;
    if (Object.isNull(teammateId) || Object.isNull(context))
      return context;
    const called = this.teammateIn(conversationId, teammateId);
    const teammate = Object.isNull(called) ? null : this.following(called);
    return context.providerId === teammate?.providerId || teammate?.sustain === true && teammate.takeOvers.some(t => t.providerId === context.providerId)
      ? context : null;
  }

  public sessionProviderOf(conversationId: string, teammateId: string): string | null {
    const reset = this.sessionResetOf(conversationId, teammateId);
    const latest = this.replySessionsSignal().filter(t => t.chatId === conversationId && t.teammateId === teammateId)
      .toSorted((a, b) => b.sequence - a.sequence).at(0);
    if (!Object.isUndefined(latest) && (Object.isNull(reset) || latest.sequence > reset.sequence))
      return latest.providerId;
    return Object.isNull(reset) ? this.membersOf(conversationId).find(t => t.teammateId === teammateId)?.sessionProviderId ?? null : null;
  }

  public chatSpeedOf(conversationId: string, teammateId: string | null): ChatSpeed | null {
    return this.chatSpeedsSignal().find(t => t.conversationId === conversationId && t.teammateId === teammateId) ?? null;
  }

  public hasAsked(reply: Message): boolean {
    return this.asked.of(reply.id);
  }

  public steersOf(replyId: string): readonly Message[] {
    return this.steers.of(replyId);
  }

  public steeredIntoOf(messageId: string): string | null {
    const steer = this.steersSignal().find(t => t.id === messageId);
    return Object.isUndefined(steer) ? null : FormatterService.steeredIntoOf(steer);
  }

  public chatThreadOf(conversationId: string, teammateId: string, kind: string, providerId: string): ChatThread | null {
    const thread = this.chatThreadsSignal()
      .find(t => t.conversationId === conversationId && t.teammateId === teammateId && t.kind === kind && t.providerId === providerId) ?? null;
    const reset = this.sessionResetOf(conversationId, teammateId);
    return Object.isNull(thread) || Object.isNull(reset) || thread.sequence > reset.sequence ? thread : null;
  }

  public isSessionSuperseded(message: Message): boolean {
    const reset = this.sessionResetOf(message.chatId, message.teammateId);
    return (!Object.isNull(reset) && reset.sequence > message.sequence)
      || this.lastRepliesSignal().some(t => t.chatId === message.chatId && t.teammateId === message.teammateId && t.sequence > message.sequence);
  }

  private sessionResetOf(conversationId: string, teammateId: string | null): SessionResetNote | null {
    return this.sessionResetsSignal().find(t => t.chatId === conversationId && t.teammateId === teammateId) ?? null;
  }

  public followedThreadOf(conversationId: string, teammateId: string | null, kind: string | null, providerId: string | null, model: string | null,
    effort: string | null): ChatThread | null {
    return Object.isNull(teammateId) || Object.isNull(kind) || Object.isNull(providerId) || this.kinds().find(t => t.id === kind)?.followsOwnConfig !== true || !Object.isNull(model) || !Object.isNull(effort) ? null
      : this.chatThreadOf(conversationId, teammateId, kind, providerId);
  }

  public async readPlanUsage(kind: string, providerId: string | null): Promise<void> {
    const key = ChatStoreService.planReadKey(kind, providerId);
    if (this.planReads.has(key))
      return;
    this.planReads.add(key);
    try {
      const read = await this.request(MethodName.PlanUsageRead, new PlanUsageParams(kind, providerId).toJson());
      if (Object.isNull(read))
        this.planReads.delete(key);
      else
        this.upsertPlanUsage(PlanUsage.fromJson(read));
    }
    catch (error) {
      this.planReads.delete(key);
      ChatStoreService.rethrowUnlessRead(error);
    }
  }

  private async readProviderPlan(provider: Provider, isAgain: boolean): Promise<void> {
    if (isAgain)
      this.planReads.delete(ChatStoreService.planReadKey(provider.kind, provider.id));
    await this.readPlanUsage(provider.kind, provider.id);
  }

  public async useUsageReset(kind: string, providerId: string, resetId: string | null, now: () => number,
    report: (note: ResetNote) => void): Promise<void> {
    await this.attempt(async () => {
      const answer = await this.request(MethodName.UsageResetUse, new UsageResetParams(kind, providerId, resetId).toJson());
      const isLeft = this.planUsagesOf(kind, providerId).some(t => !Object.isNull(t.resets?.leftAt(now()) ?? null));
      const said = answer === UsageResetAnswer.NoneLeft && isLeft ? Resources.resetGoneText : Resources.usageResetAnswers.get(String(answer));
      report(Object.isUndefined(said) ? new ResetNote(Resources.resetFailedText, String(answer)) : new ResetNote(said));
    }, t => report(new ResetNote(Resources.resetFailedText, t)));
  }

  public membersOf(conversationId: string | null): readonly ChatMember[] {
    const members = this.membersSignal().filter(t => t.chatId === conversationId);
    const asked = Object.isNull(conversationId) ? undefined : this.askedHeirs().get(conversationId);
    return Object.isUndefined(asked) ? members : members.map(t => t.teammateId === asked.heirId ? t.withSettings(this.inheritedSettingsOf(t, asked)) : t);
  }

  private inheritedSettingsOf(member: ChatMember, asked: ChatInheritance): ChatMemberSettings {
    const known = this.inheritedSettings.get(asked);
    if (!Object.isUndefined(known))
      return known;
    const heir = this.teammate(member.teammateId);
    const model = asked.requested?.model ?? null;
    const effort = asked.requested?.effort ?? null;
    const speed = asked.requested?.speed ?? null;
    const isElsewhere = asked.providerId !== heir?.providerId;
    const keepsDefaults = !isElsewhere && !Object.isNull(model);
    const settings = new ChatMemberSettings(model, effort, speed, isElsewhere ? asked.providerId : null,
      keepsDefaults && Object.isNull(effort) && !Object.isNullOrUndefined(heir?.effort),
      keepsDefaults && Object.isNull(speed) && !Object.isNullOrUndefined(heir?.speed));
    this.inheritedSettings.set(asked, settings);
    return settings;
  }

  public areMembersLoaded(conversationId: string | null): boolean {
    return !Object.isNull(conversationId) && this.membersLoadedSignal().has(conversationId);
  }

  public areMembersKnown(conversationId: string): boolean {
    return this.membersKnownSignal().has(conversationId);
  }

  public membersReadsOf(conversationId: string): MembersReads {
    return this.membersReadsSignal().get(conversationId) ?? MembersReads.none;
  }

  public reportHeldBack(conversationId: string, reason: string): void {
    if (this.deletedSignal().has(conversationId))
      return;
    this.notices.post(Resources.messageNotSentNotice, conversationId, Resources.messageNotSentTitle, reason,
      ChatStoreService.openChatOf(this.hasConversation(conversationId) ? conversationId : null), []);
    this.unsent.set(conversationId, new UnsentMessage(null, null, true));
  }

  public dismissHeldBack(conversationId: string): void {
    if (this.unsent.get(conversationId)?.isHeldBack === true)
      this.dismissUnsent(t => t === conversationId);
  }

  public keepMembers(conversationId: string): () => void {
    this.keptMembers.push(conversationId);
    return () => void this.keptMembers.splice(this.keptMembers.indexOf(conversationId), 1);
  }

  public holdsMembers(conversationId: string): boolean {
    return conversationId === this.requestedConversationId || conversationId === this.setAsideConversationIdSignal();
  }

  public approvalsOf(messageId: string): readonly Approval[] {
    return this.approvals.of(messageId);
  }

  public pendingApprovalsOf(messageId: string): readonly Approval[] {
    return this.approvalsOf(messageId).filter(t => t.status === ApprovalStatus.Pending);
  }

  public pendingApprovalsIn(conversationId: string): readonly Approval[] {
    const chats = this.replyChatsSignal();
    return this.pendingApprovals().filter(t => chats.get(t.messageId) === conversationId).toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  public chatOfReply(messageId: string): Chat | null {
    const chatId = this.replyChatsSignal().get(messageId);
    return Object.isUndefined(chatId) ? null : this.conversation(chatId);
  }

  public waitingChatOf(teammateId: string): string | null {
    const [chats, teammates] = [this.replyChatsSignal(), this.replyTeammatesSignal()];
    const waiting = this.waitingReplies();
    const own = [...waiting, ...this.pendingApprovals().map(t => t.messageId)].filter(t => teammates.get(t) === teammateId).map(t => chats.get(t)).find(t => Object.isString(t));
    const ids = new Set(waiting.map(t => chats.get(t)));
    return own ?? [...this.conversationsByProjectSignal().values()].flat().find(t => t.organizationChat?.teammateId === teammateId && ids.has(t.id))?.id ?? null;
  }

  public answerOf(approvalId: string): ApprovalAnswer | null {
    return this.answersSignal().get(approvalId) ?? null;
  }

  public isAnsweredHere(approvalId: string): boolean {
    return this.answeredHere.has(approvalId);
  }

  public isAnswerRefused(approvalId: string): boolean {
    return this.refusedAnswersSignal().has(approvalId);
  }

  public async readReplyApprovals(conversationId: string, messageId: string): Promise<void> {
    if (this.readReplies.has(messageId))
      return;
    this.readReplies.add(messageId);
    const isRead = await this.attempt(() => this.listReplyApprovals(conversationId, messageId),
      this.actionFailed(ChatAction.ShowRequests, messageId, conversationId));
    if (!isRead)
      this.readReplies.delete(messageId);
  }

  public loadedCatalogOf(message: Message): ModelCatalog | undefined {
    const provenance = message.provenance;
    return Object.isNull(provenance) ? undefined : this.modelCatalogs.loadedOf(provenance.observed.kind ?? provenance.requested.kind, provenance.providerId);
  }

  public isReplyAuthorUnavailable(teammateId: string | null, conversationId: string): boolean {
    return !Object.isNull(teammateId) && this.isTeammateUnavailable(teammateId, conversationId);
  }

  public isTeammateUnavailable(id: string, conversationId: string | null = null): boolean {
    return !Object.isNull(this.teammateStopReason(id, conversationId));
  }

  public teammateStopReason(id: string, conversationId: string | null = null): TeammateStopReason | null {
    const teammate = this.teammateIn(conversationId, id);
    return Object.isNull(teammate) ? TeammateStopReason.ProviderDeleted : this.stopReasonOf(teammate, conversationId);
  }

  public stopReasonOf(teammate: Teammate, conversationId: string | null = null): TeammateStopReason | null {
    const reason = this.providerStopReason(teammate.providerId);
    const isPassedOver = reason === TeammateStopReason.ProviderTurnedOff || reason === TeammateStopReason.SignedOut;
    const following = this.following(teammate);
    const goesOn = isPassedOver && this.takeOversOf(following, conversationId).some(t => !following.passesOver(t)
      && this.planUsageOfProvider(t.providerId, t.model)?.usedUp !== true);
    return goesOn ? null : reason;
  }

  public takeOversOf(teammate: Teammate, conversationId: string | null): readonly TeammateFallback[] {
    const unfit = this.membersOf(conversationId).find(t => t.teammateId === teammate.id)?.unfitProviderIds ?? [];
    return teammate.sustain ? teammate.takeOvers.filter(t => Object.isNull(this.providerStopReason(t.providerId)) && !unfit.includes(t.providerId)) : [];
  }

  public providerStopReason(providerId: string | null): TeammateStopReason | null {
    const provider = this.providers().find(t => t.id === providerId);
    if (Object.isUndefined(provider))
      return TeammateStopReason.ProviderDeleted;
    if (this.isRetiredKind(provider.kind))
      return TeammateStopReason.KindMissing;
    if (!provider.enabled)
      return TeammateStopReason.ProviderTurnedOff;
    return provider.authStatus === AuthStatus.LoggedOut ? TeammateStopReason.SignedOut : null;
  }

  public providerOf(teammate: Teammate): Provider {
    const provider = this.providers().find(t => t.id === teammate.providerId);
    if (Object.isUndefined(provider))
      throw new TeammateProviderMissingException(teammate.id, teammate.providerId);
    return provider;
  }

  public isTeammateProviderDisabled(teammate: Teammate, conversationId: string | null = null): boolean {
    return this.stopReasonOf(teammate, conversationId) === TeammateStopReason.ProviderTurnedOff;
  }

  public disabledMarkedName(teammate: Teammate, conversationId: string | null = null): string {
    return this.isTeammateProviderDisabled(teammate, conversationId) ? Resources.formatProviderDisabled(teammate.name) : teammate.name;
  }

  public listedName(teammate: Teammate): string {
    if (this.isTeammateProviderDisabled(teammate))
      return Resources.formatProviderDisabled(teammate.name);
    return this.isTeammateUnavailable(teammate.id) ? Resources.formatUnavailable(teammate.name) : teammate.name;
  }

  public hasKind(kind: string): boolean {
    return this.kindsSignal().some(t => t.id === kind);
  }

  public isRetiredKind(kind: string): boolean {
    return this.kindsLoadedSignal() && !this.hasKind(kind);
  }

  public async saveTeammate(params: TeammateCreateParams | TeammateUpdateParams, report?: (message: string, takenName: string | null, sustain: boolean, handOffs: boolean) => void): Promise<boolean> {
    const name = params instanceof TeammateUpdateParams ? params.name ?? this.teammate(params.teammateId)?.name ?? params.teammateId : params.name;
    return this.perform(async () => {
      const method = params instanceof TeammateUpdateParams ? MethodName.TeammateUpdate : MethodName.TeammateCreate;
      const teammate = Teammate.fromJson(await this.request(method, params.toJson()));
      if (this.teammate(teammate.id)?.providerId !== teammate.providerId)
        this.chatContextsSignal.update(t => t.filter(u =>
          u.teammateId !== teammate.id || this.teammateIn(u.conversationId, teammate.id) !== this.teammate(teammate.id)));
      this.setTeammates(ChatStoreService.upsert(this.teammatesSignal(), teammate));
      if (teammate.sustain && teammate.takeOvers.length > 0)
        for (const chatId of new Set(this.membersSignal().filter(t => t.teammateId === teammate.id).map(t => t.chatId)))
          this.readMembersAgain(chatId);
    }, (t, error) => (report ?? this.actionFailed(ChatAction.SaveTeammate, name))(Resources.formatTeammateError(name, t),
      Object.isUndefined(params.name) ? null : ChatStoreService.takenNameOf(error, params.name), ChatStoreService.refusesSustain(error),
      ChatStoreService.refusesHandOffs(error)));
  }

  public editTeammate(id: string, providerId: string, settings: (teammate: Teammate) => TeammateModelSettings): Promise<boolean> {
    return this.chainTeammateSave(id, t => {
      if (Object.isNull(t))
        return null;
      const chosen = settings(t);
      const model = { model: chosen.model, effort: chosen.effort, speed: chosen.speed };
      return TeammateUpdateParams.changing(t, Object.isNull(chosen.providerId) ? model : { ...model, providerId: chosen.providerId }, providerId);
    });
  }

  public updateTeammate(teammateId: string, params: TeammateUpdateParams | null, report?: (message: string, takenName: string | null, sustain: boolean, handOffs: boolean) => void): Promise<boolean> {
    return Object.isNull(params) ? Promise.resolve(true) : this.chainTeammateSave(teammateId, () => params, report);
  }

  public async createTeammate(params: TeammateCreateParams,
    report: (message: string, takenName: string | null, sustain: boolean, handOffs: boolean) => void = this.actionFailed(ChatAction.SaveTeammate, params.name)): Promise<Teammate | null> {
    let created: Teammate | null = null;
    await this.perform(async () => {
      const teammate = Teammate.fromJson(await this.request(MethodName.TeammateCreate, params.toJson()));
      this.setTeammates(ChatStoreService.upsert(this.teammatesSignal(), teammate));
      created = teammate;
    }, (t, error) => report(Resources.formatTeammateError(params.name, t), ChatStoreService.takenNameOf(error, params.name), ChatStoreService.refusesSustain(error),
      ChatStoreService.refusesHandOffs(error)));
    return created;
  }

  public async deleteTeammate(teammate: Teammate, report: (message: string) => void = this.actionFailed(ChatAction.DeleteTeammate, teammate.id)): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.TeammateDelete, new TeammateIdParams(teammate.id).toJson());
      this.teammatesSignal.update(t => t.filter(u => u.id !== teammate.id));
      this.membersSignal.update(t => t.filter(u => u.teammateId !== teammate.id));
    }, t => report(Resources.formatTeammateError(teammate.name, t)));
  }

  public async touchConversation(conversationId: string,
    report: (message: string) => void = this.actionFailed(ChatAction.StartChat, conversationId)): Promise<Chat | null> {
    let touched: Chat | null = null;
    await this.attempt(async () => {
      const conversation = Chat.fromJson(await this.request(MethodName.ChatTouch, new ChatIdParams(conversationId).toJson()));
      this.storeConversation(conversation);
      touched = conversation;
    }, report);
    return touched;
  }

  public async listEmptyConversations(projectId: string | null,
    report: (message: string) => void = this.actionFailed(ChatAction.StartChat, projectId ?? String.empty)): Promise<readonly string[] | null> {
    let ids: readonly string[] | null = null;
    await this.attempt(async () => {
      const listed = await this.request(MethodName.ChatListEmpty, new ChatListParams(projectId).toJson());
      ids = ChatStoreService.readArray(listed, Chat.fromJson).map(t => t.id);
    }, report);
    return ids;
  }

  public async listMembers(conversationId: string,
    report: (message: string) => void = this.actionFailed(ChatAction.StartChat, conversationId)): Promise<readonly ChatMember[] | null> {
    let members: readonly ChatMember[] | null = null;
    await this.attempt(async () => {
      const listed = await this.request(MethodName.ChatListMembers, new ChatIdParams(conversationId).toJson());
      members = ChatStoreService.readArray(listed, ChatMember.fromJson).filter(t => t.chatId === conversationId);
    }, report);
    return members;
  }

  public async addMember(conversationId: string, teammateId: string,
    report: (message: string) => void = this.actionFailed(ChatAction.AddMember, Resources.formatNoticeKey(conversationId, teammateId), conversationId)): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.ChatAddMember, new ChatMemberParams(conversationId, teammateId).toJson());
      await this.loadMembers(conversationId);
    }, report);
  }

  public async setMemberMode(conversationId: string, teammateId: string, mode: string | null): Promise<boolean> {
    this.choosingModeSignal.update(t => [...t, conversationId]);
    try {
      return await this.saveMemberMode(conversationId, teammateId, mode);
    }
    finally {
      this.choosingModeSignal.update(t => t.toSpliced(t.indexOf(conversationId), 1));
    }
  }

  private saveMemberMode(conversationId: string, teammateId: string, mode: string | null): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.ChatSetMemberMode, new ChatMemberModeParams(conversationId, teammateId, mode).toJson());
      await this.loadMembers(conversationId);
      if (this.conversation(conversationId)?.asksModeOf(teammateId) === true)
        await this.goOn(conversationId);
    }, this.actionFailed(ChatAction.SetMemberMode, Resources.formatNoticeKey(conversationId, teammateId), conversationId));
  }

  public async setMemberSettings(conversationId: string, teammateId: string, settings: ChatMemberSettings | null): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.ChatSetMemberSettings, new ChatMemberSettingsParams(conversationId, teammateId, settings).toJson());
      await this.loadMembers(conversationId);
    }, this.actionFailed(ChatAction.SetMemberSettings, Resources.formatNoticeKey(conversationId, teammateId), conversationId));
  }

  public chooseInChat(conversationId: string, teammateId: string, chosen: ChatMemberSettings, keepsOwn: boolean = false): Promise<boolean> {
    return this.chainMemberSave(conversationId, teammateId, async (own, held) => {
      const there = own.inChat(held);
      const isMoved = there.providerId !== (chosen.providerId ?? own.providerId);
      const placed = isMoved
        ? ChatStoreService.movedSettings(chosen, there.providerId, await this.modelCatalogs.load(this.providerOf(there).kind, there.providerId))
        : chosen;
      const isOwn = !keepsOwn && !own.isOnAnotherProvider(placed) && own.model === placed.model && own.effort === placed.effort && own.speed === placed.speed;
      const settings = isOwn ? null : placed;
      return JSON.stringify(settings) === JSON.stringify(held) || await this.setMemberSettings(conversationId, teammateId, settings);
    });
  }

  public isWorkingElsewhere(conversationId: string, teammate: Teammate, held: ChatMemberSettings | null): boolean {
    const place = this.placeIn(conversationId, teammate.id);
    if (teammate.isOnAnotherProvider(held))
      return teammate.sustain && !Object.isNull(place) && place.providerId !== teammate.inChat(held).providerId;
    const following = this.following(teammate);
    if (!following.sustain)
      return false;
    const here = place ?? following.worksOn;
    const providerId = Object.isNull(here) ? this.sessionProviderOf(conversationId, teammate.id) : here.providerId;
    return !Object.isNull(providerId) && providerId !== teammate.providerId;
  }

  public async moveMember(conversationId: string, teammateId: string, choice: ProviderChoice): Promise<boolean> {
    const key = Resources.formatNoticeKey(conversationId, teammateId);
    this.memberMovesSignal.update(t => new Map(t).set(key, choice));
    try {
      const catalog = await this.modelCatalogs.load(choice.kind, choice.providerId);
      return await this.chainMemberSave(conversationId, teammateId, async (own, held) => {
        if (this.memberMovesSignal().get(key) !== choice)
          return false;
        if (own.inChat(held).providerId === choice.providerId)
          return !this.isWorkingElsewhere(conversationId, own, held) || await this.bringBack(conversationId, own, held);
        const settings = own.providerId === choice.providerId ? null : ChatStoreService.movedSettings(own.settingsWith(held), choice.providerId, catalog);
        return await this.saveMoved(conversationId, teammateId, settings);
      });
    }
    finally {
      if (this.memberMovesSignal().get(key) === choice)
        this.memberMovesSignal.update(t => ChatStoreService.without(t, key));
    }
  }

  private bringBack(conversationId: string, own: Teammate, held: ChatMemberSettings | null): Promise<boolean> {
    const { providerId, model, effort } = own.inChat(held);
    return Object.isNull(this.placeIn(conversationId, own.id)) && this.following(own) === own
      ? this.updateTeammate(own.id, TeammateUpdateParams.of(own.id, { providerId: own.providerId }, own.providerId))
      : this.moveToAccount([own.id], new TeammateFallback(providerId, model, effort), conversationId);
  }

  private placeIn(conversationId: string, teammateId: string): TeammateFallback | null {
    return this.membersOf(conversationId).find(t => t.teammateId === teammateId)?.worksOn ?? null;
  }

  public async readChatMembers(conversationId: string): Promise<readonly ChatMember[]> {
    try {
      return ChatStoreService.readArray(await this.request(MethodName.ChatListMembers, new ChatIdParams(conversationId).toJson()), ChatMember.fromJson);
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRead(error);
      return [];
    }
  }

  public moveToAccount(teammateIds: readonly string[], entry: TeammateFallback, conversationId: string | null): Promise<boolean> {
    const target = Resources.formatNoticeKey(conversationId ?? String.empty, teammateIds.join());
    const report = this.actionFailed(ChatAction.MoveToAccount, target, conversationId);
    return this.perform(async () => {
      const params = new TeammateMoveToParams(teammateIds, conversationId, entry.providerId, entry.model);
      const results = ChatStoreService.readArray(await this.request(MethodName.TeammateMoveTo, params.toJson()), TeammateMoveResult.fromJson);
      const refused = results.filter(t => !Object.isNull(t.reason)).map(t => t.message);
      if (refused.length > 0)
        report(refused.join(Resources.lineBreak));
    }, report, conversationId);
  }

  public makeDefault(conversationId: string, teammateId: string): Promise<boolean> {
    return this.chainMemberSave(conversationId, teammateId, async (own, held) => {
      if (Object.isNull(held))
        return true;
      const settings = own.settingsWith(held);
      const providerId = own.isOnAnotherProvider(held) ? settings.providerId : null;
      return await this.editTeammate(teammateId, own.providerId, () => new TeammateModelSettings(settings.model, settings.effort, settings.speed, providerId))
        && await this.setMemberSettings(conversationId, teammateId, null);
    });
  }

  public useOwnSettings(conversationId: string, teammateId: string): Promise<boolean> {
    return this.chainMemberSave(conversationId, teammateId, async (own, held) => Object.isNull(held)
      || await (own.isOnAnotherProvider(held) ? this.saveMoved(conversationId, teammateId, null) : this.setMemberSettings(conversationId, teammateId, null)));
  }

  public async setPlanFirst(conversationId: string, planFirst: boolean): Promise<boolean> {
    return this.perform(async () => {
      const params = new ChatPlanFirstParams(conversationId, planFirst);
      this.storeConversation(Chat.fromJson(await this.request(MethodName.ChatSetPlanFirst, params.toJson())));
    }, this.actionFailed(ChatAction.SetPlanFirst, conversationId, conversationId));
  }

  public async resetSession(conversationId: string, teammateId: string | null, nativeSessionId: string | null = null): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.ChatSessionReset, new ChatSessionResetParams(conversationId, teammateId, null, nativeSessionId).toJson());
    }, this.actionFailed(ChatAction.ResetSession,
      Object.isNull(teammateId) ? conversationId : Resources.formatNoticeKey(conversationId, teammateId), conversationId));
  }

  public async removeMember(conversationId: string, teammateId: string): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.ChatRemoveMember, new ChatMemberParams(conversationId, teammateId).toJson());
      await this.loadMembers(conversationId);
    }, this.actionFailed(ChatAction.RemoveMember, Resources.formatNoticeKey(conversationId, teammateId), conversationId));
  }

  public activateConversation(conversationId: string): Promise<void> {
    return conversationId === this.setAsideConversationIdSignal() ? Promise.resolve() : this.selectConversation(conversationId);
  }

  public isLoadingChat(conversationId: string): boolean {
    return this.chatLoadsSignal().includes(conversationId);
  }

  public async selectConversation(conversationId: string): Promise<void> {
    this.shownOpenTicket = this.openTicket;
    if (conversationId !== this.messageShowConversationId)
      this.leaveMessageAsked();
    const conversation = this.findConversation(conversationId);
    if (Object.isNull(conversation) || (conversationId === this.selectedConversationId() && conversationId === this.requestedConversationId
      && this.holdsItself(conversationId))) {
      this.settleOpening(conversationId);
      await this.selecting;

      return;
    }
    this.setAsideConversationIdSignal.set(null);

    const select = async (): Promise<void> => {
      this.selectedProjectIdSignal.set(conversation.projectId);
      await this.loadMessages(conversationId);
    };
    await this.loadChat(conversationId, select, () => this.requestedConversationId === conversationId ? select() : this.reloadWindow(conversationId));
  }

  public conversationOpening(conversationId: string): void {
    const inView = this.conversationsInViewSignal().includes(conversationId);
    this.hasTabBefore = this.context.hasDocuments();
    this.markOpening(inView ? null : conversationId);
    if (inView)
      void this.selectConversation(conversationId);
  }

  public conversationInView(conversationId: string): Promise<void> {
    if (this.openingConversationIdSignal() !== conversationId)
      this.markOpening(null);
    this.conversationsInViewSignal.update(t => [...t.filter(u => u !== conversationId), conversationId]);
    this.announceShown();
    return this.selectConversation(conversationId);
  }

  public conversationOutOfView(conversationId: string): void {
    this.settleOpening(conversationId);
    const inView = this.conversationsInViewSignal().filter(t => t !== conversationId);
    this.conversationsInViewSignal.set(inView);
    [...this.arrivedMessages.keys()].filter(t => this.arrivedMessages.get(t) === conversationId).forEach(t => this.arrivedMessages.delete(t));
    this.announceShown();
    const next = inView.at(-1);
    if (!Object.isUndefined(next) && this.requestedConversationId === conversationId && Object.isNull(this.openingConversationIdSignal()))
      void this.selectConversation(next);
  }

  public conversationClosed(conversationId: string): void {
    if (conversationId === this.messageShowConversationId)
      this.leaveMessageAsked();
    this.settleOpening(conversationId);
    if (this.requestedWindow?.conversationId === conversationId)
      this.holdRequested(null);
    if (this.selectedWindow?.conversationId === conversationId)
      this.holdSelected(null);
  }

  public deselectConversation(): void {
    this.selectionGeneration += 1;
    this.leaveMessageAsked();
    this.requestedConversationId = null;
    this.selectedConversationIdSignal.set(null);
    this.announceShown();
    this.holdRequested(null);
    this.holdSelected(null);
  }

  public async stepConversation(offset: number): Promise<Chat | null> {
    const recents = this.recentConversations();
    const current = this.requestedConversationId ?? this.selectedConversationId();
    const index = recents.findIndex(t => t.id === current);
    const target = recents[index < 0 ? 0 : Math.min(recents.length - 1, Math.max(0, index + offset))];
    if (Object.isUndefined(target))
      return null;
    if (target.id !== current)
      await this.selectConversation(target.id);
    return this.selectedConversationId() === target.id ? target : null;
  }

  public moveConversation(conversationId: string, projectId: string): Promise<boolean> {
    return this.perform(async () => {
      const params = new ChatMoveParams(conversationId, projectId);
      const conversation = Chat.fromJson(await this.request(MethodName.ChatMove, params.toJson()));
      this.storeConversation(conversation);
    }, this.actionFailed(ChatAction.MoveChat, conversationId, conversationId));
  }

  public attachFolder(conversationId: string, folder: string): Promise<boolean> {
    return this.perform(async () => {
      const conversation = Chat.fromJson(await this.request(MethodName.ChatFolderAttach, new ChatFolderAttachParams(conversationId, folder).toJson()));
      this.storeConversation(conversation);
    }, this.actionFailed(ChatAction.AttachFolder, conversationId, conversationId));
  }

  public addFolder(conversationId: string, folder: string): Promise<boolean> {
    return this.perform(async () => {
      const conversation = Chat.fromJson(await this.request(MethodName.ChatFolderAdd, new ChatFolderAttachParams(conversationId, folder).toJson()));
      this.storeConversation(conversation);
    }, this.actionFailed(ChatAction.AddFolder, conversationId, conversationId));
  }

  public removeFolder(conversationId: string, folder: string): Promise<boolean> {
    return this.perform(async () => {
      const conversation = Chat.fromJson(await this.request(MethodName.ChatFolderRemove, new ChatFolderAttachParams(conversationId, folder).toJson()));
      this.storeConversation(conversation);
    }, this.actionFailed(ChatAction.RemoveFolder, conversationId, conversationId));
  }

  public async missingFoldersAsync(conversationId: string): Promise<readonly string[]> {
    return ChatMissingFolders.fromJson(await this.request(MethodName.ChatFolderCheck, new ChatIdParams(conversationId).toJson())).missing;
  }

  public detachFolder(conversationId: string, folder: string): Promise<boolean> {
    return this.perform(async () => {
      const conversation = Chat.fromJson(await this.request(MethodName.ChatFolderDetach, new ChatFolderAttachParams(conversationId, folder).toJson()));
      this.storeConversation(conversation);
    }, this.actionFailed(ChatAction.DetachFolder, conversationId, conversationId));
  }

  public async renameConversation(conversationId: string, title: string): Promise<void> {
    await this.perform(async () => {
      const params = new ChatRenameParams(conversationId, title);
      const conversation = Chat.fromJson(await this.request(MethodName.ChatRename, params.toJson()));
      this.storeConversation(conversation);
    }, this.actionFailed(ChatAction.RenameChat, conversationId, conversationId));
  }

  public async waitForResponderWrites(): Promise<void> {
    await Promise.all(this.responderWrites.values());
  }

  public async setResponder(conversationId: string, responder: ChatResponder): Promise<void> {
    const previous = this.findConversation(conversationId);
    if (Object.isNull(previous))
      return;
    this.storeConversation(previous.withResponder(responder));
    const write = (this.responderWrites.get(conversationId) ?? Promise.resolve(previous)).then(async held => {
      let stored = held;
      await this.attempt(async () => {
        stored = Chat.fromJson(await this.request(MethodName.ChatResponderSet, new ChatResponderParams(conversationId, responder, true).toJson()));
      }, this.actionFailed(ChatAction.SetResponder, conversationId, conversationId));
      return stored;
    });
    this.responderWrites.set(conversationId, write);
    const held = await write;
    if (this.responderWrites.get(conversationId) !== write)
      return;
    this.responderWrites.delete(conversationId);
    const current = this.findConversation(conversationId);
    if (current?.responder !== responder)
      return;
    const answerer = held.responder?.teammateId ?? null;
    if (held.asksModeOf(answerer) && !Object.isNull(held.inheritance)) {
      this.storeConversation(current.withModeAsked(held.inheritance));
      return;
    }
    this.storeConversation(Object.isNull(held.inheritance) && !Object.isNull(answerer) ? current.withHeir(answerer) : current.withResponder(held.responder));
  }

  public async countFolderFilesAsync(conversationId: string, action: ChatAction): Promise<number | null> {
    let count: number | null = null;
    await this.perform(async () => {
      count = Number(await this.request(MethodName.ChatFolderCount, new ChatIdParams(conversationId).toJson()));
    }, this.actionFailed(action, conversationId, conversationId));
    return count;
  }

  public async countProjectCheckpointsAsync(projectId: string): Promise<number | null> {
    try {
      const count = await this.request(MethodName.ProjectCheckpointCount, new ProjectIdParams(projectId).toJson());
      return Object.isNumber(count) ? count : null;
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRead(error);
      return null;
    }
  }

  public async deleteConversation(conversationId: string): Promise<void> {
    await this.perform(async () => {
      await this.request(MethodName.ChatDelete, new ChatIdParams(conversationId).toJson());
      this.applyDeleted(conversationId);
    }, this.actionFailed(ChatAction.DeleteChat, conversationId, conversationId));
  }

  public async readWorkAsync(conversationId: string): Promise<ChatWork | null> {
    let work: ChatWork | null = null;
    await this.perform(async () => {
      work = ChatWork.fromJson(await this.request(MethodName.ChatWorkRead, new ChatIdParams(conversationId).toJson()));
    }, this.actionFailed(ChatAction.ArchiveChat, conversationId, conversationId));
    return work;
  }

  public async archiveConversation(conversationId: string, anyway: boolean): Promise<boolean | null> {
    let hasOpenWork = false;
    const isDone = await this.perform(async () => {
      try {
        this.storeConversation(Chat.fromJson(await this.request(MethodName.ChatArchive, new ChatArchiveParams(conversationId, anyway).toJson())));
      }
      catch (error) {
        hasOpenWork = ChatStoreService.isRefusalOver(error, ErrorCode.Conflict, conversationId);
        if (!hasOpenWork)
          throw error;
      }
    }, this.actionFailed(ChatAction.ArchiveChat, conversationId, conversationId));
    return hasOpenWork ? null : isDone;
  }

  public unarchiveConversation(conversationId: string): Promise<boolean> {
    return this.perform(async () => {
      this.storeConversation(Chat.fromJson(await this.request(MethodName.ChatUnarchive, new ChatIdParams(conversationId).toJson())));
    }, this.actionFailed(ChatAction.UnarchiveChat, conversationId, conversationId));
  }

  public async seeArchivedAsync(conversationId: string): Promise<void> {
    try {
      this.storeConversation(Chat.fromJson(await this.request(MethodName.ChatArchiveSeen, new ChatIdParams(conversationId).toJson())));
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRead(error);
    }
  }

  public async send(text: string, conversationId: string | null = this.selectedConversationId(),
    attachments: readonly AttachmentInput[] = [], mentionedTeammateIds: readonly string[] = [],
    responderTeammateId: string | null = null, answeredFlagIds: readonly string[] = []): Promise<boolean> {
    return !Object.isNull(conversationId) && !Object.isNull(await this.sendMessage(text, conversationId, attachments, mentionedTeammateIds,
      responderTeammateId, answeredFlagIds));
  }

  public async sendMessage(text: string, conversationId: string, attachments: readonly AttachmentInput[],
    mentionedTeammateIds: readonly string[], responderTeammateId: string | null, answeredFlagIds: readonly string[] = []): Promise<MessageSendOutcome | null> {
    const sent: MessageSendOutcome[] = [];
    const send = this.openSend(conversationId);
    const succeeded = await this.perform(async () => {
      sent.push(await this.sendThrough(MethodName.MessageSend,
        ChatStoreService.sendParams(text, send, attachments, mentionedTeammateIds, responderTeammateId, answeredFlagIds).toJson()));
    }, (message, error) => this.notSent(send, message, error), conversationId);
    this.openSends.delete(send);
    const outcome = sent[0] ?? null;
    let isRemoved = false;
    if (!Object.isNull(outcome) && send.isTakenBack)
      isRemoved = await this.stopSent(outcome, conversationId);
    if (succeeded)
      this.dismissUnsent(t => t === conversationId);
    if (succeeded && mentionedTeammateIds.length > 0)
      await this.loadChat(conversationId, () => this.loadMembers(conversationId));
    return isRemoved ? null : outcome;
  }

  private openSend(conversationId: string): OpenSend {
    const send = new OpenSend(conversationId);
    this.openSends.add(send);
    return send;
  }

  private async removeSent(waiting: WaitingMessage): Promise<boolean> {
    let isRemoved = false;
    await this.perform(async () => {
      isRemoved = await this.takeOff(waiting);
    }, this.actionFailed(ChatAction.StopReplies, waiting.chatId, waiting.chatId), waiting.chatId);
    if (!isRemoved)
      await this.stopStarted(this.startedBy(waiting), waiting.chatId);
    return isRemoved;
  }

  private async stopSent({ result, waiting }: MessageSendOutcome, conversationId: string): Promise<boolean> {
    const replyIds = (result?.replies ?? []).map(t => t.id);
    if (!Object.isNull(waiting))
      return await this.removeSent(waiting);
    await this.stopStarted(replyIds, conversationId);
    return false;
  }

  private async stopStarted(replyIds: readonly string[], conversationId: string): Promise<void> {
    await this.perform(async () => {
      await Promise.all(replyIds.map(t => this.stopReply(t)));
    }, this.actionFailed(ChatAction.StopReplies, conversationId, conversationId), conversationId, this.stopsSignal);
  }

  public waitingOf(conversationId: string | null): readonly WaitingMessage[] {
    return Object.isNull(conversationId) ? [] : this.waitingSignal().get(conversationId) ?? [];
  }

  public noticesOf(conversationId: string | null): readonly WaitingNotice[] {
    return Object.isNull(conversationId) ? [] : this.noticesSignal().get(conversationId) ?? [];
  }

  public async addWaiting(text: string, conversationId: string, delivery: MessageDelivery,
    attachments: readonly AttachmentInput[] = [], mentionedTeammateIds: readonly string[] = [], responderTeammateId: string | null = null,
    answeredFlagIds: readonly string[] = []): Promise<boolean> {
    return !Object.isNull(await this.addWaitingMessage(text, conversationId, delivery, attachments, mentionedTeammateIds, responderTeammateId,
      answeredFlagIds));
  }

  public async addWaitingMessage(text: string, conversationId: string, delivery: MessageDelivery, attachments: readonly AttachmentInput[],
    mentionedTeammateIds: readonly string[], responderTeammateId: string | null, answeredFlagIds: readonly string[] = []): Promise<WaitingMessage | null> {
    const send = this.openSend(conversationId);
    const params = ChatStoreService.sendParams(text, send, attachments, mentionedTeammateIds, responderTeammateId, answeredFlagIds);
    const answers: WaitingMessage[] = [];
    const succeeded = await this.perform(async () => {
      answers.push(WaitingMessage.fromJson(await this.request(MethodName.WaitingMessageAdd, new WaitingMessageAddParams(params, delivery).toJson())));
    }, (message, error) => this.notSent(send, message, error), conversationId);
    this.openSends.delete(send);
    if (succeeded)
      this.dismissUnsent(t => t === conversationId);
    const added = answers[0] ?? null;
    return !Object.isNull(added) && send.isTakenBack && await this.removeSent(added) ? null : added;
  }

  public async editWaiting(waiting: WaitingMessage, text: string, attachments: readonly AttachmentInput[], mentioned: readonly string[],
    answeredFlagIds: readonly string[]): Promise<EditOutcome> {
    const message = waiting.message;
    const params = new MessageSendParams(message.chatId, text, message.requested, message.providerId, attachments,
      mentioned, message.responderTeammateId, null, false, answeredFlagIds, false, message.answersQuestion);
    let isSaved = false;
    const isAnswered = await this.perform(async () => {
      isSaved = await this.changeWaiting(MethodName.WaitingMessageEdit, waiting.id, new WaitingMessageEditParams(waiting.id, params).toJson());
    }, this.actionFailed(ChatAction.EditWaiting, waiting.id, waiting.chatId), waiting.chatId);
    if (!isAnswered)
      return EditOutcome.Failed;
    return isSaved ? EditOutcome.Saved : EditOutcome.Sent;
  }

  public removeWaiting(waiting: WaitingMessage): Promise<boolean> {
    return this.perform(async () => {
      await this.changeWaiting(MethodName.WaitingMessageRemove, waiting.id, new WaitingMessageIdParams(waiting.id).toJson());
    }, this.actionFailed(ChatAction.RemoveWaiting, waiting.id, waiting.chatId), waiting.chatId);
  }

  public followWaiting(waiting: WaitingMessage): void {
    this.followedSignal.update(t => new Map(t).set(waiting.id, waiting.chatId));
    if (!this.waitingOf(waiting.chatId).some(t => t.id === waiting.id))
      void this.loadWaiting(waiting.chatId).catch((error: unknown) => ChatStoreService.rethrowUnlessRead(error));
  }

  public startedBy(waiting: WaitingMessage): readonly string[] {
    return this.sentWaitingSignal().get(waiting.chatId)?.find(t => t.id === waiting.id)?.replyIds ?? [];
  }

  public mayWait(waiting: WaitingMessage): boolean {
    return !this.isDeleted(waiting.chatId)
      && (this.followedSignal().has(waiting.id) || this.waitingOf(waiting.chatId).some(t => t.id === waiting.id));
  }

  public withdrawWaiting(waiting: WaitingMessage): Promise<boolean> {
    return this.perform(async () => {
      await this.takeOff(waiting);
    }, this.actionFailed(ChatAction.RemoveWaiting, waiting.id, waiting.chatId), waiting.chatId);
  }

  private async takeOff(waiting: WaitingMessage): Promise<boolean> {
    const { id, chatId } = waiting;
    if (this.isDeleted(chatId))
      return false;
    const seen = this.waitingAnswers.get(chatId);
    try {
      await this.request(MethodName.WaitingMessageRemove, new WaitingMessageIdParams(id).toJson());
      return true;
    }
    catch (error) {
      if (this.isDeleted(chatId))
        return false;
      if (!ChatStoreService.isAlreadySent(error, id))
        throw error;
      if (ChatStoreService.isRefusalOver(error, ErrorCode.NotFound, id)) {
        await this.loadWaitingUnlessDeleted(chatId);
        return false;
      }
      if (this.waitingAnswers.get(chatId) === seen)
        await this.nextWaiting(chatId);
      return await this.takeOff(waiting);
    }
  }

  private async loadWaitingUnlessDeleted(chatId: string): Promise<void> {
    try {
      await this.loadWaiting(chatId);
    }
    catch (error) {
      if (this.isDeleted(chatId))
        return;
      if (!ChatStoreService.isRefusalOver(error, ErrorCode.NotFound, chatId))
        throw error;
      this.applyDeleted(chatId);
    }
  }

  private nextWaiting(chatId: string): Promise<void> {
    return new Promise(resolve => this.waitingChanges.set(chatId, [...this.waitingChanges.get(chatId) ?? [], resolve]));
  }

  private tellWaiting(chatId: string): void {
    this.waitingAnswers.set(chatId, (this.waitingAnswers.get(chatId) ?? 0) + 1);
    const changes = this.waitingChanges.get(chatId) ?? [];
    this.waitingChanges.delete(chatId);
    for (const tell of changes)
      tell();
  }

  public sendWaitingNow(waiting: WaitingMessage): Promise<boolean> {
    return this.perform(async () => {
      await this.changeWaiting(MethodName.WaitingMessageSendNow, waiting.id, new WaitingMessageIdParams(waiting.id).toJson());
    }, this.actionFailed(ChatAction.SendWaitingNow, waiting.id, waiting.chatId), waiting.chatId);
  }

  private async changeWaiting(method: MethodName, id: string, params: JsonObject): Promise<boolean> {
    try {
      await this.request(method, params);
      return true;
    }
    catch (error) {
      if (ChatStoreService.isAlreadySent(error, id))
        return false;
      throw error;
    }
  }

  public awaitsPlanApproval(message: Message): boolean {
    const history = this.windowOf(message.chatId)?.history() ?? null;
    if (Object.isNull(history) || !message.awaitsPlanApproval(this.findConversation(message.chatId)))
      return false;
    for (let sequence = history.length() - 1; sequence > message.sequence; sequence--) {
      const later = history.rowAt(sequence);
      if (Object.isNull(later) || !PlanWait.goesOnAfter(later, message))
        return false;
    }
    return true;
  }

  public async approvePlan(message: Message): Promise<boolean> {
    return this.perform(async () => {
      await this.sendThrough(MethodName.MessageApprovePlan, new MessageIdParams(message.id).toJson());
    }, this.actionFailed(ChatAction.ApprovePlan, message.id, message.chatId));
  }

  public async moveCommand(message: Message, sequence: number): Promise<boolean> {
    const tasks = BackgroundTaskStoreService.of(this.context);
    tasks.expectMove(message.id);
    const isMoved = await this.perform(async () => {
      await this.request(MethodName.MessageCommandMove, new CommandMoveParams(message.id, sequence).toJson());
    }, this.actionFailed(ChatAction.MoveCommand, message.id, message.chatId));
    if (!isMoved)
      tasks.forgetMove(message.id);
    return isMoved;
  }

  public async findChats(query: string, signal?: AbortSignal): Promise<ChatFindResult> {
    const params = new ChatFindParams(query, Resources.searchLimit);
    const found = ChatFindResult.fromJson(await this.request(MethodName.ChatFind, params.toJson(), signal));
    const hits = found.hits.filter(t => !this.deletedSignal().has(t.chatId));
    return new ChatFindResult(hits, found.total - (found.hits.length - hits.length));
  }

  public async searchMessages(query: string, signal?: AbortSignal): Promise<MessageSearchResult> {
    const deleted = this.deletedSignal();
    const params = new ChatSearchParams(query, Resources.searchLimit);
    const found = MessageSearchResult.fromJson(await this.request(MethodName.MessageSearch, params.toJson(), signal));
    const hits = found.hits.filter(t => !this.deletedSignal().has(t.chatId));
    if (found.hits.length > 0 && hits.length === 0 && deleted !== this.deletedSignal())
      return this.searchMessages(query, signal);
    return new MessageSearchResult(hits, found.total - (found.hits.length - hits.length), found.capped);
  }

  public async rewind(target: Message, restoreFiles: boolean,
    report: (message: string) => void = this.actionFailed(ChatAction.Rewind, target.id, target.chatId)): Promise<ChatRewindResult | null> {
    const conversationId = target.chatId;
    const fromSequence = this.messageIndexes.get(conversationId)?.find(target.id)?.sequence ?? target.sequence;
    let result: ChatRewindResult | null = null;
    await this.perform(async () => {
      const params = new ChatRewindParams(conversationId, target.id, restoreFiles);
      result = ChatRewindResult.fromJson(await this.request(MethodName.ChatRewind, params.toJson()));
      this.storeConversation(result.chat);
      const first = this.messageIndexes.get(conversationId)?.find(result.removedMessageIds[0] ?? target.id)?.sequence ?? fromSequence;
      this.applyRewound(new ChatRewoundPayload(conversationId, Math.min(first, fromSequence)));
      const removed = new Set(result.removedMessageIds);
      this.updateApprovals(t => t.filter(u => !removed.has(u.messageId)));
      if (!Object.isNull(result.restoreRefusal))
        this.actionFailed(ChatAction.Rewind, target.id, conversationId, NotificationSeverity.Error, () => Resources.rewoundWithoutFilesTitle)(result.restoreRefusal);
    }, report);

    return result;
  }

  public async readRewindScope(target: Message): Promise<ChatRewindScope | null> {
    const params = new ChatRewindParams(target.chatId, target.id, true, [...ChatDetails.emptyReplies()]);
    try {
      return ChatRewindScope.fromJson(await this.request(MethodName.ChatRewindScope, params.toJson()));
    }
    catch {
      return null;
    }
  }

  public offerRewoundDraft(target: Message): void {
    if (target.author === MessageAuthor.User)
      this.rewoundDraftSignal.set(RewoundDraft.of(target));
  }

  public clearRewoundDraft(): void {
    this.rewoundDraftSignal.set(null);
  }

  public isCancelling(messageId: string): boolean {
    return this.cancellingSignal().has(messageId) || [...this.stoppingSignal().values()].some(t => t.includes(messageId));
  }

  public async cancel(messageId: string, conversationId: string | null = null): Promise<boolean> {
    return !Object.isNull(await this.cancelReply(messageId, conversationId));
  }

  public async stopAndGoOn(reply: Message, teammateId: string): Promise<boolean> {
    if (this.startedReplyOf(reply.chatId, teammateId)?.id !== reply.id || await this.cancelReply(reply.id, reply.chatId) !== true)
      return false;
    return await this.addWaiting(Resources.goOnMessage, reply.chatId, MessageDelivery.Queue, [], [], teammateId);
  }

  private async cancelReply(messageId: string, conversationId: string | null): Promise<boolean | null> {
    if (this.isCancelling(messageId))
      return null;
    this.cancellingSignal.update(t => new Set([...t, messageId]));
    try {
      let isStopped = false;
      const isDone = await this.perform(async () => { isStopped = await this.stopReply(messageId); }, this.actionFailed(ChatAction.StopReply, messageId),
        conversationId, this.stopsSignal);
      return isDone ? isStopped : null;
    }
    finally {
      this.cancellingSignal.update(t => new Set([...t].filter(u => u !== messageId)));
    }
  }

  public canSteer(reply: Message): boolean {
    return this.steerableSignal().get(reply.chatId)?.includes(reply.id) === true;
  }

  public isSteering(replyId: string): boolean {
    return this.steeringSignal().has(replyId);
  }

  public async steerWaiting(reply: Message): Promise<boolean> {
    if (this.isSteering(reply.id))
      return false;
    this.steeringSignal.update(t => new Set([...t, reply.id]));
    try {
      return await this.perform(async () => {
        await this.changeWaiting(MethodName.MessageSteer, reply.id, new MessageIdParams(reply.id).toJson());
      }, this.actionFailed(ChatAction.SteerMessage, reply.id, reply.chatId));
    }
    finally {
      this.steeringSignal.update(t => new Set([...t].filter(u => u !== reply.id)));
    }
  }

  public hasUnreadRest(messageId: string): boolean {
    return this.unreadRestsSignal().has(messageId);
  }

  public retryRest(message: Message): void {
    this.forgetUnreadRests(t => t === message.id);
    this.completeLater(message);
  }

  public isStopping(conversationId: string): boolean {
    return this.slowSendsSignal().has(conversationId) ? this.takingBackSignal().has(conversationId) : this.stoppingSignal().has(conversationId);
  }

  public isActingIn(conversationId: string): boolean {
    return [...this.actionsSignal(), ...this.stopsSignal()].some(t => ChatStoreService.concerns(t, conversationId));
  }

  public isOnlyStoppingIn(conversationId: string): boolean {
    return this.isActingIn(conversationId) && !this.actionsSignal().some(t => ChatStoreService.concerns(t, conversationId));
  }

  private static concerns(actionChatId: string | null, conversationId: string): boolean {
    return Object.isNull(actionChatId) || actionChatId === conversationId;
  }

  public canStop(conversationId: string | null): boolean {
    return !Object.isNull(conversationId) && (this.slowSendsSignal().has(conversationId) || this.slowQueuesSignal().has(conversationId)
      || this.runningRepliesOf(conversationId).length > 0);
  }

  public markSlowSend(conversationId: string): void {
    this.slowSendsSignal.update(t => new Set([...t, conversationId]));
  }

  public clearSlowSend(conversationId: string): void {
    this.slowSendsSignal.update(t => new Set([...t].filter(u => u !== conversationId)));
  }

  public async stopRunning(conversationId: string): Promise<boolean> {
    if (this.slowSendsSignal().has(conversationId))
      return this.takeBack(conversationId);
    const running = this.runningRepliesOf(conversationId).map(t => t.id);
    if (running.length === 0 && this.slowQueuesSignal().has(conversationId))
      return this.stop(conversationId, true);
    if (this.isStopping(conversationId) || running.length === 0)
      return false;
    this.stoppingSignal.update(t => new Map([...t, [conversationId, running]]));
    try {
      return await this.perform(() => this.stopIfRunning(running), this.actionFailed(ChatAction.StopReplies, conversationId, conversationId), conversationId,
        this.stopsSignal);
    }
    finally {
      this.stoppingSignal.update(t => new Map([...t].filter(([id]) => id !== conversationId)));
    }
  }

  public async takeBack(conversationId: string): Promise<boolean> {
    const sends = [...this.openSends].filter(t => t.chatId === conversationId);
    if (this.takingBackSignal().has(conversationId) || sends.length === 0)
      return false;
    this.takingBackSignal.update(t => new Set([...t, conversationId]));
    for (const send of sends)
      send.isTakenBack = true;
    try {
      const isAsked = await this.perform(async () => {
        await Promise.all(sends.map(t => ChatStoreService.unlessRefused(() => ChatStoreService.unlessOverdue(
          () => this.cancelChat(new ChatCancelParams(conversationId, true, t.id)), () => Promise.resolve()))));
      }, this.actionFailed(ChatAction.StopReplies, conversationId, conversationId), conversationId, this.stopsSignal);
      if (!isAsked)
        for (const send of sends)
          send.isTakenBack = false;
      return isAsked;
    }
    finally {
      this.takingBackSignal.update(t => new Set([...t].filter(u => u !== conversationId)));
    }
  }

  private async cancelChat(params: ChatCancelParams): Promise<void> {
    for (const reply of ChatStoreService.readArray(await this.request(MethodName.ChatCancel, params.toJson()), Message.fromJson))
      this.takeReply(reply);
  }

  private openRepliesOf(conversationId: string): readonly string[] {
    return this.workingReplies().filter(t => t.chatId === conversationId).map(t => t.id);
  }

  public async stop(conversationId: string, unsentOnly: boolean = false): Promise<boolean> {
    if (this.isStopping(conversationId))
      return false;
    const open = unsentOnly ? [] : this.openRepliesOf(conversationId);
    const params = new ChatCancelParams(conversationId, unsentOnly);
    this.stoppingSignal.update(t => new Map([...t, [conversationId, open]]));
    try {
      return await this.perform(() => ChatStoreService.unlessRefused(() => ChatStoreService.unlessOverdue(() => this.cancelChat(params), async () => {
        await Promise.all(open.map(t => this.stopReply(t)));
      })), this.actionFailed(ChatAction.StopReplies, conversationId, conversationId), conversationId,
        this.stopsSignal);
    }
    finally {
      this.stoppingSignal.update(t => new Map([...t].filter(([id]) => id !== conversationId)));
    }
  }

  public async decide(approvalId: string, optionId: string, answers: readonly QuestionAnswer[] | null = null): Promise<boolean> {
    if (this.answerOf(approvalId)?.isSending === true)
      return false;
    const answer = ApprovalAnswer.sending(optionId, new Date());
    this.setAnswer(approvalId, answer);
    this.answeredHere.add(approvalId);
    const isSettled = await this.perform(() => ChatStoreService.unlessRefused(() => this.sendDecision(approvalId, optionId, answers)),
      this.actionFailed(ChatAction.Answer, approvalId));
    this.setAnswer(approvalId, isSettled ? null : answer.failed());
    if (!isSettled)
      this.answeredHere.delete(approvalId);
    return isSettled;
  }

  public async addProvider(kind: string, label: string, profileDir: string | null,
    report: (message: string) => void = this.namedFailed(ChatAction.AddProvider, kind, label), opensTab: boolean = true,
    serverAddress: string | null = null): Promise<boolean> {
    return this.perform(async () => {
      const params = new ProviderCreateParams(kind, label, profileDir, serverAddress);
      const provider = Provider.fromJson(await this.request(MethodName.ProviderCreate, params.toJson()));
      this.setProviders(ChatStoreService.upsert(this.providersSignal(), provider));
      if (!Object.isNull(profileDir) || !Object.isNull(provider.serverAddress))
        void this.checkSaved(provider.id, opensTab);
      else if (this.canSignIn(provider) && this.isInstalled(provider.kind))
        void this.signInProvider(provider.id, this.providerFailed(ChatAction.SignIn, provider.id), opensTab);
    }, report);
  }

  public async updateProvider(providerId: string, label: string, profileDir: string, binaryPath: string | null = null,
    report: (message: string) => void = this.providerFailed(ChatAction.ChangeProvider, providerId), serverAddress: string | null = null): Promise<boolean> {
    return this.perform(async () => {
      const params = new ProviderUpdateParams(providerId, label, profileDir, null, binaryPath, serverAddress);
      const before = this.providersSignal();
      this.takeChangedProvider(before, Provider.fromJson(await this.request(MethodName.ProviderUpdate, params.toJson())));
    }, report);
  }

  private takeChangedProvider(before: readonly Provider[], provider: Provider): void {
    this.setProviders(ChatStoreService.upsert(this.providersSignal(), provider));
    const signsInAsBefore = before.some(t => t.id === provider.id && t.profileDir === provider.profileDir && t.binaryPath === provider.binaryPath
      && t.apiKeyId === provider.apiKeyId && t.serverAddress === provider.serverAddress);
    if (provider.enabled && !signsInAsBefore)
      void this.checkSaved(provider.id, false);
  }

  private async checkSaved(providerId: string, notifies: boolean): Promise<void> {
    const notify = this.providerFailed(ChatAction.CheckProvider, providerId);
    const checkedAt = this.providersSignal().find(t => t.id === providerId)?.lastCheckedAt ?? null;
    await this.checkProvider(providerId, message => {
      this.failedChecksSignal.update(t => new Map(t).set(providerId, new FailedCheck(message, checkedAt)));
      if (notifies)
        notify(message);
    });
  }

  public following(teammate: Teammate): Teammate {
    const order = this.accountOrdersSignal().find(t => t.isFollowedBy(teammate));
    if (Object.isUndefined(order))
      return teammate;
    const accounts = this.providers().filter(t => order.accounts.includes(t.id));
    return teammate.inOrder(order, accounts.filter(t => !this.readsLimits(t)).map(t => t.id),
      accounts.filter(t => this.lacksModel(t, teammate.model)).map(t => t.id));
  }

  public readsLimits(provider: Provider): boolean {
    return Object.isNull(provider.serverAddress) && this.kinds().find(t => t.id === provider.kind)?.reportsLimits === true;
  }

  public lacksModel(provider: Provider, model: string | null): boolean {
    const catalog = this.modelCatalogs.loadedOf(provider.kind, provider.id);
    return !Object.isNull(model) && !Object.isUndefined(catalog) && !catalog.partial && catalog.models.length > 0
      && Object.isUndefined(ProviderModel.findIn(catalog.models, model));
  }

  public saveAccountOrder(order: AccountOrder, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => this.keepAccountOrder(await this.request(MethodName.AccountOrderSet, order.toJson())), report);
  }

  public useAccount(providerId: string, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => this.keepAccountOrder(await this.request(MethodName.AccountOrderUse, new ProviderIdParams(providerId).toJson())), report);
  }

  private keepAccountOrder(answer: unknown): void {
    const order = AccountOrder.fromJson(answer);
    this.accountOrdersSignal.update(t => [...t.filter(u => u.kind !== order.kind), order]);
  }

  public async setProviderEnabled(providerId: string, enabled: boolean,
    report: (message: string) => void = this.providerFailed(enabled ? ChatAction.EnableProvider : ChatAction.DisableProvider, providerId)): Promise<void> {
    await this.perform(async () => {
      const params = new ProviderEnabledParams(providerId, enabled);
      if (!enabled)
        this.leavingProviders.add(providerId);
      try {
        const provider = Provider.fromJson(await this.request(MethodName.ProviderSetEnabled, params.toJson()));
        this.setProviders(ChatStoreService.upsert(this.providersSignal(), provider));
        if (!enabled)
          await Promise.all([this.stopTerminalSignIn(providerId), this.stopTerminalSignOut(providerId)]);
      }
      finally {
        if (!enabled)
          this.leavingProviders.delete(providerId);
      }
    }, report);
  }

  public async switchOwnMcpServers(provider: Provider, on: boolean, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      const params = new ProviderUpdateParams(provider.id, provider.label, provider.profileDir, on);
      const updated = Provider.fromJson(await this.request(MethodName.ProviderUpdate, params.toJson()));
      this.setProviders(ChatStoreService.upsert(this.providersSignal(), updated));
    }, report);
  }

  public async listOwnMcpServers(providerId: string): Promise<readonly OwnMcpServer[] | null> {
    return ProviderMcpServerList.fromJson(await this.request(MethodName.ProviderOwnMcpServerList, new ProviderIdParams(providerId).toJson())).servers;
  }

  public async listSharedMcpServers(): Promise<readonly SharedMcpServerListing[]> {
    return ChatStoreService.readArray(await this.request(MethodName.SharedMcpServerList, null), SharedMcpServerListing.fromJson);
  }

  public async listTeammateChatSettings(teammateId: string): Promise<readonly TeammateChatSettings[] | null> {
    try {
      return ChatStoreService.readArray(await this.request(MethodName.TeammateChatSettingsList, new TeammateIdParams(teammateId).toJson()), TeammateChatSettings.fromJson);
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRead(error);
      return null;
    }
  }

  public async readGitHubSignedIn(): Promise<boolean> {
    try {
      return ChatStoreService.isGitHubSignedIn(await this.context.requestAsync(Resources.gitHubReadSignInMethod, null));
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRead(error);
      return false;
    }
  }

  public onGitHubSignInChanged(listener: (signedIn: boolean) => void): () => void {
    return this.context.onEvent(Resources.gitHubSignInChangedEvent, t => listener(ChatStoreService.isGitHubSignedIn(t)));
  }

  public async saveSharedMcpServer(serverId: string | null, definition: SharedMcpServerDefinition, report: (message: string) => void): Promise<SharedMcpServer | null> {
    let saved: SharedMcpServer | null = null;
    await this.perform(async () => {
      saved = SharedMcpServer.fromJson(Object.isNull(serverId)
        ? await this.request(MethodName.SharedMcpServerCreate, definition.toJson())
        : await this.request(MethodName.SharedMcpServerUpdate, new SharedMcpServerUpdateParams(serverId, definition).toJson()));
    }, report);
    return saved;
  }

  public async saveSharedMcpSecret(serverId: string, variable: string, value: string, report: (message: string) => void): Promise<boolean> {
    const reference = `${Resources.sharedMcpSecretReferencePrefix}${crypto.randomUUID().replaceAll("-", String.empty)}`;
    return this.perform(async () => {
      await this.context.secrets.saveAsync(reference, value);
      try {
        await this.request(MethodName.SharedMcpSecretSet, new SharedMcpSecretSetParams(serverId, variable, reference).toJson());
      }
      catch (error) {
        await this.context.secrets.removeAsync(reference).catch((cleanup: unknown) => ChatStoreService.rethrowUnlessRequest(cleanup));
        throw error;
      }
    }, report);
  }

  public async listAcpAgents(report: (message: string) => void): Promise<AcpAgentListing | null> {
    let listing: AcpAgentListing | null = null;
    await this.attempt(async () => {
      listing = AcpAgentListing.fromJson(await this.request(MethodName.AcpAgentList, null));
    }, report);
    return listing;
  }

  public async readAcpAgentIcon(id: string): Promise<string | null> {
    let icon: string | null = null;
    await this.attempt(async () => {
      const answer = await this.request(MethodName.AcpAgentIcon, new AcpAgentIdParams(id).toJson());
      icon = Object.isString(answer) ? answer : null;
    }, (_, error) => ChatStoreService.rethrowUnlessRead(error));
    return icon;
  }

  public async addAcpAgent(id: string, report: (message: string) => void): Promise<boolean> {
    const added = await this.perform(async () => {
      await this.request(MethodName.AcpAgentAdd, new AcpAgentIdParams(id).toJson());
      await this.loadKinds(true);
    }, report);
    if (added)
      void this.installKind(id, report);
    return added;
  }

  public async addLocalAcpCommand(name: string, command: string, args: readonly string[], variables: readonly AcpLocalVariable[], report: (message: string) => void): Promise<boolean> {
    const saved: string[] = [];
    return this.perform(async () => {
      try {
        const secrets: SharedMcpSecret[] = [];
        for (const variable of variables) {
          const reference = `${Resources.sharedMcpSecretReferencePrefix}${crypto.randomUUID().replaceAll("-", String.empty)}`;
          await this.context.secrets.saveAsync(reference, variable.value);
          saved.push(reference);
          secrets.push(new SharedMcpSecret(variable.name, reference));
        }
        await this.request(MethodName.AcpLocalCommandAdd, new AcpLocalCommandAddParams(name, command, args, secrets).toJson());
      }
      catch (error) {
        await Promise.all(saved.map(t => this.context.secrets.removeAsync(t).catch((cleanup: unknown) => ChatStoreService.rethrowUnlessRequest(cleanup))));
        throw error;
      }
      await this.loadKinds(true);
    }, report);
  }

  public acpAgentFailed(action: ChatAction.AddAcpAgent | ChatAction.RemoveAcpAgent, target: string, name: string): (message: string) => void {
    return this.actionFailed(action, target, null, NotificationSeverity.Error, () => Resources.formatAcpAgentActionTitle(action, name));
  }

  public async removeAcpAgent(id: string, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.AcpAgentRemove, new AcpAgentIdParams(id).toJson());
      await this.loadKinds(true);
    }, report);
  }

  public async removeSharedMcpSecret(serverId: string, variable: string, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.SharedMcpSecretSet, new SharedMcpSecretSetParams(serverId, variable, null).toJson());
    }, report);
  }

  public async deleteSharedMcpServer(serverId: string, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.SharedMcpServerDelete, new SharedMcpServerIdParams(serverId).toJson());
    }, report);
  }

  public async startSharedMcpSignIn(serverId: string, gesture: LinkGesture, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      const started = SharedMcpSignInStarted.fromJson(await this.request(MethodName.SharedMcpSignInStart, new SharedMcpServerIdParams(serverId).toJson()));
      if (!Object.isNull(started.url))
        await this.context.openLinkAsync(started.url, { gesture, place: LinkPlace.System });
    }, report);
  }

  public async signOutOfSharedMcp(serverId: string, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.SharedMcpSignOut, new SharedMcpServerIdParams(serverId).toJson());
    }, report);
  }

  public async switchSharedMcpProvider(serverId: string, providerId: string, on: boolean, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.SharedMcpProviderSet, new SharedMcpProviderSetParams(serverId, providerId, on).toJson());
    }, report);
  }

  public async setSharedMcpTeammate(serverId: string, teammateId: string, setting: SharedMcpSetting, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.SharedMcpTeammateSet, new SharedMcpTeammateSetParams(serverId, teammateId, setting).toJson());
    }, report);
  }

  public async listApiKeys(): Promise<readonly ApiKey[]> {
    const keys = ChatStoreService.readArray(await this.request(MethodName.ApiKeyList, null), ApiKey.fromJson);
    this.apiKeysSignal.set(keys);
    return keys;
  }

  public async createApiKey(vendor: ApiKeyVendor, label: string, value: string, report: (message: string) => void): Promise<boolean> {
    const reference = `${Resources.apiKeyReferencePrefix}${crypto.randomUUID().replaceAll("-", String.empty)}`;
    return this.perform(async () => {
      await this.context.secrets.saveAsync(reference, value);
      let created: ApiKey;
      try {
        created = ApiKey.fromJson(await this.request(MethodName.ApiKeyCreate, new ApiKeyCreateParams(vendor, label, reference).toJson()));
      }
      catch (error) {
        await this.context.secrets.removeAsync(reference).catch((cleanup: unknown) => ChatStoreService.rethrowUnlessRequest(cleanup));
        throw error;
      }
      this.apiKeysSignal.update(t => ChatStoreService.upsert(t ?? [], created));
    }, report);
  }

  public async renameApiKey(apiKeyId: string, label: string, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      const renamed = ApiKey.fromJson(await this.request(MethodName.ApiKeyRename, new ApiKeyRenameParams(apiKeyId, label).toJson()));
      this.apiKeysSignal.update(t => ChatStoreService.upsert(t ?? [], renamed));
    }, report);
  }

  public async removeApiKey(apiKeyId: string, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.ApiKeyRemove, new ApiKeyIdParams(apiKeyId).toJson());
      this.apiKeysSignal.update(t => Object.isNull(t) ? t : t.filter(u => u.id !== apiKeyId));
    }, report);
  }

  public async setProviderApiKey(providerId: string, apiKeyId: string | null, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      const params = new ProviderApiKeySetParams(providerId, apiKeyId);
      const before = this.providersSignal();
      this.takeChangedProvider(before, Provider.fromJson(await this.request(MethodName.ProviderApiKeySet, params.toJson())));
    }, report);
  }

  public async listInstructions(): Promise<readonly Instruction[]> {
    const instructions = ChatStoreService.readArray(await this.request(MethodName.InstructionList, null), Instruction.fromJson);
    this.instructionsSignal.set(instructions);
    return instructions;
  }

  public async editInstruction(key: InstructionKey, text: string, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      const edited = Instruction.fromJson(await this.request(MethodName.InstructionEdit, new InstructionEditParams(key, text).toJson()));
      this.instructionsSignal.update(t => ChatStoreService.replaceInstruction(t, edited));
    }, report);
  }

  public async keepInstruction(key: InstructionKey, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      const kept = Instruction.fromJson(await this.request(MethodName.InstructionKeep, new InstructionKeyParams(key).toJson()));
      this.instructionsSignal.update(t => ChatStoreService.replaceInstruction(t, kept));
    }, report);
  }

  public async resetInstructions(key: InstructionKey | null, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.InstructionReset, new InstructionKeyParams(key).toJson());
      await this.listInstructions();
    }, report);
  }

  public async listComputerUseGrants(): Promise<readonly ComputerUseGrant[]> {
    return ChatStoreService.readArray(await this.request(MethodName.ComputerUseGrantList, null), ComputerUseGrant.fromJson);
  }

  public async readOutsideConnection(): Promise<OutsideConnection> {
    return OutsideConnection.fromJson(await this.request(MethodName.OutsideConnectionRead, null));
  }

  public async resetOutsideToken(): Promise<OutsideConnection> {
    return OutsideConnection.fromJson(await this.request(MethodName.OutsideTokenReset, null));
  }

  public async revokeComputerUseGrant(grantId: string, report: (message: string) => void): Promise<boolean> {
    return this.perform(async () => {
      await this.request(MethodName.ComputerUseGrantRevoke, new ComputerUseGrantIdParams(grantId).toJson());
    }, report);
  }

  public async checkProvider(providerId: string, report: (message: string) => void = this.providerFailed(ChatAction.CheckProvider, providerId)): Promise<boolean> {
    return this.perform(async () => {
      this.checksAskedAt.set(providerId, Date.now());
      const check = this.readSignIn(providerId);
      this.askedChecks.set(providerId, check);
      try {
        await check;
      }
      finally {
        if (this.askedChecks.get(providerId) === check)
          this.askedChecks.delete(providerId);
      }
    }, report);
  }

  public checkAskedAt(providerId: string): number {
    return this.checksAskedAt.get(providerId) ?? 0;
  }

  public async recheckSignIn(providerId: string, report: (message: string) => void = () => undefined): Promise<void> {
    if (this.signingIn().has(providerId) || this.terminalSignIns().has(providerId))
      return;
    await this.attempt(() => this.askedChecks.get(providerId) ?? this.readSignIn(providerId), report);
  }

  private async readSignIn(providerId: string): Promise<void> {
    const provider = Provider.fromJson(await this.request(MethodName.ProviderCheck, new ProviderIdParams(providerId).toJson()));
    this.failedChecksSignal.update(t => ChatStoreService.without(t, providerId));
    this.setProviders(ChatStoreService.upsert(this.providersSignal(), provider));
  }

  public canSignOut(provider: Provider): boolean {
    return provider.enabled && provider.authStatus === AuthStatus.LoggedIn && Object.isNull(provider.serverAddress) &&
      (this.kindsSignal().some(t => t.id === provider.kind && t.supportsSignOut) || !Object.isNull(this.signOutLaunchOf(provider)));
  }

  public signOutCommandOf(provider: Provider): string | null {
    const kind = this.kindsSignal().find(t => t.id === provider.kind);
    return Object.isUndefined(kind) || Object.isNull(this.signOutLaunchOf(provider)) ? null : kind.signOutCommand;
  }

  public async signOutProvider(providerId: string, report: (message: string) => void = this.providerFailed(ChatAction.SignOut, providerId)): Promise<boolean> {
    return this.perform(async () => {
      const provider = Provider.fromJson(await this.request(MethodName.ProviderSignOut, new ProviderIdParams(providerId).toJson()));
      this.setProviders(ChatStoreService.upsert(this.providersSignal(), provider));
    }, report);
  }

  public confirmsSignInAtPrompt(kind: string): boolean {
    return this.kindsSignal().some(t => t.id === kind && t.confirmsSignInAtPrompt);
  }

  public hasServer(provider: Provider): boolean {
    return !Object.isNull(provider.binaryPath) || this.isInstalled(provider.kind);
  }

  public canSignIn(provider: Provider): boolean {
    return Object.isNull(provider.serverAddress)
      && (this.kindsSignal().some(t => t.id === provider.kind && t.supportsSignIn) || !Object.isNull(this.terminalLaunchOf(provider, true)));
  }

  public async signOutInTerminal(providerId: string, report: (message: string) => void = this.providerFailed(ChatAction.SignOut, providerId)): Promise<boolean | null> {
    const running = this.signOutRuns.get(providerId);
    if (this.terminalSignOutsSignal().has(providerId) && !Object.isUndefined(running))
      return await running;
    const provider = this.providersSignal().find(t => t.id === providerId);
    const launch = Object.isUndefined(provider) ? null : this.signOutLaunchOf(provider);
    if (Object.isUndefined(provider) || Object.isNull(launch))
      return false;
    const endsWithCommand = this.kindsSignal().some(t => t.id === provider.kind && t.signOutEndsWithCommand);
    const run = this.followProviderTerminal(this.terminalSignOutsSignal, this.signOutStops, providerId, launch, report,
      endsWithCommand ? null : AuthStatus.LoggedOut);
    this.signOutRuns.set(providerId, run);
    return await run;
  }

  public async stopTerminalSignOut(providerId: string): Promise<void> {
    await this.signOutStops.get(providerId)?.();
  }

  public async signInProvider(providerId: string, report: (message: string) => void = this.providerFailed(ChatAction.SignIn, providerId),
    opensTab: boolean = true): Promise<void> {
    const provider = this.providersSignal().find(t => t.id === providerId);
    const refreshing = Object.isUndefined(provider) ? null : this.refreshProfileOf(provider);
    if (!Object.isNull(refreshing) && !await refreshing.then(() => true, (error: unknown) => {
      ChatStoreService.rethrowUnlessRead(error);
      return false;
    })) {
      report(Resources.signInKindsNotRead);
      return;
    }
    const launch = Object.isUndefined(provider) ? null : this.terminalLaunchOf(provider, opensTab);
    if (!Object.isNull(launch)) {
      await this.followSignInTerminal(providerId, () => this.signInLaunchOf(providerId, launch), report);
      return;
    }
    if (this.signingIn().has(providerId))
      return;
    this.signingInSignal.update(t => new Set([...t, providerId]));
    let agentLaunch: TerminalLaunch | null = null;
    try {
      agentLaunch = await this.signInOrFindTerminalLaunch(providerId, provider, report, opensTab);
    }
    finally {
      this.signingInSignal.update(t => new Set([...t].filter(u => u !== providerId)));
      this.signInLinksSignal.update(t => ChatStoreService.without(t, providerId));
    }
    if (!Object.isNull(agentLaunch))
      await this.followSignInTerminal(providerId, agentLaunch, report);
  }

  public refreshProfileOf(provider: Provider): Promise<void> | null {
    return (this.kindsSignal().find(t => t.id === provider.kind)?.profile?.personFolders.length ?? 0) > 0 ? this.loadKinds(true, true) : null;
  }

  public async openSignInLink(providerId: string, gesture: LinkGesture = LinkGesture.Plain,
    report: (message: string) => void = this.actionFailed(ChatAction.OpenSignInPage, providerId)): Promise<void> {
    const url = this.signInLinksSignal().get(providerId);
    if (!Object.isUndefined(url))
      await this.attempt(() => this.context.openLinkAsync(url, { gesture, place: LinkPlace.System }), report);
  }

  public async cancelSignIn(providerId: string, report: (message: string) => void = this.actionFailed(ChatAction.CancelSignIn, providerId)): Promise<void> {
    await this.attempt(async () => {
      await this.request(MethodName.ProviderSignInCancel, new ProviderIdParams(providerId).toJson());
    }, report);
  }

  public isInstalled(kind: string): boolean {
    const installation = this.installationsSignal().get(kind);
    return Object.isUndefined(installation) || installation.state === ProviderKindInstallState.Installed;
  }

  public installKind(kind: string, report: (message: string) => void = this.kindFailed(ChatAction.InstallKind, kind)): Promise<void> {
    return this.requestInstall(new ProviderKindInstallParams(kind), report);
  }

  public updateKind(kind: string, version: string, report: (message: string) => void = this.kindFailed(ChatAction.InstallKind, kind)): Promise<void> {
    return this.requestInstall(new ProviderKindInstallParams(kind, version), report);
  }

  public async readFirstLaunch(retry: () => Promise<unknown> = () => this.readFirstLaunch()): Promise<FirstLaunch | null> {
    let firstLaunch: FirstLaunch | null = null;
    if (await this.attempt(async () => {
      firstLaunch = FirstLaunch.fromJson(await this.request(MethodName.FirstLaunchRead, null));
    }, this.loadFailed(Resources.firstLaunchLoad, Resources.firstLaunchNotLoaded, null, retry)))
      this.markLoaded(Resources.firstLaunchLoad);
    return firstLaunch;
  }

  public async finishFirstLaunch(report: (message: string) => void = this.actionFailed(ChatAction.FinishSetup, Resources.firstLaunchLoad)): Promise<boolean> {
    const finished = await this.attempt(async () => {
      FirstLaunch.fromJson(await this.request(MethodName.FirstLaunchFinish, null));
    }, report);
    if (finished)
      this.welcomingSignal.set(false);
    return finished;
  }

  public welcome(): void {
    this.welcomingSignal.set(true);
  }

  public showFirstTeammateStep(shown: boolean): void {
    this.firstTeammateStepSignal.set(shown);
    this.context.updateDocument(Resources.providersDocumentName, Resources.providersDocumentInstance, { title: this.providersTitle() });
  }

  public openProviders(): void {
    this.context.openDocument(Resources.providersDocumentName, Resources.providersDocumentInstance, this.providersTitle());
  }

  public openAutomations(automationId: string | null): void {
    this.wantedAutomationId.set(automationId);
    this.context.openDocument(Resources.automationsDocumentName, Resources.automationsDocumentInstance, Resources.automationsTitle);
  }

  public async showChatPageAsync(conversationId: string): Promise<void> {
    await this.runPageCommandAsync(Resources.browserOpenPageCommand, conversationId);
  }

  public async closeChatPageAsync(conversationId: string): Promise<void> {
    await this.runPageCommandAsync(Resources.browserClosePageCommand, conversationId);
  }

  public showChatPage(conversationId: string): void {
    void this.showChatPageAsync(conversationId)
      .catch(() => this.reportFailure(ChatAction.OpenPage, conversationId, Resources.chatPageNotShown, conversationId));
  }

  public async openBrowser(report: (message: string) => void = this.actionFailed(ChatAction.OpenBrowser, Resources.browserOpenPageCommand)): Promise<void> {
    await this.attempt(async () => {
      await this.context.runCommandAsync(Resources.browserOpenPageCommand, {});
    }, report);
  }

  public async searchWeb(text: string): Promise<void> {
    await this.attempt(async () => {
      await this.context.runCommandAsync(Resources.browserSearchCommand, { [Resources.selectionTextArgument]: text });
    }, this.actionFailed(ChatAction.OpenBrowser, Resources.browserSearchCommand));
  }

  public async openSettings(page: string): Promise<void> {
    await this.attempt(async () => {
      await this.context.runCommandAsync(Resources.openSettingsCommand, { [Resources.settingsPageArgument]: page });
    }, this.actionFailed(ChatAction.OpenSettings, page));
  }

  public async openPage(url: string, gesture: LinkGesture, report: (message: string) => void = this.actionFailed(ChatAction.OpenPage, url)): Promise<void> {
    await this.attempt(() => this.context.openLinkAsync(url, { gesture }), report);
  }

  public async openSystemPage(url: string, gesture: LinkGesture, report: (message: string) => void): Promise<void> {
    await this.attempt(() => this.context.openLinkAsync(url, { gesture, place: LinkPlace.System }), report);
  }

  public async refreshTools(report: (message: string, error: unknown) => void = this.loadFailed(Resources.toolsLoad, Resources.toolsNotLoaded, null,
    () => this.refreshTools())): Promise<boolean> {
    const isRead = await this.attempt(async () => {
      const tools = ChatStoreService.readArray(await this.request(MethodName.ProviderToolList, null), ProviderTool.fromJson);
      if (!this.disposed)
        this.toolsSignal.set(ChatStoreService.keyed(tools, t => t.kind));
    }, report);
    if (isRead)
      this.markLoaded(Resources.toolsLoad);
    return isRead;
  }

  public async searchFoundKinds(): Promise<void> {
    this.foundKindSearches += 1;
    const search = this.foundKindSearches;
    const profiles = await this.discoverProfiles(() => undefined, this.kinds().map(t => t.id), false);
    if (search === this.foundKindSearches)
      this.foundKindsSignal.set(new Set(profiles?.map(t => t.kind)));
  }

  public async discoverProfiles(report: (message: string, error: unknown) => void, kinds: readonly string[],
    checksSignIns: boolean = true): Promise<readonly DiscoveredProfile[] | null> {
    let profiles: readonly DiscoveredProfile[] | null = null;
    const unused = new Map(kinds.filter(t => this.hasNoProviderOf(t)).map(t => [t, this.providerSightings.get(t) ?? 0]));
    await this.attempt(async () => {
      const params = new ProviderProfileDiscoverParams(kinds, checksSignIns);
      profiles = ProviderProfileDiscovery.fromJson(await this.request(MethodName.ProviderProfileDiscover, params.toJson())).profiles;
      if (checksSignIns)
        this.noteSignIns(kinds, unused, profiles);
      else
        this.forgetSignedOut(profiles);
    }, report);
    return profiles;
  }

  private hasNoProviderOf(kind: string): boolean {
    return !this.providersSignal().some(t => t.kind === kind);
  }

  private noteSignIns(kinds: readonly string[], unused: ReadonlyMap<string, number>, profiles: readonly DiscoveredProfile[]): void {
    const signedOut = new Map([...this.signedOutFoldersSignal()].filter(([kind]) => !kinds.includes(kind)));
    for (const { id, profile } of this.kinds()) {
      const found = profiles.filter(t => t.kind === id);
      if (!Object.isNull(profile) && unused.get(id) === (this.providerSightings.get(id) ?? 0)
        && found.every(t => t.authStatus === AuthStatus.LoggedOut || t.authStatus === AuthStatus.Expired))
        signedOut.set(id, new Set(found.map(t => t.profileDir)));
    }
    this.signedOutFoldersSignal.set(signedOut);
  }

  private forgetSignedOut(profiles: readonly DiscoveredProfile[]): void {
    this.signedOutFoldersSignal.update(t => new Map([...t].filter(([kind, folders]) => profiles.every(u => u.kind !== kind || folders.has(u.profileDir)))));
  }

  public async installTool(kind: string, report?: (message: string) => void, opensTab: boolean = true): Promise<void> {
    const command = this.toolsSignal().get(kind)?.installCommand ?? null;
    const displayName = this.kindsSignal().find(t => t.id === kind)?.displayName ?? kind;
    if (Object.isNull(command) || this.toolInstallsSignal().has(kind))
      return;
    this.toolInstallsSignal.update(t => new Set([...t, kind]));
    let waiting = true;
    const release = (): void => {
      if (waiting)
        this.toolInstallsSignal.update(t => new Set([...t].filter(u => u !== kind)));
      waiting = false;
    };
    const launch = new TerminalLaunch(null, {}, Resources.terminalInstallNotice, Resources.formatTerminalInstallTitle(displayName), command, opensTab,
      ChatStoreService.minimumRowsOf(opensTab), ChatStoreService.providerShellKinds());
    await this.followTerminal(this.installStops, kind, launch, release, report ?? this.kindFailed(ChatAction.InstallTool, kind),
      async () => !this.disposed && await this.refreshTools(report) && this.toolsSignal().get(kind)?.found === true);
  }

  public async refreshInstallations(): Promise<void> {
    await this.attempt(async () => {
      const installations = ChatStoreService.readArray(await this.request(MethodName.ProviderKindInstallationList, null), ProviderKindInstallation.fromJson);
      this.installationsSignal.set(ChatStoreService.keyed(installations, t => t.kind));
    }, (_, error) => ChatStoreService.rethrowUnlessRead(error));
  }

  public async checkInstallations(report: (message: string) => void): Promise<void> {
    await this.attempt(async () => {
      const installations = ChatStoreService.readArray(await this.request(MethodName.ProviderKindInstallationCheck, null), ProviderKindInstallation.fromJson);
      this.installationsSignal.set(ChatStoreService.keyed(installations, t => t.kind));
    }, report);
  }

  public async cancelInstall(kind: string, report: (message: string) => void = this.actionFailed(ChatAction.CancelInstall, kind)): Promise<void> {
    await this.attempt(async () => {
      await this.request(MethodName.ProviderKindInstallCancel, new ProviderKindParams(kind).toJson());
    }, report);
  }

  public async stopTerminalSignIn(providerId: string): Promise<void> {
    await this.terminalStops.get(providerId)?.();
  }

  public async previewProviderRemoval(providerId: string, report: (message: string) => void): Promise<readonly ProviderRemovalEffect[] | null> {
    let effects: readonly ProviderRemovalEffect[] | null = null;
    await this.attempt(async () => {
      const params = new ProviderIdParams(providerId);
      effects = ChatStoreService.readArray(await this.request(MethodName.ProviderRemovalPreview, params.toJson()), ProviderRemovalEffect.fromJson);
    }, report);
    return effects;
  }

  public async removeProvider(providerId: string, report: (message: string) => void = this.providerFailed(ChatAction.RemoveProvider, providerId)): Promise<void> {
    await this.perform(async () => {
      this.leavingProviders.add(providerId);
      try {
        await this.request(MethodName.ProviderDelete, new ProviderIdParams(providerId).toJson());
        this.providersSignal.update(t => t.filter(u => u.id !== providerId));
        await Promise.all([this.stopTerminalSignIn(providerId), this.stopTerminalSignOut(providerId)]);
      }
      finally {
        this.leavingProviders.delete(providerId);
      }
    }, report);
  }

  public async listModels(kind: string, providerId: string | null, refresh: boolean = false, workingDirectory: string | null = null): Promise<ProviderModelList> {
    const payload = await this.request(MethodName.ProviderModelCatalog, new ProviderListModelsParams(kind, providerId, refresh, workingDirectory).toJson());
    if (!Object.isObject(payload))
      throw new ModelCatalogUnavailableException(kind, providerId);
    return ProviderModelList.fromJson(payload);
  }

  private async runPageCommandAsync(command: string, conversationId: string): Promise<void> {
    const chat = this.conversation(conversationId);
    const workspaces = [chat?.pageWorkspace ?? ProtocolResources.projectlessPageProfile, ...chat?.pageWorkspaces ?? []];
    for (const [index, workspace] of workspaces.entries()) {
      try {
        await this.context.runCommandAsync(command, { [Resources.browserProfileKeyField]: workspace, [Resources.browserInstanceField]: conversationId });
        return;
      }
      catch (error) {
        if (index === workspaces.length - 1 || !(error instanceof Error) || error.name !== Resources.browserOtherWorkspaceError)
          throw error;
      }
    }
  }

  private fileShareOf(answer: JsonValue): FileShare {
    const { grant, shownWidth, shownHeight } = AttachmentShare.fromJson(answer);
    return new FileShare(this.context.fileAddressOf(grant), () => this.context.discardFileGrants([grant]),
      Object.isNull(shownWidth) || Object.isNull(shownHeight) ? null : new ImageDimensions(shownWidth, shownHeight));
  }

  private announceViewed(): void {
    untracked(() => [...this.viewWatchers].forEach(t => t()));
  }

  private announceShown(): void {
    const shown = untracked(() => this.shownConversationId());
    if (shown === this.announcedShownId)
      return;
    this.announcedShownId = shown;
    for (const watcher of [...this.shownWatchers])
      watcher(shown);
  }

  private async askConversation(conversationId: string): Promise<boolean> {
    const key = Resources.formatNoticeKey(Resources.chatLoad, conversationId);
    let exists = true;
    const isAsked = await this.attempt(async () => {
      try {
        await this.readListedAsync(conversationId);
      }
      catch (error) {
        if (!ChatStoreService.isRefusalOver(error, ErrorCode.NotFound, conversationId))
          throw error;
        exists = false;
        this.applyDeleted(conversationId, true);
      }
    }, this.loadFailed(key, Resources.chatNotLoaded, conversationId, () => this.confirmConversation(conversationId)));
    if (isAsked)
      this.markLoaded(key);
    return exists;
  }

  private async loadPositions(): Promise<void> {
    try {
      for (const stored of ChatStoreService.readArray(await this.request(MethodName.ReadingPositionList, null), ChatPosition.fromJson))
        if (!this.positions.has(stored.chatId))
          this.positions.set(stored.chatId, new ReadingPosition(stored.messageId, stored.sequence, stored.distance));
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRead(error);
    }
  }

  private async writePositions(): Promise<void> {
    const ids = [...this.unsavedPositions];
    const dropped = ChatStoreService.where(this.droppedPositions, (_, id) => !this.unsavedPositions.has(id));
    const droppedPositions: ChatPosition[] = [];
    dropped.forEach((position, id) => droppedPositions.push(new ChatPosition(id, position.messageId, position.sequence, position.distance)));
    this.unsavedPositions.clear();
    this.droppedPositions.clear();
    this.forgottenPositions.clear();
    const positions: ChatPosition[] = [];
    const cleared: string[] = [];
    for (const id of ids) {
      const position = this.positions.get(id);
      if (Object.isUndefined(position) || position.isFollowing)
        cleared.push(id);
      else
        positions.push(new ChatPosition(id, position.messageId, position.sequence, position.distance));
    }
    try {
      await this.request(MethodName.ReadingPositionSave, new ReadingPositionSaveParams(positions, cleared, droppedPositions).toJson());
    }
    catch (error) {
      for (const id of ids.filter(t => !this.forgottenPositions.has(t)))
        this.unsavedPositions.add(id);
      const newer = new Map(this.droppedPositions);
      dropped.forEach((position, id) => this.droppedPositions.set(id, position));
      newer.forEach((position, id) => this.droppedPositions.set(id, position));
      ChatStoreService.rethrowUnlessRequest(error);
    }
  }

  private dropPosition(conversationId: string, position: ReadingPosition): void {
    this.positions.delete(conversationId);
    this.unsavedPositions.delete(conversationId);
    this.droppedPositions.set(conversationId, position);
    this.forgottenPositions.add(conversationId);
  }

  private static sendParams(text: string, { id, chatId }: OpenSend, attachments: readonly AttachmentInput[],
    mentionedTeammateIds: readonly string[], responderTeammateId: string | null, answeredFlagIds: readonly string[]): MessageSendParams {
    return new MessageSendParams(chatId, text, null, null, attachments, mentionedTeammateIds, responderTeammateId, null, false, answeredFlagIds, false,
      false, id);
  }

  private async sendThrough(method: MethodName, parameters: JsonValue): Promise<MessageSendOutcome> {
    const events = this.beginSnapshot();
    try {
      const outcome = MessageSendOutcome.fromJson(await this.request(method, parameters));
      const { result } = outcome;
      if (!Object.isNull(result))
        this.upsertMessage(result.sent);
      for (const reply of result?.replies ?? []) {
        this.trackWorking(reply);
        this.upsertMessage(reply);
      }
      this.replaySnapshot(events);
      return outcome;
    }
    finally {
      this.snapshots.delete(events);
    }
  }

  private static isGitHubSignedIn(signIn: JsonValue): boolean {
    return Object.isPlainObject(signIn) && JsonReader.fromValue(signIn).readOptionalString(Resources.gitHubStateField) === Resources.gitHubSignedInState;
  }

  private request(method: MethodName, parameters: JsonValue, abort?: AbortSignal): Promise<JsonValue> {
    return this.context.requestAsync(Resources.formatQualifiedName(method), parameters, abort);
  }

  private async readApprovals(method: MethodName, paramsOf: (afterId: string | null) => JsonValue, held: readonly Approval[]): Promise<readonly Approval[]> {
    const listed = ChatStoreService.readArray(await this.request(method, paramsOf(held.at(-1)?.id ?? null)), Approval.fromJson);
    const page = listed.filter(t => !held.some(u => u.id === t.id));
    return page.length === 0 ? held : this.readApprovals(method, paramsOf, [...held, ...page]);
  }

  private apply(event: Event): void {
    switch (event.name) {
      case EventName.MessageCreated:
      case EventName.MessageUpdated: {
        const message = this.withHeldDetails(Message.fromJson(event.payload));
        this.captureEvent(event, JSON.stringify([EventName.MessageUpdated, message.id]));
        if (event.name === EventName.MessageCreated && message.author === MessageAuthor.User)
          this.dismissUnsent(t => t === message.chatId);
        if (event.name === EventName.MessageCreated && this.conversationsInViewSignal().includes(message.chatId))
          this.arrivedMessages.set(message.id, message.chatId);
        if (event.name === EventName.MessageCreated || !Object.isNull(message.endedAt) || message.status === MessageStatus.AwaitingApproval)
          this.readArchivedAgain(message.chatId);
        this.trackWorking(message);
        this.upsertMessage(message);
        this.learnChanged([message]);
        if (this.leavesNoSession(message))
          this.readMembersAgain(message.chatId);
        this.completeLater(message);
        break;
      }
      case EventName.MessagesMoved: {
        const payload = MessagesMovedPayload.fromJson(event.payload);
        this.captureEvent(event, JSON.stringify([EventName.MessagesMoved, payload.chatId, payload.fromSequence]));
        this.applyMoved(payload.chatId, payload.messages.map(t => this.withHeldDetails(t)));
        break;
      }
      case EventName.PlanUsageUpdated:
        this.upsertPlanUsage(PlanUsage.fromJson(event.payload));
        break;
      case EventName.PlanUsageCleared: {
        const { kind, providerId } = PlanUsageParams.fromJson(event.payload);
        this.planReads.delete(ChatStoreService.planReadKey(kind, providerId));
        if (!Object.isNull(providerId))
          this.plans.changeAccount(providerId);
        this.planUsagesSignal.update(t => t.filter(u => u.kind !== kind || u.providerId !== providerId));
        break;
      }
      case EventName.DetailAppended:
      case EventName.DetailUpdated: {
        const payload = DetailEventPayload.fromJson(event.payload);
        this.captureEvent(event, JSON.stringify([EventName.DetailUpdated, payload.messageId, payload.detail.sequence]));
        this.captureEvent(new Event(EventName.ReplyCheckpointEnded, new MessageIdParams(payload.messageId).toJson()),
          JSON.stringify([EventName.ReplyCheckpointStarted, payload.messageId]));
        this.captureEvent(new Event(EventName.ReplyCompactionEnded, new MessageIdParams(payload.messageId).toJson()),
          JSON.stringify([EventName.ReplyCompactionStarted, payload.messageId]));
        this.captureEvent(new Event(EventName.ReplyRetryEnded, new MessageIdParams(payload.messageId).toJson()),
          JSON.stringify([EventName.ReplyRetrying, payload.messageId]));
        this.forgetEvent(JSON.stringify([EventName.ReplyThinking, payload.messageId]));
        this.stopThinking(payload.messageId);
        this.stopSavingCheckpoint(payload.messageId);
        this.stopCompacting(payload.messageId);
        this.stopRetrying(payload.messageId);
        this.applyDetail(payload);
        break;
      }
      case EventName.ReplyThinking: {
        const messageId = MessageIdParams.fromJson(event.payload).messageId;
        this.captureEvent(event, JSON.stringify([EventName.ReplyThinking, messageId]));
        if (this.workingSignal().has(messageId))
          this.thinkingSignal.update(t => new Set(t).add(messageId));
        break;
      }
      case EventName.ReplyCheckpointStarted: {
        const messageId = MessageIdParams.fromJson(event.payload).messageId;
        this.captureEvent(event, JSON.stringify([EventName.ReplyCheckpointStarted, messageId]));
        if (this.workingSignal().has(messageId))
          this.savingCheckpointSignal.update(t => new Set(t).add(messageId));
        break;
      }
      case EventName.ReplyCheckpointEnded: {
        const messageId = MessageIdParams.fromJson(event.payload).messageId;
        this.captureEvent(event, JSON.stringify([EventName.ReplyCheckpointStarted, messageId]));
        this.stopSavingCheckpoint(messageId);
        break;
      }
      case EventName.ReplyCompactionStarted: {
        const messageId = MessageIdParams.fromJson(event.payload).messageId;
        this.captureEvent(event, JSON.stringify([EventName.ReplyCompactionStarted, messageId]));
        if (this.workingSignal().has(messageId))
          this.compactingSignal.update(t => new Set(t).add(messageId));
        break;
      }
      case EventName.ReplyCompactionEnded: {
        const messageId = MessageIdParams.fromJson(event.payload).messageId;
        this.captureEvent(event, JSON.stringify([EventName.ReplyCompactionStarted, messageId]));
        this.stopCompacting(messageId);
        break;
      }
      case EventName.ReplyRetrying: {
        const payload = ReplyRetryingPayload.fromJson(event.payload);
        this.captureEvent(event, JSON.stringify([EventName.ReplyRetrying, payload.messageId]));
        if (this.workingSignal().has(payload.messageId))
          this.retryingSignal.update(t => new Map(t).set(payload.messageId, payload));
        break;
      }
      case EventName.ReplyRetryEnded: {
        const messageId = MessageIdParams.fromJson(event.payload).messageId;
        this.captureEvent(event, JSON.stringify([EventName.ReplyRetrying, messageId]));
        this.stopRetrying(messageId);
        break;
      }
      case EventName.WaitingMessagesChanged: {
        const payload = WaitingMessagesPayload.fromJson(event.payload);
        this.captureEvent(event, JSON.stringify([EventName.WaitingMessagesChanged, payload.chatId]));
        const followed = this.followedAtEvents.get(event) ?? untracked(this.followedSignal);
        this.followedAtEvents.set(event, followed);
        this.setWaiting(payload, followed);
        break;
      }
      case EventName.ApprovalCreated:
      case EventName.ApprovalUpdated: {
        const approval = Approval.fromJson(event.payload);
        this.captureEvent(event, JSON.stringify([EventName.ApprovalUpdated, approval.id]));
        this.upsertApproval(approval);
        this.readArchivedAgain(this.replyChatsSignal().get(approval.messageId) ?? null);
        break;
      }
      case EventName.ProviderUpdated: {
        const provider = Provider.fromJson(event.payload);
        this.captureEvent(event, JSON.stringify([EventName.ProviderUpdated, provider.id]));
        if (provider.authStatus === AuthStatus.LoggedIn && this.providersSignal().find(t => t.id === provider.id)?.authStatus !== AuthStatus.LoggedIn)
          this.planReads.delete(ChatStoreService.planReadKey(provider.kind, provider.id));
        this.setProviders(ChatStoreService.upsert(this.providersSignal(), provider));
        break;
      }
      case EventName.ApiKeysChanged: {
        if (!Object.isNull(this.apiKeysSignal()))
          void this.listApiKeys().catch((error: unknown) => ChatStoreService.rethrowUnlessRead(error));
        break;
      }
      case EventName.UsedTeammatesChanged:
        this.captureEvent(event, JSON.stringify([EventName.UsedTeammatesChanged]));
        this.usedTeammatesSignal.set(UsedTeammatesPayload.fromJson(event.payload).teammateIds);
        break;
      case EventName.InstructionsChanged: {
        if (!Object.isNull(this.instructionsSignal()))
          void this.listInstructions().catch((error: unknown) => ChatStoreService.rethrowUnlessRead(error));
        break;
      }
      case EventName.ProviderSignInsChanged: {
        const signIns = ProviderSignIns.fromJson(event.payload);
        this.captureEvent(event, JSON.stringify([EventName.ProviderSignInsChanged]));
        this.runningSignInsSignal.set(new Set(signIns.providerIds));
        break;
      }
      case EventName.ModelListWaitsChanged: {
        const waits = ChatStoreService.readArray(event.payload, ModelListSource.fromJson);
        this.captureEvent(event, JSON.stringify([EventName.ModelListWaitsChanged]));
        this.modelListWaitsSignal.set(new Set(waits.map(t => t.key)));
        break;
      }
      case EventName.ProviderKindInstallationChanged: {
        const installation = ProviderKindInstallation.fromJson(event.payload);
        this.captureEvent(event, JSON.stringify([EventName.ProviderKindInstallationChanged, installation.kind]));
        this.applyInstallation(installation);
        break;
      }
      case EventName.ProviderKindsChanged: {
        this.captureEvent(event, JSON.stringify([EventName.ProviderKindsChanged]));
        void this.loadKinds(true).catch((error: unknown) => ChatStoreService.rethrowUnlessRead(error));
        void this.refreshInstallations();
        break;
      }
      case EventName.SignInLink: {
        const link = SignInLinkPayload.fromJson(event.payload);
        if (this.signingInSignal().has(link.providerId)) {
          this.signInLinksSignal.update(t => new Map(t).set(link.providerId, link.url));
          void this.openSignInLink(link.providerId);
        }
        break;
      }
      case EventName.ChatRewound:
        this.captureEvent(event, JSON.stringify([EventName.ChatRewound, event.payload]));
        this.applyRewound(ChatRewoundPayload.fromJson(event.payload));
        break;
      case EventName.ProjectFolderChanged: {
        const change = ProjectFolderChange.fromJson(event.payload);
        this.captureEvent(event, JSON.stringify([EventName.ProjectFolderChanged, change.projectId]));
        ChatStoreService.mark(this.missingFoldersSignal, change.projectId, change.folderMissing);
        break;
      }
      case EventName.AttachedFolderChanged: {
        const change = AttachedFolderState.fromJson(event.payload);
        this.captureEvent(event, JSON.stringify([EventName.AttachedFolderChanged, change.folder]));
        ChatStoreService.mark(this.missingAttachedFoldersSignal, change.folder, change.folderMissing);
        break;
      }
      case EventName.PersonFlagsChanged:
        this.readArchivedAgain(PersonFlagsPayload.fromJson(event.payload).chatId);
        break;
      case EventName.ChatDeleted: {
        const conversationId = ChatIdParams.fromJson(event.payload).chatId;
        this.captureEvent(event, JSON.stringify([EventName.ChatDeleted, conversationId]));
        this.applyDeleted(conversationId);
        break;
      }
      case EventName.StateInvalidated:
      case EventName.StateResyncRequested:
        this.resyncRequested ||= event.name === EventName.StateResyncRequested;
        if (event.name === EventName.StateResyncRequested)
          this.modelCatalogs.expire();
        this.invalidationsSignal.update(t => t + 1);
        void this.reloadCatalog();
        break;
      case EventName.WindowReloadRequested:
        if (WindowIdParams.fromJson(event.payload).windowId === this.windowId)
          void this.reload();
        break;
    }
  }

  private forgetContexts(conversationId: string): void {
    this.chatContextsSignal.update(t => t.filter(u => u.conversationId !== conversationId));
    this.chatSpeedsSignal.update(t => t.filter(u => u.conversationId !== conversationId));
    this.chatThreadsSignal.update(t => t.filter(u => u.conversationId !== conversationId));
    this.replySessionsSignal.update(t => t.filter(u => u.chatId !== conversationId));
    this.lastRepliesSignal.update(t => t.filter(u => u.chatId !== conversationId));
    this.sessionResetsSignal.update(t => t.filter(u => u.chatId !== conversationId));
  }

  private async loadUsage(): Promise<void> {
    try {
      const plans = ChatStoreService.readArray(await this.request(MethodName.PlanUsageList, null), PlanUsage.fromJson);
      const teammates = ChatStoreService.readArray(await this.request(MethodName.TeammateUsageList, null), TeammateUsage.fromJson);
      for (const usage of plans)
        this.upsertPlanUsage(usage);
      this.chatContextsSignal.update(t => teammates.filter(u => !t.some(v => v.messageId === u.messageId)).reduce((all, usage) =>
        ChatContext.merge(all, ChatContext.ofTeammate(usage, this.teammateIn(usage.chatId, usage.teammateId)?.providerId ?? null)), t));
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRead(error);
    }
  }

  private upsertPlanUsage(usage: PlanUsage): void {
    this.planUsagesSignal.update(t => {
      const same = t.find(u => u.kind === usage.kind && u.providerId === usage.providerId && u.pool === usage.pool);
      return !Object.isUndefined(same) && same.readAt > usage.readAt ? t : [...t.filter(u => u !== same), usage];
    });
  }

  private async requestInstall(params: ProviderKindInstallParams, report: (message: string) => void): Promise<void> {
    if (this.installationsSignal().get(params.kind)?.state === ProviderKindInstallState.Installing)
      return;
    await this.attempt(async () => {
      this.applyInstallation(ProviderKindInstallation.fromJson(await this.request(MethodName.ProviderKindInstall, params.toJson())));
    }, report);
  }

  private applyInstallation(installation: ProviderKindInstallation): void {
    const before = this.installationsSignal().get(installation.kind);
    this.installationsSignal.update(t => new Map(t).set(installation.kind, installation));
    if (installation.state === ProviderKindInstallState.Installed && ChatStoreService.wasMissing(before))
      void this.checkInstalled(installation.kind);
  }

  private async checkInstalled(kind: string): Promise<void> {
    const ids = this.providersSignal().filter(t => t.kind === kind && t.enabled && Object.isNull(t.binaryPath)).map(t => t.id);
    this.installChecksSignal.update(t => new Set([...t, ...ids]));
    await Promise.all(ids.map(async t => {
      await this.checkProvider(t);
      this.installChecksSignal.update(u => new Set([...u].filter(v => v !== t)));
    }));
  }

  private static wasMissing(installation: ProviderKindInstallation | undefined): boolean {
    return installation?.state === ProviderKindInstallState.NotInstalled
      || installation?.state === ProviderKindInstallState.Installing && Object.isNull(installation.version);
  }

  private async saveMoved(conversationId: string, teammateId: string, settings: ChatMemberSettings | null): Promise<boolean> {
    const isSaved = await this.setMemberSettings(conversationId, teammateId, settings);
    if (isSaved)
      this.chatContextsSignal.update(t => t.filter(u => u.teammateId !== teammateId || u.conversationId !== conversationId));
    return isSaved;
  }

  private chainMemberSave(conversationId: string, teammateId: string,
    change: (own: Teammate, held: ChatMemberSettings | null) => Promise<boolean>): Promise<boolean> {
    const save = (): Promise<boolean> => {
      const own = this.teammate(teammateId);
      const held = this.membersOf(conversationId).find(t => t.teammateId === teammateId)?.settings ?? null;
      return Object.isNull(own) ? Promise.resolve(false) : change(own, held);
    };
    const key = Resources.formatNoticeKey(conversationId, teammateId);
    const link = (this.memberEdits.get(key) ?? Promise.resolve(true)).then(save, save);
    this.memberEdits.set(key, link);
    return link;
  }

  private chainTeammateSave(id: string, change: (teammate: Teammate | null) => TeammateUpdateParams | null,
    report?: (message: string, takenName: string | null, sustain: boolean, handOffs: boolean) => void): Promise<boolean> {
    const save = async (): Promise<boolean> => {
      const name = this.teammate(id)?.name ?? id;
      let listed: readonly Teammate[] = [];
      const read = await this.attempt(async () => {
        listed = ChatStoreService.readArray(await this.request(MethodName.TeammateList, null), Teammate.fromJson);
      }, t => (report ?? this.actionFailed(ChatAction.SaveTeammate, name))(Resources.formatTeammateError(name, t), null, false, false));
      const params = read ? change(listed.find(t => t.id === id) ?? null) : null;
      return !Object.isNull(params) && await this.saveTeammate(params, report);
    };
    const link = (this.teammateEdits.get(id) ?? Promise.resolve(true)).then(save, save);
    this.teammateEdits.set(id, link);
    return link;
  }

  private async loadWaiting(conversationId: string): Promise<void> {
    const events = this.beginSnapshot();
    const followed = untracked(this.followedSignal);
    try {
      this.setWaiting(WaitingMessagesPayload.fromJson(await this.request(MethodName.WaitingMessageList, new ChatIdParams(conversationId).toJson())), followed);
      this.replaySnapshot(events);
    }
    finally {
      this.snapshots.delete(events);
    }
  }

  private unfollowGone(chatId: string, messages: readonly WaitingMessage[], followed: ReadonlyMap<string, string>): void {
    this.followedSignal.update(t => new Map([...t].filter(([id]) => followed.get(id) !== chatId || messages.some(u => u.id === id))));
  }

  private setWaiting(payload: WaitingMessagesPayload, followed: ReadonlyMap<string, string>): void {
    const ticket = (this.waitingReads.get(payload.chatId) ?? 0) + 1;
    this.waitingReads.set(payload.chatId, ticket);
    this.waitingSignal.update(t => new Map(t).set(payload.chatId, payload.messages));
    this.noticesSignal.update(t => new Map(t).set(payload.chatId, payload.notices));
    this.steerableSignal.update(t => new Map(t).set(payload.chatId, payload.steerableReplyIds));
    this.sentWaitingSignal.update(t => new Map(t).set(payload.chatId, payload.sent));
    this.slowQueuesSignal.update(t => new Set([...[...t].filter(u => u !== payload.chatId), ...payload.isSending ? [payload.chatId] : []]));
    if (payload.hasLater)
      void this.readWaitingAsync(payload.chatId, payload.messages, ticket, followed).finally(() => this.tellWaiting(payload.chatId))
        .catch((error: unknown) => ChatStoreService.rethrowUnlessRead(error));
    else
      this.unfollowGone(payload.chatId, payload.messages, followed);
    this.tellWaiting(payload.chatId);
  }

  private async readWaitingAsync(chatId: string, held: readonly WaitingMessage[], ticket: number, followed: ReadonlyMap<string, string>): Promise<void> {
    const params = new WaitingListParams(chatId, held.at(-1)?.id ?? null);
    const read = WaitingMessagesPayload.fromJson(await this.request(MethodName.WaitingMessageList, params.toJson()));
    const messages = [...held, ...read.messages.filter(t => !held.some(u => u.id === t.id))];
    if (this.waitingReads.get(chatId) === ticket)
      this.sentWaitingSignal.update(t => new Map(t).set(chatId, read.sent));
    if (read.hasLater && messages.length > held.length)
      await this.readWaitingAsync(chatId, messages, ticket, followed);
    else if (this.waitingReads.get(chatId) === ticket) {
      this.waitingSignal.update(t => new Map(t).set(chatId, messages));
      if (!read.hasLater)
        this.unfollowGone(chatId, messages, followed);
    }
  }

  private keepsMembers(conversationId: string): boolean {
    return this.holdsMembers(conversationId) || this.keptMembers.includes(conversationId);
  }

  private leavesNoSession(message: Message): boolean {
    return !Object.isNull(message.endedAt) && Object.isNull(message.provenance?.nativeSessionId ?? null)
      && this.teammate(message.teammateId)?.sustain === true;
  }

  private readMembersAgain(conversationId: string): void {
    void this.loadMembers(conversationId).catch((error: unknown) => ChatStoreService.rethrowUnlessRead(error));
  }

  private async loadMembers(conversationId: string): Promise<void> {
    if (!this.keepsMembers(conversationId))
      return;
    let end = (reads: MembersReads): MembersReads => reads.fail();
    this.countMembersRead(conversationId, t => t.start());
    try {
      end = await this.readMembers(conversationId) ? (reads): MembersReads => reads.succeed() : (reads): MembersReads => reads.overtake();
    }
    finally {
      this.countMembersRead(conversationId, end);
    }
  }

  private countMembersRead(conversationId: string, count: (reads: MembersReads) => MembersReads): void {
    this.membersReadsSignal.update(t => new Map(t).set(conversationId, count(t.get(conversationId) ?? MembersReads.none)));
  }

  private async readMembers(conversationId: string): Promise<boolean> {
    this.forgetMembersKnown(conversationId);
    const generation = this.selectionGeneration;
    const ticket = ++this.membersGeneration;
    this.membersTickets.set(conversationId, ticket);
    const result = await this.request(MethodName.ChatListMembers, new ChatIdParams(conversationId).toJson());
    const isKept = conversationId === this.setAsideConversationIdSignal() || this.keptMembers.includes(conversationId);
    if (this.disposed || ticket !== this.membersTickets.get(conversationId)
      || (!isKept && (generation !== this.selectionGeneration || conversationId !== this.requestedConversationId)))
      return false;
    const loaded = ChatStoreService.readArray(result, ChatMember.fromJson);
    this.membersSignal.update(t => [...t.filter(u => u.chatId !== conversationId && this.keepsMembers(u.chatId)), ...loaded]);
    this.membersLoadedSignal.update(t => new Set([...t].filter(u => this.keepsMembers(u)).concat(conversationId)));
    this.membersKnownSignal.update(t => new Set([...t].filter(u => this.keepsMembers(u)).concat(conversationId)));
    return true;
  }

  private forgetMembersKnown(conversationId: string): void {
    this.membersKnownSignal.update(t => new Set([...t].filter(u => u !== conversationId)));
  }

  private async loadConversations(projectId: string): Promise<void> {
    const reading = this.chatListReading(projectId);
    await reading.readFirstAsync();
    await reading.readRestAsync();
    this.conversationsByProjectSignal.update(t => new Map(t).set(projectId, reading.chats));
  }

  private chatListReading(projectId: string | null): ChatListReading {
    return new ChatListReading(projectId, t => this.request(MethodName.ChatListPart, new ChatListPartParams(projectId, t).toJson()));
  }

  private async readArchive(): Promise<void> {
    const read = ++this.archiveReads;
    const reading = new ChatListReading(null, t => this.request(MethodName.ChatListArchived, new ChatListArchivedParams(t).toJson()));
    await reading.readFirstAsync();
    await reading.readRestAsync();
    if (this.disposed || read !== this.archiveReads)
      return;
    this.isArchiveRead = true;
    const held = untracked(this.archivedConversations);
    const archived = reading.chats;
    this.conversationsByProjectSignal.update(t => ChatStoreService.withChats(
      new Map([...t].map(([projectId, chats]) => [projectId, chats.map(u => u.isArchived ? archived.find(v => v.id === u.id) ?? u : u)])),
      archived.filter(u => Object.isNull(untracked(() => this.findConversation(u.id))))));
    for (const chat of held.filter(t => !archived.some(u => u.id === t.id)))
      await this.readConversation(chat.id);
  }

  private readArchivedAgain(conversationId: string | null): void {
    const held = this.findConversation(conversationId);
    if (!Object.isNull(conversationId) && (Object.isNull(held) ? this.loadedSignal() && !this.isArchiveRead : held.isArchived))
      void this.readConversation(conversationId).catch((error: unknown) => ChatStoreService.rethrowUnlessRead(error));
  }

  private showFirstChats(readings: readonly ChatListReading[]): void {
    const listed = new Map(readings.map(t => [t.projectId, t.chats]));
    this.conversationsByProjectSignal.set(ChatStoreService.withChats(listed, this.chatsOutside(listed)));
  }

  private chatsOutside(listed: ReadonlyMap<string | null, readonly Chat[]>): readonly Chat[] {
    const ids = new Set([...listed.values()].flat().map(t => t.id));
    return [...this.conversationsByProjectSignal().values()].flat().filter(t => !ids.has(t.id));
  }

  private static lastArchivedFirst(chats: readonly Chat[]): readonly Chat[] {
    return chats.flatMap(t => Object.isNull(t.archive) ? [] : [[t.archive.at, t] as const]).toSorted(([a], [b]) => b.localeCompare(a)).map(([, t]) => t);
  }

  private static withChats(listed: ReadonlyMap<string | null, readonly Chat[]>, added: readonly Chat[]): ReadonlyMap<string | null, readonly Chat[]> {
    return new Map([...listed].map(([projectId, chats]) => [projectId, [...chats, ...added.filter(t => t.projectId === projectId)]]));
  }

  private async readHeldAgain(): Promise<void> {
    this.resyncRequested = false;
    const held = [...this.windowsSignal().values()].filter(t => this.hasConversation(t.conversationId));
    const waiting = new Set([...held.map(t => t.conversationId), ...this.waitingChanges.keys()]);
    try {
      await Promise.all([...held.map(t => this.loadWindow(t)), ...[...waiting].map(t => this.loadWaitingUnlessDeleted(t))]);
    }
    catch (error) {
      this.resyncRequested = true;
      throw error;
    }
  }

  private reloadCatalog(): Promise<boolean> {
    this.catalogDirty = true;
    if (!Object.isNull(this.catalogReload))
      return this.catalogReload;
    const reload = this.perform(async () => {
      do {
        this.catalogDirty = false;
        if (this.kindsFailedSignal())
          await this.reloadKinds();
        await this.readCatalog();
        if (!this.catalogDirty && this.resyncRequested && !this.disposed) {
          await this.readHeldAgain();
          this.readReplies.clear();
          this.resyncsSignal.update(t => t + 1);
        }
      } while (this.catalogDirty && !this.disposed);
    }, this.loadFailed(Resources.catalogLoad, Resources.catalogNotLoaded, null, () => this.reloadCatalog()), null, this.reloadsSignal).then(t => {
      if (t)
        this.markLoaded(Resources.catalogLoad);
      return t;
    });
    this.catalogReload = reload;
    void reload.finally(() => this.catalogReload = null);
    return reload;
  }

  private loadKinds(fresh: boolean = false, refresh: boolean = false): Promise<void> {
    if (!fresh && !Object.isNull(this.kindLoad))
      return this.kindLoad;
    const load = this.requestKinds(++this.kindRequests, refresh).finally(() => {
      if (this.kindLoad === load)
        this.kindLoad = null;
    });
    this.kindLoad = load;
    return load;
  }

  private async requestKinds(request: number, refresh: boolean): Promise<void> {
    try {
      const listed = await this.request(MethodName.ProviderKindList, new ProviderKindListParams(refresh).toJson());
      const kinds = ChatStoreService.readArray(listed, ProviderKind.fromJson);
      if (refresh ? request < this.freshKindsApplied : request < this.kindsApplied)
        return;
      this.kindsApplied = refresh ? this.kindRequests : request;
      if (refresh)
        this.freshKindsApplied = request;
      const hasNew = kinds.some(t => !this.kindsSignal().some(u => u.id === t.id));
      this.kindsSignal.set(kinds);
      for (const id of hasNew ? [...this.unansweredSignal()].filter(t => this.canGoOn(t)) : [])
        void this.goOn(id);
      for (const watcher of [...this.kindWatchers])
        watcher();
      this.kindsFailedSignal.set(false);
      this.kindsLoadedSignal.set(true);
      this.markLoaded(Resources.kindsLoad);
    }
    catch (error) {
      const superseded = request < this.kindsApplied;
      if (superseded && !refresh)
        return;
      if (!superseded)
        this.kindsFailedSignal.set(true);
      throw error;
    }
  }

  private async reloadKinds(): Promise<void> {
    this.kindLoadsSignal.update(t => t + 1);
    try {
      await this.attempt(() => this.loadKinds(), this.loadFailed(Resources.kindsLoad, Resources.kindsNotLoaded, null, () => this.reloadCatalog()));
    }
    finally {
      this.kindLoadsSignal.update(t => t - 1);
    }
  }

  private async readCatalog(): Promise<void> {
    const events = this.beginSnapshot();
    try {
      const providers = ChatStoreService.readArray(await this.request(MethodName.ProviderList, null), Provider.fromJson);
      const orders = ChatStoreService.readArray(await this.request(MethodName.AccountOrderList, null), AccountOrder.fromJson);
      const signIns = ProviderSignIns.fromJson(await this.request(MethodName.ProviderSignInList, null));
      const teammates = ChatStoreService.readArray(await this.request(MethodName.TeammateList, null), Teammate.fromJson);
      const used = UsedTeammatesPayload.fromJson(await this.request(MethodName.UsedTeammateList, null));
      const [listed, listedAttached, listedWaits] = await Promise.all([this.request(MethodName.ProjectList, null), this.request(MethodName.AttachedFolderList, null),
        this.request(MethodName.ModelListWaitList, null)]);
      const waits = ChatStoreService.readArray(listedWaits, ModelListSource.fromJson);
      const listings = ChatStoreService.readArray(listed, ProjectListing.fromJson);
      const attached = ChatStoreService.readArray(listedAttached, AttachedFolderState.fromJson);
      const projects = listings.map(t => t.project);
      const show = (): void => {
        this.setProviders(providers);
        this.accountOrdersSignal.set(orders);
        this.runningSignInsSignal.set(new Set(signIns.providerIds));
        this.modelListWaitsSignal.set(new Set(waits.map(t => t.key)));
        this.setTeammates(teammates);
        this.usedTeammatesSignal.set(used.teammateIds);
        this.projectsSignal.set(projects);
        this.missingFoldersSignal.set(new Set(listings.filter(t => t.folderMissing).map(t => t.project.id)));
        this.missingAttachedFoldersSignal.set(new Set(attached.filter(t => t.folderMissing).map(t => t.folder)));
      };
      const readings = [...projects.map(t => t.id), null].map(t => this.chatListReading(t));
      await Promise.all(readings.map(t => t.readFirstAsync()));
      if (!this.loadedSignal() && !this.disposed && readings.some(t => !t.isWhole)) {
        show();
        this.showFirstChats(readings);
      }
      await Promise.all(readings.map(t => t.readRestAsync()));
      const conversations = new Map(readings.map(t => [t.projectId, t.chats.filter(u => u.projectId === t.projectId)]));
      const open = ChatStoreService.readArray(await this.request(MethodName.MessageListOpen, null), Message.fromJson);
      const approvals = await this.readApprovals(MethodName.ApprovalListPending, t => new ApprovalPendingParams(t).toJson(), []);
      const resyncing = !this.loadedSignal() || this.resyncRequested;
      const installations = resyncing
        ? ChatStoreService.readArray(await this.request(MethodName.ProviderKindInstallationList, null), ProviderKindInstallation.fromJson) : null;
      if (this.disposed)
        return;
      show();
      if (!Object.isNull(installations))
        this.installationsSignal.set(ChatStoreService.keyed(installations, t => t.kind));
      const dropped = this.chatsOutside(conversations);
      this.conversationsByProjectSignal.set(ChatStoreService.withChats(conversations, dropped));
      const checks = await Promise.all(dropped.filter(t => !t.isArchived).map(t => this.readConversation(t.id).catch((u: unknown) => u)));
      this.replaceWorking(open, ChatStoreService.messagesOf(events));
      this.thinkingSignal.update(t => new Set([...t].filter(u => this.workingSignal().has(u))));
      this.savingCheckpointSignal.update(t => resyncing ? new Set() : new Set([...t].filter(u => this.workingSignal().has(u))));
      this.compactingSignal.update(t => resyncing ? new Set() : new Set([...t].filter(u => this.workingSignal().has(u))));
      this.retryingSignal.update(t => resyncing ? new Map() : new Map([...t].filter(([u]) => this.workingSignal().has(u))));
      const asked = new Set(approvals.map(t => t.id));
      this.approvalsSignal.update(t => t.filter(u => u.status !== ApprovalStatus.Pending || asked.has(u.id)));
      this.upsertListedApprovals(approvals);
      this.markWaitingTabs();
      this.replaySnapshot(events);
      this.loadedSignal.set(true);
      this.endLoadWaits();
      void this.loadUsage();
      void this.readArchive().catch((error: unknown) => ChatStoreService.rethrowUnlessRead(error));
      const selected = this.findConversation(this.selectedConversationId());
      if (!Object.isNull(selected) && this.requestedConversationId === selected.id)
        this.selectedProjectIdSignal.set(selected.projectId);
      else if (Object.isNull(selected) && !Object.isNull(this.selectedConversationId()))
        this.deselectConversation();
      if (!projects.some(t => t.id === this.selectedProjectId()))
        this.selectedProjectIdSignal.set(null);
      for (const id of this.positions.keys())
        if (!this.hasConversation(id))
          this.positions.delete(id);
      for (const id of this.messageIndexes.keys())
        if (!this.hasConversation(id))
          this.messageIndexes.delete(id);
      for (const id of this.sourceChoices.keys())
        if (!this.hasConversation(id))
          this.sourceChoices.delete(id);
      if (!Object.isNull(selected))
        await this.loadMembers(selected.id);
      const setAside = this.findConversation(this.setAsideConversationIdSignal());
      if (!Object.isNull(setAside))
        await this.loadMembers(setAside.id);
      for (const id of new Set(this.keptMembers))
        if (id !== selected?.id && id !== setAside?.id && this.hasConversation(id))
          await this.loadMembers(id);
      const failure = checks.find(t => !Object.isUndefined(t));
      if (!Object.isUndefined(failure))
        throw failure;
    }
    finally {
      this.snapshots.delete(events);
    }
  }

  private beginSnapshot(): Map<string, Event> {
    const events = new Map<string, Event>();
    this.snapshots.add(events);
    return events;
  }

  private static mark(missingSignal: WritableSignal<ReadonlySet<string>>, key: string, missing: boolean): void {
    const marked = new Set(missingSignal());
    if (missing)
      marked.add(key);
    else
      marked.delete(key);
    missingSignal.set(marked);
  }

  private captureEvent(event: Event, key: string): void {
    for (const snapshot of this.snapshots) {
      snapshot.delete(key);
      snapshot.set(key, event);
    }
  }

  private forgetEvent(key: string): void {
    for (const snapshot of this.snapshots)
      snapshot.delete(key);
  }

  private replaySnapshot(events: Map<string, Event>): void {
    this.snapshots.delete(events);
    const mark = (event: Event): boolean => ChatStoreService.REPLY_MARK_EVENTS.includes(event.name);
    for (const event of [...events.values()].sort((left, right) => Number(mark(left)) - Number(mark(right))))
      this.apply(event);
  }

  private settleOpening(conversationId: string): void {
    if (this.openingConversationIdSignal() === conversationId)
      this.markOpening(null);
  }

  private markOpening(conversationId: string | null): void {
    const previous = this.openingWindow;
    const conversation = this.findConversation(conversationId);
    this.openingConversationIdSignal.set(conversationId);
    this.openingWindow = Object.isNull(conversation) ? null : this.holdWindow(conversation.id);
    if (!Object.isNull(this.openingWindow))
      this.waitLoaded(this.openingWindow).catch(ChatStoreService.rethrowUnlessRead);
    if (!Object.isNull(previous))
      this.releaseWindow(previous);
  }

  private async showProject(projectId: string): Promise<void> {
    this.markOpening(null);
    const shown = this.findConversation(this.shownConversationId());
    this.setAsideConversationIdSignal.set(Object.isNull(shown) || shown.projectId === projectId ? null : shown.id);
    this.selectedProjectIdSignal.set(projectId);
    this.deselectConversation();
    const first = this.conversationsOf(projectId)[0];
    if (!Object.isUndefined(first))
      await this.loadMessages(first.id);
  }

  private stopThinking(messageId: string): void {
    if (!this.thinkingSignal().has(messageId))
      return;
    this.thinkingSignal.update(t => {
      const next = new Set(t);
      next.delete(messageId);
      return next;
    });
  }

  private stopSavingCheckpoint(messageId: string): void {
    if (!this.savingCheckpointSignal().has(messageId))
      return;
    this.savingCheckpointSignal.update(t => {
      const next = new Set(t);
      next.delete(messageId);
      return next;
    });
  }

  private stopCompacting(messageId: string): void {
    if (!this.compactingSignal().has(messageId))
      return;
    this.compactingSignal.update(t => {
      const next = new Set(t);
      next.delete(messageId);
      return next;
    });
  }

  private stopRetrying(messageId: string): void {
    if (!this.retryingSignal().has(messageId))
      return;
    this.retryingSignal.update(t => {
      const next = new Map(t);
      next.delete(messageId);
      return next;
    });
  }

  private learnTerminals(messages: readonly Message[]): void {
    const naming = messages.filter(t => HiddenKeys.namesIn([t]).size > 0);
    if (naming.length > 0)
      this.terminalNamesSignal.update(t => {
        const next = new Map(t);
        for (const message of naming)
          next.set(message.chatId, HiddenKeys.namesIn([message], next.get(message.chatId)));
        return next;
      });
  }

  private terminalRevisionOf(conversationId: string): number {
    return this.terminalRevisions.get(conversationId) ?? 0;
  }

  private forgetTerminals(conversationId: string): void {
    this.terminalRevisions.set(conversationId, this.terminalRevisionOf(conversationId) + 1);
    for (const messageId of ChatStoreService.where(this.namedReplies, t => t === conversationId).keys())
      this.namedReplies.delete(messageId);
    this.terminalNamesSignal.update(t => ChatStoreService.where(t, (_, u) => u !== conversationId));
  }

  private trackWorking(message: Message): void {
    const active = ChatStoreService.ACTIVE_STATUSES.includes(message.status);
    if (!active) {
      this.stopThinking(message.id);
      this.stopSavingCheckpoint(message.id);
      this.stopCompacting(message.id);
      this.stopRetrying(message.id);
    }
    if (!active && !this.workingSignal().has(message.id))
      return;
    const next = new Map(this.workingSignal());
    if (active)
      next.set(message.id, message);
    else
      next.delete(message.id);
    this.setWorking(next);
    if (active)
      return;
    this.learnTerminals([message]);
    for (const watcher of this.replyEndWatchers)
      watcher(message);
  }

  private waitingRepliesOf(conversationId: string): readonly string[] {
    const chats = this.replyChatsSignal();
    return this.waitingReplies().filter(t => chats.get(t) === conversationId);
  }

  private learnChats(chats: ReadonlyMap<string, string>): void {
    const learned = ChatStoreService.where(chats, (_, t) => !this.replyChatsSignal().has(t));
    if (learned.size > 0)
      this.replyChatsSignal.update(t => {
        const next = new Map(t);
        learned.forEach((conversationId, messageId) => next.set(messageId, conversationId));
        return next;
      });
    this.markWaitingTabs();
  }

  private learnTeammates(replies: readonly Message[]): void {
    const learned = replies.filter(t => !this.replyTeammatesSignal().has(t.id));
    if (learned.length > 0)
      this.replyTeammatesSignal.update(t => {
        const next = new Map(t);
        for (const reply of learned)
          next.set(reply.id, reply.teammateId);
        return next;
      });
  }

  private resolveChat(messageId: string): void {
    if ((this.replyChatsSignal().has(messageId) && this.replyTeammatesSignal().has(messageId)) || this.resolvingChats.has(messageId))
      return;
    this.resolvingChats.add(messageId);
    void this.request(MethodName.MessageSummary, new MessageIdParams(messageId).toJson())
      .then(value => {
        if (Object.isNull(value))
          return;
        const preview = ReplySummary.fromJson(value).preview;
        this.learnChats(new Map<string, string>().set(messageId, preview.chatId));
        this.learnTeammates([preview]);
      }, (error: unknown) => ChatStoreService.rethrowUnlessRead(error))
      .finally(() => this.resolvingChats.delete(messageId));
  }

  private replaceWorking(open: readonly Message[], live: readonly Message[]): void {
    const heard = ChatStoreService.keyed(live, t => t.id);
    const working = ChatStoreService.keyed(open.filter(t => ChatStoreService.ACTIVE_STATUSES.includes(heard.get(t.id)?.status ?? t.status)), t => t.id);
    const left = [...this.workingSignal().keys()].filter(t => !working.has(t) && !heard.has(t));
    this.setWorking(working);
    for (const message of working.values())
      this.completeLater(message);
    for (const messageId of left)
      void this.request(MethodName.MessageSummary, new MessageIdParams(messageId).toJson())
        .then(value => this.endedOf(value), ChatStoreService.rethrowUnlessRead);
  }

  private endedOf(summary: JsonValue): void {
    const ended = Object.isNull(summary) ? null : ReplySummary.fromJson(summary).preview;
    if (Object.isNull(ended) || ChatStoreService.ACTIVE_STATUSES.includes(ended.status))
      return;
    for (const watcher of this.replyEndWatchers)
      watcher(ended);
  }

  private setWorking(working: ReadonlyMap<string, Message>): void {
    this.learnChats(ChatStoreService.mapped([...working.values()], t => t.id, t => t.chatId));
    this.learnTeammates([...working.values()]);
    this.learnTerminals([...this.workingSignal().values()].filter(t => !working.has(t.id)));
    this.workingSignal.set(working);
    ChatStoreService.markTabs(this.workingTabs, new Set([...working.values()].map(t => t.chatId)),
      t => this.context.markWorking(Resources.conversationDocumentName, t));
    this.markWaitingTabs();
  }

  private updateApprovals(change: (approvals: readonly Approval[]) => readonly Approval[]): void {
    this.approvalsSignal.update(change);
    this.markWaitingTabs();
  }

  private markWaitingTabs(): void {
    const chats = untracked(this.replyChatsSignal);
    const waiting = untracked(this.waitingReplies).map(t => chats.get(t)).filter(t => Object.isString(t));
    ChatStoreService.markTabs(this.waitingTabs, new Set(waiting), t => this.context.markWaiting(Resources.conversationDocumentName, t));
  }

  private static markTabs(marks: Map<string, () => void>, conversationIds: ReadonlySet<string>, mark: (conversationId: string) => () => void): void {
    marks.forEach((clear, conversationId) => {
      if (conversationIds.has(conversationId))
        return;
      clear();
      marks.delete(conversationId);
    });
    for (const conversationId of conversationIds)
      if (!marks.has(conversationId))
        marks.set(conversationId, mark(conversationId));
  }

  private watchMessage(message: Message): void {
    this.watchedMessages?.set(message.id, message);
    this.trackWorking(message);
  }

  private readWorking(): Promise<boolean> {
    const seen = new Map<string, Message>();
    this.watchedMessages = seen;
    return this.attempt(async () => {
      const open = ChatStoreService.readArray(await this.request(MethodName.MessageListOpen, null), Message.fromJson);
      if (this.watchedMessages !== seen || this.watchSubscriptions.length === 0)
        return;
      this.replaceWorking(open, [...seen.values()]);
      for (const message of seen.values())
        this.trackWorking(message);
    }, this.loadFailed(Resources.workingLoad, Resources.workingNotLoaded, null, () => this.readWorking())).then(t => {
      if (t)
        this.markLoaded(Resources.workingLoad);
      return t;
    }).finally(() => {
      if (this.watchedMessages === seen)
        this.watchedMessages = null;
    });
  }

  private unwatch(): void {
    for (const unsubscribe of this.watchSubscriptions)
      unsubscribe();
    this.watchSubscriptions = [];
  }

  private storeConversation(conversation: Chat): void {
    const folders = this.linkedFoldersKeyOf(conversation.id);
    this.conversationsByProjectSignal.update(t => {
      const next = new Map(t);
      next.forEach((listed, projectId) => {
        if (projectId !== conversation.projectId && listed.some(u => u.id === conversation.id))
          next.set(projectId, listed.filter(u => u.id !== conversation.id));
      });
      next.set(conversation.projectId, ChatStoreService.upsert(next.get(conversation.projectId) ?? [], conversation));
      return next;
    });
    if (this.linkedFoldersKeyOf(conversation.id) !== folders) {
      this.linkedFiles.delete(conversation.id);
      this.linkedFolders.delete(conversation.id);
    }
    if (this.selectedConversationId() === conversation.id)
      this.selectedProjectIdSignal.set(conversation.projectId);
  }

  private organizations(): readonly Organization[] {
    return untracked(() => OrganizationCatalog.of(this.context)).organizations();
  }

  private findConversation(conversationId: string | null): Chat | null {
    if (Object.isNull(conversationId))
      return null;
    for (const conversations of this.conversationsByProjectSignal().values()) {
      const found = conversations.find(t => t.id === conversationId);
      if (!Object.isUndefined(found))
        return found;
    }
    return null;
  }

  private loadMessages(conversationId: string): Promise<void> {
    if (conversationId !== this.messageShowConversationId)
      this.leaveMessageAsked();
    const loading = this.readMessages(conversationId);
    this.selecting = loading.then(() => true, () => false);

    return loading;
  }

  private async readMessages(conversationId: string): Promise<void> {
    const generation = ++this.selectionGeneration;
    this.requestedConversationId = conversationId;
    this.forgetMembersKnown(conversationId);
    this.selectedConversationIdSignal.set(conversationId);
    this.announceShown();
    const window = this.holdWindow(conversationId);
    this.holdRequested(window);
    const isLoaded = await this.waitLoaded(window);
    if (generation === this.selectionGeneration ? !isLoaded : !this.keptMembers.includes(conversationId))
      return;
    await ChatStoreService.settleAll([this.loadMembers(conversationId), this.loadWaiting(conversationId)]);
    if (generation !== this.selectionGeneration)
      return;
    const conversation = this.findConversation(conversationId);
    if (Object.isNull(conversation)) {
      this.deselectConversation();
      return;
    }
    this.settleOpening(conversationId);
    this.selectedProjectIdSignal.set(conversation.projectId);
    if (this.requestedWindow !== window)
      return;
    this.requestedWindow = null;
    this.holdSelected(window);
  }

  private heldHistories(): readonly ConversationHistorySource[] {
    return [...this.windowsSignal().values()].map(t => t.history()).filter(t => !Object.isNull(t));
  }

  private opensSteps(message: Message): boolean {
    const index = this.messageIndexes.get(message.chatId);
    const choices = this.sourceChoices.get(message.chatId);
    const opened = (id: string): boolean => index?.find(id)?.controls?.opensSteps(ChatDetails.openFailedSteps()) === true
      || choices?.opens(id) === true;
    return opened(message.id) || this.steersSignal().some(t => FormatterService.steeredIntoOf(t) === message.id && opened(t.id));
  }

  private windowOf(conversationId: string | null): ConversationWindow | null {
    return Object.isNull(conversationId) ? null : this.windowsSignal().get(conversationId) ?? null;
  }

  private holdWindow(conversationId: string): ConversationWindow {
    const held = this.windowsSignal().get(conversationId);
    const window = held ?? new ConversationWindow(conversationId);
    if (Object.isUndefined(held))
      this.windowsSignal.update(t => new Map(t).set(conversationId, window));
    window.holders += 1;
    return window;
  }

  private releaseWindow(window: ConversationWindow): void {
    window.holders -= 1;
    if (window.holders > 0 || this.windowsSignal().get(window.conversationId) !== window)
      return;
    window.generation += 1;
    window.loading = null;
    WorkCheckStoreService.leave(this.context, window.conversationId);
    this.linkedFolders.delete(window.conversationId);
    this.linkedFiles.delete(window.conversationId);
    this.approvalSignals.clear();
    this.steerSignals.clear();
    this.askedSignals.clear();
    this.markLoaded(Resources.formatNoticeKey(Resources.chatLoad, window.conversationId));
    this.windowsSignal.update(t => {
      const next = new Map(t);
      next.delete(window.conversationId);
      return next;
    });
  }

  private holdRequested(window: ConversationWindow | null): void {
    const previous = this.requestedWindow;
    this.requestedWindow = window;
    if (!Object.isNull(previous))
      this.releaseWindow(previous);
  }

  private holdSelected(window: ConversationWindow | null): void {
    const previous = this.selectedWindow;
    this.selectedWindow = window;
    if (!Object.isNull(previous))
      this.releaseWindow(previous);
  }

  private holdsItself(conversationId: string): boolean {
    return [this.requestedWindow, this.selectedWindow].some(t => t?.conversationId === conversationId);
  }

  private async waitLoaded(window: ConversationWindow): Promise<boolean> {
    while (!window.isLoaded()) {
      if (!this.isHeld(window))
        return false;
      await (window.loading ?? this.loadWindow(window));
    }
    return this.isHeld(window);
  }

  private loadWindow(window: ConversationWindow): Promise<boolean> {
    const loading = this.readWindow(window);
    const clear = (): void => {
      if (window.loading === loading)
        window.loading = null;
    };
    window.loading = loading;
    loading.then(clear, clear);
    return loading;
  }

  private async readWindow(window: ConversationWindow): Promise<boolean> {
    const generation = ++window.generation;
    const conversationId = window.conversationId;
    const events = this.beginSnapshot();
    try {
      const position = this.positions.get(conversationId);
      const [page, listed] = await Promise.all([
        Object.isUndefined(position) || position.isFollowing ? this.fetchView(conversationId, null, null)
          : this.fetchView(conversationId, position.sequence + 1, position.sequence),
        this.readApprovals(MethodName.ApprovalList, t => new ApprovalListParams(conversationId, t).toJson(), []),
        WorkCheckStoreService.of(this.context).openAsync(conversationId)
      ]);
      if (!this.isCurrent(window, generation))
        return false;
      const found = !Object.isUndefined(position) && page.messages.some(t => t.id === position.messageId);
      if (!Object.isUndefined(position) && !found)
        this.dropPosition(conversationId, position);
      window.pendingPosition.set(found ? position : null);
      this.setHistory(window, page);
      window.isLoaded.set(true);
      this.markLoaded(Resources.formatNoticeKey(Resources.chatLoad, conversationId));
      this.learnChats(ChatStoreService.mapped(listed, t => t.messageId, () => conversationId));
      this.learnTeammates(page.messages.filter(t => listed.some(u => u.messageId === t.id)));
      this.upsertListedApprovals(listed);
      for (const message of page.messages)
        this.trackWorking(message);
      this.replaySnapshot(events);
      return true;
    }
    finally {
      this.snapshots.delete(events);
    }
  }

  private leaveMessageAsked(): number {
    this.endLoadWaits();
    return ++this.messageShowTicket;
  }

  private endLoadWaits(): void {
    this.loadWaiters.splice(0).forEach(t => t());
  }

  private async openAtMessageAsync(conversationId: string, show: () => Promise<void>): Promise<void> {
    const shown = this.leaveMessageAsked();
    this.messageShowConversationId = conversationId;
    this.messageShowCut = Number.POSITIVE_INFINITY;
    const ticket = ++this.messageOpenTicket;
    this.messageOpenConversationId = conversationId;
    try {
      if (!this.hasConversation(conversationId))
        await this.confirmConversation(conversationId);
      if (!this.hasConversation(conversationId) && !this.isDeleted(conversationId) && shown === this.messageShowTicket && !this.loadedSignal()) {
        await new Promise<void>(resolve => this.loadWaiters.push(resolve));
        if (shown === this.messageShowTicket)
          await this.confirmConversation(conversationId);
      }
      if (shown !== this.messageShowTicket)
        return;
      await this.selectConversation(conversationId);
      if (shown === this.messageShowTicket)
        await show();
    }
    finally {
      if (ticket === this.messageOpenTicket)
        this.messageOpenConversationId = null;
    }
  }

  private async showFoundAsync(focus: MessageFocus): Promise<void> {
    if (focus.conversationId === this.selectedConversationId() && this.isHistoryLoaded(focus.conversationId))
      await this.focusFoundAsync(this.messageShowTicket, focus);
  }

  private async focusFoundAsync(ticket: number, focus: MessageFocus): Promise<void> {
    let sequence: number | null;
    do {
      this.messageShowCut = Number.POSITIVE_INFINITY;
      sequence = this.historyOf(focus.conversationId)?.find(focus.messageId)?.sequence ?? await this.findPlaceAsync(ticket, focus);
      if (Object.isNull(sequence) || ticket !== this.messageShowTicket)
        return;
    }
    while (sequence >= this.messageShowCut);
    this.focusMessage(focus.withSequence(sequence));
  }

  private async findPlaceAsync(ticket: number, { conversationId, messageId }: MessageFocus): Promise<number | null> {
    try {
      const summary = await this.request(MethodName.MessageSummary, new MessageIdParams(messageId).toJson());
      if (!Object.isNull(summary))
        return ReplySummary.fromJson(summary).preview.sequence;
      if (ticket === this.messageShowTicket)
        this.reportNotice(ChatAction.ShowMessage, conversationId, Resources.foundMessageGone, conversationId);
    }
    catch (error) {
      ChatStoreService.rethrowUnlessRead(error);
      if (ticket === this.messageShowTicket)
        this.reportFailure(ChatAction.ShowMessage, conversationId, ChatStoreService.messageOf(error), conversationId);
    }
    return null;
  }

  private async readLatest(window: ConversationWindow, generation: number, isWanted: () => boolean): Promise<boolean> {
    const events = this.beginSnapshot();
    try {
      const page = await this.fetchView(window.conversationId, null, null);
      if (!isWanted() || !this.isCurrent(window, generation))
        return false;
      this.rememberPage(window, page);
      window.pendingPosition.set(null);
      const source: ConversationHistorySource = new ConversationHistorySource(page,
        (start, end, abort, read) => this.readHistoryAsync(window, source, start, end, abort, read),
        t => this.keepRead(window, source, t));
      window.history.set(source);
      this.completeRests(window, source, page.messages);
      for (const message of page.messages)
        this.trackWorking(message);
      this.replaySnapshot(events);
      return true;
    }
    finally {
      this.snapshots.delete(events);
    }
  }

  private isHeld(window: ConversationWindow): boolean {
    return !this.disposed && this.windowsSignal().get(window.conversationId) === window;
  }

  private isCurrent(window: ConversationWindow, generation: number): boolean {
    return this.isHeld(window) && window.generation === generation;
  }

  private fetchView(conversationId: string, beforeSequence: number | null, afterSequence: number | null, limit: number = Resources.joinedRepliesReach,
    abort: AbortSignal = new AbortController().signal): Promise<MessagePage> {
    return this.learnPage(conversationId, () => this.readPage(new MessagePageParams(conversationId, beforeSequence, afterSequence, limit, false, true), abort));
  }

  private fetchPage(conversationId: string, beforeSequence: number | null, afterSequence: number | null,
    limit: number = Resources.messagePageSize): Promise<MessagePage> {
    const params = new MessagePageParams(conversationId, beforeSequence, afterSequence, limit);
    return this.learnPage(conversationId, () => this.readPage(params, new AbortController().signal));
  }

  private fetchBlock(conversationId: string, beforeSequence: number, limit: number, abort: AbortSignal): Promise<MessagePage> {
    return this.learnPage(conversationId, () => this.readFilled(conversationId, beforeSequence, limit, abort));
  }

  private async readFilled(chatId: string, beforeSequence: number, limit: number, abort: AbortSignal): Promise<MessagePage> {
    let page = await this.readPage(new MessagePageParams(chatId, beforeSequence, null, limit, true, true), abort);
    for (let first = page.messages[0]; page.messages.length < limit && page.hasEarlier && !Object.isUndefined(first); first = page.messages[0]) {
      const next = await this.readPage(new MessagePageParams(chatId, first.sequence, null, limit - page.messages.length, true, true), abort);
      if (next.messages.length === 0)
        break;
      page = new MessagePage([...next.messages, ...page.messages], next.hasEarlier, page.hasLater, Math.max(page.count, next.count));
    }
    return page;
  }

  private async learnPage(conversationId: string, read: () => Promise<MessagePage>): Promise<MessagePage> {
    const revision = this.terminalRevisionOf(conversationId);
    const pageRead = new PageRead(conversationId);
    this.pageReads.add(pageRead);
    const page = await read().finally(() => this.pageReads.delete(pageRead));
    if (this.isDeleted(conversationId))
      return page;
    this.learnReplies(pageRead.remainingOf(page.messages));
    if (this.terminalRevisionOf(conversationId) === revision)
      this.learnTerminals(page.messages);
    return page;
  }

  private learnChanged(messages: readonly Message[]): void {
    for (const read of this.pageReads)
      read.overtake(messages);
    this.learnReplies(messages);
  }

  private learnReplies(messages: readonly Message[]): void {
    this.learnedMessages.remember(messages);
    this.chatContextsSignal.update(t => messages.reduce((all, message) => ChatContext.merge(all, ChatContext.ofMessage(message)), t));
    this.chatSpeedsSignal.update(t => messages.reduce((all, message) => ChatSpeed.merge(all, ChatSpeed.ofMessage(message)), t));
    this.chatThreadsSignal.update(t => messages.reduce((all, message) => ChatThread.merge(all, ChatThread.ofMessage(message)), t));
    this.replySessionsSignal.update(t => messages.reduce((all, message) => ReplySession.merge(all, message), t));
    this.lastRepliesSignal.update(t => messages.reduce((all, message) => LastReply.merge(all, LastReply.ofMessage(message)), t));
    this.rememberSessionResets(messages);
    this.rememberSteers(messages);
  }

  private async readRestAsync(message: Message): Promise<Message> {
    let details = message.details;
    let before = ChatStoreService.contiguousStartOf(details);
    const shortensSteps = !Object.isNull(message.endedAt);
    for (let read = message; read.hasEarlierDetails;) {
      const value = await this.request(MethodName.MessageDetailsPage, new MessageDetailsPageParams(message.id, before, shortensSteps).toJson());
      if (Object.isNull(value))
        break;
      read = Message.fromJson(value);
      details = ChatStoreService.mergedDetails(read.details, details);
      const first = read.details.at(0);
      before = Object.isUndefined(first) ? before : first.sequence;
    }
    return message.withDetails(details);
  }

  private withHeldDetails(message: Message): Message {
    const held = message.hasEarlierDetails ? this.heldMessage(message) : null;
    return Object.isNull(held) ? message : ClippedContentService.of(this.context).following(held,
      message.withDetails(ChatStoreService.mergedDetails(held.details, message.details), true).withFiles(message.files));
  }

  private heldMessage(message: Message): Message | null {
    return this.windowOf(message.chatId)?.history()?.find(message.id) ?? this.workingSignal().get(message.id) ?? null;
  }

  public completeShown(messages: readonly Message[], isAgain: boolean = false): void {
    if (isAgain)
      this.forgetUnreadRests(t => messages.some(u => u.id === t));
    const [first] = messages;
    const window = Object.isUndefined(first) ? null : this.windowOf(first.chatId);
    const source = window?.history() ?? null;
    if (!Object.isNull(window) && !Object.isNull(source))
      void this.completeRestsInTurnAsync(window, source, messages.filter(t => !this.hasUnreadRest(t.id) && !this.completingMessages.has(t.id)));
  }

  private forgetUnreadRests(isForgotten: (messageId: string) => boolean): void {
    this.unreadRestsSignal.update(t => new Set([...t].filter(u => !isForgotten(u))));
  }

  private completeRests(window: ConversationWindow, source: ConversationHistorySource, messages: readonly Message[]): void {
    void this.completeRestsInTurnAsync(window, source, messages.filter(t => !SentMessage.staysInLine(t)));
  }

  private async completeRestsInTurnAsync(window: ConversationWindow, source: ConversationHistorySource, messages: readonly Message[]): Promise<void> {
    const waiting = new Set(window.rests.map(t => t.id));
    window.rests.push(...messages.filter(t => t.hasEarlierDetails && !waiting.has(t.id)));
    if (window.isReadingRests)
      return;
    window.isReadingRests = true;
    try {
      for (let next = this.takeRest(window, source); !Object.isNull(next) && this.isHeld(window); next = this.takeRest(window, source))
        await this.readRestLater(next, next);
    }
    finally {
      window.isReadingRests = false;
    }
  }

  private keepRead(window: ConversationWindow, source: ConversationHistorySource, messages: readonly Message[]): void {
    this.completeRests(window, source, messages);
    this.stepTexts.schedule();
  }

  private takeRest(window: ConversationWindow, source: ConversationHistorySource): Message | null {
    const waiting = window.rests.splice(0).map(t => this.heldMessage(t)).filter(t => !Object.isNull(t)).filter(t => t.hasEarlierDetails)
      .toSorted((a, b) => source.distanceOf(a.sequence) - source.distanceOf(b.sequence) || b.sequence - a.sequence);
    const [next] = waiting;
    if (Object.isUndefined(next))
      return null;
    window.rests.push(...waiting.slice(1));
    return next;
  }

  private completeLater(message: Message): void {
    const start = message.hasEarlierDetails ? this.heldMessage(message) : null;
    if (!Object.isNull(start))
      void this.readRestLater(message, start);
  }

  private readRestLater(message: Message, start: Message): Promise<void> {
    if (this.completingMessages.has(message.id)) {
      this.recompletingMessages.add(message.id);
      return Promise.resolve();
    }
    this.completingMessages.add(message.id);
    return this.readRestAsync(start)
      .then(read => {
        const held = this.heldMessage(read);
        if (Object.isNull(held) || !held.hasEarlierDetails)
          return;
        const whole = ClippedContentService.of(this.context).following(held, held.withDetails(ChatStoreService.mergedDetails(read.details, held.details),
          this.recompletingMessages.has(message.id)).withFiles(held.files));
        this.trackWorking(whole);
        this.upsertMessage(whole);
        this.learnReplies([whole]);
        this.learnTerminals([whole]);
      }, (error: unknown) => {
        ChatStoreService.rethrowUnlessRead(error);
        this.unreadRestsSignal.update(t => new Set([...t, message.id]));
      })
      .finally(() => {
        this.completingMessages.delete(message.id);
        if (this.recompletingMessages.delete(message.id))
          this.completeLater(message);
      });
  }

  private async readPage(params: MessagePageParams, abort: AbortSignal): Promise<MessagePage> {
    const page = MessagePage.fromJson(await this.request(MethodName.MessagePage, params.toJson(), abort));
    this.windowOf(params.chatId)?.rememberAsked(page.askedReplyIds);
    return page;
  }

  private setHistory(window: ConversationWindow, page: MessagePage): void {
    this.rememberPage(window, page);
    const history = window.history();
    const source: ConversationHistorySource = history ?? new ConversationHistorySource(page,
      (start, end, abort, read) => this.readHistoryAsync(window, source, start, end, abort, read),
      t => this.keepRead(window, source, t));
    if (Object.isNull(history))
      window.history.set(source);
    else {
      window.pendingPosition.set(null);
      this.forgetUnreadRests(t => window.holds(t));
      history.refresh(page);
    }
    this.completeRests(window, source, page.messages);
  }

  private async readHistoryAsync(window: ConversationWindow, source: ConversationHistorySource, start: number, end: number,
    abort: AbortSignal, read: HistoryRead): Promise<readonly Message[]> {
    const index = this.indexFor(window.conversationId);
    index.beginRead(start, end);
    let page: MessagePage;
    try {
      page = await window.reads.runAsync(start, abort, () => read === HistoryRead.Block
        ? this.fetchBlock(window.conversationId, end, end - start, abort)
        : this.fetchView(window.conversationId, read === HistoryRead.Earlier ? end : null, read === HistoryRead.Earlier ? null : start - 1, end - start, abort),
        () => source.isAskedIn(start, end));
    }
    finally {
      index.endRead(start, end);
    }
    if (read !== HistoryRead.Block)
      abort.throwIfAborted();
    const kept = page.messages.filter(t => t.sequence < source.length() && (source.heldAt(t.sequence)?.id ?? t.id) === t.id);
    if (this.isHeld(window) && kept.length > 0)
      this.rememberBlock(window, new MessagePage(kept, page.hasEarlier, page.hasLater, page.count));
    return page.messages;
  }

  private upsertMessage(message: Message): void {
    const window = this.windowOf(message.chatId);
    const history = window?.history() ?? null;
    if (Object.isNull(window) || Object.isNull(history))
      return;

    const index = this.indexFor(message.chatId);
    if (message.sequence === (index.entries.at(-1)?.sequence ?? -1) + 1) {
      index.rememberMessage(message);
      window.index.set(index.entries);
    }
    history.upsert(message);
    if (!Object.isNull(message.endedAt))
      this.stepTexts.schedule();
  }

  private rememberSessionResets(messages: readonly Message[]): void {
    for (const message of messages) {
      const reset = SessionResetNote.of(message);
      if (!Object.isNull(reset))
        this.sessionResetsSignal.update(t => SessionResetNote.merge(t, reset));
    }
  }

  private rememberSteers(messages: readonly Message[]): void {
    const steers = messages.filter(t => !Object.isNull(FormatterService.steeredIntoOf(t)));
    if (steers.length === 0)
      return;
    const ids = new Set(steers.map(t => t.id));
    this.steersSignal.update(t => [...t.filter(u => !ids.has(u.id)), ...steers].toSorted((a, b) => a.sequence - b.sequence));
  }

  private applyDeleted(conversationId: string, keepsTab: boolean = false): void {
    this.forgetContexts(conversationId);
    this.learnedMessages.removeFrom(conversationId, 0);
    const chats = this.replyChatsSignal();
    this.updateApprovals(t => t.filter(u => u.status !== ApprovalStatus.Pending || chats.get(u.messageId) !== conversationId));
    this.steersSignal.update(t => t.filter(u => u.chatId !== conversationId));
    this.conversationsByProjectSignal.update(t => {
      const next = new Map(t);
      t.forEach((conversations, projectId) => next.set(projectId, conversations.filter(u => u.id !== conversationId)));
      return next;
    });
    if (this.selectedConversationId() === conversationId || this.requestedConversationId === conversationId)
      this.deselectConversation();
    this.dismissUnsent(t => t === conversationId);
    const actions = [...ChatStoreService.where(this.actionChats, t => t === conversationId).keys()];
    for (const key of actions)
      this.actionChats.delete(key);
    this.notices.dismiss(Resources.chatActionFailedNotice, t => actions.includes(t));
    this.markLoaded(Resources.formatNoticeKey(Resources.chatLoad, conversationId));
    this.forgetDeleted(conversationId, keepsTab);
  }

  private async readListedAsync(conversationId: string): Promise<void> {
    const conversation = Chat.fromJson(await this.request(MethodName.ChatRead, new ChatIdParams(conversationId).toJson()));
    if (Object.isNull(conversation.projectId) || untracked(this.projectsSignal).some(t => t.id === conversation.projectId))
      this.storeConversation(conversation);
  }

  private async readConversation(conversationId: string): Promise<void> {
    try {
      await this.readListedAsync(conversationId);
    }
    catch (error) {
      if (!ChatStoreService.isRefusalOver(error, ErrorCode.NotFound, conversationId))
        throw error;
      this.applyDeleted(conversationId);
    }
  }

  private forgetDeleted(conversationId: string, keepsTab: boolean = false): void {
    this.deletedSignal.update(t => new Set(t).add(conversationId));
    this.forgetTerminals(conversationId);
    this.unfollowGone(conversationId, [], untracked(this.followedSignal));
    this.tellWaiting(conversationId);
    this.linkedFolders.delete(conversationId);
    this.linkedFiles.delete(conversationId);
    this.membersTickets.delete(conversationId);
    for (const watcher of this.deletionWatchers)
      watcher(conversationId);
    if (!keepsTab)
      this.context.forgetDocument(Resources.conversationDocumentName, conversationId);
  }

  private applyRewound(payload: ChatRewoundPayload): void {
    for (const read of this.pageReads)
      read.removeFrom(payload.chatId, payload.fromSequence);
    this.forgetContexts(payload.chatId);
    this.learnReplies(this.learnedMessages.removeFrom(payload.chatId, payload.fromSequence));
    this.forgetTerminals(payload.chatId);
    this.steersSignal.update(t => t.filter(u => u.chatId !== payload.chatId || u.sequence < payload.fromSequence));
    const focus = this.focus();
    if (focus?.conversationId === payload.chatId && focus.sequence >= payload.fromSequence)
      this.focusMessage(null);
    if (payload.chatId === this.messageShowConversationId)
      this.messageShowCut = Math.min(this.messageShowCut, payload.fromSequence);
    this.linkedFolders.delete(payload.chatId);
    this.linkedFiles.delete(payload.chatId);
    const index = this.messageIndexes.get(payload.chatId);
    index?.removeFrom(payload.fromSequence);
    const position = this.positions.get(payload.chatId);
    if (!Object.isUndefined(position) && position.sequence >= payload.fromSequence) {
      this.positions.delete(payload.chatId);
      this.unsavedPositions.delete(payload.chatId);
      this.droppedPositions.delete(payload.chatId);
      this.forgottenPositions.add(payload.chatId);
    }
    const window = this.windowOf(payload.chatId);
    if (Object.isNull(window))
      return;
    window.index.set(index?.entries ?? []);
    const pending = window.pendingPosition();
    if (!Object.isNull(pending) && pending.sequence >= payload.fromSequence)
      window.pendingPosition.set(null);
    const removedIds = new Set(window.history()?.removeFrom(payload.fromSequence));
    this.updateApprovals(t => t.filter(u => !removedIds.has(u.messageId)));
  }

  private applyMoved(conversationId: string, messages: readonly Message[]): void {
    for (const message of messages)
      this.trackWorking(message);
    this.learnChanged(messages);
    const position = this.positions.get(conversationId);
    if (!Object.isUndefined(position))
      this.positions.set(conversationId, position.placed(messages));
    const window = this.windowOf(conversationId);
    const history = window?.history() ?? null;
    if (Object.isNull(window) || Object.isNull(history))
      return;

    if (this.conversationsInViewSignal().includes(conversationId))
      for (const message of messages.filter(t => Object.isNull(history.find(t.id))))
        this.arrivedMessages.set(message.id, conversationId);
    window.pendingPosition.update(t => t?.placed(messages) ?? null);
    const index = this.indexFor(conversationId);
    index.place(messages);
    window.index.set(index.entries);
    history.place(messages);
  }

  private applyDetail(payload: DetailEventPayload): void {
    for (const window of this.windowsSignal().values()) {
      const history = window.history();
      const held = history?.find(payload.messageId) ?? null;
      if (Object.isNull(history) || Object.isNull(held))
        continue;
      history.upsert(ClippedContentService.of(this.context).withDetail(held, payload.detail));
      if (!Object.isNull(held.endedAt))
        this.stepTexts.schedule();
    }
  }

  private indexFor(conversationId: string): MessageIndex {
    let index = this.messageIndexes.get(conversationId);
    if (Object.isUndefined(index)) {
      index = new MessageIndex();
      this.messageIndexes.set(conversationId, index);
    }
    return index;
  }

  private rememberPage(window: ConversationWindow, page: MessagePage): void {
    this.stepTexts.schedule();
    const index = this.indexFor(window.conversationId);
    index.rememberPage(page);
    window.index.set(index.entries);
  }

  private rememberBlock(window: ConversationWindow, page: MessagePage): void {
    const index = this.indexFor(window.conversationId);
    index.rememberBlock(page);
    window.index.set(index.entries);
  }

  private upsertApproval(approval: Approval): void {
    for (const window of this.windowsSignal().values())
      if (window.holds(approval.messageId))
        window.rememberAsked([approval.messageId]);
    this.updateApprovals(t => approval.status === ApprovalStatus.Pending && t.some(u => u.id === approval.id && u.status !== ApprovalStatus.Pending)
      ? t : ChatStoreService.upsert(t, approval));
    if (approval.status === ApprovalStatus.Pending)
      this.resolveChat(approval.messageId);
    else {
      this.setAnswer(approval.id, null);
      for (const index of this.messageIndexes.values())
        index.find(approval.messageId)?.controls?.dropDraft(approval.id);
      this.waitingControls.dropDraft(approval.id);
      for (const choices of this.sourceChoices.values())
        choices.dropRequest(approval.id);
    }
  }

  private upsertListedApprovals(listed: readonly Approval[]): void {
    for (const approval of listed)
      this.upsertApproval(approval);
    this.updateApprovals(t => ChatStoreService.inListedOrder(t, listed));
  }

  private applySendKey(value: JsonValue | undefined): void {
    this.sendKeySignal.set(Object.values(SendKey).find(t => t === value) ?? SendKey.Enter);
  }

  private applyWhileReplying(value: JsonValue | undefined): void {
    this.whileReplyingSignal.set(Object.values(MessageDelivery).find(t => t === value) ?? MessageDelivery.Steer);
  }

  private setAnswer(approvalId: string, answer: ApprovalAnswer | null): void {
    if (Object.isNull(answer) && !this.answersSignal().has(approvalId))
      return;
    this.answersSignal.update(t => {
      const next = new Map(t);
      if (Object.isNull(answer))
        next.delete(approvalId);
      else
        next.set(approvalId, answer);
      return next;
    });
  }

  private async sendDecision(approvalId: string, optionId: string, answers: readonly QuestionAnswer[] | null = null): Promise<void> {
    try {
      this.upsertApproval(Approval.fromJson(await this.request(MethodName.ApprovalDecide, new ApprovalDecideParams(approvalId, optionId, answers).toJson())));
    }
    catch (error) {
      if (ChatStoreService.isRefusalOver(error, ErrorCode.Conflict, approvalId))
        this.refusedAnswersSignal.update(t => new Set([...t, approvalId]));
      const withdrawn = this.approvalsSignal().find(t => t.id === approvalId && t.status === ApprovalStatus.Pending
        && ChatStoreService.isRefusalOver(error, ErrorCode.Conflict, t.messageId));
      if (Object.isUndefined(withdrawn))
        throw error;
      this.upsertApproval(withdrawn.withCancellation(new Date().toISOString()));
    }
  }

  private async listReplyApprovals(conversationId: string, messageId: string): Promise<void> {
    const events = this.beginSnapshot();
    try {
      const listed = await this.readApprovals(MethodName.ApprovalList, t => new ApprovalListParams(conversationId, t, messageId).toJson(), []);
      this.learnChats(new Map([[messageId, conversationId]]));
      this.upsertListedApprovals(listed);
      this.replaySnapshot(events);
    }
    finally {
      this.snapshots.delete(events);
    }
  }

  private async followSignInTerminal(providerId: string, launchOf: TerminalLaunch | (() => Promise<TerminalLaunch>), report: (message: string) => void): Promise<void> {
    if (this.terminalSignInsSignal().has(providerId))
      return;
    this.unfinishedSignInsSignal.update(t => ChatStoreService.without(t, providerId));
    this.forgetSignInCommand(providerId);
    this.openSignInTerminalsSignal.update(t => new Set([...t, providerId]));
    const launch = (launchOf instanceof TerminalLaunch ? Promise.resolve(launchOf) : launchOf()).then(t => {
      this.signInCommandsSignal.update(u => new Map(u).set(providerId, t.command));
      return t;
    });
    const ended = await this.followProviderTerminal(this.terminalSignInsSignal, this.terminalStops, providerId, () => launch, report, AuthStatus.LoggedIn);
    this.forgetSignInCommand(providerId);
    this.openSignInTerminalsSignal.update(t => this.terminalSignInsSignal().has(providerId) ? t : new Set([...t].filter(u => u !== providerId)));
    if (ended !== false && this.providersSignal().some(t => t.id === providerId && t.enabled && t.authStatus !== AuthStatus.LoggedIn)) {
      const command = (await launch).command;
      this.unfinishedSignInsSignal.update(t => new Map(t).set(providerId, command));
    }
    if (ended === false && !this.disposed && !this.leavingProviders.has(providerId)
      && this.providersSignal().some(t => t.id === providerId && t.enabled && t.authStatus === AuthStatus.Unknown))
      await this.recheckSignIn(providerId);
  }

  private forgetSignInCommand(providerId: string): void {
    this.signInCommandsSignal.update(t => ChatStoreService.without(t, providerId));
  }

  private async followProviderTerminal(running: WritableSignal<ReadonlySet<string>>, stops: Map<string, () => Promise<void>>, providerId: string,
    launchOf: TerminalLaunch | (() => Promise<TerminalLaunch>), report: (message: string) => void, wanted: AuthStatus | null): Promise<boolean | null> {
    running.update(t => new Set([...t, providerId]));
    const launch = launchOf instanceof TerminalLaunch ? launchOf : launchOf();
    let waiting = true;
    const release = (): void => {
      if (waiting)
        running.update(t => new Set([...t].filter(u => u !== providerId)));
      waiting = false;
    };
    return await this.followTerminal(stops, providerId, launch, release, report, t => this.checkTerminalProvider(providerId, report, wanted, t));
  }

  private async followTerminal(stops: Map<string, () => Promise<void>>, key: string, launch: TerminalLaunch | Promise<TerminalLaunch>, release: () => void,
    report: (message: string) => void, lookAgain: (exitCode: number | null) => Promise<boolean>): Promise<boolean | null> {
    const earlier = stops.get(key);
    const open = (): Promise<LaunchedTerminal> => launch instanceof Promise ? launch.then(t => this.terminals.openAsync(this.context, t)) :
      this.terminals.openAsync(this.context, launch);
    let session: string | null = null;
    const opening = (Object.isUndefined(earlier) ? open() : earlier().then(open)).then(t => {
      session = t.sessionId;
      this.terminalSessionsSignal.update(u => new Map(u).set(key, t.sessionId));
      return t;
    });
    const stopped = new Promise<TerminalStep>(resolve => stops.set(key, async () => {
      resolve(TerminalStep.Stopped);
      await this.attempt(async () => {
        for (const settled of await Promise.allSettled([opening]))
          if (settled.status === "fulfilled")
            await settled.value.closeAsync();
      }, report);
    }));
    const stop = stops.get(key);
    let ended: boolean | null = false;
    try {
      await this.attempt(async () => {
        let step = await Promise.race([opening.then(t => ChatStoreService.stepOf(t)), stopped]);
        if (step === TerminalStep.CommandEnded) {
          if (await lookAgain(await (await opening).commandEnded)) {
            release();
            await (await opening).closeAsync();
            ended = true;
            return;
          }
          release();
          step = await Promise.race([opening.then(t => t.ended).then(() => TerminalStep.Ended), stopped]);
        }
        else if (step === TerminalStep.Ended)
          ended = null;
        if (step === TerminalStep.Ended)
          await lookAgain(null);
      }, report);
    }
    finally {
      if (stops.get(key) === stop)
        stops.delete(key);
      this.terminalSessionsSignal.update(t => t.get(key) === session ? ChatStoreService.without(t, key) : t);
      release();
    }
    return ended;
  }

  private async checkTerminalProvider(providerId: string, report: (message: string) => void, wanted: AuthStatus | null,
    exitCode: number | null): Promise<boolean> {
    if (this.disposed || this.leavingProviders.has(providerId) || !this.providersSignal().some(t => t.id === providerId && t.enabled))
      return false;
    if (Object.isNull(wanted) && !Object.isNull(exitCode) && exitCode !== 0)
      return false;
    const checked = await this.checkProvider(providerId, report);
    return Object.isNull(wanted) ? !Object.isNull(exitCode) : checked && this.providersSignal().find(t => t.id === providerId)?.authStatus === wanted;
  }

  private static stepOf(terminal: LaunchedTerminal): Promise<TerminalStep> {
    return Promise.race([terminal.commandEnded.then(t => Object.isNull(t) ? new Promise<TerminalStep>(() => undefined) : TerminalStep.CommandEnded),
      terminal.ended.then(() => TerminalStep.Ended)]);
  }

  private terminalLaunchOf(provider: Provider, opensTab: boolean): TerminalLaunch | null {
    const kind = this.kindsSignal().find(t => t.id === provider.kind);
    const profile = Object.isUndefined(kind) || kind.supportsSignIn ? null : kind.profile;
    const command = profile?.signInCommand ?? null;
    return Object.isNull(profile) || Object.isNull(command) ? null : new TerminalLaunch(provider.profileDir,
      ChatStoreService.profileEnvironment(profile, provider.profileDir), Resources.terminalSignInNotices.get(provider.kind) ?? Resources.terminalSignInNotice,
      Resources.formatTerminalSignInTitle(provider.label), command, opensTab, ChatStoreService.minimumRowsOf(opensTab),
      ChatStoreService.providerShellKinds());
  }

  private async signInOrFindTerminalLaunch(providerId: string, known: Provider | undefined, report: (message: string) => void,
    opensTab: boolean): Promise<TerminalLaunch | null> {
    const launch = Object.isUndefined(known) ? null : await this.agentTerminalLaunchOf(known, opensTab);
    if (!Object.isNull(launch))
      return launch;
    await this.attempt(async () => {
      const params = new ProviderIdParams(providerId);
      const provider = Provider.fromJson(await this.request(MethodName.ProviderSignIn, params.toJson()));
      this.setProviders(ChatStoreService.upsert(this.providersSignal(), provider));
    }, report);
    return null;
  }

  private async signInLaunchOf(providerId: string, launch: TerminalLaunch): Promise<TerminalLaunch> {
    let resolved = launch;
    await this.attempt(async () => {
      const answer = await this.request(MethodName.ProviderSignInCommand, new ProviderIdParams(providerId).toJson());
      if (!Object.isNull(answer)) {
        const command = ProviderSignInCommand.fromJson(answer);
        resolved = new TerminalLaunch(launch.folder, { ...launch.environment, ...command.environment }, launch.notice, launch.title, command.command, launch.opensTab,
          launch.minimumRows, launch.shellKinds);
      }
    }, (_, error) => ChatStoreService.rethrowUnlessRead(error));
    return resolved;
  }

  private async agentTerminalLaunchOf(provider: Provider, opensTab: boolean): Promise<TerminalLaunch | null> {
    let launch: TerminalLaunch | null = null;
    await this.attempt(async () => {
      const answer = await this.request(MethodName.ProviderSignInCommand, new ProviderIdParams(provider.id).toJson());
      if (!Object.isNull(answer)) {
        const command = ProviderSignInCommand.fromJson(answer);
        launch = new TerminalLaunch(provider.profileDir, command.environment, Resources.terminalSignInNotice, Resources.formatTerminalSignInTitle(provider.label),
          command.command, opensTab, ChatStoreService.minimumRowsOf(opensTab), ChatStoreService.providerShellKinds());
      }
    }, (_, error) => ChatStoreService.rethrowUnlessRead(error));
    return launch;
  }

  private signOutLaunchOf(provider: Provider): TerminalLaunch | null {
    const kind = this.kindsSignal().find(t => t.id === provider.kind);
    const profile = Object.isUndefined(kind) || kind.supportsSignOut || Object.isNull(kind.signOutCommand) ? null : kind.profile;
    const command = (kind?.signOutEndsWithCommand ? kind.signOutCommand : profile?.toolCommand) ?? null;
    const notice = kind?.signOutEndsWithCommand ? Resources.terminalSignOutCommandNotice : Resources.terminalSignOutNotice;
    return Object.isNull(profile) || Object.isNull(command) ? null : new TerminalLaunch(provider.profileDir,
      ChatStoreService.profileEnvironment(profile, provider.profileDir), notice, Resources.formatTerminalSignOutTitle(provider.label), command, true, null,
      ChatStoreService.providerShellKinds());
  }

  private static providerShellKinds(): readonly TerminalShellKind[] {
    return navigator.platform.startsWith(Resources.windowsPlatformPrefix) ? Resources.windowsProviderShellKinds : [];
  }

  private static minimumRowsOf(opensTab: boolean): number | null {
    return opensTab ? Resources.providerTerminalRows : null;
  }

  private static profileEnvironment(profile: ProviderProfile, folder: string): Record<string, string> {
    const separator = folder.includes(Resources.backslash) ? Resources.backslash : Resources.slash;
    const root = folder.endsWith(separator) ? folder.slice(0, -separator.length) : folder;
    const variables = JsonReader.fromValue(profile.signInVariables);
    const environment: Record<string, string> = profile.personFolders.some(t => ProfileFolderPath.isSame(t, folder)) ? {} : { [profile.variable]: folder };
    for (const name of Object.keys(profile.signInVariables))
      environment[name] = [root, ...variables.readString(name).split(Resources.slash)].join(separator);
    return { ...environment, ...profile.signInValues };
  }

  private stopIfRunning(messageIds: readonly string[]): Promise<void> {
    return ChatStoreService.unlessOverdue(async () => {
      const replies = ChatStoreService.readArray(await this.request(MethodName.RunningRepliesStop, new MessageIdsParams(messageIds).toJson()),
        Message.fromJson);
      for (const reply of replies)
        this.takeReply(reply);
    }, () => this.stopIfRunning(messageIds));
  }

  private takeReply(reply: Message): void {
    this.trackWorking(reply);
    this.upsertMessage(reply);
  }

  private async stopReply(messageId: string): Promise<boolean> {
    let isStopped = false;
    await ChatStoreService.unlessRefused(() => ChatStoreService.unlessOverdue(async () => {
      const reply = Message.fromJson(await this.request(MethodName.MessageCancel, new MessageIdParams(messageId).toJson()));
      this.takeReply(reply);
      isStopped = reply.status === MessageStatus.Cancelled;
    }, async () => { isStopped = await this.stopReply(messageId); }));
    return isStopped;
  }

  private async perform(action: () => Promise<void>, report: (message: string, error: unknown) => void,
    conversationId: string | null = null, running: WritableSignal<readonly (string | null)[]> = this.actionsSignal): Promise<boolean> {
    running.update(t => [...t, conversationId]);
    try {
      return await this.attempt(action, report);
    }
    finally {
      running.update(t => t.toSpliced(t.indexOf(conversationId), 1));
    }
  }

  private async writeDraft(method: MethodName, params: () => Promise<DraftSaveParams | DraftDiscardParams>,
    failed: (reason: string, error: unknown) => void): Promise<JsonValue> {
    let answer: JsonValue = null;
    let stale = false;
    await this.attempt(async () => {
      const writing = await params();
      try {
        answer = await this.request(method, writing.toJson());
      }
      catch (error) {
        stale = ChatStoreService.isRefusalOver(error, ErrorCode.Conflict, writing.chatId);
        if (stale)
          return;
        if (!ChatStoreService.isRefusalOver(error, ErrorCode.NotFound, writing.chatId))
          throw error;
        this.applyDeleted(writing.chatId);
      }
    }, failed);
    if (stale)
      throw new DraftStaleException();
    return answer;
  }

  private async attempt(action: () => Promise<void>, report: (message: string, error: unknown) => void): Promise<boolean> {
    try {
      await action();
      return true;
    }
    catch (error) {
      report(ChatStoreService.messageOf(error), error);
      return false;
    }
  }

  private actionFailed(action: ChatAction, target: string, conversationId: string | null = null,
    severity: NotificationSeverity = NotificationSeverity.Error, title: () => string = () => Resources.chatActionTitles[action]): (message: string) => void {
    return message => {
      const key = Resources.formatNoticeKey(action, target);
      if (!Object.isNull(conversationId))
        this.actionChats.set(key, conversationId);
      this.notices.post(Resources.chatActionFailedNotice, key, title(), message, ChatStoreService.openChatOf(conversationId), [], severity);
    };
  }

  private providerFailed(action: ProviderAction, providerId: string): (message: string) => void {
    return this.actionFailed(action, providerId, null, NotificationSeverity.Error,
      () => Resources.formatProviderActionTitle(action, this.providersSignal().find(t => t.id === providerId)?.label ?? null));
  }

  private kindFailed(action: ProviderAction, kind: string): (message: string) => void {
    return this.actionFailed(action, kind, null, NotificationSeverity.Error,
      () => Resources.formatProviderActionTitle(action, this.kindsSignal().find(t => t.id === kind)?.displayName ?? null));
  }

  private namedFailed(action: ProviderAction, target: string, name: string): (message: string) => void {
    return this.actionFailed(action, target, null, NotificationSeverity.Error, () => Resources.formatProviderActionTitle(action, name));
  }

  private loadFailed(key: string, title: string, conversationId: string | null, retry: () => Promise<unknown>): (message: string) => void {
    return message => {
      this.retries.set(key, retry);
      this.notices.post(Resources.loadFailedNotice, Resources.formatNoticeKey(this.windowId, key), title, message,
        ChatStoreService.openChatOf(conversationId),
        [new NotificationAction(Resources.tryAgainLabel, new CommandRun(QualifiedName.parse(Resources.reloadCommand),
          { [Resources.windowIdArgument]: this.windowId, [Resources.noticeKeyArgument]: Resources.formatNoticeKey(this.windowId, key) }))]);
    };
  }

  private async loadChat(conversationId: string, action: () => Promise<void>, retry: () => Promise<void> = action): Promise<boolean> {
    const key = Resources.formatNoticeKey(Resources.chatLoad, conversationId);
    const failed = this.loadFailed(key, Resources.chatNotLoaded, conversationId, () => this.loadChat(conversationId, retry, retry));
    this.chatLoadsSignal.update(t => [...t, conversationId]);
    try {
      const isLoaded = await this.attempt(action, message => {
        if (this.hasConversation(conversationId) && !Object.isNull(this.windowOf(conversationId)))
          failed(message);
        else
          this.markLoaded(key);
      });
      if (isLoaded)
        this.markLoaded(key);
      return isLoaded;
    }
    finally {
      this.chatLoadsSignal.update(t => t.toSpliced(t.indexOf(conversationId), 1));
    }
  }

  private async reloadWindow(conversationId: string): Promise<void> {
    const window = this.holdWindow(conversationId);
    try {
      await this.waitLoaded(window);
    }
    finally {
      this.releaseWindow(window);
    }
  }

  private markLoaded(key: string): void {
    this.retries.delete(key);
    this.notices.dismiss(Resources.loadFailedNotice, t => t === Resources.formatNoticeKey(this.windowId, key));
  }

  private notSent({ chatId: conversationId, isTakenBack }: OpenSend, message: string, error: unknown): void {
    if (isTakenBack)
      return;
    const ids = ChatStoreService.refusedIds(error, ErrorCode.Unavailable);
    const providerId = ids.at(-1) ?? null;
    this.unsent.set(conversationId, new UnsentMessage(providerId, ids.slice(0, -1).at(0) ?? null));
    const isDisabled = this.providersSignal().some(t => t.id === providerId && !t.enabled);
    const actions = Object.isNull(providerId) ? [] : [
      ...isDisabled ? [new NotificationAction(Resources.enableProviderTitle,
        new CommandRun(QualifiedName.parse(Resources.enableProviderCommand), { [Resources.providerIdArgument]: providerId }))] : [],
      new NotificationAction(Resources.showProvidersTitle, new CommandRun(QualifiedName.parse(Resources.showProvidersCommand), null))
    ];
    this.notices.post(Resources.messageNotSentNotice, conversationId, Resources.messageNotSentTitle,
      Resources.namedParameter.test(message) ? Resources.messageRefusedByTeamRun : message, ChatStoreService.openChatOf(conversationId), actions);
  }

  private dismissUnsent(isDismissed: (conversationId: string, providerId: string | null, teammateId: string | null) => boolean): void {
    const dismissed = [...ChatStoreService.where(this.unsent, (t, id) => isDismissed(id, t.providerId, t.teammateId)).keys()];
    for (const id of dismissed)
      this.unsent.delete(id);
    this.notices.dismiss(Resources.messageNotSentNotice, t => dismissed.includes(t));
  }

  private setProviders(providers: readonly Provider[]): void {
    const previous = this.providersSignal();
    this.providersSignal.set(providers);
    for (const kind of new Set(providers.map(t => t.kind)))
      this.providerSightings.set(kind, (this.providerSightings.get(kind) ?? 0) + 1);
    this.signedOutFoldersSignal.update(t => new Map([...t].filter(([kind]) => this.hasNoProviderOf(kind))));
    const signedIn = providers.filter(t => previous.some(u => u.id === t.id && u.authStatus !== AuthStatus.LoggedIn) && t.authStatus === AuthStatus.LoggedIn)
      .map(t => t.id);
    const fixed = new Set([...providers.filter(t => previous.find(u => u.id === t.id)?.enabled === false && t.enabled).map(t => t.id), ...signedIn]);
    if (fixed.size > 0)
      this.dismissUnsent((_, providerId) => !Object.isNull(providerId) && fixed.has(providerId));
    this.notices.dismiss(Resources.chatActionFailedNotice,
      t => signedIn.some(u => t === Resources.formatNoticeKey(ChatAction.SignIn, u) || t === Resources.formatNoticeKey(ChatAction.CheckProvider, u)));
  }

  private setTeammates(teammates: readonly Teammate[]): void {
    const previous = this.teammatesSignal();
    this.teammatesSignal.set(teammates);
    const replaced = new Set(teammates.filter(t => previous.some(u => u.id === t.id && u.providerId !== t.providerId)).map(t => t.id));
    if (replaced.size > 0)
      this.dismissUnsent((_, _providerId, teammateId) => !Object.isNull(teammateId) && replaced.has(teammateId));
  }

  private static openChatOf(conversationId: string | null): CommandRun | null {
    return Object.isNull(conversationId) ? null
      : new CommandRun(QualifiedName.parse(Resources.openChatCommand), { [Resources.chatIdArgument]: conversationId });
  }

  private static messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private static rethrowUnlessRequest(error: unknown): void {
    if (!(error instanceof RuntimeRequestException))
      throw error;
  }

  private static rethrowUnlessRead(error: unknown): void {
    if (!(error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof ListNotArrayException))
      throw error;
  }

  private static async unlessRefused(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException) || error.code !== ErrorCode.Conflict)
        throw error;
    }
  }

  private static async unlessOverdue(action: () => Promise<void>, whenOverdue: () => Promise<void>): Promise<void> {
    try {
      await action();
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException) || error.code !== FailureCode.DeadlineExceeded)
        throw error;
      await whenOverdue();
    }
  }

  private static takenNameOf(error: unknown, name: string): string | null {
    return ChatStoreService.isRefusalOver(error, ErrorCode.Conflict, name) ? name : null;
  }

  private static isRefusalOver(error: unknown, code: ErrorCode, id: string): boolean {
    return ChatStoreService.refusedIds(error, code).includes(id);
  }

  private static isAlreadySent(error: unknown, id: string): boolean {
    return ChatStoreService.isRefusalOver(error, ErrorCode.NotFound, id)
      || ChatStoreService.isRefusalOver(error, ErrorCode.Conflict, id)
        && ChatStoreService.isRefusalOver(error, ErrorCode.Conflict, ProtocolResources.messageSentRefusal);
  }

  private static refusedIds(error: unknown, code: ErrorCode): readonly string[] {
    return error instanceof RuntimeRequestException && error.code === code ? ChatStoreService.refusedArguments(error) : [];
  }

  private static refusesSustain(error: unknown): boolean {
    return error instanceof RuntimeRequestException && ChatStoreService.refusedArguments(error).some(t => ChatStoreService.sustainFields.includes(t));
  }

  private static refusesHandOffs(error: unknown): boolean {
    return error instanceof RuntimeRequestException && ChatStoreService.refusedArguments(error).includes(ProtocolResources.usageHandOffsField);
  }

  private static refusedArguments(error: RuntimeRequestException): readonly string[] {
    const ids = error.details?.[Resources.errorArgumentsField];
    return Array.isArray(ids) ? ids.filter(t => Object.isString(t)) : [];
  }

  private static movedSettings(settings: ChatMemberSettings, providerId: string, catalog: ModelCatalog): ChatMemberSettings {
    if (catalog.failed)
      return new ChatMemberSettings(settings.model, settings.effort, settings.speed, providerId);
    const model = catalog.resolveModel(settings.model);
    return model === settings.model
      ? new ChatMemberSettings(model, catalog.resolveEffort(model, settings.effort), catalog.resolveSpeed(model, settings.speed), providerId)
      : new ChatMemberSettings(model, null, null, providerId);
  }

  private static inListedOrder(approvals: readonly Approval[], listed: readonly Approval[]): readonly Approval[] {
    const places = new Map(listed.map((t, index) => [t.id, index]));
    const ordered = approvals.filter(t => places.has(t.id)).toSorted((a, b) => places.get(a.id)! - places.get(b.id)!).values();
    return approvals.map(t => places.has(t.id) ? ordered.next().value! : t);
  }

  private static byMessage(approvals: readonly Approval[]): ReadonlyMap<string, readonly Approval[]> {
    const grouped = new Map<string, Approval[]>();
    for (const approval of approvals) {
      const group = grouped.get(approval.messageId);
      if (Object.isUndefined(group))
        grouped.set(approval.messageId, [approval]);
      else
        group.push(approval);
    }
    for (const group of grouped.values())
      group.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return grouped;
  }

  private static newestFirst<T extends Chat>(conversations: readonly T[]): readonly T[] {
    return conversations.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private static mergedDetails(older: readonly MessageDetail[], newer: readonly MessageDetail[]): readonly MessageDetail[] {
    const held = new Set(newer.map(t => t.sequence));
    return [...older.filter(t => !held.has(t.sequence)), ...newer].toSorted((a, b) => a.sequence - b.sequence);
  }

  private static contiguousStartOf(details: readonly MessageDetail[]): number | null {
    let start: number | null = null;
    for (const detail of details.toReversed()) {
      if (!Object.isNull(start) && detail.sequence !== start - 1)
        break;
      start = detail.sequence;
    }
    return start;
  }

  private static planReadKey(kind: string, providerId: string | null): string {
    return JSON.stringify([kind, providerId]);
  }

  private static replaceInstruction(instructions: readonly Instruction[] | null, instruction: Instruction): readonly Instruction[] | null {
    return Object.isNull(instructions) ? null : instructions.map(t => t.key === instruction.key ? instruction : t);
  }

  private static async settleAll(reads: readonly Promise<void>[]): Promise<void> {
    for (const settled of await Promise.allSettled(reads))
      if (settled.status === "rejected")
        throw settled.reason;
  }

  private static upsert<T extends IIdentified>(items: readonly T[], item: T): readonly T[] {
    const index = items.findIndex(t => t.id === item.id);
    return index < 0 ? [...items, item] : items.map((t, i) => i === index ? item : t);
  }

  private static without<K, V>(map: ReadonlyMap<K, V>, key: K): ReadonlyMap<K, V> {
    const next = new Map(map);
    next.delete(key);
    return next;
  }

  private static where<K, V>(map: ReadonlyMap<K, V>, test: (value: V, key: K) => boolean): ReadonlyMap<K, V> {
    const kept = new Map<K, V>();
    map.forEach((value, key) => {
      if (test(value, key))
        kept.set(key, value);
    });
    return kept;
  }

  private static keyed<K, V>(items: readonly V[], keyOf: (item: V) => K): ReadonlyMap<K, V> {
    return ChatStoreService.mapped(items, keyOf, t => t);
  }

  private static messagesOf(events: ReadonlyMap<string, Event>): readonly Message[] {
    return [...events.values()].filter(t => t.name === EventName.MessageCreated || t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload));
  }

  private static mapped<T, K, V>(items: readonly T[], keyOf: (item: T) => K, valueOf: (item: T) => V): ReadonlyMap<K, V> {
    const map = new Map<K, V>();
    for (const item of items)
      map.set(keyOf(item), valueOf(item));
    return map;
  }

  private static readArray<T>(value: JsonValue, read: (item: unknown) => T): readonly T[] {
    if (!Array.isArray(value))
      throw new ListNotArrayException(Resources.formatValueKind(value));

    return value.map(t => read(t));
  }
}
