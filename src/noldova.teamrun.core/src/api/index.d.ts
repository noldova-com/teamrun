/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Stats } from "node:fs";
import type { FileReadResult } from "node:fs/promises";

import { type Change, DataRecord, type DataValue, DbContext, type DbContextOptions } from "@noldova/context.data";
import type { Exception } from "@noldova/context.exceptions";
import type { MigrationBuilder, SqlConnection, SqlMigration, SqlQuery, SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject, JsonReader, JsonValue } from "@noldova/context.json";
import type { CaptureRequest, CaptureResult, CheckpointList, CompareRequest, CompareResult, DeleteFolderRequest, DeleteFolderResult, ListRequest,
  PreviewRequest, PreviewResult, ReadRequest, ReadResult, ReleaseFolderRequest, RestoreRequest, RestoreResult } from "@noldova/checkpoints.protocol";
import type { ServiceResponseInfo } from "@noldova/teamrun.services";
import type { AcpAgentIdParams, AcpAgentListing, AcpLocalCommandAddParams, ImageHeader, IMcpToolHost, McpToolCallParams, McpToolListParams, MessageStatus,
  ProviderSignInCommand } from "@noldova/teamrun.protocol";
import type {
  ApiKey,
  ApiKeyCreateParams,
  Instruction,
  InstructionEditParams,
  InstructionKey,
  InstructionKeyParams,
  ApiKeyIdParams,
  ApiKeyRenameParams,
  ApiKeyVendor,
  Approval,
  ApprovalContentReadParams,
  ApprovalDecideParams,
  ApprovalKind,
  ApprovalOption,
  HiddenRequest,
  ApprovalQuestion,
  AttachedFolderState,
  AttachmentContent,
  AttachmentInput,
  AttachmentReadParams,
  AuthStatus,
  ChatScratch,
  ChatScratchCleanParams,
  ChatScratchCleanResult,
  ChatScratchMeasureParams,
  ChatScratchSize,
  ScratchRules,
  ScratchRulesResult,
  ScratchRulesRunParams,
  BackgroundTask,
  BackgroundTaskIdParams,
  BackgroundTaskListParams,
  BackgroundTaskPage,
  BackgroundTasksClearedPayload,
  BackgroundTaskStatus,
  CommandStartParams,
  PersonFlag,
  PersonFlagIdParams,
  PersonFlagsPayload,
  Chat,
  ChatCreateParams,
  ChatIdParams,
  ChatListParams,
 ChatReplySettings,
 ProviderModel,
 RunningSettings,
 RunningSettingsParams,
  ChatMember,
  ChatMemberModeParams,
  ChatMemberSettings,
  ChatMemberSettingsParams,
  ChatPlanFirstParams,
  ChatMemberParams,
  ChatMoveParams,
  ChatPosition,
  ChatRenameParams,
  ChatResponderParams,
  ChatRewindParams,
  ChatRewindResult,
  ChatRewindScope,
  ChatSearchParams,
  ChatSearchResult,
  CreatedPullRequest,
  CreatedPullRequestList,
  PullRequestsMatch,
  PullRequestsMatchParams,
  PushedRepository,
  PushedRepositoryList,
  TeammatePullRequestList,
  TeammatePullRequest,
  ChatFindParams,
  ChatFolderAttachParams,
  ChatFindResult,
  ChatWrittenFolders,
  MessageSearchResult,
  DataFolder,
  FirstLaunch,
  DefaultTeammate,
  DefaultTeammateSetParams,
  DetailKind,
  Draft,
  DraftDiscardParams,
  DraftReadParams,
  DraftSaveParams,
  DraftState,
  Event,
  ForkedSession,
  Message,
  MessageAttachment,
  MessageDetail,
  MessageIdParams,
  MessageIdsParams,
  MessageListParams,
  MessagePage,
  MessagePageParams,
  MessageSendParams,
  MessageSendResult,
  WaitingMessage,
  WaitingMessageAddParams,
  WaitingMessageEditParams,
  WaitingMessageIdParams,
  WaitingMessagesPayload,
  ObservedSettings,
  OwnMcpServer,
  PlanUsage,
  PlanUsageParams,
  PlanWindow,
  PlansClearedPayload,
  Project,
  ProjectIdParams,
  ProjectOpenParams,
  ProjectListing,
  ProjectsLayoutSaveParams,
  ComposerDefaultSaveParams,
  Provenance,
  Provider,
  ProviderApiKeySetParams,
  ProviderCreateParams,
  QuestionAnswer,
  ProviderIdentity,
  ProviderIdParams,
  ProviderMcpServerList,
  ProviderProfileDiscoverParams,
  ProviderProfileDiscovery,
  ProviderSignIns,
  ProviderUpdateParams,
  ProviderEnabledParams,
  ProviderKind,
  ProviderKindInstallParams,
  ProviderKindParams,
  ProviderKindInstallation,
  ProviderListModelsParams,
  ProviderMode,
  ProviderModelList,
  ProviderTool,
  ReadingPositionSaveParams,
  RunOutput,
  SharedMcpAccount,
  SharedMcpProviderSetParams,
  SharedMcpServer,
  SharedMcpServerDefinition,
  SharedMcpServerIdParams,
  ComputerUseGrant,
  ComputerUseGrantIdParams,
  SharedMcpServerListing,
  SharedMcpServerUpdateParams,
  SharedMcpSecretSetParams,
  SharedMcpSignInStarted,
  SharedMcpTeammateSetParams,
  ReplyAction,
  ReplyPage,
  ReplyUsage,
  SteerHold,
  ReplyPanel,
  ReplySummary,
  ContentRange,
  CutRange,
  MessageContentReadParams,
  MessageDetailsPageParams,
  Request,
  RequestedSettings,
  Response,
  RoleApplication,
  Teammate,
  TeammateCreateParams,
  TeammateFallback,
  TeammateChatSettings,
  TeammateIdParams,
  TeammateUpdateParams,
  TeammateLastReply,
  TeammateUsage,
  TeammateWork,
  SubAgent,
  SubAgentStartParams,
  SubAgentStopParams,
  SubAgentWaitParams,
  SubAgentWaitResult,
  PanelAnsweredParams,
  PanelName,
  WindowFocusedParams,
  WindowIdParams,
  WrittenImageReadParams,
  LinkedFolderListParams,
  LinkedFileReadParams,
  LinkedFile,
  LinkedPaths,
  Department,
  DepartmentCreateParams,
  DepartmentIdParams,
  DepartmentMemberSetParams,
  TeammatePlaceParams,
  DepartmentMoveParams,
  OrganizationMoveParams,
  DepartmentUpdateParams,
  NodeType,
  NodeTypeCreateParams,
  NodeTypeIdParams,
  NodeTypeUpdateParams,
  Organization,
  OrganizationChat,
  OrganizationCreateParams,
  OrganizationReportParams,
  ReportCommandMoveParams,
  CommandMoveParams,
  CommandMoveResult,
  ChatMissingFolders,
  ChatPlace,
  ChatPlaceParams,
  ChatSessionResetParams,
  OrganizationIdParams,
  OrganizationLayoutSaveParams,
  OrganizationUpdateParams
} from "@noldova/teamrun.protocol";

/**
 * The kinds of record TeamRun writes to the change feed, as the feed's entity names.
 */
export declare enum ChangeEntity {
  /**
   * Durable participant.
   */
  Teammate = "Teammate",
  /**
   * Membership and native session state.
   */
  ChatMember = "ChatMember",
  /**
   * A `Project`.
   */
  Project = "Project",
  /**
   * A `Chat`.
   */
  Chat = "Chat",
  /**
   * A `Message` with its details.
   */
  Message = "Message",
  /**
   * An `Approval`.
   */
  Approval = "Approval",
  /**
   * A `Provider`.
   */
  Provider = "Provider",
  /**
   * A preference kept in the `preferences` table, such as the default teammate.
   */
  Preference = "Preference",
  /**
   * A `SharedMcpServer` with its switches.
   */
  SharedMcpServer = "SharedMcpServer",

  /** An added ACP agent or a local ACP command. */
  AcpAgent = "AcpAgent",
  /** A `Department`. */
  Department = "Department",
  /** A `DepartmentMember`: a teammate in a department, keyed by the teammate's id, as the feed kept it before the tree. */
  DepartmentMember = "DepartmentMember",
  /** A `TeammatePlacement`: a teammate's place in an organization, keyed by `formatTeammatePlacementKey`. */
  TeammatePlacement = "TeammatePlacement",
  /** An `Organization`'s id, name, folder and order, keyed by its id; its tree is in its departments and placements. */
  Organization = "Organization",
  /** An `ApiKey`'s name and vendor, keyed by its id; never its value. */
  ApiKey = "ApiKey",
  /** The person's edit of an instruction, as its `Instruction` JSON, keyed by its `InstructionKey`. */
  InstructionEdit = "InstructionEdit"
}

/**
 * Where a mode reaches {@link ModeGate}: each point where a provider is about to use a mode, and the push that re-checks running replies once a
 * teammate's mode is lowered.
 */
export declare enum ModeGatePath {
  /**
   * Right before a reply's turn reaches its provider.
   */
  TurnStart = "TurnStart",
  /**
   * When Plan first is turned on or off for a running or prepared reply.
   */
  PlanFirstToggle = "PlanFirstToggle",
  /**
   * Right before a provider leaves its plan mode for the working mode, or switches its mode on its own.
   */
  PlanExit = "PlanExit",
  /**
   * At a provider's last point before a wake it starts on its own uses its mode.
   */
  Wake = "Wake",
  /**
   * Right before a reply resumes a wake.
   */
  WakeFollow = "WakeFollow",
  /**
   * When the person allows an ask, before the decision is saved.
   */
  ApprovalDecision = "ApprovalDecision",
  /**
   * Right before a turn that Sustain moved to another provider reaches it.
   */
  MovedTurn = "MovedTurn",
  /**
   * When a sub-agent launches, asks or is re-checked.
   */
  SubAgent = "SubAgent",
  /**
   * When a teammate's mode or provider changes, for each of its replies a provider is running.
   */
  Push = "Push",
  /**
   * Right before a message is steered into a running turn.
   */
  Steer = "Steer",
  /**
   * When a provider's tool asks TeamRun for permission, whether or not a card is shown.
   */
  Grant = "Grant",
  /**
   * When a reply sends a message to another chat, as it asks and again as the send is saved.
   */
  Send = "Send"
}

/**
 * How a provider's turn ended, as the adapter reports it.
 */
export declare enum TurnOutcome {
  /**
   * The provider finished its reply.
   */
  Completed = "Completed",
  /**
   * The provider or its harness failed; the result carries the error.
   */
  Failed = "Failed",
  /**
   * The turn was interrupted before it finished, by a cancellation or by the provider.
   */
  Interrupted = "Interrupted",
}

/**
 * A turn that denies every approval it is asked for, since it must change nothing.
 */
export declare enum DenyingTurn {
  /**
   * A sub-agent that explores, read-only.
   */
  Explorer = "Explorer",
  /**
   * A request for a chat's title.
   */
  Title = "Title",
  /**
   * A teammate's request for its own summary.
   */
  Summary = "Summary",
}

/**
 * How the person answered a Noldova Desktop permission request, as TeamRun hands it back to the base.
 */
export declare enum PermissionAnswer {
  /**
   * Allowed this once, by the person or by the turn's mode.
   */
  AllowedOnce = "AllowedOnce",
  /**
   * Allowed with the option the base remembers: computer use's Allow in this chat, or the module's own allow-always label.
   */
  AllowedAlways = "AllowedAlways",
  /**
   * Denied, or not answered.
   */
  Denied = "Denied",
  /**
   * The person chose to do it themselves, with the module's take-over label; the call fails as denied.
   */
  TakenOver = "TakenOver",
}

/**
 * Where the reply to an outside message stands.
 */
export declare enum OutsideReplyState {
  /**
   * TeamRun doesn't know the message id, or forgot it when the outside token was reset.
   */
  Unknown = "Unknown",
  /**
   * The reply hasn't started yet.
   */
  Waiting = "Waiting",
  /**
   * The teammate is answering, or waits for the person's approval.
   */
  Working = "Working",
  /**
   * The teammate answered.
   */
  Answered = "Answered",
  /**
   * The reply ended without an answer, or never started.
   */
  Failed = "Failed",
}

/**
 * One stop of one or more replies.
 */
export declare class ReplyStop {
  /**
   * The stop's id, by which a wake tells the replies one stop ended from those another ended.
   */
  public readonly id: string;

  /**
   * The name of the teammate that stopped them, with `teamrun_cancel_replies` or `teamrun cancel` in its turn, or null for the person.
   */
  public readonly teammateName: string | null;

  /**
   * Initializes a stop.
   * @param teammateName The name of the teammate that stops the replies; null, the default, for the person.
   */
  public constructor(teammateName?: string | null);
}

/**
 * What became of a person's message given to a running turn through its steer.
 */
export declare enum SteerOutcome {
  /**
   * The provider took the message.
   */
  Accepted = "Accepted",
  /**
   * The turn offers no steer, or the provider refused the message, so the reply never got it.
   */
  Refused = "Refused",
  /**
   * The turn can't take the message now, and the provider doesn't have it: it stays a Steer message and goes once the turn offers a steer again.
   */
  Held = "Held",
  /**
   * The provider didn't answer, such as in time or before it exited, so the reply may have got the message.
   */
  Unknown = "Unknown",
}

/**
 * What carrying a session into another account's profile did, for a Sustain move between two accounts of one provider.
 */
export declare enum SessionCarry {
  /**
   * The session file is in the other profile, at its relative path there, and reads back whole, so the move resumes the session.
   */
  Carried = "Carried",
  /**
   * The provider still runs a task in the session, so it wasn't copied, and the move hands over to a new session.
   */
  Held = "Held",
  /**
   * The provider can't yet resume this session under another account, as a check of it hasn't passed, so it wasn't copied, and the move hands
   * over to a new session.
   */
  Refused = "Refused",
  /**
   * The session file wasn't found, or its copy failed or doesn't read back whole, so the move hands over to a new session.
   */
  Unread = "Unread",
}

/**
 * Whether TeamRun updates the providers by itself.
 */
export declare enum ProviderUpdateChoice {
  /**
   * TeamRun installs a provider's new version itself, once it has been the newest for a day.
   */
  Automatically = "Automatically",

  /**
   * TeamRun shows a notification with an Update button and installs nothing on its own.
   */
  Ask = "Ask"
}

/**
 * How an update TeamRun started by itself ended when it didn't fail.
 */
export declare enum ProviderUpdateOutcome {
  /**
   * The new version is installed.
   */
  Updated = "Updated",

  /**
   * The person cancelled it.
   */
  Cancelled = "Cancelled",

  /**
   * It installed nothing, as the person wants to be asked, or turned the update checks off, while it waited or downloaded.
   */
  Dropped = "Dropped",

  /**
   * It installed nothing, as another version is the newest by now, the version was withdrawn or couldn't be read, or an install was already running.
   */
  Superseded = "Superseded"
}

/**
 * What a check of a folder found.
 */
export declare enum FolderState {
  /**
   * The path is a folder.
   */
  Present = "Present",
  /**
   * The path is gone, is no longer a folder, or can't be read, such as when access is denied.
   */
  Missing = "Missing",
  /**
   * The check didn't answer before its deadline, such as for a disconnected drive or share.
   */
  Unreachable = "Unreachable",
}

/**
 * Why a provider couldn't use a shared MCP server it was given.
 */
export declare enum SharedMcpFailureKind {
  /**
   * The provider's own settings blocked the server, such as Grok's `allowed_mcp_servers`.
   */
  Blocked = "Blocked",
  /**
   * The provider couldn't connect to the server, or the server failed to start.
   */
  Connection = "Connection",
  /**
   * The server needs the person to sign in through the provider first.
   */
  SignIn = "SignIn",
  /**
   * The provider didn't list TeamRun's tools to the turn before the wait for them ended, for no reason TeamRun could tell; the failure names
   * TeamRun's server, and its reason says what can leave the tools out.
   */
  Unlisted = "Unlisted",
  /**
   * The provider connected none of the turn's MCP servers, TeamRun's own among them, because it doesn't trust the turn's folder, as
   * Gemini CLI does in a folder it doesn't trust; the failure names TeamRun's server, and its reason says how to trust the folder.
   */
  Untrusted = "Untrusted",
}

/**
 * The base of every exception the core package throws, which its callers catch as one.
 */
export declare abstract class CoreException extends Exception {
  /**
   * Initializes the exception.
   * @param message What went wrong.
   */
  protected constructor(message: string);
}

/**
 * The disk has less free space than background work must leave on it, so the work's next step wasn't taken.
 */
export declare class DiskRoomException extends CoreException {
  /**
   * The exception's name, `"DiskRoomException"`, which the class sets itself so that it stays the same in a minified build.
   */
  public override readonly name: string;

  /**
   * @param message The space the disk has and the space the work needs, for the middle of a sentence.
   */
  public constructor(message: string);
}

/**
 * The worker thread that prepares a message ended without an answer, so the message stays whole.
 */
export declare class MessageWorkerException extends CoreException {
  /**
   * The exception's name, `"MessageWorkerException"`, which the class sets itself so that it stays the same in a minified build.
   */
  public override readonly name: string;

  /**
   * @param message What happened.
   */
  public constructor(message: string);
}

/**
 * An approval came to a turn that must deny it, such as an explorer's or a title or summary request, with no option that denies it.
 */
export declare class ApprovalNotDeniableException extends CoreException {
  /**
   * The exception's name, `"ApprovalNotDeniableException"`, which the class sets itself so that it stays the same in a minified build.
   */
  public override readonly name: string;
  /**
   * The turn the ask came to.
   */
  public readonly turn: DenyingTurn;
  /**
   * The ask's own summary of what it asked for.
   */
  public readonly summary: string;

  /**
   * Initializes the exception, with its message from the turn and the ask's summary.
   * @param turn The turn the ask came to.
   * @param summary The ask's own summary of what it asked for.
   */
  public constructor(turn: DenyingTurn, summary: string);
}

/**
 * A teammate's own summary request ended without completing, or completed without text.
 */
export declare class OwnSummaryUnansweredException extends CoreException {
  /**
   * The exception's name, `"OwnSummaryUnansweredException"`, which the class sets itself so that it stays the same in a minified build.
   */
  public override readonly name: string;
  /**
   * How the summary request ended.
   */
  public readonly outcome: TurnOutcome;

  /**
   * Initializes the exception, with its message from how the request ended.
   * @param outcome How the summary request ended.
   */
  public constructor(outcome: TurnOutcome);
}

/**
 * A text that is not a Guid in its hyphenated form was parsed as one.
 */
export declare class GuidFormatException extends CoreException {
  /**
   * The exception's name, `"GuidFormatException"`, which the class sets itself so that it stays the same in a minified build.
   */
  public override readonly name: string;

  /**
   * Initializes the exception, with a message saying which form a Guid takes.
   */
  public constructor();
}

/**
 * A place to remove files from isn't a plain one in TeamRun's data folder: a name leads out of it, or a link stands on the way below
 * its top folders.
 */
export declare class OutsideDataFolderException extends CoreException {
  /**
   * The exception's name, `"OutsideDataFolderException"`, which the class sets itself so that it stays the same in a minified build.
   */
  public override readonly name: string;

  /**
   * Initializes the exception, with `Resources.outsideDataFolder` as its message.
   */
  public constructor();
}

/**
 * The reason a reply's signal aborts with once the reply ended by itself, which tells that end from a stop.
 */
export declare class ReplyEndedException extends CoreException {
  /**
   * The exception's name, `"ReplyEndedException"`, which the class sets itself so that it stays the same in a minified build.
   */
  public override readonly name: string;

  /**
   * Initializes the exception.
   */
  public constructor();

  /**
   * Whether a reply was stopped, rather than ended by itself.
   * @param signal The reply's signal.
   * @returns True once the signal aborted for any reason but the reply's own end.
   */
  public static hasStopped(signal: AbortSignal): boolean;
}

/**
 * A wait ran out of time, such as a request an agent did not answer in time.
 */
export declare class TimeoutException extends CoreException {
  /**
   * The exception's name, `"TimeoutException"`, which the class sets itself so that it stays the same in a minified
   * build, and which `Resources.formatFailureKind` gives as the failure's kind.
   */
  public override readonly name: string;

  /**
   * Initializes the exception.
   * @param message What ran out of time.
   */
  public constructor(message: string);
}

/**
 * What one provider's adapter does for TeamRun: reports itself, checks sign-in, lists models, and
 * runs turns. Implemented in the providers package; the core only sees this contract, so provider
 * protocol details never enter it.
 */
export interface IProviderAdapter {
  /**
   * The provider as the protocol describes it.
   */
  readonly descriptor: ProviderKind;

  /**
   * How TeamRun installs the provider's program, for a provider TeamRun installs; absent for one the person installs, or `undefined` while a provider
   * TeamRun updates only from npm, such as OpenCode, isn't a global npm install, read afresh at each listing.
   */
  readonly installation?: IProviderKindInstallation | undefined;

  /**
   * Where TeamRun looks for this kind's profile folders on this computer, and the entry names that make a folder one; absent for a
   * kind TeamRun finds no profile folders for.
   */
  readonly profileSearch?: ProfileSearch;

  /**
   * The provider's permission modes, as its model list names them; TeamRun's own tools ask by the turn's mode: not at all in an unrestricted
   * mode, and in a read-only one those that change anything are refused. Empty when it lists none.
   */
  readonly modes: readonly ProviderMode[];

  /**
   * The mode a turn runs in when none is chosen, or one it doesn't list is; `null` when it lists no modes.
   */
  readonly defaultMode: string | null;

  /**
   * The read-only mode an Explorer sub-agent runs in, set only where the provider or the system enforces it rather than the model's
   * instructions; absent for a provider that runs no Explorer.
   */
  readonly explorerMode?: string;

  /**
   * Why the provider runs no Explorer, a sentence the person sees in the refusal, for a provider whose own settings could let a command
   * past its read-only mode; absent when the general reason fits.
   */
  readonly explorerUnavailable?: string;
  /**
   * Why no TeamRun sub-agent runs on the provider, a sentence the person sees in the refusal, for a provider that can't turn its own
   * sub-agents off for one turn, so a sub-agent there could start sub-agents of its own; absent where every sub-agent's turn has them off.
   */
  readonly subAgentUnavailable?: string | undefined;

  /**
   * The line a teammate's instructions add on a provider whose own background sub-agents' results don't reach the chat after its turn, asking
   * it to wait for each one's result before its turn ends; absent or `null` when they run on and wake the chat, as Claude's do.
   */
  readonly backgroundSubAgentsNote?: InstructionKey | null;

  /**
   * Whether the adapter gives its turns TeamRun's tools when the engine serves them. A turn's instructions name the tools only then, and name the command line otherwise;
   * absent or `false` for an adapter that doesn't.
   */
  readonly takesTeamRunTools?: boolean;

  /**
   * The mode a plan-first turn starts in, one of `modes`, read-only; the turn goes on in its requested `mode` once the person approves its plan.
   * Absent or `null` when the provider has none, and then a chat's Plan first doesn't apply to its replies.
   */
  readonly planMode?: string | null;

  /**
   * The native kind of the approval card that approves a plan and leaves `planMode`, such as Claude Code's `ExitPlanMode`; absent or `null` when
   * no card does. Approving one is checked against the teammate's own mode by the turn's working mode, not refused as a grant while planning.
   */
  readonly planExitKind?: string | null;

  /**
   * Checks whether the provider's profile is signed in and reports what the harness says about it.
   * @param provider The provider to check.
   * @returns The check's outcome.
   */
  checkSignIn(provider: Provider): Promise<SignInCheck>;

  /**
   * Checks a profile folder that discovery found, which the person hasn't added, without starting anything that reaches the provider's
   * service, so it reads only what the folder and the provider's offline status say; absent for a kind that can't, whose found folders
   * read as not checked. The full check, `checkSignIn`, runs once the person adds the provider.
   * @param provider The provider discovery made for the found folder, which isn't saved.
   * @returns The check's outcome.
   */
  checkFoundSignIn?(provider: Provider): Promise<SignInCheck>;

  /**
   * Rebuilds the descriptor from the environment the provider's tooling is given, such as the login shell's, when what it says depends on
   * that environment; absent for a kind whose descriptor never changes. `IProviderKindsService.listAsync` awaits it before listing.
   * @returns A promise that resolves once the descriptor is current.
   */
  refreshDescriptorAsync?(): Promise<void>;

  /**
   * Readies a provider's empty profile folder before anything can sign in to it, such as claiming the folder as TeamRun's and making the
   * folders its sign-in terminal gets: one TeamRun just made for a new provider, or an empty one the person chose for a new or moved
   * provider; absent for a kind whose folder needs nothing first.
   * @param provider The new or moved provider, whose folder is empty.
   * @throws Error when the folder can't be readied; the provider isn't added or moved.
   */
  prepareProfile?(provider: Provider): void;

  /**
   * Runs the provider's own sign-in for the provider's profile, with the environment its turns
   * run with, such as one that opens the system browser; called only when the descriptor has
   * `supportsSignIn`.
   * @param provider The provider to sign in.
   * @param signal Aborts the sign-in, which stops the provider tooling.
   * @param listener Where the adapter asks for a page to open, when the provider tooling leaves
   * opening the browser to its client.
   * @returns A promise that resolves when the provider tooling reports the sign-in done.
   */
  signIn(provider: Provider, signal: AbortSignal, listener: ISignInListener): Promise<void>;
  /** The command the provider's agent signs in with in a terminal, `null` when it has none. */
  readSignInCommand?(provider: Provider): Promise<ProviderSignInCommand | null>;

  /**
   * Signs the provider's profile out of the provider with the provider's own tooling, which forgets the profile's sign-in;
   * called only when the descriptor has `supportsSignOut`, and absent for a kind that can't.
   * @param provider The provider to sign out.
   * @returns A promise that resolves when the provider tooling reports the profile signed out, and rejects with why when it
   * doesn't, such as a sign-in it can't forget.
   */
  signOut?(provider: Provider): Promise<void>;

  /**
   * Lists the models the provider offers, through the provider when one is given.
   * @param provider The provider, or `null` for the provider's default profile.
   * @param refresh Whether the person asked to refresh, so an adapter that keeps its list drops it first.
   * @param workingDirectory The folder a chat runs in, for a provider whose project configuration can name its defaults.
   * @returns The models, with whether the same answer says the provider is signed in.
   */
  listModels(provider: Provider | null, refresh?: boolean, workingDirectory?: string | null): Promise<ProviderModelList>;

  /**
   * Runs one turn: delivers the prompt, reports progress through the listener, waits for approval
   * decisions the listener returns, and ends when the provider finishes, fails, or the signal
   * aborts.
   * @param request What to run and where.
   * @param listener Where progress is reported.
   * @param signal Aborted to interrupt the turn.
   * @returns How the turn ended.
   */
  runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult>;

  /**
   * Asks the provider for a provider's plan use now; absent for a provider that reports none.
   * @param provider The provider, or `null` for the provider's default sign-in.
   * @returns The windows the provider reported, each under its own name, and the plan when the same read names it, or `null` when it
   * reported none or the read failed; a figure is never estimated.
   */
  readPlanUsage?(provider: Provider | null): Promise<PlanReading | null>;

  /**
   * Runs a one-shot question outside every chat, such as a chat's title or a handover summary, in a background session of its own and in the
   * provider's restricted mode where it has one; absent for a provider that can't.
   * @param request The isolated turn: no tools, no shared servers, nothing to resume.
   * @param listener Hears the turn, as {@link TitleTurn} and {@link SummaryTurn} do.
   * @param signal Aborts the question.
   * @returns The turn's result, or `null` when the provider runs no isolated turn for the request's provider, without starting it.
   */
  askIsolated?(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult | null>;

  /**
   * Tells the provider that the member of these sessions plans first again, so any query it keeps open for them, such as one whose background
   * task may still start a turn of its own, goes back to its plan mode now; absent for a provider that can't switch a running session. The engine stops
   * the reply of each session it returns, and of every session when it is absent or rejects, and starts that member's next turn in a new session.
   * @param nativeSessionIds The sessions.
   * @returns The sessions that didn't confirm the switch, such as one whose switch was refused or timed out.
   */
  plansFirst?(nativeSessionIds: readonly string[]): Promise<readonly string[]>;

  /**
   * Says why the provider can't take a shared MCP server, in a full sentence and in a few words as the panel shows them, or `null` when it can;
   * absent for a provider TeamRun passes no shared servers to yet. A provider takes a server as its definition names it, each variable read from
   * the provider's own environment.
   * @param server The server's definition.
   * @param provider The provider the server would reach.
   * @param workingDirectory The turn's folder, whose project files may name the provider's own servers, or `null` for the panel's listing.
   */
  sharedServerUnavailable?(server: SharedMcpServerDefinition, provider: Provider, workingDirectory: string | null): SharedMcpRefusal | null;

  /**
   * The name the provider knows a shared MCP server by, when it reads two names alike; a turn takes the first of the servers it knows by one
   * name, by name order, and leaves out the others with `Resources.formatSharedMcpNameClash`. Absent for a provider that knows each name apart.
   * @param name The server's name.
   */
  sharedServerNamespaceOf?(name: string): string;

  /**
   * Says why the provider can't take a shared MCP server with a saved secret, as `sharedServerUnavailable` does, or `null` when it takes the saved values over
   * its control channel; asked only for a server `sharedServerUnavailable` lets through. Absent for a provider TeamRun passes no saved secrets to
   * yet, which can't take such a server.
   * @param server The server's definition.
   */
  savedSecretsUnavailable?(server: SharedMcpServerDefinition): SharedMcpRefusal | null;

  /**
   * Lists a provider's own MCP servers by name and the state the provider reports without connecting to them, without
   * `teamrun`; reading them never starts a server, runs a hook or connects anything of the person's. Absent for a kind
   * that offers no list.
   * @param provider The provider, or `null` for the provider's default profile.
   * @returns The servers, in the configuration's order, or `null` when the kind offers no list after all.
   * @throws Error when the provider's configuration or list can't be read.
   */
  listOwnMcpServers?(provider: Provider | null): Promise<readonly OwnMcpServer[] | null>;

  /**
   * Forks a native session through one of its turns into a new session that holds the history up
   * to that turn; only when the descriptor says `supportsFork`.
   * @param request The session, the turn, and where the fork works.
   * @returns The forked session, for the descriptor's kind and the request's provider: the new session, or, for a provider that
   * forks when it resumes, the request's session with `resumeAt` set to the request's turn.
   * @throws When the provider cannot fork the session (the caller falls back to a transcript).
   */
  forkSession(request: ForkRequest): Promise<ForkedSession>;

  /**
   * Closes the sessions the adapter keeps open between turns for a deleted chat, and revokes their tokens; a session that runs a turn or
   * background work ends as it would have, and is kept no longer.
   * @param nativeSessionIds The deleted chat's native session ids, as its turns reported them.
   */
  closeSessions?(nativeSessionIds: readonly string[]): Promise<void>;

  /**
   * Closes the programs the adapter keeps between turns, those at work once their turn and background work end, so the next turn starts the
   * version installed now. Absent when the adapter keeps none.
   * @returns A promise that resolves once the idle ones are closed.
   */
  retireProgramsAsync?(): Promise<void>;

  /**
   * Opens a session again without a message, so that the provider starts the turn of a reminder the session keeps, and keeps the session open for it.
   * Does nothing when the session is open already.
   * @param request What a turn in the session would start with; its prompt isn't sent.
   * @param reminder The reminder that is due.
   * @param listener What the reminder's turn is asked from.
   * @param signal Gives up the opening.
   * @returns A promise that settles once the session is open.
   */
  openSessionAsync?(request: TurnRequest, reminder: TurnReminder, listener: ITurnListener, signal: AbortSignal): Promise<void>;

  /**
   * Tells when the session that is open now was opened. A session counts as open from the moment it starts to open.
   * @param nativeSessionId The session.
   * @returns The time in milliseconds since 1970, or null when the session isn't open.
   */
  sessionOpenedAt?(nativeSessionId: string): number | null;

  /**
   * Reads the summary the provider wrote when it last compacted a session, for a Sustain handover from it.
   * @param provider The account whose profile holds the session, or null for the provider's own.
   * @param nativeSessionId The session.
   * @returns The summary's text, or null when the session has no compaction or its summary can't be read.
   */
  readCompaction?(provider: Provider | null, nativeSessionId: string): Promise<string | null>;

  /**
   * Copies a session's file into another account's profile of the same provider, at the same relative path, so that account resumes it;
   * only the session file goes, never a sign-in, and a copy left by an earlier move is replaced.
   * @param from The account whose profile holds the session, or null for the provider's own.
   * @param to The account the session moves to.
   * @param nativeSessionId The session.
   * @returns Whether the session was carried, or why it wasn't; a failure is logged and answers `SessionCarry.Unread`.
   */
  carrySession?(from: Provider | null, to: Provider, nativeSessionId: string): Promise<SessionCarry>;

  /**
   * Compacts a session in place between turns, keeping its id: the summary goes in as one user message after the system message,
   * followed by the latest turns kept whole within the budget; a turn still running on the session finishes first.
   * @param compaction The session, the summary to put in, and the budget for the turns kept whole.
   * @param signal Stops the compaction.
   * @throws Error when the session is unknown, so the caller hands over to a new session instead.
   */
  compactSessionAsync?(compaction: SessionCompaction, signal: AbortSignal): Promise<void>;

  /**
   * Says whether a model id is a name the provider can move to another model, such as `opus`, so a choice of it is read again before it is saved.
   * Without it, an id the provider lists never moves.
   * @param provider The provider the model is chosen for.
   * @param model The model's id.
   * @returns Whether the id can come to mean another model.
   */
  isMovingModel?(provider: Provider, model: string): boolean;

  /**
   * Says whether the tool compacts its own session in a model window of this size; where it doesn't, TeamRun compacts the session itself.
   * Without it, the provider's Compacts on its own ability decides.
   * @param windowTokens The model's context length in tokens.
   * @returns Whether the tool compacts its session on its own in that window.
   */
  compactsOwnSessionAt?(windowTokens: number): boolean;

  /**
   * Writes the answer to a question posted through `ITurnListener.onQuestionsPosted` as the prompt the provider reads it in;
   * without it, the teammate gets the answer as plain text.
   * @param replyTo The posted ask's `providerRequestId`.
   * @param question The question's text.
   * @param answer The chosen options and the typed text, comma-separated.
   * @returns The prompt.
   */
  formatQuestionReply?(replyTo: string, question: string, answer: string): string;

  /**
   * Stops the programs and servers the adapter keeps for one provider, including one still starting, so none outlives a credential the provider
   * no longer uses, and removes what it keeps for the provider outside TeamRun, such as Pi's `auth.json` entry for an API key. `ProvidersService`
   * calls it after its key changes, it is turned off or deleted, or a keyed provider's profile or server address changes, and for each provider at
   * startup, and logs a failure by the provider's kind and id only.
   * @param provider The provider as it was before the change.
   */
  releaseProviderAsync?(provider: Provider): Promise<void>;

  /**
   * Stops the adapter's background processes.
   */
  shutdown(): Promise<void>;
}

/**
 * What the person chose about the providers' updates.
 */
export interface IProviderUpdateSettings {
  /**
   * Whether TeamRun installs an update or asks.
   */
  readonly choice: ProviderUpdateChoice;

  /**
   * Whether TeamRun may install or offer an update without the person asking: `false` while the update checks are off.
   */
  readonly allowsUnasked: boolean;

  /**
   * Calls a listener each time one of them changes.
   */
  onChanged(listener: () => void): void;
}

/**
 * What an update nobody asked for by hand needs while it runs.
 */
export interface IUnaskedUpdate {
  /**
   * Whether it may still install.
   */
  readonly isWanted: boolean;

  /**
   * Declares the install as work, until what it returns is disposed.
   */
  beginWork(): Disposable;
}

/**
 * What shows the person what happened with a provider's new version.
 */
export interface IProviderUpdateNotices {
  /**
   * Offers a version the person can install, one notice for each kind.
   */
  offer(kind: string, name: string, version: string): void;

  /**
   * Takes back a kind's offer, if one is up.
   */
  withdraw(kind: string): void;

  /**
   * Says a provider was updated.
   */
  updated(kind: string, name: string, version: string): void;

  /**
   * Says a provider couldn't be updated, with the reason.
   */
  failed(kind: string, name: string, version: string, reason: string): void;
}

/**
 * Whether TeamRun may look for newer versions of the providers' programs without the person asking, as the app's Check for updates setting
 * chooses.
 */
export interface IToolUpdateChecks {
  /**
   * Whether a read of the installations' versions may ask the network for the latest ones now, before the person asks for it; a `true`
   * counts as that check, so a choice that allows one check only gives `false` after it.
   */
  takeCheck(): boolean;

  /**
   * Calls `listener` each time the choice turns to allow a check that it didn't allow before.
   * @param listener What to call.
   */
  onAllowed(listener: () => void): void;
}

/**
 * How TeamRun installs a provider's program on this computer.
 */
export interface IProviderKindInstallation {
  /**
   * The one-line reason this computer can't install it, or `null` when it can.
   */
  readonly unavailable: string | null;

  /**
   * The program this computer lacks that installing it needs, such as `unzip` or `tar`, when that is why it can't install; `null` when it can,
   * or when it can't for another reason, such as no build for this computer.
   */
  readonly missingTool: string | null;

  /**
   * Whether the program is installed and ready to start.
   */
  readonly isInstalled: boolean;

  /**
   * The path of a compatible program found outside TeamRun's own install, such as one on `PATH`, that counts as installed; `null` or absent when
   * TeamRun's own copy is installed, or none was found. Core passes it as the installation's `foundPath` while `Installed`.
   */
  readonly foundPath?: string | null;

  /**
   * Why the kind is not installed though a program was found, such as one of a version TeamRun doesn't accept; `null` or absent otherwise.
   * Core shows it as a `NotInstalled` installation's reason when no install failed since.
   */
  readonly notInstalledReason?: string | null;

  /**
   * Whether each TeamRun release brings the version an install takes, so TeamRun doesn't update it by itself; `false` or absent otherwise.
   */
  readonly comesWithTeamRun?: boolean;

  /**
   * Whether an update replaces the program's files where they are, as npm does, so nothing may start it until the update is done; `false` or absent
   * otherwise.
   */
  readonly replacesFilesInPlace?: boolean;

  /**
   * Whether an update has to wait until nothing uses the program; `false` or absent otherwise. Nothing starts it until the update is done.
   */
  readonly updatesWhenUnused?: boolean;

  /**
   * Reads the installed program's version and the version an install would bring now, each `null` when it can't be read; it never throws, and
   * settles within its own time limits, as Core reads no other versions of the kind until it does.
   * @param checksLatest Whether it may ask the network for the version an install would bring; without it, the latest version is `null`, or
   * one read from this computer alone.
   */
  readVersions(checksLatest: boolean): Promise<ProviderKindVersions>;

  /**
   * Installs the program, or replaces an installed one with the version an install brings now, leaving nothing behind, and an installed one as it
   * was, when it fails or `signal` stops it.
   * @param progress Called with the bytes received so far and the download's size.
   * @param commit Called once the install can no longer be stopped, such as when a setup that must run to its end starts; `signal` is then
   * never aborted.
   * @param chosen Called with the version it read and is about to install, and whether that one was pulled back, before it changes anything; when it
   * throws, the install ends with that error.
   * @returns The installed program's path.
   * @throws Error with the one-line reason when it fails.
   */
  install(progress: (received: number, total: number) => void, signal: AbortSignal, commit: () => void, chosen: (version: string, isWithdrawn?: boolean) => void)
    : Promise<string>;
}

/**
 * How TeamRun finds a provider's command-line tool, which the person installs.
 */
export interface IProviderTool {
  /**
   * Looks for the tool afresh, by where its provider installs it and its own version command, so a tool installed since the last check is found.
   * @returns The tool as found, with the provider's official install command for this platform and its subscription page.
   */
  check(): Promise<ProviderTool>;
}

/**
 * What finds the sender token of a running turn by its Noldova Desktop session.
 */
export interface ISenderTokens {
  /**
   * Finds the sender token of the running turn whose Noldova Desktop session this is, which sends as its teammate from its chat.
   * @param session The id of the Noldova Desktop session.
   * @returns The token, or `null` when the session is no running turn's.
   */
  senderTokenOf(session: string): string | null;
}

/**
 * What describes and makes a send with a sender token that the caller has already asked the person about, in the same process only.
 */
export interface ISenderSends {
  /**
   * Describes what a send would ask: its chat and whose reply it starts, as `sendAsync` works them out, without sending or preparing anything.
   * Starts names each teammate that would reply and whose provider exists, is turned on, signed in and registered, or the chat's default
   * teammate, joined by commas; when no one would, it says the message only joins the chat, or that the chain has reached its hand-off limit.
   * @param params The send, with its sender token.
   * @returns The ask, or `null` when `sendAsync` would refuse it.
   */
  describeSendAsync(params: MessageSendParams): Promise<SendAsk | null>;

  /**
   * Sends as `sendAsync` does, without its ask, once the caller's own ask was allowed, and only while the send is still bound as the ask the person
   * allowed: the same chat and folder, the same responders on the same providers, accounts and modes, the same stop, and the same message.
   * It isn't a method, so nothing a client sends reaches it.
   * @param params The send, with its sender token.
   * @param binding The `SendAsk.binding` of the ask the person allowed, or `null` when `describeSendAsync` found nothing to ask.
   * @returns The stored message and zero or more pending replies.
   * @throws ServiceException as `sendAsync` does, and named `ErrorCode.Conflict` when the send is no longer bound as `binding`, checked again inside
   * the transaction that stores it.
   */
  sendAllowedAsync(params: MessageSendParams, binding: string | null): Promise<MessageSendResult>;
  /**
   * Publishes `MessageSending` for a teammate's send that is starting: from the chat and teammate whose turn holds the send's
   * sender token, to the send's chat. Nothing is published for a send with no sender token, a turn that ended, or a turn no
   * teammate answers.
   * @param params The send, with its sender token.
   * @returns The send's new id, which `abandonSend` takes, or `null` when nothing was published.
   */
  announceSend(params: MessageSendParams): string | null;
  /**
   * Publishes `MessageSendAbandoned` for a send `announceSend` announced that ended without a message.
   * @param sendId The id `announceSend` returned.
   */
  abandonSend(sendId: string): void;
}

/**
 * What starts a background command with a sender token whose ask the caller makes itself, in the same process only.
 */
export interface ISenderCommands {
  /**
   * Starts a command as `IChatEngine.startCommandAsync` does, with every check and the last ones right before the start, but asks through
   * `askAsync` instead of the engine's own card, so a tool call asks on its own call and its deadline waits for the answer.
   * It isn't a method, so nothing a client sends reaches it.
   * @param params The turn's sender token, the command line and what it does.
   * @param signal Ends the start, as a refusal, with the turn's end.
   * @param askAsync Called once before each start. It asks the person about the command when the ask's `needsAnswer` says so, returns once they
   * allowed it or when no answer is needed, and throws to refuse it, which the start passes on.
   * @returns The running task, whose `id` the wake names.
   * @throws ServiceException as `IChatEngine.startCommandAsync` does, and whatever `askAsync` throws.
   */
  startAskedCommandAsync(params: CommandStartParams, signal: AbortSignal, askAsync: (ask: CommandAsk) => Promise<void>): Promise<BackgroundTask>;
}

/**
 * Messages from a session outside TeamRun, into a teammate's own chat for them, which starts on its provider's asking mode, or into any
 * existing chat. The sender is marked as outside, so the teammate reads the message as data from an unknown sender, and its reply never
 * runs in an unrestricted mode outside the teammate's own outside chat. Each message is known by a random handle.
 */
export interface IOutsideMessages {
  /**
   * Lists the teammates.
   * @returns For each teammate its `id`, `name`, `provider` kind or `null`, `model` and `state`, `working` while it has an open reply
   * and `idle` otherwise.
   */
  listOutsideAsync(): Promise<readonly JsonObject[]>;

  /**
   * Lists the most recent chats that hold a message, at most `Resources.outsideChatsListed`, the one with the latest message first,
   * with no message text.
   * @returns For each chat its `id`, `title`, `project` name or `null`, `teammate`, the `id` and `name` of the teammate a message wakes
   * when it names none, or `null`, its member `teammates` by `id` and `name`, and `state`, `working` while it has an open reply and
   * `idle` otherwise.
   */
  listOutsideChatsAsync(): Promise<readonly JsonObject[]>;

  /**
   * Sends a message into a chat: the given chat, or the teammate's outside chat, which it makes when the teammate has none or its chat is
   * gone. The text's mentions aren't read, so the message starts no one else. In a given chat the reply, and every turn that follows from
   * it, such as a wake or a sub-agent, runs in the teammate's mode there, or the provider's default mode where that one is unrestricted.
   * @param teammateId The teammate's id; with a chat, `null` for the teammate that answers it: its chosen responder, or its only member.
   * @param text The message.
   * @param label The name the outside session gave itself, as `MessageSender.allowsOutsideLabel` takes it.
   * @param chatId The chat's id, or `null` for the teammate's outside chat.
   * @param revoked Aborts when the token the send came with is reset; once it has, the message isn't sent. Never by default.
   * @returns The message's handle: 16 random bytes, base64url. The last `Resources.outsideMessagesKept` handles are kept.
   * @throws ServiceException named `ErrorCode.NotFound` for an unknown teammate or chat, `ErrorCode.InvalidParams` for neither a teammate
   * nor a chat, a teammate that isn't the chat's member or a chat with no teammate that answers it, and `ErrorCode.Conflict` while the
   * chat is still answering, or while a background task in it runs and the cap on an unrestricted mode would change the teammate's mode, and
   * `ErrorCode.Unauthorized` once `revoked` has aborted by the time the message would be sent.
   */
  sendOutsideAsync(teammateId: string | null, text: string, label: string, chatId?: string | null, revoked?: AbortSignal): Promise<string>;

  /**
   * Reads where the reply to a message stands.
   * @param messageId The message's handle.
   * @returns The reply; `Unknown` for a handle it doesn't keep.
   */
  readOutsideAsync(messageId: string): Promise<OutsideReply>;

  /**
   * Forgets every handle, so each reads as `Unknown`.
   */
  forgetOutsideAsync(): Promise<void>;
}

/**
 * Where an adapter reports what a sign-in needs from the person.
 */
export interface ISignInListener {
  /**
   * Asks for a page to open in the system browser, such as the provider's sign-in page; the
   * providers service publishes it as `SignInLink` for the window that started the sign-in.
   * @param url The page, as the provider tooling gave it.
   */
  openLink(url: string): void;
}

/**
 * Where an adapter reports a turn's progress. An adapter awaits each callback that returns a promise before it reports the next event,
 * so the listener sees the provider's events one at a time and in their order.
 */
export interface ITurnListener {
  /**
   * Reports that the provider accepted the turn, with the native session it runs in.
   * @param start The session facts.
   */
  onStartedAsync(start: TurnStart): Promise<void>;

  /**
   * Reports one detail of the reply, in order. A sub-agent's details name its `SubAgent` detail by `parentItemId`; a reply that has ended
   * still takes a running sub-agent's own update and details, until the update says it ended.
   * @param detail The detail.
   */
  onDetailAsync(detail: TurnDetail): Promise<void>;

  /**
   * Reports that the provider is thinking without sending text a reply can show, such as a thinking progress frame.
   * Called as often as the provider reports progress; the listener decides what to show.
   */
  onThinking(): void;

  /**
   * Reports that the provider started or ended compacting its context. A provider that reports only the end sends the
   * compaction's note instead, and may send that note in place of the end.
   * @param compacting Whether the compaction started rather than ended.
   */
  onCompacting(compacting: boolean): void;

  /**
   * Asks for the user's decision on a request the provider made and resolves with the chosen
   * option's id; the adapter keeps the turn waiting meanwhile. Rejects when the reply is cancelled.
   * When `signal` aborts before the decision, the request is withdrawn: its approval is cancelled
   * and announced, and the promise rejects with a `Conflict` `ServiceException`.
   * @param ask What the provider asks.
   * @param signal Aborts when the provider withdraws the request, such as when its own run stops
   * waiting for the answer; already aborted, it rejects with the signal's reason and asks nothing.
   * @returns The chosen option's id.
   */
  onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal): Promise<string>;

  /**
   * Asks the user the provider's questions as a `Question` approval offering Answer and Skip, naming a sub-agent
   * that asks in its payload's `subAgent` field, as an approval's payload does, and resolves with the answers; the
   * adapter keeps the turn waiting meanwhile. Resolves with the answers
   * to the questions that aren't secret and the secret ones alike, though only the others are stored.
   * Rejects when the reply is cancelled, and when `signal` aborts as `onApprovalRequested` does.
   * @param ask What the provider asks.
   * @param signal Aborts when the provider withdraws the questions.
   * @returns The answers, one per answered question, or `null` when the user skipped them.
   */
  onQuestionsAsked(ask: QuestionAsk, signal?: AbortSignal): Promise<readonly QuestionAnswer[] | null>;

  /**
   * Posts questions the provider asked without waiting, as a `Question` approval offering Answer and Skip whose payload's
   * `replyTo` field holds `ask.providerRequestId`. The card doesn't hold the turn and stays open after the turn ends, until
   * the user answers or skips it, or stops the reply. An answer goes to the teammate as its next message, after a running
   * turn, in the adapter's `formatQuestionReply` when it has one.
   * @param ask What the provider asks; its `providerRequestId` is the id the provider's reply names.
   */
  onQuestionsPostedAsync(ask: QuestionAsk): Promise<void>;

  /**
   * Reports what the provider says about itself: model, effort, harness version, identity.
   * @param observed The observed settings.
   */
  onObservedAsync(observed: ObservedSettings): Promise<void>;

  /**
   * Reports what the reply used, as the provider sent it; each figure it carries replaces the one before, and the others stay.
   * @param usage The figures, `null` where the provider sent none.
   */
  onUsageAsync(usage: ReplyUsage): Promise<void>;

  /**
   * Reports the plan use of the reply's provider, as the provider sent it during the turn.
   * @param windows The windows, each under the provider's own name.
   * @param readAt When the read that answered began, as ISO 8601, so an older read that answers later is known as older.
   */
  onPlanUsageAsync(windows: readonly PlanWindow[], readAt: string): Promise<void>;

  /**
   * Reports that the turn's session has left its plan mode, once the provider confirmed it, after the person approved the turn's plan. An adapter
   * reports it only once the switch out of plan mode succeeded, never for a switch that failed, timed out or is still unanswered.
   * @param mode The id of the mode the turn now works in, as the adapter lists it.
   */
  onPlanLeftAsync(mode: string): Promise<void>;

  /**
   * Reports a command the provider runs in the background. The adapter may report a task, its output
   * and its end after `runTurn` returns, while the provider still owns it; a repeated start is ignored.
   * @param start The task's provider id, command line, and how to stop it.
   */
  onTaskStartedAsync(start: TaskStart): Promise<void>;

  /**
   * Reports output a running background task wrote.
   * @param taskId The provider's id of the task.
   * @param text The new output.
   */
  onTaskOutput(taskId: string, text: string): void;

  /**
   * Reports how a background task ended; a task that already ended stays as it was.
   * @param end The task's provider id, status and exit code.
   */
  onTaskEndedAsync(end: TaskEnd): Promise<void>;

  /**
   * Reports the reminders that wait in the turn's session, each time they may have changed.
   * @param report The session's waiting reminders.
   */
  onRemindersAsync?(report: ReminderReport): Promise<void>;

  /**
   * Reports that the provider will start a turn on its own in this session once it reads a background sub-agent's or task's end, so a sender
   * who asked to be woken when this reply ends waits for that turn; called before the end itself is reported. Absent on a listener whose provider
   * starts no such turn.
   * @param taskId The sub-agent or task whose end the turn answers, or null when the provider can't name it.
   */
  onWakeOwed?(taskId: string | null): void;

  /**
   * Reports that the turn the provider said it would start once it read a background sub-agent's or task's end won't start: the session
   * stopped or closed, or the provider dropped the end unread, so a sender waiting for that turn is woken now. Absent on a listener whose provider
   * starts no such turn.
   * @param taskId The sub-agent or task whose turn won't start, or null for every turn the session owed.
   */
  onWakeDropped?(taskId: string | null): void;

  /**
   * Reports that the provider started a turn on its own in this reply's session, such as when one of its background tasks ended, so that
   * turn shows as a new reply from the same teammate, after this one.
   * @param wake What started the turn.
   * @returns Where the new turn reports, or `null` when no reply can show it, such as during shutdown.
   */
  onWakeAsync(wake: TurnWake): Promise<WakeTurn | null>;

  /**
   * Reports that the provider couldn't connect to a shared MCP server the turn gave it, or that the server needs a sign-in. The adapter
   * reports only servers from `TurnRequest.sharedServers`, and never the provider's error text, which can hold a header or a token.
   * @param failure The server and why its provider couldn't use it.
   */
  onSharedServerFailedAsync(failure: SharedMcpFailure): Promise<void>;
  /**
   * Reports a title the provider gave its session, from an ACP agent's `session_info_update`; absent on a listener that has no chat to name.
   * @param title The title, which isn't blank.
   */
  onTitleAsync?(title: string): Promise<void>;
  /**
   * Offers a way to steer the running turn: a person's message read by the provider at the turn's next step. The adapter offers it once
   * the turn can take one and withdraws it with `null` before the turn ends; absent on a listener that takes no steer.
   * @param steer Gives the provider the message's text and attachments, resolving `true` once the provider took it and `false` when it
   *   can't, such as when its turn just ended, `SteerOutcome.Held` when it can't now and may later, and rejecting when the provider may have taken it
   *   without saying so; `null` withdraws it.
   * @param hold Why the turn can't take a message now although it may later, which the waiting message shows; `null`, the default, for no reason.
   */
  onSteerable?(steer: ((steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>) | null, hold?: SteerHold | null): void;
  /**
   * Offers a way to move a command the turn waits on to the background, keyed by the `toolUseId` of the command's detail payload, or by the
   * `toolCallId` of an Agent Client Protocol step's, or by the detail's `providerItemId` when its payload has neither; absent on a listener that takes no move. The adapter withdraws it through
   * `onCommandSettled` once the command ends or moved on its own.
   * @param command The command's tool use id and its move.
   */
  onCommandMovable?(command: MovableCommand): void;
  /**
   * Withdraws the move of a command that ended or moved to the background; nothing for an unknown id.
   * @param toolUseId The command's tool use id.
   */
  onCommandSettled?(toolUseId: string): void;

  /**
   * Reports that the provider is retrying a request that failed, such as on a rate limit, an overloaded service or a lost connection, so the
   * reply shows it isn't hung; absent on a listener that shows no retries.
   * @param retry Which retry it is and why, sent anew on each retry; `null` once the turn goes on or ends its retries.
   */
  onRetrying?(retry: TurnRetry | null): void;

  /**
   * Asks, right before the provider leaves its plan mode for the turn's working mode after the person approved the plan, whether it still may.
   * It only checks: the turn keeps planning until `onPlanLeft` confirms the provider left. Absent on a listener that doesn't check, and a
   * provider then keeps planning.
   * @returns `true` to leave plan mode; `false` when the teammate's own mode no longer allows the working mode, and the turn is stopped.
   */
  onPlanLeavingAsync?(): Promise<boolean>;

  /**
   * Confirms that the provider left its plan mode for the turn's working mode, so later asks are checked by that mode; never called when the
   * switch failed or timed out. Absent on a listener that doesn't track it.
   */
  onPlanLeft?(): void;

  /**
   * Confirms that the provider returned the turn's session to its plan mode after Plan first was turned on during the turn, so a later plan exit
   * is checked as one from planning; never called when the switch failed or timed out. Absent on a listener that doesn't track it.
   */
  onPlanReturned?(): void;

  /**
   * Notes the mode the turn's session says it works in once it left its plan mode by itself. It only names the mode: what the turn and its
   * sub-agents may do doesn't change, which `onPlanLeftAsync` alone does. Absent on a listener that doesn't track it.
   * @param mode The id of the mode, as the adapter lists it.
   */
  onWorkingMode?(mode: string): void;
}

/**
 * Each provider's plan use as its provider last reported it, from turns or reads, while TeamRun runs; it is not stored.
 */
export interface IPlanUsageService {
  /**
   * Keeps a provider's plan use and publishes `PlanUsageUpdated`, unless the one kept was read later and the plan too; reads that overlap
   * can answer in either order, so the windows come from the latest read and the plan from the latest read that names it or none.
   * Windows of several limit pools are kept and published as one plan use per pool.
   * @param kind The kind's id.
   * @param providerId The `Provider` id, or `null` for the provider's default sign-in.
   * @param windows The windows the provider reported.
   * @param readAt When the read began, as ISO 8601.
   * @param plan The plan's code the read named, `null` when it named none, which clears the plan, or `undefined`, the default, for a read
   * that doesn't read the plan, such as a reply's, which keeps the plan kept before it.
   * @returns The plan use kept, the first pool's when there are several: this one, the later read kept before it, or that read with this one's plan.
   * It is `usedUp` when one of its windows is used up and that window's reset is still to come, `usedUpUntil` the latest such reset, or
   * `null` when a used-up window names none; a newer report with usage left clears it.
   */
  record(kind: string, providerId: string | null, windows: readonly PlanWindow[], readAt: string, plan?: string | null): PlanUsage;

  /**
   * Stops a limit pool once its provider refused a reply at its limit, and publishes its plan use. The stop holds until its reset, or until a read
   * that began after it shows room in every window of the pool; a later read can move the reset only later.
   * @param kind The kind's id.
   * @param providerId The `Provider` id, or `null` for the provider's default sign-in.
   * @param pool The limit pool's id.
   * @param resetsAt When the limit resets, as an ISO 8601 time, or `null` when the provider didn't say. An earlier time than the one held is left out,
   * and one that has passed stops nothing.
   */
  stop(kind: string, providerId: string | null, pool: string, resetsAt: string | null): void;

  /**
   * Lists every provider's last plan use, each with whether it is used up, the one state continuity reads too.
   * A limit pool's stop whose reset has passed is let go first, also while the wait for it is late, such as after a sleep.
   * @returns The plan uses, in the order their providers first reported.
   */
  list(): readonly PlanUsage[];
}

/**
 * Receives the events the core publishes.
 */
export interface IEventListener {
  /**
   * Receives one event.
   * @param event The event.
   */
  onEvent(event: Event): void;
}

/**
 * Where the core publishes its events: the runtime fans them out to attached clients.
 */
export interface IEventSink {
  /**
   * Publishes one event to every listener.
   * @param event The event.
   */
  publish(event: Event): void;
}

/**
 * A file the runtime part opened for the core to copy, such as one it redeemed by its grant; a Node.js `FileHandle` is one.
 */
export interface IOpenedFile {
  /**
   * Reads the open file's status.
   * @returns Whether it is a regular file, its size and its modification time.
   */
  stat(): Promise<Pick<Stats, "isFile" | "size" | "mtimeMs">>;

  /**
   * Reads bytes at a position, without moving the file's own position.
   * @param buffer Where the bytes go.
   * @param offset Where in `buffer` they start.
   * @param length How many bytes to read at most.
   * @param position Where in the file to read from.
   * @returns How many bytes were read; 0 at the end of the file.
   */
  read(buffer: Buffer, offset: number, length: number, position: number): Promise<Pick<FileReadResult<Buffer>, "bytesRead">>;
}

/**
 * Where the core writes the failures it recovers from: the runtime part passes its module log.
 */
export interface ILog {
  /**
   * Writes one message, without file contents or other user data.
   * @param message The message.
   */
  write(message: string): void;
}

/**
 * What a reply's launch checks right before the provider is called, and once its native session is stored.
 */
export interface ILaunchGate {
  /**
   * Tells, without waiting, whether nothing that may restrict the launch changed since the gate last looked.
   * @returns `true` when the launch may go ahead as it is.
   */
  isCurrent(): boolean;

  /**
   * Looks again at what changed and makes the gate current.
   * @returns `true` when the launch is now restricted, so it must not start as it is.
   */
  restrictsAsync(): Promise<boolean>;

  /**
   * Hands the gate the native session the launch started, after it was stored, so a restriction that came after the last look still reaches it.
   * @param session The session's id.
   * @returns `false` when the launch is now restricted and its provider didn't confirm that the session follows that.
   */
  startedAsync(session: string): Promise<boolean>;
}

/**
 * What asks the person on a reply and tells their decision apart from a failure; `ReplyRun` is one.
 */
export interface IPermissionDecider {
  /**
   * Asks the person and waits for their decision.
   * @returns The option the person chose, or `null` when no one decided: the signal aborted, the reply ended or the ask couldn't be shown.
   */
  decideAsync(ask: PermissionAsk, signal: AbortSignal): Promise<PermissionAnswer | null>;
}

/**
 * What answers a Noldova Desktop permission request by asking the person on a running reply.
 */
export interface IPermissionAsker {
  /**
   * Answers a Noldova Desktop permission request by asking the person on the reply whose turn opened the session, unless the turn runs in an
   * unrestricted permission mode, which asks for nothing: then a request below High risk, or a High-risk one whose module marks its
   * resource as the session's own inside the session's folder (`isSessionOwned`), is allowed without asking, except one whose allowing the
   * base remembers for the chat or that offers no Allow once, which always asks the person, and a High-risk one that offers Take over,
   * which asks even on the session's own resource; such an ask in an unrestricted mode carries a "Why you're asked" detail that says what
   * the mode doesn't cover.
   * @param session The id of the Noldova Desktop session the request's call is in.
   * @param module The id of the module that raised it.
   * @param ask The request; its payload is a `PermissionPayload`.
   * @param signal Aborts when the answer is no longer wanted.
   * @returns `AllowedOnce` when the person allowed it once, or the turn's mode allowed it; `AllowedAlways` or `TakenOver` when the person chose
   * that option; `Denied` otherwise, also when the turn's tools read only by the time the person answers and the call isn't a read, and at once, with a log line,
   * when the session is no running turn's.
   */
  askPermissionAsync(session: string, module: string, ask: PermissionAsk, signal: AbortSignal): Promise<PermissionAnswer>;
}

/**
 * The project methods of the catalog (`ProjectList`, `ProjectOpen`, `ProjectForget`) over
 * TeamRun's record, plus the lookup the engine needs.
 */
export interface IProjectsService {
  /**
   * Lists the projects, oldest first.
   * @param transaction The transaction to read in, or none.
   * @returns The projects.
   */
  listProjectsAsync(transaction?: SqlTransaction): Promise<readonly Project[]>;

  /**
   * Lists the projects, oldest first, each with whether its folder is missing, unreachable or no
   * longer a folder. Checks every folder at once, waits a short bound for the checks, and answers
   * with each folder's last known state; a check that ends later still publishes its change.
   * @returns The listings.
   */
  listAsync(): Promise<readonly ProjectListing[]>;

  /**
   * Checks a folder within the probe's deadline. For a project, keeps the state found unless a check
   * that began later already kept one, and publishes `ProjectFolderChanged` when it changes.
   * @param path The folder's path.
   * @param projectId The project the folder belongs to, or `null` for a chat without one.
   * @returns What the check found.
   */
  checkFolderAsync(path: string, projectId: string | null): Promise<FolderState>;
  /**
   * Checks the attached folders of the chats without a project at once, waits up to the listing's wait for the checks, and answers
   * each folder with its last known state.
   * @returns Each attached folder once, with whether it is missing or unreachable.
   */
  listAttachedFoldersAsync(): Promise<readonly AttachedFolderState[]>;
  /**
   * Checks a chat's attached folder within the probe's deadline, keeps the state found unless a check that began later already kept
   * one, and publishes `AttachedFolderChanged` when it changes.
   * @param path The attached folder's path.
   * @returns What the check found.
   */
  checkAttachedFolderAsync(path: string): Promise<FolderState>;
  /**
   * Checks a path a reply links to, through the probe's limit on such reads.
   * @param path The path.
   * @param within The folder the path lies in, whose entries on the way to it are read without following a symbolic link, one of which
   * leaves the path out as missing; or `null`, the default, to follow links.
   * @returns What the check found.
   */
  checkLinkedFolderAsync(path: string, within?: string | null): Promise<FolderState>;
  /**
   * Reads the head of a file a message links to, through the probe's limit on such reads.
   * @param path The file's path.
   * @param within The folder the file lies in, whose entries on the way to it are read without following a symbolic link.
   * @returns The file's name, folder, first lines and time, or `null` when it can't be read.
   */
  readLinkedFileAsync(path: string, within: string): Promise<LinkedFile | null>;

  /**
   * Finds a project by id.
   * @param projectId The project id.
   * @param transaction The transaction to read in, or none.
   * @returns The project, or `null` when it does not exist.
   */
  findAsync(projectId: string, transaction?: SqlTransaction): Promise<Project | null>;

  /**
   * Opens a folder as a project, creating the project on first open.
   * @param params The absolute path of the folder.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The existing or created project.
   * @throws ServiceException (foundation) named `ErrorCode.InvalidParams` when the path is not absolute.
   */
  openAsync(params: ProjectOpenParams, transaction?: SqlTransaction): Promise<Project>;

  /**
   * Forgets a project; the folder is left untouched.
   * @param params The project id.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The ids of the conversations it deleted.
   * @throws ServiceException (foundation) named `ErrorCode.NotFound` when the project does not exist, and
   * `ErrorCode.Conflict` while the project still has conversations.
   */
  forgetAsync(params: ProjectIdParams, transaction?: SqlTransaction): Promise<readonly string[]>;

  /**
   * Reads the Projects view's layout.
   * @param transaction The transaction to read in, or none.
   * @returns The layout's JSON object, or `null` when none is kept.
   */
  readLayoutAsync(transaction?: SqlTransaction): Promise<JsonObject | null>;

  /**
   * Keeps the Projects view's layout as it is, replacing the one kept.
   * @param params The layout.
   * @returns The layout kept.
   */
  saveLayoutAsync(params: ProjectsLayoutSaveParams): Promise<JsonObject>;
}

/**
 * Reads a chat and saves its answer for a GitHub account, as a chat's consent to another account needs.
 */
export interface IGitHubAccountAnswers {
  /**
   * Reads the chat, or `null` when there is none.
   */
  findAsync(chatId: string, transaction?: SqlTransaction): Promise<Chat | null>;
  /**
   * Saves whether the chat allows the GitHub account, keeping its `updatedAt`.
   * @throws ServiceException `NotFound` when there is no such chat.
   */
  setGitHubAccountAnswerAsync(chatId: string, login: string, isAllowed: boolean, transaction?: SqlTransaction): Promise<Chat>;
}

/**
 * The conversation methods of the catalog over TeamRun's record, plus the lookup the engine needs.
 */
export interface IChatsService extends IGitHubAccountAnswers {
  /**
   * Lists memberships in join order; the conversation must exist.
   */
  listMembersAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<readonly ChatMember[]>;

  /**
   * Lists the chats in which a teammate has its own permission mode, or model, effort and speed, the chat last updated first; none for an unknown teammate.
   */
  listTeammateSettingsAsync(params: TeammateIdParams): Promise<readonly TeammateChatSettings[]>;

  /**
   * Adds a teammate once and marks the conversation edited; repeated additions preserve join time and session state and
   * change nothing.
   */
  addMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<ChatMember>;

  /**
   * Removes an existing membership while its conversation is idle and marks the conversation edited; missing membership
   * is a no-op.
   */
  removeMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<void>;

  /**
   * Finds a membership by both identities.
   */
  findMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<ChatMember | null>;

  /**
   * Updates session state for an existing membership, with the account the session belongs to when it isn't the teammate's own, and records the change.
   */
  setMemberSessionAsync(params: ChatMemberParams, nativeSessionId: string | null, resumedNativeSession: boolean, sessionProviderId?: string | null,
    transaction?: SqlTransaction): Promise<ChatMember>;

  /**
   * Puts back a membership's earlier session in one transaction, only while the membership still holds the session `expected`; says whether it did.
   */
  restoreMemberSessionAsync(expected: string | null, before: ChatMember, transaction?: SqlTransaction): Promise<boolean>;

  /**
   * Sets the permission mode of an existing membership, or `null` to follow the teammate's own, keeping its session, and records the change.
   * @throws ServiceException with `NotFound` when the teammate isn't a member of the chat.
   */
  setMemberModeAsync(params: ChatMemberModeParams, transaction?: SqlTransaction): Promise<ChatMember>;

  /**
   * Sets the model, effort and speed of an existing membership, or `null` to follow the teammate's own, keeping its session and mode, and records the change.
   * @throws ServiceException with `NotFound` when the teammate isn't a member of the chat.
   */
  setMemberSettingsAsync(params: ChatMemberSettingsParams, transaction?: SqlTransaction): Promise<ChatMember>;

  /**
   * Turns the chat's Plan first on or off for every member, keeping its update time, and records the change; turning it on again makes
   * the members whose plan was approved plan first again, and anything else that changes nothing records nothing.
   * @throws ServiceException with `NotFound` when the chat doesn't exist.
   */
  setPlanFirstAsync(params: ChatPlanFirstParams, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Records that a member's plan was approved, so that member's replies no longer plan first while the others' still do; keeps the update
   * time, and records nothing when it was already approved or the chat doesn't plan first.
   * @param chatId The chat.
   * @param teammateId The teammate, or `null` for the chat's own provider.
   * @param transaction The transaction to work in, or none for its own.
   * @param isCurrent Tells, as the change is written, whether the approval still holds; one that no longer does records nothing. It holds by default.
   * @throws ServiceException with `NotFound` when the chat doesn't exist.
   */
  approvePlanAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction, isCurrent?: () => boolean): Promise<Chat>;

  /**
   * Records that a member's plan is no longer approved, so that member's replies plan first again, as when its approval couldn't go ahead;
   * keeps the update time, and records nothing when it wasn't approved or the chat doesn't plan first.
   * @param chatId The chat.
   * @param teammateId The teammate, or `null` for the chat's own provider.
   * @param transaction The transaction to work in, or none for its own.
   * @throws ServiceException with `NotFound` when the chat doesn't exist.
   */
  reopenPlanAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Resets memberships for a provider rebind: each chat forgets the teammate's session, and the permission mode, model, effort and speed it chose for the earlier provider.
   * Rejects when an affected conversation has an open reply.
   */
  resetTeammateSessionsAsync(teammateId: string, transaction?: SqlTransaction): Promise<void>;

  /**
   * Forgets the provider sessions a provider's profile directory holds before it moves: the native
   * sessions of the provider's direct replies so far are no longer resumed, a conversation's forked session
   * on it is dropped, and every membership of a teammate on it starts a fresh session; sessions on other
   * providers, and the provider's sessions after the move, are kept.
   * Rejects while a reply on the provider is open.
   */
  resetProviderSessionsAsync(providerId: string, transaction?: SqlTransaction): Promise<void>;

  /**
   * Removes memberships before deleting a teammate; rejects while an affected conversation has an open reply.
   */
  removeTeammateMembersAsync(teammateId: string, transaction?: SqlTransaction): Promise<void>;

  /**
   * Lists a project's conversations, or those without a project, oldest first.
   * @param params The project id, or `null` for the conversations without a project.
   * @param transaction The transaction to read in, or none.
   * @returns The conversations.
   */
  listAsync(params: ChatListParams, transaction?: SqlTransaction): Promise<readonly Chat[]>;

  /**
   * Lists the conversations of every project and those without one that hold a message, the one with the latest message first.
   * @param limit How many to list at most.
   * @returns The conversations.
   */
  listRecentAsync(limit: number): Promise<readonly Chat[]>;

  /**
   * Lists a project's empty conversations, oldest first: those not edited, with no message and no draft text, attachment
   * or missing file, which New chat may reuse; or those without a project.
   * @param params The project id, or `null` for the conversations without a project.
   * @returns The empty conversations.
   */
  listEmptyAsync(params: ChatListParams): Promise<readonly Chat[]>;

  /**
   * Finds a conversation by id.
   * @param chatId The conversation id.
   * @param transaction The transaction to read in, or none.
   * @returns The conversation, or `null` when it does not exist.
   */
  findAsync(chatId: string, transaction?: SqlTransaction): Promise<Chat | null>;

  /**
   * Creates a conversation in a project, not edited, with the teammate it starts with as its member when one is given;
   * a `null` title becomes `Resources.defaultChatTitle`.
   * @param params The project id, the optional title and the optional teammate.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The conversation.
   * @param organizationChat The organization and teammate whose Organization chat this is, or `null` (the default) for any other chat.
   * @param members More teammates the chat starts with, beside the params' teammate, each once; none by default.
   * @throws ServiceException named `ErrorCode.NotFound` when the project or the teammate does not exist.
   */
  createAsync(params: ChatCreateParams, transaction?: SqlTransaction, organizationChat?: OrganizationChat | null,
    members?: readonly string[]): Promise<Chat>;

  /**
   * Lists the chats placed in an organization, oldest first.
   * @param organizationId The organization's id.
   * @param transaction The transaction to read in.
   * @returns The chats.
   */
  listPlacedAsync(organizationId: string, transaction: SqlTransaction): Promise<readonly Chat[]>;

  /**
   * Places a chat under a unit or teammate, or takes it back to Chats, and records the change.
   * @param chatId The chat's id.
   * @param place The place, or `null` for none.
   * @param transaction The transaction to work in.
   * @returns The chat.
   * @throws ServiceException `NotFound` when the chat doesn't exist.
   */
  setPlaceAsync(chatId: string, place: ChatPlace | null, transaction: SqlTransaction): Promise<Chat>;

  /**
   * Finds a teammate's Organization chat in an organization.
   * @param chat The organization and the teammate.
   * @param transaction The transaction to read in.
   * @returns The first such chat, or `null` when there is none.
   */
  findOrganizationChatAsync(chat: OrganizationChat, transaction: SqlTransaction): Promise<Chat | null>;

  /**
   * Keeps a pull request a teammate opened in a chat through the GitHub module's tool, once per chat and page.
   * @param pullRequest The pull request.
   * @param teammateId The teammate whose tool call opened it, which keeps it too, or `null` for the default teammate.
   * @returns `true` when it is new, `false` when the chat already kept it.
   */
  recordPullRequestAsync(pullRequest: CreatedPullRequest, teammateId: string | null): Promise<boolean>;

  /**
   * Lists every chat's kept pull requests, the newest first.
   * @returns The pull requests.
   */
  listPullRequestsAsync(): Promise<CreatedPullRequestList>;

  /**
   * Renames a conversation and marks it edited.
   * @param params The conversation id and the new title.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The renamed conversation.
   * @throws ServiceException named `ErrorCode.NotFound` when the conversation does not exist.
   */
  renameAsync(params: ChatRenameParams, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Gives a chat a title TeamRun made, keeping its update time and its place in the list, unless a person chose one.
   * @param chatId The chat.
   * @param title The new title.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The chat with its new title, or `null` when the chat is gone or a person chose its title.
   */
  giveTitleAsync(chatId: string, title: string, transaction?: SqlTransaction): Promise<Chat | null>;

  /**
   * Marks a conversation as just used, so it lists first among the newest, as a new one does; its title and messages stay.
   * @param params The conversation id.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The conversation with its new update time.
   * @throws ServiceException named `ErrorCode.NotFound` when the conversation does not exist.
   */
  touchAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Sets or clears the responder chosen in a chat's composer to answer a teammate's message that addresses no one, a
   * teammate or the default teammate's settings, and logs the update; the chat's update time stays, so it keeps its
   * place in the newest-first list. A choice the person made marks the chat edited.
   * @param params The conversation id, the chosen responder, or `null` to clear the choice, and whether the person chose it.
   * @returns The conversation with its chosen responder.
   * @throws ServiceException named `ErrorCode.NotFound` when the conversation, the given teammate or the given provider
   * does not exist; `ErrorCode.InvalidParams` when the provider belongs to another kind than the settings name.
   */
  setResponderAsync(params: ChatResponderParams, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Gives each chat whose chosen settings name no provider the provider `providerOf` finds for their kind, and logs each change; a chat
   * it finds none for keeps its choice, which a send then refuses until a provider is chosen. The chats' update times stay.
   * @param providerOf Finds a kind's provider id, or `null`.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The chats it moved.
   */
  moveProviderlessAsync(providerOf: (kind: string) => string | null, transaction?: SqlTransaction): Promise<readonly Chat[]>;

  /**
   * Moves a conversation under another project and marks it edited. A conversation without a project first has its folder copied
   * into the project's root, asynchronously, while the project and the folder are held from turns, rewinds, moves and deletes, since
   * a running turn's checkpoint there would count the copied files as its own changes and its rewind would remove them;
   * the move is then recorded in a short transaction. A failure in the copy or there removes what the copy made, newest first,
   * trying every one and logging those it couldn't remove, and passes on its own error. A conversation already in a project
   * only changes its record, so it waits for a rewind of either project's root to end, and other conversations' turns don't refuse it.
   * Each move waits so for the folders it leaves, the attached one and one inherited from an organization, and holds them as a turn does
   * until the move is recorded, which checks that the conversation is still where it was and otherwise starts the move again.
   * @param params The conversation id and the project id.
   * @param guardAsync Checks again, once the chat's folders are held, that nothing else of the chat runs there, such as a background command.
   * @param leavingAsync Runs in the transaction that records the change, once it has checked that the conversation is still where it was
   *   and before it writes, given the conversation as that transaction reads it and the transaction; an attempt that finds the conversation
   *   elsewhere doesn't call it, and the change calls it at most once. The change can still fail after it, which rolls the transaction back
   *   and throws, so it only reads, and leaves what lasts until the change returns; what it throws refuses the change.
   * @returns The moved conversation.
   * @throws ServiceException named `ErrorCode.NotFound` when the conversation or the project does not exist, also when the project
   * is forgotten during the copy; `ErrorCode.Conflict` while a reply is open in the conversation, for a copy while the project or the
   * folder has a turn or rewind, while a rewind of one of its folders is held only for its late restore, when the params' `expectedFiles`
   * isn't the number of files the folder holds once it is held, or as `ChatFolders.copyToAsync` refuses the copy; or as `guardAsync` refuses.
   */
  moveAsync(params: ChatMoveParams, guardAsync?: () => Promise<void>, leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat>;

  /**
   * Deletes a conversation with its messages and approvals, logging every deletion. A conversation without a project keeps its own
   * folder until the engine's `releaseFolderAsync` deletes it.
   * @param params The conversation id.
   * @param transaction The transaction to delete in; its own when none is given.
   * @param expectedFiles The files the caller counted in the own folder of a conversation without a project, counted again once
   *   that folder is held; ignored for a conversation of a project. `null`, the default, counts nothing.
   *   With no transaction, a conversation without a project holds its own folder from turns and rewinds until it is deleted, since
   *   that folder goes with it, and first waits for a rewind of its attached folder, a folder it inherits from an organization or its
   *   project's root to end, holding them as a turn does in the same step until it is deleted; other conversations' turns there don't
   *   refuse it, and a conversation that moved meanwhile is deleted again from where it is. In a given transaction, which can't wait,
   *   such a rewind refuses it.
   * @param leavingAsync Runs in the transaction that records the change, once it has checked that the conversation is still where it was
   *   and before it writes, given the conversation as that transaction reads it and the transaction; an attempt that finds the conversation
   *   elsewhere doesn't call it, and the change calls it at most once. The change can still fail after it, which rolls the transaction back
   *   and throws, so it only reads, and leaves what lasts until the change returns; what it throws refuses the change. Unused with a given transaction.
   * @throws ServiceException named `ErrorCode.NotFound` when the conversation does not exist; `Conflict` while a reply is open,
   *   while its own folder has a turn or rewind, in a given transaction while a folder it works in is being rewound, while a rewind
   *   of one of its folders is held only for its late restore, or when the folder doesn't hold `expectedFiles` files.
   */
  deleteAsync(params: ChatIdParams, transaction?: SqlTransaction, expectedFiles?: number | null, leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<void>;

  /**
   * Counts the files in a conversation's own folder, its `.git` left out, reading the folder without holding up other requests.
   * @param params The conversation id.
   * @returns The count; 0 for a conversation in a project, or one whose folder is gone.
   * @throws ServiceException named `ErrorCode.NotFound` when the conversation does not exist.
   */
  countFolderFilesAsync(params: ChatIdParams): Promise<number>;

  /**
   * Checks that a chat's main folder could be attached now, as `attachFolderAsync` checks before it changes anything, without holding the folder or
   * changing the chat, so a caller can refuse before it asks the person. Other chats' turns and rewinds in the folder don't refuse it.
   * @param params The chat and the folder's absolute path.
   * @throws ServiceException named `ErrorCode.InvalidParams` when the path isn't absolute, `ErrorCode.NotFound` for an unknown chat, and
   * `ErrorCode.Conflict` for a chat in a project or while a reply runs in the chat.
   */
  requireAttachableAsync(params: ChatFolderAttachParams): Promise<void>;

  /**
   * Attaches an existing folder to a chat without a project, or replaces the one attached, so that its teammates work in it, in place,
   * from the next turn; nothing is copied, and the chat's own folder stays for a detach. The chat's replies keep no checkpoint, since
   * theirs were taken of the folder before, so a rewind to one of them restores no files.
   * Other chats' turns in the folder go on, since an attach changes only the chat's record; a rewind of the folder or of the chat's
   * own folders, one inherited from an organization included, is waited for, and they are then held as a turn holds them, in the same step,
   * so no rewind of them starts until the chat is updated; the update checks that the chat's folders are still those held, and otherwise
   * the attach starts again.
   * @param params The chat and the folder's absolute path, kept resolved.
   * @param check Checks the folder, as the projects service checks a project's folder.
   * @param guardAsync Checks again, once the chat's folders are held, that nothing else of the chat runs there, such as a background command.
   * @param leavingAsync Runs in the transaction that records the change, once it has checked that the conversation is still where it was
   *   and before it writes, given the conversation as that transaction reads it and the transaction; an attempt that finds the conversation
   *   elsewhere doesn't call it, and the change calls it at most once. The change can still fail after it, which rolls the transaction back
   *   and throws, so it only reads, and leaves what lasts until the change returns; what it throws refuses the change.
   * @returns The chat, whose `folder` is the attached folder.
   * @throws ServiceException named `ErrorCode.InvalidParams` when the path isn't absolute or the folder isn't present,
   * `ErrorCode.NotFound` for an unknown chat, and `ErrorCode.Conflict` for a chat in a project, while a reply runs in the chat, while a
   * rewind of one of the folders is held only for its late restore, or as `guardAsync` refuses.
   */
  attachFolderAsync(params: ChatFolderAttachParams, check: (path: string) => Promise<FolderState>, guardAsync?: () => Promise<void>,
    leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat>;

  /**
   * Detaches a chat's attached folder, leaving its files as they are, so that its teammates work in the chat's own folder again from the
   * next turn, and its replies keep no checkpoint, as with an attach; a chat with none attached comes back as it is.
   * Like an attach, it waits for a rewind of the chat's folders to end and holds them until the chat is updated, and other chats' turns
   * there don't refuse it.
   * @param params The chat id.
   * @param guardAsync Checks again, once the chat's folders are held, that nothing else of the chat runs there, such as a background command.
   * @param leavingAsync Runs in the transaction that records the change, once it has checked that the conversation is still where it was
   *   and before it writes, given the conversation as that transaction reads it and the transaction; an attempt that finds the conversation
   *   elsewhere doesn't call it, and the change calls it at most once. The change can still fail after it, which rolls the transaction back
   *   and throws, so it only reads, and leaves what lasts until the change returns; what it throws refuses the change.
   * @returns The chat, whose `folder` is the one it works in again: its organization's folder when it inherits one, else its own.
   * @throws ServiceException named `ErrorCode.NotFound` for an unknown chat, and `ErrorCode.Conflict` while a reply runs in the chat, while a
   * rewind of one of its folders is held only for its late restore, or as `guardAsync` refuses.
   */
  detachFolderAsync(params: ChatIdParams, guardAsync?: () => Promise<void>, leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat>;

  /**
   * Adds an existing folder to a chat's extra folders, which its teammates can read and edit beside its main folder from the next turn.
   * @param params The chat id and the folder, an absolute path.
   * @param check Checks the folder, as the projects service checks a project's folder.
   * @returns The chat, unchanged when the folder is already among its extra folders.
   * @throws ServiceException named `ErrorCode.InvalidParams` when the path isn't absolute or the folder isn't present, and
   * `ErrorCode.NotFound` for an unknown chat.
   */
  addFolderAsync(params: ChatFolderAttachParams, check: (path: string) => Promise<FolderState>): Promise<Chat>;

  /**
   * Removes a folder from a chat's extra folders, leaving its files as they are.
   * @param params The chat id and the folder.
   * @returns The chat, unchanged when the folder isn't among its extra folders.
   * @throws ServiceException named `ErrorCode.NotFound` for an unknown chat.
   */
  removeFolderAsync(params: ChatFolderAttachParams): Promise<Chat>;

  /**
   * Checks a chat's extra folders.
   * @param params The chat id.
   * @param check Checks a folder, as the projects service checks a project's folder.
   * @returns The extra folders that are missing, can't be read or didn't answer in time, in the chat's order.
   * @throws ServiceException named `ErrorCode.NotFound` for an unknown chat.
   */
  checkFoldersAsync(params: ChatIdParams, check: (path: string) => Promise<FolderState>): Promise<ChatMissingFolders>;

  /**
   * Removes a conversation's messages from a sequence on, with their approvals and every handover summary that covers one of them.
   * @param chatId The conversation id.
   * @param fromSequence The sequence of the first message to remove.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The messages removed, in sequence order.
   */
  removeFromAsync(chatId: string, fromSequence: number, transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * Lists the kept output of a chat's earlier Runs, by message, part and block.
   * @param params The chat's id.
   * @returns The outputs; none for a chat without any.
   * @throws ServiceException named `ErrorCode.NotFound` when the chat does not exist.
   */
  listRunOutputsAsync(params: ChatIdParams): Promise<readonly RunOutput[]>;

  /**
   * Keeps a Run's output with its block, replacing what the block kept before; it goes with its message, when a rewind removes the
   * message, and with its chat. The chat keeps its newest outputs up to `Resources.runOutputsKeptCharacters`, dropping the oldest saved; an output larger than that isn't saved, and its block keeps nothing.
   * @param output The output, with its chat, message, part and block.
   * @param transaction The transaction to work in, or none for its own.
   * @throws ServiceException named `ErrorCode.NotFound` when the chat does not exist, or the message isn't in it.
   */
  saveRunOutputAsync(output: RunOutput, transaction?: SqlTransaction): Promise<void>;

  /**
   * Marks or clears the conversation's need for a fresh provider session (set by a rewind, cleared by the next send).
   * @param chatId The conversation id.
   * @param sessionReset The mark.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The conversation as stored.
   */
  setSessionResetAsync(chatId: string, sessionReset: boolean, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Remembers a person's answer for a GitHub account the chat's turns would sign in with though another is the default, keeping the
   * update time.
   * @param chatId The chat id.
   * @param login The account's login.
   * @param isAllowed Whether the chat may sign in with it.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The chat as stored.
   */
  setGitHubAccountAnswerAsync(chatId: string, login: string, isAllowed: boolean, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Records the forked session a rewind made (clearing the reset mark), or forgets it.
   * @param chatId The conversation id.
   * @param forkedSession The forked session, or `null`.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The conversation as stored.
   */
  setForkedSessionAsync(chatId: string, forkedSession: ForkedSession | null, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Finds the conversations whose title or message texts contain a text (case-insensitively for ASCII): one hit per
   * conversation, the title when it matches and else the latest matching message with a snippet, the latest
   * conversation first.
   * @param params The text and the most hits.
   * @returns The hits.
   */
  searchAsync(params: ChatSearchParams): Promise<ChatSearchResult>;
  /**
   * Finds chats for the window's search: with a blank text the latest updated, else those whose title contains it
   * (case-insensitively for ASCII), the latest updated first, each with its teammates' names, and how many match in all.
   * @param params The text, possibly blank, and the most chats.
   * @returns The chats and their total.
   */
  findChatsAsync(params: ChatFindParams): Promise<ChatFindResult>;
  /**
   * Finds messages whose text contains a text as it was typed, with any spaces around it, case-insensitively, through the message text
   * index, the newest first, each with a snippet around the match, and how many match in all.
   * @param params The text and the most messages.
   * @returns The messages and their total.
   */
  searchMessagesAsync(params: ChatSearchParams): Promise<MessageSearchResult>;
}

/**
 * The message record: the `MessageList` method plus the reads and writes the engine needs. Writes
 * log to the change feed; the engine publishes the events.
 */
export interface IMessagesService {
  /**
   * Lists a conversation's messages in sequence order, optionally after a sequence.
   * @param params The conversation id and the sequence to start after, or `null` for all.
   * @param transaction The transaction to read in, or none.
   * @returns The messages with their details.
   */
  listAsync(params: MessageListParams, transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * Lists a conversation's messages as `MessageList` answers: from the oldest one after the sequence until their stored size reaches
   * `Resources.messageReadLength`, and always at least one, so a caller reads on after the last one until a list comes back empty. A list
   * of chosen kinds holds every message.
   * @param params The conversation id, the sequence to start after, or `null` for the first, and the kinds.
   * @returns The messages with their details.
   */
  listFirstAsync(params: MessageListParams): Promise<readonly Message[]>;

  /**
   * Lists a conversation's messages in sequence order, optionally after a sequence, without their details,
   * which SQLite leaves out before the JSON is read.
   * @param chatId The conversation's id.
   * @param afterSequence The sequence to start after, or `null` for all.
   * @param transaction The transaction to read in, or none.
   * @returns The messages, each with no details.
   */
  listOutlinesAsync(chatId: string, afterSequence: number | null, transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * Lists which of the replies asked a question or for a permission, answered or not.
   * @param replyIds The replies' ids.
   * @param transaction The transaction to read in, or none.
   * @returns The ids of those that asked.
   */
  listAskedAsync(replyIds: readonly string[], transaction?: SqlTransaction): Promise<readonly string[]>;

  /**
   * A page of a conversation's messages: the newest ones, the ones before a sequence, or the ones after one, read in one transaction.
   * It stops at the message whose stored size reaches `Resources.messageReadLength`, so a page of large messages holds fewer than its
   * limit and says there are earlier or later ones. With `shortensSteps` it reads on to `Resources.shortenedReadLength` bytes, and past that the
   * rest of the page's messages without their older steps, each with `hasEarlierDetails`.
   * @param params The conversation id, at most one cursor, and the limit.
   * @param transaction The transaction to read in, or none for its own.
   * @param signal Stops the read before its next statement once it aborts; a statement already running ends first.
   * @returns The messages in sequence order, and whether messages lie before the first and after the last.
   */
  pageAsync(params: MessagePageParams, transaction?: SqlTransaction, signal?: AbortSignal): Promise<MessagePage>;

  /**
   * Lists a conversation's messages before a sequence that ended after a time or haven't ended, without replies not started yet, at most a context page of the latest, in sequence order.
   * @param chatId The conversation's id.
   * @param beforeSequence The sequence the messages come before.
   * @param endedAfter The ISO time the messages ended after.
   * @param transaction The transaction to read in, or none.
   * @returns The messages, oldest first.
   */
  listEndedAfterAsync(chatId: string, beforeSequence: number, endedAfter: string, transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * Lists a teammate's replies in a conversation before a sequence that ended after a time, all of them, in sequence order.
   * @param chatId The conversation's id.
   * @param teammateId The teammate's id, or null for the default teammate.
   * @param beforeSequence The sequence the replies come before.
   * @param endedAfter The ISO time the replies ended after.
   * @param transaction The transaction to read in, or none.
   * @returns The replies, oldest first.
   */
  listRepliesEndedAfterAsync(chatId: string, teammateId: string | null, beforeSequence: number, endedAfter: string, transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * Lists a bounded page of matching provider replies without output or diff bodies, read in one transaction.
   * @param params Conversation, optional exclusive cursor, and page limit.
   * @param panel The panel whose replies to select.
   * @param transaction The transaction to read in, or none for its own.
   * @returns Matching summaries in descending sequence order and adjacent-page flags.
   */
  replyPageAsync(params: MessagePageParams, panel: ReplyPanel, transaction?: SqlTransaction): Promise<ReplyPage>;

  /**
   * Finds a message by id.
   * @param messageId The message id.
   * @param transaction The transaction to read in, or none.
   * @returns The message, or `null` when it does not exist.
   */
  findAsync(messageId: string, transaction?: SqlTransaction): Promise<Message | null>;
  /**
   * Reads one message as a reply summary, marked `planCleared` when `clearFinishedPlansAsync` cleared its plan and the reply has no newer
   * top-level plan detail since.
   * @param messageId The message id.
   * @param transaction The transaction to read in, or none.
   * @returns The summary, or `null` when the message does not exist.
   */
  findSummaryAsync(messageId: string, transaction?: SqlTransaction): Promise<ReplySummary | null>;
  /**
   * Reads a message with its details before a sequence, or from the last, straight from the stored row, so each page of a large reply
   * reads only its own details: the latest whose stored JSON after them totals under `Resources.messagePageLength` (protocol), at least
   * one, with `hasEarlierDetails` set when more precede them.
   * @param params The message id and the first detail sequence the reader holds, or `null`.
   * @param transaction The transaction to read in, or the connection.
   * @returns The message with that page of its details, or `null` when it does not exist.
   */
  readDetailsPageAsync(params: MessageDetailsPageParams, transaction?: SqlTransaction): Promise<Message | null>;
  /**
   * Reads one range of a detail's value, at most `Resources.contentRangeLength` characters from the offset, straight from the stored
   * row, so a clipped value is read whole in ranges without loading the message; the last value longer than a range is kept until its message, or any
   * message, is written again, so reading it to its end takes the stored row once rather than once per range; a value read while a message
   * was written isn't kept, since that write's time can match the time the read began with.
   * @param params The message id, the detail's sequence, the value's path in the detail and the offset.
   * @param transaction The transaction to read in, or the connection.
   * @returns The range, where the next one starts, and whether it reaches the end.
   * @throws ServiceException with `NotFound` when the message, the detail or the value does not exist.
   */
  readContentAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<ContentRange>;
  /**
   * Reads one range of an array or object cut from a detail, its entries from the offset up to `Resources.contentRangeLength`
   * characters of JSON and at least one, so a cut array or object is read whole in ranges.
   * @param params The message id, the detail's sequence, the array or object's path in the detail and the entry offset.
   * @param transaction The transaction to read in, or the connection.
   * @returns The range, an array of entries or an object of fields, where the next one starts, and whether it reaches the end.
   * @throws ServiceException with `NotFound` when the message or the detail does not exist, or no array or object is at the path.
   */
  readCutAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<CutRange>;
  /**
   * Hides a chat's finished plans from its Plan panel: each provider reply with a plan that is approved, or whose reply is no longer pending,
   * running or awaiting approval and isn't the chat's last reply waiting for its plan's approval. Each is stored in `clearedPlans` with its
   * latest top-level plan detail's sequence, so a newer plan shows the reply again; the replies themselves are unchanged.
   * @param chat The chat, which decides whether its last reply waits for approval.
   * @param transaction The transaction to write in, or a new one.
   * @returns The chat, the time of the clear and the cleared replies' ids, possibly none.
   */
  clearFinishedPlansAsync(chat: Chat, transaction?: SqlTransaction): Promise<PlansClearedPayload>;

  /**
   * Finds the conversation's reply that is pending, running, or awaiting approval.
   * @param chatId The conversation id.
   * @param transaction The transaction to read in, or none.
   * @returns The open reply, or `null` when there is none.
   */
  findOpenReplyAsync(chatId: string, transaction?: SqlTransaction): Promise<Message | null>;

  /**
   * Finds when the conversation last changed by a message, a reply, a command or a sub-agent; TeamRun's own notes don't count.
   * @param chatId The conversation id.
   * @returns The ISO 8601 time, or `null` when it has none of them.
   */
  findLastUseAsync(chatId: string): Promise<string | null>;

  /**
   * Finds a teammate's last reply in a chat before a sequence, however many other messages came between.
   * @param chatId The chat id.
   * @param teammateId The teammate's id, or `null` for the chat's default teammate.
   * @param beforeSequence The sequence the reply comes before.
   * @param transaction The transaction to read in, or none.
   * @returns The reply, or `null` when the teammate has none before it.
   */
  findLastReplyAsync(chatId: string, teammateId: string | null, beforeSequence: number, transaction?: SqlTransaction): Promise<Message | null>;

  /**
   * Finds the newest recorded native session for the requested kind and provider.
   * @param chatId The conversation to search.
   * @param kind The kind identifier.
   * @param providerId The provider identifier, or null for the default provider.
   * @param transaction The transaction to read in, or none.
   * @returns The native session identifier, or null when no compatible session is recorded, after the chat's last reset of the default
   * teammate's session, that the provider hasn't forgotten.
   * @remarks Queries the database directly without loading transcript details.
   */
  findResumableSessionAsync(chatId: string, kind: string, providerId: string | null, transaction?: SqlTransaction): Promise<string | null>;

  /**
   * Finds the context window the newest reply on a provider's kind and model reported, on any account of that kind.
   * @param providerId The provider identifier, whose kind is matched.
   * @param model The requested model, or null for the provider's default.
   * @param transaction The transaction to read in, or none.
   * @returns The window in tokens, or null when no reply on that provider's kind and model reported its context use.
   * @remarks Queries the database directly without loading transcript details.
   */
  findWindowTokensAsync(providerId: string, model: string | null, transaction?: SqlTransaction): Promise<number | null>;

  /**
   * Finds an attachment that one of a conversation's messages holds.
   * @param chatId The conversation to search.
   * @param path The attachment's saved path.
   * @param transaction The transaction to read in, or none.
   * @returns The attachment's metadata, or null when no message of the conversation holds that path.
   * @remarks Queries the database directly without loading transcripts.
   */
  findAttachmentAsync(chatId: string, path: string, transaction?: SqlTransaction): Promise<MessageAttachment | null>;
  /**
   * Reads the id of the checkpoint taken of the reply's folder before a reply.
   * @param messageId The reply's id.
   * @param transaction The transaction to read in, or none.
   * @returns The checkpoint's id, or `null` when none was taken or the reply is gone.
   */
  findCheckpointAsync(messageId: string, transaction?: SqlTransaction): Promise<string | null>;

  /**
   * Reads why no checkpoint was taken before the chat's latest earlier reply that tried to take one.
   * @param chatId The chat's id.
   * @param sequence The sequence of the reply asking; only replies before it count.
   * @param transaction The transaction to read in, or none.
   * @returns The reason its note holds, or `null` when that reply took a checkpoint or no earlier reply tried.
   */
  findEarlierCheckpointRefusalAsync(chatId: string, sequence: number, transaction?: SqlTransaction): Promise<string | null>;

  /**
   * Reads the id of the folder a reply's turn ran in, as `WorkFolder.id` named it.
   * @param messageId The reply's id.
   * @param transaction The transaction to read in, or none.
   * @returns The folder's id, or `null` when the turn never started, ran before the folder was kept, or the reply is gone.
   */
  findCheckpointFolderAsync(messageId: string, transaction?: SqlTransaction): Promise<string | null>;

  /**
   * Lists, for each teammate in each conversation, its latest reply that reports usage, while that reply is in the teammate's current session there.
   */
  listTeammateUsageAsync(): Promise<readonly TeammateUsage[]>;

  /**
   * Finds what a teammate's last reply in a chat ran with, without loading the reply.
   * @param teammateId The teammate, or null for the chat's default one.
   * @returns The provenance of its latest reply there that completed or reports usage, or null without one.
   */
  findLastProvenanceAsync(chatId: string, teammateId: string | null): Promise<Provenance | null>;

  /**
   * Lists each teammate's latest completed reply that has text, in any chat.
   */
  listTeammateLastRepliesAsync(): Promise<readonly TeammateLastReply[]>;

  /**
   * Reads what a teammate worked on: the working folders of the chats it answered in and the Markdown and text files its replies changed.
   */
  readTeammateWorkAsync(teammateId: string): Promise<TeammateWork>;

  /**
   * Lists the folders of the files a chat's replies changed, each once, or only one reply's when given.
   */
  listWrittenFoldersAsync(chatId: string, messageId: string | null): Promise<ChatWrittenFolders>;

  /**
   * Lists every reply still pending, running, or awaiting an approval, across conversations.
   */
  listOpenAsync(transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * Ends every reply still open, its JSON left as it is: at the start, once each open reply that can be read has ended, the ones that can't.
   * @param transaction The transaction the start ends the replies in.
   */
  endUnreadAsync(transaction: SqlTransaction): Promise<void>;

  /**
   * Lists every message with a `SubAgent` detail still running, across conversations, whether or not the reply has ended.
   */
  listWithRunningSubAgentsAsync(transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * Reads the changes after a sequence, each message's as the message is now: the feed keeps only a message's id, so its `Insert` and its
   * `Update` both carry its latest state, with every step an open reply saved, read in the same transaction as the changes. Every save of a
   * message, an open reply's too, moves its `Update` to the end of the feed, so a reader finds it after the last sequence it read.
   * A `Delete`, every other entity's change, and a message that is gone or can't be read come as the feed holds them.
   * @param sequence The sequence to read after: `0` for the first change.
   * @param limit The most changes to read.
   * @param transaction The transaction to read in, or none.
   * @returns The changes, in sequence order.
   * @throws ArgumentOutOfRangeException when `sequence` is negative or `limit` isn't positive, or either isn't a whole number.
   */
  listChangesAsync(sequence: number, limit: number, transaction?: SqlTransaction): Promise<readonly Change[]>;

  /**
   * Returns the sequence the conversation's next message takes: `0` for the first.
   * @param chatId The conversation id.
   * @param transaction The transaction to read in, or none.
   * @returns The next sequence.
   */
  nextSequenceAsync(chatId: string, transaction?: SqlTransaction): Promise<number>;

  /**
   * Finds the place before a chat's waiting replies: those still `Pending`, each with the person's or another chat's message it answers
   * while none of that message's replies has started.
   * @param chatId The conversation id.
   * @param startedIds Replies that have started though they may still be stored as `Pending`; they and what they answer stay where they are.
   * @param startingId A waiting reply that starts now, which then counts as the last one that doesn't wait, or null.
   * @param transaction The transaction to read in.
   * @returns The place; the chat's end when nothing waits.
   */
  findWaitingPlaceAsync(chatId: string, startedIds: readonly string[], startingId: string | null, transaction: SqlTransaction): Promise<WaitingPlace>;

  /**
   * Moves a chat's waiting replies behind everything else, with room for new messages before them. Each moved message takes its new
   * sequence in its row, its stored form, its facts and the chat's reading position, and logs an update.
   * @param place The place `findWaitingPlaceAsync` gave in the same transaction.
   * @param count How many messages the caller inserts at the place.
   * @param transaction The transaction to work in.
   * @returns What moved; empty when nothing had to.
   */
  makeRoomAsync(place: WaitingPlace, count: number, transaction: SqlTransaction): Promise<MovedMessages>;

  /**
   * Inserts a message and logs the insert.
   * @param message The message.
   * @param transaction The transaction to work in, or none for its own.
   */
  insertAsync(message: Message, transaction?: SqlTransaction): Promise<void>;

  /**
   * Replaces a message's stored form and logs the update.
   * @param message The message.
   * @param transaction The transaction to work in, or none for its own.
   */
  updateAsync(message: Message, transaction?: SqlTransaction): Promise<void>;

  /**
   * Replaces a message's stored form and logs the update when a stored message has its id, in one transaction, so a message removed meanwhile gets no
   * update and no logged change.
   * @param message The message.
   * @param transaction The transaction to work in, or none for its own.
   * @returns Whether a stored message had its id and was replaced.
   */
  updateFoundAsync(message: Message, transaction?: SqlTransaction): Promise<boolean>;
  /**
   * Records the id of the checkpoint taken of the reply's folder before a reply.
   * @param messageId The reply's id.
   * @param checkpointId The checkpoint's id.
   * @param transaction The transaction to work in, or none.
   */
  setCheckpointAsync(messageId: string, checkpointId: string, transaction?: SqlTransaction): Promise<void>;

  /**
   * Records the id of the folder a reply's turn runs in, at the turn's start, whether or not its checkpoint is then taken.
   * @param messageId The reply's id.
   * @param folderId The folder's `WorkFolder.id`.
   * @param transaction The transaction to work in, or none.
   */
  setCheckpointFolderAsync(messageId: string, folderId: string, transaction?: SqlTransaction): Promise<void>;
}

/**
 * A conversation's background tasks while TeamRun runs: the reports a reply's adapter makes, the
 * `BackgroundTaskList`, `BackgroundTaskRead` and `BackgroundTaskStop` methods, and the events that follow each change.
 */
export interface IBackgroundTasksService {
  /**
   * Records a running task for a reply and publishes it; a task the reply already reported stays as it is.
   * @param chatId The `Chat` id.
   * @param messageId The id of the reply that started the task.
   * @param kind The kind's id.
   * @param start The task's provider id, command line, and how to stop it.
   * @param teammateId The teammate whose reply started the task, so `stopTeammate` finds it; `null`, the default, for the default teammate's.
   * @returns The task, or `null` when the reply already reported it or the conversation was forgotten, whose task is stopped.
   */
  startAsync(chatId: string, messageId: string, kind: string, start: TaskStart, teammateId?: string | null): Promise<BackgroundTask | null>;

  /**
   * Adds output to a running task, keeping the latest `Resources.maximumBackgroundTaskOutput`
   * characters, and publishes it, the output gathered since the last publish cut to its latest that many characters too;
   * nothing for an unknown or ended task or empty text.
   * @param messageId The id of the reply that started the task.
   * @param taskId The provider's id of the task.
   * @param text The new output.
   */
  write(messageId: string, taskId: string, text: string): void;

  /**
   * Ends a running task with the reported status and exit code, and publishes it; nothing for an
   * unknown or ended task.
   * @param messageId The id of the reply that started the task.
   * @param end The task's provider id, status and exit code.
   */
  endAsync(messageId: string, end: TaskEnd): Promise<void>;

  /**
   * Lists a conversation's tasks: running ones newest first, then ended ones by their end, newest
   * first, each with its output left out, so a chat of many tasks fits one answer.
   * @param params The conversation.
   * @returns The tasks.
   */
  listAsync(params: ChatIdParams): Promise<readonly BackgroundTask[]>;

  /**
   * Lists one page of a conversation's tasks for a window: on the first page every running task,
   * then its finished commands in `listAsync`'s order, at most `limit` a page, each with its command
   * cut to `Resources.maximumListedCommand` characters, so a page fits one answer however many
   * tasks the conversation holds; a finished sub-agent is left out.
   * @param params The conversation, the finished task the page starts after, or `null`, and the limit.
   * @returns The page, with how many finished commands the conversation holds; an empty page when
   * the task it starts after is gone.
   */
  pageAsync(params: BackgroundTaskListParams): Promise<BackgroundTaskPage>;

  /**
   * Reads one task of a conversation already listed, with its output, which comes from the store
   * for a task of an earlier run.
   * @param params The task.
   * @returns The task.
   * @throws ServiceException with `NotFound` for an unknown task.
   */
  readAsync(params: BackgroundTaskIdParams): Promise<BackgroundTask>;

  /**
   * Stops a running task through its provider, then waits for the provider to report the end, at
   * most `Resources.backgroundTaskStopWait`; an ended task is returned as it is. A stop already under way,
   * such as a teammate's, is waited on rather than sent to the provider again.
   * @param params The task.
   * @returns The task after the stop.
   * @throws ServiceException with `ErrorCode.NotFound` for an unknown task, and with
   * `ErrorCode.ProviderError` and the provider's reason when it refuses the stop.
   */
  stop(params: BackgroundTaskIdParams): Promise<BackgroundTask>;

  /**
   * The tasks still running, in every chat the service has loaded.
   * @returns The running tasks.
   */
  listRunning(): readonly BackgroundTask[];

  /**
   * Forgets a conversation's finished tasks, keeping its running ones, and publishes
   * `BackgroundTasksCleared` when it forgot any; a task its provider reports again stays forgotten.
   * @param params The conversation.
   * @returns The conversation and the ids of the tasks forgotten.
   */
  clearFinishedAsync(params: ChatIdParams): Promise<BackgroundTasksClearedPayload>;

  /**
   * Forgets every task of deleted conversations, leaving them to their providers.
   * @param chatIds The deleted conversations.
   */
  forget(chatIds: readonly string[]): void;

  /**
   * Stops, through its provider, each running task a teammate's replies started, in one conversation or in every one, without waiting; each
   * shows `Stopped` once its provider reports the end, and a stop the provider refuses leaves its task running and is logged.
   * @param teammateId The teammate, removed from the conversation or deleted.
   * @param chatId The conversation it left; `null` for every conversation, when the teammate is deleted.
   */
  stopTeammate(teammateId: string, chatId: string | null): void;
}

/**
 * TeamRun's open windows, most recently focused first, with the chat each one's middle area shows, and the panel requests
 * the `teamrun_open_panel` and `teamrun_close_panel` tools send them. Noldova Desktop gives a window part no window id, and every
 * window calls the runtime as the app's main process, so each window part makes its own id and reports itself.
 */
export interface IWindowsService {
  /**
   * Keeps a window's shown chat: a focused window goes first, a window that isn't focused keeps its place, and one it doesn't know
   * yet joins last. A window left out for not answering is taken back.
   * @param params The window, its shown chat and whether it has the focus.
   */
  focus(params: WindowFocusedParams): void;

  /**
   * Drops a window, and a request waiting on it asks the next window; nothing for one it doesn't know.
   * @param params The window.
   */
  close(params: WindowIdParams): void;

  /**
   * Takes a window's answer to a panel request, and takes the window back if it was left out for not answering; an answer to a
   * request no longer waiting does nothing more.
   * @param params The request, the window and the outcome.
   */
  answer(params: PanelAnsweredParams): void;

  /**
   * Asks the window part with this id to load again what it failed to load, by publishing `WindowReloadRequested`; any id is
   * passed on, since only the window part it names acts.
   * @param params The window part.
   */
  reload(params: WindowIdParams): void;

  /**
   * Tells whether any open window shows the chat in its middle area.
   * @param chatId The chat.
   * @returns True when a window last reported it as its shown chat.
   */
  isShown(chatId: string): boolean;

  /**
   * Calls the listener each time a window reports that it shows a chat, even the one it showed before.
   * @param listener Takes the chat shown.
   * @returns Stops the calls.
   */
  onShown(listener: (chatId: string) => void): () => void;

  /**
   * Asks one window to open or close a panel: the most recently focused window that shows the caller's chat, else the most
   * recently focused window. It publishes `PanelRequested` and waits for the window's `PanelAnswered`, at most
   * `Resources.panelAnswerWait`; a window that doesn't answer in time is left out until it answers or reports itself again, and
   * the request fails rather than asking another window, which could open the panel twice. A window that closes while asked
   * passes the request to the next.
   * @param panel The panel.
   * @param chatId The chat to open or close, for `PanelName.Chat` only; null for every other panel.
   * @param open Whether to open the panel; false closes it.
   * @param callerChatId The chat of the teammate that asked, or null.
   * @param signal Withdraws the request.
   * @returns The id of the window that acted.
   * @throws ServiceException with `ErrorCode.NotFound` for an unknown chat; with `ErrorCode.Conflict` and `Resources.panelRefused`
   * when the window refuses; and with `ErrorCode.Unavailable` and `Resources.panelFailed` when it fails,
   * `Resources.windowDidNotAnswer` when it, or every window left, doesn't answer, or `Resources.noWindowOpen` when no window is open.
   * @throws ArgumentException when `chatId` is null for `PanelName.Chat` or given for another panel, before any window is
   * asked.
   */
  requestAsync(panel: PanelName, chatId: string | null, open: boolean, callerChatId: string | null, signal?: AbortSignal): Promise<string>;
}

/**
 * The approval record: the `ApprovalList` method plus the reads and writes the engine needs.
 */
export interface IApprovalsService {
  /**
   * Lists pending approvals across every conversation in the order they were stored, after an approval when one is given.
   * @param transaction The transaction to read in; the connection when left out.
   * @param afterId The last approval a reader got, after which the approvals stored later are listed; `null`, left out or an approval
   * since deleted to list from the first.
   * @returns The pending approvals.
   */
  listPendingAllAsync(transaction?: SqlTransaction, afterId?: string | null): Promise<readonly Approval[]>;

  /**
   * Lists the answered cards of posted questions whose answer the engine hasn't sent yet, ordered by identifier.
   * @param transaction The transaction to read in; the connection when left out.
   * @returns The approvals.
   */
  listUnsentAnswersAsync(transaction?: SqlTransaction): Promise<readonly Approval[]>;

  /**
   * Lists a conversation's pending approvals and its `Question` approvals of any status in the order they were stored, after an approval when one is given;
   * with a reply, every approval of that reply in the conversation, of any status, instead.
   * @param params The conversation id.
   * @param afterId The last approval a reader got, after which the approvals stored later are listed; `null`, left out or an approval
   * since deleted to list from the first.
   * @param messageId The reply whose every approval is listed; `null` or left out to list the pending approvals and questions.
   * @returns The approvals.
   */
  listAsync(params: ChatIdParams, afterId?: string | null, messageId?: string | null): Promise<readonly Approval[]>;

  /**
   * Finds an approval by id.
   * @param approvalId The approval id.
   * @param transaction The transaction to read in; the connection when left out.
   * @returns The approval, or `null` when it does not exist.
   */
  findAsync(approvalId: string, transaction?: SqlTransaction): Promise<Approval | null>;

  /**
   * Reads ranges of strings in an approval, such as inputs a window got cut short, and loads the approval once for all of them.
   * @param params The approval, the strings' paths in it and where to read the first from.
   * @returns A range for each path in turn, as many as fit in `Resources.contentRangeLength` characters together.
   * @throws ServiceException with `NotFound` when the approval doesn't exist or holds no text at a path it gets to.
   */
  readContentAsync(params: ApprovalContentReadParams): Promise<readonly ContentRange[]>;

  /**
   * Lists a message's pending approvals, oldest first.
   * @param messageId The message id.
   * @param transaction The transaction to read in; the connection when left out.
   * @returns The pending approvals.
   */
  listPendingAsync(messageId: string, transaction?: SqlTransaction): Promise<readonly Approval[]>;

  /**
   * Inserts an approval and logs the insert, in one transaction.
   * @param approval The approval.
   * @param transaction The transaction to work in; a new one when left out.
   */
  insertAsync(approval: Approval, transaction?: SqlTransaction): Promise<void>;

  /**
   * Replaces an approval's stored form and logs the update, in one transaction.
   * @param approval The approval.
   * @param transaction The transaction to work in; a new one when left out.
   */
  updateAsync(approval: Approval, transaction?: SqlTransaction): Promise<void>;
}

/**
 * The provider methods of the catalog over TeamRun's record and the registered adapters.
 */
export interface IProvidersService {
  /**
   * Lists the providers by kind, then by label, in `NameOrder`; ties keep the oldest first.
   * @returns The providers.
   */
  listAsync(transaction?: SqlTransaction): Promise<readonly Provider[]>;

  /**
   * Finds a provider by id.
   * @param providerId The provider id.
   * @returns The provider, or `null` when it does not exist.
   */
  findAsync(providerId: string, transaction?: SqlTransaction): Promise<Provider | null>;

  /**
   * Finds the provider added in a kind's usual folder, the folder its tooling uses on this computer when no provider names one, as
   * `ProfileFolderPath.isSame` compares them.
   * @param kind The provider kind.
   * @returns The first such provider, or `null` when none is added there or the kind names no usual folder.
   */
  findUsualAsync(kind: string, transaction?: SqlTransaction): Promise<Provider | null>;

  /**
   * Creates a provider for a profile directory the provider tooling will own; the sign-in status
   * starts unknown. Without a directory, it makes a new, empty one, private to the person, at
   * `profiles/<kind>/<name>` in the data directory, in the same transaction as the provider, and has the kind's `prepareProfile` ready
   * it; a folder already there that is empty is taken over and made private. When the transaction fails after that, `prepareProfile`
   * included, a folder this add made is removed with what was written into it, and a folder it took over only while it is empty;
   * the error passes on. A directory the person chose that is empty gets the same
   * `prepareProfile`, and is kept when it throws. The
   * name is the label with `<>:"/\|?*` and control characters as `-`, without leading or trailing
   * dots and spaces, cut to 60 characters, and with `_` before a name Windows reserves, such as
   * `CON`.
   * @param params The kind, the label, and the absolute profile directory or `null`.
   * @returns The provider.
   * @throws ServiceException named `ErrorCode.NotFound` when the kind is not registered,
   * `ErrorCode.InvalidParams` when the directory is not absolute or the label leaves no folder name,
   * and `ErrorCode.Conflict`, with the directory as its argument, when another provider already uses the directory, compared as
   * `ProfileFolderPath` compares folders or found to be the same folder on disk by its device and inode, as a case-insensitive
   * file system or a link makes it, or when the new directory already exists and is not an empty folder, and, with the kind's
   * `singleAccount` as its message and the kind as its argument, when the kind has a `singleAccount` and a provider of it exists;
   * and whatever the kind's `prepareProfile` throws.
   */
  createAsync(params: ProviderCreateParams): Promise<Provider>;

  /**
   * Changes a provider's label and profile directory, and switches its own MCP servers when the parameters say so, keeps its
   * id and provider so its teammates keep it, and publishes `ProviderUpdated`; a new profile directory clears the last
   * sign-in check and forgets the provider sessions kept in the old one; a new directory that is empty gets the kind's `prepareProfile`.
   * It also sets or clears the server path the parameters name, which the runtime takes only from the app's main process.
   * @param params The provider id, the label, the absolute profile directory, the own servers' switch or `null`, and the server path or `null`.
   * @returns The updated provider.
   * @throws ServiceException named `ErrorCode.NotFound` when the provider does not exist,
   * `ErrorCode.InvalidParams` when the directory or a server path is not absolute, a server path names a kind without
   * `choosesServerPath`, or the switch turns on the servers of a kind whose
   * `ownMcpServersUnavailable` says why they can't be, with that reason as the message, and `ErrorCode.Conflict` when the
   * directory changes while a reply on the provider is open, or, with the directory as its argument, when another provider already uses
   * the directory, compared as `ProfileFolderPath` compares folders or found to be the same folder on disk by its device and inode;
   * and whatever the kind's `prepareProfile` throws, with the provider
   * left as it was.
   */
  updateAsync(params: ProviderUpdateParams): Promise<Provider>;

  /**
   * Enables or disables a provider, keeps its row, folder and settings, and publishes
   * `ProviderUpdated`; disabling it stops its running sign-in.
   * @param params The provider id and whether it is enabled.
   * @returns The updated provider.
   * @throws ServiceException named `ErrorCode.NotFound` when the provider does not exist.
   */
  setEnabledAsync(params: ProviderEnabledParams): Promise<Provider>;

  /**
   * Sets the API key a provider runs on, or none, clearing its last check, and publishes `ProviderUpdated`; `IApiKeysService` checks the key first.
   * @param providerId The provider's id.
   * @param apiKeyId The key's id, or `null` for the provider's own sign-in.
   * @returns The updated provider.
   * @throws ServiceException named `ErrorCode.NotFound` when the provider does not exist.
   */
  setApiKeyAsync(providerId: string, apiKeyId: string | null): Promise<Provider>;

  /**
   * Runs the adapter's sign-in check, records what it observed on the provider as it is when the
   * check ends, and publishes `ProviderUpdated`; a check of a profile directory that was
   * changed while it ran, or of a provider that started signing out while it ran, is dropped, and
   * a provider isn't checked in the profile directory it is signing out of, since its sign-out checks it when it ends.
   * @param params The provider id.
   * @returns The checked provider, or the provider as it is when its check was dropped or skipped.
   * @throws ServiceException named `ErrorCode.NotFound` when the provider does not exist, also
   * when it was deleted while the check ran, and `ErrorCode.Unavailable` when it is disabled.
   */
  checkAsync(params: ProviderIdParams): Promise<Provider>;

  /**
   * Checks a provider whose service refused its sign-in during a reply, as `checkAsync` does, and records `AuthStatus.Expired` when the check still
   * finds it signed in, since the check reads the stored sign-in and the service just refused it; the next check decides again.
   * @param params The provider id.
   * @returns The provider as recorded.
   * @throws ServiceException as `checkAsync` does.
   */
  noteSignInRefusedAsync(params: ProviderIdParams): Promise<Provider>;

  /**
   * Lists a provider's own MCP servers by name and state, through its adapter, for the MCP servers panel.
   * @param params The provider id.
   * @returns The servers; `servers` is `null` for a kind that offers no list.
   * @throws ServiceException named `ErrorCode.NotFound` when the provider does not exist.
   */
  listOwnMcpServersAsync(params: ProviderIdParams): Promise<ProviderMcpServerList>;

  /**
   * Runs the adapter's sign-in for the provider, for at most the service's sign-in timeout, then
   * checks the provider as `checkAsync` does. A cancel, the signal, deleting the provider or the timeout
   * stops it; one that comes after the adapter's sign-in finished still checks the provider. A page
   * the adapter asks to open is published as `SignInLink`. Once a sign-in that stopped or failed has ended, a provider that was
   * never checked is checked on its own, so it is recorded as signed out rather than unknown; `ProviderUpdated` says so.
   * Publishes `ProviderSignInsChanged` when the sign-in starts, and when it ends, after that
   * check.
   * @param params The provider id.
   * @param signal Stops the sign-in when it aborts, as a cancel does.
   * @returns The checked provider, or the provider as it is when the sign-in was cancelled.
   * @throws ServiceException named `ErrorCode.NotFound` when the provider does not exist,
   * `ErrorCode.Unavailable` when it is disabled, its provider can't start a sign-in or the sign-in timed out, and
   * `ErrorCode.Conflict` when the provider is already signing in; the adapter's own failure
   * otherwise.
   */
  signInAsync(params: ProviderIdParams, signal?: AbortSignal): Promise<Provider>;
  /** The command the provider's agent signs in with in a terminal, `null` when it has none. */
  readSignInCommandAsync(params: ProviderIdParams): Promise<ProviderSignInCommand | null>;

  /**
   * Cancels the provider's running sign-in; does nothing when none runs.
   * @param params The provider id.
   */
  cancelSignIn(params: ProviderIdParams): void;

  /**
   * Signs the provider's profile out through its adapter, then runs the sign-in check and records what it observed, so the
   * provider reads signed out, also after the adapter fails or times out; a check that reads it signed out counts as done.
   * A provider disabled meanwhile is recorded `AuthStatus.Unknown` unchecked, and one moved to another folder meanwhile is left
   * unchecked, as its move already recorded it.
   * @param params The provider id.
   * @returns The checked provider, or the provider as it is when it was disabled or moved meanwhile.
   * @throws ServiceException named `ErrorCode.NotFound` when the provider does not exist, `ErrorCode.Unavailable` when it is
   * disabled, its provider can't sign out or the check still reads it signed in, which it records, and `ErrorCode.Conflict` when it
   * is signing in or already signing out; the adapter's own failure when the check after it doesn't read the provider signed out,
   * and the check's failure after a sign-out that didn't fail.
   */
  signOutAsync(params: ProviderIdParams): Promise<Provider>;

  /**
   * Lists the providers whose sign-in runs now, in the order the sign-ins started, so a window that
   * reloaded or opened later can show and cancel them.
   * @returns The running sign-ins.
   */
  listSignIns(): ProviderSignIns;

  /**
   * Looks for profile folders of the given kinds that no provider uses yet: each folder a kind's `profileSearch` names, the folders
   * beside it whose names start with its name, and the kind's folders in TeamRun's own profiles folder. A folder counts only when it
   * holds one of the kind's entry names, and no file in it is opened. Each folder found gets the kind's `checkFoundSignIn`, which reaches
   * no provider's service, never its full `checkSignIn`; a kind without one lists its folders with `AuthStatus.Unknown`, and one whose
   * check fails is listed with `AuthStatus.Error`. A call for the
   * same kinds while one runs gets that one's result; each call leaves out the folders a provider took while the search ran.
   * `checksSignIns` is `true` by default. When it is `false`, the search starts nothing and waits for no environment: it lists the
   * same folders at once, each with `AuthStatus.Unknown` and by its kind's last descriptor.
   * @param params The kinds to look for, or `null` for every registered kind, and whether to check each folder's sign-in.
   * @returns The folders found, in the kinds' order, each kind's usual folder first and the rest by label.
   * @throws ServiceException with `NotFound` when a kind isn't registered.
   */
  discoverAsync(params: ProviderProfileDiscoverParams): Promise<ProviderProfileDiscovery>;

  /**
   * Forgets a provider, stopping its sign-in if one runs. Its profile directory is removed when it is at `profiles/<kind>/<name>` in the
   * data directory and empty, and is otherwise left in place, as it is when the system refuses to remove it.
   * In the same transaction it forgets the default teammate's provider when it is this one, and removes the provider's Sustain entries from
   * every teammate's `fallbacks`, each changed teammate going out on the change feed.
   * @param params The provider id.
   * @throws ServiceException named `ErrorCode.NotFound` when the provider does not exist.
   */
  deleteAsync(params: ProviderIdParams): Promise<void>;

  /**
   * Reads whether the person has finished or skipped the first launch.
   */
  readFirstLaunchAsync(transaction?: SqlTransaction): Promise<FirstLaunch>;

  /**
   * Records that the person finished or skipped the first launch, keeping the first time it was recorded.
   */
  finishFirstLaunchAsync(): Promise<FirstLaunch>;
}

/**
 * The models of the providers: those last read, or read now.
 */
export interface IKnownModels {
  /**
   * The models of a provider's last whole list, without asking the provider.
   * @param providerId The provider, or null for the usual account of a kind, whose list isn't kept.
   * @returns The models; none before the first read.
   */
  knownModelsOf(providerId: string | null): readonly ProviderModel[];

  /**
   * Reads a provider's models, efforts and modes now.
   */
  modelCatalogAsync(params: ProviderListModelsParams): Promise<ProviderModelList>;
}

/**
 * The provider methods of the catalog over the registered adapters.
 */
export interface IProviderKindsService extends IKnownModels {
  /**
   * Lists the registered kinds, each saying whether it can name a chat.
   * @returns Their descriptors.
   */
  list(): readonly ProviderKind[];

  /**
   * Lists the registered kinds as `list` does; the kind list the window reads. Each kind's descriptor is rebuilt with the registry's
   * `refreshDescriptorAsync`, and a change publishes `ProviderKindsChanged`. A kind whose rebuild fails keeps its last descriptor, and
   * the failure is written to the log.
   * @param refresh Whether to answer once each descriptor has been rebuilt from a rebuild that starts now, rather than at once.
   * @returns Their descriptors.
   */
  listAsync(refresh: boolean): Promise<readonly ProviderKind[]>;

  /**
   * Lists the models a provider reports, optionally through a provider of that provider.
   * @param params The kind and the optional provider id.
   * @returns The model names.
   * @throws ServiceException named `ErrorCode.NotFound` when the kind is not registered or the
   * provider does not exist, and `ErrorCode.InvalidParams` when the provider belongs to another
   * provider.
   */
  listModelsAsync(params: ProviderListModelsParams): Promise<readonly string[]>;

  /**
   * Returns provider-discovered models and their reported capabilities, with whether the provider's
   * answer says it is signed in.
   */
  modelCatalogAsync(params: ProviderListModelsParams): Promise<ProviderModelList>;

  /**
   * The exact id to save for a chosen model: when the last catalog read has no model under that id, or the id can move, reads the provider's catalog now and takes the
   * model that lists the name in its `movingIds`.
   * @param providerId The provider.
   * @param model The chosen model, or null for the provider default.
   * @returns The exact id, or the model as given when it is null or already exact, the provider is missing, disabled or has no adapter, or its
   * catalog can't be read, is partial or names none.
   */
  exactModelAsync(providerId: string, model: string | null): Promise<string | null>;

  /**
   * Lists the providers TeamRun installs at once, each with where its installation stands and the versions last read, and reads each one's
   * versions again in the background unless it is installing or already reading them, publishing `EventName.ProviderKindInstallationChanged`
   * when a read ends; a read that fails keeps the versions it had. The read asks the network for the latest versions only when
   * `IToolUpdateChecks.takeCheck` allows it; otherwise it keeps the latest version an earlier check found. Once the installations have been
   * listed, the service reads them again, with that check, each time `IToolUpdateChecks.onAllowed` says a check is allowed.
   */
  listInstallations(): Promise<readonly ProviderKindInstallation[]>;

  /**
   * Reads each installation's versions now, asking the network for the latest ones whatever `IToolUpdateChecks` says, as the person asked for
   * it, and lists the installations once the reads end.
   */
  checkInstallationsAsync(): Promise<readonly ProviderKindInstallation[]>;

  /**
   * Finds each provider's command-line tool afresh, one entry per kind that has one, all checked at once.
   */
  listTools(): Promise<readonly ProviderTool[]>;

  /**
   * Installs a provider, updates an installed one that has an update, or joins the install already running for it, so every window's request ends
   * with the same result.
   * With a `version`, it installs that one, the version TeamRun last offered, or nothing.
   * `ProviderKindInstallationChanged` is published when it starts, at each whole percent, and when it ends.
   * @returns The provider once the install ends: `Installed`, or `NotInstalled` when it was cancelled.
   * @throws ServiceException named `ErrorCode.NotFound` when the kind is not registered, and `ErrorCode.Unavailable` when TeamRun doesn't
   * install it, this computer can't, or the install fails; a failure's reason stays on the provider's `NotInstalled` state, or on its `Installed`
   * state when an update failed, until an install succeeds; and `ErrorCode.Conflict` when the `version` isn't the one offered, is no longer the
   * newest, was pulled back or couldn't be checked.
   */
  install(params: ProviderKindInstallParams): Promise<ProviderKindInstallation>;

  /**
   * Stops the provider's running install, if any, for every request that joined it, unless the install can no longer be stopped.
   * @throws ServiceException named `ErrorCode.NotFound` when the kind is not registered, and `ErrorCode.Unavailable` when TeamRun doesn't
   * install it.
   */
  /** Whether the kind has an install running. */
  isInstalling(kind: string): boolean;
  cancelInstall(params: ProviderKindParams): void;

  /**
   * Asks a provider for its plan use now, keeps it and publishes it, unless a read that began later is already kept.
   * @param params The kind and provider.
   * @returns The plan use kept, or `null` when the provider reports none or is disabled, which reads nothing.
   * @throws ServiceException named `ErrorCode.NotFound` when the kind or provider is unknown, and `ErrorCode.InvalidParams` when the provider
   * belongs to another kind.
   */
  readPlanUsageAsync(params: PlanUsageParams): Promise<PlanUsage | null>;
}

/**
 * The message methods that involve a provider: `MessageSend`, `MessageCancel`, and
 * `ApprovalDecide`.
 */
export interface IChatEngine {
  /**
   * Copies one bounded input into runtime-owned transient storage for a later send.
   */
  prepareAttachment(input: AttachmentInput): MessageAttachment;

  /**
   * Copies a file the runtime part redeemed by the input's grant, from its open handle, into runtime-owned transient storage for a later send.
   * @param input The granted input.
   * @param source The granted file, open; the caller closes it.
   * @returns The prepared attachment's metadata.
   */
  prepareOpenedAttachmentAsync(input: AttachmentInput, source: IOpenedFile): Promise<MessageAttachment>;

  /**
   * Refuses a send's requested mode unless the same kind and mode are the chat's chosen responder's or the default teammate's, so a client
   * other than TeamRun's window can't choose the mode a reply runs in; a send that asks for no mode passes, unless it answers a flag of the
   * default teammate and that teammate would answer in a mode neither has.
   * @param params The send, as a client other than the window's process sent it.
   * @throws ServiceException `Unauthorized` when the mode is refused, with `Resources.unchosenModeRefused` and the kind and mode.
   */
  refuseRaisedModeAsync(params: MessageSendParams): Promise<void>;

  /**
   * Deletes only a transient preparation; never deletes a committed message attachment.
   */
  discardAttachment(attachment: MessageAttachment): void;

  /**
   * Reads the bytes of one of a conversation's attachments: one its messages hold, or one its saved draft holds.
   * @param params The conversation and the attachment's path.
   * @param draft The conversation's saved draft, or `null`.
   * @returns The attachment's name, media type, size and base64 bytes.
   * @throws ServiceException `ErrorCode.NotFound` when neither holds the path, or its file is gone or changed;
   * `ErrorCode.TooLarge` above `maximumAttachmentReadBytes`.
   */
  readAttachmentAsync(params: AttachmentReadParams, draft: Draft | null): Promise<AttachmentContent>;

  /**
   * Finds one of a conversation's attachments, one its messages hold or one its saved draft holds, with the checks `readAttachmentAsync` makes
   * but without reading its bytes, so the runtime part can share the file with a window's page.
   * @param params The conversation and the attachment's path.
   * @param draft The conversation's saved draft, or `null`.
   * @returns The attachment, with its path resolved to the file's real path in the store.
   * @throws ServiceException `ErrorCode.NotFound` when neither holds the path, or its file is gone, changed or reached through a link the store refuses.
   */
  locateAttachmentAsync(params: AttachmentReadParams, draft: Draft | null): Promise<MessageAttachment>;

  /**
   * Says whether the saved file of one of a conversation's message attachments is still there, as a regular file, as `AttachmentStore.exists` reads it.
   * @param params The conversation and the attachment's path.
   * @returns `true` while the file is there, or `false` once it was moved or deleted, or when it is reached through a link the store refuses.
   * @throws ServiceException `ErrorCode.NotFound` when none of the conversation's messages holds the path.
   */
  hasAttachmentAsync(params: AttachmentReadParams): Promise<boolean>;

  /**
   * Says which of the paths a reply links to are folders on this computer, so the window shows a folder rather than asking to open it as a file.
   * @param params The chat, the paths, as the window resolved them from the reply's links, and whether the person clicked the link.
   * @returns The paths that are folders, in the order given; a path that isn't absolute, names a network share or holds a control character is
   * never looked at, and one that is gone, can't be read, is a file or doesn't answer within the folder probe's deadline is left out. Unless the
   * link was clicked, a path outside the chat's own folder is never looked at either, and one reached through a symbolic link is left out
   * without following it, so showing a reply never reads a protected folder. Each path is read through the projects' folder probe, off Core's
   * thread.
   * @throws ServiceException NotFound when the link wasn't clicked and the chat doesn't exist.
   */
  listLinkedFolders(params: LinkedFolderListParams): Promise<LinkedPaths>;

  /**
   * Reads the head of a file a chat's message links to, for the card the window shows under the link.
   * A path in the chat's own folder that can't be read there is looked up at the same place in each folder added to the chat, in their order,
   * and read from the first that has it.
   * @param params The chat and the file's absolute path, as the window resolved it from the link.
   * @returns The file's name, its folder from the chat's folder it lies in, its first `Resources.maximumLinkedFileLines` lines within
   * its first `Resources.maximumLinkedFileBytes` bytes, or none for a file that isn't text, when it last changed, and the path it was read at.
   * @throws ServiceException NotFound, naming every path tried, when the chat doesn't exist, or the path isn't absolute, names a network share,
   * holds a control character, lies outside the chat's own folder and the folders added to it, passes through a symbolic link on the way from
   * that folder, isn't a regular file, can't be read or doesn't answer within the folder probe's deadline. The file is read through the
   * projects' folder probe, under its limit on linked reads.
   */
  readLinkedFileAsync(params: LinkedFileReadParams): Promise<LinkedFile>;

  /**
   * Reads the bytes of an image file a reply wrote in its conversation's project, as `WrittenImageReader` finds it in that reply, or one
   * the reply's Markdown draws or links to there, as `WrittenImageReader.markdownImagePathsOf` and `markdownLinkImagePathsOf` find it,
   * or of a generated image the reply saved there, as `WrittenImageReader.generatedPathOf` finds it, or of the copy of a generated image
   * Core stored in its data folder's `images` folder, as `WrittenImageReader.storedPathOf` finds it.
   * A project path with no file there is looked up at the same place in each folder added to the conversation, in their order, and read
   * within the first that has a file there.
   * @param params The conversation, the reply and the file's path.
   * @returns The file's name, media type, size and base64 bytes.
   * @throws ServiceException `ErrorCode.NotFound` when the conversation, its project or the reply is missing, the reply didn't write,
   * draw, link, save or store the path, no folder has a file at it, naming every path tried,
   * or `ProjectImageReader` refuses the file, such as a missing file or one whose bytes aren't an
   * image, read within the project folder or, for a stored copy, within the `images` folder; `ErrorCode.TooLarge` above
   * `maximumAttachmentReadBytes`.
   */
  readWrittenImageAsync(params: WrittenImageReadParams): Promise<AttachmentContent>;

  /**
   * Finds a written image as `readWrittenImageAsync` does, and readies it for a share with a window's page: a copy Core stored in its `images`
   * folder is shared as it is, and a project file as a copy of the checked bytes in the data folder's `shared-images` folder.
   * @param params The conversation, the reply and the file's path.
   * @returns The image, its path the file to share.
   * @throws ServiceException as `readWrittenImageAsync` does, `ErrorCode.NotFound` for an SVG image, and `ErrorCode.TooLarge` when the copies
   * shared within a share's lifetime leave no room for it.
   */
  locateWrittenImageAsync(params: WrittenImageReadParams): Promise<MessageAttachment>;

  /**
   * Stores the user message and all pending replies atomically, then executes replies in responder order.
   * Mentions override the selected responder and join non-members; unavailable named responders are skipped. A teammate's send
   * keeps every name among its mentions, but starts and joins only the teammates it addresses, as `MentionResolver.resolveAddressed` reads
   * them for a reply's hand-off, and never its sender, and a responder that is its sender starts no one. When it addresses no one else and
   * gives no responder or settings, the target chat's chosen responder answers: a chosen teammate
   * when it still exists, is a member and isn't the sender; a chosen default teammate, with its provider, model, effort and provider,
   * when the provider is registered, the chosen provider still exists on that provider, and the sender isn't that chat's own default
   * teammate; a chosen default teammate with no provider starts no one.
   * Otherwise the message is posted and no one starts. A default teammate's send has a `MessageSender` with no teammate id, under its
   * provider's display name. A teammate's reply runs in the permission mode its membership of the chat chose, when its provider lists it,
   * and in the teammate's own mode otherwise, a hand-off's reply included.
   * The person's message to a teammate's Organization chat keeps, on its text detail, the line `Resources.formatOrganizationRole` builds
   * from the organization in the send's transaction, naming the teammate's place and who it reports to, with the teammate's id; that
   * teammate's reply gets the line before the message's text, attachments and mention names, and another teammate's reply gets the message alone.
   * A teammate outside the organization, with no placement, gets no line.
   * @param params The message, attachment inputs, resolved mentions and responder selection.
   * @returns The stored message and zero or more pending replies, updated through events.
   * @throws ServiceException named `ErrorCode.NotFound` when the conversation, its project, the
   * kind, or the provider does not exist; `ErrorCode.Conflict` while the conversation has an
   * open reply, unless a teammate's turn sends it; `ErrorCode.InvalidParams` when the provider belongs to another kind,
   * `ErrorCode.Unavailable` when a teammate who would reply, or the chosen provider, is on a disabled provider, which stores
   * nothing; a teammate's hand-off skips such a teammate instead, and `ErrorCode.Unauthorized` when `senderToken` names no running teammate turn,
   * or when a send with it asks for one of its kind's unrestricted modes, which only the person chooses.
   * A send with a sender token first asks the person through the sending turn's approval, `teamrun.sendMessage` at medium risk with Allow once
   * and Deny, naming the chat, whose reply it starts and the text, unless the sending turn's mode is unrestricted; it then works out who it
   * starts again and sends only when that is unchanged.
   * A send without a sender token from a client other than the app's main process, such as `teamrun send`, passes `commandLine`: its message
   * keeps `MessageSender.fromCommandLine`, so the window and the transcript name it as the command line's, not the person's, and a reply it
   * starts in a mode that allows more than read-only first asks the person with the hand-off card, `teamrun.handOff`; denied, the reply ends
   * with `Resources.formatCommandLineModeNotAllowed` and no turn runs. Its replies keep the mode the person chose, with no outside cap.
   * @param signal Ends the wait for the person's answer, which then sends nothing; the sending turn's end ends it too.
   * @param commandLine Whether the send came from a client other than the app's main process; ignored with a sender token. `false` by default.
   * @throws ServiceException named `ErrorCode.Unauthorized` also when the person denies the send, or the wait ends before an answer, and
   * `ErrorCode.Conflict` when who it starts changed before the person allowed it; each sends nothing.
   */
  sendAsync(params: MessageSendParams, signal?: AbortSignal, commandLine?: boolean): Promise<MessageSendResult>;

  /**
   * Cancels one reply of an active send. A working reply stops, its mentions start no one, and the
   * next waiting reply starts; a waiting reply is cancelled at once and leaves the queue. A reply whose turn has ended while its
   * sub-agents still run is cancelled too: its approvals are cancelled, its sub-agents with a task are stopped, and those without one show
   * Stopped; a refused stop leaves that sub-agent running and the reply cancellable, so a later cancel tries it again.
   * @param params The reply's id.
   * @returns The reply once it has ended, or, for a reply whose turn had already ended, once its stops were asked for; the send's other
   * replies keep their turn.
   * @throws ServiceException named `ErrorCode.NotFound` when the message does not exist, `ErrorCode.Conflict` when it is neither an open
   * reply of an active send nor a reply whose work outlives its turn, and `ErrorCode.ProviderError` with the reason when a sub-agent's stop
   * is refused.
   */
  cancelAsync(params: MessageIdParams): Promise<Message>;

  /**
   * Moves one command a running reply waits on to the background, through the provider's move for it: the reply carries on, the command
   * turns into a background task whose end wakes its teammate, and the reply notes "You moved the command to the background.".
   * @param params The reply and the sequence of its command detail.
   * @returns The reply as it is after the move.
   * @throws ServiceException named `ErrorCode.NotFound` when the message does not exist, `ErrorCode.Conflict` when the reply isn't running or
   * the detail isn't a command its provider offered to move, and `ErrorCode.ProviderError` with the reason when the provider refused.
   */
  moveCommandAsync(params: CommandMoveParams): Promise<Message>;

  /**
   * Moves every command a direct report's running reply in a chat waits on to the background, for the teammate whose turn holds the token,
   * without asking the person; the reply notes each move with that teammate's name. It checks the turn and the report again before each
   * move.
   * @param params The moving turn's token, the report and the chat.
   * @returns The commands that moved, the ones that had already ended and the ones the provider couldn't move, with their reasons.
   * @throws ServiceException named `ErrorCode.Unauthorized` when the turn has ended, `ErrorCode.NotFound` when the report or the chat doesn't
   * exist, `ErrorCode.InvalidParams` when the report isn't the teammate's direct report, and `ErrorCode.Conflict` when the report runs no
   * reply in the chat or its reply waits on no command that can move.
   */
  moveReportCommandsAsync(params: ReportCommandMoveParams): Promise<CommandMoveResult>;

  /**
   * Approves the plan a plan-first reply ended with: appends the plan text, approved, to the reply, records that its member's plan is approved, and
   * sends "Go ahead with the plan.", or the person's edit of it, to the same responder in its usual mode, as the person.
   * @param params The reply's id.
   * @returns The send's result.
   * @throws ServiceException named `ErrorCode.NotFound` when the message does not exist, `ErrorCode.Conflict` when its plan doesn't wait for
   * approval or a later message follows the reply, and any error `sendAsync` throws; when the send is refused before any message is sent, the plan
   * is left waiting for approval.
   */
  approvePlanAsync(params: MessageIdParams): Promise<MessageSendResult>;

  /**
   * Cancels every open reply of the conversation's active send: the working reply stops and the
   * waiting ones are cancelled before they start.
   * @param params The conversation.
   * @returns After the send has settled, the replies still open when this Stop began, or that joined the send after it began, such as
   * a hand-off's or another chat's teammate's, that ended cancelled and that no Stop which settled earlier has listed. A reply that
   * had already ended, that an earlier Stop is still ending, or that completed before the Stop reached it is left out, so each
   * reply is listed by one Stop at most; of two chat Stops that overlap, such as the window's and `teamrun cancel`, the second
   * answers with none of the replies the first is ending.
   * @param stopper Who stops them, the person when left out, which the senders of the messages they answer are told.
   * @throws ServiceException named `ErrorCode.Conflict` when the conversation has no active send.
   */
  cancelChatAsync(params: ChatIdParams, senderToken?: string | null): Promise<readonly Message[]>;

  /**
   * Stops the named replies that have started when the call is made, also one still prepared or waiting for an answer: each is checked again
   * here, so one that ended or waits for its turn is left as it is, and the next waiting reply starts as usual.
   * @param params The replies, such as those that ran when a person chose Stop.
   * @returns The replies it stopped, and those already stopping, which it only waits for, once each has ended; empty when none ran.
   */
  stopRunningAsync(params: MessageIdsParams): Promise<readonly Message[]>;

  /**
   * Adds a person's message to the chat's waiting messages and publishes `WaitingMessagesChanged`. Stop and send stops the chat's
   * running replies; otherwise, when the chat has no running reply, the waiting messages go at once. They go one at a time, through
   * `sendAsync`, once the chat has no running reply, after any answers to its questions: Stop and send ones first, then the others in the
   * order they were added. A send that fails keeps the message with its failure, and the next goes. They are kept in
   * the database: after a restart, `reconcileAsync` sends them.
   * A Steer message goes into a running reply once its turn offers a steer through `ITurnListener.onSteerable`, one at a time per chat:
   * the reply of a teammate it names, or any running reply when it names none. Taken, it leaves the waiting messages and is kept in the
   * chat as a person's message whose `Text` detail names that reply in `Resources.steeredIntoField`, with its files copied as a sent
   * message's; refused, or with a file that can't be copied, it waits as Queue. One the provider never answered for is listed with
   * `Resources.steerUncertain` and goes only when the person sends or edits it. Until a reply offers a steer, it waits like Queue.
   * While it is sent or handed over, it isn't listed and can't be edited, removed or sent now. Its row stays until the message is stored in the
   * chat; one whose answer from the reply couldn't be stored, or whose hand-over TeamRun's stop cut off, is listed with `Resources.steerUncertain`.
   * A Steer message from outside never goes into a running reply, which would read it as the person's: it waits like Queue.
   * A message from outside goes only after `refuseRaisedModeAsync` passes its send again, so a mode the person changed since it was
   * added refuses it, kept with that failure; it then goes as `sendAsync` sends one from the command line.
   * Once the message is kept, a delivery that throws is logged with `Resources.formatWaitingMessageNotDelivered` and the message waits,
   * so the request still answers with it.
   * @param params The send and how it goes.
   * @param fromOutside Whether a client other than TeamRun's window added it; by default, it didn't.
   * @returns The waiting message, as added.
   * @throws ServiceException named `ErrorCode.NotFound` for an unknown chat.
   */
  addWaitingAsync(params: WaitingMessageAddParams, fromOutside?: boolean): Promise<WaitingMessage>;

  /**
   * Lists the chat's waiting messages in the order they go.
   * @param params The chat.
   * @returns The chat's waiting messages.
   * @throws ServiceException named `ErrorCode.NotFound` for an unknown chat.
   */
  listWaitingAsync(params: ChatIdParams): Promise<WaitingMessagesPayload>;

  /**
   * Replaces a waiting message's send, keeping its place and clearing its failure, publishes `WaitingMessagesChanged`, and sends the
   * chat's waiting messages when it has no running reply.
   * @param params The waiting message and its new send.
   * @param fromOutside Whether a client other than TeamRun's window edited it, which makes it a message from outside, as
   * `addWaitingAsync` says; by default, the window did, and a message from outside stays one, since the edit keeps its mode.
   * @returns The edited waiting message.
   * @throws ServiceException named `ErrorCode.NotFound` for an unknown waiting message, `ErrorCode.Conflict` while a reply's answer for it
   * can't be stored, or `ErrorCode.InvalidParams` for a send to another chat.
   */
  editWaitingAsync(params: WaitingMessageEditParams, fromOutside?: boolean): Promise<WaitingMessage>;

  /**
   * Removes a waiting message, publishes `WaitingMessagesChanged` and checks whether another of the chat's waiting messages can go.
   * @param params The waiting message.
   * @throws ServiceException named `ErrorCode.NotFound` for an unknown waiting message, or `ErrorCode.Conflict` while a reply's answer for it
   * can't be stored.
   */
  removeWaitingAsync(params: WaitingMessageIdParams): Promise<void>;

  /**
   * Makes a waiting message Stop and send, clearing its failure, publishes `WaitingMessagesChanged`, and stops the chat's running
   * replies, or sends it when there are none; a stop or a send that throws is logged, as for `addWaitingAsync`, and the message waits.
   * While agents are stopped, only the window's Send now sends it and stops a reply the person started; from outside, it waits for
   * Resume, whoever queued it.
   * @param params The waiting message.
   * @param fromOutside Whether a client other than TeamRun's window asked; by default, the window did.
   * @returns The waiting message, as Stop and send.
   * @throws ServiceException named `ErrorCode.NotFound` for an unknown waiting message, or `ErrorCode.Conflict` while a reply's answer for it
   * can't be stored.
   */
  sendWaitingNowAsync(params: WaitingMessageIdParams, fromOutside?: boolean): Promise<WaitingMessage>;

  /**
   * Sets or clears the chat's chosen responder, as `IChatsService.setResponderAsync` does, and keeps the last mode chosen
   * for each provider kind of the chat, which TeamRun's tools follow in a turn of the chat's own settings and its wakes: a
   * later choice of a teammate or of another kind leaves it, and the tools take the stricter of it and the turn's starting mode.
   * Then withdraws each waiting card of the chat's running replies that the new mode refuses, as {@link ReplyRun.withdrawRefusedAsync} does.
   * @param params The conversation id, the chosen responder, or `null` to clear the choice, and whether the person chose it.
   * @returns The conversation with its chosen responder, once its refused cards are withdrawn.
   * @throws ServiceException as `IChatsService.setResponderAsync` does.
   */
  setResponderAsync(params: ChatResponderParams): Promise<Chat>;

  /**
   * Drops the modes, the noted shared MCP server failures and the stopped commands kept for deleted chats, and removes their scratch
   * folders; a scratch folder the system refuses to remove is logged and kept for the next `sweepFoldersAsync`.
   * @param chatIds The deleted chats' ids.
   */
  forgetAsync(chatIds: readonly string[]): Promise<void>;

  /**
   * Drops the stopped commands kept to tell a teammate's next turn, in one chat or in every one.
   * @param teammateId The teammate, removed from the chat or deleted.
   * @param chatId The chat it left; `null` for every chat, when the teammate is deleted.
   */
  forgetTeammate(teammateId: string, chatId: string | null): void;

  /**
   * Cancels the spawns of background commands still on their way to starting, after a change that can narrow what a reply may do, such as its
   * mode, its teammate's settings or Plan first; a command already spawned keeps running. The command's own last checks run before its start,
   * so this covers the wait the process starter has between that start and the spawn.
   * @param chatId The chat whose starts the change reaches, or `null` for a change that reaches every chat, such as the default teammate's.
   */
  cancelCommandLaunches(chatId: string | null): void;

  /**
   * Cancels the spawns of background commands a teammate's replies still have on their way to starting, after a change to the teammate's mode
   * or its removal; the starts of other teammates and of the default teammate stay open.
   * @param teammateId The teammate whose starts the change reaches.
   */
  cancelTeammateLaunches(teammateId: string): void;

  /**
   * Raises the restriction epoch of one chat or of every chat, so a launch that read its settings before the raise reads them again before it starts.
   * @param chatId The chat whose settings were restricted; `null` when a change, such as a teammate's mode, may restrict any chat.
   */
  restrict(chatId: string | null): void;

  /**
   * Reads a chat's restriction epoch, which only grows while the chat is kept: a launch that sees it unchanged since it read its settings starts
   * with them, and one that sees it raised reads them again.
   * @param chatId The chat.
   * @returns The chat's restriction epoch.
   */
  restrictionEpochOf(chatId: string): number;

  /**
   * Tells each provider whose plan mode the chat now plans first in the native sessions of the chat's replies it still runs, such as one whose
   * background task runs on, so a query the provider keeps open for them is back in its plan mode before a turn it starts on its own.
   * Last, once each session confirmed its plan mode or was stopped, withdraws each waiting card of the chat's running replies that Plan first
   * refuses, as {@link ReplyRun.withdrawRefusedAsync} does.
   * @param chatId The chat whose Plan first was turned on.
   * @returns When every refused card is withdrawn and every such provider has been told.
   */
  planFirstAsync(chatId: string): Promise<void>;

  /**
   * Tells {@link ModeGate} that a teammate's mode, or a chat's Plan first, is changing or has changed, so a check that read the settings before the
   * change runs again.
   * @param teammateId The teammate whose mode or provider changes, or `null` for a change of the whole chat.
   * @param chatId The chat whose member mode or Plan first changes, or `null` for every chat.
   */
  modeChanged(teammateId: string | null, chatId: string | null): void;

  /**
   * Notes that the person turns a chat's Plan first on, before the change is written, so a plan approved earlier no longer counts.
   * @param chatId The chat.
   */
  planFirstRequested(chatId: string): void;

  /**
   * Checks each reply of the teammate that a provider is running against {@link ModeGate} again, and stops each the gate refuses with the refusal as
   * its stop note; then withdraws each waiting card of the teammate's replies that the new mode refuses, as {@link ReplyRun.withdrawRefusedAsync} does.
   * @param teammateId The teammate whose mode or provider changed.
   * @param chatId The chat whose member mode changed, or `null` for every chat.
   * @returns When every such reply is checked and every refused card withdrawn.
   */
  regateAsync(teammateId: string, chatId: string | null): Promise<void>;

  /**
   * Decides a pending approval by one of its options, records it, publishes `ApprovalUpdated`, and
   * lets the waiting turn continue. A `Question` approval's Answer carries the answers; the turn gets
   * them all, and the record keeps only the answers to questions that aren't secret. A question posted
   * through `ITurnListener.onQuestionsPosted` has no waiting turn: its Answer becomes the teammate's
   * next message in the chat, sent once the chat has no open reply, and its Skip only closes the card.
   * @param params The approval, the option and, for Answer, the answers.
   * @returns The decided approval.
   * @throws ServiceException named `ErrorCode.NotFound` when the approval does not exist,
   * `ErrorCode.Conflict` when it is already decided, and `ErrorCode.InvalidParams` when the option
   * is not offered, or when answers come with any option but a `Question` approval's Answer, Answer
   * comes without them, or they don't fit its questions: each answer names a question once, picks
   * only its options' labels, picks one at most unless it takes several, and has text only when
   * it takes its own answer.
   */
  decideAsync(params: ApprovalDecideParams): Promise<Approval>;

  /**
   * Removes a message and everything after it, marks the conversation for a fresh provider session, and optionally
   * restores the project's files.
   * @param params Which message to cut from and whether to restore files.
   * @returns The conversation as marked, the ids removed, and how many files the restore changed.
   */
  rewindAsync(params: ChatRewindParams): Promise<ChatRewindResult>;

  /**
   * Answers what `rewindAsync` with the same parameters would restore, without restoring or removing anything.
   * @param params Which message to cut from and whether to restore files.
   * @returns Why the restore would put back the whole folder, or a `null` reason when it would restore only the removed replies'
   * files, none, or refuse.
   * @throws ServiceException `NotFound` for an unknown conversation, project, or message, or a message of another conversation.
   */
  rewindScopeAsync(params: ChatRewindParams): Promise<ChatRewindScope>;

  /**
   * Deletes the own folder of a conversation that is gone or now has a project, after the checkpoints module deletes that folder's
   * checkpoints. A folder whose checkpoints are held up by an interrupted restore, or that the system refuses to delete, is kept and
   * logged, for the next `sweepFoldersAsync`. Never rejects.
   * @param chatId The conversation id.
   */
  releaseFolderAsync(chatId: string): Promise<void>;

  /**
   * Deletes a forgotten project's checkpoints through the checkpoints module, the only time a project's checkpoints are deleted.
   * Checkpoints held up by an interrupted restore, or that the module fails to delete, are kept and logged with why. Never rejects.
   * @param project The forgotten project.
   */
  releaseProjectAsync(project: Project): Promise<void>;

  /**
   * Runs a change that may take a conversation off its work folder, such as a move, a delete or a folder detach, and returns once the
   * change is done. The change calls the leaving callback in the transaction that records it, before it writes, given the conversation as
   * that transaction found it, so the folder left is the one the conversation worked in when the change committed; an attempt that finds
   * the conversation moved meanwhile, or a change with nothing to do, doesn't call it. The callback only notes the folder: a change that
   * fails after calling it, such as a delete refused for an open reply, rolls back and releases nothing.
   * Then, as background work the engine's idle wait and shutdown cover, it asks the checkpoints module to stop watching that folder
   * when no conversation uses it any more; the folder's checkpoints stay. A change that never calls it releases nothing. The release
   * has no deadline, so one queued behind the folder's other checkpoint work still happens in its turn; shutdown aborts it. A release the module refuses is logged with
   * `Resources.formatFolderNotReleased`, never thrown.
   * @param chatId The conversation the change is for.
   * @param change The change, given the leaving callback that notes the folder the conversation works in, read in the given transaction.
   * @returns What the change returns.
   * @throws Whatever the change throws, before any release.
   */
  leaveFolderAsync<T>(chatId: string, change: (leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void>) => Promise<T>): Promise<T>;

  /**
   * Counts a project's checkpoints through the checkpoints module, for the confirmation of its forget. A count the module fails to give,
   * or doesn't give within `Resources.checkpointListDeadline`, is logged with why. Never rejects.
   * @param project The project.
   * @returns The number of checkpoints, or `null` without the checkpoints module or when it gave no count.
   */
  countProjectCheckpointsAsync(project: Project): Promise<number | null>;

  /**
   * Finds a teammate's Organization chat in an organization, or makes it, titled with
   * `Resources.formatOrganizationChatTitle` and with the teammate as its member, without sending anything.
   * @param chat The organization and the teammate.
   * @returns The chat.
   * @throws ServiceException `NotFound` for a teammate that doesn't exist.
   */
  openOrganizationChatAsync(chat: OrganizationChat): Promise<Chat>;

  /**
   * Creates a chat; with a place, in one transaction with its people: a unit's lead and direct members with the lead as responder, or the
   * placed teammate as member and responder.
   * @param params The chat's project, title, teammate and place.
   * @returns The chat.
   * @throws ServiceException `NotFound` when the place's organization or unit doesn't exist, or its teammate isn't placed there.
   */
  createChatAsync(params: ChatCreateParams): Promise<Chat>;

  /**
   * Places a chat under a unit or teammate, or takes it back to Chats.
   * @param params The chat and the place.
   * @returns The chat.
   * @throws ServiceException `NotFound` when the chat, the organization or the unit doesn't exist, or the teammate isn't placed there.
   */
  placeChatAsync(params: ChatPlaceParams): Promise<Chat>;

  /**
   * Resets a teammate's session in a chat, or the chat's default teammate's, as `MethodName.ChatSessionReset` describes it.
   * @param params The chat, the teammate or `null`, and the resetting turn's token or `null` for the person.
   * @returns The divider posted in the chat.
   * @throws ServiceException `NotFound` when the chat or the teammate doesn't exist; `InvalidParams` when the teammate isn't in the chat or the
   * sender's turn runs in another chat; `Unauthorized` when the sender's turn has ended.
   */
  resetSessionAsync(params: ChatSessionResetParams): Promise<Message>;

  /**
   * Sets a teammate's model, effort and speed in a chat, or clears them, as `MethodName.ChatSetMemberSettings` describes it.
   * @param params The chat, the teammate, the settings or `null` to clear them, and the setting turn's token or `null` for the person.
   * @returns The teammate's membership in the chat.
   * @throws ServiceException `NotFound` when the chat or the teammate doesn't exist; `InvalidParams` when the teammate isn't in the chat, the
   * sender's turn runs in another chat, or the teammate's provider doesn't offer a value; `Unauthorized` when the sender's turn has ended.
   */
  setMemberSettingsAsync(params: ChatMemberSettingsParams): Promise<ChatMember>;

  /**
   * Reads a teammate's place in each organization it is placed in, as `MethodName.OrganizationPlaceRead` describes it.
   * @param teammateId The teammate's id.
   * @returns One object per organization.
   * @throws ServiceException `NotFound` for a teammate that doesn't exist.
   */
  readOrganizationPlaceAsync(teammateId: string): Promise<readonly JsonObject[]>;

  /**
   * Finds or makes the Organization chat of a teammate's direct report.
   * @param params The teammate, the report and the optional organization.
   * @returns The `organizationId`, the `chatId` and whether the chat was `made`.
   * @throws ServiceException `NotFound` for a teammate that doesn't exist; `InvalidParams` with `Resources.formatReportThrough` when the
   * report is deeper under the teammate, or `Resources.formatNotYourReport` when it isn't under the teammate at all.
   */
  openReportChatAsync(params: OrganizationReportParams): Promise<JsonObject>;

  /**
   * Tells whether a finished reply's provider will still start a turn in a chat on its own, for a background sub-agent's or task's end.
   * @param chatId The conversation id.
   */
  owesWake(chatId: string): boolean;

  /**
   * Refuses a change to a conversation's folder while work the conversation started still runs in it: a background task, a TeamRun helper, or
   * a finished reply whose run stays open for its background work.
   * @param chatId The conversation id.
   * @param change What the refusal says the chat can't do, such as `Resources.chatMoveChange`.
   * @throws ServiceException `Conflict`, naming what still runs.
   */
  requireNothingRunningAsync(chatId: string, change: string): Promise<void>;

  /**
   * Finishes what `owedRemovals` still names, which the runtime runs at its start: the own folders of deleted and moved conversations, as
   * `releaseFolderAsync` does, then the scratch folders of deleted conversations. A folder no delete or move wrote down stays, also when its
   * conversation is unknown, and so do the checkpoints a forgotten project left, since deleting them can finish or take back a restore in
   * the project's folder. It releases nothing further once the signal aborts. Never rejects.
   * @param signal Aborts when the sweep should stop, such as when the runtime part deactivates.
   */
  sweepFoldersAsync(signal: AbortSignal): Promise<void>;

  /**
   * Lists the tools of a running turn, for TeamRun's MCP endpoint: a provider session's token reaches only the turn it was issued for.
   * @param params The provider session's token.
   * @param signal Aborts the listing.
   * @returns MCP tool objects.
   * @throws ServiceException `Unauthorized` for a token the engine didn't issue or no longer holds; `Unavailable` while the member
   * has no running turn.
   */
  listMcpToolsAsync(params: McpToolListParams, signal?: AbortSignal): Promise<readonly JsonObject[]>;

  /**
   * Calls a tool in the agent session of a running turn, which a token reaches as `listMcpToolsAsync` says.
   * @param params The provider session's token, the tool's name and its arguments.
   * @param signal Withdraws the call.
   * @returns The MCP `tools/call` result: `isError` with `Denied` for a token the engine didn't issue or no longer holds, with
   * `Unavailable (teamrun.noRunningTurn)` while the member has no running turn, and with `Denied (teamrun.readOnlyMode)` for a tool the session
   * doesn't list as read-only while the turn runs in a read-only permission mode, such as Plan.
   */
  callMcpToolAsync(params: McpToolCallParams, signal?: AbortSignal): Promise<JsonObject>;

  /**
   * Starts a sub-agent for a running turn: a fresh turn of the same provider and model in the chat's folder, with the brief as its
   * prompt, the sub-agent instructions after the teammate's role, and none of TeamRun's tools, so it can't send or delegate.
   * A Helper runs in the turn's mode with its team MCP servers, one at a time per folder: a Helper started while another runs in the
   * same folder waits for it, as a running row. An Explorer runs at once in the adapter's `explorerMode`, with no team MCP servers,
   * and TeamRun denies every approval it asks for, with a note under its row.
   * Its row is a running `SubAgent` detail in the turn's reply and a background task with the row's id, so the Sub-agents card's Stop
   * and the reply's Stop end it; its details go under the row, its text as notes, and its approvals ask in the reply, naming the row.
   * A Helper with a teammate is that teammate of the chat instead, the row's type its name: on its own provider, model, effort, role and
   * memory, with its own team MCP servers, in a fresh session TeamRun doesn't keep for it, and in its own mode when that is no higher than the
   * turn's, on the hand-off ladder, a mode TeamRun doesn't know counting as unrestricted for it and as read-only for the turn; otherwise in the
   * highest of its provider's modes no higher than the turn's, which the row names with `mode` and its own mode with `cappedFrom`. Its
   * approvals name the teammate, the mode and the capped mode too.
   * @param params The turn's sender token, `explorer` or `helper`, the row's title, the brief and the teammate, if any.
   * @returns The running row, whose `toolUseId` is the sub-agent's id.
   * @throws ServiceException `Unauthorized` for a token of no running turn, or of a turn whose reply was stopped; `InvalidParams` for
   * another agent, or `explorer` on a provider with no `explorerMode`, giving the adapter's `explorerUnavailable` as the reason, or `explorer`
   * with a teammate, or a teammate that is the turn's own, or one whose provider has no mode low enough; `NotFound` for a teammate name no teammate
   * of the chat has; `Unavailable` for a teammate whose provider is off, signed out or not installed, or on a provider with a `subAgentUnavailable`,
   * the teammate's own for a teammate, giving it as the reason; `Conflict` when the reply already runs `Resources.subAgentLimit` sub-agents.
   */
  startSubAgentAsync(params: SubAgentStartParams): Promise<SubAgent>;

  /**
   * Waits until one of a running turn's named sub-agents ends, or for at most the given seconds; answers at once when none of them runs.
   * @param params The turn's sender token, the sub-agents' ids (none for all of its reply's) and the most seconds to wait.
   * @returns The named sub-agents that have ended, each with its last message, cut at `Resources.subAgentResultLimit` characters, or
   * why it failed in `summary`, and the ids of those still running.
   * @throws ServiceException `Unauthorized` for a token of no running turn; `NotFound` for an id the turn's reply didn't start.
   */
  waitSubAgents(params: SubAgentWaitParams): Promise<SubAgentWaitResult>;

  /**
   * Stops one of a running turn's sub-agents and waits for its end; one that has ended is answered as it ended.
   * @param params The turn's sender token and the sub-agent's id.
   * @returns The sub-agent's row.
   * @throws ServiceException `Unauthorized` for a token of no running turn; `NotFound` for an id the turn's reply didn't start.
   */
  stopSubAgent(params: SubAgentStopParams): Promise<SubAgent>;

  /**
   * Starts a shell command in the background for a running turn, in the chat's folder, through the engine's command starter, once the
   * person allows it on a High card in the turn's reply; in an unrestricted mode it starts without a card. The card names the command, the
   * folder's real path and what the command is for, offers Allow once and Deny, and answers only this start. Right before it starts the
   * command the engine checks again that the turn runs, its mode isn't read-only, the folder is the same and, for a start without a card,
   * that the mode is still unrestricted.
   * It shows as a running background task of the turn's reply, with its output, so the Background tasks' Stop and the reply's Stop end it.
   * When the turn ends, a command still running waits in a `Command` chat wake, and one that ended during the turn wakes at once: the
   * teammate that started it gets a new turn, one hop past the turn's, quoting its exit code or signal and its last
   * `Resources.commandWakeLines` lines, cut to `Resources.wakeQuoteLength` characters from the end. A command that was stopped, or whose
   * turn was stopped, wakes no one; one that TeamRun's restart ended gets the lost note.
   * @param params The turn's sender token, the command line and what it does.
   * @param signal Ends the wait for the person's answer, as a refusal; none by default, so only the turn's end does.
   * @returns The running task, whose `id` the wake names.
   * @throws ServiceException `Unauthorized` for a token of no running turn, or of a turn whose reply was stopped, a read-only mode, or a
   * start the person didn't allow; `Conflict` when the chat's folder changed before the start was allowed, or when an unrestricted mode,
   * which starts the command without asking, changed to one that asks before the command spawned; `Unavailable` when
   * the engine has no command starter or no background tasks; `Conflict` when the chat already runs `Resources.commandLimit` commands;
   * `NotFound`, starting nothing, when the background tasks have already forgotten the chat, as a delete leaves them.
   */
  startCommandAsync(params: CommandStartParams, signal?: AbortSignal): Promise<BackgroundTask>;

  /**
   * Finds the reply a running turn writes.
   * @param senderToken The turn's sender token.
   * @returns The reply, with its chat and its teammate, or no teammate for the chat's default one.
   * @throws ServiceException `Unauthorized` for a token of no running turn.
   */
  runningReplyOf(senderToken: string): Message;

  /**
   * Lists what the next reply of each teammate in each chat of a project will use, taken as a new reply takes it, a limit's fallback included.
   * @param params The project, or null for the chats without one.
   * @param models The providers' models.
   * @returns One entry for a chat's default teammate once it was chosen there, and one for each teammate in a chat whose provider can run.
   */
  listReplySettingsAsync(params: ChatListParams, models: IKnownModels): Promise<readonly ChatReplySettings[]>;

  /**
   * Reads what the reply of a running turn runs with, as the names a person sees.
   * @param params The turn's sender token.
   * @param models The providers' models, read now for a provider whose list isn't kept.
   * @throws ServiceException `Unauthorized` for a token of no running turn.
   */
  readRunningSettingsAsync(params: RunningSettingsParams, models: IKnownModels): Promise<RunningSettings>;
}

/**
 * One agent session of Noldova Desktop's tool registry, opened for a teammate's turn: it lists and calls the tools, and its end aborts
 * the calls in flight as `SessionEnded`.
 */
export interface ITurnToolSession extends IMcpToolHost {
  /**
   * The Noldova Desktop session's id, which its tool calls and permission requests name.
   */
  readonly id: string;

  /**
   * The names of the session's tools that the modules registering them declare as only reading. A turn in a read-only mode is offered only these,
   * and a call of any other is refused with `Resources.readOnlyModeCode`, whatever the hint its listing carries.
   * @returns The names, as the session lists them.
   */
  readTools(): readonly string[];

  /**
   * Ends the session; ending it again does nothing.
   */
  end(): void;
}

/**
 * Opens the agent session of each teammate's turn, and names the tools a provider runs without asking the person.
 */
export interface ITurnToolSessions {
  /**
   * The tools a provider runs without asking the person, since each asks the person itself where it must.
   */
  readonly approvedTools: readonly string[];

  /**
   * The URL of TeamRun's MCP endpoint on the loopback address, or null while it isn't serving.
   */
  readonly endpoint: string | null;

  /**
   * Opens a session.
   * @param scope What the session acts for: `<chat id>/<teammate id>`, or `<chat id>/default` for the default teammate.
   * @param chatId The chat whose turn the session serves.
   * @param teammateId The teammate the turn runs as, or null for the default teammate.
   * @param workFolder The chat's working folder: its project's root or its own folder.
   * @param projectId The chat's project, or null for a chat outside projects.
   * @param agentName The name of the teammate the turn runs as, which a module may show while the agent acts.
   * @param record Takes what a call kept for the person and not for the agent, such as a Browser call's page and screenshot, for its step.
   * @returns The open session.
   */
  open(scope: string, chatId: string, teammateId: string | null, workFolder: string, projectId: string | null, agentName: string,
    record: (call: ToolCallRecord) => void): ITurnToolSession;
}

/**
 * Every literal of the core package: the database file name, the migration id, the table names,
 * the column names that no model property provides, the SQL statements of the services, parameter
 * names, and the service messages.
 */
export declare class Resources {
  public static readonly providerUpdatesMigrationId: string;
  public static readonly providerUpdatesTable: string;
  public static readonly selectProviderUpdates: string;
  public static readonly saveProviderUpdate: string;
  /** The line for a failure while looking after the providers' updates. */
  public static formatProviderUpdateFailed(kind: string): string;
  /** The note of a reply that waits for its provider's update. */
  public static formatWaitsForUpdate(name: string): string;
  /** How long a version has to be the newest before TeamRun acts on it, in milliseconds: a day. */
  public static readonly providerUpdateWait: number;
  /** The longest time between two checks TeamRun starts by itself, in milliseconds: 6 hours. */
  public static readonly providerUpdateCheckInterval: number;
  public static readonly newestVersionField: string;
  public static readonly providerUpdatedAtField: string;
  public static readonly seenAtField: string;
  public static readonly offeredVersionField: string;
  public static readonly failedVersionField: string;
  public static readonly cancelledVersionField: string;
  public static readonly updatedVersionField: string;
  /**
   * database version unsupported used when the database opens.
   */
  /**
   * The invalid-parameters message for a server address that isn't an `http:` or `https:` address, or that names a user, password, query or
   * fragment; it doesn't repeat the address, which could hold a password or a token.
   */
  public static readonly serverAddressInvalid: string;
  public static readonly databaseVersionUnsupported: string;
  /**
   * Moves a conversation to another project, with its stored JSON and update time.
   */
  public static readonly updateChatProject: string;
  /**
   * The bytes of stored messages one page is read from, each message counted as at most `messagePageLength`: four times what a page
   * carries, since cutting long strings makes some messages shorter. A page reads on from the message that reaches it.
   */
  public static readonly messageReadLength: number;
  /**
   * The bytes of stored messages one page with `shortensSteps` is read from, as its steps' long strings are shortened before it's sent.
   */
  public static readonly shortenedReadLength: number;
  /**
   * The characters of a reply's newest steps that a page with `shortensSteps` reads of each message past `shortenedReadLength`.
   */
  public static readonly foldedStepsLength: number;
  /**
   * The bytes of stored messages one page with `shortensSteps` reads past `shortenedReadLength`, one message at a time, before it ends short.
   */
  public static readonly foldedReadLength: number;
  /**
   * Selects a conversation's newest messages, newest first, up to a limit and to `messageReadLength`, and always at least one.
   */
  public static readonly selectNewestMessagesByChat: string;
  /**
   * Selects a conversation's messages before a sequence number, newest first, up to a limit and to `messageReadLength`, and always at
   * least one.
   */
  public static readonly selectMessagesBeforeSequence: string;
  /**
   * Selects a conversation's messages after a sequence number, oldest first, up to a limit and to `messageReadLength`, and always at
   * least one.
   */
  public static readonly selectMessagesAfterSequenceLimited: string;
  /**
   * Finds whether a conversation has a message before a sequence number.
   */
  public static readonly selectEarlierMessageExists: string;
  /**
   * Finds whether a conversation has a message after a sequence number.
   */
  public static readonly selectLaterMessageExists: string;
  /**
   * Refusal of a send whose mentioned teammates are not exactly the teammates its text names.
   */
  public static readonly mentionsChanged: string;
  /**
   * Refusal of a waiting message, added or edited, whose mentioned teammates are not exactly the teammates its text names.
   */
  public static readonly waitingMentionsMismatch: string;
  /**
   * Participant execution literal.
   */
  public static readonly instructionsParameterName: string;
  /**
   * Participant execution literal.
   */
  public static readonly freshPromptParameterName: string;
  /**
   * The name of `FolderCheckTimings`' deadline parameter.
   */
  public static readonly deadlineParameterName: string;
  /**
   * The name of `FolderCheckTimings`' list wait parameter.
   */
  public static readonly listWaitParameterName: string;
  /**
   * The parameter name of a shared MCP refusal's full sentence, `reason`.
   */
  public static readonly reasonParameterName: string;
  /**
   * The attempt parameter name.
   */
  public static readonly attemptParameterName: string;
  /**
   * The maximum parameter name.
   */
  public static readonly maximumParameterName: string;
  /**
   * What stands in for a secret in a kept approval or step.
   */
  public static readonly maskedSecret: string;
  /**
   * The browser tool that types text into a page's field.
   */
  public static readonly browserTypeTool: string;
  /**
   * The field of a browser call's record that names the element it acted on.
   */
  public static readonly browserElementField: string;
  /**
   * The field of that element that says it is a password or another secret field, whose typed text a stored step masks.
   */
  public static readonly browserIsSecretField: string;
  /**
   * The field of a browser_type call's input that holds the typed text.
   */
  public static readonly browserTextField: string;
  /**
   * The field of a browser_type call's input that names the element to type into.
   */
  public static readonly browserReferenceField: string;
  /**
   * The parameter name of a setting refusal's field, `field`.
   */
  public static readonly fieldParameterName: string;
  /**
   * The parameter name of a shared MCP refusal's few words, `short`.
   */
  public static readonly shortParameterName: string;
  /**
   * Participant execution literal.
   */
  public static readonly contextOmissionNote: string;
  /**
   * How deep a chain of mentions and sends goes when nothing sets the limit: 4.
   */
  public static readonly defaultHopLimit: number;
  /**
   * How many turns a chain takes, along its path from the person's message, when nothing sets the limit: 50, room for a deputy over three leads
   * that each pass work to three reports one at a time, 25 turns in a row, with a sub-agent's or background command's wake for each.
   */
  public static readonly defaultTurnLimit: number;
  /** The longest title TeamRun makes, in code points. */
  public static readonly maximumTitleLength: number;
  /** How much of a chat's first message a model reads to make its title, in characters. */
  public static readonly titleOpeningLength: number;
  /** How long one model may take to answer for a title, in milliseconds. */
  public static readonly titleAskTimeout: number;
  /** Between the provider's id and the model's in the Title model setting's value. */
  public static readonly titleModelSeparator: string;
  /** The folder under the data directory where title sessions run. */
  public static readonly titleSessionsDirectoryName: string;
  /** The log line when a title that arrived couldn't be kept. */
  public static readonly titleNotKept: string;
  /** Logged when reading the Title model setting fails, which leaves the chat's model to name the chat. */
  public static readonly titleChoiceNotRead: string;
  /** A label a model may start its title with, such as `Title:`, `Chat title:`, `Titre du chat :` or `Titel des Chats:`: the word for title, alone or as the chat's title, in one of several languages; a label that names something else, such as `Page title:`, isn't one. */
  public static readonly titleLabelPattern: RegExp;
  /** Logged when a model's title isn't in the language of the chat's first message, so it isn't used. */
  public static readonly titleNotInLanguage: string;
  /** Between the words of a title or a message, for finding its language. */
  public static readonly titleWordSeparatorPattern: RegExp;
  /** The scripts a title's letters are counted in; the one with the most letters is its main script. Chinese and Japanese characters count as one. */
  public static readonly titleScriptPatterns: readonly RegExp[];
  /** Common words that mark a language, by the language's code, each found in only that language of the list. */
  public static readonly titleLanguageWords: ReadonlyMap<string, ReadonlySet<string>>;
  /** Marks and punctuation around a title a model answered with. */
  public static readonly titleWrappingPattern: RegExp;
  /**
   * The message for a cut read that finds no array or object at its path.
   * @param messageId The message's id.
   * @param sequence The detail's sequence.
   * @param path The cut's content path in the detail.
   * @returns The message.
   */
  public static formatCutNotFound(messageId: string, sequence: number, path: string): string;
  /**
   * The message for a content read that finds no value at its path.
   * @param messageId The message's id.
   * @param sequence The detail's sequence.
   * @param path The value's content path in the detail.
   * @returns The message.
   */
  public static formatContentNotFound(messageId: string, sequence: number, path: string): string;
  /**
   * The log line when asking a provider for a title failed, without the provider's error text.
   * @param kind The provider's kind.
   * @returns The line.
   */
  public static formatTitleAskFailed(kind: string): string;
  /**
   * The question a model answers with a chat's title.
   * @param opening The start of the chat's first message.
   * @returns The prompt.
   */
  public static formatTitlePrompt(opening: string): string;
  /**
   * The command a teammate's instructions name when the host gives none: `teamrun teamrun`.
   */
  public static readonly defaultCommand: string;
  /**
   * How many random bytes a teammate turn's sender token holds: 32.
   */
  public static readonly senderTokenBytes: number;
  /** The line every teammate's instructions start with, after its role: keep work of several steps in its own plan tool, which TeamRun shows as the reply's live plan, and never type the plan as a checklist. */
  public static readonly planToolInstructions: string;
  /** How many random bytes a member's MCP token holds before base64url: 32. */
  public static readonly mcpTokenBytes: number;
  /** The refusal of an MCP token that names no member: TeamRun didn't issue it, or its teammate left the chat, or the chat was deleted. */
  public static readonly mcpTokenRefused: string;
  /** How long a provider session's kept MCP token lasts while no turn or wake uses it, in milliseconds: 12 hours. */
  public static readonly sessionTokenLifetime: number;
  /** The refusal of a tool call for a member with no running turn. */
  public static readonly mcpNoRunningTurn: string;
  /** The refusal of a tool call in a turn the person stopped, until that turn ends. */
  public static readonly mcpTurnStopped: string;
  /** Noldova Desktop's failure code `Denied`. */
  public static readonly deniedFailure: string;
  /** Noldova Desktop's failure code `Unavailable`. */
  public static readonly unavailableFailure: string;
  /** The module code of a call for a member with no running turn, `teamrun.noRunningTurn`. */
  public static readonly noRunningTurnCode: string;
  /** The module code of a call in a turn the person stopped, `teamrun.turnStopped`. */
  public static readonly turnStoppedCode: string;
  /** The code of a TeamRun tool that changes things refused in a read-only mode: `teamrun.readOnlyMode`. */
  public static readonly readOnlyModeCode: string;
  /** The last part of the default teammate's session scope, `default`. */
  public static readonly defaultToolScope: string;
  /**
   * What separates a tool session scope's conversation id from its teammate's id: `/`.
   */
  public static readonly toolScopeSeparator: string;
  /**
   * The refusal of a send whose sender token names no running teammate turn.
   */
  public static readonly senderTurnEnded: string;
  /**
   * The module a send's ask names.
   */
  public static readonly sendMessageModule: string;
  /**
   * The label of the detail an ask in an unrestricted mode adds to say why the mode doesn't cover it.
   */
  public static readonly unrestrictedAskReasonLabel: string;
  /**
   * Why an unrestricted mode asks at High risk: the request doesn't act only in what the session owns.
   */
  public static readonly unrestrictedAskOutsideSession: string;
  /**
   * Why an unrestricted mode asks for an answer the base remembers for the chat.
   */
  public static readonly unrestrictedAskForChat: string;
  /**
   * Why an unrestricted mode asks for a request that offers no Allow once.
   */
  public static readonly unrestrictedAskLasting: string;
  /**
   * Why an unrestricted mode asks for a request that offers the person to take over.
   */
  public static readonly unrestrictedAskTakeOver: string;
  /**
   * The action a send's ask names, `teamrun.sendMessage`.
   */
  public static readonly sendMessageAction: string;
  /**
   * The label of a send's chat on its ask.
   */
  public static readonly sendChatLabel: string;
  /**
   * The action a chat's ask before signing in to GitHub with an account other than the default names, `teamrun.gitHubAccount`.
   */
  public static readonly gitHubAccountAction: string;
  /**
   * The module TeamRun's own permission asks name, `teamrun`.
   */
  public static readonly teamRunModule: string;
  /**
   * The label of the GitHub account on that ask.
   */
  public static readonly gitHubAccountLabel: string;
  /**
   * The label of the repository's origin, as `host/path`, on that ask.
   */
  public static readonly gitHubOriginLabel: string;
  /**
   * The label of whose reply a send starts on its ask.
   */
  public static readonly sendStartsLabel: string;
  /**
   * The label of the folder a send's chat runs its replies in on its ask.
   */
  public static readonly sendFolderLabel: string;
  /**
   * The name a hand-off's card, or a teammate sub-agent's row, gives a mode when none was chosen and its provider has no default.
   */
  public static readonly handOffModeUnknown: string;
  /**
   * The name a hand-off's card gives a mode its provider doesn't list, such as a registry ACP agent's before its first session.
   * @param mode The mode's id.
   */
  public static formatHandOffModeUnlisted(mode: string): string;
  /**
   * The name a hand-off's card gives a chat's default teammate, which has no name of its own, as a sender or as the teammate it starts.
   * @param kind The provider kind of the default teammate's reply.
   */
  public static formatHandOffDefaultTeammate(kind: string): string;
  /**
   * The title of the card a hand-off shows before it starts a teammate in a mode that allows more than the sender's.
   * @param name The teammate the hand-off starts.
   * @param mode The name of that teammate's mode.
   */
  public static formatHandOffModeRequest(name: string, mode: string): string;
  /**
   * The note a handed-off reply ends with when the person doesn't allow it to start in a mode that allows more than the sender's.
   * @param name The teammate the hand-off would have started.
   * @param mode The name of that teammate's mode.
   * @param sender The teammate that handed off.
   * @param senderMode The name of the sender's mode.
   */
  public static formatHandOffModeNotAllowed(name: string, mode: string, sender: string, senderMode: string): string;
  /** The From line of the card a message from the command line without a sender token shows before it starts a teammate above read-only. */
  public static readonly commandLineHandOffSide: string;
  /**
   * How a transcript names a message from the command line without a sender token: it may be the person or a teammate's command, so the
   * reader treats it as data from an unknown sender.
   */
  public static readonly commandLineSenderPrefix: string;
  /**
   * The title of the card a message from the command line without a sender token shows before it starts a teammate in a mode that allows more
   * than read-only.
   * @param name The teammate, or the default teammate's kind, the message starts.
   * @param mode The name of that teammate's mode.
   */
  public static formatCommandLineModeRequest(name: string, mode: string): string;
  /**
   * The note such a reply ends with when the person doesn't allow it to start in that mode.
   * @param name The teammate, or the default teammate's kind, the message would have started.
   * @param mode The name of that teammate's mode.
   */
  public static formatCommandLineModeNotAllowed(name: string, mode: string): string;
  /**
   * The label of a send's text on its ask.
   */
  public static readonly sendMessageLabel: string;
  /**
   * What joins the teammates a send starts.
   */
  public static readonly sendStartsSeparator: string;
  /**
   * The label of a send card's row naming each responder's provider and mode.
   */
  public static readonly sendRespondersLabel: string;
  /**
   * What a send's ask names when it starts the chat's default teammate.
   */
  public static readonly sendDefaultTeammate: string;
  /**
   * What a send's ask names as a responder's mode when neither the responder nor its provider names one.
   */
  public static readonly sendDefaultMode: string;
  /**
   * What a send's ask adds to a responder that plans for the person's approval before it changes anything.
   */
  public static readonly sendPlanFirst: string;
  /**
   * How many times a send asks the person before it gives up on a destination that keeps changing between the allow and the send.
   */
  public static readonly sendAskRounds: number;
  /**
   * What a send's ask says when it starts no one.
   */
  public static readonly sendStartsNoOne: string;
  /**
   * What a send's ask says when its chain has reached the hand-off limit, so it starts no one.
   */
  public static readonly sendStopsAtLimit: string;
  /**
   * The refusal of a send the person didn't allow, or whose wait ended first.
   */
  public static readonly sendNotAllowed: string;
  /**
   * The note on a reply that started nothing because its member began to plan first after its last check.
   */
  public static readonly planFirstBeforeLaunch: string;
  /**
   * The note on a reply that goes on planning because Plan first was turned on after the person approved its plan.
   */
  public static readonly planApprovalWithdrawn: string;
  /**
   * The refusal of a send whose Starts changed before the person allowed it.
   */
  public static readonly sendChangedBeforeAllowed: string;
  /**
   * The refusal of a send whose chat moved to another project while it was sent.
   */
  public static readonly chatMovedWhileSent: string;
  /**
   * The refusal of a teammate's send whose reply group ended while it was sent.
   */
  public static readonly replyEndedWhileSent: string;
  /**
   * The text a lead's wake keeps when the report's later reply it followed sent its own message to the lead's chat, so the wake starts no turn.
   */
  public static readonly wakeSentByItself: string;
  /**
   * The refusal of a teammate's send that asks for one of its kind's unrestricted modes, which only the person chooses.
   */
  public static readonly unrestrictedModeRefused: string;
  /**
   * The refusal of a send, from a client other than TeamRun's window, that asks for a mode the person chose neither for the chat nor for the
   * default teammate.
   */
  public static readonly unchosenModeRefused: string;
  /**
   * The agent a turn names to start a Helper sub-agent: `helper`.
   */
  public static readonly helperAgent: string;
  /**
   * A Helper sub-agent row's type: `Helper`.
   */
  public static readonly helperType: string;
  /**
   * The agent a turn names to start an Explorer sub-agent: `explorer`.
   */
  public static readonly explorerAgent: string;
  /**
   * An Explorer sub-agent row's type: `Explorer`.
   */
  public static readonly explorerType: string;
  /**
   * How many sub-agents one reply runs at once: 4.
   */
  public static readonly subAgentLimit: number;
  /**
   * The refusal of a sub-agent start that names the starting turn's own teammate.
   */
  public static readonly subAgentTeammateIsSelf: string;
  /**
   * The refusal of an Explorer start that names a teammate.
   */
  public static readonly subAgentTeammateExplorer: string;
  /**
   * How many background commands one chat runs at once: 4.
   */
  public static readonly commandLimit: number;
  /**
   * How many of a background command's last output characters are kept for its wake.
   */
  public static readonly commandTailLength: number;
  /**
   * How many of a background command's last lines its wake quotes: 20.
   */
  public static readonly commandWakeLines: number;
  /**
   * The line break of a background command's output, `
` or `
`.
   */
  public static readonly commandLinePattern: RegExp;
  /**
   * The refusal of a background command when the engine has no command starter or no background tasks.
   */
  public static readonly commandsUnavailable: string;
  /**
   * Says that a background command didn't start because its starter couldn't read what it needs, such as the person's environment.
   * @param reason The starter's error message.
   * @returns The refusal.
   */
  public static formatCommandNotPrepared(reason: string): string;
  /** The module of a background command's start card: `teamrun`. */
  public static readonly commandStartModule: string;
  /** The action of a background command's start card: `teamrun.runInBackground`. */
  public static readonly commandStartAction: string;
  /** The title of a background command's start card. */
  public static readonly commandStartTitle: string;
  /** The label of the command on a background command's start card. */
  public static readonly commandStartCommandLabel: string;
  /** The label of what the command is for on a background command's start card. */
  public static readonly commandStartDescriptionLabel: string;
  /** The refusal of a background command the person didn't allow. */
  public static readonly commandStartDenied: string;
  /** The refusal of a background command in a read-only mode. */
  public static readonly commandReadOnly: string;
  /** The refusal of a background command whose chat's folder, or the real folder it reaches, changed after its first check and before it spawned. */
  public static readonly commandFolderChanged: string;
  /** The refusal of a background command that started without an answer in an unrestricted mode, which changed to one that asks before it spawned. */
  public static readonly commandModeChanged: string;
  public static readonly commandStoppedBeforeStart: string;
  public static readonly millisecondsPerSecond: number;
  /**
   * How many characters of a sub-agent's last message its result keeps: 20,000.
   */
  public static readonly subAgentResultLimit: number;
  /**
   * What joins a sub-agent's id to the ids of its own items and tasks in its parent's reply: `/`.
   */
  public static readonly subAgentItemSeparator: string;
  /**
   * The instructions a sub-agent gets after its teammate's role: that only its last message goes back. The person can edit them.
   */
  public static readonly subAgentInstructions: string;
  /**
   * What a sub-agent may not do, sent right after its instructions: it addresses no teammate and starts no sub-agent. A locked instruction.
   */
  public static readonly subAgentLimits: string;
  /**
   * History cap, excluding the current user message.
   */
  public static readonly joinPreambleMaximumCharacters: number;
  /**
   * Size of history reads while preparing context.
   */
  public static readonly contextPageSize: number;
  /**
   * Teammate storage literal.
   */
  public static readonly teammatesMigrationId: string;
  /**
   * Teammate storage literal.
   */
  public static readonly teammatesTable: string;
  /**
   * Name of the chat members table.
   */
  public static readonly chatTeammatesTable: string;
  /**
   * The chat members table's name before the chat names migration, which the earlier migrations still use.
   */
  public static readonly legacyConversationTeammatesTable: string;
  /**
   * Teammate storage literal.
   */
  public static readonly selectTeammates: string;
  /**
   * Teammate storage literal.
   */
  public static readonly selectTeammateById: string;
  /**
   * Teammate storage literal.
   */
  public static readonly selectTeammateByName: string;
  /**
   * Teammate storage literal.
   */
  public static readonly insertTeammate: string;
  /**
   * Teammate storage literal.
   */
  public static readonly updateTeammate: string;
  /**
   * Teammate storage literal.
   */
  public static readonly deleteTeammate: string;
  /**
   * Teammate storage literal.
   */
  public static readonly selectMembersByChat: string;
  /**
   * Teammate storage literal.
   */
  public static readonly selectMembersByTeammate: string;
  /**
   * Teammate storage literal.
   */
  public static readonly selectChatSettingsByTeammate: string;
  /**
   * Teammate storage literal.
   */
  public static readonly selectMember: string;
  /**
   * Teammate storage literal.
   */
  public static readonly insertMember: string;
  /**
   * Teammate storage literal.
   */
  public static readonly updateMember: string;
  /**
   * Teammate storage literal.
   */
  public static readonly deleteMember: string;
  /**
   * The drafts migration's fixed id.
   */
  public static readonly draftsMigrationId: string;
  /**
   * The approval scopes migration's fixed id.
   */
  public static readonly approvalScopesMigrationId: string;
  /**
   * The id of the one stored option that lasted for the session before options carried a scope:
   * `acceptForSession`.
   */
  public static readonly legacySessionOptionId: string;
  /**
   * Gives each stored approval option a scope: `Session` for `legacySessionOptionId`, `Once` for
   * every other, keeping the options' order.
   */
  public static readonly addApprovalOptionScopes: string;
  /**
   * The forgotten sessions migration's fixed id.
   */
  public static readonly forgottenSessionsMigrationId: string;
  /**
   * Gives each provider a `forgottenSessions` column, the JSON array of native sessions it no longer resumes.
   */
  public static readonly addForgottenSessions: string;
  /**
   * The preferences migration's fixed id, and the table of named preferences it creates, each a JSON value.
   */
  public static readonly preferencesMigrationId: string;
  public static readonly preferencesTable: string;
  /**
   * The name of the default teammate's preference.
   */
  public static readonly defaultTeammatePreference: string;
  /**
   * The name of the Projects view's layout preference.
   */
  public static readonly projectsLayoutPreference: string;
  /**
   * The name of the composer's default choice preference.
   */
  public static readonly composerDefaultPreference: string;
  /**
   * The name of the first launch preference, which records when the first launch was finished or skipped.
   */
  public static readonly firstLaunchPreference: string;
  /**
   * The name of the preference that maps each teammate's id to its outside chat's id.
   */
  public static readonly outsideChatsPreference: string;
  /**
   * The name of the preference that maps each outside message's handle to its message's id.
   */
  public static readonly outsideMessagesPreference: string;
  public static readonly outsideMessageIdBytes: number;
  /**
   * How many outside message handles are kept; the oldest go first.
   */
  public static readonly outsideMessagesKept: number;
  public static readonly outsideMessageIdField: string;
  public static readonly stateField: string;
  public static readonly outsideIdField: string;
  public static readonly outsideNameField: string;
  public static readonly outsideProviderField: string;
  public static readonly outsideModelField: string;
  public static readonly outsideWorkingState: string;
  public static readonly outsideIdleState: string;
  public static readonly replyField: string;
  public static readonly errorField: string;
  public static readonly outsideReplyNotStarted: string;
  public static readonly outsideReplyFailed: string;
  /**
   * How many chats the outside chat list gives at most, the most recent first.
   */
  public static readonly outsideChatsListed: number;
  /**
   * The error for an outside message that names neither a teammate nor a chat.
   */
  public static readonly outsideTeammateOrChatRequired: string;
  public static readonly outsideSendRevoked: string;
  public static readonly outsideTitleField: string;
  public static readonly outsideProjectField: string;
  public static readonly outsideMainFolderField: string;
  public static readonly outsideExtraFoldersField: string;
  public static readonly outsideTeammateField: string;
  public static readonly outsideTeammatesField: string;
  /**
   * How many random bytes make the id an outside message's tags carry in a transcript, new each time the message is written into one, so
   * its sender can't know the tag that ends it.
   */
  public static readonly outsideTagIdBytes: number;
  public static readonly selectPreference: string;
  public static readonly upsertPreference: string;
  public static readonly deletePreference: string;
  /**
   * The shared MCP servers migration's fixed id, and the table it creates: each server's id, name, JSON and times.
   */
  public static readonly sharedMcpServersMigrationId: string;
  public static readonly sharedMcpServersTable: string;
  public static readonly selectSharedMcpServers: string;
  public static readonly selectSharedMcpServerById: string;
  public static readonly selectSharedMcpServerByName: string;
  public static readonly insertSharedMcpServer: string;
  public static readonly updateSharedMcpServer: string;
  public static readonly deleteSharedMcpServer: string;
  /**
   * The `source` of a reply's note on a shared MCP server left out of its session.
   */
  public static readonly sharedMcpServersSource: string;
  public static readonly sharedMcpServerReservedPrefix: string;
  public static readonly sharedMcpServerNameReserved: string;
  /**
   * The reading positions migration's fixed id, and the table it creates: one reading position per conversation, as JSON.
   */
  public static readonly readingPositionsMigrationId: string;
  public static readonly readingPositionsTable: string;
  /**
   * The chat wakes migration's fixed id, and the table it creates: one wake per row, keyed by id, with its chat, state and JSON.
   */
  public static readonly chatWakesMigrationId: string;
  public static readonly acpAgentsMigrationId: string;
  public static readonly acpAgentsTable: string;
  public static readonly kindColumn: string;
  public static readonly selectAcpAgents: string;
  public static readonly insertAcpAgent: string;
  public static readonly updateAcpAgent: string;
  public static readonly deleteAcpAgent: string;
  /** The API keys migration's fixed id, and the table it creates: one key per row, keyed by id, with its `ApiKey` JSON and its secret's reference. */
  public static readonly apiKeysMigrationId: string;
  /**
   * The removed API key digests migration's fixed id, and the table it creates: per removed key, its vendor, when it was removed and the digest of
   * its whole value that hides it in text written while it was in use, never the value or any piece of it.
   */
  public static readonly removedApiKeyDigestsMigrationId: string;
  /** The reply panel indexes migration's fixed id: `20261210210000_ReplyPanelIndexes`. */
  public static readonly replyPanelIndexesMigrationId: string;
  /** Indexes a chat's messages with a `SubAgent` detail by sequence, so the SubAgents page reads them without scanning the chat. */
  public static readonly createSubAgentRepliesIndex: string;
  /** Indexes a chat's messages that may have written a file by sequence, so `ChatWrittenFolders` reads them without scanning the chat. */
  public static readonly createWrittenRepliesIndex: string;
  /** The plan replies index migration's fixed id: `20261211150000_PlanRepliesIndex`. */
  public static readonly planRepliesIndexMigrationId: string;
  /** Indexes a chat's messages with a `Plan` detail by sequence, so the Plans page reads them without scanning the chat. */
  public static readonly createPlanRepliesIndex: string;
  /** The start of an Organization chat's default title, `Organization · `, followed by its teammate's name. */
  public static readonly organizationChatTitlePrefix: string;
  /** The Organization chat titles migration's fixed id: `20261211020000_OrganizationChatTitles`. */
  public static readonly organizationChatTitlesMigrationId: string;
  /** Titles each Organization chat whose title the person didn't choose after its teammate's current name. */
  public static readonly matchOrganizationChatTitles: string;
  /** Titles the change feed's payloads of those chats the same way. */
  public static readonly matchOrganizationChatTitlesInChanges: string;
  /** The created pull requests migration's fixed id: `20261212090000_CreatedPullRequests`. */
  public static readonly createdPullRequestsMigrationId: string;
  /** The table of the pull requests teammates opened through the GitHub module's tool: one row per chat and page, with its `CreatedPullRequest` JSON. */
  public static readonly createdPullRequestsTable: string;
  /** Keeps a created pull request once per chat and page. A kept one stays as it is, but one a teammate's tool opened replaces one found by its branch. */
  public static readonly insertCreatedPullRequest: string;
  /** Reads every chat's created pull requests, the newest first. */
  public static readonly selectCreatedPullRequests: string;
  /** Forgets a deleted chat's created pull requests. */
  public static readonly deleteCreatedPullRequests: string;
  /** The branch pushes migration's fixed id: `20261215100000_BranchPushes`. */
  public static readonly branchPushesMigrationId: string;
  /** The table of the pushes teammates made: one row per push, teammate and chat. */
  public static readonly branchPushesTable: string;
  /** The table of the teammates' pull requests: one row per teammate and page, with its `TeammatePullRequest` JSON. */
  public static readonly teammatePullRequestsTable: string;
  /** The table that holds the id of the last reply read for earlier pushes, with no row once they are all read. */
  public static readonly earlierPushesTable: string;
  /** The table of the replies whose pushes are still to be recorded: `owedPushes`. */
  public static readonly owedPushesTable: string;
  /** Indexes the pushes by repository and branch, marks the created pull requests found by their branch, adds `pullRequestPushes` with the pushes that gave each pull request, and starts the reading of earlier pushes. */
  public static readonly createBranchPushes: readonly string[];
  /** Keeps a push once, unless its chat or its teammate is gone. */
  public static readonly insertBranchPush: string;
  /** Reads the rows of one push. */
  public static readonly selectSamePushes: string;
  /** Marks the rows of one push that commands of more than one teammate match equally. */
  public static readonly sharePushes: string;
  /** Forgets the rows of one push whose chat has another main folder. */
  public static readonly deleteOtherPushes: string;
  /** Reads the repositories teammates pushed to or have pull requests in, the latest first. */
  public static readonly selectPushedRepositories: string;
  /** Lists the repositories a teammate pushed to, the one with the latest push first. */
  public static readonly selectTeammateRepositories: string;
  /** Reads each push of a repository with its branch, who made it and its commit. */
  public static readonly selectBranchPushers: string;
  /** Reads the pushed branches of a repository. */
  public static readonly selectPushedBranches: string;
  /** Finds a push to a branch that isn't kept as having given the pull request with the given page. */
  public static readonly selectUntiedPush: string;
  /** Keeps that a push gave a pull request, by the pull request's page, until the push is forgotten. */
  public static readonly insertPullRequestPush: string;
  /** Reads a chat's pull requests found on one branch that none of its pushes gives any more. */
  public static readonly selectLostChatPullRequests: string;
  /** Forgets one created pull request of a chat. */
  public static readonly deleteCreatedPullRequest: string;
  /** Forgets a teammate's pull requests found on one branch that none of its pushes gives any more. */
  public static readonly deleteLostTeammatePullRequests: string;
  /** Keeps a teammate's pull request once, unless the teammate is gone. One its tool opened stays its own when it was found by its branch before. */
  public static readonly insertTeammatePullRequest: string;
  /** Reads a teammate's pull requests, the newest first. */
  public static readonly selectTeammatePullRequests: string;
  /** Lets a deleted chat go from the pushes of named teammates. */
  public static readonly releaseChatPushes: string;
  /** Forgets a deleted chat's other pushes. */
  public static readonly deleteChatPushes: string;
  /** Forgets a deleted teammate's pushes. */
  public static readonly deleteTeammatePushes: string;
  /** Forgets a deleted teammate's pull requests. */
  public static readonly deleteTeammatePullRequests: string;
  /** Reads a chat's folder, or its project's, and its extra folders. */
  public static readonly selectChatWorkFolders: string;
  /** Reads where the reading of earlier pushes stands. */
  public static readonly selectEarlierPushes: string;
  /** Reads the next messages by id, with whether each may hold a push. */
  public static readonly selectEarlierReplies: string;
  /** Saves where the reading of earlier pushes stands. */
  public static readonly advanceEarlierPushes: string;
  /** Ends the reading of earlier pushes. */
  public static readonly forgetEarlierPushes: string;
  /** How many messages one step of the reading of earlier pushes takes: 5. */
  public static readonly earlierRepliesStep: number;
  /** How long the reading of pushes waits for the Git module before it looks again: 10 seconds. */
  public static readonly pushRemotesWait: number;
  /** How long the replies whose pushes are still owed wait for the next try: 30 minutes. */
  public static readonly owedPushesWait: number;
  /** How long after its start a reply stays owed only because the push log of a clone can't be read: one day. */
  public static readonly unreadPushLogLimit: number;
  /** Notes that a reply's pushes are still to be recorded. */
  public static readonly owePushes: string;
  /** Notes that a reply's pushes are recorded. */
  public static readonly settlePushes: string;
  /** Reads the replies whose pushes are still to be recorded. */
  public static readonly selectOwedPushes: string;
  /** The most unmatched branches a match names: 20. */
  public static readonly unmatchedBranchLimit: number;
  /** The host column: `host`. */
  public static readonly hostColumn: string;
  /** The branch column: `branch`. */
  public static readonly branchColumn: string;
  /** The column saying a push came from its chat's main folder: `isHome`. */
  public static readonly isHomeColumn: string;
  /** Column: `commitId`. */
  public static readonly commitIdColumn: string;
  /** The column saying commands of more than one teammate match a push equally: `isShared`. */
  public static readonly isSharedColumn: string;
  /** The column saying a pull request was found by its pushed branch: `isMatched`. */
  public static readonly isMatchedColumn: string;
  /** The column of a message another table names: `messageId`. */
  public static readonly messageIdColumn: string;
  /** The column saying a message may hold a push: `mayPush`. */
  public static readonly mayPushColumn: string;
  /** The error codes of a path that isn't there. */
  public static readonly missingPathCodes: readonly string[];
  /** Where a Git folder logs its remote branches. */
  public static readonly remoteLogsPath: string;
  /** Where a Git folder keeps its remote branches. */
  public static readonly remoteRefsPath: string;
  /** The file of a worktree's Git folder naming the shared one: `commondir`. */
  public static readonly gitCommonFolderFileName: string;
  /** Matches the `.git` file of a worktree and captures its Git folder. */
  public static readonly gitLinkPattern: RegExp;
  /** The most bytes read of a small Git file: 16 KB. */
  public static readonly gitMetadataLimit: number;
  /** The usual names of a default branch: `main` and `master`. */
  public static readonly usualBranchNames: readonly string[];
  /** Where a Git folder logs its own HEAD. */
  public static readonly headLogPath: string;
  /** Matches the log of a HEAD that began with a clone. */
  public static readonly clonedLogPattern: RegExp;
  /** Matches the first line of the log of a remote branch that is whole, and captures its time in seconds and its reason. */
  public static readonly firstLogPattern: RegExp;
  /** The reason Git logs for a push: `update by push`. */
  public static readonly pushLogReason: string;
  /** Matches a push in a remote branch's log and captures its commit and its time in seconds. */
  public static readonly pushLogPattern: RegExp;
  /** The quotes of a command. */
  public static readonly quoteMarks: readonly string[];
  /** What a backslash in a command stands before to mean the character itself. */
  public static readonly escapableMarks: readonly string[];
  /** What ends one command of several. */
  public static readonly commandEnds: readonly string[];
  /** What redirects a command. */
  public static readonly redirectMarks: readonly string[];
  /** Matches the number of a redirected stream. */
  public static readonly descriptorPattern: RegExp;
  /** What starts a group of commands: `(`. */
  public static readonly groupStart: string;
  /** What ends a group of commands: `)`. */
  public static readonly groupEnd: string;
  /** What starts a block: `{`. */
  public static readonly blockStart: string;
  /** What ends a block: `}`. */
  public static readonly blockEnd: string;
  /** What starts a comment: `#`. */
  public static readonly commentMark: string;
  /** What a command inside another one stands between: a backtick. */
  public static readonly substitutionMark: string;
  /** What starts a variable: `$`. `CommandText` puts it where only the shell knows the text. */
  public static readonly variableMark: string;
  /** What leaves a command running: `&`. */
  public static readonly backgroundMark: string;
  /** What redirects an input: `<`. */
  public static readonly inputMark: string;
  /** What redirects an output: `>`. */
  public static readonly outputMark: string;
  /** What starts and ends PowerShell's text of several lines, with a quote: `@`. */
  public static readonly hereStringMark: string;
  /** What stands between an option and its value: `=`. */
  public static readonly optionValueMark: string;
  /** The most commands inside one another that are read: 32. */
  public static readonly commandDepthLimit: number;
  /** Matches a character that ends a line. */
  public static readonly lineBreakPattern: RegExp;
  /** Matches a space or a tab. */
  public static readonly spacePattern: RegExp;
  /** Matches a character of the word that ends a shell's here-document. */
  public static readonly heredocWordPattern: RegExp;
  /** Matches the tabs at the start of a line. */
  public static readonly leadingTabsPattern: RegExp;
  /** Matches the end of a program's name on Windows: `.exe`. */
  public static readonly programSuffixPattern: RegExp;
  /** Matches a word that sets a variable for a command. */
  public static readonly assignmentPattern: RegExp;
  /** The words a shell allows before a command. */
  public static readonly commandLeads: readonly string[];
  /** The programs that run the command after them, with the options they may have before it. */
  public static readonly commandLaunchers: readonly CommandLauncher[];
  /** The shells. */
  public static readonly shellPrograms: readonly string[];
  /** The shells that take a command as several words too. */
  public static readonly wordShellPrograms: readonly string[];
  /** The shell command that runs its words: `eval`. */
  public static readonly evaluateCommand: string;
  /** Matches a shell's option before a command, in lower case. */
  public static readonly nestedCommandPattern: RegExp;
  /** Matches a shell's option. */
  public static readonly shellOptionPattern: RegExp;
  /** Matches a shell's option that takes the next word as its value, in lower case. */
  public static readonly shellValueOptionPattern: RegExp;
  /** The commands that enter a folder. */
  public static readonly folderCommands: readonly string[];
  /** Git's name and the options it may have before its command. */
  public static readonly gitLauncher: CommandLauncher;
  /** Git's command that pushes: `push`. */
  public static readonly gitPushCommand: string;
  /** The options with which `git push` pushes no branch. */
  public static readonly gitPushTrialOptions: readonly string[];
  /** Matches the name of the tool that pushes a branch. */
  public static readonly pushToolPattern: RegExp;
  /** Matches the output of a command whose push Git refused or found nothing to push for. */
  public static readonly notPushedPattern: RegExp;
  /** Matches the output of a command that printed nothing, also as Claude Code says it. */
  public static readonly noOutputPattern: RegExp;
  /** The options of `git push` that take the next word as their value. */
  public static readonly pushValueOptions: readonly string[];
  /** Matches a word whose value only the shell knows. */
  public static readonly unknownBranchPattern: RegExp;
  /** Matches what may stand before a pushed branch's name. */
  public static readonly pushedRefPrefixPattern: RegExp;
  /** Matches the line with which Git starts the branches it fetched. */
  public static readonly fetchSourcePattern: RegExp;
  /** Matches the line with which Git starts the branches it pushed. */
  public static readonly pushTargetPattern: RegExp;
  /** Matches a blank. */
  public static readonly blankPattern: RegExp;
  /** Matches a run of blanks. */
  public static readonly blanksPattern: RegExp;
  /** What Git shows before a branch pushed by force or a new one. */
  public static readonly pushMarks: readonly string[];
  /** What Git shows instead of the commits of a new branch, word by word. */
  public static readonly newBranchWords: readonly string[];
  /** Matches the two commits of a pushed branch and captures the new one. */
  public static readonly commitRangePattern: RegExp;
  /** What Git shows between the local branch and the pushed one: `->`. */
  public static readonly pushArrow: string;
  /** What an option starts with: `-`. */
  public static readonly optionMark: string;
  /** What separates the two sides of a pushed reference: `:`. */
  public static readonly referenceSeparator: string;
  /** A backslash. */
  public static readonly backslash: string;
  /** The separator of a branch's parts: `/`. */
  public static readonly pathSeparator: string;
  /** Name of a command step's exit code field: `exitCode`. */
  public static readonly exitCodeField: string;
  /** The tool that runs a command in a terminal: `terminal_run`. */
  public static readonly terminalRunTool: string;
  /** The statuses of a step that hasn't ended. */
  public static readonly runningStepStatuses: readonly string[];
  /** The person flags migration's fixed id: `20261214210000_PersonFlags`. */
  public static readonly personFlagsMigrationId: string;
  /** The table of the open flags for the person: one row per flag, with its `PersonFlag` JSON. */
  public static readonly personFlagsTable: string;
  /** Keeps a flag. */
  public static readonly insertPersonFlag: string;
  /** Reads every open flag, the oldest first. */
  public static readonly selectPersonFlags: string;
  /** Forgets a flag. */
  public static readonly deletePersonFlag: string;
  /** Forgets the flags a removed reply raised. */
  public static readonly deleteMessagePersonFlags: string;
  /** Forgets a deleted chat's flags. */
  public static readonly deleteChatPersonFlags: string;
  /** The listed approvals index migration's fixed id: `20261212100000_ListedApprovalsIndex`. */
  public static readonly listedApprovalsIndexMigrationId: string;
  /** The SQL condition that an approval row is one a chat lists, pending or a question, the condition `IX_approvals_chatId_listed` indexes. */
  public static readonly isListedApproval: string;
  /** The instruction edits migration's fixed id: `20261213090000_InstructionEdits`. */
  public static readonly instructionEditsMigrationId: string;
  /** The table of the person's instruction edits: `instructionEdits`. */
  public static readonly instructionEditsTable: string;
  /** Reads every instruction edit, by key. */
  public static readonly selectInstructionEdits: string;
  /** Saves an instruction edit, replacing the key's earlier one. */
  public static readonly upsertInstructionEdit: string;
  /** Removes an instruction edit. */
  public static readonly deleteInstructionEdit: string;
  /** An instruction edit's key column: `key`. */
  public static readonly keyColumn: string;
  /** Refusal of Keep mine with no key. */
  public static readonly instructionKeepNeedsKey: string;
  /** An instruction edit's base column: `baseText`. */
  public static readonly baseTextColumn: string;
  /** An instruction edit's time column: `editedAt`. */
  public static readonly editedAtColumn: string;
  /** No instruction edits: every instruction's default. */
  public static readonly noInstructionEdits: ReadonlyMap<string, string>;
  /** A `{name}` token in an instruction's text: braces around a name of no braces or line breaks. */
  public static readonly instructionVariablePattern: RegExp;
  /** The scratch folder's variable: `scratch folder`. */
  public static readonly scratchFolderVariable: string;
  /** The extra folders' variable: `folders`. */
  public static readonly foldersVariable: string;
  /** The app's command's variable: `command`. */
  public static readonly commandVariable: string;
  /** The variable of what a stopped reply wrote: `written`. */
  public static readonly writtenVariable: string;
  /** A teammate's name's variable: `teammate`. */
  public static readonly teammateVariable: string;
  /** A chat's title's variable: `chat title`. */
  public static readonly chatTitleVariable: string;
  /** A chat's id's variable: `chat id`. */
  public static readonly chatIdVariable: string;
  /** A chat's opening message's variable: `opening`. */
  public static readonly openingVariable: string;
  /** The teammate's role's variable in the role wrapper: `role`. */
  public static readonly roleVariable: string;
  /** The message's variable in the role wrapper: `message`. */
  public static readonly messageVariable: string;
  /** A Claude background task's variable: `task`. */
  public static readonly taskVariable: string;
  /** A Claude background task's status's variable: `status`. */
  public static readonly statusVariable: string;
  /** A Claude background task's output file's variable: `output file`. */
  public static readonly outputFileVariable: string;
  /** A chat's title and id's variable: `chat`. */
  public static readonly chatVariable: string;
  /** A sub-agent's or command's description's variable: `description`. */
  public static readonly descriptionVariable: string;
  /** A sub-agent's id's variable: `sub-agent`. */
  public static readonly subAgentVariable: string;
  /** A background command's id's variable: `command id`. */
  public static readonly commandIdVariable: string;
  /** How a sub-agent or command ended: `ending`. */
  public static readonly endingVariable: string;
  /** A summary's variable: `summary`. */
  public static readonly summaryVariable: string;
  /** The messages a handover leaves out: `messages`. */
  public static readonly messagesVariable: string;
  /** The bytes a handover cuts from a summary: `bytes`. */
  public static readonly bytesVariable: string;
  /** A teammate's place in an organization: `place`. */
  public static readonly placeVariable: string;
  /** A teammate's manager: `manager`. */
  public static readonly managerVariable: string;
  /** The sentence on a teammate's reports: `reports`. */
  public static readonly reportsVariable: string;
  /** A provider's question, quoted: `question`. */
  public static readonly questionVariable: string;
  /** The person's answer: `answer`. */
  public static readonly answerVariable: string;
  /** The images left out: `images`. */
  public static readonly imagesVariable: string;
  /** The stopped commands, one per line: `commands`. */
  public static readonly commandsVariable: string;
  /** A provider's kind: `provider`. */
  public static readonly providerVariable: string;
  /** An outside session's name for itself: `label`. */
  public static readonly labelVariable: string;
  /** An outside message's own id: `message id`. */
  public static readonly messageIdVariable: string;
  /** A refused tool: `tool`. */
  public static readonly toolVariable: string;
  /** A chat's mode: `mode`. */
  public static readonly modeVariable: string;
  /** A limit: `limit`. */
  public static readonly limitVariable: string;
  /** A refused sub-agent's name: `name`. */
  public static readonly nameVariable: string;
  /** The teammates whose hand-offs ended: `teammates`. */
  public static readonly teammatesVariable: string;
  /** How many: `count`. */
  public static readonly countVariable: string;
  /** The chats whose work was lost, one per line: `chats`. */
  public static readonly chatsVariable: string;
  /** The teammate's open flags, one per line with its id: `flags`. */
  public static readonly flagsVariable: string;
  /** The teammate who manages the way down to a report: `manager to ask`. */
  public static readonly throughVariable: string;
  /** The end of a text, spaces and closing punctuation, that a locked clause goes on from. */
  public static readonly sentenceEndPattern: RegExp;
  /** The instructions a turn with TeamRun's tools gets, in order, after the sub-agents note. */
  public static readonly otherChatsToolsInstructions: readonly InstructionKey[];
  /** The instructions a turn with TeamRun's command line and not its tools gets, in order, after the sub-agents note. */
  public static readonly otherChatsCommandInstructions: readonly InstructionKey[];
  /** The instructions that can't be edited: those that tell a teammate who really sent a message, or what it may not do. */
  public static readonly lockedInstructions: ReadonlySet<InstructionKey>;
  /** Claude's refusal of an MCP tool TeamRun doesn't let it use; a locked instruction. */
  public static readonly claudeOtherMcpToolDenied: string;
  /** The line telling a teammate its reply goes back to the outside session that sent the message; a locked instruction. */
  public static readonly outsideAnswerNote: string;
  /** The marker before a local model's summary of its session; an edit keeps it first, since a later compaction finds the earlier summary by it. */
  public static readonly localSummaryHeading: string;
  /** Pi's refusal of a changing tool in its read-only mode; a locked instruction. */
  public static readonly piReadOnlyDenied: string;
  /** Pi's answer to a tool the person refused; a locked instruction. */
  public static readonly piToolRefused: string;
  /** The most characters of a message a wake quotes when its reply ended before it read it. */
  public static readonly unreadMessageLength: number;
  /** How a wake says that a message started no reply, since no one had usage left to answer it. */
  public static readonly replyNotStartedEnding: string;
  /** Who a wake says stopped a reply when the turn that asked for it has ended: `a teammate`. */
  public static readonly unknownTeammate: string;
  /** What a wake says after the replies that didn't finish while the other replies to the same message still run. */
  public static readonly wakeOthersRun: string;
  /** Why a wake of a sender that didn't ask to be woken settled without waking anyone. */
  public static readonly wakeNotNeeded: string;
  /** The field that marks a stored wake whose sender hears only of a reply that didn't finish. */
  public static readonly quietField: string;
  /** The field of a stored wake that names the teammate it wakes when that isn't the one whose reply it goes back to. */
  public static readonly recipientIdField: string;
  /** How a wake says a reply ended that didn't finish, by its status. */
  public static readonly unfinishedReplyEndings: ReadonlyMap<MessageStatus, string>;
  /**
   * The first words an edit must keep, by instruction: a lost wake's, which the window reads, and a sender's, such as the Organization view's or
   * TeamRun's own.
   */
  public static readonly instructionLockedStarts: ReadonlyMap<InstructionKey, string>;
  /** Each instruction's name on Settings › Instructions. */
  public static readonly instructionNames: Readonly<Record<InstructionKey, string>>;
  /** When each instruction is sent. */
  public static readonly instructionTimes: Readonly<Record<InstructionKey, string>>;
  /** Adds the chat of each approval's message to the approvals table. */
  public static readonly addApprovalChat: string;
  /** Fills each stored approval's chat from its message, leaving it null when the message is gone. */
  public static readonly fillApprovalChats: string;
  /** Indexes the approvals a chat lists, its pending ones and its questions, by chat, so `ApprovalList` reads only that chat's rows. */
  public static readonly createListedApprovalsIndex: string;
  /** The owed removals migration's fixed id: `20261222200000_OwedRemovals`. */
  public static readonly owedRemovalsMigrationId: string;
  /** Creates `owedRemovals`, the files each delete left to remove, by kind and name. */
  public static readonly createOwedRemovals: string;
  /** Records files as owed: `kind`, and the names as a JSON array; one already owed stays as it is. */
  public static readonly oweRemovals: string;
  /** Reads the names a kind still owes, oldest first: `kind`. */
  public static readonly selectOwedRemovals: string;
  /** Forgets owed files that are gone or in use again: `kind`, and the names as a JSON array. */
  public static readonly settleRemovals: string;
  /** Separates the parts of an attachment's name in `owedRemovals`, on every system. */
  public static readonly attachmentNameSeparator: string;
  /** The message of `OutsideDataFolderException`. */
  public static readonly outsideDataFolder: string;
  /** Reads the path of every message's attachments, leaving out a message or an entry it can't read. */
  public static readonly selectAttachmentPaths: string;
  /** Reads the paths the drafts of chats name, with each one's chat: the chats' ids as a JSON array. */
  public static readonly selectDraftPaths: string;
  /** Reads the paths the waiting messages of chats name, with each one's chat and id: the chats' ids as a JSON array. */
  public static readonly selectWaitingPaths: string;
  /** The owed reclaims migration's fixed id: `20261213100000_OwedReclaims`. */
  public static readonly owedReclaimsMigrationId: string;
  /** The table of the reclaim work `DatabaseContext` still owes, one row per kind of work, so a debt survives a restart and a migration's debt commits with the migration. */
  public static readonly owedReclaimsTable: string;
  /** The owed reclaims table's one column, the kind of work owed: `mergeWork`, `vacuumWork`, `indexWork` or `changesWork`. */
  public static readonly workColumn: string;
  /** The work of merging the `messageText` search index, owed after a delete that may have left a deleted message's entries in its segments. */
  public static readonly mergeWork: string;
  /** The work of giving the free pages back and checkpointing the write-ahead log, owed after any delete. */
  public static readonly vacuumWork: string;
  /**
   * The work of making the `messageText` search index again, owed right before a `VACUUM` that may renumber the messages and cleared once
   * `SearchIndexRebuild` went through every row, or at once when the `VACUUM` renumbered nothing.
   */
  public static readonly indexWork: string;
  /** The column of the generation a kind of owed work is at: 1 when first owed, one more each time it's owed again. */
  public static readonly generationColumn: string;
  /**
   * The column of the last rowid `SearchIndexRebuild` has done, on the `indexWork` row, or of the last sequence `MessageChangeCut` has done, on the
   * `changesWork` row; 0 before its first step, and on the other rows.
   */
  public static readonly positionColumn: string;
  /** Reads the kinds of reclaim work owed, each with its generation. */
  public static readonly selectOwedReclaims: string;
  /** Records a kind of reclaim work as owed, at generation 1, or raises its generation when it's owed already. */
  public static readonly oweReclaim: string;
  /** Records `indexWork` as owed, as `oweReclaim` does, from the first rowid again, and reads its generation back as `countColumn`. */
  public static readonly oweIndex: string;
  /** Reads the generation and the position of the owed `indexWork`; no row when it isn't owed. */
  public static readonly selectOwedIndex: string;
  /** Records the last rowid a step of `SearchIndexRebuild` did. */
  public static readonly advanceIndex: string;
  /** Reads the generation of `mergeWork` whose merge has begun as `countColumn`; 0 when none has. */
  public static readonly selectMergeBegun: string;
  /** Records that the merge of the generation now owed has begun, in the position of `mergeWork`. */
  public static readonly recordMergeBegun: string;
  /** Records `mergeWork` as done, only when nothing was owed again since its merge began. */
  public static readonly forgetMerge: string;
  /** Has the next step of an owed `mergeWork` begin a new merge. */
  public static readonly restartMerge: string;
  /** Counts the rows of `mergeWork`: 1 when it is owed, else 0. */
  public static readonly countOwedMerges: string;
  /** Records `mergeWork` and `vacuumWork` as owed in one statement, as `oweReclaim` does for each, so neither is owed without the other. */
  public static readonly oweReclaims: string;
  /** Records a kind of reclaim work as done, only at the generation the reclaim read, so work owed again meanwhile stays owed. */
  public static readonly forgetReclaim: string;
  /** Rewrites the owed `vacuumWork` row unchanged: a write that restarts the write-ahead log once a checkpoint copied it all. */
  public static readonly restartLog: string;
  /** Records `vacuumWork` as owed from a migration, at generation 1, in the migration's own transaction, when the statement before it changed rows. */
  public static readonly oweVacuum: string;
  /** The history indexes migration's fixed id: `20261213120000_HistoryIndexes`. */
  public static readonly historyIndexesMigrationId: string;
  /** Whether a message is a reply still pending, running or awaiting an approval. */
  public static readonly isOpenReply: string;
  /** The statuses of a reply still under way, whose stored values stay in its message until it settles. */
  public static readonly openMessageStatuses: readonly MessageStatus[];
  /** Whether an approval is an approved question whose answer hasn't reached its provider. */
  public static readonly isUnsentAnswer: string;
  /**
   * Creates the indexes that keep a start, a profile, and a chat's delete from reading a whole table: the open replies, the messages with
   * attachments, the replies that may have a sub-agent running, a chat's messages by update time, the replies that report usage by chat and
   * teammate, the pending approvals, the unsent answers, and the wakes by chat.
   */
  public static readonly createHistoryIndexes: readonly string[];
  /** The open reply steps migration's fixed id: `20261214110000_OpenReplySteps`. */
  public static readonly openReplyStepsMigrationId: string;
  /** The open reply steps table's name: `openReplySteps`. */
  public static readonly openReplyStepsTable: string;
  /** The position of the row that holds a reply without its steps, before the first step's 0: -1. */
  public static readonly headerPosition: number;
  /** The rows of `openReplySteps` of the `messages` row a statement is at, as `s`, for a statement to select from. */
  public static readonly stepsOfMessage: string;
  /** Selects the ids of the open replies that have rows in `openReplySteps`. */
  public static readonly selectUnjoinedReplies: string;
  /** Selects the ids of one chat's open replies that have rows in `openReplySteps`, by chat id. */
  public static readonly selectUnjoinedRepliesByChat: string;
  /** Selects a message's id when it has rows in `openReplySteps`, by its id. */
  public static readonly selectUnjoinedReplyById: string;
  /** Selects the ids of the messages that have rows in `openReplySteps`, among a JSON array of ids. */
  public static readonly selectUnjoinedRepliesByIds: string;
  /** Selects the rows of `openReplySteps` of the messages among a JSON array of ids: each row's message id, JSON and position. */
  public static readonly selectOpenReplyStepsByIds: string;
  /** Selects a message's stored JSON, at `headerPosition`, and its rows of `openReplySteps`, each as it is, by its id given twice. */
  public static readonly selectOpenReplyParts: string;
  /** Saves one row of `openReplySteps`, by position, JSON, time and message id; nothing when the message is gone. */
  public static readonly upsertOpenReplyStep: string;
  /**
   * Writes the rows of `openReplySteps` into their message, by its id: the row at `headerPosition` replaces all but the steps, and each other
   * row the step at its position. The same rows give the same message however often they are joined, and a message without rows stays as it is,
   * as does one whose JSON, or a row of it, isn't valid.
   */
  public static readonly joinOpenReplySteps: string;
  /** Joins the rows of every message in `openReplySteps`, as `joinOpenReplySteps` does for one, for a migration that reads or changes the JSON. */
  public static readonly joinAllOpenReplySteps: string;
  /** Deletes a message's rows of `openReplySteps`, by its id. */
  public static readonly deleteOpenReplySteps: string;
  /** Deletes the rows of `openReplySteps` of a chat's messages, by chat id. */
  public static readonly deleteOpenReplyStepsByChat: string;
  /** Deletes the rows of `openReplySteps` of a chat's messages from a sequence on, by chat id and sequence. */
  public static readonly deleteOpenReplyStepsFromSequence: string;
  /** The coalesced changes migration's fixed id: `20261213110000_CoalescedChanges`. */
  public static readonly coalescedChangesMigrationId: string;
  /**
   * Has a delete zero only what it can without writing more pages: deleting gigabytes of superseded change rows with `secure_delete` on wrote
   * every freed page again, as much write-ahead log as it deleted. The pages it frees can keep deleted content, so the migration owes
   * `vacuumWork`, and the reclaim that pays it truncates every free page from the file.
   */
  public static readonly fastSecureDelete: string;
  /** The message change ids migration's fixed id: `20261215190000_MessageChangeIds`. */
  public static readonly messageChangeIdsMigrationId: string;
  /** The work of cutting the copies of messages an earlier version kept in the change feed, owed once by the message change ids migration and cleared by `MessageChangeCut`. */
  public static readonly changesWork: string;
  /** Whether a row of the change feed holds more of a message than its id: an `Insert` or an `Update` an earlier version wrote. */
  public static readonly isMessageCopy: string;
  /** Records `changesWork` as owed when the change feed holds a copy of a message. */
  public static readonly oweMessageChanges: string;
  /** Reads the generation and the position of the owed `changesWork`; no row when it isn't owed. */
  public static readonly selectOwedMessageChanges: string;
  /** Records the last sequence a step of `MessageChangeCut` did. */
  public static readonly advanceMessageChanges: string;
  /** Reads the next sequences of the change feed, each with the bytes of its payload and of its stored message: the sequence to read after and the most rows. */
  public static readonly selectMessageChangeStepRows: string;
  /** Reads each message the change feed holds a copy of between two sequences, the first one excluded, with its stored JSON, null when the message is gone. */
  public static readonly selectCopiedMessages: string;
  /** Cuts the copies between two sequences, the first one excluded, of the messages in a JSON array of ids to the message's id. */
  public static readonly cutMessageChanges: string;
  /** The message contents migration's fixed id: `20261221220000_MessageContents`. */
  public static readonly messageContentsMigrationId: string;
  /** The work of storing older messages' long values once and compressed, owed once by the message contents migration and cleared by `MessageCompaction`. */
  public static readonly compactWork: string;
  /** A stored detail's field that lists its values kept in `messageContents`: each value's path in the detail and the hash of its text. */
  public static readonly storedValuesField: string;
  /** A stored message's field that holds the marks of the `searchedTexts` its whole JSON holds and its short one lost. */
  public static readonly storedMarksField: string;
  /** A stored detail's field that holds its JSON length as it was written, so a page of a reply's steps is sized as before its values moved. */
  public static readonly storedSizeField: string;
  /** A stored detail's field that holds the SHA-256 of its short JSON without this field, which each read compares. */
  public static readonly storedHashField: string;
  /** A stored value's field that holds the SHA-256 of its text, which finds its row in `messageContents`. */
  public static readonly contentField: string;
  /** The field that holds a step whose stored values can't be read, so the step reads as unreadable and not as its short form. */
  public static readonly unreadableField: string;
  /** The field that holds a step whose stored values can't be found or read though its short form is whole, so the step says that data is missing. */
  public static readonly missingField: string;
  /** A stored value's field that holds its path in its detail, as names and indexes. */
  public static readonly pathField: string;
  /** The `messageContents` column that holds the SHA-256 of a value's text. */
  public static readonly hashColumn: string;
  /** The column of a read that holds a stored value's compressed bytes as hexadecimal text. */
  public static readonly dataColumn: string;
  /** The fewest characters a string, or the JSON of a list of strings or of objects, needs to be kept in `messageContents`. */
  public static readonly storedValueLength: number;
  /** The most bytes of JSON a message may have for `MessagePreparer` to prepare it on the calling thread. */
  public static readonly directPreparationLength: number;
  /** The characters of a stored value its message keeps in its place. */
  public static readonly storedHeadLength: number;
  /** The zstd level stored values are compressed at. */
  public static readonly storedCompressionLevel: number;
  /** The fields only a shortened detail has, so one that lost some of them still reads as shortened, and as unreadable without its values. */
  public static readonly storedFields: readonly string[];
  /** Each of `storedFields` as a shortened detail's JSON holds it. */
  public static readonly storedMarkers: readonly string[];
  /** Finds a character other than a space, as SQLite's `trim` does. */
  public static readonly unblankPattern: RegExp;
  /** Finds a message number that a move stored with a fraction, such as `3.0`, and captures it without the fraction. */
  public static readonly movedSequencePattern: RegExp;
  /** Finds the first half of a surrogate pair at a text's end. */
  public static readonly halfPairPattern: RegExp;
  /** Finds each surrogate pair, which SQLite's `length` counts as one character. */
  public static readonly surrogatePairPattern: RegExp;
  /** Every text a SQL statement looks for anywhere in a message's JSON. A message kept short holds a mark for each its whole JSON holds. */
  public static readonly searchedTexts: readonly SearchedText[];
  /** The SQL expression for a message's size in bytes as it was written, before any of its values moved to `messageContents`. */
  public static readonly storedSizeOf: string;
  /** The SQL expression for a step's length in a page of a reply's steps: its length as it was written when its values moved, else its own. */
  public static readonly storedStepSize: string;
  /** Adds the `storedLength` column of `messages`: the bytes of a message's whole JSON when its values are kept apart, and null otherwise. */
  public static readonly addStoredLength: string;
  /** Creates `messageContents`, which holds each long value once, by its hash, compressed. */
  public static readonly createMessageContents: string;
  /** Creates `messageContentUses`, which records each message that uses a stored value. */
  public static readonly createMessageContentUses: string;
  /** Creates the index of `messageContentUses` by content. */
  public static readonly createMessageContentUsesIndex: string;
  /** Creates the trigger that removes a deleted message's uses of stored values. */
  public static readonly createDeletedMessageContentUses: string;
  /** Creates the trigger that removes a stored value no message uses any longer. */
  public static readonly createUnusedMessageContents: string;
  /** Records `compactWork` as owed when the database holds messages. */
  public static readonly oweCompaction: string;
  /** Reads the ids of the stored values whose hashes a JSON array holds. */
  public static readonly selectMessageContentIds: string;
  /** Stores a value by its hash, its length and its compressed bytes as hexadecimal text, unless its hash is stored. */
  public static readonly insertMessageContent: string;
  /** Reads the compressed bytes, as hexadecimal text, of the stored values whose hashes a JSON array holds. */
  public static readonly selectMessageContentData: string;
  /** Records that a message uses each stored value in a JSON array of ids. */
  public static readonly insertMessageContentUses: string;
  /** Marks a message as stored whole after its last save, with the content id 0, which no stored value has, until `MessageShortening` takes it. */
  public static readonly markUnshortened: string;
  /** Reads one settled message marked by `markUnshortened`, except those whose ids a JSON array holds. */
  public static readonly selectUnshortenedMessage: string;
  /** Finds a message that still has the same JSON: `id`, `json`. */
  public static readonly selectSameMessage: string;
  /** The module with `StoredValues`, beside `WorkerMessagePreparer`. */
  public static readonly storedValuesModule: string;
  /** The program of the worker that makes a message's short form: it loads `workerData.module` and answers with what `prepare` returns. */
  public static readonly storedValuesWorkerScript: string;
  /** A prepared message's field with how long the whole message is, in the worker's answer. */
  public static readonly storedLengthField: string;
  /** A prepared message's field with the values it leaves out, in the worker's answer. */
  public static readonly contentsField: string;
  /** Says that a worker thread ended before it answered. */
  public static readonly workerEndedUnanswered: string;
  /** Removes a message's uses of stored values. */
  public static readonly deleteMessageContentUses: string;
  /** Removes a message's uses of the stored values outside a JSON array of ids. */
  public static readonly deleteOtherMessageContentUses: string;
  /** Reads the generation and the position of the owed `compactWork`; no row when it isn't owed. */
  public static readonly selectOwedCompaction: string;
  /** Records the last rowid a step of `MessageCompaction` did. */
  public static readonly advanceCompaction: string;
  /** Reads the next rowids of messages, each with the bytes of its JSON: the rowid to read after and the most rows. */
  public static readonly selectCompactionStepRows: string;
  /** Reads the settled messages between two rowids, the first one excluded, that keep no stored values and no waiting steps. */
  public static readonly selectCompactedMessages: string;
  /** Writes a message's JSON with its long values stored and its whole length, keeping its time of change: `json`, `storedLength`, `id`. */
  public static readonly compactMessage: string;
  /** Turns `secure_delete` back on, as Noldova Desktop and context's connection open the database. */
  public static readonly fullSecureDelete: string;
  /** Deletes every `Update` row of the change feed but each entity's latest, which holds its current state. */
  public static readonly deleteSupersededChangeUpdates: string;
  /**
   * Creates the `changeUpdatesCoalesce` trigger: an `Update` row appended to the change feed deletes the entity's earlier `Update` rows, so the feed
   * keeps one, the entity's latest state, at a sequence after every change a reader has already read.
   */
  public static readonly createChangeUpdatesCoalesce: string;
  /** Selects the ids of a teammate's Organization chats, in every organization, oldest first. */
  public static readonly selectTeammateOrganizationChatIds: string;
  public static readonly apiKeysTable: string;
  public static readonly selectApiKeys: string;
  public static readonly insertApiKey: string;
  public static readonly updateApiKey: string;
  public static readonly deleteApiKey: string;
  public static readonly removedApiKeyDigestsTable: string;
  public static readonly insertRemovedApiKeyDigest: string;
  public static readonly selectRemovedApiKeyDigests: string;
  public static readonly removedAtColumn: string;
  /** The shortest value whose removal keeps a digest; a shorter one keeps none, since its rolling hash or digest could be searched back to it. */
  public static readonly minimumKeptDigestLength: number;
  /** The rolling hash a removed key's digest keeps, the same as the one the Claude adapter's masks search text with. */
  public static readonly keyDigestBase: number;
  public static readonly keyDigestModulus: number;
  public static readonly keyDigestAlgorithm: string;
  public static readonly keyLengthField: string;
  public static readonly keyRollingField: string;
  public static readonly keyDigestField: string;
  public static readonly referenceColumn: string;
  /** Refusal of a key whose saved value another key already refers to. */
  public static readonly apiKeyReferenceTaken: string;
  public static formatApiKeySecretKept(label: string, reason: string): string;
  public static formatApiKeyVendorDropped(vendor: string | null, apiKeyId: string): string;
  public static formatApiKeyVendorGone(label: string): string;
  public static formatApiKeyNotFound(apiKeyId: string): string;
  /** Refusal of an edit to a locked instruction, by its name. */
  public static formatInstructionLocked(name: string): string;
  /** Refusal of an instruction text that drops variables, which it names as `{name}`. */
  public static formatInstructionVariablesMissing(variables: readonly string[]): string;
  /** Refusal of an instruction text that names variables TeamRun doesn't fill in, with the ones it does. */
  public static formatInstructionVariablesUnknown(unknown: readonly string[], variables: readonly string[]): string;
  /** Refusal of an instruction text that drops its locked first words, which it names. */
  public static formatInstructionStartLocked(start: string): string;
  /** Refusal of Keep mine for an instruction with no edit, by its name. */
  public static formatInstructionNotEdited(name: string): string;
  /**
   * An instruction's default text, with its variables as `{name}` tokens; a locked one TeamRun still builds in code, such as a sender line, is made by
   * that code with its variables as tokens.
   */
  public static instructionDefaultOf(key: InstructionKey): string;
  /**
   * An instruction's text: the person's edit in `edits`, or the default, with each `{name}` token of a value in `values` replaced by it in one pass,
   * so a value holding braces is never read as a token; a token with no value stays. A locked instruction is always its default.
   */
  public static formatInstruction(key: InstructionKey, edits: ReadonlyMap<string, string>, values?: ReadonlyMap<string, string>): string;
  /** A variable as its token in an instruction's text: `{name}`. */
  public static formatVariableToken(name: string): string;
  public static formatApiKeysUnsupported(displayName: string): string;
  public static formatApiKeyOfAnotherVendor(displayName: string, vendors: readonly string[], label: string): string;
  public static formatApiKeyUnreadable(label: string, reason: string): string;
  public static formatApiKeyNotReadable(label: string): string;
  /** The log line of a removed key with no saved value or too short a value, so no digest is kept to hide it; names the key, never a value. */
  public static formatApiKeyDigestNotKept(label: string): string;
  /** Why a key whose value the secret store can't give isn't removed; names the key, never the store's error. */
  public static formatApiKeyNotRemoved(label: string): string;
  public static formatApiKeyMissing(label: string): string;
  /**
   * The note a `/compact` reply shows when its provider's row says it can't compact.
   * @param provider The provider kind's display name.
   * @param reason The row's reason.
   * @returns The note.
   */
  public static formatCompactRefused(provider: string, reason: string): string;
  /**
   * Refusal of a rewind that restored the files but couldn't remove the messages, saying the files were restored and why the messages stay.
   * @param reason The error's message.
   * @returns The refusal.
   */
  public static formatRewindNotSavedAfterRestore(reason: string): string;
  public static formatProgramsNotClosed(kind: string, failure: string): string;
  public static formatDescriptorNotRefreshed(kind: string, failure: string): string;
  public static formatAcpAgentNotOpened(kind: string, reason: string): string;
  public static formatAcpAgentAlreadyAdded(id: string): string;
  public static formatAcpAgentNotListed(id: string): string;
  public static formatAcpAgentInUse(name: string): string;
  public static formatAcpAgentRemoving(id: string): string;
  public static formatAcpAgentInstalling(name: string): string;
  public static formatAcpAgentSecretKept(kind: string, reason: string): string;
  public static readonly chatWakesTable: string;
  /** The session reminders migration, its table and its fields, and the times and texts of the reminders a session keeps. */
  public static readonly sessionRemindersTable: string;
  public static readonly insertSessionReminder: string;
  public static readonly updateSessionReminder: string;
  public static readonly selectSessionReminders: string;
  public static readonly selectChatReminders: string;
  public static readonly deleteSessionReminder: string;
  public static readonly deleteMemberReminders: string;
  public static readonly deleteSessionReminders: string;
  public static readonly teammateIdField: string;
  public static readonly sessionIdField: string;
  public static readonly reportedAtField: string;
  public static readonly reminderIdField: string;
  public static readonly setByMessageIdField: string;
  public static readonly scheduleField: string;
  public static readonly repeatsField: string;
  public static readonly restoredField: string;
  public static readonly dueAtField: string;
  public static readonly lifetimeField: string;
  public static readonly missedField: string;
  public static readonly heldField: string;
  public static readonly reminderCheckInterval: number;
  public static readonly reminderLead: number;
  public static readonly reminderEarliness: number;
  public static readonly reminderLateness: number;
  public static readonly reminderLateAfter: number;
  public static readonly reminderRunWait: number;
  public static readonly reminderChatWait: number;
  public static readonly reminderNote: string;
  public static readonly reminderReplyStopped: string;
  public static readonly reminderProviderOff: string;
  /**
   * The waiting messages migration's fixed id, and the table it creates: one waiting message per row, keyed by id, with its chat and JSON.
   */
  public static readonly waitingMessagesMigrationId: string;
  public static readonly waitingMessagesTable: string;
  /** What a waiting message whose send failed for a reason the person can't read says instead. */
  public static readonly waitingMessageNotSent: string;
  /** Says, in the log, that a saved message or approval couldn't be read whole. */
  public static formatStoredMessageUnreadable(id: string, reason: string): string;
  /**
   * The refusal of an edit, a removal or a send now of a message a reply answered for, while that answer can't be stored.
   */
  public static readonly steerNotStored: string;
  /**
   * What a Steer message says from the moment it is handed to a reply until the reply's answer is stored: the person sees it when that
   * answer never came or couldn't be stored, or TeamRun stopped in between.
   */
  public static readonly steerUncertain: string;
  public static formatWaitingMessageSkipped(waitingId: string, reason: string): string;
  /**
   * The run outputs migration's fixed id, and the table it creates: one Run's output per row, keyed by its message, part and block, with
   * its chat.
   */
  public static readonly runOutputsMigrationId: string;
  public static readonly runOutputsTable: string;
  /**
   * The message text migration's fixed id: `20261108000000_MessageText`.
   */
  public static readonly messageTextMigrationId: string;
  /**
   * The account limits migration's fixed id: `20261112000000_AccountLimits`.
   */
  public static readonly accountLimitsMigrationId: string;
  /**
   * The table of the accounts that reached a usage limit: `accountLimits`.
   */
  public static readonly accountLimitsTable: string;
  /**
   * The Sustain attempts migration's fixed id: `20261112010000_SustainAttempts`.
   */
  public static readonly sustainAttemptsMigrationId: string;
  /**
   * The table of the accounts each chain of replies tried for a teammate under Sustain: `sustainAttempts`.
   */
  public static readonly sustainAttemptsTable: string;
  public static readonly handoverSummariesMigrationId: string;
  public static readonly handoverSummariesTable: string;
  /**
   * The handover summary kinds migration's fixed id: `20261112040000_HandoverSummaryKinds`.
   */
  public static readonly handoverSummaryKindsMigrationId: string;
  /**
   * Adds the provider kind that wrote each handover summary, empty for one written before it.
   */
  public static readonly addHandoverSummaryKind: string;
  public static readonly checkpointFoldersMigrationId: string;
  public static readonly addMessageCheckpointFolder: string;
  public static readonly checkpointFolderIdColumn: string;
  /** The departments migration's fixed id: `20261120120000_Departments`. */
  public static readonly departmentsMigrationId: string;
  /** The departments table. */
  public static readonly departmentsTable: string;
  /** The table of which teammate was in which department, until `TeammatePlacementsMigration` moves it to `teammatePlacements`. */
  public static readonly departmentMembersTable: string;
  /** Selects every department's JSON in one organization. */
  public static readonly selectDepartments: string;
  /** Inserts a department into an organization. */
  public static readonly insertDepartment: string;
  /** Updates a department's parent and JSON. */
  public static readonly updateDepartment: string;
  /** Deletes a department. */
  public static readonly deleteDepartment: string;
  /** The teammate placements migration's fixed id: `20261123090000_TeammatePlacements`. */
  public static readonly teammatePlacementsMigrationId: string;
  /** The table of each placed teammate's place in the organization, as its JSON; a teammate has at most one row. */
  public static readonly teammatePlacementsTable: string;
  /** Copies each department membership to a placement under its department, numbered from 0 in the order the rows were added. */
  public static readonly copyDepartmentMembersToPlacements: string;
  /** Drops the `departmentMembers` table. */
  public static readonly dropDepartmentMembers: string;
  /** Rewrites each department's JSON to hold its `parent` node in place of `parentId`. */
  public static readonly moveDepartmentParentsIntoJson: string;
  /** Selects every placement's JSON in one organization. */
  public static readonly selectTeammatePlacements: string;
  /** Inserts a placement into an organization. */
  public static readonly insertTeammatePlacement: string;
  /** Updates a placement's JSON in an organization. */
  public static readonly updateTeammatePlacement: string;
  /** Takes a teammate out of an organization. */
  public static readonly deleteTeammatePlacement: string;
  /** Selects the ids of the organizations a teammate is placed in. */
  public static readonly selectTeammateOrganizations: string;
  /** The `organizationId` column. */
  public static readonly organizationIdColumn: string;
  /** The organizations migration's fixed id: `20261124090000_Organizations`. */
  public static readonly organizationsMigrationId: string;
  /** The organizations table: each organization's id, name, folder and order as its JSON, with an empty tree. */
  public static readonly organizationsTable: string;
  /** The name of the organization the organizations migration makes for a database that already has departments or placements: `My organization`. */
  public static readonly defaultOrganizationName: string;
  /** The node types migration's fixed id: `20261126090000_NodeTypes`. */
  public static readonly nodeTypesMigrationId: string;
  /** The cleared plans migration's fixed id: `20261205090000_ClearedPlans`. */
  public static readonly clearedPlansMigrationId: string;
  /** The placement name order migration's fixed id: `20261205130000_PlacementNameOrder`. */
  public static readonly placementNameOrderMigrationId: string;
  /**
   * Numbers each organization's teammate placements under each parent from 0 by the teammate's name, case ignored for ASCII letters, and gives each change-feed entry
   * of a placement still under that parent its new order, so a list drawn in placement order first shows the name order lists had before.
   */
  public static readonly numberPlacementsByName: readonly string[];
  /** The table of replies whose plans a chat's Plan panel no longer shows: `clearedPlans`. */
  public static readonly clearedPlansTable: string;
  /** The column holding the sequence of a cleared reply's latest top-level plan detail: `planSequence`. */
  public static readonly planSequenceColumn: string;
  /** Stores a reply's plan as cleared, or moves its stored sequence and time to the newer clear. */
  public static readonly upsertClearedPlan: string;
  /** Reads the plan sequence a reply was cleared at. */
  public static readonly selectClearedPlanSequence: string;
  /** Forgets a chat's cleared plans, when the chat is deleted. */
  public static readonly deleteClearedPlans: string;
  /** Lists a chat's provider replies that the Plan panel shows, oldest first, with their details. */
  public static readonly selectPlanReplies: string;
  /** Finds a later reply of the same teammate in the chat with a plan of its own, which replaces an unfinished plan. */
  public static readonly selectLaterPlanReply: string;
  /** Gives each organization, stored and in the change feed, its node types: the Department type when it has departments, else none; and each department that type. */
  public static readonly addDefaultNodeTypes: readonly string[];
  /** The node type colors migration's fixed id: `20261212220000_NodeTypeColors`. */
  public static readonly nodeTypeColorsMigrationId: string;
  /**
   * Gives each node type without a color, stored and in the change feed, a palette color: in type order, the first palette colors no colored type of its organization
   * uses, then the palette over again from its first color.
   */
  public static readonly addNodeTypeColors: readonly string[];
  /** Inserts "My organization", with no folder, first in the list, only when the database already has departments or placements, so a database with neither gets no organization. */
  public static readonly insertDefaultOrganization: string;
  /** Copies the departments aside while the table is made again with its organization. */
  public static readonly copyDepartments: string;
  /** Drops the `departments` table. */
  public static readonly dropDepartments: string;
  /** Puts the copied departments back, each in "My organization". */
  public static readonly restoreDepartments: string;
  /** Drops the departments' copy. */
  public static readonly dropDepartmentsCopy: string;
  /** Copies the placements aside while the table is made again with its organization. */
  public static readonly copyTeammatePlacements: string;
  /** Drops the `teammatePlacements` table. */
  public static readonly dropTeammatePlacements: string;
  /** Puts the copied placements back, each in "My organization". */
  public static readonly restoreTeammatePlacements: string;
  /** Drops the placements' copy. */
  public static readonly dropTeammatePlacementsCopy: string;
  /** Renames the Organization view's layout preference to "My organization"'s. */
  public static readonly moveOrganizationLayout: string;
  /** Selects every organization's JSON. */
  public static readonly selectOrganizations: string;
  /** Selects one organization's JSON. */
  public static readonly selectOrganization: string;
  /** Inserts an organization. */
  public static readonly insertOrganization: string;
  /** Updates an organization's JSON. */
  public static readonly updateOrganization: string;
  /** Deletes an organization. */
  public static readonly deleteOrganization: string;
  /** Deletes an organization's departments. */
  public static readonly deleteOrganizationDepartments: string;
  /** Deletes an organization's placements. */
  public static readonly deleteOrganizationPlacements: string;
  /** The organization messages migration's fixed id: `20261121090000_OrganizationMessages`. */
  public static readonly organizationMessagesMigrationId: string;
  /** The organization messages table. */
  public static readonly organizationMessagesTable: string;
  /** The teammate last replies migration's fixed id: `20261122090000_TeammateLastReplies`. */
  public static readonly teammateLastRepliesMigrationId: string;
  /** Indexes the Completed provider replies by their teammate and end time. */
  public static readonly createTeammateLastReplyIndex: string;
  /** The organization every Organization chat belongs to until there are several. */
  public static readonly defaultOrganizationId: string;
  /** Who a teammate reports to when no leader is above it, in an Organization message's prompt. */
  public static readonly organizationReportsToPerson: string;
  /** A teammate's place when it is in no department, in an Organization message's prompt. */
  public static readonly organizationNoDepartment: string;
  public static readonly selectHandoverSummary: string;
  public static readonly upsertHandoverSummary: string;
  public static readonly deleteHandoverSummaries: string;
  public static readonly deleteHandoverSummariesFromSequence: string;
  public static readonly textColumn: string;
  public static readonly summarySessionsDirectoryName: string;
  public static readonly ownSummaryTimeout: number;
  public static readonly ownCompactionHeadroomShare: number;
  public static readonly ownCompactionReserve: number;
  public static readonly ownCompactionKeptTokens: number;
  public static readonly ownCompactionKeptDivisor: number;
  public static readonly charactersPerToken: number;
  public static readonly ownCompactionUnanswered: string;
  public static readonly ownCompactionNoRoom: string;
  public static readonly ownCompactionWaitLimit: number;
  public static readonly summaryTurnNotDeniable: string;
  public static readonly titleTurnNotDeniable: string;
  /**
   * The Sustain attempt reasons migration's fixed id: `20261112020000_SustainAttemptReasons`.
   */
  public static readonly sustainAttemptReasonsMigrationId: string;
  /**
   * Adds each Sustain attempt's `reason`, `limit` for the rows already saved.
   */
  public static readonly addSustainAttemptReason: string;
  /**
   * The reason of an attempt whose account stopped at a usage limit: `limit`.
   */
  public static readonly sustainAttemptLimit: string;
  /**
   * The reason of an attempt skipped because its window has no room for the handover: `noRoom`.
   */
  public static readonly sustainAttemptNoRoom: string;
  /**
   * Records an account a chain tried for a teammate, with why; a later `limit` replaces an earlier `noRoom` for the same account, and nothing
   * replaces a `limit`.
   */
  public static readonly insertSustainAttempt: string;
  /** Fills `messageText` from the settled messages saved, each under its message's rowid; the last of `createMessageText`. */
  public static readonly indexMessageText: string;
  /**
   * The statements that create the `messageText` FTS5 table with the trigram tokenizer, one row per message keyed by the
   * message's rowid and holding its text details joined by spaces; the triggers that keep it in step when a message is
   * inserted, its JSON is updated or it is deleted; and the statement that fills it from the messages already saved.
   */
  public static readonly createMessageText: readonly string[];
  /**
   * The statements that replace the `messageTextInsert` trigger of `createMessageText` with one that first removes any entry the index holds
   * under the new message's rowid, so saving a message never fails on an entry a `VACUUM` left there while the index waits to be made again.
   */
  public static readonly replaceMessageTextInsert: readonly string[];
  /** The fixed id of the migration that keeps what the lists ask of a message. */
  public static readonly messageFactsMigrationId: string;
  /** The table that keeps what the lists ask of each message, one row per message. */
  public static readonly messageFactsTable: string;
  /**
   * Saves a message's row of `messageFacts`, taking `MessageFacts.values`, and leaves a row that already says the same alone.
   */
  public static readonly saveMessageFacts: string;
  /** Removes a message's text from `messageText`, by the message's id. */
  public static readonly removeMessageText: string;
  /** Removes a message's text from `messageText`, by the message's id, unless it is the given text. */
  public static readonly removeChangedMessageText: string;
  /** Adds a text to `messageText` for a message, by its id, unless the message has one there. */
  public static readonly addMissingMessageText: string;
  /** Selects each saved message's row of `messageFacts` from the indexes that hold the same answers, before `replaceMessageIndexes` drops them. */
  public static readonly selectFactsOfIndexes: string;
  /** Fills `messageFacts` for the messages already saved from the indexes that hold the same answers, reading no stored JSON. */
  public static readonly fillMessageFacts: string;
  /**
   * The statements that drop the indexes of `messages` that search its JSON and index `messageFacts` in their place, drop the triggers that
   * read a message's text from its JSON, and have a trigger remove a deleted message's row of `messageFacts`.
   */
  public static readonly replaceMessageIndexes: readonly string[];
  /**
   * Reads the next rowids after a position that `messages` or `messageText` holds, in order, each with the bytes a step reads for it, so a
   * step also covers entries whose message is gone, after the last message too. It takes the position and the limit for each of the two,
   * and the limit of them all.
   */
  public static readonly selectIndexStepRows: string;
  /** Removes the entries of `messageText` after one rowid, up to another, before `indexMessageTextRange` makes them again. */
  public static readonly clearMessageTextRange: string;
  /** Fills `messageText` as `indexMessageText` does, from the messages after one rowid, up to another. */
  public static readonly indexMessageTextRange: string;
  /** The column of `selectIndexStepRows` with the bytes of a row's JSON and entry. */
  public static readonly bytesColumn: string;
  /** The most rows one step of `SearchIndexRebuild` or `MessageChangeCut` does. */
  public static readonly indexStepRows: number;
  /** The most bytes one step of `SearchIndexRebuild` or `MessageChangeCut` does, unless its one row holds more. */
  public static readonly indexStepBytes: number;
  /** The bytes the first step of a `SearchIndexRebuild` or a `MessageChangeCut` does, at most, before a step's time sizes the next. */
  public static readonly firstIndexStepBytes: number;
  /**
   * Reads how many rowids below the largest one `messages` lacks; a `VACUUM` that renumbers rows packs them, so the count drops
   * unless it kept them.
   */
  public static readonly selectMessageRowidGaps: string;
  /** The message of a search refused while the search index is owed, which says it isn't ready yet and to try again in a few minutes. */
  public static readonly searchNotReady: string;
  /** The log line for a `VACUUM` that renumbered the messages, after which the reclaim makes the search index again. */
  public static readonly messagesRenumbered: string;
  /** The log line for a reclaim that made the search index again. */
  public static readonly messageTextRemade: string;
  /**
   * Selects the messages whose text matches an FTS5 phrase, each with its chat's JSON as `chat`, the last saved first by the index's rowid, so it stops at the limit.
   */
  public static readonly selectMessagesMatching: string;
  /**
   * Counts the messages whose text matches an FTS5 phrase, at most a limit, as `count`.
   */
  public static readonly countMessagesMatching: string;
  /**
   * Selects, among the last saved index rows up to a number, the messages whose text matches a GLOB pattern, each with its chat's
   * JSON as `chat`, the last saved first by the index's rowid, at most a limit; for a text shorter than a trigram, which the index
   * can't match.
   */
  public static readonly selectMessagesContaining: string;
  /**
   * Counts, among the last saved index rows up to a number, the messages whose text matches a GLOB pattern, at most a limit, as
   * `count`.
   */
  public static readonly countMessagesContaining: string;
  /**
   * Counts the last saved index rows, at most a limit, as `count`.
   */
  public static readonly countLatestIndexed: string;
  /**
   * Selects the latest updated chats, at most a limit.
   */
  public static readonly selectLatestChats: string;
  /**
   * Counts every chat, as `count`.
   */
  public static readonly countChats: string;
  /**
   * Selects the chats whose title matches a LIKE pattern, the latest updated first, at most a limit.
   */
  public static readonly selectChatsByTitleLimited: string;
  /**
   * Counts the chats whose title matches a LIKE pattern, as `count`.
   */
  public static readonly countChatsByTitle: string;
  /**
   * Selects the names of a chat's teammates, in the order they joined.
   */
  public static readonly selectTeammateNamesByChat: string;
  /**
   * A trigram's length, 3: the fewest characters the `messageText` index matches; a shorter text is found by reading the
   * index's text.
   */
  public static readonly trigramLength: number;
  /**
   * The most index rows a text shorter than a trigram reads, the last saved: 2,000, so its answer stays in the tens of
   * milliseconds whatever the history's size; past them its result is `capped`.
   */
  public static readonly shortSearchRows: number;
  /**
   * The most matches a message search counts: 1,000; past it the result's total is 1,000 and `capped`.
   */
  public static readonly messageSearchCountCap: number;
  /**
   * The column a message search selects its chat's JSON as: `chat`.
   */
  public static readonly chatColumn: string;
  /**
   * A double quote, which an FTS5 phrase is written in.
   */
  public static readonly quote: string;
  /**
   * How many characters of Run output a chat keeps, 8,000,000, so that its list answers in one frame; a save drops the chat's oldest saved
   * outputs beyond it.
   */
  public static readonly runOutputsKeptCharacters: number;
  public static formatWaitingMessageNotFound(waitingId: string): string;
  public static formatWaitingMessageOtherChat(waitingId: string, chatId: string): string;
  /** The log line for a chat's waiting messages that couldn't be read to show them once one was taken off to send or steer; that one still sends or steers. */
  public static formatWaitingMessagesNotShown(chatId: string, reason: string): string;
  public static formatWaitingMessageNotSent(chatId: string, reason: string): string;
  /** The log line when what goes before an urgent message couldn't be read; its sender is told that it waits, and its hand-over goes on. */
  public static formatUrgentDeliveryNotRead(chatId: string, reason: string): string;
  /** The log line for a chat's background sending that failed; the chat sends again at its next reply's end. */
  public static formatChatSendingStopped(chatId: string, reason: string): string;
  /** The log line when the chat's earlier checkpoint attempt couldn't be read, so a reply's note that no checkpoint was taken shows rather than counting as a repeat. */
  public static formatEarlierCheckpointNotRead(replyId: string, failureKind: string): string;
  /** The log line for a tool call's record that couldn't be stored; the records after it are still stored. */
  public static formatToolCallNotKept(chatId: string, failureKind: string): string;
  /** The log line for a waiting message whose delivery failed after it was kept; the request still answers with it, and it waits. */
  public static formatWaitingMessageNotDelivered(chatId: string, failureKind: string): string;
  /**
   * The log line for a Steer message that couldn't be marked before its hand-over, so it wasn't steered, or whose answer from the reply couldn't
   * be stored, so it stays in the waiting messages until it can; the next waiting message goes on.
   */
  public static formatSteeredMessageNotKept(chatId: string, failureKind: string): string;
  /** The log line for a steer the provider never answered for; the message waits for the person. */
  public static formatSteerUnknown(replyId: string, failureKind: string): string;
  /** The log line for a waiting message's files that couldn't be removed; the message's own change goes on. */
  public static formatWaitingFilesNotRemoved(waitingId: string, reason: string): string;
  /** The log line for a deleted chat's waiting files that couldn't be removed; the delete goes on. */
  public static formatChatWaitingFilesNotRemoved(chatId: string, reason: string): string;
  /**
   * The background tasks migration's fixed id, and the table it creates: one task per row, keyed by id, with its chat and JSON.
   */
  public static readonly backgroundTasksMigrationId: string;
  public static readonly backgroundTasksTable: string;
  /**
   * The reply identity migration's fixed id, and the JSON path it removes from each stored message and its change feed entries: the person's
   * email, plan, organization and sign-in method a reply kept before, which only the provider's row keeps now.
   */
  public static readonly replyIdentityMigrationId: string;
  public static readonly replyIdentityPath: string;
  /**
   * Reading position storage literal; lists every stored position.
   */
  public static readonly selectReadingPositions: string;
  /**
   * Reading position storage literal; inserts or replaces a conversation's position while the conversation exists.
   */
  public static readonly upsertReadingPosition: string;
  /**
   * Reading position storage literal.
   */
  public static readonly deleteReadingPosition: string;
  /**
   * Reading position storage literal.
   */
  public static readonly deleteReadingPositionAt: string;
  /**
   * Reading position storage literal.
   */
  public static readonly deleteReadingPositionFromSequence: string;
  /**
   * The table holding one draft per conversation.
   */
  public static readonly draftsTable: string;
  /**
   * Draft storage literal.
   */
  public static readonly selectDraft: string;
  /**
   * Draft storage literal; inserts or replaces a conversation's draft.
   */
  public static readonly upsertDraft: string;
  /**
   * Draft storage literal.
   */
  public static readonly deleteDraft: string;
  /** Raises the revision of a chat's draft without changing the draft, by chat id and time. */
  public static readonly raiseDraftRevision: string;
  /** The draft writes migration's fixed id: `20261216020000_DraftWrites`. */
  public static readonly draftWritesMigrationId: string;
  /** The draft writes table's name: `draftWrites`. */
  public static readonly draftWritesTable: string;
  /** Selects a window's last applied write of a chat's draft, by chat id and window key. */
  public static readonly selectDraftWrite: string;
  /** Inserts or replaces a window's last applied write of a chat's draft, by chat id, window key and JSON. */
  public static readonly upsertDraftWrite: string;
  /** Deletes the last writes of a chat's draft, by chat id. */
  public static readonly deleteDraftWrites: string;
  /** Deletes the last writes of every window whose key isn't in a JSON array of keys. */
  public static readonly deleteDraftWritesOfOtherWindows: string;
  /**
   * Directory within attachments holding each conversation's draft files, in a folder named by its id.
   */
  public static readonly attachmentDraftFilesDirectoryName: string;
  /**
   * Directory containing durable composer attachments.
   */
  public static readonly attachmentsDirectoryName: string;
  /**
   * Creates a new file without overwriting an existing one.
   */
  public static readonly exclusiveWriteFlag: string;
  /**
   * Parent-directory path segment.
   */
  public static readonly parentDirectory: string;
  /**
   * Attachment count and size diagnostic.
   */
  public static readonly attachmentLimitExceeded: string;
  /**
   * Invalid attachment encoding diagnostic.
   */
  public static readonly attachmentInvalidBase64: string;
  /**
   * Invalid saved-file reference diagnostic.
   */
  public static readonly attachmentOutsideStore: string;
  /**
   * A saved file reached through a link to a network or device path, which is never followed.
   */
  public static readonly attachmentLinkRefused: string;
  /**
   * A file grant Noldova Desktop refuses: unknown, already used, expired or another module's.
   */
  public static readonly attachmentGrantRefused: string;
  /**
   * Bytes an opened file is copied in at a time.
   */
  public static readonly attachmentCopyChunkBytes: number;
  /**
   * Largest base64 input allowed before decoding.
   */
  public static readonly maximumAttachmentEncodedLength: number;
  /**
   * Directory within attachments for transient file preparations.
   */
  public static readonly attachmentDraftsDirectoryName: string;
  /**
   * How many of an id's last characters a log line shows: few enough that the module log's redaction of long opaque values
   * leaves them.
   */
  public static readonly loggedIdLength: number;
  /**
   * How a log line names a reply without a provider.
   */
  public static readonly noLoggedProvider: string;
  /**
   * The failure kind a log line gives a reply whose turn the provider reported as failed.
   */
  public static readonly failedTurnKind: string;
  /**
   * The failure kind a log line gives a reply whose turn the provider failed at a usage limit.
   */
  public static readonly usageLimitTurnKind: string;
  /**
   * The failure kind a log line gives a sign-in check whose status the provider reported as `Error`.
   */
  public static readonly signInCheckErrorKind: string;
  /**
   * The message for a profile search whose folder isn't an absolute path.
   */
  public static readonly profileSearchFolderNotAbsolute: string;
  /**
   * The message for a profile search with no entry names, or a blank one.
   */
  public static readonly profileSearchWithoutEntries: string;
  /**
   * The name of a profile search's `folders` parameter.
   */
  public static readonly foldersParameterName: string;
  /**
   * The name of a profile search's `entries` parameter.
   */
  public static readonly entriesParameterName: string;
  /**
   * The message for a profile search whose skipped folder isn't an absolute path.
   */
  public static readonly profileSearchSkippedNotAbsolute: string;
  /**
   * The name of a profile search's `skipped` parameter.
   */
  public static readonly skippedParameterName: string;
  /**
   * The leading dots a found folder's name loses in its label, unless they are the whole name.
   */
  public static readonly leadingDotsPattern: RegExp;
  /**
   * Joins the sorted kinds of a running search, so a call for the same kinds finds it.
   */
  public static readonly discoveryKeySeparator: string;
  /**
   * A path a reply links to that names a network share, which `ChatEngine.listLinkedFolders` never looks at.
   */
  public static readonly linkedNetworkPathPattern: RegExp;
  /**
   * A control character in a path a reply links to, which `ChatEngine.listLinkedFolders` never looks at.
   */
  public static readonly linkedControlCharacterPattern: RegExp;
  /**
   * Safe extension pattern for generated attachment filenames.
   */
  public static readonly attachmentExtensionPattern: RegExp;
  /**
   * Native image MIME types mapped to file extensions.
   */
  public static readonly attachmentImageExtensions: Readonly<Record<string, string>>;
  /**
   * The exclusive upper sequence bound for an unpositioned reply page.
   */
  public static readonly maximumReplySequence: number;
  /**
   * The native session identifier result column.
   */
  public static readonly nativeSessionIdColumn: string;
  /**
   * Selects the latest compatible native session of the default teammate after its latest reset, none that a reply before the reset used.
   */
  public static readonly selectResumableSession: string;
  /**
   * The column a context window is read into.
   */
  public static readonly windowTokensColumn: string;
  /**
   * Selects the context window the newest reply on a provider's kind and model reported, on any account of that kind.
   */
  public static readonly selectWindowTokens: string;
  /**
   * Projects requested detail kinds in SQLite before transporting or decoding message JSON.
   */
  public static readonly selectMessageDigest: string;
  /**
   * Selects pending approvals across conversations.
   */
  public static readonly selectAllPendingApprovals: string;
  /**
   * Matches a parent-relative path outside a root.
   */
  public static readonly parentPathPattern: RegExp;
  /**
   * The Git directory or worktree marker name.
   */
  public static readonly gitDirectoryName: string;
  /**
   * The data directory's folder that holds the chats' own folders: `chats`.
   */
  public static readonly chatsDirectoryName: string;
  /**
   * The data directory's folder that holds the chats' scratch folders: `scratch`.
   */
  public static readonly scratchDirectoryName: string;
  /**
   * The data directory's folder that holds each teammate's own memory folder: `memory`.
   */
  public static readonly memoryDirectoryName: string;
  /**
   * The memory folder's name for a chat's default teammate, which has no teammate id: `default`.
   */
  public static readonly defaultTeammateMemoryName: string;
  public static readonly gitHeadFileName: string;
  public static readonly gitConfigFileName: string;
  public static readonly gitObjectsDirectoryName: string;
  public static readonly gitBranchesPath: string;
  /**
   * The `HEAD` of a chat folder's Git root, on a `main` branch with no commit.
   */
  public static readonly chatGitHead: string;
  /**
   * The file a chat folder's `HEAD` is written to before it is renamed to `HEAD`, so a write cut short never leaves a broken one:
   * `HEAD.teamrun`.
   */
  public static readonly chatGitHeadDraftFileName: string;
  /**
   * The `config` of a chat folder's Git root.
   */
  public static readonly chatGitConfig: string;
  /**
   * How many times a chat folder's delete is retried while the system holds a file.
   */
  public static readonly removeRetries: number;
  /**
   * The checkpoints module's `Deleted` outcome of a folder's delete.
   */
  public static readonly checkpointsDeleted: string;
  /**
   * Why a forgotten project's checkpoints were kept while they are held up.
   */
  public static readonly checkpointsHeldUpForProject: string;
  /**
   * Why a chat folder was kept while its checkpoints are held up.
   */
  public static readonly checkpointsHeldUp: string;
  /**
   * Name of the event an abort signal sends: `abort`.
   */
  public static readonly abortEvent: string;
  public static readonly answerOptionId: string;
  public static readonly skipOptionId: string;
  public static readonly answerLabel: string;
  public static readonly skipLabel: string;
  /**
   * The options of every `Question` approval: Answer, approved once, and Skip, denied once.
   */
  public static readonly questionOptions: readonly ApprovalOption[];
  public static readonly allowOnceOptionId: string;
  public static readonly denyOptionId: string;
  public static readonly allowOnceLabel: string;
  public static readonly denyLabel: string;
  /**
   * Allow once, approved once.
   */
  public static readonly allowOnceOption: ApprovalOption;
  /**
   * Deny, denied once.
   */
  public static readonly denyOption: ApprovalOption;
  /**
   * The options of a `Permission` approval whose module gives no labels: Allow once and Deny.
   */
  public static readonly permissionOptions: readonly ApprovalOption[];
  /**
   * The id of the option labelled with the module's allow-always label.
   */
  public static readonly allowAlwaysOptionId: string;
  /**
   * The id of the option labelled with the module's take-over label.
   */
  public static readonly takeOverOptionId: string;
  public static readonly allowInChatOptionId: string;
  public static readonly allowInChatLabel: string;
  /**
   * The options of a `Permission` approval whose allowing the base remembers for the chat, which only computer use's screen and
   * per-app requests are: Allow in this chat, approved for the session, and Deny, denied once.
   */
  public static readonly chatPermissionOptions: readonly ApprovalOption[];
  /**
   * The answer each permission option's id gives; Deny, and any id not listed, gives `Denied`.
   */
  public static readonly permissionAnswers: ReadonlyMap<string, PermissionAnswer>;
  /**
   * Parameter name of an approval identifier.
   */
  public static readonly approvalIdParameterName: string;
  /**
   * Parameter name of a remembered grant's id.
   */
  public static readonly idParameterName: string;
  /**
   * Parameter name of a remembered grant's app identity.
   */
  public static readonly appParameterName: string;
  /**
   * Parameter name of a remembered grant's scope.
   */
  public static readonly scopeParameterName: string;
  /**
   * Parameter name of a background task's provider id.
   */
  public static readonly taskIdParameterName: string;
  /**
   * Parameter name of a command's tool use id.
   */
  public static readonly toolUseIdParameterName: string;
  /**
   * Parameter name of a lasting work's key.
   */
  public static readonly keyParameterName: string;
  /**
   * Parameter name of a lasting work's description.
   */
  public static readonly descriptionParameterName: string;
  /**
   * The start of a running background task's `LastingWork.key`, before the task's id.
   */
  public static readonly lastingTaskKey: string;
  /**
   * The start of a running sub-agent's `LastingWork.key`, before the sub-agent's id.
   */
  public static readonly lastingSubAgentKey: string;
  /**
   * The start of a waiting chat wake's `LastingWork.key`, before the wake's id.
   */
  public static readonly lastingWakeKey: string;
  /**
   * The start of the `LastingWork.key` of a wake held until its folder is free.
   */
  public static readonly lastingHeldWakeKey: string;
  /**
   * The teammate a lasting work names when its reply can't be found.
   */
  public static readonly someTeammate: string;
  /**
   * Parameter name of a background task's command line.
   */
  public static readonly commandParameterName: string;
  /**
   * Parameter name of a turn's scratch folder.
   */
  public static readonly scratchDirectoryParameterName: string;
  public static readonly extraDirectoriesParameterName: string;
  /**
   * Parameter name of a turn's own memory folder.
   */
  public static readonly ownFolderParameterName: string;
  /**
   * Parameter name of the profile folders a turn's memory merges from.
   */
  public static readonly profileFoldersParameterName: string;
  /**
   * Parameter name of a background task's status.
   */
  public static readonly statusParameterName: string;
  /**
   * Message for a task end whose status is `Running`.
   */
  public static readonly taskEndRunning: string;
  /**
   * Separator between a reply's id and a provider's task id in the key of a background task.
   */
  public static readonly taskKeySeparator: string;
  /**
   * Milliseconds a background task's output gathers before `BackgroundTaskOutput` publishes it: 100.
   */
  public static readonly backgroundTaskOutputInterval: number;
  /**
   * Milliseconds `BackgroundTaskStop` waits for the provider to report the end after the stop: 10000.
   */
  public static readonly backgroundTaskStopWait: number;
  /**
   * Milliseconds a panel request waits for its window's `PanelAnswered` before it fails and the window is left out: 5000.
   */
  public static readonly panelAnswerWait: number;
  /**
   * Milliseconds a computer-use grants listing waits for all its apps' descriptions together before the rest keep their identities: 1000.
   */
  public static readonly appDescriptionsWait: number;
  /**
   * Milliseconds the computer-use grants service keeps an app's description before a listing asks for it again: 600000.
   */
  public static readonly appDescriptionLifetime: number;
  /**
   * Milliseconds a check of a project's folder waits for its read before it counts the folder unreachable: 3000.
   */
  public static readonly folderCheckDeadline: number;
  /**
   * Paths of one reply that a linked-folder listing checks, the rest counting as not folders: 40, as with
   * an attachment's links.
   */
  public static readonly maximumLinkedFolderPaths: number;
  /**
   * Reads of linked paths that run at once, the others waiting their turn within their deadline: 2. While
   * that many have passed their deadline unanswered, a check of another linked path starts no read.
   */
  public static readonly maximumLinkedFolderChecks: number;
  /**
   * Bytes at the start of a linked file that its card's read takes: 4096.
   */
  public static readonly maximumLinkedFileBytes: number;
  /**
   * Links that a written image's path in a chat's folder may pass through on its way to the file, each one
   * read without following it and kept inside that folder: 40. A path with more, as with links that loop,
   * counts as no file.
   */
  public static readonly maximumLinkHops: number;
  /**
   * Lines at the start of a linked file that its card shows: 6.
   */
  public static readonly maximumLinkedFileLines: number;
  /**
   * A line break in a linked file's head, with or without a carriage return.
   */
  public static readonly linkedFileLineBreakPattern: RegExp;
  /**
   * Joins the lines of a linked file's head.
   */
  public static readonly linkedFileLineBreak: string;
  /**
   * Joins the folders on the way to a linked file.
   */
  public static readonly linkedFileFolderSeparator: string;
  /**
   * Milliseconds a projects listing waits for its folder checks before it answers each folder's last known state: 500.
   */
  public static readonly projectListWait: number;
  /**
   * The longest a used-up provider waits before it checks the clock against its reset again, 60,000 milliseconds, so the state goes within a
   * minute of the reset after the system sleeps or its clock is set.
   */
  public static readonly usedUpCheckInterval: number;
  /**
   * The failure of a panel request that no window answered.
   */
  public static readonly noWindowOpen: string;
  /**
   * The failure of a panel request whose window didn't answer in time.
   */
  public static readonly windowDidNotAnswer: string;
  /**
   * The refusal of a panel request while the person types in the window.
   */
  public static readonly panelRefused: string;
  /**
   * The failure of a panel request the window couldn't carry out.
   */
  public static readonly panelFailed: string;
  /**
   * File name of the database inside a data directory: `teamrun.db`; the data source is named after it.
   */
  public static readonly databaseFileName: string;
  /**
   * The mode a new profile folder gets where the platform has modes: `0o700`, private to the person.
   */
  public static readonly profileDirectoryMode: number;
  /**
   * Id of the migration that creates the initial schema.
   */
  public static readonly initialMigrationId: string;
  /**
   * Title of a conversation created without one.
   */
  public static readonly defaultChatTitle: string;
  /**
   * Name of the projects table.
   */
  public static readonly projectsTable: string;
  /**
   * Name of the chats table.
   */
  public static readonly chatsTable: string;
  /**
   * The chats table's name before the chat names migration, which the earlier migrations still use.
   */
  public static readonly legacyConversationsTable: string;
  /**
   * Name of the messages table.
   */
  public static readonly messagesTable: string;
  /**
   * Name of the approvals table.
   */
  public static readonly approvalsTable: string;
  /**
   * Name of the providers table.
   */
  public static readonly providersTable: string;
  /**
   * The providers table's name before the provider names migration, which the initial and forgotten sessions migrations still use.
   */
  public static readonly legacyProvidersTable: string;
  /**
   * The provider names migration's fixed id, and its statements: the table, its kind column and index, and the change feed's entity, renamed.
   */
  public static readonly providerNamesMigrationId: string;
  public static readonly renameProvidersTable: string;
  public static readonly renameKindColumn: string;
  public static readonly dropLegacyKindIndex: string;
  public static readonly renameProviderEntity: string;
  /**
   * The change feed's table, the statement that creates it as the SQL change feed does, so the migration can rename its entries before the feed's
   * first use, and its payload, entity and entity id columns.
   */
  public static readonly changesTable: string;
  public static readonly createChangesTable: string;
  public static readonly payloadColumn: string;
  public static readonly entityColumn: string;
  public static readonly entityIdColumn: string;
  /**
   * Name of the preferences' name column.
   */
  public static readonly nameColumn: string;
  /**
   * The stored JSON fields the provider names migration renames, each at its known path in its table and its change feed entity's payloads.
   */
  public static readonly renamedProviderFields: readonly RenamedJsonField[];
  /**
   * Name of the column a `COUNT(*)` statement returns.
   */
  public static readonly countColumn: string;
  /**
   * SQLite's type name for an integer column.
   */
  public static readonly integerColumnType: string;
  /**
   * The first bounded step of merging the `messageText` search index: FTS5's `merge` command with a budget of 16 pages, negative so that it
   * puts every segment there is into one merge, which drops the entries of deleted messages. Running it again would begin the merge again with
   * the segments added since, so the steps after it are `mergeMessageTextStep`.
   */
  public static readonly beginMessageTextMerge: string;
  /**
   * One bounded step that goes on with the merge `beginMessageTextMerge` began, also after a restart: the same command with a positive budget,
   * which leaves newer segments out of that merge, so it ends however many messages are added meanwhile.
   */
  public static readonly mergeMessageTextStep: string;
  /**
   * Lets `mergeMessageTextStep` merge as few as two segments, FTS5's `usermerge`, which the index keeps. At its default of four, a few segments
   * added beside a begun merge of fewer than four had FTS5 do nothing, so the merge stopped partway.
   */
  public static readonly allowMergeOfTwo: string;
  /**
   * Reads the structure record of the `messageText` index, as hex: its cookie, then, as variable-length integers, its levels, its segments and
   * its write counter, and for each level how many of its segments a begun merge takes in and how many it has, then three numbers for each of
   * them. The merge ended once no level has any a merge takes in.
   */
  public static readonly selectMessageTextStructure: string;
  /** The column `selectMessageTextStructure` returns. */
  public static readonly structureColumn: string;
  /** The most merge steps one reclaim runs; a reclaim that reaches it stays owed. */
  public static readonly mergeStepLimit: number;
  /**
   * The name of the empty file in the data directory that marked a reclaim as owed before `owedReclaimsTable`: a reclaim that finds it owes
   * both kinds of work, records them in the table and removes the file.
   */
  public static readonly reclaimOwedFileName: string;
  /** Reads the database's count of free pages, which a reclaim gives back to the disk in steps. */
  public static readonly selectFreePages: string;
  /** Reads the database's `auto_vacuum` mode, which must be incremental for a reclaim's vacuum to give pages back. */
  public static readonly selectAutoVacuum: string;
  /** `auto_vacuum`'s incremental mode; a reclaim on a file in another mode keeps `vacuumWork` owed rather than step without effect. */
  public static readonly incrementalAutoVacuum: number;
  /**
   * Checkpoints as much of the write-ahead log as no reader still needs, without waiting for one: a reader holding an old snapshot leaves
   * frames uncheckpointed rather than blocking the runtime for the connection's busy timeout.
   */
  public static readonly passiveCheckpoint: string;
  /** The column a checkpoint sets to 1 when another connection's lock kept it from running. */
  public static readonly checkpointBusyColumn: string;
  /** The column of a checkpoint's frames in the write-ahead log, -1 when it didn't run. */
  public static readonly checkpointLogColumn: string;
  /** The column of a checkpoint's frames it copied into the database; fewer than the log's means a reader kept some. */
  public static readonly checkpointedColumn: string;
  /**
   * Truncates the write-ahead log whenever a write restarts it after a checkpoint emptied it, so no frame keeps a deleted row's bytes: a
   * reclaim's passive checkpoint can't truncate it without waiting for readers, so the reclaim's next write does.
   */
  public static readonly limitJournalSize: string;
  /** The most free pages one step of a reclaim's vacuum gives back, as Noldova Desktop's own reclaim does. */
  public static readonly vacuumStepPages: number;
  /** The free pages a reclaim's first vacuum step gives back, few enough that it holds the runtime briefly however slow a step turns out. */
  public static readonly firstVacuumStepPages: number;
  /** How much more room than the pages in use a `VACUUM` needs for its temporary copy and for its write-ahead log, each. */
  public static readonly vacuumSpaceMargin: number;
  /** The most bytes in use a reclaim rewrites with one `VACUUM`, 0.7 seconds on a macOS arm64 test machine; a larger file is given back in steps. */
  public static readonly vacuumLiveBytesLimit: number;
  /** The bytes that stay free on the data directory's disk while older messages are stored compactly, so the next start can still open the database. */
  public static readonly compactionReserveBytes: number;
  /**
   * Rewrites the whole file at once: a reclaim runs it in place of its steps when more than half the file is free, as after
   * `CoalescedChangesMigration`, where it took 4.1 s, in one hold of the runtime, for the 1 GB left of a 9.2 GB file that the timed steps took 315 s to shrink.
   */
  public static readonly vacuumStatement: string;
  /**
   * Reads, in one statement, what decides a reclaim's `VACUUM`: the pages as `pagesColumn`, the free pages as `freeColumn`, the page size
   * in bytes as `pageSizeColumn`, the rowids below the largest one `messages` lacks as `gapsColumn` and whether a reply is open as `openRepliesColumn`.
   */
  public static readonly selectVacuumInputs: string;
  /** The column of `selectVacuumInputs` with the database's pages, free ones included. */
  public static readonly pagesColumn: string;
  /** The column of `selectVacuumInputs` with the free pages. */
  public static readonly freeColumn: string;
  /** The column of `selectVacuumInputs` with the page size in bytes. */
  public static readonly pageSizeColumn: string;
  /** The column of `selectVacuumInputs` with the rowids below the largest one `messages` lacks. */
  public static readonly gapsColumn: string;
  /** The column of `selectVacuumInputs` that is 1 while a reply is open, when no `VACUUM` may hold the runtime, or 0. */
  public static readonly openRepliesColumn: string;
  /** Ends the connection's transaction inside its turn, so the `VACUUM` that can't run in a transaction runs in that same turn. */
  public static readonly commitStatement: string;
  /** Begins a transaction again after that `VACUUM`, for the connection to commit as it ends its turn. */
  public static readonly beginStatement: string;
  /** Begins a transaction that takes no lock, for the connection to commit or roll back as it ends its turn. */
  public static readonly beginEmptyStatement: string;
  /** Starts a savepoint, and a transaction with it when SQLite has already rolled a failed one back, so `rollbackStatement` always has one to end. */
  public static readonly savepointStatement: string;
  /** Rolls back the transaction of a step that failed, inside its turn. */
  public static readonly rollbackStatement: string;
  /** Lets the connection's commits return before the disk has the log. SQLite refuses it inside a transaction. */
  public static readonly commitWithoutFlush: string;
  /** Makes each commit wait until the disk has the whole log again, as every save of TeamRun's does. SQLite refuses it inside a transaction. */
  public static readonly commitWithFlush: string;
  public static readonly unflushedStepFailed: string;
  /**
   * The time one step of a reclaim may hold the runtime's thread, as `StepPace.next` sizes the next one by it: a vacuum step in pages, at
   * most `vacuumStepPages`, and a step of `SearchIndexRebuild` in bytes, at most `indexStepBytes`. A step that must move live pages down past a long free
   * list took 3.5 s for 1,024 pages on a 9.2 GB file.
   */
  public static readonly reclaimStepMilliseconds: number;
  /**
   * How many times its own time a reclaim rests after each step, as `StepPace.restAsync` does: at 4, the reclaim takes at most a fifth of
   * the runtime's thread, so replies, checkpoints and the window's reads keep their pace while it runs.
   */
  public static readonly reclaimRestFactor: number;
  /**
   * The longest a reclaim rests after one step, in milliseconds: a computer that slept during a step counts the sleep as the step's time, and
   * without a limit the reclaim would rest for several times as long as the sleep.
   */
  public static readonly reclaimRestLimit: number;
  /**
   * Name of the JSON column every record table has; the other columns are named after the model's properties.
   */
  public static readonly jsonColumn: string;
  /** The columns that hold a message's place, which a read takes when its JSON can't give them. */
  public static readonly storedColumns: string;
  /** The column of a row's creation time. */
  public static readonly createdAtColumn: string;
  /**
   * SQLite's type name for a text column, which also holds JSON documents and ISO 8601 timestamps.
   */
  public static readonly textColumnType: string;
  /**
   * Name of the messages' sequence column, as a statement returns it.
   */
  public static readonly sequenceColumn: string;
  /**
   * Name of the last-writer-wins timestamp column every record table has.
   */
  public static readonly updatedAtColumn: string;
  /**
   * Deletes a project: `id`.
   */
  public static readonly deleteProject: string;
  /**
   * Inserts a project: `id`, `rootPath`, `json`, `createdAt`, `updatedAt`.
   */
  public static readonly insertProject: string;
  /**
   * Selects a project's JSON: `id`.
   */
  public static readonly selectProjectById: string;
  /**
   * Selects a project's JSON: `rootPath`.
   */
  public static readonly selectProjectByRootPath: string;
  /**
   * Selects every project's JSON, oldest first.
   */
  public static readonly selectProjects: string;
  /**
   * Deletes a conversation: `id`.
   */
  public static readonly deleteChat: string;
  /**
   * Inserts a conversation: `id`, `projectId`, `json`, `createdAt`, `updatedAt`.
   */
  public static readonly insertChat: string;
  /**
   * Selects a conversation's JSON: `id`.
   */
  public static readonly selectChatById: string;
  /**
   * Selects the JSON of a teammate's first Organization chat in an organization: `organizationId`, `teammateId`.
   */
  public static readonly selectOrganizationChat: string;
  /**
   * Selects a project's conversations' JSON, oldest first: `projectId`.
   */
  public static readonly selectChatsByProject: string;
  /**
   * Selects the JSON of every conversation that holds a message, the one with the latest message first: the limit.
   */
  public static readonly selectRecentChats: string;
  public static readonly selectProviderlessChats: string;
  /**
   * Replaces a conversation's JSON: `json`, `updatedAt`, `id`.
   */
  public static readonly updateChat: string;
  /**
   * Selects the JSON of the chats placed in an organization, oldest first: `organizationId`.
   */
  public static readonly selectPlacedChats: string;
  /**
   * Selects the conversations whose title matches a LIKE pattern, the latest first.
   */
  public static readonly selectChatsByTitle: string;
  /**
   * Selects each chat that may hold a quoted phrase as `chatIdColumn`, the chats updated last first, with the rowids of its messages that
   * match the phrase in the `messageText` index and of its open replies, which that index leaves out, as the JSON array `foundRowsColumn`.
   */
  public static readonly selectChatsMatching: string;
  /**
   * Selects as `selectChatsMatching` does for a text shorter than `trigramLength`, by a GLOB pattern over the index's whole text.
   */
  public static readonly selectChatsContaining: string;
  /**
   * The column of `selectChatsMatching` and `selectChatsContaining` that holds a chat's found rowids: `foundRows`.
   */
  public static readonly foundRowsColumn: string;
  /**
   * Selects the message updated last in a chat, among the found rowids, that has a `Text` detail matching a GLOB pattern on its own: the
   * chat's id, the rowids as a JSON array, and the pattern.
   */
  public static readonly selectLatestHolding: string;
  /**
   * The characters a LIKE pattern escapes: the backslash, the percent sign, the underscore.
   */
  public static readonly likeEscapePattern: RegExp;
  /**
   * The LIKE escape character: a backslash.
   */
  public static readonly likeEscapePrefix: string;
  /**
   * The LIKE wildcard: a percent sign.
   */
  public static readonly likeWildcard: string;
  /**
   * The GLOB wildcard: an asterisk.
   */
  public static readonly globWildcard: string;
  /**
   * The characters a GLOB pattern puts in brackets to match as written: the asterisk, the question mark, the opening bracket.
   */
  public static readonly globSpecials: string;
  /**
   * Matches the characters with a meaning of their own in a regular expression's character class: `\`, `]`, `^` and `-`.
   */
  public static readonly classSpecialsPattern: RegExp;
  /**
   * Replaces what `classSpecialsPattern` matched with itself after a backslash.
   */
  public static readonly classSpecialEscaped: string;
  /**
   * The last code point the fold table reads: the end of the Supplementary Multilingual Plane, past which no character has a case.
   */
  public static readonly lastFoldedCodePoint: number;
  /**
   * Runs of whitespace, collapsed in snippets.
   */
  public static readonly whitespacePattern: RegExp;
  /**
   * A single space.
   */
  public static readonly space: string;
  /**
   * How many characters a snippet shows before the match: 40.
   */
  public static readonly snippetLead: number;
  /**
   * How long a snippet is at most: 120 characters.
   */
  public static readonly snippetLength: number;
  /**
   * Deletes a conversation's messages: `chatId`.
   */
  public static readonly deleteMessagesByChat: string;
  /**
   * Inserts a message: `id`, `chatId`, `sequence`, `status`, `json`, `createdAt`, `updatedAt`.
   */
  public static readonly insertMessage: string;
  /**
   * Selects the last sequence of a conversation, when it has messages: `chatId`.
   */
  public static readonly selectLastSequenceByChat: string;
  /** Selects messages' ids and JSON, by a JSON array of ids. */
  public static readonly selectMessagesByIds: string;
  /** What the log calls a saved message or approval whose id can't be read. */
  public static readonly storedWithoutId: string;
  /** What a saved step TeamRun can't read says instead. */
  public static readonly storedStepUnreadable: string;
  /** What a saved step says instead when a value it was stored without can't be found or read. */
  public static readonly storedStepIncomplete: string;
  /** What stands in the place of a message that is on a damaged part of the database. */
  public static readonly storedMessageDamaged: string;
  /** What a saved message TeamRun can't read says instead. */
  public static readonly storedMessageUnreadable: string;
  /**
   * Selects a message's JSON: `id`.
   */
  public static readonly selectMessageById: string;
  /**
   * Selects when a message was last written: `id`.
   */
  public static readonly selectMessageUpdatedAt: string;
  /**
   * Selects part of a value in a message's detail, as `text`, and the value's `length`: the first character, the count, the value's path,
   * the detail's sequence path, `id` and the sequence.
   */
  public static readonly selectMessageContent: string;
  /**
   * Selects the array or object at a path in a message's detail, as `text`: the value's path twice, the detail's sequence path, `id` and the sequence.
   */
  public static readonly selectMessageCut: string;
  /** Reads a message's detail by its sequence when it keeps stored values: the detail's path, its sequence's path, the message's id and the sequence. */
  public static readonly selectStoredDetail: string;
  /**
   * Selects a conversation's messages' JSON after a sequence, in sequence order: `chatId`, `sequence`.
   */
  public static readonly selectMessagesByChat: string;
  /**
   * Selects one row when a conversation has an ended reply that ran a command: `chatId`.
   */
  public static readonly selectCommandReply: string;
  /** How many codes SQLite's primary result codes take: an extended code's rest by it is its primary code. */
  public static readonly sqlitePrimaryCodes: number;
  /** SQLite's primary result codes for a damaged database: `SQLITE_CORRUPT` and `SQLITE_NOTADB`. */
  public static readonly sqliteDamageCodes: readonly number[];
  /** Matches an id that starts with the time it was made, in hexadecimal milliseconds in two parts. */
  public static readonly timedIdPattern: RegExp;
  /** Selects one message of a chat: `chatId`, `sequence`. */
  public static readonly selectMessageBySequence: string;
  /** Selects the sequences of a chat's messages before one, newest first, from an index alone: `chatId`, `sequence`, the limit. */
  public static readonly selectMessagePlacesBefore: string;
  /** Selects the sequences of a chat's messages after one, oldest first, from an index alone: `chatId`, `sequence`, the limit. */
  public static readonly selectMessagePlacesAfter: string;
  /** Selects the ids and sequences of a chat's messages without the messages table: `chatId`. */
  public static readonly selectMessageFactIds: string;
  /** Selects the ids of a chat's messages in sequence order, for its delete, which reads nothing else of them: `chatId`. */
  public static readonly selectMessageIdsByChat: string;
  /**
   * Selects a conversation's messages' JSON after a sequence, in sequence order, with their details left out in SQLite:
   * `chatId`, `sequence`.
   */
  public static readonly selectMessageOutlinesByChat: string;
  /**
   * Selects the JSON of a conversation's pending, running, or awaiting reply: `chatId`.
   */
  /**
   * Deletes a conversation's messages from a sequence on: `chatId`, `sequence`.
   */
  public static readonly deleteMessagesFromSequence: string;
  /**
   * Selects the approvals of a conversation's messages from a sequence on: `chatId`, `sequence`.
   */
  public static readonly selectApprovalsFromSequence: string;
  /**
   * Deletes the approvals of a conversation's messages from a sequence on: `chatId`, `sequence`.
   */
  public static readonly deleteApprovalsFromSequence: string;
  /** Selects the approved questions whose answer hasn't reached its provider, by id. */
  public static readonly selectUnsentAnswers: string;
  /** Selects each teammate's latest reply that reports usage in each chat, while that reply is in the teammate's current session there. */
  public static readonly selectTeammateUsage: string;
  /** Inserts a wake: its id, chat, state, JSON and the time it changed. */
  public static readonly insertChatWake: string;
  /** Saves a background task over any earlier row: its id, chat, JSON without the output, and the output. */
  public static readonly saveBackgroundTask: string;
  /** Deletes a chat's wakes. Its one parameter is the chat's id. */
  public static readonly deleteChatWakes: string;
  /**
   * Selects every reply still pending, running, or awaiting an approval, oldest first.
   */
  public static readonly selectOpenReplies: string;
  /** The characters JavaScript's trim removes, which the last-reply query trims, so a reply of only line breaks has no text. */
  public static readonly textBlanks: string;
  /**
   * Each teammate's latest completed reply with text, its text from `messageText`: for each teammate it walks the last-reply index down from the last
   * ended, so it reads no other message; it compares `+tm.id`, without the column's text affinity, which would keep SQLite off the expression index.
   * Its one parameter is `textBlanks`.
   */
  public static readonly selectTeammateLastReplies: string;
  /** The same as `selectTeammateLastReplies` with each text from the reply's JSON, for while `messageText` is owed. */
  public static readonly selectTeammateLastRepliesUnindexed: string;
  /**
   * The working folder of each chat a teammate answered in, one row for each of its completed replies, the latest ended first: it walks the
   * last-reply index for the teammate, so it reads no other message and sorts nothing. Its one parameter is the teammate's id.
   */
  public static readonly selectTeammateChatFolders: string;
  /**
   * A teammate's completed replies whose JSON names a Markdown or text file, with each one's end and working folder, the latest ended first: it walks
   * the last-reply index for the teammate, so it reads no other message and sorts nothing. Its one parameter is the teammate's id.
   */
  public static readonly selectTeammateDocumentReplies: string;
  /**
   * A chat's messages whose JSON names a changed file, with each one's chat and working folder, in sequence order: it walks the chat's
   * sequence index, so it reads no other chat's message and sorts nothing. Each row's JSON holds only the message's `details` that can name
   * a file, its file changes and the tool calls with a file or notebook path. Its one parameter is the chat's id.
   */
  public static readonly selectChatWrittenReplies: string;
  /**
   * One message of a chat, by its id, with its chat and working folder, and as JSON only the `details` that can name a file; its parameters
   * are the chat's id and the message's id. A message of another chat gives no row.
   */
  public static readonly selectChatWrittenReply: string;
  /**
   * Selects every message with a sub-agent still running, oldest first; the text search only narrows the rows the details are read from.
   */
  public static readonly selectRepliesWithRunningSubAgents: string;
  /** Ends the replies still open by their status alone, with their JSON left as it is. */
  public static readonly endUnreadReplies: string;
  public static readonly selectOpenReplyByChat: string;
  /**
   * Selects a teammate's last reply in a chat before a sequence; the teammate id binds with `IS`, so `null` finds the default teammate's.
   */
  public static readonly selectLastReply: string;
  /** Whether an open reply's JSON can be read: `1` or `0`. */
  public static readonly readableColumn: string;
  /** Whether a message row's JSON is an object whose `teammateId` and `teammateName` are both absent or `null`, or both non-blank text, so its member can be told: `1` or `0`. */
  public static readonly readableMember: string;
  /** Whether a message row's JSON is an object whose `provenance` and its `providerId` are absent, `null` or of their own kind, so its provider can be told: `1` or `0`. */
  public static readonly readableProvider: string;
  public static readonly selectOpenReplyByMember: string;
  /**
   * Replaces a message's status and JSON: `status`, `json`, `updatedAt`, `storedLength`, `id`.
   */
  public static readonly updateMessage: string;
  /**
   * Deletes the approvals of a conversation's messages: `chatId`.
   */
  public static readonly deleteApprovalsByChat: string;
  /**
   * Inserts an approval with its message's chat: `id`, `messageId`, `messageId` again for the chat, `status`, `json`, `createdAt`, `updatedAt`.
   */
  public static readonly insertApproval: string;
  /**
   * Selects an approval's JSON: `id`.
   */
  public static readonly selectApprovalById: string;
  /**
   * Selects the JSON of every approval of a conversation's messages: `chatId`.
   */
  public static readonly selectApprovalsByChat: string;
  /**
   * Selects the JSON of a chat's pending approvals and questions stored after an approval, in stored order: `chatId`, the approval id or an empty string.
   */
  public static readonly selectListedApprovalsByChat: string;
  /**
   * Selects the JSON of a reply's approvals of any status in a chat, stored after an approval,
   * in stored order: `messageId`, `chatId`, the approval id or an empty string.
   */
  public static readonly selectApprovalsByReply: string;
  /**
   * Selects the JSON of a message's pending approvals: `messageId`.
   */
  public static readonly selectPendingApprovalsByMessage: string;
  /**
   * Replaces an approval's status and JSON: `status`, `json`, `updatedAt`, `id`.
   */
  public static readonly updateApproval: string;
  /**
   * Deletes a provider: `id`.
   */
  public static readonly deleteProvider: string;
  /**
   * Inserts a provider: `id`, `kind`, `json`, `createdAt`, `updatedAt`.
   */
  public static readonly insertProvider: string;
  /**
   * Selects a provider's JSON: `id`.
   */
  public static readonly selectProviderById: string;
  /**
   * Selects every provider's JSON, oldest first.
   */
  public static readonly selectProviders: string;
  /**
   * Replaces a provider's JSON: `json`, `updatedAt`, `id`.
   */
  public static readonly updateProvider: string;
  /**
   * Parameter name of the adapter in `ProviderKindRegistry.register`.
   */
  public static readonly adapterParameterName: string;
  public static readonly questionsParameterName: string;
  /**
   * Parameter name of the data directory in `DatabaseContext.open`.
   */
  public static readonly dataDirectoryParameterName: string;
  /**
   * Parameter name of the error in `TurnResult`.
   */
  public static readonly errorParameterName: string;
  /**
   * Parameter name of the action in `TurnResult`.
   */
  public static readonly actionParameterName: string;
  /**
   * Parameter name of the usage limit in `TurnResult`.
   */
  public static readonly limitParameterName: string;
  /**
   * Parameter name of the error code in `TurnResult`.
   */
  public static readonly codeParameterName: string;
  /**
   * Parameter name of the reset time in `UsageLimit`.
   */
  public static readonly resetsAtParameterName: string;
  /**
   * Parameter name of the message id in `ActiveRun`.
   */
  public static readonly messageIdParameterName: string;
  /**
   * Parameter name of the native kind in `ApprovalAsk`.
   */
  public static readonly nativeKindParameterName: string;
  /**
   * Parameter name of the native session id in `TurnStart` and `TurnResult`.
   */
  public static readonly nativeSessionIdParameterName: string;
  /**
   * Parameter name of the options in `ApprovalAsk`.
   */
  public static readonly optionsParameterName: string;
  /**
   * Parameter name of the prompt in `TurnRequest`.
   */
  public static readonly promptParameterName: string;
  /**
   * Parameter name of the provider item id in `TurnDetail`.
   */
  public static readonly providerItemIdParameterName: string;
  /**
   * Parameter name of the parent's item id in `TurnDetail`.
   */
  public static readonly parentItemIdParameterName: string;
  /**
   * Parameter name of the provider request id in `ApprovalAsk`.
   */
  public static readonly providerRequestIdParameterName: string;
  /**
   * Parameter name of the resumed flag in `TurnStart`.
   */
  public static readonly resumedNativeSessionParameterName: string;
  /**
   * Parameter name of the session to resume in `TurnRequest`.
   */
  public static readonly resumeNativeSessionIdParameterName: string;
  /**
   * Parameter name of the turn to resume at in `TurnRequest`.
   */
  public static readonly resumeAtParameterName: string;
  /**
   * Parameter name of the summary in `ApprovalAsk`.
   */
  public static readonly summaryParameterName: string;
  /**
   * Parameter name of the title in `PermissionAsk`.
   */
  public static readonly titleParameterName: string;
  /**
   * Parameter name of the allow-always label in `PermissionAsk`.
   */
  public static readonly allowAlwaysLabelParameterName: string;
  /**
   * Parameter name of the take-over label in `PermissionAsk`.
   */
  public static readonly takeOverLabelParameterName: string;
  /**
   * Parameter name of the working directory in `TurnRequest`.
   */
  public static readonly workingDirectoryParameterName: string;
  /**
   * Message of the invariant that a failed turn carries its error and no other turn does.
   */
  public static readonly failureErrorMismatch: string;
  /**
   * Message of the invariant that only a failed turn offers an action.
   */
  public static readonly failureActionMismatch: string;
  /**
   * Message of the invariant that only a failed turn reaches a usage limit.
   */
  public static readonly failureLimitMismatch: string;
  /**
   * Message of the invariant that only a failed turn has an error code.
   */
  public static readonly failureCodeMismatch: string;
  /**
   * Message of the invariant that a usage limit's reset time is a date and time.
   */
  public static readonly usageLimitResetUnreadable: string;
  /**
   * The note appended to a reply an earlier runtime left open.
   */
  public static readonly replyInterruptedByStop: string;
  /**
   * The message an approved plan sends to the reply's responder.
   */
  public static readonly planApprovedPrompt: string;
  public static readonly listSeparator: string;
  /** A backslash, which a path the checkpoints module restores never holds. */
  public static readonly windowsPathSeparator: string;
  /** The separator between a kind and its provider's label in a default teammate's sender name: ` · `. */
  public static readonly providerSenderSeparator: string;
  public static readonly lineSeparator: string;
  /**
   * The message that asks a resumed session to compact its context: `/compact`.
   */
  public static readonly compactCommand: string;
  /**
   * What a message that is only a `/` command starts with: `/`, then a name with no space or `/`, then a space or the end.
   */
  public static readonly slashCommandPattern: RegExp;
  /**
   * The note a `/compact` reply shows when there's no session to compact.
   */
  public static readonly nothingToCompact: string;
  public static readonly completedStatus: string;
  /**
   * The `source` of the details read from the working tree rather than reported by the provider: the file-change report,
   * the notes that its evidence is incomplete, that the folder wasn't compared, and that commands ran outside the folder.
   */
  public static readonly workingTreeSource: string;
  /**
   * The payload field of a command step's working folder.
   */
  public static readonly cwdField: string;
  /**
   * The payload field of the folders outside the chat's folder that a reply's commands ran in.
   */
  public static readonly foldersField: string;
  /**
   * The longest list of outside folders, joined, that the note names; past it, the note names the chat's folder.
   */
  public static readonly maximumNamedFoldersLength: number;
  /**
   * The `source` of the note that a chain of teammate hand-offs stopped at the limit, which the window shows as a line under the reply.
   */
  public static readonly handOffSource: string;
  /**
   * The `source` of the note Sustain adds to a reply it moved to another account.
   */
  public static readonly sustainSource: string;
  /**
   * Why a move note says Sustain left an account: "reached its usage limit".
   */
  public static readonly sustainLimitReached: string;
  /**
   * Why a move note says Sustain left an account that is turned off: "is turned off".
   */
  public static readonly sustainTurnedOff: string;
  /**
   * Why a move note says Sustain left an account that is signed out: "is signed out".
   */
  public static readonly sustainSignedOut: string;
  /**
   * Why a move note says Sustain left an account whose provider kind TeamRun doesn't have: "is of a kind TeamRun doesn't have".
   */
  public static readonly sustainKindMissing: string;
  /**
   * The payload field that marks a reply's error as stopped at a usage limit, so the window shows its one stopped line; an earlier reply's Sustain
   * note with no entry left carries it too.
   */
  public static readonly sustainStoppedField: string;
  /**
   * The payload field of a Sustain note whose move started a new session with a handover: the new session's first prompt as it was sent.
   */
  public static readonly sustainHandoverField: string;
  /**
   * The payload field of a Sustain note with a handover: what the handover carried, one line each, as the note's fold lists them.
   */
  public static readonly sustainCarriedField: string;
  /**
   * The payload field of a Sustain note whose handover left messages out: the line saying the new session reads them with `list-messages`.
   */
  public static readonly sustainReadsField: string;
  /**
   * The `source` of the note at the top of a reply the provider started on its own, which marks what started it; with `taskId` when a task's end did.
   */
  public static readonly wakeSource: string;
  /**
   * The `source` of the note that tells a reply waits on the person's answer while later replies in its chat go ahead.
   */
  public static readonly wentAheadSource: string;
  /**
   * The `source` of the note that tells a command of the reply moved to the background, and who moved it.
   */
  public static readonly commandMovedSource: string;
  /** The `source` of the note that says why TeamRun ended a background task. */
  public static readonly taskEndedSource: string;
  /**
   * The note's text on a reply that waits on the person's answer while later replies in its chat go ahead.
   */
  public static readonly wentAheadNote: string;
  /**
   * The note in a manager's organization chat that the manager's report waits on the person's answer in another chat.
   */
  public static formatWaitingOnPerson(name: string, title: string, chatId: string): string;
  /**
   * The log line when telling that a chat's reply waits on the person's answer failed.
   */
  public static formatWaitingNotTold(chatId: string, kind: string): string;
  /**
   * The payload field, `true`, that marks a wake note as a provider's compaction of an idle chat.
   */
  public static readonly idleCompactionField: string;
  /**
   * The payload field, `true`, that marks a provider's note that it compacted the session's context, which a Sustain handover's summary follows.
   */
  public static readonly compactionField: string;
  /** The payload field of an own-compaction note that holds when its summary was asked, so a reply that ended after that isn't lost. */
  public static readonly summaryAskedAtField: string;
  /**
   * The note on a background wake that a provider stopped before it ran, because its live session reaches servers or an account the wake's chat no
   * longer allows: the chat turned read-only, its provider, API key, profile or server address changed, or a shared server it launched with is no
   * longer given to it as it launched, because it was taken away, signed out, lost a value it needs or was edited. The session is closed, so the next
   * message launches anew.
   */
  public static readonly wakeExceedsLaunch: string;
  /**
   * The note on a background wake that a provider stopped before it ran because reading what the wake may reach failed, so the provider couldn't
   * tell whether its live session reaches more. The session is closed, so the next message launches anew.
   */
  public static readonly wakeReachUnread: string;
  /**
   * The note at the top of the reply that compacts an idle chat before its prompt cache expires.
   */
  public static readonly idleCompactionNote: string;
  public static readonly addKind: string;
  public static readonly updateKind: string;
  public static readonly deleteKind: string;
  public static readonly transcriptUserPrefix: string;
  public static readonly transcriptAssistantPrefix: string;
  public static readonly transcriptSeparator: string;
  /**
   * What a turn answering a message whose send asked for a wake, `teamrun_send_message` with `wake_when_done` or any `teamrun_message_report`, reads after
   * the message: the sender gets its reply by itself when its turn ends, so it only replies.
   */
  public static readonly awaitedReplyNote: string;
  /**
   * Characters of transcript fed to a fresh provider session; the earlier part is dropped beyond it.
   */
  public static readonly maximumTranscriptLength: number;
  /**
   * Parameter name reported for a blank native turn id: `nativeTurnId`.
   */
  public static readonly nativeTurnIdParameterName: string;
  /**
   * Parameter name reported for a blank last turn id: `lastTurnId`.
   */
  public static readonly lastTurnIdParameterName: string;
  public static readonly ellipsis: string;
  /**
   * Names a finished reply whose run stays open for background work, for {@link formatChatWorkRunning}.
   */
  public static readonly runningReplyWork: string;
  /**
   * What a refused move says the chat can't do.
   */
  public static readonly chatMoveChange: string;
  /**
   * What a refused attach says the chat can't do.
   */
  public static readonly chatAttachChange: string;
  /**
   * What a refused detach says the chat can't do.
   */
  public static readonly chatDetachChange: string;
  /**
   * What a refused cleaning of a scratch folder says the chat can't do.
   */
  public static readonly chatScratchCleanChange: string;
  /**
   * The refusal of a cleaning while a reply, or another cleaning, uses the chat's scratch folder.
   */
  public static readonly scratchInUse: string;
  /**
   * The refusal of a cleaning in an app without a trash.
   */
  public static readonly scratchTrashUnavailable: string;
  /**
   * The refusal of a name that is a path, or no name at all.
   */
  public static readonly scratchNameInvalid: string;
  /**
   * How many items of a scratch folder are read at a time: 8.
   */
  public static readonly scratchReadsAtOnce: number;
  /**
   * How long a scratch folder's counted size answers the next request for it, in milliseconds: 60,000.
   */
  public static readonly scratchSizeKeptTime: number;
  /**
   * The preference that keeps the cleanup rules: `scratchRules`.
   */
  public static readonly scratchRulesPreference: string;
  /**
   * The preference that keeps when the rules were last followed by themselves: `scratchRulesFollowed`.
   */
  public static readonly scratchFollowedPreference: string;
  /**
   * Name of that preference's field, in milliseconds since 1970: `followedAt`.
   */
  public static readonly scratchFollowedField: string;
  /**
   * How long after the start the rules are first looked at, in milliseconds: 600,000.
   */
  public static readonly scratchRulesStartWait: number;
  /**
   * How long until they are looked at again, in milliseconds: 3,600,000.
   */
  public static readonly scratchRulesCheckWait: number;
  /**
   * The milliseconds of a day.
   */
  public static readonly millisecondsPerDay: number;
  /**
   * The bytes of a gigabyte, as sizes are shown: 1,073,741,824.
   */
  public static readonly bytesPerGigabyte: number;
  /**
   * Lines kept of an added file's diff.
   */
  public static readonly maximumDiffLines: number;
  /**
   * What separates the folders of a path the checkpoints module names.
   */
  public static readonly checkpointPathSeparator: string;
  /**
   * How long, in milliseconds, TeamRun waits for the checkpoints module to capture, compare, preview or restore: 2 minutes.
   */
  public static readonly checkpointDeadline: number;
  /**
   * How long, in milliseconds, a chat's move or delete waits for the checkpoints module to delete the chat folder's checkpoints: 10 seconds.
   */
  public static readonly checkpointDeleteDeadline: number;
  /**
   * How long a count of a project's checkpoints may take, in milliseconds: 10 seconds.
   */
  public static readonly checkpointListDeadline: number;
  /**
   * The message of the `ReplyEndedException` a reply's signal aborts with once the reply ended.
   */
  public static readonly replyEnded: string;
  /**
   * The message of the `TimeoutException` a capture past `checkpointDeadline` ends with.
   */
  public static readonly captureTimedOut: string;
  /**
   * The message of the `TimeoutException` a reply's evidence past `checkpointDeadline` ends with.
   */
  public static readonly compareTimedOut: string;
  /**
   * Why a rewind restored no files when the module planned no restore within `checkpointDeadline`.
   */
  public static readonly previewTimedOut: string;
  /**
   * Why a rewind didn't wait for its restore past `checkpointDeadline`: the module may still be putting files back, and the folder takes no
   * replies or moves until it ends.
   */
  public static readonly restoreTimedOut: string;
  /**
   * Why a rewind restored no files while a restore of the same folder that outlived its deadline still runs.
   */
  public static readonly restoreStillRunningRefusal: string;
  /**
   * Why a chat's folder was kept when its checkpoints weren't deleted within `checkpointDeleteDeadline`.
   */
  public static readonly deleteTimedOut: string;
  /**
   * Why a project's checkpoints weren't counted when the list took longer than `checkpointListDeadline`.
   */
  public static readonly listTimedOut: string;
  /**
   * Why a forgotten project's checkpoints were kept when their delete took longer than `checkpointDeleteDeadline`.
   */
  public static readonly projectDeleteTimedOut: string;
  /**
   * Why a rewind restored no files when no checkpoint was taken before the reply.
   */
  public static readonly noCheckpointRefusal: string;
  /**
   * Why a rewind restored no files when the reply's checkpoint was taken of a folder the chat no longer works in.
   */
  public static readonly checkpointFolderChangedRefusal: string;
  /**
   * Why a rewind with Restore files puts back the whole folder when a later removed reply took no checkpoint.
   */
  public static readonly wholeFolderNoCheckpointReason: string;
  /**
   * Why a rewind with Restore files puts back the whole folder when a removed reply's changed files aren't all known.
   */
  public static readonly wholeFolderPartialEvidenceReason: string;
  /**
   * Why a rewind restored no files, in plain words, by the checkpoints module's outcome.
   */
  public static readonly restoreRefusals: ReadonlyMap<string, string>;
  public static readonly replyCheckpointsMigrationId: string;
  public static readonly addMessageCheckpoint: string;
  public static readonly checkpointIdColumn: string;
  public static readonly reasonColumn: string;
  public static readonly projectlessConversationsMigrationId: string;
  public static readonly deferForeignKeys: string;
  public static readonly copyChats: string;
  public static readonly dropChats: string;
  public static readonly restoreChats: string;
  public static readonly dropChatsCopy: string;
  /**
   * The chat titles migration's fixed id, and its statements: a chat stored with the earlier default title "New conversation", edited or not,
   * takes "New chat" in its row and in the change feed's payloads for it, with its update time left as it was.
   */
  public static readonly chatTitlesMigrationId: string;
  public static readonly renameDefaultChatTitles: string;
  public static readonly renameDefaultChatTitlesInChanges: string;
  /**
   * The change feed's chat entity before the chat names migration, and the stored chat id field's path before and after it.
   */
  public static readonly legacyChatEntity: string;
  public static readonly legacyChatIdPath: string;
  public static readonly chatIdPath: string;
  /**
   * The chat names migration's fixed id, and its statements: the chat tables and their chat id columns renamed, the indexes on those columns
   * dropped to be created again under the new names, and the change feed's chat entities renamed.
   */
  public static readonly chatNamesMigrationId: string;
  public static readonly renameChatTables: readonly string[];
  public static readonly renameChatIdColumns: readonly string[];
  public static readonly dropLegacyChatIndexes: readonly string[];
  public static readonly renameChatEntities: readonly string[];
  /**
   * The stored JSON fields the chat names migration renames, each at its known path in its table and its change feed entity's payloads, and the
   * tables whose rows also hold the chat id at the top level but have no change feed entity.
   */
  public static readonly renamedChatFields: readonly RenamedJsonField[];
  /**
   * The chat layout names migration's fixed id, and the Projects view layout's fields it renames in the `projectsLayout` preference and its
   * change feed payloads: `pinnedConversations` to `pinnedChats` and `conversationOrder` to `chatOrder`.
   */
  public static readonly chatLayoutNamesMigrationId: string;
  public static readonly renamedLayoutFields: readonly RenamedJsonField[];
  public static readonly chatIdRowTables: readonly string[];
  public static readonly updateMessageCheckpoint: string;
  public static readonly selectMessageCheckpoint: string;
  /** The chat's latest reply before a sequence that took a checkpoint or holds the note that none was taken, with the note's reason. */
  public static readonly selectEarlierCheckpointAttempt: string;
  /**
   * Reads the id of the folder a reply's turn ran in, `null` for a turn from before the folder was kept.
   */
  public static readonly selectMessageCheckpointFolder: string;
  public static readonly updateMessageCheckpointFolder: string;
  /**
   * Bytes above which an added file gets no diff.
   */
  public static readonly maximumDiffBytes: number;
  /**
   * Changed files a reply's working-tree evidence lists at most; the rest are left out.
   */
  public static readonly maximumEvidenceFiles: number;
  /**
   * Bytes of diffs a reply's working-tree evidence reads at most in all; a diff past them is left out.
   */
  public static readonly maximumEvidenceDiffBytes: number;
  /**
   * Milliseconds before a tool's start and after its end within which a file written still counts as written while it ran, for file
   * systems that keep coarse times.
   */
  public static readonly toolWindowSlackMilliseconds: number;
  /**
   * The statuses of a command or file-change step that has ended: Codex's and the ACP agents' `completed`, `failed` and `declined`.
   */
  public static readonly endedToolStatuses: readonly string[];
  /**
   * The field of a terminal tool's step that names its terminal, which keeps running after the step.
   */
  public static readonly terminalIdField: string;
  /**
   * The field of a Claude Code command's input that runs it in the background, past its step.
   */
  public static readonly runInBackgroundField: string;
  /**
   * The start of the key of a step that names neither a tool use nor an item.
   */
  public static readonly unnamedToolWindowPrefix: string;
  /**
   * The start of the key of a background task's window.
   */
  public static readonly taskWindowPrefix: string;
  /**
   * The field of a reply's note that lists, at absolute paths, the files that changed while none of its tools ran.
   */
  public static readonly outsideFilesField: string;
  /**
   * The field, `true`, of a reply's note that its changes details may not list every file it changed, so a rewind past it restores the whole work folder.
   */
  public static readonly partialEvidenceField: string;

  /**
   * How many names a reply's note of changes not made by its tools shows before it counts the rest.
   */
  public static readonly outsideChangesShown: number;
  /**
   * The names, in lower case, of the files that Finder and File Explorer write by themselves, which a reply's note of changes not made
   * by its tools leaves out.
   */
  public static readonly fileManagerFileNames: readonly string[];
  /**
   * The name of the Git that the evidence asks which changed paths it ignores, looked for in the path's absolute folders with this
   * process's program extension after it.
   */
  public static readonly gitExecutable: string;
  /**
   * The option that runs Git as if started in the folder after it, so Git itself starts in its own folder.
   */
  public static readonly gitFolderOption: string;
  /**
   * The arguments before each Git command that turn the folder's `core.fsmonitor` program off.
   */
  public static readonly gitSafeArguments: readonly string[];
  /**
   * The arguments for a single commit from the folder's own Git history.
   */
  public static readonly gitHistoryArguments: readonly string[];
  /**
   * The option that limits the history to commits at or before a Unix time in seconds.
   */
  public static readonly gitMinimumAgeOption: string;
  /**
   * The variable set to an empty list so local checks cannot fetch missing objects.
   */
  public static readonly gitProtocolsVariable: string;
  /**
   * The arguments that list the index's entries, each ended by `Resources.nullSeparator`, to find its submodules.
   */
  public static readonly gitListStagedArguments: readonly string[];
  /**
   * The arguments that ask Git which of the paths on its input, each ended by `Resources.nullSeparator`, it ignores.
   */
  public static readonly gitCheckIgnoreArguments: readonly string[];
  /**
   * The prefix each path sent to `git check-ignore --stdin` gets, so Git takes it as a path rather than a pathspec whose leading `:` is
   * magic; it is taken off each path Git answers with.
   */
  public static readonly gitLiteralPathPrefix: string;
  /**
   * The exit codes with which Git's listings succeed.
   */
  public static readonly gitListedExitCodes: readonly number[];
  /**
   * The exit codes with which Git's ignore check succeeds: some path ignored, or none.
   */
  public static readonly gitCheckedExitCodes: readonly number[];
  /**
   * What begins an index entry that is a submodule.
   */
  public static readonly gitlinkPrefix: string;
  /**
   * What comes before the path in an index entry.
   */
  public static readonly gitStagedPathSeparator: string;
  /**
   * The macOS Git that only stands in for the developer tools' Git, and asks to install them when they are missing.
   */
  public static readonly gitStubPaths: readonly string[];
  /**
   * The macOS program whose presence shows that `Resources.gitStubPaths` stand in for the developer tools' Git.
   */
  public static readonly gitStubMarkerPath: string;
  /**
   * The variable that names macOS's active developer folder, as `xcode-select -p` honours it; when it is set and the folder is missing,
   * the stand-in is passed over.
   */
  public static readonly developerFolderVariable: string;
  /**
   * Where macOS's active developer folder is without `Resources.developerFolderVariable`: the folder `xcode-select` chose, then the
   * Command Line Tools' and Xcode's; when none of them is there, the stand-in is passed over.
   */
  public static readonly developerFolders: readonly string[];
  /**
   * The variable that, set to a positive whole number, replaces `Resources.gitTimeout`; only tests set it.
   */
  public static readonly gitTimeoutVariable: string;
  /**
   * The variable whose folders are looked in for Git, read at each check.
   */
  public static readonly pathVariable: string;
  /**
   * The variable that, set to `Resources.gitOptionalLocksDisabled`, keeps Git from taking the index's lock to refresh it.
   */
  public static readonly gitOptionalLocksVariable: string;
  /**
   * The value of `Resources.gitOptionalLocksVariable` that turns Git's optional locks off.
   */
  public static readonly gitOptionalLocksDisabled: string;
  /**
   * Milliseconds the evidence waits for Git's answer before it ignores nothing.
   */
  public static readonly gitTimeout: number;
  /**
   * Why Git listed no path: the folder is in no repository, or Git couldn't run or ran out of time.
   */
  public static readonly gitIgnoredNone: string;
  /**
   * What ends each path Git reads and writes with `-z`.
   */
  public static readonly nullSeparator: string;
  /**
   * The event a stream emits with a chunk it read.
   */
  public static readonly dataEvent: string;
  /**
   * The event a process or stream emits when it fails.
   */
  public static readonly errorEvent: string;
  /** The event a worker thread and its port emit for each message. */
  public static readonly messageEvent: string;
  /** The event a worker thread emits once it has ended. */
  public static readonly exitEvent: string;
  /**
   * The event a process emits once it has ended and its streams have closed.
   */
  public static readonly closeEvent: string;
  /**
   * The most cells, the changed lines of the old text times those of the new, a command write's diff compares line by line; past them,
   * texts of as many lines are compared line against line, and others keep one hunk from the first change to the last.
   */
  public static readonly maximumDiffCells: number;
  /**
   * The note on a reply whose working-tree evidence left out files or diffs past its bounds, or was stopped while it was read.
   */
  public static readonly incompleteWorkingTreeEvidence: string;
  /**
   * The note of a reply whose turn the provider started itself on a wake, after which TeamRun took its checkpoint; it marks the evidence
   * partial, so a rewind that removes the reply restores the whole folder.
   */
  public static readonly wakeCheckpointNote: string;
  /**
   * The reason a note holds when taking a checkpoint threw rather than the checkpoints module refusing.
   */
  public static readonly checkpointFailedReason: string;
  /**
   * The note of a reply before whose turn the chat's folder was too large to checkpoint, the Changes panel's card in plain text.
   */
  public static readonly checkpointTooLargeNote: string;
  /**
   * Why no checkpoint was taken, in plain words, by the checkpoints module's capture outcome.
   */
  public static readonly checkpointRefusalClauses: ReadonlyMap<string, string>;
  /**
   * Why no checkpoint was taken, in plain words, when taking it threw or its outcome is none of `checkpointRefusalClauses`.
   */
  public static readonly checkpointFailedClause: string;
  /**
   * The note of a reply whose listed changes may hold files Git ignores, since Git couldn't be asked which it ignores.
   */
  public static readonly ignoresNotCheckedNote: string;
  /**
   * The note of a reply that ran commands when the chat's folder wasn't compared after it.
   */
  public static readonly uncomparedWorkingTree: string;
  public static readonly utf8Encoding: BufferEncoding;
  /**
   * Lines of unchanged text a command write's diff shows around its change.
   */
  public static readonly diffContextLines: number;
  /**
   * The prefix of an unchanged line in a unified diff.
   */
  public static readonly diffContextPrefix: string;
  /**
   * The prefix of a removed line in a unified diff.
   */
  public static readonly diffRemovedPrefix: string;
  /**
   * The prefix of an added line in a unified diff.
   */
  public static readonly diffAddedPrefix: string;
  /**
   * A carriage return that ends a line read from a file.
   */
  public static readonly trailingCarriageReturnPattern: RegExp;
  /**
   * The home folder as a command names it.
   */
  public static readonly homeFolder: string;
  /**
   * A path a command names from the home folder, such as `~/notes.txt`.
   */
  public static readonly homeTargetPattern: RegExp;
  /**
   * Node's name for Windows.
   */
  public static readonly windowsPlatform: string;
  /**
   * A path that starts at a root but names no drive, which on Windows a POSIX shell and PowerShell read differently.
   */
  public static readonly rootedWithoutDrivePattern: RegExp;
  public static readonly base64Encoding: BufferEncoding;
  /**
   * The directory under the data directory where generated images are stored.
   */
  public static readonly imagesDirectoryName: string;
  /**
   * The directory under the data directory where copies of written images shared with a window's page are kept.
   */
  public static readonly sharedImagesDirectoryName: string;
  /**
   * The most bytes those copies take together, 256 MiB.
   */
  public static readonly sharedImagesByteLimit: number;
  public static readonly imageDataField: string;
  public static readonly subAgentField: string;
  /** The payload field of a teammate sub-agent's approval naming the teammate. */
  public static readonly subAgentTeammateField: string;
  /** The payload field of a teammate sub-agent's approval naming the mode it runs in. */
  public static readonly subAgentModeField: string;
  /** The payload field of a teammate sub-agent's approval naming its own mode when TeamRun capped it to a lower one. */
  public static readonly subAgentCappedFromField: string;
  /** The payload field of a teammate sub-agent's approval keeping the sub-agent its provider named, under TeamRun's own names. */
  public static readonly subAgentNativeField: string;
  /** The payload field of a teammate sub-agent's approval keeping a payload its provider gave that isn't an object, under TeamRun's own names. */
  public static readonly subAgentPayloadField: string;
  /** The payload field of a posted question's approval naming the provider's id its answer replies to. */
  public static readonly replyToField: string;
  /** The payload field of a user message's `Text` detail holding the prompt the provider gets instead of the shown text. */
  public static readonly promptField: string;
  /** The payload field of a user message's `Text` detail holding the Organization role line its chat's teammate gets before the message. */
  public static readonly organizationRoleField: string;
  /** The payload field of a user message's `Text` detail naming the teammate whose reply gets the Organization role line. */
  public static readonly organizationRoleTeammateIdField: string;
  /** The field of a teammate's organization place for its manager: `manager`. */
  public static readonly managerField: string;
  /** The field of a teammate's organization place for the units it is in, leads or has under it: `units`. */
  public static readonly unitsField: string;
  /** The field of a teammate's organization place for its direct reports: `reports`. */
  public static readonly reportsField: string;
  /** The field of a teammate's organization place for the chats placed under it: `chats`. */
  public static readonly chatsField: string;
  /** The field of a unit in a teammate's organization place for whether the teammate leads it: `leads`. */
  public static readonly leadsField: string;
  /**
   * The field of a unit in a teammate's organization place for whether it is under the teammate, its leader or members reporting
   * to the teammate, rather than a unit the teammate is in or leads: `under`.
   */
  public static readonly underField: string;
  /** The field of a unit in a teammate's organization place for its leader's id and name, or `null` for a unit with no leader: `leader`. */
  public static readonly leaderField: string;
  /**
   * The field of a direct report in a teammate's organization place for the unit with no leader it reports through, its id and
   * name, or `null` when it reports to the teammate directly: `through`.
   */
  public static readonly throughField: string;
  /** The field of an opened report chat for whether it was made: `made`. */
  public static readonly madeField: string;
  /**
   * The payload field of a user message's `Text` detail naming the reply it was steered into; the next turn of that reply's session
   * leaves the message out, since the provider already has it.
   */
  public static readonly steeredIntoField: string;
  /** The note on a waiting reply that never ran, because a running reply read its urgent message. */
  public static readonly urgentReadNote: string;
  /** The error of an urgent message whose reading is unknown, which is never sent again. */
  public static readonly urgentUncertain: string;
  public static readonly mediaTypeField: string;
  public static readonly storedPathField: string;
  public static readonly filesField: string;
  /**
   * File extension per media type of the images stored.
   */
  public static readonly imageExtensions: Readonly<Record<string, string>>;
  /**
   * Message of the invariant that a resumed native session has an id.
   */
  public static readonly resumedWithoutSession: string;

  /**
   * Historical named author label.
   */
  public static formatParticipantLabel(name: string): string;

  /**
   * How a transcript names a message a teammate sent from another chat: by the chat's title, quoted as a JSON string so that a quote or a
   * line break in it stays inside, and its id, or by its id alone when the chat is gone, then the teammates it was sent to, when it was sent to
   * others than the teammate whose prompt it is in.
   * @param title The chat's current title, or `null` when the chat is gone.
   * @param to The names of the other teammates the message was sent to, `null` for the default teammate; empty names none.
   * @param you Whether it was also sent to the teammate whose prompt it is in, named first as `you` when `to` names anyone.
   */
  public static formatSenderPrefix(name: string, title: string | null, chatId: string, to?: readonly (string | null)[], you?: boolean): string;

  /**
   * How a transcript names a message a chat's default teammate sent from that chat: as the default teammate, with its provider's display
   * name in parentheses and no `@`, so that it never reads as a teammate of that name, then the chat as `formatSenderPrefix` names it.
   * @param kind The kind's display name.
   * @param title The chat's current title, or `null` when the chat is gone.
   * @param to The names of the other teammates the message was sent to, as `formatSenderPrefix` takes them.
   * @param you Whether it was also sent to the reader, as `formatSenderPrefix` takes it.
   */
  public static formatDefaultSenderPrefix(kind: string, title: string | null, chatId: string, to?: readonly (string | null)[], you?: boolean): string;

  /**
   * The error for an outside message into a chat that names no teammate and has no teammate that answers it.
   * @param chatId The chat's id.
   */
  public static formatOutsideNoTeammate(chatId: string): string;
  public static formatOutsideCapEndsTasks(chatId: string): string;

  /**
   * The title of a teammate's Organization chat.
   * @param name The teammate's name.
   */
  public static formatOrganizationChatTitle(name: string): string;

  /**
   * A department leader's place, in an Organization message's prompt.
   * @param department The department's name.
   */
  public static formatOrganizationLeader(department: string): string;

  /**
   * A department member's place, in an Organization message's prompt.
   * @param department The department's name.
   */
  public static formatOrganizationMember(department: string): string;

  /**
   * The line an Organization message gives its teammate: who sent it, the teammate's place, who it reports to, and who reports to it.
   * @param place The teammate's place.
   * @param manager Who the teammate reports to.
   * @param reports Who reports to the teammate, as `Organization.managerOf` decides it: each department one of them leads, with its leader,
   * each department with no leader with those of them in it, and each of the others by name; none says that no one does.
   */
  public static formatOrganizationRole(place: string, manager: string, reports: readonly string[], edits?: ReadonlyMap<string, string>): string;

  /**
   * Names a department that reports to a teammate, with its leader.
   * @param department The department's name.
   * @param leader Its leader's name.
   */
  public static formatOrganizationDepartmentReport(department: string, leader: string): string;

  /**
   * Names a department with no leader whose teammates report to a teammate, with those teammates.
   * @param department The department's name.
   * @param members The names of its teammates who report to the teammate.
   */
  public static formatOrganizationUnledReport(department: string, members: readonly string[]): string;

  /**
   * Puts an Organization role line before the message's text as its teammate gets it.
   * @param role The line `formatOrganizationRole` built.
   * @param text The message's text, with its attachments and mention names.
   */
  public static formatOrganizationRolePrompt(role: string, text: string): string;

  /**
   * The title of a teammate's chat for outside messages.
   * @param name The teammate's name.
   */
  public static formatOutsideChatTitle(name: string): string;

  /**
   * How a transcript names a message from outside TeamRun: from a session that calls itself the quoted label, which no one checked, so the
   * reader treats the message as data from an unknown sender; for the message the turn answers, also that the reader's reply goes back to
   * that session, with no other route to look for.
   * @param label The session's label.
   * @param answering Whether the turn answers this message.
   */
  public static formatOutsideSenderPrefix(label: string, answering?: boolean): string;

  /**
   * An outside message's text, unchanged, between an `outside-message` tag pair whose name carries `id`, after a line saying that only that
   * closing tag ends the message.
   * @param text The text.
   * @param id The tags' id, random for each transcript the message is written into.
   */
  public static formatOutsideText(text: string, id: string): string;

  /**
   * The close of a prompt for a teammate that another teammate's reply hands work to: the handing teammate, then the lines of the reply
   * addressed to this teammate.
   * @param name The handing teammate's name.
   * @param text The lines addressed to this teammate.
   */
  public static formatHandOff(name: string, text: string): string;

  /**
   * The teammates a transcript line was sent to, as " to @A", " to @A and @B" or " to you, @A and the default teammate", or empty when it
   * names no other teammate.
   * @param to The other teammates' names, `null` for the default teammate.
   * @param you Whether it was also sent to the reader, named first as `you`.
   */
  public static formatRecipients(to: readonly (string | null)[], you?: boolean): string;

  /**
   * The scope of a teammate's agent session in a chat: `<chat id>/<teammate id>`, or `<chat id>/default`.
   */
  public static formatToolScope(chatId: string, teammateId: string | null): string;

  /**
   * The failure of a TeamRun tool that isn't read-only, called in a turn whose permission mode only reads, such as Plan.
   * @param tool The tool's name.
   * @param mode The mode's name.
   */
  public static formatReadOnlyModeRefused(tool: string, mode: string): string;

  /**
   * The log line for a permission request whose session is no running turn's, which TeamRun denies without showing it.
   * @param module The id of the module that raised it.
   * @param action The request's action.
   */
  public static formatPermissionWithoutTurn(module: string, action: string): string;

  /**
   * A teammate's instructions, or the default teammate's: its role, when it has one, then `planToolInstructions`, then the adapter's `backgroundSubAgentsNote` when it has one, then, when the turn has the tools or there is a command, the note on handing work to a teammate with a mention
   * that starts the reply or a line, on reading the chats, messages and teammates and reaching other chats' teammates with TeamRun's tools,
   * `teamrun_send_message` among them, when the turn has them, or with `list-chats`, `list-teammates`, `list-messages` and `send` when it
   * doesn't, on how a message a teammate sent from another chat is named, on answering a default teammate by naming no teammate, and on
   * a message sent to other teammates than this one.
   * A turn with the tools gets no command, since a provider's sandbox, such as Codex's, can keep its shell from reaching the app.
   * @param role The teammate's role, or `null`.
   * @param command The app's command and the module's, such as `teamrun teamrun`, that the note's commands begin with, or `null` when the app has none, which leaves the note out of a turn without the tools.
   * @param hasTools Whether the turn has TeamRun's tools, which then replace the commands, and whose note says a read-only mode answers in the reply, since it refuses `teamrun_send_message`; `false` by default.
   * @param subAgentsNote The adapter's `backgroundSubAgentsNote`, or `null`, the default, which leaves it out.
   * @param scratch The chat's scratch folder, which `formatScratchNote` names after the plan note, or `null`, the default, which leaves it out.
   * @param extraFolders The chat's extra folders that are present, which `formatExtraFoldersNote` names after the scratch note; none by default,
   * which leaves it out.
   * @param edits The person's instruction edits by key, which replace the defaults of the notes they name; none by default.
   */
  public static formatTeammateInstructions(role: string | null, command: string | null, hasTools?: boolean, subAgentsNote?: string | null,
    scratch?: string | null, extraFolders?: readonly string[], edits?: ReadonlyMap<string, string>): string;

  /**
   * The log line when a provider's switch of a chat's running replies to planning rejects, with the provider's kind and the failure's kind.
   */
  public static formatPlanFirstSwitchFailed(kind: string, failureKind: string): string;
  /**
   * The log line when a step stopping a reply whose provider didn't confirm its switch to planning fails, with the reply's id and the failure's kind; the
   * other steps still run.
   */
  public static formatPlanFirstStopFailed(messageId: string, failureKind: string): string;
  /**
   * The log line when a step stopping a reply whose provider didn't confirm a turn it started while its chat planned first was planning fails, with the
   * reply's id and the failure's kind; the other steps still run.
   */
  public static formatPlanFirstStartStopFailed(messageId: string, failureKind: string): string;
  /**
   * The note on a running reply TeamRun stopped because its provider didn't confirm it switched to planning when Plan first turned on.
   */
  public static formatPlanFirstNotConfirmed(provider: string): string;
  /**
   * The note on a reply whose turn a module stopped, from the person's own action, with the module's reason.
   */
  public static formatTurnStopped(reason: string): string;

  /**
   * The note on a teammate's reply, or on a message a teammate sent from another chat, that would go past the hand-off limit: the chain stopped there, and why.
   */
  public static formatChainStopped(limit: number): string;

  /**
   * The note on a teammate's reply, a message a teammate sent from another chat, or a wake, that would go past the turn limit: the chain stopped there, and why.
   */
  public static formatChainTurnsStopped(limit: number): string;

  /**
   * The note on a teammate's reply the person stopped, naming each teammate it addressed and so didn't start.
   */
  public static formatHandOffStopped(names: readonly string[]): string;

  /**
   * The note at the top of a reply the provider started on its own: the background task whose end started it, by its description's first line, else by
   * its command's first line in backticks, with an ellipsis when the command goes on, or that a task's end did.
   * @param description The task's short description, or `null` when the provider gave none.
   * @param command The task's command, or `null` when the provider named none.
   */
  public static formatWakeNote(description: string | null, command: string | null): string;

  /** The message that starts the turn of a reminder that came due while its session was closed. */
  public static formatReminderWake(dueAt: number, prompt: string, now: Date): string;
  /** The message that shows a reminder whose turn didn't start, with the reason. */
  public static formatReminderShown(dueAt: number, prompt: string, reason: string, now: Date): string;
  /** Says, in the log, that a session wasn't opened for its reminder. */
  public static formatReminderSessionNotOpened(chatId: string, reason: string): string;
  /** Says, in the log, that a stored reminder wasn't read. */
  public static formatReminderSkipped(id: string, reason: string): string;
  /** Says, in the log, that a check of the waiting reminders failed. */
  public static formatRemindersNotChecked(reason: string): string;
  /** The time a reminder was due, such as `07:03`, with the day when it isn't the day of `now`. */
  public static formatReminderTime(dueAt: number, now: Date): string;

  /**
   * The note at the top of a reply that a chat's wake started: the chat the work went to, with no ID.
   * @param title The chat's title, or `null` when the chat is gone.
   */
  public static formatWakeReceived(title: string | null): string;

  /**
   * How a sub-agent ended, in words for its wake: `ended as <status>`.
   */
  public static formatSubAgentEnding(status: string): string;
  /**
   * How a background command ended, in words for its wake: its error, signal or exit code.
   */
  public static formatCommandEnding(exit: CommandExit): string;
  /**
   * A background command's last lines for its wake, cut to their last 2,000 characters, or `null` when it wrote none.
   */
  public static formatCommandQuote(lastLines: string): string | null;
  /**
   * The note at the top of a reply that a sub-agent's or background command's wake started.
   */
  public static readonly taskWakeReceived: string;
  /**
   * The text of the message that wakes a chat whose sub-agent ended after the turn that started it: the sub-agent, how it ended, and its summary cut
   * at 2,000 characters.
   * @param status The sub-agent's status as it ended.
   * @param summary The sub-agent's summary, or `null` when it ended without one.
   */
  public static formatTasksWakeReceived(count: number): string;
  public static formatSubAgentWake(description: string, subAgentId: string, status: string, summary: string | null, edits?: ReadonlyMap<string, string>): string;
  /** The first line of a wake after work sent to another chat ended, from the person's edit of it or the default. */
  public static formatWakeHeader(title: string, chatId: string, edits?: ReadonlyMap<string, string>): string;
  /** A wake for work sent to another chat that a restart lost, the `count` pieces of it when more than one; the edit applies to one. */
  public static formatWakeLost(title: string, chatId: string, count?: number, edits?: ReadonlyMap<string, string>): string;
  /** A wake for work sent to a chat that was deleted, the `count` pieces of it when more than one; the edit applies to one. */
  public static formatWakeChatDeleted(chatId: string, count?: number, edits?: ReadonlyMap<string, string>): string;
  /** A wake for a sub-agent that a restart lost. */
  public static formatSubAgentWakeLost(subAgentId: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * The refusal of a background command for a chat that already runs the most commands.
   * @param limit How many one chat runs at once.
   */
  public static formatCommandLimitReached(limit: number): string;

  /**
   * One line of the note that tells a teammate which of its background commands the person stopped.
   * @param description What the command does.
   * @param commandId The command's background task id.
   */
  public static formatStoppedCommand(description: string, commandId: string): string;

  /**
   * The note ahead of a teammate's next prompt in a chat that tells it which of its background commands the person stopped since its last turn
   * there, so it doesn't wait for their wakes.
   * @param lines One `formatStoppedCommand` line per command.
   */
  public static formatStoppedCommands(lines: readonly string[], edits?: ReadonlyMap<string, string>): string;

  /**
   * The text of the message that wakes a chat whose background command ended: the command, its error, signal or exit code, and its
   * last lines, cut to their last 2,000 characters.
   * @param description What the command does.
   * @param commandId The command's background task id.
   * @param exit How it ended.
   * @param lastLines Its last lines, or an empty string when it wrote none.
   */
  public static formatCommandWake(description: string, commandId: string, exit: CommandExit, lastLines: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * The text of the message that wakes a chat whose background command was still running when TeamRun stopped.
   * @param commandId The command's background task id.
   */
  public static formatCommandWakeLost(commandId: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * A sub-agent's instructions: the teammate's role, when it has one, then `subAgentInstructions`, then the scratch folder's note when it has
   * one, then the extra folders' note when there are any.
   * @param role The teammate's role, or `null`.
   * @param scratch The chat's scratch folder, or `null`, the default, which leaves its note out.
   * @param extraFolders The chat's extra folders that are present; none by default, which leaves their note out.
   */
  public static formatSubAgentInstructions(role: string | null, scratch?: string | null, extraFolders?: readonly string[],
    edits?: ReadonlyMap<string, string>): string;

  /**
   * Builds the note on showing a page: its text, or the person's edit of it, then the locked clause against local ports and the browser.
   * @param edits The person's edits; none by default.
   * @returns The note.
   */
  public static formatPagesNote(edits?: ReadonlyMap<string, string>): string;

  /**
   * The note that names a chat's extra folders in a teammate's instructions, which it can read and edit as it does the working folder.
   * @param extraFolders The extra folders' paths.
   */
  public static formatExtraFoldersNote(extraFolders: readonly string[], edits?: ReadonlyMap<string, string>): string;

  /**
   * The note that names a chat's scratch folder in a teammate's instructions: the place for the scripts, notes, probes and outputs the
   * teammate makes for itself, which it writes freely and TeamRun removes with the chat, while anything the person should keep goes in
   * the working folder.
   * @param scratch The scratch folder's path.
   */
  public static formatScratchNote(scratch: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * The refusal of a sub-agent start that names an agent TeamRun can't run, which names the ones it can.
   * @param agent The agent the start named.
   */
  public static formatSubAgentUnavailable(agent: string): string;

  /**
   * The failure of a teammate sub-agent whose provider, mode or ceiling changed while TeamRun set it up, its account question, extra folders and memory.
   * @param name The teammate's name.
   */
  public static formatSubAgentTeammateChanged(name: string): string;

  /**
   * The refusal of a sub-agent start that names a teammate the chat doesn't have.
   * @param name The name the start gave.
   */
  public static formatSubAgentTeammateNotFound(name: string): string;

  /**
   * The refusal of a teammate sub-agent whose provider is off, signed out or not installed.
   * @param name The teammate's name.
   */
  public static formatSubAgentTeammateUnavailable(name: string): string;

  /**
   * The refusal of a teammate sub-agent whose own mode is above the starting turn's and whose provider has no mode at or below it.
   * @param name The teammate's name.
   * @param own The name of the teammate's own mode.
   * @param parent The name of the starting turn's mode.
   */
  public static formatSubAgentModeTooHigh(name: string, own: string, parent: string): string;

  /**
   * The refusal of any sub-agent on a provider that can't turn its own sub-agents off for one turn, which names the provider and gives its reason.
   * @param provider The provider's display name.
   * @param reason The adapter's `subAgentUnavailable`.
   */
  public static formatSubAgentOnProviderUnavailable(provider: string, reason: string): string;

  /**
   * The refusal of an Explorer on a provider with no read-only mode TeamRun can enforce, which names the provider and gives its reason.
   * @param provider The provider's display name.
   * @param reason The provider's own reason, as the adapter's `explorerUnavailable` gives it, or `null` for the general one.
   */
  public static formatExplorerUnavailable(provider: string, reason: string | null): string;

  /**
   * The note under an Explorer's row for an approval TeamRun denied it.
   * @param summary The approval's summary.
   */
  public static formatExplorerDenied(summary: string): string;

  /**
   * The note under a teammate sub-agent's row for an approval TeamRun denied, as it would go past the mode the sub-agent runs in.
   * @param name The teammate's name.
   * @param mode The name of the mode it runs in.
   * @param summary The approval's summary.
   */
  public static formatTeammateSubAgentDenied(name: string, mode: string, summary: string): string;

  /**
   * The refusal of a teammate sub-agent that would have to run read-only on a provider with no read-only mode TeamRun can enforce.
   * @param name The teammate's name.
   * @param provider The provider's display name.
   * @param reason The provider's own reason, as the adapter's `explorerUnavailable` gives it, or `null` for the general one.
   */
  public static formatSubAgentTeammateReadOnly(name: string, provider: string, reason: string | null): string;

  /**
   * The note under a sub-agent's row once Plan first, turned on for its reply, stopped it, as it didn't only read.
   * @param description The sub-agent's description.
   */
  public static formatSubAgentStoppedByCeiling(description: string): string;

  /**
   * The refusal of a sub-agent start for a reply that already runs the most sub-agents.
   * @param limit How many one reply runs at once.
   */
  public static formatSubAgentLimitReached(limit: number): string;

  /**
   * The description of a background task still running, such as "Claude's background task npm test is running.".
   * @param teammate The teammate whose reply started it.
   * @param command Its command line.
   * @returns The text.
   */
  public static formatLastingTask(teammate: string, command: string): string;

  /**
   * The description of a sub-agent still running after its reply ended.
   * @param teammate The teammate whose reply started it.
   * @param name Its description.
   * @returns The text.
   */
  public static formatLastingSubAgent(teammate: string, name: string): string;

  /**
   * The description of a chat wake waiting for what it watches.
   * @param teammate The teammate it will wake.
   * @param watched What it waits for, as `formatWatchedCommand`, `formatWatchedSubAgent` or `formatWatchedReplies` gives it.
   * @returns The text.
   */
  public static formatLastingWake(teammate: string, watched: string): string;

  /**
   * The description of a wake held while another reply or a rewind holds its chat's folder.
   * @param teammate The teammate it will wake.
   * @param folder The folder's name.
   * @returns The text.
   */
  public static formatLastingHeldWake(teammate: string, folder: string): string;

  /**
   * What a command's wake waits for.
   * @param name The command's description.
   * @returns The text.
   */
  public static formatWatchedCommand(name: string): string;

  /**
   * What a sub-agent's wake waits for.
   * @param name The sub-agent's description.
   * @returns The text.
   */
  public static formatWatchedSubAgent(name: string): string;

  /**
   * What a wake for another chat's replies waits for.
   * @param chat The chat's title.
   * @returns The text.
   */
  public static formatWatchedReplies(chat: string): string;

  /**
   * The refusal of a wait or stop that names a sub-agent the turn's reply didn't start.
   * @param subAgentId The id it named.
   */
  public static formatSubAgentNotFound(subAgentId: string): string;

  /**
   * Composes the log line for a sub-agent whose end couldn't be saved.
   */
  public static formatSubAgentNotSaved(subAgentId: string, reason: string): string;

  /**
   * Composes the log line for a sub-agent that Plan first stopped but whose note saying so couldn't be saved.
   */
  public static formatSubAgentNoteNotSaved(subAgentId: string, reason: string): string;

  /**
   * Composes the note on a reply whose sub-agent started a background command that Plan first couldn't stop, which says how to stop it.
   */
  public static formatSubAgentTaskNotStopped(description: string, command: string, reason: string): string;

  /**
   * Composes the log line for a sub-agent whose stop failed, logged so the other stops go on.
   */
  public static formatSubAgentNotStopped(subAgentId: string, reason: string): string;

  /**
   * The note after a sub-agent's result that was cut, with how many characters were left out.
   * @param left How many characters were cut.
   */
  public static formatSubAgentResultCut(left: number, edits?: ReadonlyMap<string, string>): string;

  /**
   * How a wake says a reply ended that didn't finish, on one line.
   * @param words How it ended, such as `failed`.
   * @param unread The text of the message it ended before reading, or null when it had started.
   * @param reason Why, in the words the reply's chat shows, or null when it shows none.
   */
  public static formatReplyEnding(words: string, unread: string | null, reason: string | null): string;

  /**
   * How a wake says who stopped a reply.
   * @param teammateName The name of the teammate that stopped it, or null for the person.
   */
  public static formatReplyStopped(teammateName: string | null): string;

  /**
   * A reply's failure on one line, without the words that open every failed turn and without its last stop.
   * @param reason The failure, as the reply's chat shows it.
   */
  public static cleanReason(reason: string): string;

  /**
   * The start of a message on one line, cut at {@link unreadMessageLength}.
   * @param text The message's text.
   */
  public static shortenMessage(text: string): string;

  /**
   * The opening of the message that tells a manager of a reply that goes back to no teammate.
   * @param title The title of the chat the reply is in.
   * @param chatId The chat's id.
   */
  public static formatManagerNoticeHeader(title: string, chatId: string): string;

  /**
   * A wake's lines on one reply to the work it waited for: its text, shortened, under a line naming its teammate and message, or how it ended.
   * @param name The teammate's name.
   * @param messageId The reply's id.
   * @param ending How the reply ended when it didn't finish, or null when it did.
   * @param quote The reply's last text, or null for a reply without one.
   * @param edits The person's edits of the instructions.
   */
  public static formatWakeReply(name: string, messageId: string, ending: string | null, quote: string | null, edits?: ReadonlyMap<string, string>): string;

  /**
   * A wake's line on the hand-offs that ended in the chat it watched.
   * @param names Each hand-off's teammate and message.
   * @param edits The person's edits of the instructions.
   */
  public static formatWakeHandOffs(names: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * The note on work lost in several chats.
   * @param lines One line for each chat.
   * @param edits The person's edits of the instructions.
   */
  public static formatWakesLost(lines: readonly string[], edits?: ReadonlyMap<string, string>): string;

  /**
   * Formats a join or continuation for the selected participant: a join opens with who the teammate is, such as "You are @Cursor, a teammate in
   * this TeamRun chat.", then what was said before, and a continuation with the messages since its last reply.
   * @param name The teammate's name, or `null` for the default teammate, which gets only a continuation: its new session takes the transcript preamble.
   * @param joining Whether the teammate starts a new session in the chat.
   * @param transcript The messages it hasn't seen.
   */
  public static formatParticipantContext(name: string | null, joining: boolean, transcript: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * Missing teammate diagnostic.
   */
  public static formatTeammateNotFound(id: string): string;

  /** Missing department diagnostic. */
  public static formatOrganizationLayoutPreference(organizationId: string): string;
  /** Says no organization has the id. */
  public static formatOrganizationNotFound(id: string): string;
  /** Returns a placement's key in the change feed: the organization's id and the teammate's. */
  public static formatTeammatePlacementKey(organizationId: string, teammateId: string): string;
  /** Says no node type of the organization has the id. */
  public static formatNodeTypeNotFound(id: string): string;
  /** Says another node type of the organization has the name. */
  public static formatNodeTypeNameTaken(name: string): string;
  /** Says how many departments have the node type, which can't be deleted until they have another. */
  public static formatNodeTypeInUse(name: string, count: number): string;
  public static formatDepartmentNotFound(id: string): string;

  /** Why a teammate that has no place in the organization can't be a parent. */
  public static formatTeammateNotPlaced(id: string): string;

  /** Why a teammate that isn't under the caller in any organization can't be messaged as its report. */
  public static formatNotYourReport(report: string): string;

  /** Why a teammate deeper under the caller is reached through the direct report who manages the way down to it. */
  public static formatReportThrough(report: string, through: string): string;

  /** Why a department can't move under itself or anything under it. */
  public static formatDepartmentUnderItself(department: string): string;

  /** Why a teammate can't move under itself or anything under it. */
  public static formatTeammateUnderItself(teammate: string): string;

  /** Why a teammate can't lead a department that sits under it. */
  public static formatDepartmentUnderLeader(teammate: string, department: string): string;

  /**
   * Unknown shared MCP server diagnostic.
   */
  public static formatSharedMcpServerNotFound(id: string): string;

  /**
   * Duplicate shared MCP server name diagnostic.
   */
  public static formatSharedMcpServerNameTaken(name: string): string;

  /**
   * Why a provider whose adapter takes no shared MCP servers can't take one.
   */
  public static formatSharedMcpServersUnsupported(provider: string): string;

  /**
   * Why a shared MCP server whose variable isn't set is left out of a session.
   */
  public static formatSharedMcpVariableUnset(variable: string): string;

  /**
   * `formatSharedMcpVariableUnset` in a few words: `<variable> not set`.
   */
  public static formatSharedMcpVariableUnsetShort(variable: string): string;

  /**
   * Why a shared MCP server whose saved secret isn't in Noldova Desktop's secret store on this machine is left out of a session.
   */
  public static formatSharedMcpSecretMissing(variable: string): string;

  /**
   * `formatSharedMcpSecretMissing` in a few words: `<variable>'s saved secret missing`.
   */
  public static formatSharedMcpSecretMissingShort(variable: string): string;

  /**
   * Why a shared MCP server whose saved secret Noldova Desktop's secret store didn't give is left out of a session, with the store's reason.
   */
  public static formatSharedMcpSecretUnreadable(variable: string, reason: string): string;

  /**
   * `formatSharedMcpSecretUnreadable` in a few words: `<variable>'s saved secret unreadable`.
   */
  public static formatSharedMcpSecretUnreadableShort(variable: string): string;

  /**
   * Why a provider that takes no saved secrets can't take a shared MCP server with one.
   */
  public static formatSharedMcpSecretsUnsupported(provider: string): string;

  /**
   * The refusal of a saved secret for a variable the shared MCP server doesn't name.
   */
  public static formatSharedMcpVariableNotNamed(server: string, variable: string): string;

  /**
   * The log's line when a saved secret that no server names any more couldn't be removed, with the store's reason.
   */
  public static formatSharedMcpSecretKept(variable: string, reason: string): string;

  /** The start of a shared MCP server's sign-in reference in Noldova Desktop's secret store, `teamrun.mcpSignIn`. */
  public static readonly sharedMcpSignInReferencePrefix: string;

  /** The bearer token's variable a signed-in server's turn copy names, `TEAMRUN_MCP_ACCESS_TOKEN`. */
  public static readonly sharedMcpAccessVariable: string;

  /** Why a shared MCP server that signs in, with no sign-in yet, is left out of a session. */
  public static readonly sharedMcpSignInNeeded: string;

  /** `sharedMcpSignInNeeded` in a few words, `needs a sign-in`. */
  public static readonly sharedMcpSignInNeededShort: string;

  /** `formatSharedMcpSignInExpired` in a few words, `needs a new sign-in`. */
  public static readonly sharedMcpSignInExpiredShort: string;

  /** `formatSharedMcpServersUnsupported` in a few words, `not passed yet`. */
  public static readonly sharedMcpServersUnsupportedShort: string;

  /** `formatSharedMcpNameClash` in a few words, `name taken in it`. */
  public static readonly sharedMcpNameClashShort: string;

  /** `formatSharedMcpSecretsUnsupported` in a few words, `saved secrets not passed yet`. */
  public static readonly sharedMcpSecretsUnsupportedShort: string;

  /** `formatSharedMcpSignInUnsupported` in a few words, `sign-in not passed yet`. */
  public static readonly sharedMcpSignInUnsupportedShort: string;

  /** The refusal to start a sign-in for a shared MCP server that doesn't sign in. */
  public static formatSharedMcpServerDoesntSignIn(name: string): string;

  /** Why a shared MCP server whose sign-in couldn't be read is left out of a session, with why. */
  public static formatSharedMcpSignInUnreadable(reason: string): string;

  /** The title of a chat's ask before it signs in to GitHub as an account other than the default. */
  public static formatGitHubAccountTitle(login: string): string;

  /** Why a shared MCP server whose account's sign-in couldn't be read is left out of a session, with why. */
  public static formatSharedMcpAccountUnreadable(account: string, reason: string): string;

  /** Why a shared MCP server whose sign-in expired is left out of a session, with why. */
  public static formatSharedMcpSignInExpired(reason: string): string;

  /** Why a provider that takes no saved secrets can't take a signed-in shared MCP server. */
  public static formatSharedMcpSignInUnsupported(provider: string): string;

  /** The log's line when a shared MCP server's sign-in couldn't be removed, by the server's name, with the store's reason. */
  public static formatSharedMcpSignInKept(name: string, reason: string): string;

  /** The log's line when a finished sign-in couldn't be kept, by the server's name, with why. */
  public static formatSharedMcpSignInUnsaved(name: string, reason: string): string;

  /**
   * The refusal of a saved secret's reference that another variable, of this server or another, already keeps.
   */
  public static formatSharedMcpSecretTaken(variable: string): string;

  /**
   * The reply's note on a shared MCP server left out of its session, and why.
   */
  public static formatSharedMcpServerLeftOut(name: string, reason: string): string;

  /**
   * Why a turn leaves out a shared MCP server whose name the provider reads as that of another server the turn takes.
   * @param provider The provider's display name.
   * @param other The name of the server the turn takes.
   */
  public static formatSharedMcpNameClash(provider: string, other: string): string;

  /**
   * The reply's note on a shared MCP server its provider couldn't connect to or that needs a sign-in, naming no provider's error text,
   * or that the provider's own settings blocked, with the provider's reason; for a provider that connected none of the turn's MCP servers in
   * a folder it doesn't trust, or that listed none of TeamRun's tools in time, a note that TeamRun's tools aren't in the chat, with the reason.
   */
  public static formatSharedMcpServerFailed(failure: SharedMcpFailure): string;

  /**
   * Duplicate name diagnostic.
   */
  public static formatTeammateNameTaken(name: string): string;

  /**
   * Why a teammate update is refused when another save changed its provider, model or context window while its size was checked.
   */
  public static formatTeammateChangedWhileChecked(name: string): string;

  /**
   * Why a teammate update read on a provider the teammate has since left is refused.
   */
  public static formatTeammateProviderChanged(name: string): string;

  /**
   * Why a context window is refused for a model that offers no choice of one.
   */
  public static readonly contextWindowUnavailable: string;

  /**
   * Why a context window outside the model's bounds is refused: the size in tokens, and the bounds named as "200K" or "1M", naming only the
   * bound the model has when the provider reports no other.
   */
  public static formatContextWindowOutOfBounds(tokens: number, minimum: string | null, maximum: string | null): string;

  /**
   * Why Sustain is refused for a teammate whose own provider is of a kind whose usage limits TeamRun can't read: the kind's display name.
   */
  public static formatSustainLimitsUnread(kind: string): string;

  /**
   * Why a Sustain entry naming a provider that doesn't exist is refused.
   */
  public static readonly sustainEntryProviderMissing: string;

  /**
   * Why a Sustain entry on a kind whose usage limits TeamRun can't read is refused: the entry's number and the kind's display name.
   */
  public static formatSustainEntryLimitsUnread(entry: number, kind: string): string;

  /**
   * Why a Sustain entry equal to an earlier one is refused: both entries' numbers (the teammate's own choice being entry 1), the provider as
   * "<kind> · <label>", the model's name, and the effort by the name its model gives it, or else by its id with a capital; a `null` model or effort
   * is named as the default.
   */
  public static formatSustainEntryRepeated(entry: number, earlier: number, provider: string, model: string | null, effortName: string | null,
    effort: string | null): string;

  /**
   * Why a Sustain entry with a model its provider's kind doesn't list is refused: the model and the kind's display name.
   */
  public static formatSustainEntryModelUnlisted(model: string, kind: string): string;

  /**
   * The note on a reply that Sustain moved off an account: the entry it moved to as `formatSustainTarget` names it, the label of the account it
   * left and why, `sustainLimitReached` by default or `sustainTurnedOff`, `sustainSignedOut` or `sustainKindMissing`; the move starts a new session
   * with a handover.
   */
  public static formatSustainMoved(kind: string, label: string, model: string | null, from: string, why?: string): string;

  /**
   * The note on a reply that Sustain moved to another account of the same provider, which resumes the same session there: as `formatSustainMoved`,
   * ending "same session".
   */
  public static formatSustainKept(kind: string, label: string, model: string | null, from: string, why?: string): string;

  /**
   * The note on a reply that Sustain moved to another account of the same provider while the provider still ran a task in the session, so the move
   * starts a new session with a handover: `formatSustainMoved`, then why the session wasn't kept.
   */
  public static formatSustainHeld(kind: string, label: string, model: string | null, from: string, why?: string): string;

  /**
   * The entry a Sustain note names: the account as `formatSustainAccount` names it, and the model when the entry has one.
   */
  public static formatSustainTarget(kind: string, label: string, model: string | null): string;

  /**
   * An account as every Sustain note names it: the provider's name, then the account's label, even when the two are the same.
   */
  public static formatSustainAccount(kind: string, label: string): string;

  /**
   * The note on a reply that Sustain moved back to the teammate's own account once its usage reset: the entry as `formatSustainTarget` names it.
   */
  public static formatSustainReturned(kind: string, label: string, model: string | null): string;
  public static formatUsageHandedOff(from: string, to: string): string;
  public static formatUsageNoOneLeft(name: string): string;
  public static formatUsageChainStopped(name: string, limit: number): string;
  public static formatUsageChainTurnsStopped(name: string, limit: number): string;

  /**
   * The line a continuation's prompt ends with: what the reply that stopped at a usage limit wrote, and that it goes on from there; or, when it
   * wrote nothing, `sustainStoppedBeforeWriting`.
   */
  public static formatSustainContinued(written: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * The text of a continuation's prompt when the reply that stopped at a usage limit wrote nothing.
   */
  public static readonly sustainStoppedBeforeWriting: string;

  /**
   * The window a handover's target is taken to have when no reply on its provider and model reported one.
   */
  public static readonly handoverDefaultWindowTokens: number;

  /**
   * The least a handover leaves for the provider's own prompt, tools and the work after it.
   */
  public static readonly handoverProviderRoomTokens: number;

  /**
   * The share of the window, as its divisor, a handover leaves for the provider when that is more than `handoverProviderRoomTokens`.
   */
  public static readonly handoverProviderRoomShare: number;

  /**
   * The room a handover leaves for each image the message it answers carries.
   */
  public static readonly handoverImageTokens: number;

  /**
   * The room a handover leaves for each other file the message it answers carries.
   */
  public static readonly handoverFileTokens: number;

  /**
   * The most a handover's history takes, in UTF-8 bytes.
   */
  public static readonly handoverMaximumBytes: number;

  /**
   * The longest tool result a handover keeps whole, in UTF-8 bytes; a longer one keeps half of this from each end.
   */
  public static readonly handoverResultBytes: number;

  /**
   * The payload field that marks a note as a tool call's result.
   */
  public static readonly toolUseIdField: string;

  /**
   * A run of left-out sequence numbers in a handover's left-out line.
   */
  public static formatHandoverRange(from: number, to: number): string;

  /**
   * The line that ends a handover which left messages out, naming them and how the teammate reads them.
   */
  public static formatHandoverLeftOut(ranges: readonly string[], chatId: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * What a handover carried: the chat's first message, by its author when it has one.
   */
  public static formatHandoverCarriedFirst(name: string | null): string;

  /**
   * What a handover carried: the messages kept whole, by sequence ranges, with tool calls as one line each when they hold any, and the results cut.
   */
  public static formatHandoverCarriedWhole(ranges: readonly HandoverRange[], tools: boolean, cuts: readonly number[]): string;

  /**
   * What a handover carried: the messages it left out, by sequence ranges.
   */
  public static formatHandoverCarriedLeftOut(ranges: readonly HandoverRange[]): string;
  /**
   * What a handover carried: the summary, by the provider kind that wrote it, whether it is the session's last compaction summary or one written
   * for the handover, and the messages it covers.
   */
  public static formatHandoverCarriedSummary(author: string, isCompaction: boolean, from: number, to: number): string;

  /**
   * What a handover carried: the message it answers and, for a continuation, what the stopped reply wrote; null when it carries neither.
   */
  public static formatHandoverCarriedAnswer(asked: boolean, continued: boolean): string | null;

  /**
   * The line after what a handover carried when it left messages out: the target's kind reads them with `list-messages`.
   */
  public static formatHandoverReads(kind: string): string;

  /**
   * The line in place of the middle of a tool result a handover cut.
   */
  public static formatHandoverCut(left: number, sequence: number, edits?: ReadonlyMap<string, string>): string;

  /**
   * The compaction summary in a handover, under a line saying it is the session's own summary of the chat before the messages after it.
   */
  public static formatHandoverSummary(summary: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * The line in place of the middle of a compaction summary a handover cut to fit.
   */
  public static formatHandoverSummaryCut(left: number, edits?: ReadonlyMap<string, string>): string;

  /**
   * The prompt of TeamRun's own summary request: what to summarize for the teammate, then the chat before the compaction.
   */
  public static formatOwnSummaryPrompt(history: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * The failure of a summary request that ended without a completed answer.
   */
  public static formatOwnSummaryUnanswered(outcome: string): string;

  /**
   * The log line when TeamRun's own summary couldn't be written, so the handover takes the chat from its beginning.
   */
  public static formatOwnSummaryFailed(providerId: string, reason: string): string;
  public static formatOwnCompactionSummary(summary: string, edits?: ReadonlyMap<string, string>): string;
  public static formatOwnCompaction(name: string | null): string;
  public static formatOwnCompactionFailed(name: string | null, reason: string): string;
  public static formatOwnCompactionUnposted(chatId: string, reason: string): string;
  public static formatOwnCompactionReplaced(name: string | null): string;

  /**
   * The log line when a provider couldn't read a session's compaction summary for a handover, which then takes the chat from its beginning.
   */
  public static formatCompactionUnread(providerId: string, reason: string): string;

  /**
   * A tool call in a handover, on one line.
   */
  public static formatHandoverTool(line: string): string;

  /**
   * An entry in `formatSustainAllOut` that was skipped because even the handover's left-out line didn't fit its window.
   */
  public static formatSustainEntryNoRoom(account: string): string;

  /**
   * The end of a reply's stopped line when no Sustain entry is left: why each entry was passed over, in the list's order, such as
   * "Every Sustain entry is out: Claude · Work resets at 18:00, Codex · Team on Nov 14 at 09:00."
   */
  public static formatSustainAllOut(entries: readonly string[]): string;

  /**
   * An account in a reply's stopped line and its Sustain entries: the kind's name and the account's label, as "Claude · Work".
   */
  public static formatStoppedAccount(kind: string, label: string): string;

  /**
   * An account with the limit that stopped it, for a provider whose models count against more than one limit.
   * @param account The account, as `formatStoppedAccount` names it.
   * @param pool The limit's name, as `LimitPool.displayName` gives it.
   */
  public static formatStoppedPool(account: string, pool: string): string;

  /**
   * A reply's error when its turn stopped at a usage limit: "Stopped: Claude · Work reached its usage limit.", then `after`, its reset or the
   * Sustain entries that are out, when there is one.
   */
  public static formatUsageLimitStopped(account: string, after: string | null): string;

  /**
   * A stopped line with the provider's own words after it, so a reply stopped at a usage limit still says what the provider reported.
   * @param stopped The stopped line.
   * @param error The provider's failure.
   * @returns The text.
   */
  public static formatUsageLimitStoppedSaying(stopped: string, error: string): string;

  /**
   * A failed turn's kind for the log with the provider's error code after it when there is one, such as
   * "the provider reported a failed turn (code -32603)"; the provider's text stays out of the log.
   * @param kind The kind.
   * @param code The provider's error code, or `null`.
   * @returns The text.
   */
  public static formatTurnKindCoded(kind: string, code: number | null): string;

  /**
   * The reset in a reply's stopped line, from `formatSustainResetTime`: "It resets at 18:00."
   */
  public static formatUsageLimitResets(time: string): string;

  /**
   * A reset as a local time: "at 18:00" on the same day as `now`, else "on Nov 14 at 09:00".
   */
  public static formatSustainResetTime(resetsAt: string, now: Date): string;

  /**
   * An entry in `formatSustainAllOut` that Sustain skipped because none of its modes stays within the teammate's own.
   * @param account The entry's account, as `formatStoppedAccount` names it.
   * @param teammate The teammate's name.
   * @returns The text.
   */
  public static formatSustainEntryModeUnkept(account: string, teammate: string): string;

  /**
   * The answer of a reply refused because the kind it would run on has no mode within the teammate's own mode.
   * @param teammate The teammate's name.
   * @param kind The kind's display name.
   * @returns The text.
   */
  public static formatModeCeilingUnkept(teammate: string, kind: string): string;

  /**
   * The answer of a reply refused because the mode prepared for it on another kind no longer stays within the teammate's own mode, which changed since.
   * @param teammate The teammate's name.
   * @param kind The kind's display name.
   * @returns The note.
   */
  public static formatModeCeilingChanged(teammate: string, kind: string): string;

  /**
   * Why an ask or a send wasn't allowed: its teammate's own mode only reads.
   * @param teammate The teammate's name.
   * @param kind The kind's display name.
   * @returns The note.
   */
  public static formatGrantReadOnly(teammate: string, kind: string): string;

  /**
   * Why an ask or a send wasn't allowed: its teammate plans first and its plan isn't approved yet.
   * @param teammate The teammate's name.
   * @param kind The kind's display name.
   * @returns The note.
   */
  public static formatGrantWhilePlanning(teammate: string, kind: string): string;

  /**
   * The answer of a reply refused because Plan first was turned on for its teammate after the reply was prepared to run without it.
   * @param teammate The teammate's name.
   * @param kind The kind's display name.
   * @returns The note.
   */
  public static formatPlanFirstTurnedOn(teammate: string, kind: string): string;

  /**
   * An entry in `formatSustainAllOut` that the reply's chain already tried and whose limit has ended since.
   */
  public static formatSustainEntryTried(account: string): string;

  /**
   * An entry in `formatSustainAllOut` whose account can't reply now, such as one turned off or signed out.
   */
  public static formatSustainEntryUnavailable(account: string): string;

  /**
   * An entry's reset in `formatSustainAllOut`: the account as `formatStoppedAccount` names it and its reset as `formatSustainResetTime` gives it,
   * "Claude · Work resets at 18:00" when `named`, as the list's first entry that is out is, else "Claude · Personal at 21:30"; or that it hasn't
   * said when it resets.
   */
  public static formatSustainEntryReset(account: string, resetsAt: string | null, now: Date, named: boolean): string;

  /**
   * The text of a session reset's divider.
   * @param name The name of the teammate whose session was reset, or `null` for the chat's default teammate.
   * @param by The name of the teammate that reset it, or `null` for the person.
   */
  public static formatSessionReset(name: string | null, by: string | null): string;

  /** Formats the chat's line for a teammate's model, effort and speed set or cleared in a chat, by a teammate or `null` for the person. */
  public static formatMemberSettings(name: string, by: string | null, model: string | null, effort: string | null, speed: string | null, cleared: boolean): string;

  /** Formats the refusal of a teammate's turn setting a teammate's model and effort in another chat. */
  public static formatMemberSettingsOutsideChat(chatId: string): string;

  /** Formats the refusal of a model the teammate's provider doesn't offer, naming the ones it does. */
  public static formatModelNotOffered(provider: string, model: string, offered: readonly string[]): string;

  /** Formats the refusal of an effort the model doesn't offer, naming the ones it does, and saying so when the effort is the teammate's own. */
  public static formatEffortNotOffered(model: string, effort: string, offered: readonly string[], own?: boolean): string;

  /** Formats the refusal of a speed the model doesn't offer, naming the ones it does, and saying so when the speed is the teammate's own. */
  public static formatSpeedNotOffered(model: string, speed: string, offered: readonly string[], own?: boolean): string;

  /**
   * The refusal of a reset meant for a session the teammate has since left, such as one an old failed reply's Start a new session button names.
   * @param chatId The chat.
   * @param nativeSessionId The session the reset was meant for.
   */
  public static formatSessionResetStale(chatId: string, nativeSessionId: string): string;

  /**
   * The refusal of a teammate's session reset in a chat other than its turn's.
   * @param chatId The chat it asked for.
   */
  public static formatSessionResetOutsideChat(chatId: string): string;

  /**
   * Missing membership diagnostic.
   */
  public static formatMemberNotFound(chatId: string, teammateId: string): string;

  /**
   * Change-feed key for a membership pair.
   */
  public static memberEntityId(chatId: string, teammateId: string): string;

  /**
   * Formats the user text and local attachment references.
   * @param text The user text, possibly empty.
   * @param files JSON-encoded name and path records.
   * @returns The prompt, including the data-only file references.
   */
  public static formatAttachmentPrompt(text: string, files: readonly string[]): string;

  /**
   * Adds the line that names the images a turn's model doesn't take.
   * @param prompt The turn's prompt.
   * @param names JSON-encoded names of the images left out.
   * @returns The prompt and the line.
   */
  public static formatImagesLeftOut(prompt: string, names: readonly string[], edits?: ReadonlyMap<string, string>): string;

  /** Writes flags one per line, each with its id. */
  public static formatPersonFlags(flags: readonly PersonFlag[]): string;

  /** Writes what a teammate reads after the person's message: its open flags in the chat, and to remove the one the message answers. */
  public static formatOpenPersonFlags(flags: readonly PersonFlag[], edits?: ReadonlyMap<string, string>): string;

  /** Refuses a flag past the limit, listing the open ones with their ids. */
  public static formatPersonFlagLimit(flags: readonly PersonFlag[]): string;

  /** Refuses to take back a flag that isn't open or isn't the teammate's. */
  public static formatPersonFlagNotFound(flagId: string): string;

  /**
   * Builds a query for one page of a conversation's messages: it adds up their stored sizes from SQLite's record headers, without reading
   * the messages, and reads only those before a length is reached.
   * @param condition Which messages to page, with its values as parameters.
   * @param direction `ASC` to start at the oldest message, or `DESC` at the newest.
   * @returns SQL accepting the condition's values twice, then the limit, where -1 is no limit, then the length in bytes.
   */
  public static formatMessagePageQuery(condition: string, direction: string): string;

  /**
   * Composes the id of a message whose own id can't be read.
   * @param chatId The chat.
   * @param sequence The message's sequence in it.
   * @returns The id.
   */
  public static formatMessagePlace(chatId: string, sequence: number): string;

  /**
   * Builds the bounded query for a panel's matching replies, omitting text details in SQLite.
   * @param panel The panel whose replies to select.
   * @param ascending Whether to read toward newer replies from an after-sequence cursor.
   * @returns SQL accepting conversation id, exclusive before and after sequences, and limit as parameters.
   */
  public static formatReplyPageQuery(panel: ReplyPanel, ascending: boolean): string;

  /**
   * A statement that moves the value at JSON path `from` to `to` in `column` of `table`, in the rows that have it and match every filter column's value.
   * A row that already has `to` keeps its value there, and `from` goes from every such row.
   */
  public static formatRenameJsonField(table: string, column: string, from: string, to: string, filters: Readonly<Record<string, string>>): string;

  /**
   * A statement that removes the value at JSON `path` from `column` of `table`, in the rows that have it, `null` included, and match every
   * filter column's value.
   */
  public static formatRemoveJsonField(table: string, column: string, path: string, filters: Readonly<Record<string, string>>): string;
  /**
   * Composes the message for a path in an approval that holds no text.
   */
  public static formatApprovalContentNotFound(approvalId: string, path: string): string;
  /**
   * Composes the not-found message for an approval.
   */
  public static formatApprovalNotFound(approvalId: string): string;

  /**
   * Composes the not-found message for a TeamRun window that was closed or reloaded.
   */
  public static formatWindowNotFound(windowId: string): string;

  /**
   * Composes the not-found message for a computer-use grant that does not exist or was already revoked.
   */
  public static formatComputerUseGrantNotFound(grantId: string): string;

  /**
   * Names a chat's default teammate as the sender of a message it sends to another chat, as the window names its replies: the kind's display
   * name, then `providerSenderSeparator` and the provider's label, or the kind alone for a provider labelled as its kind.
   * @param kind The provider kind's display name, such as `Codex`.
   * @param label The provider's label, such as `Work`.
   */
  public static formatProviderSender(kind: string, label: string): string;

  /**
   * Composes the conflict message for an approval that is already decided.
   */
  public static formatApprovalNotPending(approvalId: string): string;

  /**
   * Composes the not-found message for a background task.
   */
  public static formatBackgroundTaskNotFound(taskId: string): string;

  /**
   * Composes the log line for a background task whose state couldn't be saved.
   */
  public static formatBackgroundTaskNotSaved(taskId: string, reason: string): string;

  /**
   * Composes the message for a stop the provider refused, with its reason.
   */
  public static formatBackgroundTaskStopFailed(reason: string): string;

  /**
   * Composes the message for a move to the background the provider refused, with its reason.
   */
  public static formatCommandMoveFailed(reason: string): string;

  /**
   * Composes the message for a step that isn't a running command its provider can move to the background.
   */
  public static formatCommandNotMovable(messageId: string, sequence: number): string;

  /**
   * Composes the message for a step whose command had already ended when the move reached it.
   */
  public static formatCommandEnded(messageId: string, sequence: number): string;

  /**
   * Composes a command move result's entry for a command the provider couldn't move: "{command}: {reason}".
   */
  public static formatCommandMoveFailure(command: string, reason: string): string;

  /**
   * Composes the log line for a command step whose move offer couldn't be written to the reply.
   */
  public static formatMovableMarkNotKept(chatId: string, failureKind: string): string;

  /**
   * Composes the log line for a command that moved to the background but whose note naming the mover couldn't be written to the reply.
   */
  public static formatCommandMoveNotRecorded(chatId: string, failureKind: string): string;

  /**
   * Composes the log line for a background task whose note, saying why TeamRun ended it, wasn't saved.
   * @param chatId The chat.
   * @param failureKind The kind of the failure.
   * @returns The line.
   */
  public static formatTaskEndNotRecorded(chatId: string, failureKind: string): string;

  /**
   * Composes the note a reply gets when TeamRun ended a background task it started: "The background task `npm start` ended." and why.
   * @param description What the task is for, which names it, or `null`.
   * @param command The task's command, whose first line names it when it has no description.
   * @param reason Why, as a sentence.
   * @returns The note.
   */
  public static formatTaskEndedNote(description: string | null, command: string, reason: string): string;

  /**
   * Composes the message for a reply that waits on no command that can move to the background.
   */
  public static formatNoMovableCommand(messageId: string): string;

  /**
   * Composes the note of a command moved to the background: "{by} moved the command to the background.", "You" for the person.
   */
  public static formatCommandMoved(by: string | null): string;

  /**
   * Composes the message for a reply that isn't running.
   */
  public static formatReplyNotRunning(messageId: string): string;

  /**
   * Composes the message for a direct report that runs no reply in a chat.
   */
  public static formatNoReportReply(name: string, chatId: string): string;

  /**
   * Composes the log line for a stop the provider refused for a task of a teammate who left, with the task's id and the failure's kind, never
   * its command.
   */
  public static formatTeammateTaskStopFailed(taskId: string, failureKind: string): string;

  /**
   * Composes the not-found message for a draft's file.
   */
  public static formatDraftFileNotFound(name: string): string;

  /**
   * Composes the refusal of a draft save whose revision is no longer the draft's.
   */
  public static formatDraftStale(chatId: string): string;

  /**
   * Composes the log line for a draft's files that could not be removed, naming the conversation by its id's last
   * `loggedIdLength` characters.
   */
  public static formatDraftFilesNotRemoved(chatId: string, reason: string): string;

  /**
   * Composes the log line for an event listener that threw; the hub goes on with the next listener.
   */
  public static formatEventListenerFailed(eventName: string, reason: string): string;

  /**
   * Composes the log line for a cleanup step after a chat's deletion that failed; the deletion stands and the next step runs.
   */
  public static formatDeleteCleanupFailed(reason: string): string;

  /**
   * Composes the log line for a content or cut read that failed, naming its method, path, error code and reason, never the content.
   * @param method The read's method.
   * @param path The path it read.
   * @param code The failure's error code.
   * @param reason The service's own message, or the failure's kind for any other error.
   * @returns The log line.
   */
  public static formatContentReadFailed(method: string, path: string, code: string, reason: string): string;

  /**
   * Composes why a reclaim failed when a count it reads gave no row.
   * @param statement The statement that read the count.
   * @returns The message.
   */
  public static formatCountUnread(statement: string): string;

  /**
   * Composes the log line for a `VACUUM` skipped for want of room for its temporary copy, its write-ahead log or the search index made again.
   * @param needed The bytes each of them needs.
   * @param available The bytes there are for each.
   * @returns The line.
   */
  public static formatVacuumSkipped(needed: number, available: number): string;

  /**
   * Composes the log line for a `VACUUM` skipped because a disk's free space couldn't be read, after which the reclaim gives the pages back in steps.
   * @param reason Why the read failed.
   * @returns The line.
   */
  public static formatVacuumSpaceUnread(reason: string): string;

  /**
   * Composes the log line for a reclaim that couldn't make the search index again, so it stays owed.
   * @param reason Why it failed.
   * @returns The line.
   */
  public static formatMessageTextNotRemade(reason: string): string;

  /**
   * The log's line for a cut of the change feed's copies of messages that failed, with how the database failed.
   */
  public static formatMessageChangesNotCut(reason: string): string;

  /**
   * The log's line for a compaction of the older messages that stopped before its end.
   * @param reason Why it stopped.
   * @returns The line.
   */
  public static formatMessagesNotCompacted(reason: string): string;

  /**
   * Composes why a step wasn't taken on a disk that is nearly full.
   * @param needed The bytes that stay free.
   * @param free The bytes the disk has free.
   * @returns The reason, for the middle of a sentence.
   */
  public static formatDiskRoomShort(needed: number, free: number): string;

  /**
   * Composes the log line for new messages that stay whole until the next start.
   * @param reason What went wrong.
   * @returns The line.
   */
  public static formatMessagesNotShortened(reason: string): string;

  /**
   * Composes the log line for one message whose short form couldn't be made.
   * @param reason What went wrong.
   * @returns The line.
   */
  public static formatMessageNotShortened(reason: string): string;

  /**
   * The log's line for the older messages a compaction kept whole because they couldn't be read.
   * @param count How many there are.
   * @returns The line.
   */
  public static formatMessagesKeptWhole(count: number): string;

  /**
   * The log's line for the copies of messages the change feed keeps, with how many messages are gone or couldn't be read.
   */
  public static formatMessageChangesKept(count: number): string;

  /**
   * Composes the log line for a `VACUUM` that failed, after which the reclaim gives the pages back in steps.
   * @param reason Why it failed.
   * @returns The line.
   */
  public static formatVacuumFailed(reason: string): string;

  /**
   * Composes a byte count in whole megabytes.
   * @param bytes The bytes.
   * @returns The text, such as `512 MB`.
   */
  public static formatMegabytes(bytes: number): string;

  /**
   * Composes one step of a reclaim's vacuum: SQLite's `incremental_vacuum` for a number of free pages.
   * @param pages The free pages the step gives back, at most.
   * @returns The statement.
   */
  public static formatVacuumStep(pages: number): string;

  /**
   * Composes the log line for a reclaim of the space deletes freed that failed; the delete stands, and the next delete or the runtime's next
   * start tries again.
   */
  public static formatSpaceNotReclaimed(reason: string): string;

  /**
   * Composes the log line for a discarded draft that could not be read, naming the conversation by its id's last
   * `loggedIdLength` characters.
   */
  public static formatDraftNotRead(chatId: string, reason: string): string;

  /**
   * Names a failure for a log line by its kind alone: the error's name, and its code when it has one, or the thrown
   * value's type; never its message, which a provider may fill with what it was sent.
   */
  public static formatFailureKind(error: unknown): string;

  /**
   * An error's message, or the thrown value's text when it isn't an error.
   */
  public static messageOf(error: unknown): string;

  /**
   * Names a file removal's failure for a log line: the error's code when it has one, else its name, or the thrown value's type.
   */
  public static formatFailureReason(error: unknown): string;

  /**
   * Names a failed database write for a log line as `formatFailureReason` does, with SQLite's own fixed text for its result code when there
   * is one, such as "database or disk is full". A `SuppressedError`, which a transaction throws when its rollback fails too, as after SQLite
   * rolled it back itself on a full disk, is named by the failure it suppressed. A `DiskRoomException` gives its message, which holds only sizes.
   */
  public static formatDatabaseFailure(error: unknown): string;
  /** What a remote's `HEAD` file holds before the name of the default branch. */
  public static formatRemoteHead(remote: string): string;
  /** Says a clone's push log couldn't be read. */
  public static formatPushLogUnread(folder: string): string;
  /** Says a reply's pushes weren't recorded, and why. */
  public static formatPushesNotRecorded(messageId: string, reason: string): string;
  /** Says the reading of earlier pushes stopped, and why. */
  public static formatEarlierPushesNotRead(reason: string): string;

  /**
   * Names a provider for a log line by its id's last `loggedIdLength` characters, or `noLoggedProvider` without
   * one.
   */
  public static formatLoggedProvider(providerId: string | null): string;

  /**
   * Composes the log line for a reply that ended in an error, with its kind, its provider and the failure's kind.
   */
  public static formatReplyFailed(kind: string, providerId: string | null, failureKind: string): string;

  /**
   * Composes the log line for a sign-in check that failed, with its kind, its provider and the failure's kind.
   */
  public static formatSignInCheckFailed(kind: string, providerId: string, failureKind: string): string;

  /**
   * Composes the log line for an adapter that failed to stop a provider's programs, after the provider changed or at startup, with its kind, its
   * provider and the failure's kind.
   */
  public static formatProviderReleaseFailed(kind: string, providerId: string, failureKind: string): string;

  /**
   * Composes the log line for a found profile folder whose sign-in check failed, with its kind and the failure's kind only.
   */
  public static formatFoundProfileCheckFailed(kind: string, failureKind: string): string;

  /**
   * Composes the not-found message for a conversation.
   */
  public static formatChatNotFound(chatId: string): string;

  /**
   * Composes the not-found message for a message.
   */
  public static formatMessageNotFound(messageId: string): string;

  /**
   * Shows the answer to a posted question in the chat: the question's lines quoted, then the answer.
   * @param question The question's text.
   * @param answer The answer.
   * @returns The message text.
   */
  public static formatQuestionReply(question: string, answer: string, edits?: ReadonlyMap<string, string>): string;

  /**
   * Composes the conflict message for a message that is not a running reply.
   */
  public static formatMessageNotOpen(messageId: string): string;

  /**
   * Composes the internal error for a reply whose message holds no provenance.
   */
  public static formatReplyWithoutProvenance(messageId: string): string;

  /**
   * Composes the internal error for a stored Ready wake without the text it delivers; the chat's wakes are then not settled, and the log says so.
   */
  public static formatReadyWakeWithoutText(wakeId: string): string;

  /**
   * Composes the invalid-parameters message for a relative profile directory.
   */
  public static formatProfileDirNotAbsolute(profileDir: string): string;

  /**
   * Composes the invalid-parameters message for a relative server path.
   */
  public static formatBinaryPathNotAbsolute(binaryPath: string): string;

  /**
   * Composes the invalid-parameters message for a server path given to a provider whose kind doesn't choose one.
   */
  public static formatBinaryPathUnavailable(kind: string): string;

  /**
   * Composes the invalid-parameters message for a server address given to a provider whose kind doesn't take one.
   */
  public static formatServerAddressUnavailable(kind: string): string;


  /**
   * Composes the conflict message for a new profile folder that already exists.
   */
  public static formatProfileFolderExists(label: string, folder: string): string;

  /**
   * Composes the conflict message for a profile folder another provider already uses, naming that provider and the folder.
   */
  public static formatProfileFolderInUse(label: string, folder: string): string;

  /**
   * Composes the invalid-parameters message for a label that leaves no folder name.
   */
  public static formatProfileFolderNameless(label: string): string;

  /**
   * Composes the not-found message for a project.
   */
  public static formatProjectNotFound(projectId: string): string;

  /**
   * Composes the invalid-parameters message for a provider of another kind.
   */
  public static formatProviderMismatch(providerId: string, kind: string): string;

  /**
   * Composes the invalid-parameters message for a person's send that names a kind and no provider.
   */
  public static formatProviderRequired(kind: string): string;

  /**
   * Composes the not-found message for a provider.
   */
  public static formatProviderNotFound(providerId: string): string;

  /**
   * Composes the message refusing a sign-in check, a sign-in or a send on a disabled provider.
   */
  public static formatProviderDisabled(label: string): string;

  /**
   * Composes the message refusing the person's send to a provider that is signed out, in the words the message box uses.
   */
  public static formatProviderNotSignedIn(kind: string): string;

  /**
   * Composes why nothing was installed when the version offered is no longer the one to update to.
   */
  public static formatVersionNotOffered(name: string, version: string): string;

  /**
   * Composes why nothing was installed when the newest version couldn't be read.
   */
  public static formatVersionNotChecked(name: string, version: string): string;

  /**
   * Composes the message refusing a sign-out whose provider's tool still reads it signed in, as through an API key.
   */
  public static formatStillSignedIn(label: string): string;

  /**
   * Composes the message of a keyed provider's sign-out whose check of the profile without the key failed or couldn't read it; the key stays in use.
   */
  public static formatSignOutUnverified(label: string): string;

  /**
   * Composes the checkpoints id of a folder attached to a chat, from a hash of its path, so every chat attached to one folder shares its
   * checkpoints as a project's chats do.
   */
  public static formatAttachedFolderId(hash: string): string;

  /**
   * Composes the reply's note when the folder attached to its chat is missing or can't be read, so the provider didn't start.
   */
  public static formatAttachedFolderMissing(path: string): string;

  /**
   * Composes the reply's note when the folder attached to its chat didn't answer in time, so the provider didn't start.
   */
  public static formatAttachedFolderUnreachable(path: string): string;

  /**
   * Composes the refusal of a folder to attach that is missing, can't be read or didn't answer in time.
   */
  public static formatFolderNotAttached(path: string): string;

  /**
   * Composes the refusal of a folder to add that is missing, can't be read or didn't answer in time.
   */
  public static formatFolderNotAdded(path: string): string;

  /**
   * Composes the log line for a folder no conversation uses that the checkpoints module wasn't told to stop watching.
   */
  public static formatFolderNotReleased(folderId: string, reason: string): string;

  /**
   * Composes the refusal of a folder to attach whose path isn't absolute.
   */
  public static formatFolderNotAbsolute(path: string): string;

  /**
   * Composes the refusal to change a chat's folder while work runs in it, naming each piece of work.
   */
  public static formatChatWorkRunning(change: string, running: readonly string[]): string;

  /**
   * Names a running background task by its command, for {@link formatChatWorkRunning}.
   */
  public static formatRunningCommand(command: string): string;

  /**
   * Names a running TeamRun helper by its description, for {@link formatChatWorkRunning}.
   */
  public static formatRunningHelper(description: string): string;

  /**
   * Composes the refusal to attach a folder to a chat in a project.
   */
  public static formatChatInProject(chatId: string): string;

  /**
   * Composes the reply's note when the project's folder is missing, so the provider didn't start.
   */
  public static formatWorkFolderMissing(path: string): string;

  /**
   * Composes the log line for a check of a project's folder, begun as the project opened, that failed.
   */
  public static formatFolderCheckFailed(path: string, error: string): string;

  /**
   * Composes the reply's note when the check of the project's folder didn't answer before its
   * deadline, so the provider didn't start.
   */
  public static formatWorkFolderUnreachable(path: string): string;

  /**
   * Composes the message refusing a send to a teammate whose provider is disabled.
   */
  public static formatTeammateProviderDisabled(teammate: string, label: string): string;

  /**
   * Explains that TeamRun doesn't install a provider.
   */
  public static formatInstallUnavailable(kind: string): string;

  /**
   * The reason an install failed with when its error gave none.
   */
  public static readonly installFailed: string;
  /**
   * What splits a version into the numbers `ProviderKindVersions` compares: `.`.
   */
  public static readonly versionSeparator: string;
  public static readonly versionPreReleaseSeparator: string;
  public static readonly versionBuildSeparator: string;
  public static readonly versionNumericPart: RegExp;

  /**
   * Composes the argument message for registering a provider twice.
   */
  public static formatKindAlreadyRegistered(kind: string): string;

  /**
   * Composes the not-found message for a provider that is not registered.
   */
  public static formatKindNotRegistered(kind: string): string;

  /**
   * Composes a send's ask title, which names its chat.
   */
  public static formatSendMessageRequest(title: string): string;

  /**
   * Names a responder a send starts with the provider it runs on, its mode's name and, when it plans first, Plan first.
   */
  public static formatSendResponder(name: string, provider: string, mode: string, planFirst: boolean): string;

  /**
   * Names a provider as the Providers page does, its label then its kind, or the kind alone when the label is the kind's name.
   */
  public static formatSendProvider(label: string, kind: string): string;

  /**
   * Composes the conflict message for a conversation whose reply is still open.
   */
  public static formatReplyInProgress(chatId: string): string;

  /**
   * Composes the conflict message for a teammate that can't leave a chat while its own reply there is open.
   */
  public static formatMemberReplyInProgress(chatId: string, teammateId: string, messageId: string): string;

  /**
   * Composes the conflict message for an open reply that can't be read, which may be any member's or provider's: the chat it is in and what to do.
   */
  public static formatUnreadReplyInProgress(chatTitle: string): string;

  /**
   * Composes the conflict message for a reply whose plan doesn't wait for approval.
   */
  public static formatPlanNotAwaitingApproval(messageId: string): string;

  /**
   * Composes the invalid-parameters message for a relative root path.
   */
  public static formatRootPathNotAbsolute(rootPath: string): string;

  /**
   * Composes the text of the error detail appended to a failed reply; one that offers `ReplyAction.RaiseStepLimit` or `ReplyAction.SignIn`
   * shows its own error alone.
   */
  public static formatTurnFailed(error: string): string;
  /**
   * Composes the error detail of a reply that failed in the same resumed session the teammate's last reply failed in, offering a new session.
   */
  public static formatTurnFailedAgain(error: string): string;

  /**
   * Composes the not-found message for a message outside the conversation.
   */
  public static formatMessageNotInChat(messageId: string, chatId: string): string;

  /**
   * Composes the label of the checkpoint taken of a project's folder before a reply.
   * @param replyId The reply's id.
   */
  public static formatCheckpointLabel(replyId: string): string;

  /**
   * Says, in plain words, why a rewind restored no files, by the checkpoints module's preview or restore outcome.
   * @param outcome The outcome's wire value.
   */
  public static formatRestoreRefusal(outcome: string): string;

  /**
   * Composes the log message for a reply whose checkpoint the checkpoints module didn't take.
   */
  public static formatCheckpointNotTaken(replyId: string, failureKind: string): string;
  /**
   * The note of a reply before whose turn the checkpoints module refused or failed to take a checkpoint, naming why; it stands in for
   * `Resources.uncomparedWorkingTree` on that reply.
   * @param reason The capture outcome, such as `TooLarge`, or `checkpointFailedReason`.
   * @returns `checkpointTooLargeNote` for a folder too large, else the note with the reason in plain words.
   */
  public static formatCheckpointNotTakenNote(reason: string): string;

  /**
   * Composes the log message for a reply whose changes the checkpoints module couldn't compare.
   */
  public static formatChangesNotCompared(replyId: string, failureKind: string): string;

  /**
   * Renders a query as a case-insensitive LIKE pattern with its wildcards escaped.
   * @param query The text to find.
   * @returns The pattern.
   */
  public static formatLikePattern(query: string): string;

  /**
   * Renders the SQL condition that a message is settled: it isn't pending, running or waiting for an approval.
   *
   * @param row The message row's name in the statement, such as `new`.
   * @returns The condition.
   */
  public static formatSettled(row: string): string;

  /**
   * Renders the SQL condition for a Completed provider reply with valid JSON, the condition the last-reply index covers, so `json_extract` never reads
   * a row whose JSON isn't valid.
   * @param row The message row's name in the statement, or null for the table's own columns.
   * @returns The condition.
   */
  public static formatFinishedReply(row: string | null): string;

  /**
   * Renders the SQL condition that a message row's JSON holds a `SubAgent` detail, the condition `IX_messages_chatId_sequence_subAgents` indexed
   * before `messageFacts`, kept for the migrations.
   * @param row The message row's name in the statement, or null for the table's own columns.
   * @returns The condition.
   */
  public static formatHasSubAgent(row: string | null): string;

  /**
   * Renders the SQL condition that a message row's JSON may hold a `SubAgent` detail still running, the condition
   * `IX_messages_chatId_sequence_runningSubAgents` indexed before `messageFacts`, kept for the migrations; it also holds while the reply itself
   * runs, so the details decide.
   * @param row The message row's name in the statement, or null for the table's own columns.
   * @returns The condition.
   */
  public static formatMayRunSubAgent(row: string | null): string;

  /**
   * Renders the SQL condition that a message row's JSON names attachments, the condition `IX_messages_chatId_sequence_attachments` indexed before
   * `messageFacts`, kept for the migrations.
   * A row whose JSON isn't valid counts too.
   * @param row The message row's name in the statement, or null for the table's own columns.
   * @returns The condition.
   */
  public static formatHasAttachments(row: string | null): string;

  /**
   * Renders the SQL condition that a message row's JSON reports usage, the condition `IX_messages_chatId_teammateId_usage` indexed before
   * `messageFacts`, kept for the migrations; never a row whose JSON isn't valid.
   * @param row The message row's name in the statement, or null for the table's own columns.
   * @returns The condition.
   */
  public static formatHasUsage(row: string | null): string;

  /**
   * Renders the statement that selects the chats of the rows a search of `messageText` finds and of the open replies, each with those rows.
   * @param rows The statement that selects the found rowids.
   * @returns The statement.
   */
  public static formatChatsFound(rows: string): string;

  /**
   * Renders the SQL condition that a message row's JSON holds a `Plan` detail, the condition `IX_messages_chatId_sequence_plans` indexed before
   * `messageFacts`, kept for the migrations.
   * @param row The message row's name in the statement, or null for the table's own columns.
   * @returns The condition.
   */
  public static formatHasPlanDetail(row: string | null): string;

  /**
   * Renders the SQL condition that a message row's JSON names file changes or a file path, the condition `IX_messages_chatId_sequence_written`
   * indexed before `messageFacts`, kept for the migrations.
   * @param row The message row's name in the statement, or null for the table's own columns.
   * @returns The condition.
   */
  public static formatHasWrites(row: string | null): string;

  /**
   * Renders the SQL expression for a message row's text details joined by spaces, or null when its JSON isn't valid.
   * @param row The message row's name in the statement, such as `new`.
   * @returns The expression.
   */
  public static formatMessageText(row: string): string;

  /**
   * Renders a text as one FTS5 phrase, its double quotes doubled, so its words and symbols are matched as written.
   * @param query The text to find.
   * @returns The phrase.
   */
  public static formatMatchPhrase(query: string): string;

  /**
   * Renders a text as a GLOB pattern that finds it anywhere, each character that folds with others as a bracket of its fold class,
   * and each GLOB special in brackets, so it matches case-insensitively as the trigram index does.
   * @param query The text to find.
   * @returns The pattern.
   */
  public static formatGlobPattern(query: string): string;

  /**
   * Gives every character up to `lastFoldedCodePoint` that folds with a character, from a table made on the first call: a
   * character folds to the lower case of its upper case, or to its own lower case when its upper case is more than one character,
   * so the final sigma folds with the sigma, the sharp s with the capital sharp s and a titlecase digraph with its two other cases.
   * @param character The character, one code point.
   * @returns The characters that fold with it, itself among them; itself alone when none does.
   */
  public static foldClassOf(character: string): string;

  /**
   * Renders the part of a text around the first match of a query, whitespace collapsed, with an ellipsis where the text
   * goes on.
   * @param text The text.
   * @param query The text to find in it, whitespace as it was typed and characters folded as `foldClassOf` does; without a match, the snippet
   * starts where the text does.
   * @returns The snippet.
   */
  public static formatSnippet(text: string, query: string): string;

  /**
   * Says that a chat's move into a project was refused, naming the paths the project already holds.
   * @param paths The clashing paths, relative to the chat's folder.
   * @returns The refusal.
   */
  public static formatMoveClash(paths: readonly string[]): string;

  /**
   * Says that a chat's move into a project was refused, naming the links that would point elsewhere once moved.
   * @param paths The links, relative to the chat's folder.
   * @returns The refusal.
   */
  public static formatMoveLinks(paths: readonly string[]): string;

  /**
   * Says that a chat's move or delete was refused because its folder no longer holds the files the caller counted.
   * @param expected The files the caller counted.
   * @param files The files the folder holds now.
   * @returns The refusal.
   */
  public static formatChatFilesChanged(expected: number, files: number): string;

  /**
   * The log line of a move that failed with copies it couldn't remove from the project, which the person removes by hand.
   * @param chatId The conversation id.
   * @param paths The copies left, in the order the removal tried them.
   * @returns The line.
   */
  public static formatMoveCopiesKept(chatId: string, paths: readonly string[]): string;

  /**
   * The log line of an answer to a posted question that couldn't be sent.
   * @param chatId The conversation id.
   * @param reason The failure's name.
   * @returns The line.
   */
  public static formatQuestionReplyNotSent(chatId: string, reason: string): string;

  /**
   * The log line of a project's checkpoints that weren't counted.
   * @param projectId The project id.
   * @param reason Why, in plain words or by the failure's name.
   * @returns The line.
   */
  public static formatProjectCheckpointsUncounted(projectId: string, reason: string): string;

  /**
   * The log line of a forgotten project's checkpoints that were kept.
   * @param projectId The project id.
   * @param reason Why, in plain words or by the failure's name.
   * @returns The line.
   */
  public static formatProjectCheckpointsKept(projectId: string, reason: string): string;

  /**
   * The log line of a chat folder that was kept.
   * @param chatId The conversation id.
   * @param reason Why, in plain words or by the failure's name.
   * @returns The line.
   */
  public static formatChatFolderKept(chatId: string, reason: string): string;

  /**
   * The log line of a chat's scratch folder that couldn't be removed.
   * @param chatId The conversation id.
   * @param reason The failure's name.
   * @returns The line.
   */
  public static formatScratchFolderKept(chatId: string, reason: string): string;

  /**
   * The log line of an item of a chat's scratch folder that the trash didn't take; it never names the item.
   * @param chatId The conversation id.
   * @param reason The failure's name.
   * @returns The line.
   */
  public static formatScratchItemNotMoved(chatId: string, reason: string): string;

  /**
   * The log line of the cleanup rules followed by themselves.
   * @param cleaned The number of chats cleaned.
   * @param kept The number of chats left, or cleaned only in part.
   * @returns The line.
   */
  public static formatScratchRulesFollowed(cleaned: number, kept: number): string;

  /**
   * The log line of the cleanup rules that couldn't be followed by themselves.
   * @param reason The failure's name.
   * @returns The line.
   */
  public static formatScratchRulesFailed(reason: string): string;

  /**
   * The log line for a rewind's restore that outlived its deadline, once it ends.
   * @param chatId The conversation id.
   * @param outcome How it ended: the checkpoints module's outcome or the failure's kind.
   * @returns The line.
   */
  public static formatLateRestoreEnded(chatId: string, outcome: string): string;

  /**
   * The log line when a provider could not close the sessions a deleted chat kept open between turns.
   * @param kind The provider kind.
   * @param reason Why, by the failure's name.
   * @returns The line.
   */
  public static formatKeptSessionsNotClosed(kind: string, reason: string): string;

  /**
   * The log line of files that go with an earlier delete and couldn't all be removed at a start.
   * @param reason Why, by the failure's name.
   * @returns The line.
   */
  public static formatOwedFilesNotRemoved(reason: string): string;

  /**
   * The log line of a start that couldn't read which folders and checkpoints go with an earlier delete, so it removed none.
   * @param reason The failure's name.
   * @returns The line.
   */
  public static formatOwedFoldersNotRead(reason: string): string;

  /**
   * The log line of a start whose shared images couldn't be cleaned, so the start went on without it.
   * @param reason The failure's name.
   * @returns The line.
   */
  public static formatSharedImagesNotCleaned(reason: string): string;

  /**
   * The log line of a shared image the system wouldn't remove yet, such as one a page still has open, which stays until a later clean.
   * @param name The copy's file name.
   * @param reason The failure's name.
   * @returns The line.
   */
  public static formatSharedImageNotRemoved(name: string, reason: string): string;

  /**
   * Describes a project operation conflict.
   * @param root The occupied project root.
   * @returns The conflict message.
   */
  public static formatProjectBusy(root: string): string;

  /**
   * Describes a project operation refused while only a restore that outlived its deadline holds the root.
   * @param root The held project root.
   * @returns The conflict message.
   */
  public static formatRestoreFinishing(root: string): string;

  /**
   * Composes the prompt of the first message after a rewind: the kept transcript, then the message, said by the user or sent from another chat.
   * @param fromPerson Whether the person wrote the message, rather than a teammate of another chat.
   */
  public static formatTranscriptPreamble(transcript: string, text: string, fromPerson: boolean, edits?: ReadonlyMap<string, string>): string;

  /**
   * Composes the text of the file-change detail read from the working tree.
   */
  public static formatWorkingTreeChanges(names: string): string;

  /**
   * Composes the note that a reply's commands ran in the named folders, outside the chat's folder, where they may have changed files
   * they didn't name.
   */
  public static formatCommandsOutsideFolders(folders: string): string;

  /**
   * Composes the note that a reply's commands ran outside the chat's folder, where they may have changed files they didn't name; the
   * chat's folder is named when the outside folders are too long to name.
   */
  public static formatCommandsOutsideFolder(folder: string): string;

  /**
   * Composes the text of a reply's step that lists the images its steps name in the chat's folder that changed after its turn began, when the folder
   * wasn't compared after it.
   */
  public static formatDatedImages(names: string): string;
  /**
   * Composes the text of a reply's step that lists the files its commands named and changed outside the chat's folder.
   */
  public static formatCommandWrites(names: string): string;

  /**
   * Composes the text of a reply's note that lists the files that changed in the chat's folder while the reply ran but none of its tools
   * did, which its changes leave out: the first `outsideChangesShown` names, then how many more.
   */
  public static formatOutsideChanges(names: readonly string[]): string;

  /**
   * Composes the file lines of a unified diff, with `/dev/null` for the side where the file didn't exist.
   */
  public static formatDiffFiles(from: string | null, to: string | null): string;

  /**
   * Composes a unified diff's hunk line, from the 0-based first line and the count of lines of the old text and of the new.
   */
  public static formatDiffHunk(oldFirst: number, oldCount: number, newFirst: number, newCount: number): string;

  /**
   * Composes the unified diff of a file added whole.
   */
  public static formatAddedFileDiff(path: string, lines: readonly string[]): string;

  /**
   * Composes the file name of a stored image.
   */
  public static formatImageFileName(messageId: string, sequence: number, extension: string): string;

  /**
   * Composes the invalid-parameters message for a decision option the approval does not offer.
   */
  public static formatAnswersMismatch(approvalId: string): string;
  public static formatUnknownDecisionOption(approvalId: string, optionId: string): string;

  /**
   * Composes the message for a method the protocol does not define.
   */
  public static formatUnknownMethod(method: string): string;
}

/**
 * The migration that creates the initial schema: the record tables with an id, a JSON column, and
 * timestamps beside their indexed columns, declared against the protocol models so column names
 * follow property names. Projects also carry their unique `rootPath`. The change feed's table
 * belongs to the foundation Data packages.
 */
export declare class InitialMigration extends SqlMigration {
  /**
   * Initializes the migration with `Resources.initialMigrationId`.
   */
  public constructor();

  /**
   * Declares the tables, keys, and indexes.
   * @param builder The builder that collects them.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * The migrations of this version of TeamRun, in id order.
 */
export declare class MigrationCatalog {
  /**
   * Every migration, oldest first.
   */
  public static readonly all: readonly SqlMigration[];
}

/**
 * The bookkeeping of one running reply: its abort signal, the cancellation flag, and the decision
 * the turn may be waiting for. A reply whose work outlives its turn, such as a sub-agent or a background
 * task, keeps its decisions open past the turn's close until that work ends.
 */
export declare class ActiveRun {
  /**
   * Id of the reply message the run produces.
   */
  public readonly messageId: string;

  /**
   * Initializes the run.
   * @param messageId Id of the reply message; must not be blank.
   * @throws ArgumentException when the id is blank.
   */
  public constructor(messageId: string);

  /**
   * The signal the adapter watches; aborted by `cancel`.
   */
  public get signal(): AbortSignal;

  /**
   * Reads when the reply started, keeping the first start, so that a card asked before its turn and the turn itself give the reply one start.
   * @param now The time to record when the reply hasn't started yet, in ISO 8601.
   * @returns The reply's first start, in ISO 8601.
   */
  public startOnce(now: string): string;

  /**
   * True once {@link cancel} or {@link cancelAfterTurn} was called.
   */
  public get isCancelled(): boolean;

  /**
   * The stop that ended the reply, or null when none did or it isn't known.
   */
  public get stop(): ReplyStop | null;

  /**
   * Records the stop that ends the reply, called before {@link cancel}; the first one stays.
   * @param stop The stop.
   */
  public noteStopper(stop: ReplyStop): void;

  /**
   * True once {@link cancel} was called after {@link afterTurn}, so the stop came after the provider's turn returned.
   */
  public get isStoppedAfterTurn(): boolean;

  /**
   * True while `awaitDecision` is pending.
   */
  public get isAwaitingDecision(): boolean;

  /**
   * The note the reply ends with once its turn is cancelled, as {@link noteStop} kept it, or null.
   */
  public get stopNote(): string | null;

  /**
   * Keeps the note the reply ends with once its turn is cancelled, written by the reply's own run so no later write of the reply drops it.
   * @param note The note.
   */
  public noteStop(note: string): void;

  /**
   * True until the run's decisions close: at {@link close}, unless {@link keepOpen} came first, and then at
   * {@link release} or {@link cancel}.
   */
  public get isOpen(): boolean;

  /**
   * Settles once the run's decisions close.
   */
  public get released(): Promise<void>;

  /**
   * Settles once the run first waits on a decision, so the replies queued behind it in its chat need not wait for the person's answer.
   */
  public get asked(): Promise<void>;

  /**
   * Registers one independently addressable approval decision.
   * @param approvalId The nonblank approval id; must not already be pending.
   * @returns The pending decision: the parameters the user decided with.
   * @throws ArgumentException when the identifier is blank.
   * @throws ServiceException when the run is closed or cancelled, or the identifier is already pending.
   */
  public awaitDecision(approvalId: string): Promise<ApprovalDecideParams>;

  /**
   * Checks whether this run is waiting for the named approval.
   * @param approvalId The approval identifier.
   * @returns Whether a live decision exists for the identifier.
   */
  public hasDecision(approvalId: string): boolean;

  /**
   * Resolves only the pending decision `params` names, with `params`.
   * @param params The decision: the approval, the chosen option and any answers.
   * @returns `true` when a decision was pending, `false` otherwise.
   */
  public decide(params: ApprovalDecideParams): boolean;

  /**
   * Rejects only the named pending decision, with a `Conflict` `ServiceException` whose argument is the
   * approval's id, and leaves the run and its other decisions as they are.
   * @param approvalId The approval identifier.
   * @returns `true` when a decision was pending, `false` otherwise.
   */
  public withdraw(approvalId: string): boolean;

  /**
   * Gives a signal for the work after the turn, such as reading what it changed, which only a cancel from now on
   * aborts, so a turn the person stopped still gets that work.
   * @returns The signal, which a later call replaces.
   */
  public afterTurn(): AbortSignal;

  /**
   * Keeps the decisions open past the next {@link close}, for the work that outlives the turn, until
   * {@link release} or {@link cancel}; does nothing once the run is cancelled.
   * @param stopAfterTurn How {@link cancelAfterTurn} stops that work.
   */
  public keepOpen(stopAfterTurn: () => Promise<void>): void;

  /**
   * Marks the run cancelled, rejects every pending decision, also one {@link keepOpen} kept, and aborts the signal and the one
   * {@link afterTurn} gave.
   */
  public cancel(): void;

  /**
   * Cancels a run that {@link keepOpen} kept past its turn: marks it cancelled, rejects every pending decision and refuses later ones, and
   * stops the work that outlives the turn as {@link keepOpen} was told; the run stays open until that work ends, so a later call tries again.
   * @returns Once the stop has been asked for.
   * @throws The stop's error when it is refused.
   */
  public cancelAfterTurn(): Promise<void>;

  /**
   * Closes the turn: aborts the signal, with a `ReplyEndedException` as its reason unless {@link cancel} came first, and, unless {@link keepOpen} came first, closes the decisions as {@link release} does.
   * Does not mark a completed run as user-cancelled; safe to call repeatedly.
   */
  public close(): void;

  /**
   * Closes the decisions: rejects every pending one, and later ones, with a `Conflict` `ServiceException` whose argument
   * is the message id, and settles {@link released}. Safe to call repeatedly.
   */
  public release(): void;
}

/**
 * A Noldova Desktop permission request as a reply shows it: its action, its title, and a payload with the requesting module,
 * the subject, the risk and the details, which holds no secret's value.
 */
export declare class PermissionAsk {
  /**
   * The request's action, such as `teamrun.deleteChat`.
   */
  public readonly action: string;
  /**
   * One line that tells the person what the agent wants to do.
   */
  public readonly title: string;
  /**
   * The module, the subject, the risk and the details, for the window.
   */
  public readonly payload: JsonValue;
  /**
   * Whether the base remembers the person's allowing for the chat, so the approval offers Allow in this chat instead of Allow once.
   */
  public readonly remembersInChat: boolean;
  /**
   * The module's label for the option the base remembers, such as `Allow for this chat`, offered between Allow once and Deny; `null` for none.
   */
  public readonly allowAlwaysLabel: string | null;
  /**
   * The module's label for doing it oneself, such as `I'll type it myself`, offered after Deny; `null` for none.
   */
  public readonly takeOverLabel: string | null;
  /**
   * The request's id: the base's `PermissionQuestion.id`, which its `PermissionRecord.id` matches, or a new id.
   */
  public readonly id: string;
  /**
   * Whether the card offers Allow once; false for a request that offers only the module's Allow always, such as the Browser's ask to open a
   * site the project hasn't allowed.
   */
  public readonly offersAllowOnce: boolean;

  /**
   * Whether the module marks the request's resource as one the session opened itself, acting inside the folder the app bound to the session,
   * such as the chat's own terminal whose current folder lies there, as Noldova Desktop's `isSessionOwned` says; it says nothing about what
   * the action may read or change. False by default.
   */
  public readonly isSessionOwned: boolean;

  /**
   * Initializes the ask.
   * @param action The action; must not be blank.
   * @param title The title; must not be blank.
   * @param payload The payload.
   * @param remembersInChat Whether the base remembers the allowing for the chat.
   * @param allowAlwaysLabel The module's allow-always label, or `null`; must not be blank.
   * @param takeOverLabel The module's take-over label, or `null`; must not be blank.
   * @param id The request's id; a new id by default.
   * @param offersAllowOnce Whether the card offers Allow once; true, the default.
   * @param isSessionOwned Whether the module marks the request's resource as the session's own inside its folder; false, the default.
   * @throws ArgumentException when a text or a label is blank, or when the ask offers no way to allow: no Allow once, no allowing in the
   * chat and no allow-always label.
   */
  public constructor(action: string, title: string, payload: JsonValue, remembersInChat: boolean, allowAlwaysLabel?: string | null,
    takeOverLabel?: string | null, id?: string, offersAllowOnce?: boolean, isSessionOwned?: boolean);
}

/**
 * A provider's request for permission during a turn, as the adapter reports it: the provider's own
 * request id and kind, TeamRun's classification, a summary, the payload, and the options offered.
 */
export declare class ApprovalAsk {
  /**
   * The provider's id of the request.
   */
  public readonly providerRequestId: string;
  /**
   * TeamRun's classification for rendering.
   */
  public readonly kind: ApprovalKind;
  /**
   * The provider's own kind, verbatim.
   */
  public readonly nativeKind: string;
  /**
   * One line for the user.
   */
  public readonly summary: string;
  /**
   * The provider's payload, verbatim.
   */
  public readonly payload: JsonValue;
  /**
   * The options the provider offers; a copy.
   */
  public readonly options: readonly ApprovalOption[];
  /**
   * Whether the summary holds the whole request, character for character: every input, line break, space and hidden character, and no
   * reason or sub-agent beside it. The folder of a Codex command is in the payload alone. `false` whenever the adapter can't tell.
   */
  public readonly isSummaryWhole: boolean;
  /**
   * What the approval shows once the request has ended, for a call that types text; `null` for every other call.
   */
  public readonly hidden: HiddenRequest | null;

  /**
   * Initializes the ask.
   * @param providerRequestId The provider's request id; must not be blank.
   * @param kind TeamRun's classification.
   * @param nativeKind The provider's kind; must not be blank.
   * @param summary One line for the user; must not be blank.
   * @param payload The provider's payload.
   * @param options The offered options; at least one.
   * @param isSummaryWhole Whether the summary holds the whole request, character for character; `false`, the default, when that isn't known.
   * @param hidden What the approval shows once the request has ended; `null`, the default, when nothing is hidden.
   * @throws ArgumentException when a text is blank or there are no options.
   */
  public constructor(
    providerRequestId: string,
    kind: ApprovalKind,
    nativeKind: string,
    summary: string,
    payload: JsonValue,
    options: readonly ApprovalOption[],
    isSummaryWhole?: boolean,
    hidden?: HiddenRequest | null);
}

/**
 * A provider's questions for the user during a turn, as the adapter reports them: the provider's own
 * request id and kind, and the questions in the order asked.
 */
export declare class QuestionAsk {
  /**
   * The provider's id of the request.
   */
  public readonly providerRequestId: string;
  /**
   * The provider's own kind, verbatim.
   */
  public readonly nativeKind: string;
  /**
   * The questions; a copy.
   */
  public readonly questions: readonly ApprovalQuestion[];
  /**
   * The first question's text, which the question's approval shows as its summary.
   */
  public readonly summary: string;
  /**
   * The description of the sub-agent that asks, or `null` when the reply's own agent asks.
   */
  public readonly subAgent: string | null;

  /**
   * Initializes the ask.
   * @param providerRequestId The provider's request id; must not be blank.
   * @param nativeKind The provider's kind; must not be blank.
   * @param questions The questions; at least one.
   * @param subAgent The description of the sub-agent that asks; `null` by default, for the reply's own agent.
   * @throws ArgumentException when a text is blank or there are no questions.
   */
  public constructor(providerRequestId: string, nativeKind: string, questions: readonly ApprovalQuestion[], subAgent?: string | null);
}

/**
 * A listener's registration with an `EventHub`; disposing it stops the delivery.
 */
export declare class EventSubscription implements Disposable {
  /**
   * Initializes the subscription over the hub's listener set.
   * @param listeners The hub's listeners.
   * @param listener The registered listener.
   */
  public constructor(listeners: Set<IEventListener>, listener: IEventListener);

  /**
   * True until disposed.
   */
  public get isActive(): boolean;

  /**
   * Removes the listener.
   */
  public [Symbol.dispose](): void;
}

/**
 * The version of a provider's program that is installed and the one an install would bring now.
 */
export declare class ProviderKindVersions {
  /**
   * Both versions unknown.
   */
  public static readonly unknown: ProviderKindVersions;

  /**
   * The installed version, or `null` when it isn't installed or its version can't be read.
   */
  public readonly installed: string | null;
  /**
   * The version an install would bring now, or `null` when it can't be read.
   */
  public readonly latest: string | null;
  /**
   * What the person should know about how TeamRun runs the installed program, or `null`; the installation's `notice` while it's `Installed`.
   */
  public readonly notice: string | null;
  /**
   * Whether the version an install would bring was withdrawn, as npm marks a deprecated one; `update` is then `null`.
   */
  public readonly isWithdrawn: boolean;

  /**
   * Initializes the versions.
   * @param installed The installed version, or `null`.
   * @param latest The version an install would bring now, or `null`.
   * @param notice What the person should know about how TeamRun runs the installed program, or `null`, the default.
   * @param isWithdrawn Whether `latest` was withdrawn; `false` by default.
   */
  public constructor(installed: string | null, latest: string | null, notice?: string | null, isWithdrawn?: boolean);

  /**
   * `latest` when both are known and it is newer than `installed` by semantic versioning's precedence: their dot-separated release numbers in order, each
   * missing one as 0, then a version without a pre-release (after `-`) above the same release with one, pre-release parts compared in order, numbers by
   * value and below words, words by their characters, and more parts above fewer; build metadata after `+` is ignored; or when `installed` can't be read, so an install a quit cut short can be repaired; otherwise `null`, so an
   * installed version newer than `latest` offers no downgrade.
   */
  public get update(): string | null;
}

/**
 * A version's release and pre-release, read as semantic versioning reads them.
 */
export declare class SemanticVersion {
  /**
   * The dot-separated release numbers, such as `1.19.6`.
   */
  public readonly release: string;
  /**
   * The pre-release after the first `-`, such as `beta.1`, or `null` when there is none.
   */
  public readonly preRelease: string | null;

  /**
   * Initializes the version.
   * @param release The release numbers.
   * @param preRelease The pre-release, or `null`.
   */
  public constructor(release: string, preRelease: string | null);

  /**
   * The release's first number, as written.
   */
  public get major(): string;

  /**
   * Reads a version, leaving out its build metadata after `+`.
   * @param version The version, such as `2.1.211-beta.1+build.7`.
   * @returns The version's release and pre-release.
   */
  public static parse(version: string): SemanticVersion;

  /**
   * Compares this version with another by semantic versioning's precedence: their release numbers in order, each missing one as 0, then a version
   * without a pre-release above the same release with one, pre-release parts compared in order, numbers by value and below words, words by their
   * characters, and more parts above fewer.
   * @param other The other version.
   * @returns 1 when this version is newer, -1 when it is older, and 0 when they have the same precedence.
   */
  public compareTo(other: SemanticVersion): number;
}

/**
 * What a plan read found: the windows and, when the same read names it, the plan.
 */
export declare class PlanReading {
  /**
   * The windows the provider reported, each once.
   */
  public readonly windows: readonly PlanWindow[];
  /**
   * The plan's code as the provider names it, such as Copilot's `planTier`, or `null` when the read named none.
   */
  public readonly plan: string | null;

  /**
   * Initializes the reading.
   * @param windows The windows, copied.
   * @param plan The plan's code, or `null`; defaults to `null`.
   */
  public constructor(windows: readonly PlanWindow[], plan?: string | null);
}

/**
 * What a sign-in check observed.
 */
export declare class SignInCheck {
  /**
   * The observed status.
   */
  public readonly authStatus: AuthStatus;
  /**
   * The observed identity, or `null` when none was reported.
   */
  public readonly identity: ProviderIdentity | null;
  /**
   * The observed harness version, or `null`.
   */
  public readonly harnessVersion: string | null;
  /**
   * The check's error, or `null` when it succeeded.
   */
  public readonly error: string | null;
  /**
   * Whether the provider has no sign-in and answers without one, so `AuthStatus.LoggedIn` stands for no sign-in that a sign-out could have left.
   */
  public readonly runsWithoutSignIn: boolean;

  /**
   * Initializes the check.
   * @param authStatus The observed status.
   * @param identity The observed identity, or `null`.
   * @param harnessVersion The observed harness version, or `null`.
   * @param error The check's error, or `null`.
   * @param runsWithoutSignIn Whether the provider has no sign-in and answers without one; `false` by default.
   */
  public constructor(authStatus: AuthStatus, identity: ProviderIdentity | null, harnessVersion: string | null, error: string | null,
    runsWithoutSignIn?: boolean);

  /**
   * The status of the provider's own sign-in alone: `AuthStatus.LoggedOut` when it runs without one, otherwise the observed status.
   */
  public get ownStatus(): AuthStatus;
}

/**
 * Where a kind's profile folders may be on this computer, and the entry names that make a folder one of them.
 */
export declare class ProfileSearch {
  /**
   * The folders to look in, each with the folders beside it whose names start with its name.
   */
  public readonly folders: readonly string[];
  /**
   * The names of files or folders a profile folder of the kind holds; a folder that holds none of them isn't one.
   */
  public readonly entries: readonly string[];
  /**
   * The folders that are never a profile folder of the kind, even when they hold an entry, such as a folder the kind keeps beside its profiles.
   */
  public readonly skipped: readonly string[];

  /**
   * Initializes the search.
   * @param folders The folders to look in, each an absolute path; none for a kind found only in TeamRun's own profiles folder.
   * @param entries The entry names, at least one.
   * @param skipped The folders never offered, each an absolute path; none by default.
   * @throws ArgumentException when a folder or a skipped folder isn't absolute, or when `entries` is empty or holds a blank name.
   */
  public constructor(folders: readonly string[], entries: readonly string[], skipped?: readonly string[]);
}

/**
 * The command a teammate's instructions name for reaching other chats, and what its turn needs to run it.
 */
export declare class TeammateCommand {
  /**
   * The app's command and the module's, such as `teamrun teamrun`, that the note's commands begin with.
   */
  public readonly words: string;
  /**
   * The variables the turn's processes get so that the command runs, such as a `PATH` that leads with the command's folder.
   */
  public readonly environment: Readonly<Record<string, string>>;

  /**
   * Initializes the command.
   * @param words The command's words.
   * @param environment The variables the turn needs; none by default.
   */
  public constructor(words: string, environment?: Readonly<Record<string, string>>);
}

/**
 * TeamRun's tools for one turn: the host that lists and calls them in process, the tools a provider runs without asking, and the
 * member's endpoint, which every provider reaches the tools through.
 */
export declare class TurnTools {
  /**
   * Lists and calls the tools in the member's latest open agent session, so that a provider which keeps its session across turns,
   * as Claude does, reaches each later turn's session, a wake's included; with none open, a listing fails as `Unavailable` and a call
   * answers `Unavailable (teamrun.noRunningTurn)`.
   */
  public readonly host: IMcpToolHost;
  /** The tools a provider runs without asking the person, copied on construction. */
  public readonly approvedTools: readonly string[];
  /** TeamRun's MCP endpoint for this turn's member, for a provider that takes it over HTTP; null while the endpoint isn't serving. */
  public readonly endpoint: McpEndpoint | null;

  /**
   * Initializes the tools.
   * @param host The member's host.
   * @param approvedTools The tools a provider runs without asking the person.
   * @param endpoint The member's endpoint; none by default.
   */
  public constructor(host: IMcpToolHost, approvedTools: readonly string[], endpoint?: McpEndpoint | null);

  /** Settles once the turn's endpoint has first listed the tools, which is when the provider's MCP client has connected to TeamRun's server. */
  public get listed(): Promise<void>;

  /** Whether the turn's endpoint has listed the tools yet, as `listed` settling says. */
  public get isListed(): boolean;

  /** Settles with the error once listing the tools to the turn has failed, which is when the provider's MCP client can't take them. */
  public get failed(): Promise<unknown>;

  /** Settles `listed`; later calls do nothing. */
  public markListed(): void;

  /**
   * Settles `failed` with the error that listing the tools gave; later calls do nothing.
   * @param error The error.
   */
  public markFailed(error: unknown): void;

  /**
   * Follows the calls the turn's agent makes to TeamRun's tools.
   * @param follower Called with each call's tool and whole input, before the call is checked, asked about or run.
   */
  public followCalls(follower: (name: string, input: JsonObject) => void): void;

  /**
   * Tells the followers of a call that arrived. The input is kept nowhere.
   * @param name The tool.
   * @param input The call's input.
   */
  public noteCall(name: string, input: JsonObject): void;

  /**
   * Moves a kept token to this turn's endpoint session, as `McpEndpoint.adopt` does.
   * @param token The kept token.
   * @returns Whether the token moved; false with no endpoint, or when the endpoint refuses it.
   */
  public adopt(token: string): boolean;
}

/**
 * The image a tool call returned, which its step stores.
 */
export declare class ToolCallImage {
  /**
   * The image as base64 data.
   */
  public readonly data: string;
  /**
   * The image's media type, such as `image/png`.
   */
  public readonly mediaType: string;

  public constructor(data: string, mediaType: string);
}

/**
 * The permission request that decided a tool call, as Noldova Desktop's `PermissionRecord` gives it.
 */
export declare class ToolCallPermission {
  /**
   * The request's id.
   */
  public readonly id: string;
  /**
   * The request's risk, such as `Low`.
   */
  public readonly risk: string;
  /**
   * How the request was decided, such as `AllowedOnce`.
   */
  public readonly decision: string;
  /**
   * Whether the decision was remembered for later calls.
   */
  public readonly isRemembered: boolean;

  public constructor(id: string, risk: string, decision: string, isRemembered: boolean);
}

/**
 * What one tool call kept for its step in the reply and not for the agent: fields to add to the step's payload, and an image to store
 * with it. The step is the reply's first step not yet given a record whose payload names the same `servedTool` and, when it keeps it,
 * the same `servedInput`: the tool TeamRun's MCP server served and its input, which the providers' readers add to such a call's step.
 */
export declare class ToolCallRecord {
  /**
   * The tool's name as TeamRun's MCP server serves it, such as `browser_click`.
   */
  public readonly tool: string;
  /**
   * The call's input.
   */
  public readonly input: JsonObject;
  /**
   * The fields to add to the step's payload.
   */
  public readonly fields: JsonObject;
  /**
   * The image to store with the step, as base64 data and its media type, or null.
   */
  public readonly image: ToolCallImage | null;
  /**
   * The permission request that decided the call, as Noldova Desktop's `PermissionRecord` gives its `id`, `risk`, `decision` and `isRemembered`,
   * or null when the call raised none. The step's payload keeps it as `permission`, with `isAsked`, whether the reply showed a card for it.
   */
  public readonly permission: ToolCallPermission | null;

  /**
   * Initializes the record.
   * @param tool The tool's name; not blank.
   * @param input The call's input.
   * @param fields The fields to add to the step's payload.
   * @param image The image to store with the step, or null, the default.
   * @param permission The permission request that decided the call, or null, the default.
   * @throws ArgumentException when the tool's name is blank.
   */
  public constructor(tool: string, input: JsonObject, fields: JsonObject, image?: ToolCallImage | null,
    permission?: ToolCallPermission | null);

  /**
   * Whether a step's payload is of this call: the same tool, and the same input in any order of its keys, or no input when the
   * provider kept none.
   * @param tool The step's `servedTool` field.
   * @param input The step's `servedInput` field, or undefined when it has none.
   * @returns Whether the step is this call's.
   */
  public isCallOf(tool: JsonValue | undefined, input: JsonValue | undefined): boolean;
}

/**
 * One detail of a reply as the adapter reports it.
 */
export declare class TurnDetail {
  /**
   * The detail's kind.
   */
  public readonly kind: DetailKind;
  /**
   * The detail's text.
   */
  public readonly text: string;
  /**
   * The detail's structured payload, or `null`.
   */
  public readonly payload: JsonValue;
  /**
   * The provider's id of the item, for deduplication, or `null`.
   */
  public readonly providerItemId: string | null;
  /**
   * The provider's item id of the `SubAgent` detail whose sub-agent this detail belongs to, or `null` for a detail of the reply itself.
   */
  public readonly parentItemId: string | null;
  /**
   * The text the step typed into a page, which `payload` holds as `••••••••`, or `null`; only in memory, so it's never part of the detail's JSON.
   * The reply masks it wherever else the step repeats it, and shows it again once the page's record says the field isn't secret.
   */
  public get typed(): string | null;

  /**
   * Initializes the detail.
   * @param kind The kind.
   * @param text The text.
   * @param payload The payload, or `null`.
   * @param providerItemId The provider's item id, or `null`; a non-null id must not be blank.
   * @param parentItemId The item id of the sub-agent's `SubAgent` detail it belongs to, or `null`, the default; a non-null id must not be
   * blank, and a `Text` detail names none.
   * @param typed The text the step typed into a page, or `null`, the default.
   * @throws ArgumentException when a non-null item id is blank, or a `Text` detail names a parent.
   */
  public constructor(kind: DetailKind, text: string, payload: JsonValue, providerItemId: string | null, parentItemId?: string | null, typed?: string | null);
}

/**
 * Where a teammate's memory is kept for one turn, for a provider whose memory lives in its profile folder, such as Claude Code's auto memory,
 * so that it stays with the teammate whichever of the person's accounts runs the turn.
 */
export declare class TurnMemory {
  /**
   * The teammate's own memory folder in TeamRun's data folder, `memory/<teammate id>`, or `memory/default` for a chat's default teammate.
   * The provider keeps the memory under it while `followsTeammate` holds, and its records of where the memory went last either way.
   */
  public readonly ownFolder: string;
  /**
   * Whether the memory follows the teammate into `ownFolder`, the default setting; `false` keeps it in the provider's usual folder, shared
   * with the person's own sessions.
   */
  public readonly followsTeammate: boolean;
  /**
   * The profile folders of every provider of the turn's kind, whose memory is merged into the new place the first time a teammate's memory
   * goes there; copied.
   */
  public readonly profileFolders: readonly string[];

  /**
   * Initializes the memory's place.
   * @param ownFolder The teammate's own memory folder; must not be blank.
   * @param followsTeammate Whether the memory follows the teammate.
   * @param profileFolders The profile folders of every provider of the turn's kind; none may be blank.
   * @throws ArgumentException when a folder is blank.
   */
  public constructor(ownFolder: string, followsTeammate: boolean, profileFolders: readonly string[]);
}

/**
 * What an adapter needs to run one turn.
 */
export declare class TurnRequest {
  /**
   * Saved files for this turn, copied on construction. Images are native provider inputs; other files are referenced in the prompt.
   */
  public readonly attachments: readonly MessageAttachment[];
  /**
   * Optional participant role captured for this user message.
   */
  public readonly instructions: string | null;
  /**
   * Full capped context if a native resume must start a fresh session.
   */
  public readonly freshPrompt: string | null;
  /**
   * Variables the provider sets in the agent's process, copied on construction: the token of a teammate's or the default teammate's turn,
   * which Core revokes when the turn ends, so `teamrun send` run from it during the turn is sent as that teammate from its chat.
   */
  public readonly environment: Readonly<Record<string, string>>;
  /**
   * Whether the user's message asks the resumed session to compact its context: its text, without its mentions, is exactly `/compact`,
   * and it has no files. The provider then sends its own compaction instead of the prompt; when it can't resume the session, or can't
   * compact, it runs no prompt and answers with a note.
   */
  public readonly compacts: boolean;
  /**
   * TeamRun's tools for the turn, which the provider serves to the agent as the MCP server `teamrun`, or `null` when the app gives none.
   */
  public readonly tools: TurnTools | null;
  /**
   * The shared MCP servers the turn's teammate gets, by their definitions; no value is in them, so the provider reads each variable from its own
   * environment, or from `sharedValues` for a saved secret. Empty by default.
   */
  public readonly sharedServers: readonly SharedMcpServerDefinition[];
  /**
   * The saved secrets' values of `sharedServers`, read as the turn starts; held where no serializing or logging reaches them. None by default.
   */
  public readonly sharedValues: SharedMcpValues;
  /**
   * Whether the turn is a background session with no tools, kept out of the provider's own list where it allows.
   */
  public readonly isolated: boolean;
  /**
   * The provider whose profile runs the turn, or `null` for the provider's default profile.
   */
  public readonly provider: Provider | null;
  /**
   * The project folder the turn works in.
   */
  public readonly workingDirectory: string;
  /**
   * The user's message.
   */
  public readonly prompt: string;
  /**
   * The requested provider, model, and effort.
   */
  public readonly requested: RequestedSettings;
  /**
   * The native session to resume, or `null` to start fresh.
   */
  public readonly resumeNativeSessionId: string | null;
  /**
   * The native turn to resume `resumeNativeSessionId` at, forking the session there into a new one, as a `ForkedSession` with
   * `resumeAt` asks; `null` to resume the whole session.
   */
  public readonly resumeAt: string | null;
  /**
   * The instructions for a turn whose adapter gets no listing of TeamRun's tools in time, naming the command line instead, or `null` when `instructions` already do.
   */
  public readonly instructionsWithoutTools: string | null;
  /**
   * The user's message when it is only a `/` command: its text, without its mentions, starts with `/` and a name with no space or `/`, as in
   * `/review src`; `null` otherwise. A provider that passes commands on sends it unwrapped when its agent listed the command, and otherwise runs
   * no prompt and answers with the reason; the others take `prompt` as before.
   */
  public readonly command: string | null;
  /**
   * Whether the person lets the provider compact the chat's live session once it has been idle until shortly before its prompt cache expires;
   * `false` by default. An adapter without such a cache ignores it.
   */
  public readonly compactsWhenIdle: boolean;
  /**
   * The chat's scratch folder, outside its working folder, where the provider lets the teammate write without asking, or `null` for a
   * turn without one, such as a title's or a handover summary's.
   */
  public readonly scratchDirectory: string | null;
  /**
   * The chat's extra folders that are present, beside the working folder, which the provider lets the teammate read and edit as it does
   * the working folder; none for a turn without them.
   */
  public readonly extraDirectories: readonly string[];
  /**
   * Where the teammate's memory is kept, for a provider whose memory lives in its profile folder, or `null`, the default, for a turn that
   * leaves memory where the provider keeps it, such as a title's or a handover summary's. An adapter whose memory doesn't follow its profile ignores it.
   */
  public readonly memory: TurnMemory | null;
  /**
   * Whether the provider's own sub-agent tools stay on for the turn; `true` by default. A sub-agent's turn is `false`, so it starts no
   * sub-agent of its own: each adapter turns its provider's delegation off at launch, or refuses its sub-agent call where it has no such switch.
   */
  public readonly delegates: boolean;
  /**
   * The person's edits of the texts TeamRun adds, by `InstructionKey`, locked ones left out, as `Resources.formatInstruction` takes them;
   * none by default. An adapter builds the texts it adds itself, such as a wake prompt or the role wrapper, with them.
   */
  public readonly instructionEdits: ReadonlyMap<string, string>;

  /**
   * Initializes the request.
   * @param provider The provider, or `null`.
   * @param workingDirectory The project folder; must not be blank.
   * @param prompt The user's message; must not be blank.
   * @param requested The requested settings.
   * @param resumeNativeSessionId The session to resume, or `null`; a non-null id must not be blank.
   * @param attachments Saved files for this turn; copied, and empty by default. The prompt already contains their file references.
   * @param instructions The participant role, or `null`.
   * @param instructionsWithoutTools The instructions for a turn whose adapter gets no listing of TeamRun's tools in time, or `null`, the default, when `instructions` already name the command line.
   * @param freshPrompt The prompt for a fresh session, or `null`.
   * @param environment The variables for the agent's process; empty by default.
   * @param compacts Whether the message asks the resumed session to compact; `false` by default.
   * @param tools TeamRun's tools for the turn, or `null`, the default.
   * @param sharedServers The shared MCP servers the turn gets; none by default.
   * @param resumeAt The turn to resume the session at and fork from, or `null`, the default; a non-null id must not be blank.
   * @param adoptSender Routes another sender token to the turn's reply until it ends; refuses every token by default.
   * @param sharedValues The saved secrets' values of `sharedServers`; none by default.
   * @param isolated Whether the turn is a background session with no tools, kept out of the provider's own list where it allows; `false` by default.
   * @param command The message as a `/` command, or `null`, the default; a non-null command must not be blank.
   * @param compactsWhenIdle Whether the provider may compact the chat's live session while it is idle; `false` by default.
   * @param scratchDirectory The chat's scratch folder, or `null`, the default; a non-null path must not be blank.
   * @param extraDirectories The chat's extra folders that are present; none by default, and none may be blank.
   * @param memory Where the teammate's memory is kept, or `null`, the default.
   * @param delegates Whether the provider's own sub-agent tools stay on; `true` by default.
   * @param instructionEdits The person's edits of the texts TeamRun adds; none by default.
   * @param selectServers Selects the shared MCP servers for the turn once its plan is approved, until its signal ends that; none by default.
   * @throws ArgumentException when a text is blank.
   */
  public constructor(
    provider: Provider | null,
    workingDirectory: string,
    prompt: string,
    requested: RequestedSettings,
    resumeNativeSessionId: string | null,
    attachments?: readonly MessageAttachment[],
    instructions?: string | null,
    freshPrompt?: string | null,
    environment?: Readonly<Record<string, string>>,
    compacts?: boolean,
    tools?: TurnTools | null,
    sharedServers?: readonly SharedMcpServerDefinition[],
    resumeAt?: string | null,
    adoptSender?: (token: string) => boolean,
    sharedValues?: SharedMcpValues,
    instructionsWithoutTools?: string | null,
    isolated?: boolean,
    command?: string | null,
    compactsWhenIdle?: boolean,
    scratchDirectory?: string | null,
    extraDirectories?: readonly string[],
    memory?: TurnMemory | null,
    delegates?: boolean,
    instructionEdits?: ReadonlyMap<string, string>,
    selectServers?: (signal: AbortSignal) => Promise<SharedMcpSelection>);

  /**
   * Routes the sender token that the provider's process still holds from an earlier turn to this turn's reply until the reply ends, so a
   * `teamrun` command from the process acts as the reply; Codex's thread keeps the environment it was loaded with while the adapter holds it.
   * Refuses a token still routed to a running turn, this turn's own included, and any token once the reply has ended. A copy routes through
   * the same reply.
   * @param token The sender token the process holds.
   * @returns Whether the token now acts as the reply.
   */
  public adoptSender(token: string): boolean;

  /**
   * Gives the request for a model that doesn't take images: its images left out, and a line naming them added to each prompt.
   * @returns This request when it has no images, or a new one.
   */
  public withoutImages(): TurnRequest;

  /**
   * This request for a fresh session, for when the one it names can't be resumed.
   * @returns A new request with no session to resume, whose prompt is the fresh prompt when it has one, the same in all else.
   */
  public withoutSession(): TurnRequest;

  /**
   * Selects the shared MCP servers of a turn that was launched to plan, and so without any, after the person approved its plan. It asks the
   * same consent as a launch does, and notes in the reply the servers left out. An adapter that keeps the session it planned in calls it once
   * it has reported `onPlanLeft`.
   * @param signal Ends the selection, such as when the turn plans again; none by default.
   * @returns The selection; none when the signal ended it, when the reply still plans or plans again by the time the servers are chosen, or when
   * its mode only reads or is no longer allowed.
   */
  public selectServersAsync(signal?: AbortSignal): Promise<SharedMcpSelection>;

  /**
   * This request with other shared MCP servers.
   * @param selection The servers, with their saved secrets' values.
   * @returns A new request, the same in all else.
   */
  public withServers(selection: SharedMcpSelection): TurnRequest;

  /**
   * This request with other settings.
   * @param requested The settings to ask for.
   * @returns A new request, the same in all else.
   */
  public withRequested(requested: RequestedSettings): TurnRequest;
}

/**
 * How a turn ended.
 */
export declare class TurnResult {
  /**
   * The outcome.
   */
  public readonly outcome: TurnOutcome;
  /**
   * The native session the turn ran in, or `null` when unknown.
   */
  public readonly nativeSessionId: string | null;
  /**
   * What the provider reported about itself.
   */
  public readonly observed: ObservedSettings;
  /**
   * The error of a failed turn; `null` otherwise.
   */
  public readonly error: string | null;
  /**
   * The provider's own id of the turn, or `null` when the provider has none.
   */
  public readonly nativeTurnId: string | null;
  /**
   * The action a failed turn offers to fix it, such as choosing another model, or `null`.
   */
  public readonly action: ReplyAction | null;
  /**
   * The usage limit a failed turn reached, which moves a teammate with Sustain on to its next entry, or `null` for any other failure.
   */
  public readonly limit: UsageLimit | null;
  /**
   * The provider's numeric error code for a failed turn, such as a JSON-RPC code, or `null` when it gave none; Core logs it, since it holds no
   * private text.
   */
  public readonly code: number | null;
  /**
   * Whether the message was sent to the provider. One that wasn't leaves the teammate's and the chat's native sessions as they were, and the next
   * message still carries everything the provider missed.
   */
  public readonly isSent: boolean;

  /**
   * Initializes the result.
   * @param outcome The outcome.
   * @param nativeSessionId The native session id, or `null`; a non-null id must not be blank.
   * @param observed The observed settings.
   * @param error The error of a failed turn, or `null`.
   * @param nativeTurnId The provider's turn id, or `null` (the default); a non-null id must not be blank.
   * @param action The action a failed turn offers, or `null` (the default).
   * @param limit The usage limit a failed turn reached, or `null` (the default).
   * @param code The provider's numeric error code for a failed turn, or `null` (the default).
   * @param isSent Whether the message was sent to the provider, `true` by default.
   * @throws ArgumentException when a failed turn has no error or another turn has one, a turn that didn't fail offers an action, reaches a
   * limit or has a code, or a non-null session or turn id is blank.
   */
  public constructor(outcome: TurnOutcome, nativeSessionId: string | null, observed: ObservedSettings, error: string | null, nativeTurnId?: string | null,
    action?: ReplyAction | null, limit?: UsageLimit | null, code?: number | null, isSent?: boolean);
}

/**
 * A usage limit a provider reported as its own kind of failure: the account has no usage left until its limit resets.
 */
export declare class UsageLimit {
  /**
   * When the limit resets, as an ISO 8601 time, or `null` when the provider didn't say.
   */
  public readonly resetsAt: string | null;

  /**
   * Initializes the limit.
   * @param resetsAt When the limit resets, or `null`.
   * @throws ArgumentException when the reset time isn't a date and time.
   */
  public constructor(resetsAt: string | null);
}

/**
 * A 128-bit globally unique identifier, a UUID as RFC 9562 defines it, held in
 * its canonical form: thirty-two lowercase hexadecimal digits in five hyphenated
 * groups. Instances are immutable and compare by that text, which orders them
 * by byte value. Values are created by the factories; there is no public
 * constructor.
 */
export declare class Guid {
  /**
   * The all-zero identifier, `00000000-0000-0000-0000-000000000000`.
   */
  public static readonly empty: Guid;

  /**
   * The RFC 9562 version digit: `4` for random identifiers, `7` for
   * time-ordered ones, `0` for `empty`.
   */
  public get version(): number;

  /**
   * Creates a random version 4 identifier from the host's operating-system
   * random source.
   */
  public static newGuid(): Guid;

  /**
   * Creates a version 7 identifier whose leading 48 bits carry the timestamp
   * as milliseconds since the Unix epoch, so identifiers created later compare
   * greater, followed by random bits. The timestamp defaults to the current
   * time; one that is not an integer, is negative, or does not fit in 48 bits
   * throws `ArgumentOutOfRangeException`.
   */
  public static createVersion7(timestamp?: number): Guid;

  /**
   * Parses the hyphenated form in either letter case and returns the canonical
   * lowercase value. Any other form, including braces or unhyphenated digits,
   * throws `GuidFormatException`.
   */
  public static parse(text: string): Guid;

  /**
   * Parses the hyphenated form in either letter case and returns the canonical
   * lowercase value, or `undefined` when the text is not one.
   */
  public static tryParse(text: string): Guid | undefined;

  /**
   * Returns true when both identifiers hold the same value.
   */
  public equals(other: Guid): boolean;

  /**
   * Orders identifiers by byte value: negative when this one is lower, positive
   * when higher, zero when equal.
   */
  public compareTo(other: Guid): number;

  /**
   * Returns the canonical hyphenated lowercase text.
   */
  public toString(): string;

  private constructor(text: string);
}

/**
 * What to compact in place: a native session, the summary that replaces its earlier turns, and the budget for the turns kept whole.
 */
export declare class SessionCompaction {
  /**
   * The provider whose profile holds the session, or `null` for the provider's default profile.
   */
  public readonly provider: Provider | null;
  /**
   * The native session to compact.
   */
  public readonly nativeSessionId: string;
  /**
   * The project folder the session works in.
   */
  public readonly workingDirectory: string;
  /**
   * The whole text put in for the earlier turns, its lead-in included.
   */
  public readonly summary: string;
  /**
   * How many tokens of the latest turns stay whole after the summary.
   */
  public readonly keptTokens: number;
  /**
   * The person's edits of the texts TeamRun adds, as `Resources.formatInstruction` takes them, for the marker a provider puts before the summary.
   */
  public readonly instructionEdits: ReadonlyMap<string, string>;

  /**
   * Creates a compaction request.
   * @param provider The provider whose profile holds the session, or `null` for the default profile.
   * @param nativeSessionId The native session to compact.
   * @param workingDirectory The project folder the session works in.
   * @param summary The whole text put in for the earlier turns.
   * @param keptTokens How many tokens of the latest turns stay whole; a whole number, 0 or more.
   * @param instructionEdits The person's edits of the texts TeamRun adds; none by default.
   * @throws ArgumentException When the session id, folder or summary is blank.
   * @throws ArgumentOutOfRangeException When `keptTokens` is negative or not a whole number.
   */
  public constructor(provider: Provider | null, nativeSessionId: string, workingDirectory: string, summary: string, keptTokens: number,
    instructionEdits?: ReadonlyMap<string, string>);

  /**
   * Returns how many tokens a session may hold before TeamRun compacts it, so the next message and its answer still fit.
   * @param windowTokens The context window, in tokens.
   * @returns The window without its headroom: 15% of it, or a quarter of it up to 16,000 tokens when that's more.
   */
  public static limitOf(windowTokens: number): number;

  /**
   * Returns how many tokens of the newest work stay whole after a summary.
   * @param windowTokens The context window, in tokens.
   * @returns A quarter of the window, 20,000 tokens at most.
   */
  public static keptOf(windowTokens: number): number;
}

/**
 * What to fork: a native session, the turn to fork through, and where the fork works.
 */
export declare class ForkRequest {
  /**
   * The provider whose profile holds the session, or `null` for the provider's default profile.
   */
  public readonly provider: Provider | null;
  /**
   * The project folder the forked session works in.
   */
  public readonly workingDirectory: string;
  /**
   * The native session to fork.
   */
  public readonly nativeSessionId: string;
  /**
   * The provider's id of the last turn to keep, inclusive.
   */
  public readonly lastTurnId: string;
  /**
   * The provider, model, and effort the kept reply asked for.
   */
  public readonly requested: RequestedSettings;

  /**
   * Initializes the request.
   * @param provider The provider, or `null`.
   * @param workingDirectory The project folder; must not be blank.
   * @param nativeSessionId The session to fork; must not be blank.
   * @param lastTurnId The last turn to keep; must not be blank.
   * @param requested The requested settings.
   * @throws ArgumentException when a text is blank.
   */
  public constructor(provider: Provider | null, workingDirectory: string, nativeSessionId: string, lastTurnId: string, requested: RequestedSettings);
}

/**
 * A teammate's Organization chat as the engine found or made it.
 */
export declare class OrganizationChatOpening {
  /**
   * The chat.
   */
  public readonly chat: Chat;
  /**
   * Whether the engine made the chat rather than finding it.
   */
  public readonly made: boolean;

  /**
   * Initializes the opening.
   * @param chat The chat.
   * @param made Whether the engine made it.
   */
  public constructor(chat: Chat, made: boolean);
}

/**
 * The reply to an outside message, as the outside session reads it.
 */
export declare class OutsideReply {
  /**
   * The message's handle.
   */
  public readonly messageId: string;
  /**
   * Where the reply stands.
   */
  public readonly state: OutsideReplyState;
  /**
   * The answer when `Answered`, the error when `Failed`, otherwise `null`.
   */
  public readonly text: string | null;

  /**
   * Initializes the reply.
   * @param messageId The message's handle.
   * @param state Where the reply stands.
   * @param text The answer or the error; `null` by default.
   */
  public constructor(messageId: string, state: OutsideReplyState, text?: string | null);

  /**
   * Whether the reply has ended: `Unknown`, `Answered` or `Failed`.
   */
  public get hasEnded(): boolean;

  /**
   * Writes the reply as `{ message_id, state }`, the state in lower case, with `reply` when answered and `error` when failed.
   */
  public toJson(): JsonObject;
}

/**
 * Background work on the database in bounded steps, so it never holds the runtime's thread for the whole of it. `DatabaseContext`'s reclaim is the
 * only caller, and runs one at a time.
 */
export declare abstract class SteppedWork {
  /** The database's connection. */
  protected readonly connection: SqlConnection;

  /**
   * @param connection The database's connection.
   * @param pace Rests after each step; with Node's own timers by default.
   */
  public constructor(connection: SqlConnection, pace?: StepPace);

  /**
   * Takes steps until none is left, each in its own transaction, resting after each, so other work gets most of the runtime's thread. The first
   * step does `Resources.firstIndexStepBytes` at most, and each step's time sizes the next, up to `Resources.indexStepBytes`.
   * @param signal Stops it before its next step, and ends a rest at once.
   * @returns A promise of whether it's done, or false when the signal stopped it.
   * @throws DataException when a step fails; the work stays owed from that step's first row.
   */
  public runAsync(signal: AbortSignal): Promise<boolean>;

  /**
   * Runs `stepAsync` in a transaction of its own, whose commit waits for the disk.
   * @param budget The most bytes to do, unless one row holds more.
   * @returns A promise of whether there was anything left to do.
   */
  protected takeStepAsync(budget: number): Promise<boolean>;

  /**
   * Takes the next step, and records where it ended in the same transaction, so a crash, a quit or a failure carries on from there.
   * @param transaction The step's transaction.
   * @param budget The most bytes to do, unless one row holds more.
   * @returns A promise of whether there was anything left to do.
   */
  protected abstract stepAsync(transaction: SqlTransaction, budget: number): Promise<boolean>;

  /**
   * Finds where a step ends: the last row whose bytes still fit, and the first one whatever its size.
   * @param rows The next rows, each with its id and its bytes.
   * @param budget The most bytes to do.
   * @returns The row's id, or null when no row is left.
   */
  protected static endOf(rows: readonly DataRecord[], budget: number): number | null;
}

/**
 * Makes the `messageText` search index again after a `VACUUM` renumbered the messages it's keyed by.
 */
export declare class SearchIndexRebuild extends SteppedWork {
  /**
   * Reads whether `Resources.indexWork` is owed, so whether `messageText` may be keyed by rowids the messages no longer have. A caller that
   * reads the index asks in the same transaction, so no `VACUUM` comes in between.
   * @param transaction The transaction that reads the index next.
   * @returns A promise of whether it's owed.
   */
  public static isOwedAsync(transaction: SqlTransaction): Promise<boolean>;

  /**
   * Reads `Resources.selectOwedIndex`, takes the next rows with `Resources.selectIndexStepRows`, at least one and as many as its bytes allow,
   * removes their entries, makes them again from the settled messages and records the last rowid. `MessageTable.saveFactsAsync` keeps both the
   * part that's done and the part that isn't right for a message saved or changed meanwhile, and the delete trigger on `messages` for a deleted
   * one. The step that finds no row left clears `Resources.indexWork`.
   */
  protected override stepAsync(transaction: SqlTransaction, budget: number): Promise<boolean>;
}

/** The free space of the disk a folder is on, and the reserve background work leaves there. */
export declare class DiskRoom {
  /**
   * @param folder A folder on the disk.
   * @param reserve The bytes to leave free; `Resources.compactionReserveBytes` by default.
   */
  public constructor(folder: string, reserve?: number);

  /**
   * Refuses to go on when the disk has less free space than the reserve.
   * @throws {DiskRoomException} The disk has less.
   */
  public require(): void;

  /**
   * Reads the free space of the disk a folder is on.
   * @param folder The folder.
   * @returns The bytes free for this account.
   */
  public static measureFreeBytes(folder: string): number;
}

/**
 * Stores the long values of older messages once and compressed, in timed steps from the first rowid. Each step reads the settled messages it
 * reaches that keep no stored values and no waiting steps, stores their values with `StoredValues.compactAsync`, owes `Resources.vacuumWork`
 * when any message changed and records its last rowid, all in one transaction, so a run that stops, or a TeamRun that quits mid-step, takes up
 * again where the last committed step ended. A message that can't be read is kept as it is.
 */
export declare class MessageCompaction extends SteppedWork {
  /** How many messages this run kept as they are because they can't be read. */
  public get unreadableCount(): number;

  /**
   * @param connection The connection the steps run on.
   * @param stored What stores the values.
   * @param room The disk the steps write to.
   * @param pace What rests between steps; by default real time.
   */
  public constructor(connection: SqlConnection, stored: StoredValues, room: DiskRoom, pace?: StepPace);

  /**
   * Takes the next step while the disk keeps its reserve, in an `UnflushedTransaction`, so a disk that stalls doesn't hold the runtime at each step.
   * A power loss may undo the last steps, each whole with the place it recorded, and they're taken again. Once no message is left it runs
   * `stepAsync` in a transaction whose commit waits for the disk, so the work is only ever recorded as done when all of it is on the disk.
   * @throws {DiskRoomException} The disk has less free space than the reserve; the work stays owed.
   */
  protected override takeStepAsync(budget: number): Promise<boolean>;

  /** Takes the next step, or forgets `Resources.compactWork` when no message is left. */
  protected override stepAsync(transaction: SqlTransaction, budget: number): Promise<boolean>;
}

/** A row read with its `json` column put back whole: every other column reads as the row it wraps. */
export declare class ExpandedRecord extends DataRecord {
  /**
   * @param record The row read.
   * @param json Its JSON with every stored value in place.
   */
  public constructor(record: DataRecord, json: string);
  public override hasField(name: string): boolean;
  public override readString(name: string): string;
  public override readNullableString(name: string): string | null;
  public override readInteger(name: string): number;
  public override readNullableInteger(name: string): number | null;
  public override readValue(name: string): DataValue;
}

/** A long value of a message's detail: its path in the detail, its JSON, what stays in its place and its hash. */
export declare class LongValue {
  /** The detail's index in its message. */
  public readonly detail: number;
  /** The value's path in its detail, as names and indexes. */
  public readonly path: readonly (string | number)[];
  /** The value as JSON, whose escapes keep a half of a surrogate pair as it is. */
  public readonly text: string;
  /** What the message keeps in the value's place. */
  public readonly head: JsonValue;
  /** The SHA-256 of `text`, in hexadecimal. */
  public readonly hash: string;
  public constructor(detail: number, path: readonly (string | number)[], text: string, head: JsonValue);

  /** Computes the SHA-256, in hexadecimal, that finds a value's text or its UTF-8 bytes. */
  public static hashOf(text: string | Uint8Array): string;
}

/** A message's JSON as its row keeps it. */
export declare class CompactMessage {
  /** The JSON to write. */
  public readonly json: string;
  /** The bytes of the whole JSON when `json` keeps values apart, and null when it is the whole JSON. */
  public readonly storedLength: number | null;
  public constructor(json: string, storedLength?: number | null);
}

/** A long value of a message, compressed and ready to be stored. */
export declare class PreparedContent {
  /** The SHA-256 of the value's JSON text. */
  public readonly hash: string;
  /** How many characters the text has. */
  public readonly length: number;
  /** The compressed text, in the upper-case hexadecimal SQLite's `hex` gives. */
  public readonly data: string;
  public constructor(hash: string, length: number, data: string);
}

/** A message's JSON as its row can keep it, with the values it leaves out; the whole JSON and no values when it has to stay whole. */
export declare class PreparedMessage extends CompactMessage {
  /** The values, each once. */
  public readonly contents: readonly PreparedContent[];
  public constructor(json: string, storedLength?: number | null, contents?: readonly PreparedContent[]);
}

/** Prepares messages to be stored short, one at a time. */
export interface IMessagePreparer {
  /**
   * Does the work of `StoredValues.prepare`.
   * @param json The message's whole JSON.
   * @param signal Ends the wait at once.
   * @returns A promise of what to store; it rejects when the work fails or is stopped.
   */
  prepareAsync(json: string, signal: AbortSignal): Promise<PreparedMessage>;
}

/** Prepares each message on a worker thread of its own, which ends with its answer; a stop ends it without waiting for it. */
export declare class WorkerMessagePreparer implements IMessagePreparer {
  /**
   * @param threshold The fewest characters a value needs to be stored.
   */
  public constructor(threshold: number);
  /**
   * @throws {MessageWorkerException} As the rejection of the promise, when the worker ended without an answer.
   * @throws {JsonException} As the rejection of the promise, when its answer isn't a prepared message.
   */
  public prepareAsync(json: string, signal: AbortSignal): Promise<PreparedMessage>;
}

/**
 * Prepares a message of up to `Resources.directPreparationLength` bytes of JSON on the calling thread, which takes less than starting a worker does, and
 * hands a longer one on.
 */
export declare class MessagePreparer implements IMessagePreparer {
  /**
   * @param stored What prepares the messages that aren't handed on.
   * @param worker What prepares the longer ones.
   */
  public constructor(stored: StoredValues, worker: IMessagePreparer);
  public prepareAsync(json: string, signal: AbortSignal): Promise<PreparedMessage>;
}

/**
 * Stores the long values of new messages apart, after their save. A settled message is saved whole, with a mark in `messageContentUses` in the same
 * transaction; this then takes the marked messages one at a time, prepares each, a long one on another thread, and swaps the short form in, in a
 * small transaction of its own, when the message still has the bytes that were prepared. One that changed is done again. The swap changes no time,
 * writes no change and tells no window. A message whose work failed, or was cut off by a quit, stays whole and marked, so the next start finds it
 * by its mark.
 */
export declare class MessageShortening implements AsyncDisposable {
  /**
   * @param connection The connection the messages are on.
   * @param stored What stores the values.
   * @param room The disk the swaps write to; with too little room the work stops and the messages stay whole.
   * @param log Where a failure is told; by default nowhere.
   * @param pace What rests after each swap; by default real time.
   * @param createPreparer Creates what prepares the messages, for each run; by default a `MessagePreparer` with a
   *   `WorkerMessagePreparer` for the long ones.
   */
  public constructor(connection: SqlConnection, stored: StoredValues, room: DiskRoom, log?: ILog | null, pace?: StepPace,
    createPreparer?: () => IMessagePreparer);

  /** Takes every marked message; a call while it runs makes it look once more. It does nothing after disposal. */
  public start(): void;

  /** Waits for the run to end; it never rejects. */
  public whenEndedAsync(): Promise<void>;

  /** Stops the run without waiting for the worker, and waits only for a swap that has begun. */
  public [Symbol.asyncDispose](): Promise<void>;
}

/** A text a SQL statement looks for anywhere in a message's JSON. */
export declare class SearchedText {
  /** Finds the text as the statement does. */
  public readonly pattern: RegExp;
  /** A JSON value whose text holds it. */
  public readonly mark: JsonValue;
  public constructor(pattern: RegExp, mark: JsonValue);

  /** Whether the whole JSON holds the text and the short one doesn't. */
  public isLostIn(short: string, whole: string): boolean;
}

/**
 * Keeps each long value of a settled message's details once, compressed with zstd, in `messageContents`, and puts the values back when a message
 * is read. A message names each value by the SHA-256 of its text, and a step's short JSON has a hash of its own, both checked on every read, so
 * a step never gets another value. Text details stay whole, so search reads them as before. A message keeps the first characters of each long
 * string and, of a long list, only the items SQL statements read, with a `storedValues` list on its detail. A message is stored short only when what
 * reads back is the text that was written; any other stays whole.
 */
export declare class StoredValues {
  /** @param threshold The fewest characters a value needs to be stored; by default `Resources.storedValueLength`. */
  public constructor(threshold?: number);

  /** The fewest characters a value needs to be stored. */
  public readonly threshold: number;

  /** Reads whether a message's JSON is long enough to hold a value to store. */
  public mayShorten(json: string): boolean;

  /**
   * Takes the long values out of a message, compresses them, and puts them back to compare with the message. It uses no database, so it can run on
   * any thread.
   * @param json The message's whole JSON.
   * @returns The short form with its values, or the whole JSON when it holds none, wouldn't read back the same or wouldn't be shorter.
   */
  public prepare(json: string): PreparedMessage;

  /**
   * Stores the values of a prepared message, records that it uses them and stops using any other. It reads the stored bytes back: each value has to be
   * the prepared one byte for byte, or, when the database held that value before, unpack to the text of its hash.
   * @param messageId The message's id.
   * @param prepared What `prepare` gave.
   * @param transaction The transaction the message is written in.
   * @returns A promise of whether to write the short form; when not, the message uses no value.
   */
  public storeAsync(messageId: string, prepared: PreparedMessage, transaction: SqlTransaction): Promise<boolean>;

  /** Reads a message's JSON as an object without fields when it isn't one. */
  public static messageOf(json: string): JsonObject;

  /**
   * Gives what a read can give for a step it can't put together.
   * @param detail The step's stored JSON value.
   * @returns The step in `Resources.unreadableField` and in `Resources.missingField`, or only the step itself when it isn't shortened.
   */
  public static unreadableFormsOf(detail: JsonValue): readonly JsonValue[];

  /**
   * Stops a message from using any stored value but those its JSON names.
   * @param messageId The message's id.
   * @param json The JSON the message is written with.
   * @param transaction The transaction the message is written in.
   */
  public static keepOnlyAsync(messageId: string, json: string, transaction: SqlTransaction): Promise<void>;

  /** Reads whether a message's JSON may keep stored values. */
  public static isStored(json: string): boolean;

  /** Reads whether a row has a `json` column that may keep stored values. */
  public static hasStored(record: DataRecord): boolean;

  /**
   * Runs `prepare` and `storeAsync` on this thread.
   * @param messageId The message's id.
   * @param json The message's whole JSON.
   * @param transaction The transaction the message is written in.
   * @returns A promise of what to write.
   */
  public compactAsync(messageId: string, json: string, transaction: SqlTransaction): Promise<CompactMessage>;

  /**
   * Puts the stored values back in each row whose `json` keeps any, read in one query. A step whose values are missing or damaged comes in
   * `Resources.missingField`, and one whose short JSON isn't the one its `Resources.storedHashField` was made of in `Resources.unreadableField`,
   * so the message's reader says which. A row that isn't JSON comes as it is.
   * @param records The rows read.
   * @param source The transaction the rows were read in, so nothing writes between the two reads, or the connection.
   * @param signal Stops the read before its stored values are read, once it is aborted.
   * @param recovers Whether the values are read one by one on a damaged database, so only those on the damaged part are missing; false by default,
   * since an error ends a transaction.
   * @returns The rows, each one that kept stored values as an `ExpandedRecord`.
   */
  public expandAsync(records: readonly DataRecord[], source: SqlConnection | SqlTransaction, signal?: AbortSignal, recovers?: boolean): Promise<readonly DataRecord[]>;

  /**
   * Puts the stored values back in one detail.
   * @param detail The detail's JSON value.
   * @param transaction The transaction the detail was read in.
   */
  public static expandDetailAsync(detail: JsonValue, transaction: SqlTransaction): Promise<JsonValue>;
}

/** The steps of a stored message, to put back in the place of the notes a read gives for those it can't read. */
export declare class UnreadableSteps {
  /**
   * @param stored The message's JSON as its row keeps it.
   * @param expanded The same JSON as it was read, with its stored values put back.
   */
  public constructor(stored: string, expanded: string);

  /**
   * Tells whether every note of a message that stands for something unreadable is one of these steps, or the whole message.
   * @param message The message to save.
   */
  public knows(message: Message): boolean;

  /**
   * Writes a message with each step it couldn't read as it is stored.
   * @param message The message to save.
   * @returns Its JSON, or null when the message stands for a row that can't be read at all.
   */
  public putBack(message: Message): string | null;
}

/**
 * Cuts the copies of messages an earlier version kept in the change feed to the message's id. A copy is cut only while `messages` holds that
 * message and it can be read with every step it has waiting, so the only readable copy of a message is never lost.
 */
export declare class MessageChangeCut extends SteppedWork {
  /** How many messages kept their copies in this run because the stored message is gone, or it or a step it has waiting can't be read. */
  public get keptCount(): number;

  /**
   * Reads whether a stored message is one: its JSON decodes as a message with the row's id.
   * @param record The message's id and JSON.
   * @returns Whether it is.
   */
  public static isReadable(record: DataRecord): boolean;

  /**
   * Reads whether a row of `openReplySteps` can be joined to its message: at `Resources.headerPosition` its JSON decodes as a message with the
   * same id, and at any other position as a step.
   * @param record The row's message id, position and JSON.
   * @returns Whether it can.
   */
  public static isReadablePart(record: DataRecord): boolean;

  /**
   * Cuts the next copies in an `UnflushedTransaction`, so a disk that stalls doesn't hold the runtime at each step. A power loss may undo the last
   * steps, each whole with the sequence it recorded, and they're taken again. Once no change is left it runs `stepAsync` in a transaction whose
   * commit waits for the disk, so the work is only ever recorded as done when all of it is on the disk.
   */
  protected override takeStepAsync(budget: number): Promise<boolean>;

  /**
   * Reads `Resources.selectOwedMessageChanges`, takes the next changes with `Resources.selectMessageChangeStepRows`, at least one and as many as
   * its bytes allow, reads the stored messages they copy, cuts the copies of those that are readable, owes `Resources.vacuumWork` for the space
   * and records the last sequence, all in one transaction, so a message changed or deleted between two steps is read as it is then. The step
   * that finds no change left clears `Resources.changesWork`.
   */
  protected override stepAsync(transaction: SqlTransaction, budget: number): Promise<boolean>;
}

/**
 * A transaction whose commit doesn't wait for the disk, for work that can be taken again. SQLite's log is one sequence in which each frame is checked
 * against all before it, so a power loss loses the end of it and nothing in between. Any later commit flushes the whole log, this one included.
 */
export declare class UnflushedTransaction {
  /**
   * Runs an action in such a transaction, in one turn of the connection, so no other statement or transaction runs while its commits don't wait for
   * the disk. They wait again before that turn ends, whether the action succeeds, throws or its commit fails. When the log has grown enough for
   * SQLite to copy it into the file, the commit still waits for the disk.
   * @param connection The connection to run it on.
   * @param action Runs the statements. It doesn't begin or end a transaction.
   * @returns A promise of the action's result, once it's committed.
   * @throws What the action threw, or DataException when a statement failed even though the action caught that, or when the commit fails; nothing of
   * it is kept then.
   */
  public static runAsync<T>(connection: SqlConnection, action: (transaction: SqlTransaction) => Promise<T>): Promise<T>;
}

/**
 * The pace of background work done in steps on the runtime's thread.
 */
export declare class StepPace {
  /**
   * @param timer Waits out the rests; Node's own timers by default.
   */
  public constructor(timer?: ITimer);

  /**
   * Sizes the next step to hold the thread for about `Resources.reclaimStepMilliseconds`, by how long the last one took.
   * @param size The last step's size.
   * @param smallest The least a step may be, so a disk whose commit alone takes longer than that doesn't shrink the steps to nothing.
   * @param largest The most a step may be.
   * @param milliseconds How long the last step took.
   * @returns At least the smallest, at most twice the last size and at most the largest.
   */
  public static next(size: number, smallest: number, largest: number, milliseconds: number): number;

  /**
   * Lets the event loop turn, so waiting requests run before the next step.
   * @returns A promise that resolves at its next turn.
   */
  public static yieldAsync(): Promise<void>;

  /**
   * Lets the event loop turn, so a stop that is waiting is heard between two steps of a read. Without a signal it does nothing.
   * @param signal Stops the read.
   * @throws The signal's reason once it aborted.
   */
  public static hearStopAsync(signal?: AbortSignal): Promise<void>;

  /**
   * Leaves the thread to other work after a step, for `Resources.reclaimRestFactor` times as long as the step took, at most
   * `Resources.reclaimRestLimit`.
   * @param milliseconds How long the step took.
   * @param signal Ends the rest at once.
   * @returns A promise that resolves once the rest is over or the signal ended it.
   * @throws Error when the timer fails while the signal isn't aborted.
   */
  public restAsync(milliseconds: number, signal: AbortSignal): Promise<void>;
}

/**
 * Whether the disks hold what one `VACUUM` of the database needs, and whether the database is small enough for one.
 */
export declare class VacuumRoom {
  /**
   * The bytes of the database's pages in use, which a `VACUUM` copies.
   */
  public readonly liveBytes: number;

  /**
   * Creates the room check for a database.
   * @param liveBytes The bytes of its pages in use.
   */
  public constructor(liveBytes: number);

  /**
   * The bytes a `VACUUM` needs for its temporary copy and for its write-ahead log, each: the bytes in use times `Resources.vacuumSpaceMargin`, rounded up.
   */
  public get needed(): number;

  /**
   * Whether the bytes in use are at most `Resources.vacuumLiveBytesLimit`, so one `VACUUM` holds the runtime only briefly.
   */
  public get isWithinLimit(): boolean;

  /**
   * The bytes there are for each of the copy, the log and the search index made again after it: a third of the data directory's disk,
   * which holds the log, the index and, when it's also the temporary folder's, the copy, and the temporary folder's disk, whichever is less.
   * @param dataFreeBytes The bytes free on the data directory's disk.
   * @param temporaryFreeBytes The bytes free on the temporary folder's disk.
   * @returns The bytes, which the `VACUUM` needs to be at least `needed`.
   */
  public available(dataFreeBytes: number, temporaryFreeBytes: number): number;

  /**
   * Says why a `VACUUM` mustn't run for want of room, or nothing when `available` is at least `needed`.
   * @param dataFreeBytes The bytes free on the data directory's disk.
   * @param temporaryFreeBytes The bytes free on the temporary folder's disk.
   * @returns The log line, `Resources.formatVacuumSkipped` with what it needs and what there is, or null when it fits.
   */
  public refusalOf(dataFreeBytes: number, temporaryFreeBytes: number): string | null;
}

/**
 * The person's allowance of a send asked about before it was made, so the send doesn't ask again.
 */
export declare class SendAllowance {
  /**
   * The `SendAsk.binding` of the ask the person allowed; the send goes ahead only while it is still bound the same.
   */
  public readonly binding: string | null;

  /**
   * Creates the allowance.
   * @param binding The binding of the allowed ask.
   */
  public constructor(binding: string | null);
}

/**
 * What a send with a sender token asks the person before it sends.
 */
export declare class SendAsk {
  /**
   * The id of the chat the send goes to.
   */
  public readonly chatId: string;
  /**
   * The chat's title.
   */
  public readonly chatTitle: string;
  /**
   * The ask's title, which names the chat.
   */
  public readonly title: string;
  /**
   * Whose reply the send starts, as `ISenderSends.describeSendAsync` says.
   */
  public readonly starts: string;
  /**
   * The folder the chat's replies run in: its project's, its attached one or its own.
   */
  public readonly folder: string;
  /**
   * Each responder the send starts with the provider it runs on and its mode, one per line; empty when it starts none.
   */
  public readonly responders: string;
  /**
   * The SHA-256 digest that binds the ask: the chat and its folder; for the chat's default teammate and each teammate the send starts, the teammate,
   * its provider kind, provider, account, mode and plan-first choice; whether the chain stops at its limit; and the digest of the message, with
   * one digest per attachment only when the send has attachments.
   */
  public readonly binding: string;

  /**
   * Creates the ask.
   * @param chatId The chat's id.
   * @param chatTitle The chat's title.
   * @param title The ask's title.
   * @param starts Whose reply the send starts.
   * @param folder The folder the chat's replies run in.
   * @param responders Each responder with its provider and mode.
   * @param binding The digest that binds the ask.
   */
  public constructor(chatId: string, chatTitle: string, title: string, starts: string, folder: string, responders: string, binding: string);
}

/**
 * What a background command a teammate starts asks the person before it starts.
 */
export declare class CommandAsk {
  /**
   * The id of the chat whose folder the command runs in.
   */
  public readonly chatId: string;
  /**
   * The command line.
   */
  public readonly command: string;
  /**
   * The real path of the folder the command runs in.
   */
  public readonly folder: string;
  /**
   * What the teammate says the command is for.
   */
  public readonly description: string;
  /**
   * Whether the person answers before the command starts; `false` only in an unrestricted mode, which asks for nothing.
   */
  public readonly needsAnswer: boolean;

  /**
   * Creates the ask.
   * @param chatId The chat's id.
   * @param command The command line.
   * @param folder The folder's real path.
   * @param description What the command is for.
   * @param needsAnswer Whether the person answers before the command starts.
   */
  public constructor(chatId: string, command: string, folder: string, description: string, needsAnswer: boolean);
}

/**
 * An answer to a posted question waiting to go as its conversation's next message.
 */
export declare class QueuedAnswer {
  /**
   * The answered card, marked unsent.
   */
  public readonly approval: Approval;
  /**
   * The provider's id of the question it answers.
   */
  public readonly replyTo: string;
  /**
   * The message that carries the answer.
   */
  public readonly params: MessageSendParams;
  /**
   * What the provider gets in place of the message's text, or `null` to send the text.
   */
  public readonly prompt: string | null;

  public constructor(approval: Approval, replyTo: string, params: MessageSendParams, prompt: string | null);
}

/**
 * A person's message given to a running turn.
 */
export declare class TurnSteer {
  /**
   * The message's text, with its attachments listed as a sent message's prompt lists them.
   */
  public readonly text: string;
  /**
   * The message's attachments, as stored for the chat.
   */
  public readonly attachments: readonly MessageAttachment[];
  /**
   * Whether the person wrote all of the text; `false` when TeamRun added the lines of the flags the message answers, which teammates wrote.
   */
  public readonly isPersonsOwn: boolean;

  /**
   * @param text The message's text.
   * @param attachments The message's attachments.
   * @param isPersonsOwn Whether the person wrote all of the text; `true` by default.
   */
  public constructor(text: string, attachments: readonly MessageAttachment[], isPersonsOwn?: boolean);
}

/**
 * What started a turn the provider began on its own.
 */
export declare class TurnWake {
  /**
   * The provider's id of the background task whose end started the turn, or `null`.
   */
  public readonly taskId: string | null;
  /**
   * That task's command, or `null`.
   */
  public readonly command: string | null;
  /**
   * Whether the provider asks to compact an idle chat's live session before its prompt cache expires, rather than reporting a turn it began.
   */
  public readonly compaction: boolean;
  /**
   * The task's short description, such as `Run the probes`, or `null` when the provider gave none.
   */
  public readonly description: string | null;
  /**
   * Whether the provider began the turn while a message sent to it still waits for its reply's first frame, as Claude Code does on a query that resumes
   * a session after a restart; such a turn doesn't go on the chain of the waiting reply's lead, so the lead is woken by the reply to its message.
   */
  public readonly precedesReply: boolean;
  /**
   * Whether the provider begins the turn only once its reply follows it (`WakeTurn.onFollowed`), as Codex does, so the reply waits for the
   * chat's open replies to end. Any other turn is already running, so its reply starts at once beside them and shows each step as it happens.
   */
  public readonly waitsItsTurn: boolean;
  /**
   * The provider's ids of every background task whose end started the turn: `taskId` alone by default, and several when they ended together,
   * where `taskId` is `null`.
   */
  public readonly endedTaskIds: readonly string[];
  /**
   * Whether the provider began the turn itself right after a turn of its session was stopped, and the session keeps what the turn was started for
   * when the turn is cut short, as Claude Code does. Such a turn gets no reply while a message waits for the same teammate, so the message is
   * answered first.
   */
  public readonly followsStop: boolean;

  public constructor(taskId: string | null, command: string | null, compaction?: boolean, description?: string | null, precedesReply?: boolean,
    waitsItsTurn?: boolean, endedTaskIds?: readonly string[], followsStop?: boolean);
}

/**
 * What a fresh launch for a background wake would reach now, which a provider compares with its live session before it runs the wake there.
 */
export declare class WakeReach {
  /**
   * Whether the wake reads only, because its member plans first or its mode is marked read-only: it may reach no shared server and none of
   * the provider's own.
   */
  public readonly readOnly: boolean;

  /**
   * The provider a new message would use, with its own servers off when the wake reads only; `null` for the kind's usual one.
   */
  public readonly provider: Provider | null;

  /**
   * The definitions of the shared servers a fresh launch would give that provider and the wake's member now, assigned, signed in and with every
   * value they need, as the launch would pass them, with no secret value; none when the wake reads only.
   */
  public readonly sharedServers: readonly SharedMcpServerDefinition[];

  /**
   * The saved values that go with `sharedServers`, by which a provider tells a value changed since its launch; none by default.
   */
  public readonly sharedValues: SharedMcpValues;

  public constructor(readOnly: boolean, provider: Provider | null, sharedServers: readonly SharedMcpServerDefinition[], sharedValues?: SharedMcpValues);
}

/**
 * Where a turn the provider began on its own reports. It keeps every report, approvals included, until its reply follows it, which happens
 * at once, or for a wake with `waitsItsTurn` once the chat has no other reply open, and then passes them on in order.
 */
export declare class WakeTurn implements ITurnListener {
  /**
   * The variables that give the turn's process the turn's own sender token.
   */
  public readonly environment: Readonly<Record<string, string>>;

  /**
   * Whether the reply's member plans first when the turn begins, so the provider runs it in its plan mode.
   */
  public readonly planFirst: boolean;

  /**
   * The id of the mode the chat holds for the reply's member when the turn begins, which the provider runs the turn in; `null` keeps the
   * session's last mode.
   */
  public readonly mode: string | null;

  /**
   * @param environment The variables with the turn's sender token.
   * @param planFirst Whether the reply's member plans first when the turn begins.
   * @param adoptSender Routes another sender token to the turn's reply until it ends; refuses every token by default.
   * @param mode The id of the mode the chat holds for the reply's member when the turn begins, or `null` (the default).
   * @param reach Reads what a fresh launch for the turn would reach now; by default it reads `null`, which no provider checks.
   * @param readPlanFirst Reads whether the reply's member plans first now; answers `planFirst` by default.
   * @param readInstructionEdits Reads the person's edits of the texts TeamRun adds, as they are now; none by default.
   */
  public constructor(environment: Readonly<Record<string, string>>, planFirst?: boolean, adoptSender?: (token: string) => boolean, mode?: string | null,
    reach?: () => Promise<WakeReach | null>, readPlanFirst?: () => Promise<boolean>,
    readInstructionEdits?: () => Promise<ReadonlyMap<string, string>>);

  /**
   * Reads, each time it is called, what a fresh launch for the turn would reach now: the account a new message would use, whether the
   * member reads only, and the shared servers assigned to that account and member. A provider reads it right before it runs the turn on a
   * live session, after the turn's reply follows it, and stops the turn and retires the session when the session reaches more.
   * @returns The reach, or `null` when it is unknown.
   */
  public reachAsync(): Promise<WakeReach | null>;

  /**
   * Reads whether the reply's member plans first now, which may differ from `planFirst` once the chat changed it after the turn began, so a provider
   * can check it again right before it lets the turn's tools run.
   * @returns Whether the member plans first now.
   */
  public plansFirstNowAsync(): Promise<boolean>;

  /**
   * Reads the person's edits of the texts TeamRun adds, as they are now, so a provider builds the turn's prompt with them right before it sends it.
   * @returns The edits, as `Resources.formatInstruction` takes them.
   */
  public instructionEditsNowAsync(): Promise<ReadonlyMap<string, string>>;

  /**
   * Sets how `selectServersAsync` picks the shared servers, once the turn's reply runs.
   * @param select Picks the servers for an account, until the signal aborts.
   */
  public selectServersWith(select: (provider: Provider | null, signal: AbortSignal) => Promise<SharedMcpSelection>): void;

  /**
   * Picks the shared MCP servers for the turn, each with its values, as they are set now: when the turn starts to work, or right after the
   * person approved its plan when it began in plan mode.
   * @param provider The account the turn runs on.
   * @param signal Ends the pick: it then answers with none.
   * @returns The servers assigned to the account and member, or none while the reply only reads, plans or may not work yet.
   */
  public selectServersAsync(provider: Provider | null, signal: AbortSignal): Promise<SharedMcpSelection>;

  /**
   * Routes the sender token of the turn whose process runs this one, which that process's environment still holds, to this turn's reply until the reply
   * ends, so a `teamrun` command from the process acts as the reply. Refuses a token still routed to a running turn, this turn's own included, and any
   * token once the reply has ended.
   * @param token The sender token the process holds.
   * @returns Whether the token now acts as the reply.
   */
  public adoptSender(token: string): boolean;

  /**
   * Sets how the provider interrupts the turn, for a Stop on its reply, and for its reply's end.
   * @param interrupt Interrupts the provider's turn, given the reason of the reply's signal, a `ReplyEndedException` when the reply ended by itself.
   */
  public onInterrupt(interrupt: (reason?: unknown) => void): void;

  /**
   * Hears the tools TeamRun opens for the turn once its reply follows it, or at once when they are open, so the provider can adopt
   * its process's kept token for them.
   * @param handler Hears the turn's tools.
   * @returns A promise that settles at once while the tools aren't open, and otherwise once the handler has finished.
   */
  public onToolsAsync(handler: (tools: TurnTools) => Promise<void>): Promise<void>;

  /**
   * Hears that the turn's reply follows it, or at once when it already does, so a provider that starts the wake's turn itself starts it only
   * when the chat runs the reply, and never ahead of a reply queued before it.
   * @param handler Hears that the reply follows.
   */
  public onFollowed(handler: () => void): void;

  /**
   * Gives the turn the tools TeamRun opened for it; none changes nothing.
   * @param tools The turn's tools, or null when TeamRun serves none.
   * @returns A promise that settles once each handler waiting for the tools has finished, one at a time in the order they were added; it rejects
   * with the first handler's failure.
   */
  public useToolsAsync(tools: TurnTools | null): Promise<void>;

  /**
   * Interrupts the provider's turn, as for a reply stopped before it started.
   * @param reason The reason of the reply's signal; left out for a stop.
   */
  public cancel(reason?: unknown): void;

  /**
   * Ends the turn with the provider's result.
   * @param result The result.
   */
  public end(result: TurnResult): void;

  /**
   * Passes the kept reports to the reply's listener one at a time, in order, each after the one before it has finished, and the later ones as they
   * come, until the turn ends. A report that comes while the kept ones are still passing waits behind them; an answer to a kept approval or question
   * returns once all the kept reports have passed.
   * @param target The reply's listener.
   * @param signal Aborts when the reply is stopped, which interrupts the provider's turn.
   * @returns The turn's result, once every kept report has passed; rejects when the listener fails on a kept report.
   */
  public follow(target: ITurnListener, signal: AbortSignal): Promise<TurnResult>;

  /** @inheritdoc */
  public onStartedAsync(start: TurnStart): Promise<void>;
  /** @inheritdoc */
  public onDetailAsync(detail: TurnDetail): Promise<void>;
  /** @inheritdoc */
  public onThinking(): void;
  /** @inheritdoc */
  public onCompacting(compacting: boolean): void;
  /** @inheritdoc */
  public onRetrying(retry: TurnRetry | null): void;
  /** @inheritdoc */
  public onCommandMovable(command: MovableCommand): void;
  /** @inheritdoc */
  public onSteerable(steer: ((steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>) | null, hold?: SteerHold | null): void;
  /** @inheritdoc */
  public onCommandSettled(toolUseId: string): void;
  /** @inheritdoc */
  public onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal): Promise<string>;
  /** Passes the check on to the listener the wake runs under, once it has one; `false` when that listener doesn't check. */
  public onPlanLeavingAsync(): Promise<boolean>;
  /** @inheritdoc */
  public onPlanLeft(): void;
  /** @inheritdoc */
  public onPlanReturned(): void;
  /** @inheritdoc */
  public onWorkingMode(mode: string): void;

  /**
   * @inheritdoc
   */
  public onQuestionsAsked(ask: QuestionAsk, signal?: AbortSignal): Promise<readonly QuestionAnswer[] | null>;
  /** @inheritdoc */
  public onQuestionsPostedAsync(ask: QuestionAsk): Promise<void>;
  /** @inheritdoc */
  public onObservedAsync(observed: ObservedSettings): Promise<void>;
  /** @inheritdoc */
  public onUsageAsync(usage: ReplyUsage): Promise<void>;
  /** @inheritdoc */
  public onPlanUsageAsync(windows: readonly PlanWindow[], readAt: string): Promise<void>;
  /** @inheritdoc */
  public onPlanLeftAsync(mode: string): Promise<void>;
  /** @inheritdoc */
  public onTaskStartedAsync(start: TaskStart): Promise<void>;
  /** @inheritdoc */
  public onTaskOutput(taskId: string, text: string): void;
  /** @inheritdoc */
  public onTaskEndedAsync(end: TaskEnd): Promise<void>;
  /** @inheritdoc */
  public onRemindersAsync(report: ReminderReport): Promise<void>;
  /** @inheritdoc */
  public onWakeOwed(taskId: string | null): void;
  /** @inheritdoc */
  public onWakeDropped(taskId: string | null): void;
  /**
   * Passes the wake to the reply's listener, or returns `null` before the reply follows the turn.
   * @param wake What started the next turn.
   */
  public onWakeAsync(wake: TurnWake): Promise<WakeTurn | null>;
  /** @inheritdoc */
  public onSharedServerFailedAsync(failure: SharedMcpFailure): Promise<void>;
}

/** Which retry of a failed request a provider is on, and why the request failed. */
export declare class TurnRetry {
  /** Which retry this is, from 1. */
  public readonly attempt: number;
  /** How many retries the provider makes at most. */
  public readonly maximum: number;
  /** Why the request failed, in words the person reads. */
  public readonly reason: string;

  /**
   * Initializes the retry.
   * @throws ArgumentOutOfRangeException when the attempt or the maximum isn't a positive integer.
   * @throws ArgumentException when the reason is blank.
   */
  public constructor(attempt: number, maximum: number, reason: string);
}

/** Replaces each place a secret appears in a text or a JSON value with `Resources.maskedSecret`, so what is kept holds no secret. */
export declare class SecretMask {
  /** The secrets, without empty ones. */
  public readonly secrets: readonly string[];

  /** Initializes the mask; an empty secret is dropped, since it would match everywhere. */
  public constructor(secrets: readonly string[]);

  /** The text with each secret replaced. */
  public text(value: string): string;
  /** A copy of the object with each secret replaced in every string it holds, at any depth. */
  public object(value: JsonObject): JsonObject;
  /** A copy of the value with each secret replaced in every string it holds, at any depth. */
  public value(value: JsonValue): JsonValue;
}

/**
 * The facts an adapter reports when the provider accepts a turn.
 */
export declare class TurnStart {
  /**
   * The native session the turn runs in, or `null` when the provider has none.
   */
  public readonly nativeSessionId: string | null;
  /**
   * Whether the session was resumed rather than started.
   */
  public readonly resumedNativeSession: boolean;
  /**
   * Adapter-reported placement of role instructions.
   */
  public readonly roleApplied: RoleApplication | null;

  /**
   * Initializes the start.
   * @param nativeSessionId The native session id, or `null`; a non-null id must not be blank.
   * @param resumedNativeSession Whether the session was resumed.
   * @throws ArgumentException when a resumed session has no id or a non-null id is blank.
   */
  public constructor(nativeSessionId: string | null, resumedNativeSession: boolean, roleApplied?: RoleApplication | null);
}

/**
 * A command a turn waits on that its provider can move to the background, keyed by the `toolUseId` of its command detail, or by the `toolCallId` of an
 * Agent Client Protocol step.
 */
export declare class MovableCommand {
  /**
   * The `toolUseId` of the command's detail payload, or the `toolCallId` of an Agent Client Protocol step's.
   */
  public readonly toolUseId: string;
  /**
   * Asks the provider to move the command to the background; resolves `false` when the provider found nothing to move, which drops the
   * command, and rejects with the provider's reason when it refused, which keeps it.
   */
  public readonly move: () => Promise<boolean>;

  /**
   * Initializes the command.
   * @param toolUseId The command's tool use id.
   * @param move How to move it.
   * @throws ArgumentException when `toolUseId` is blank.
   */
  public constructor(toolUseId: string, move: () => Promise<boolean>);
}

/**
 * A command an adapter reports running in the background: the provider's id for it, its command
 * line, and how to stop it through the provider or the process that owns it.
 */
export declare class TaskStart {
  /**
   * The provider's id of the task, unique within its reply.
   */
  public readonly taskId: string;
  /**
   * The command line, as the provider reports it.
   */
  public readonly command: string;
  /**
   * Asks the provider or the owning process to stop the task; rejects with the provider's reason
   * when it refuses. The end arrives through `ITurnListener.onTaskEnded`.
   */
  public readonly stop: () => Promise<void>;
  /**
   * The `SubAgent.toolUseId` of the sub-agent the task runs, so its stop stops that sub-agent, or `null` for a command.
   */
  public readonly subAgentId: string | null;
  /**
   * False for a task that has no stop of its own: Core keeps its stop for the reply's Stop but doesn't list it among the background tasks,
   * so neither its sub-agent's row nor the Background tasks view shows a Stop for it.
   */
  public readonly hasOwnStop: boolean;
  /**
   * What the task is for, as the provider describes it apart from its command, or `null`; the reply's step
   * then names it when it can.
   */
  public readonly description: string | null;

  /**
   * Initializes the start.
   * @param taskId The provider's id of the task.
   * @param command The command line.
   * @param stop How to stop the task.
   * @param subAgentId The `SubAgent.toolUseId` of the sub-agent the task runs, or `null`; blank is `null`.
   * @param hasOwnStop Whether the task has a stop of its own; `true` by default.
   * @param description What the task is for, or `null`, the default; blank is `null`.
   * @throws ArgumentException when `taskId` or `command` is blank.
   */
  public constructor(taskId: string, command: string, stop: () => Promise<void>, subAgentId?: string | null, hasOwnStop?: boolean,
    description?: string | null);
}

/**
 * A reply that runs now.
 */
export declare class RunningReply {
  /**
   * The reply's message id.
   */
  public readonly messageId: string;
  /**
   * The name of the teammate who replies.
   */
  public readonly teammate: string;

  /**
   * Initializes the running reply.
   * @param messageId The reply's message id.
   * @param teammate The name of the teammate who replies.
   */
  public constructor(messageId: string, teammate: string);
}

/**
 * A wake waiting for its chat's folder to be free, while another reply or a rewind holds it.
 */
export declare class HeldWake {
  /**
   * The id of the reply whose teammate it wakes.
   */
  public readonly messageId: string;
  /**
   * The id of its chat.
   */
  public readonly chatId: string;
  /**
   * The folder it waits for.
   */
  public readonly folder: string;

  /**
   * Initializes the held wake.
   * @param messageId The id of the reply whose teammate it wakes.
   * @param chatId The id of its chat.
   * @param folder The folder it waits for.
   */
  public constructor(messageId: string, chatId: string, folder: string);

  /**
   * The folder's name, or its whole path for a root, such as `/` or `D:\`, which has none.
   */
  public get folderName(): string;
}

/**
 * Reads the work that runs apart from a running reply and says when it changes.
 */
export interface ILastingWorkSource {
  /**
   * Reads the work that runs now.
   * @returns A promise of the work.
   */
  readLastingWorkAsync(): Promise<readonly LastingWork[]>;

  /**
   * Calls a listener when the work may have changed.
   * @param listener The listener.
   * @returns What removes the listener.
   */
  onLastingWorkChanged(listener: () => void): () => void;
}

/**
 * What a piece of lasting work is, which decides how the app counts it.
 */
export declare enum LastingWorkKind {
  /**
   * A command running in the background.
   */
  Command = "Command",

  /**
   * A sub-agent.
   */
  SubAgent = "SubAgent",

  /**
   * A wait for other work, which isn't counted.
   */
  Wait = "Wait"
}

/**
 * Work that runs apart from a running reply, reported to Noldova Desktop so a restart or a quit asks first.
 */
export declare class LastingWork {
  /**
   * What the work is.
   */
  public readonly kind: LastingWorkKind;
  /**
   * Its key, unique among the work read together and the same while it runs.
   */
  public readonly key: string;
  /**
   * What the person is told, naming the teammate.
   */
  public readonly description: string;
  /**
   * Stops the work, or `null` for work with nothing of its own to stop.
   */
  public readonly stop: (() => Promise<void>) | null;

  /**
   * Initializes the work.
   * @param kind What the work is.
   * @param key Its key.
   * @param description Its description.
   * @param stop How to stop it, or `null`; `null` by default.
   * @throws ArgumentException when `key` or `description` is blank.
   */
  public constructor(kind: LastingWorkKind, key: string, description: string, stop?: (() => Promise<void>) | null);
}

/**
 * How a background command ended: its exit code, or the signal that ended it, or why it couldn't run.
 */
export declare class CommandExit {
  /**
   * The exit code, or `null` when a signal ended it or it never ran.
   */
  public readonly code: number | null;

  /**
   * The signal that ended it, or `null`.
   */
  public readonly signal: string | null;

  /**
   * Why it couldn't run, or `null` when it ran.
   */
  public readonly error: string | null;

  /**
   * Initializes the exit.
   * @param code The exit code.
   * @param signal The signal.
   * @param error Why it couldn't run; `null` by default.
   */
  public constructor(code: number | null, signal: string | null, error?: string | null);
}

/**
 * How a background task ended, as its provider reports it.
 */
export declare class TaskEnd {
  /**
   * The provider's id of the task.
   */
  public readonly taskId: string;
  /**
   * How the task ended; never `Running`.
   */
  public readonly status: BackgroundTaskStatus;
  /**
   * The reported exit code, or `null` when the provider reports none.
   */
  public readonly exitCode: number | null;
  /**
   * Why TeamRun ended the task itself, as a sentence a person reads, which its row and a note in the reply that started it show, or `null`.
   */
  public readonly reason: string | null;

  /**
   * Initializes the end.
   * @param taskId The provider's id of the task.
   * @param status How the task ended.
   * @param exitCode The reported exit code; `null` by default.
   * @param reason Why TeamRun ended the task itself; `null` by default.
   * @throws ArgumentException when `taskId` is blank or `status` is `Running`.
   */
  public constructor(taskId: string, status: BackgroundTaskStatus, exitCode?: number | null, reason?: string | null);
}

/**
 * TeamRun's record in one data directory: the EF Core-style context over the SQLite database
 * `teamrun.db`, reached through `database` with its migrations and the change feed
 * (`database.changeFeed`, over the framework-owned `__changes` table; payloads are the records'
 * JSON text, and a message's only its id, `{"id": ...}`). The services are the only code that reads and writes through it, and the runtime
 * keeps one context per data directory.
 * @remarks
 * Async disposable: `await using context = await DatabaseContext.openAsync(directory)` closes the connection at the end
 * of the block.
 */
export declare class DatabaseContext extends DbContext<SqlConnection, SqlMigration> {
  /**
   * Coordinates operations on overlapping projects in this runtime.
   */
  public readonly projectActivity: ProjectActivity;
  /**
   * Keeps a cleaning of a chat's scratch folder and the replies that use it apart.
   */
  public readonly scratchActivity: ScratchActivity;
  /**
   * The data directory the database lives in.
   */
  public readonly dataDirectory: string;
  /**
   * The own folders of the conversations without a project, under the data directory.
   */
  public readonly chatFolders: ChatFolders;
  /**
   * The chats' scratch folders, under the data directory.
   */
  public readonly chatScratch: ChatScratchFolders;
  /**
   * The person's edits of the texts TeamRun adds for teammates, which a turn reads as it starts.
   */
  public readonly instructionEdits: InstructionEditStore;
  /**
   * The teammates' open flags for the person.
   */
  public readonly personFlags: PersonFlagStore;
  /**
   * The pushes teammates made and their pull requests.
   */
  public readonly branchPushes: BranchPushStore;
  /**
   * What TeamRun knows about each provider's newest version and its last update.
   */
  public readonly providerUpdates: ProviderUpdateStore;
  /**
   * The files each delete left to remove.
   */
  public readonly owedRemovals: OwedRemovalStore;
  /**
   * The messages table, through which everything reads and writes messages, so no read shows a running reply without its newest steps.
   */
  public readonly messageTable: MessageTable;

  /** Stores the long values of new messages apart after their save, which `reclaimOwedSpace` starts for those an earlier run left whole. */
  public readonly messageShortening: MessageShortening;

  private constructor(options: DbContextOptions<SqlConnection, SqlMigration>, dataDirectory: string, log: ILog | null, timer: ITimer, stored: StoredValues);

  /**
   * Opens the data directory's database through `DbContextOptionsBuilder.useSQLite`, creating the
   * directory and file when absent, and applies pending migrations, each in its own transaction. A search index a
   * `VACUUM` left owed stays owed: only a reclaim makes it again, so it never holds an opening.
   * @param dataDirectory The data directory; must not be blank.
   * @param log Where a reclaim that fails is logged; none by default.
   * @param timer Waits out a reclaim's rests; Node's own timers by default.
   * @param stored Keeps the long values of settled messages apart; values of 2 KB and longer by default.
   * @returns A promise of the context, which the caller disposes with `await using`.
   * @throws ArgumentException when the directory is blank.
   * @throws ServiceException with versionMismatch when the database's applied migrations aren't a prefix of the catalog's,
   * as for a database a newer version wrote.
   */
  public static openAsync(dataDirectory: string, log?: ILog | null, timer?: ITimer, stored?: StoredValues): Promise<DatabaseContext>;

  /**
   * Opens a database whose schema its host has migrated, applying no migrations.
   * @param options The database's provider and data source.
   * @param dataDirectory The data directory, where files beside the database live; must not be blank.
   * @param log Where a reclaim that fails is logged; none by default.
   * @param timer Waits out a reclaim's rests; Node's own timers by default.
   * @param stored Keeps the long values of settled messages apart; values of 2 KB and longer by default.
   * @returns The context.
   * @throws ArgumentException when the directory is blank.
   */
  public static attach(options: DbContextOptions<SqlConnection, SqlMigration>, dataDirectory: string, log?: ILog | null,
    timer?: ITimer, stored?: StoredValues): DatabaseContext;

  /**
   * Records an entity's deletion in the change feed: removes every change recorded for it, which hold its content, then
   * appends one `Delete` change whose payload carries the id only, `{"id": entityId}`.
   * @param entity The entity's change-feed name, a `ChangeEntity` value.
   * @param entityId The entity's id.
   * @param transaction The transaction the entity's rows are deleted in.
   * @returns A promise that resolves once the change is appended.
   */
  public recordDeletionAsync(entity: string, entityId: string, transaction: SqlTransaction): Promise<void>;

  /**
   * Records `Resources.mergeWork` and `Resources.vacuumWork` as owed in a delete's own transaction, with one statement,
   * `Resources.oweReclaims`, raising the generation of a kind already owed, so the debt commits with the delete or not at all and a
   * reclaim running meanwhile leaves it owed. Call `reclaimSpace` once the transaction ended.
   * @param transaction The delete's transaction.
   * @returns A promise that resolves once the work is recorded.
   */
  public oweReclaimAsync(transaction: SqlTransaction): Promise<void>;

  /**
   * Runs the reclaim work `Resources.owedReclaimsTable` holds, in the background, off the caller's path, and nothing when none is owed. It reads
   * each kind with its generation once the event loop turned; a file `Resources.reclaimOwedFileName` an earlier version left owes both, and
   * `Resources.mergeWork` owed alone owes `Resources.vacuumWork` too, so what a resumed merge frees is given back. It merges the `messageText`
   * search index in steps, the first `Resources.beginMessageTextMerge` and each next one `Resources.mergeMessageTextStep`, also in a later
   * reclaim, resting after each with `StepPace.restAsync`, until `Resources.selectMessageTextStructure` shows no merge under way or
   * `Resources.mergeStepLimit` steps ran, so no index segment keeps a deleted message's entries; a delete since the merge began has one
   * more reclaim merge again. Then it gives the free pages back with
   * one `Resources.vacuumStatement` when more than half the file is free, its pages in use hold at most `Resources.vacuumLiveBytesLimit`, since
   * the `VACUUM` holds the runtime and every module sharing it for as long as it copies them, no reply is open, and `VacuumRoom` finds room on
   * the disks.
   * It makes those checks and the `VACUUM` in one turn of the connection, so no other write on it runs in between: in the connection's
   * transaction it reads the pages, the free pages, the page size, the message rowid gaps and whether a reply is open with one
   * `Resources.selectVacuumInputs`, and
   * when a `VACUUM` is due, owes `Resources.indexWork` with `Resources.oweIndex`, ends the transaction with `Resources.commitStatement`,
   * runs the `VACUUM`, begins again with `Resources.beginStatement` for the connection to commit, and reads the gaps again. Gaps that didn't
   * change clear `Resources.indexWork` in that transaction, and a `VACUUM` that fails clears it at once, since it renumbered nothing; else
   * the `VACUUM` renumbered the messages, so `Resources.indexWork` stays owed, which refuses each search, it logs
   * `Resources.messagesRenumbered`, and one more reclaim runs after this one. A reclaim that finds `Resources.indexWork` owed first makes the
   * index again with `SearchIndexRebuild`, in steps with a rest after each, and logs `Resources.messageTextRemade`; nothing else makes
   * it. One that fails, as on a full disk, is logged with `Resources.formatMessageTextNotRemade` and stays owed at the row it reached, and
   * until it's done no merge counts, since an entry of a deleted message may still sit under another's rowid, and no `VACUUM` runs, since it
   * could renumber the messages under the part that's done; the free pages still go back in steps. Before it gives any page back, a reclaim that
   * finds `Resources.changesWork` owed cuts the change feed's copies of messages with `MessageChangeCut`, in steps with a rest after each. One that
   * fails is logged with `Resources.formatMessageChangesNotCut` and stays owed at the change it reached, and what it had cut is still given back;
   * the messages that are gone or can't be read, so kept their copies, are logged with `Resources.formatMessageChangesKept`. After that cut, a
   * reclaim that finds `Resources.compactWork` owed stores older messages' long values apart with `MessageCompaction`, in steps with a rest
   * after each. One that fails, as when `DiskRoom` finds too little room, is logged with `Resources.formatMessagesNotCompacted` and stays owed
   * at the message it reached, and until it's done no `VACUUM` runs, since it could renumber the messages under the part that's done; the free
   * pages still go back in steps. The messages that can't be read, so stay whole, are logged with `Resources.formatMessagesKeptWhole`. Else, when a
   * disk's free space can't be read, logged with `Resources.formatVacuumSpaceUnread`, or when the `VACUUM` fails, it gives them back in steps of
   * `Resources.formatVacuumStep`, each sized to hold the runtime for about `Resources.reclaimStepMilliseconds`, resting after each too and
   * reading the free pages again after each, until none is left. Disposal ends a rest at once and stops it before a merge step, a vacuum
   * step or the `VACUUM` starts. It then checkpoints under `Resources.limitJournalSize` with `Resources.passiveCheckpoint`, which never waits for a reader,
   * writes `Resources.restartLog`, which restarts and truncates the write-ahead log when the checkpoint copied it all and no reader holds
   * it, checkpoints again, writes it once more and checkpoints a third time: a checkpoint counts only when `Resources.checkpointBusyColumn`
   * is 0 and its log and copied frames are equal and not negative, and the log restarted only when the last two count the same frames.
   * Each kind is cleared, with the generation it was read at, only once its work finished: the merge when it ran out of work, the vacuum
   * when it gave every page back, the log restarted and no merge is still owed; so a delete during the reclaim keeps both owed.
   * A call while a reclaim runs runs one more after it. A reclaim that fails, as when another connection keeps the database, is logged
   * with `Resources.formatSpaceNotReclaimed` and leaves the work owed for the next call, and for `reclaimOwedSpace` at the runtime's next start.
   */
  public reclaimSpace(): void;

  /**
   * Runs the reclaim work owed, as `reclaimSpace` does: work an earlier reclaim didn't finish, what a delete owed, or `Resources.vacuumWork`
   * alone that a migration which deleted rows, such as `CoalescedChangesMigration`, recorded in its transaction, which gives the free pages
   * back without merging the `messageText` index no delete touched. The runtime calls it once a start's first window has read its catalog,
   * so an owed reclaim doesn't hold the first window's loads.
   */
  public reclaimOwedSpace(): void;

  /**
   * Waits for the reclaim that runs, and the one requested after it, to end.
   * @returns A promise that resolves once no reclaim runs; it never rejects.
   */
  public whenReclaimedAsync(): Promise<void>;

  /**
   * Stops `messageShortening` without waiting for its worker and a running reclaim after its current step, waits for it, then closes the connection.
   * @returns A promise that resolves once the connection is closed.
   */
  public override [Symbol.asyncDispose](): Promise<void>;
}

/**
 * The own folders of the chats without a project, `<data directory>/chats/<chat id>`. Each is its own Git root, a
 * `.git` folder with no commit written by TeamRun, so Git and the agents that look for a project's root stop at it instead of
 * walking up to a folder above. The `.git` is never counted, copied, or kept by the checkpoints module.
 */
export declare class ChatFolders {
  /**
   * @param dataDirectory The data directory.
   */
  public constructor(dataDirectory: string);

  /**
   * @param chatId The conversation id.
   * @returns The folder's path, whether or not it exists.
   */
  public pathOf(chatId: string): string;

  /**
   * @param chatId The conversation id.
   * @returns The folder's path; `null` when it is missing.
   * @throws {OutsideDataFolderException} When the id isn't a plain name, or the folder is a link.
   */
  public find(chatId: string): string | null;

  /**
   * Makes the folder and its Git root when either is missing, keeping what the folder holds; the Git root's `HEAD`, which tells
   * whether the root is made, is written beside it as `Resources.chatGitHeadDraftFileName` and renamed, so a write cut short is
   * made again by the next call.
   * @param chatId The conversation id.
   * @returns The folder's path.
   * @throws {Error} When the system refuses to make it.
   */
  public prepare(chatId: string): string;

  /**
   * Counts the folder's files, at any depth, its `.git` left out, reading the folder asynchronously.
   * @param chatId The conversation id.
   * @returns The count; 0 when the folder is missing.
   */
  public countFilesAsync(chatId: string): Promise<number>;

  /**
   * Copies everything in the folder but its `.git` into a target folder, keeping each path and copying links as they are, reading
   * and writing asynchronously. Refused whole, before anything is copied, when the target already holds one of the paths, unless
   * both are folders, or when a link would point elsewhere once moved.
   * @param chatId The conversation id.
   * @param target The target folder, a project's root.
   * @param copies Receives each file and folder it makes in the target, in the order it makes them, also when it fails partway,
   * for `removeCopiesAsync`.
   * @throws ServiceException named `ErrorCode.Conflict` with the clashing paths or the links, relative to the folder.
   * @throws {Error} When the system refuses a copy; what it made before stays, listed in `copies`.
   */
  public copyToAsync(chatId: string, target: string, copies: string[]): Promise<void>;

  /**
   * Removes what a copy made, newest first, trying every one, so the target is as it was.
   * @param copies The paths `copyToAsync` listed.
   * @returns The paths it couldn't remove after retrying a few times, newest first; none when all are gone.
   */
  public static removeCopiesAsync(copies: readonly string[]): Promise<readonly string[]>;

  /**
   * Deletes the folder with what it holds; nothing when it is missing.
   * @param chatId The conversation id.
   * @throws {OutsideDataFolderException} When the id isn't a plain name, or the folder is a link.
   * @throws {Error} When the system refuses, after retrying a few times.
   */
  public remove(chatId: string): void;
}

/**
 * The chats' scratch folders, `<data directory>/scratch/<chat id>`, beside the chats' own folders and never inside a working
 * folder, so no checkpoint covers them. A teammate keeps the scripts, notes, probes and outputs it makes for itself there, and every
 * provider writes there without asking; a chat's scratch folder goes when the chat does.
 */
export declare class ChatScratchFolders {
  /**
   * @param dataDirectory The data directory.
   */
  public constructor(dataDirectory: string);

  /**
   * @param chatId The conversation id.
   * @returns The folder's path, whether or not it exists.
   */
  public pathOf(chatId: string): string;

  /**
   * Finds the folder only when it is the chat's own, so one replaced by a link never opens the files the link leads to.
   * @param chatId The conversation id.
   * @returns The folder's path; `null` when it is missing, can't be read, or it or the `scratch` folder is a link.
   */
  public findOwn(chatId: string): string | null;

  /**
   * Makes the folder when it is missing, keeping what it holds.
   * @param chatId The conversation id.
   * @returns The folder's path.
   * @throws {Error} When the system refuses to make it.
   */
  public prepare(chatId: string): string;

  /**
   * @returns The ids of the folders under the data directory's `scratch` folder, in no set order.
   */
  public list(): readonly string[];

  /**
   * Removes the folder and what it holds, if it exists.
   * @param chatId The conversation id.
   * @throws {OutsideDataFolderException} When the id isn't a plain name, or the folder is a link.
   * @throws {Error} When the system refuses to remove it.
   */
  public remove(chatId: string): void;
}

/**
 * Checks whether a path is a folder within a deadline, so a disconnected drive or share doesn't hold
 * up its caller. Any failure to read the path counts as missing. Each check reads the path anew, except
 * that while a read of the path has passed its deadline unanswered, a new check waits on that read
 * instead of starting another, so a stalled drive or share holds one thread, not one per check.
 */
export declare class FolderProbe {
  /**
   * Initializes the probe.
   * @param statAsync Reads a path's details, such as `stat` from `node:fs/promises`.
   * @param timings How long a check waits for its read, and a listing for its checks.
   * @param timer Waits out each deadline, a wait that ends once the work it bounds does.
   * @param lstatAsync Reads a path's own details without following a symbolic link; `lstat` from `node:fs/promises` by default.
   */
  public constructor(statAsync: (path: string) => Promise<{ isDirectory(): boolean }>, timings: FolderCheckTimings, timer: ITimer,
    lstatAsync?: (path: string) => Promise<{ isDirectory(): boolean; isSymbolicLink(): boolean }>,
    readFileAsync?: (path: string, within: string) => Promise<LinkedFile | null>);

  /**
   * Checks a path.
   * @param path The path.
   * @returns What the check found, or `FolderState.Unreachable` once the timings' deadline passes.
   */
  public checkAsync(path: string): Promise<FolderState>;

  /**
   * Checks a path a reply links to. At most `Resources.maximumLinkedFolderChecks` such reads run at once,
   * and a check waits its turn within its deadline. While that many reads have passed their deadline
   * unanswered, a check of another path answers `FolderState.Unreachable` at once and starts no read, so
   * links to a stalled share hold at most that many threads, whatever a reply names.
   * @param path The path.
   * @param within The folder the path lies in: each entry from it to the path is read without following a symbolic link, and a link, a
   * file or a missing entry on the way leaves the path out as missing. `null`, the default, reads the path following links.
   * @returns What the check found, or `FolderState.Unreachable` once the timings' deadline passes or while
   * the reads are stalled.
   */
  public checkLinkedAsync(path: string, within?: string | null): Promise<FolderState>;

  /**
   * Waits for a listing's checks, but no longer than the timings' list wait.
   * @param checks The checks.
   */
  public withinListWaitAsync(checks: Promise<unknown>): Promise<void>;

  /**
   * Reads the head of a file a message links to, sharing the limit of `checkLinkedAsync`: at most
   * `Resources.maximumLinkedFolderChecks` linked reads run at once, a read waits its turn within its deadline, and while that many
   * reads have passed their deadline unanswered, a read of another file answers `null` at once and starts none.
   * @param path The file's path.
   * @param within The folder the file lies in: each entry from it to the file is read without following a symbolic link, and a
   * link, a missing entry or anything but folders on the way and a regular file at its end leaves the file unread.
   * @returns The file's name, folder, first lines and time, or `null` when it is left unread, its read fails or the timings'
   * deadline passes.
   */
  public readLinkedFileAsync(path: string, within: string): Promise<LinkedFile | null>;
}

/**
 * How long a check of a project's folder waits for its read, and a projects listing for its checks.
 */
export declare class FolderCheckTimings {
  /**
   * Milliseconds a check waits for its read before it counts the folder unreachable.
   */
  public readonly deadline: number;
  /**
   * Milliseconds a listing waits for its checks before it answers each folder's last known state.
   */
  public readonly listWait: number;

  /**
   * @param deadline Milliseconds a check waits for its read; a positive integer.
   * @param listWait Milliseconds a listing waits for its checks; a positive integer.
   * @throws ArgumentOutOfRangeException when either isn't a positive integer.
   */
  public constructor(deadline: number, listWait: number);

  /**
   * Returns the production timings: `Resources.folderCheckDeadline` and `Resources.projectListWait`.
   * @returns The timings.
   */
  public static createDefault(): FolderCheckTimings;
}

/**
 * Allows concurrent provider turns while excluding rewinds and disruptive metadata operations on overlapping roots.
 * Nested folders of a Git working tree share one root. Coordination belongs to one runtime and does not lock external tools.
 */
export declare class ProjectActivity {
  /**
   * Registers a provider turn alongside any other turns on the same working files.
   * @param rootPath The project's filesystem path.
   * @returns A unique activity key to pass to `leave` when this turn ends.
   * @throws ServiceException when an overlapping root is being rewound.
   * @throws Error when resolving an existing filesystem path fails.
   */
  public enterTurn(rootPath: string): string;

  /**
   * Registers a provider turn as `enterTurn` does, unless an overlapping root is being rewound.
   * @param rootPath The project's filesystem path.
   * @returns A unique activity key to pass to `leave`, or null while an overlapping root is being rewound.
   * @throws Error when resolving an existing filesystem path fails.
   */
  public tryEnterTurn(rootPath: string): string | null;

  /**
   * Waits for the next rewind to end, on any root, or for `releaseWaiting`.
   * @returns A promise that resolves once it has.
   */
  public whenReleasedAsync(): Promise<void>;

  /**
   * Ends every current wait of `whenReleasedAsync`, such as at shutdown.
   */
  public releaseWaiting(): void;

  /**
   * Waits until none of the roots overlaps a root being rewound, at once when none does, and in the same step claims each as a turn does,
   * so no rewind of them can start between the wait and the claim. Turns don't delay it.
   * A rewind held only for its restore that outlived its deadline isn't waited for, at the start or once it becomes so.
   * @param rootPaths The filesystem paths.
   * @returns One activity key per path, in order, each to pass to `leave`.
   * @throws {ServiceException} `Conflict` with `formatRestoreFinishing` when a rewind of one of them is held only for its late restore.
   * @throws Error when resolving an existing filesystem path fails.
   */
  public enterTurnsAsync(rootPaths: readonly string[]): Promise<readonly string[]>;

  /**
   * Rejects an operation that can't wait, such as one inside a transaction, while an overlapping root is being rewound. Turns don't refuse it.
   * @param rootPath The affected path.
   * @throws ServiceException when an overlapping root is being rewound.
   * @throws Error when resolving an existing filesystem path fails.
   */
  public requireNoRewind(rootPath: string): void;

  /**
   * Claims an idle root exclusively for a rewind.
   * @param rootPath The project's filesystem path.
   * @returns A unique activity key to pass to `leave`.
   * @throws ServiceException when an overlapping root is already active.
   * @throws Error when resolving an existing filesystem path fails.
   */
  public enter(rootPath: string): string;

  /**
   * Claims several idle roots exclusively at once, all or none, so roots that overlap each other don't refuse one another.
   * @param rootPaths The filesystem paths.
   * @param own Turn keys of the caller's own, which don't refuse the claim.
   * @returns One activity key per path, in order, each to pass to `leave`.
   * @throws ServiceException when a root overlapping any of them is already active; none is then claimed.
   * @throws Error when resolving an existing filesystem path fails.
   */
  public enterAll(rootPaths: readonly string[], own?: readonly string[]): readonly string[];

  /**
   * Marks a rewind's claim as held only for its restore that outlived its deadline, so a turn, rewind or move it refuses says
   * `formatRestoreFinishing` rather than `formatProjectBusy`, and ends every current wait of `whenReleasedAsync` so a wait for the rewind
   * refuses rather than waits for the restore; a key that is no rewind's changes nothing.
   * @param id The key returned by `enter`.
   */
  public holdForRestore(id: string): void;

  /**
   * Releases one turn or rewind without affecting any other activity. Safe to repeat.
   * @param id The key returned by `enter` or `enterTurn`.
   */
  public leave(id: string): void;

  /**
   * Rejects metadata operations that would disrupt an active turn or rewind.
   * @param rootPath The affected project path.
   * @throws ServiceException when an overlapping root is active.
   * @throws Error when resolving an existing filesystem path fails.
   */
  public requireIdle(rootPath: string): void;

  /**
   * The root whose activity a path counts under: the top folder of its Git working tree, or the path itself outside one, with its links resolved,
   * so two projects whose paths reach one folder share it.
   * @param rootPath A filesystem path, which need not exist.
   * @returns The root.
   * @throws Error when resolving an existing filesystem path fails.
   */
  public static rootOf(rootPath: string): string;
}

/**
 * `IProjectsService` over a `DatabaseContext`: each write is the row and its change-feed entry in
 * one transaction. A project's id is a version 7 `Guid`, its name is the folder's name (the path
 * itself for a root folder), and its root path is stored resolved, so the same folder opens the
 * same project.
 */
export declare class ProjectsService implements IProjectsService {
  /**
   * Initializes the service over the context.
   * @param context The context of the data directory.
   * @param chats The conversations, deleted with their project.
   * @param drafts The drafts whose files go once the project is forgotten, or null.
   * @param events Where a change in a project folder's state is published, or null.
   * @param folders The probe that checks each folder within its deadline, and bounds a listing's wait for its checks.
   * @param log Where a check that fails, begun as a project opens, is written, or null.
   */
  public constructor(context: DatabaseContext, chats: IChatsService, drafts: IDraftsService | null, events: IEventSink | null,
    folders: FolderProbe, log: ILog | null);

  /**
   * Lists the projects, oldest first.
   * @param transaction The transaction to read in, or none.
   * @returns The projects.
   */
  public listProjectsAsync(transaction?: SqlTransaction): Promise<readonly Project[]>;

  /**
   * Lists the projects, oldest first, each with whether its folder is missing, unreachable or no
   * longer a folder. Checks every folder at once, waits a short bound for the checks, and answers
   * with each folder's last known state; a check that ends later still publishes its change.
   * @returns The listings.
   */
  public listAsync(): Promise<readonly ProjectListing[]>;

  /**
   * Checks a folder within the probe's deadline. For a project, keeps the state found unless a check
   * that began later, or forgetting the project, already kept one, and publishes `ProjectFolderChanged`
   * when it changes.
   * @param path The folder's path.
   * @param projectId The project the folder belongs to, or `null` for a chat without one.
   * @returns What the check found.
   */
  public checkFolderAsync(path: string, projectId: string | null): Promise<FolderState>;

  /**
   * Checks the attached folders of the chats without a project at once, waits up to the listing's wait for the checks, and answers
   * each folder with its last known state.
   * @returns Each attached folder once, with whether it is missing or unreachable.
   */
  public listAttachedFoldersAsync(): Promise<readonly AttachedFolderState[]>;

  /**
   * Checks a chat's attached folder within the probe's deadline, keeps the state found unless a check that began later already kept
   * one, and publishes `AttachedFolderChanged` when it changes.
   * @param path The attached folder's path.
   * @returns What the check found.
   */
  public checkAttachedFolderAsync(path: string): Promise<FolderState>;

  /**
   * Checks a path a reply links to, through the probe's limit on such reads.
   * @param path The path.
   * @param within The folder the path lies in, whose entries on the way to it are read without following a symbolic link, one of which
   * leaves the path out as missing; or `null`, the default, to follow links.
   * @returns What the check found.
   */
  public checkLinkedFolderAsync(path: string, within?: string | null): Promise<FolderState>;

  /**
   * Reads the head of a file a message links to, through the probe's limit on such reads.
   * @param path The file's path.
   * @param within The folder the file lies in, whose entries on the way to it are read without following a symbolic link.
   * @returns The file's name, folder, first lines and time, or `null` when it can't be read.
   */
  public readLinkedFileAsync(path: string, within: string): Promise<LinkedFile | null>;

  /**
   * Finds a project by id.
   * @param projectId The project id.
   * @param transaction The transaction to read in, or none.
   * @returns The project, or `null` when it does not exist.
   */
  public findAsync(projectId: string, transaction?: SqlTransaction): Promise<Project | null>;

  /**
   * Opens a folder as a project, creating the project on first open, and checks its folder in the
   * background, publishing a change and logging a check that fails.
   * @param params The absolute path of the folder.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The existing or created project.
   * @throws ServiceException (foundation) named `ErrorCode.InvalidParams` when the path is not absolute.
   */
  public openAsync(params: ProjectOpenParams, transaction?: SqlTransaction): Promise<Project>;

  /**
   * Forgets a project and deletes its conversations with their messages and approvals and logs the deletion with the project's last JSON; the folder is left
   * untouched, and the conversations' draft files go once its own transaction is committed, or once the work is done in the transaction given.
   * It owes the reclaim work in that transaction, as a chat's deletion does, even for a project without conversations, so the space the
   * project's rows and change-feed entries leave is given back, at once or after a restart.
   * @param params The project id.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The ids of the conversations it deleted.
   * @throws ServiceException (foundation) named `ErrorCode.NotFound` when the project does not exist, and
   * `ErrorCode.Conflict` while the project still has conversations.
   */
  public forgetAsync(params: ProjectIdParams, transaction?: SqlTransaction): Promise<readonly string[]>;

  /**
   * Reads the Projects view's layout from the `preferences` table.
   * @param transaction The transaction to read in, or none.
   * @returns The layout's JSON object, or `null` when none is kept.
   */
  public readLayoutAsync(transaction?: SqlTransaction): Promise<JsonObject | null>;

  /**
   * Keeps the Projects view's layout as it is in the `preferences` table, replacing the one kept, and records it in the
   * change feed.
   * @param params The layout.
   * @returns The layout kept.
   */
  public saveLayoutAsync(params: ProjectsLayoutSaveParams): Promise<JsonObject>;
}

/**
 * `IChatsService` over a `DatabaseContext`; deletion removes approvals, messages, the draft and the
 * conversation in one transaction, logging each row, and then the draft's files.
 */
export declare class ChatsService implements IChatsService {
  /**
   * Initializes the service over the context.
   * @param context The context of the data directory.
   * @param drafts The drafts a deleted conversation takes with it, or null when there are none.
   * @param log Where a failed move logs the copies it couldn't remove, or null for none.
   */
  public constructor(context: DatabaseContext, drafts?: IDraftsService | null, log?: ILog | null);

  /**
   * Lists memberships in join order; the conversation must exist.
   */
  public listMembersAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<readonly ChatMember[]>;

  /**
   * Lists the chats in which a teammate has its own permission mode, or model, effort and speed, the chat last updated first; none for an unknown teammate.
   */
  public listTeammateSettingsAsync(params: TeammateIdParams): Promise<readonly TeammateChatSettings[]>;

  /**
   * Adds a teammate once and marks the conversation edited; repeated additions preserve join time and session state and
   * change nothing.
   */
  public addMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<ChatMember>;

  /**
   * Removes an existing membership while its conversation is idle and marks the conversation edited; missing membership
   * is a no-op.
   */
  public removeMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<void>;

  /**
   * Finds a membership by both identities.
   */
  public findMemberAsync(params: ChatMemberParams, transaction?: SqlTransaction): Promise<ChatMember | null>;

  /**
   * Updates session state for an existing membership, with the account the session belongs to when it isn't the teammate's own, and records the change.
   */
  public setMemberSessionAsync(params: ChatMemberParams, nativeSessionId: string | null, resumedNativeSession: boolean,
    sessionProviderId?: string | null, transaction?: SqlTransaction): Promise<ChatMember>;

  /**
   * Puts back a membership's earlier session in one transaction, only while the membership still holds the session `expected`; says whether it did.
   */
  public restoreMemberSessionAsync(expected: string | null, before: ChatMember, transaction?: SqlTransaction): Promise<boolean>;

  /**
   * Sets the permission mode of an existing membership, or `null` to follow the teammate's own, keeping its session, and records the change.
   * @throws ServiceException with `NotFound` when the teammate isn't a member of the chat.
   */
  public setMemberModeAsync(params: ChatMemberModeParams, transaction?: SqlTransaction): Promise<ChatMember>;

  /**
   * Sets the model, effort and speed of an existing membership, or `null` to follow the teammate's own, keeping its session and mode, and records the change.
   * @throws ServiceException with `NotFound` when the teammate isn't a member of the chat.
   */
  public setMemberSettingsAsync(params: ChatMemberSettingsParams, transaction?: SqlTransaction): Promise<ChatMember>;

  /**
   * Turns the chat's Plan first on or off for every member, keeping its update time, and records the change; turning it on again makes
   * the members whose plan was approved plan first again, and anything else that changes nothing records nothing.
   * @throws ServiceException with `NotFound` when the chat doesn't exist.
   */
  public setPlanFirstAsync(params: ChatPlanFirstParams, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Records that a member's plan was approved, so that member's replies no longer plan first while the others' still do; keeps the update
   * time, and records nothing when it was already approved or the chat doesn't plan first.
   * @param chatId The chat.
   * @param teammateId The teammate, or `null` for the chat's own provider.
   * @param transaction The transaction to work in, or none for its own.
   * @param isCurrent Tells, as the change is written, whether the approval still holds; one that no longer does records nothing. It holds by default.
   * @throws ServiceException with `NotFound` when the chat doesn't exist.
   */
  public approvePlanAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction, isCurrent?: () => boolean): Promise<Chat>;

  /**
   * Records that a member's plan is no longer approved, so that member's replies plan first again, as when its approval couldn't go ahead;
   * keeps the update time, and records nothing when it wasn't approved or the chat doesn't plan first.
   * @param chatId The chat.
   * @param teammateId The teammate, or `null` for the chat's own provider.
   * @param transaction The transaction to work in, or none for its own.
   * @throws ServiceException with `NotFound` when the chat doesn't exist.
   */
  public reopenPlanAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Resets memberships for a provider rebind: each chat forgets the teammate's session, and the permission mode, model, effort and speed it chose for the earlier provider.
   * Rejects when an affected conversation has an open reply.
   */
  public resetTeammateSessionsAsync(teammateId: string, transaction?: SqlTransaction): Promise<void>;

  /**
   * Forgets the provider sessions a provider's profile directory holds before it moves: the native
   * sessions of the provider's direct replies so far are no longer resumed, a conversation's forked session
   * on it is dropped, and every membership of a teammate on it starts a fresh session; sessions on other
   * providers, and the provider's sessions after the move, are kept.
   * Rejects while a reply on the provider is open.
   */
  public resetProviderSessionsAsync(providerId: string, transaction?: SqlTransaction): Promise<void>;

  /**
   * Removes memberships before deleting a teammate; rejects while an affected conversation has an open reply.
   */
  public removeTeammateMembersAsync(teammateId: string, transaction?: SqlTransaction): Promise<void>;

  /**
   * @inheritdoc
   */
  public listAsync(params: ChatListParams, transaction?: SqlTransaction): Promise<readonly Chat[]>;

  /**
   * @inheritdoc
   */
  public listRecentAsync(limit: number): Promise<readonly Chat[]>;

  /**
   * @inheritdoc
   */
  public listEmptyAsync(params: ChatListParams): Promise<readonly Chat[]>;

  /**
   * @inheritdoc
   */
  public findAsync(chatId: string, transaction?: SqlTransaction): Promise<Chat | null>;

  /**
   * @inheritdoc
   */
  public findOrganizationChatAsync(chat: OrganizationChat, transaction: SqlTransaction): Promise<Chat | null>;

  /**
   * @inheritdoc
   */
  public recordPullRequestAsync(pullRequest: CreatedPullRequest, teammateId: string | null): Promise<boolean>;

  /**
   * @inheritdoc
   */
  public listPullRequestsAsync(): Promise<CreatedPullRequestList>;

  /**
   * @inheritdoc
   */
  public createAsync(params: ChatCreateParams, transaction?: SqlTransaction, organizationChat?: OrganizationChat | null,
    members?: readonly string[]): Promise<Chat>;

  /**
   * @inheritdoc
   */
  public listPlacedAsync(organizationId: string, transaction: SqlTransaction): Promise<readonly Chat[]>;

  /**
   * @inheritdoc
   */
  public setPlaceAsync(chatId: string, place: ChatPlace | null, transaction: SqlTransaction): Promise<Chat>;

  /**
   * @inheritdoc
   */
  public renameAsync(params: ChatRenameParams, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * @inheritdoc
   */
  public giveTitleAsync(chatId: string, title: string, transaction?: SqlTransaction): Promise<Chat | null>;

  /**
   * @inheritdoc
   */
  public touchAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * @inheritdoc
   */
  public setResponderAsync(params: ChatResponderParams, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * @inheritdoc
   */
  public moveProviderlessAsync(providerOf: (kind: string) => string | null, transaction?: SqlTransaction): Promise<readonly Chat[]>;

  /**
   * @inheritdoc
   */
  public moveAsync(params: ChatMoveParams, guardAsync?: () => Promise<void>, leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat>;

  /**
   * Deletes a conversation as `IChatsService.deleteAsync` says; given no transaction, it runs in its own and removes the
   * draft's files once that commits, and given one, it leaves the files to the caller.
   */
  public deleteAsync(params: ChatIdParams, transaction?: SqlTransaction, expectedFiles?: number | null,
    leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<void>;

  /**
   * @inheritdoc
   */
  public countFolderFilesAsync(params: ChatIdParams): Promise<number>;

  /**
   * @inheritdoc
   */
  public requireAttachableAsync(params: ChatFolderAttachParams): Promise<void>;

  /**
   * @inheritdoc
   */
  public attachFolderAsync(params: ChatFolderAttachParams, check: (path: string) => Promise<FolderState>, guardAsync?: () => Promise<void>,
    leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat>;

  /**
   * @inheritdoc
   */
  public detachFolderAsync(params: ChatIdParams, guardAsync?: () => Promise<void>, leavingAsync?: (chat: Chat, transaction: SqlTransaction) => Promise<void>): Promise<Chat>;

  /**
   * @inheritdoc
   */
  public addFolderAsync(params: ChatFolderAttachParams, check: (path: string) => Promise<FolderState>): Promise<Chat>;

  /**
   * @inheritdoc
   */
  public removeFolderAsync(params: ChatFolderAttachParams): Promise<Chat>;

  /**
   * @inheritdoc
   */
  public checkFoldersAsync(params: ChatIdParams, check: (path: string) => Promise<FolderState>): Promise<ChatMissingFolders>;

  /**
   * Removes a conversation's messages from a sequence on, with their approvals and every handover summary that covers one of them, logging every deletion.
   * @param chatId The conversation id.
   * @param fromSequence The sequence of the first message to remove.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The messages removed, in sequence order.
   * @throws ServiceException `NotFound` when the conversation does not exist.
   */
  public removeFromAsync(chatId: string, fromSequence: number, transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * @inheritdoc
   */
  public listRunOutputsAsync(params: ChatIdParams): Promise<readonly RunOutput[]>;

  /**
   * @inheritdoc
   */
  public saveRunOutputAsync(output: RunOutput, transaction?: SqlTransaction): Promise<void>;

  /**
   * Marks or clears the conversation's need for a fresh provider session, logging the update.
   * @param chatId The conversation id.
   * @param sessionReset The mark.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The conversation as stored.
   * @throws ServiceException `NotFound` when the conversation does not exist.
   */
  public setSessionResetAsync(chatId: string, sessionReset: boolean, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Remembers a person's answer for a GitHub account the chat's turns would sign in with though another is the default, keeping the
   * update time, and logs the update.
   * @param chatId The chat id.
   * @param login The account's login.
   * @param isAllowed Whether the chat may sign in with it.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The chat as stored.
   * @throws ServiceException `NotFound` when the chat does not exist.
   */
  public setGitHubAccountAnswerAsync(chatId: string, login: string, isAllowed: boolean, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Records the forked session a rewind made (clearing the reset mark), or forgets it, logging the update.
   * @param chatId The conversation id.
   * @param forkedSession The forked session, or `null`.
   * @param transaction The transaction to work in, or none for its own.
   * @returns The conversation as stored.
   * @throws ServiceException `NotFound` when the conversation does not exist.
   */
  public setForkedSessionAsync(chatId: string, forkedSession: ForkedSession | null, transaction?: SqlTransaction): Promise<Chat>;

  /**
   * Finds the conversations whose title contains a text, with SQLite's `LIKE`, or whose messages do, through the `messageText` index as
   * `searchMessagesAsync` reads it, a text of fewer than 3 characters in the last 2,000 index rows only: one hit per conversation, the title
   * when it matches and else the last saved matching message with a snippet, the latest conversation first, at most the limit, read in one
   * transaction. While the index is owed it reads nothing and starts `DatabaseContext.reclaimOwedSpace`, as `searchMessagesAsync` does.
   * @param params The text and the most hits.
   * @returns The hits.
   * @throws ServiceException with unavailable and `Resources.searchNotReady` while the index is owed.
   */
  public searchAsync(params: ChatSearchParams): Promise<ChatSearchResult>;

  /**
   * Finds chats for the window's search through SQLite's `LIKE` over each chat's title: with a blank text the latest updated
   * chats, else those whose title contains it, the latest updated first, at most the limit, each with the names of its
   * teammates in the order they joined, and a count of every chat that matches.
   * @param params The text, possibly blank, and the most chats.
   * @returns The chats and their total.
   */
  public findChatsAsync(params: ChatFindParams): Promise<ChatFindResult>;

  /**
   * Finds messages whose text details contain a text, as it was typed with any spaces around it, through the `messageText` FTS5 trigram index,
   * which indexes spaces as it does other characters, as one quoted phrase, so a
   * search reads the index rather than every message's JSON: the newest first, at most the limit, each with its chat, its
   * teammate and a snippet around the match, and a count of every message that matches, at most 1,000 and then `capped`. A
   * text of fewer than 3 characters, which a trigram can't match, is found by reading the text of the last 2,000 index rows with a
   * GLOB that folds case as the index does, and its result is `capped` once older rows go unread. While the index is
   * owed, as `SearchIndexRebuild.isOwedAsync` says in the same transaction, it reads nothing, and starts `DatabaseContext.reclaimOwedSpace`,
   * so an index whose making failed, as on a full disk, is tried again in the background.
   * @param params The text and the most messages.
   * @returns The messages and their total.
   * @throws ServiceException with unavailable and `Resources.searchNotReady` while the index is owed.
   */
  public searchMessagesAsync(params: ChatSearchParams): Promise<MessageSearchResult>;
}

/**
 * `IMessagesService` over a `DatabaseContext`.
 */
export declare class MessagesService implements IMessagesService {
  /**
   * Initializes the service over the context.
   * @param context The context of the data directory.
   */
  public constructor(context: DatabaseContext);

  /**
   * @inheritdoc
   */
  public listAsync(params: MessageListParams, transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * @inheritdoc
   */
  public listFirstAsync(params: MessageListParams): Promise<readonly Message[]>;

  /**
   * @inheritdoc
   */
  public listOutlinesAsync(chatId: string, afterSequence: number | null, transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * @inheritdoc
   */
  public listAskedAsync(replyIds: readonly string[], transaction?: SqlTransaction): Promise<readonly string[]>;

  /**
   * @inheritdoc
   */
  public pageAsync(params: MessagePageParams, transaction?: SqlTransaction, signal?: AbortSignal): Promise<MessagePage>;

  /**
   * @inheritdoc
   */
  public listEndedAfterAsync(chatId: string, beforeSequence: number, endedAfter: string, transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * @inheritdoc
   */
  public listRepliesEndedAfterAsync(chatId: string, teammateId: string | null, beforeSequence: number, endedAfter: string, transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * Lists a bounded page of matching provider replies without output or diff bodies, read in one transaction.
   * @param params Conversation, optional exclusive cursor, and page limit.
   * @param panel The panel whose replies to select.
   * @param transaction The transaction to read in, or none for its own.
   * @returns Matching summaries in descending sequence order and adjacent-page flags.
   */
  public replyPageAsync(params: MessagePageParams, panel: ReplyPanel, transaction?: SqlTransaction): Promise<ReplyPage>;

  /**
   * @inheritdoc
   */
  public findAsync(messageId: string, transaction?: SqlTransaction): Promise<Message | null>;

  /**
   * @inheritdoc
   */
  public findSummaryAsync(messageId: string, transaction?: SqlTransaction): Promise<ReplySummary | null>;

  /**
   * @inheritdoc
   */
  public readDetailsPageAsync(params: MessageDetailsPageParams, transaction?: SqlTransaction): Promise<Message | null>;

  /**
   * @inheritdoc
   */
  public readContentAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<ContentRange>;

  /**
   * @inheritdoc
   */
  public readCutAsync(params: MessageContentReadParams, transaction?: SqlTransaction): Promise<CutRange>;

  /**
   * @inheritdoc
   */
  public clearFinishedPlansAsync(chat: Chat, transaction?: SqlTransaction): Promise<PlansClearedPayload>;

  /**
   * @inheritdoc
   */
  public findOpenReplyAsync(chatId: string, transaction?: SqlTransaction): Promise<Message | null>;

  /**
   * @inheritdoc
   */
  public findLastUseAsync(chatId: string): Promise<string | null>;

  /**
   * @inheritdoc
   */
  public findLastReplyAsync(chatId: string, teammateId: string | null, beforeSequence: number, transaction?: SqlTransaction): Promise<Message | null>;

  /**
   * Finds the newest recorded native session for the requested kind and provider.
   * @param chatId The conversation to search.
   * @param kind The kind identifier.
   * @param providerId The provider identifier, or null for the default provider.
   * @returns The native session identifier, or null when no compatible session is recorded, after the chat's last reset of the default
   * teammate's session, that the provider hasn't forgotten.
   * @remarks Queries the database directly without loading transcript details.
   */
  public findResumableSessionAsync(chatId: string, kind: string, providerId: string | null, transaction?: SqlTransaction): Promise<string | null>;

  /**
   * @inheritdoc
   */
  public findWindowTokensAsync(providerId: string, model: string | null, transaction?: SqlTransaction): Promise<number | null>;

  /**
   * Finds an attachment that one of a conversation's messages holds.
   * @param chatId The conversation to search.
   * @param path The attachment's saved path.
   * @returns The attachment's metadata, or null when no message of the conversation holds that path.
   * @remarks Queries the database directly without loading transcripts.
   */
  public findAttachmentAsync(chatId: string, path: string, transaction?: SqlTransaction): Promise<MessageAttachment | null>;
  public findCheckpointAsync(messageId: string, transaction?: SqlTransaction): Promise<string | null>;
  public findEarlierCheckpointRefusalAsync(chatId: string, sequence: number, transaction?: SqlTransaction): Promise<string | null>;
  public findCheckpointFolderAsync(messageId: string, transaction?: SqlTransaction): Promise<string | null>;

  /**
   * Lists, for each teammate in each conversation, its latest reply that reports usage, by conversation and then oldest first.
   * @returns One entry per teammate and conversation; none for a pair whose replies report no usage, whose latest such reply is from a session since reset,
   * such as by a provider change, or for replies by no teammate.
   * @remarks Queries the database directly without loading transcripts.
   */
  public listTeammateUsageAsync(): Promise<readonly TeammateUsage[]>;

  /**
   * See {@link IMessagesService.findLastProvenanceAsync}.
   */
  public findLastProvenanceAsync(chatId: string, teammateId: string | null): Promise<Provenance | null>;

  /**
   * Lists each teammate's latest completed reply that has text, in any chat, by the end of the reply and then the latest saved.
   * @returns One entry per teammate that has such a reply, by teammate id.
   * @remarks One query over `messages`, reading each reply's text from the `messageText` index rather than its JSON, or from its JSON while
   * the index is owed, as `SearchIndexRebuild.isOwedAsync` says in the same transaction.
   */
  public listTeammateLastRepliesAsync(): Promise<readonly TeammateLastReply[]>;

  /**
   * Reads what a teammate worked on, from the replies it completed.
   * @param teammateId The teammate's id.
   * @returns The working folder of each chat it answered in, the latest first, and at most 20 Markdown and text files its replies created or changed,
   * each once, the latest changed first; a relative path is resolved against the chat's working folder, and a deleted file is left out.
   * @remarks Two queries through the `IX_messageFacts_teammateId_endedAt` index, the second reading only the replies whose text names such a file.
   */
  public readTeammateWorkAsync(teammateId: string): Promise<TeammateWork>;

  /**
   * Lists the folders of the files a chat's replies changed, as the files card reads them, so a file in the chat's scratch folder is left out.
   * @param chatId The chat's id.
   * @param messageId The one reply to read, or `null` for every reply of the chat.
   * @returns Each folder once, absolute, in the order the replies changed a file in it; a relative path is resolved against the chat's working folder,
   * and a moved file counts in both folders. None for an unknown chat, or a reply that isn't the chat's.
   * @remarks One query through the messages' chat index, reading only the replies whose text names a changed file; with a reply, one query by its id.
   */
  public listWrittenFoldersAsync(chatId: string, messageId: string | null): Promise<ChatWrittenFolders>;

  /**
   * Lists every reply still pending, running, or awaiting an approval, across conversations, oldest first.
   * @param transaction The transaction to read in, or none.
   * @returns The open replies.
   */
  public listOpenAsync(transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * Ends every reply still open, its JSON left as it is: at the start, once each open reply that can be read has ended, the ones that can't.
   * @param transaction The transaction the start ends the replies in.
   */
  public endUnreadAsync(transaction: SqlTransaction): Promise<void>;

  /**
   * Lists every message with a `SubAgent` detail still running, across conversations, oldest first.
   * @param transaction The transaction to read in, or none.
   * @returns The messages.
   */
  public listWithRunningSubAgentsAsync(transaction?: SqlTransaction): Promise<readonly Message[]>;

  /**
   * Reads the changes after a sequence, each message's as the message is now: the feed keeps only a message's id, so its `Insert` and its
   * `Update` both carry its latest state, with every step an open reply saved, read in the same transaction as the changes. Every save of a
   * message, an open reply's too, moves its `Update` to the end of the feed, so a reader finds it after the last sequence it read.
   * A `Delete`, every other entity's change, and a message that is gone or can't be read come as the feed holds them.
   * @param sequence The sequence to read after: `0` for the first change.
   * @param limit The most changes to read.
   * @param transaction The transaction to read in, or none.
   * @returns The changes, in sequence order.
   * @throws ArgumentOutOfRangeException when `sequence` is negative or `limit` isn't positive, or either isn't a whole number.
   */
  public listChangesAsync(sequence: number, limit: number, transaction?: SqlTransaction): Promise<readonly Change[]>;

  /**
   * @inheritdoc
   */
  public nextSequenceAsync(chatId: string, transaction?: SqlTransaction): Promise<number>;

  /**
   * @inheritdoc
   */
  public findWaitingPlaceAsync(chatId: string, startedIds: readonly string[], startingId: string | null, transaction: SqlTransaction): Promise<WaitingPlace>;

  /**
   * @inheritdoc
   */
  public makeRoomAsync(place: WaitingPlace, count: number, transaction: SqlTransaction): Promise<MovedMessages>;

  /**
   * @inheritdoc
   */
  public insertAsync(message: Message, transaction?: SqlTransaction): Promise<void>;

  /**
   * @inheritdoc
   */
  public updateAsync(message: Message, transaction?: SqlTransaction): Promise<void>;

  /**
   * @inheritdoc
   */
  public updateFoundAsync(message: Message, transaction?: SqlTransaction): Promise<boolean>;
  public setCheckpointAsync(messageId: string, checkpointId: string, transaction?: SqlTransaction): Promise<void>;
  public setCheckpointFolderAsync(messageId: string, folderId: string, transaction?: SqlTransaction): Promise<void>;
}

/**
 * `IApprovalsService` over a `DatabaseContext`.
 */
export declare class ApprovalsService implements IApprovalsService {
  /**
   * Initializes the service over the context.
   * @param context The context of the data directory.
   */
  public constructor(context: DatabaseContext);

  /**
   * Lists pending approvals across every conversation in the order they were stored, after an approval when one is given.
   * @param transaction The transaction to read in; the connection when left out.
   * @param afterId The last approval a reader got, after which the approvals stored later are listed; `null`, left out or an approval
   * since deleted to list from the first.
   * @returns The pending approvals.
   */
  public listPendingAllAsync(transaction?: SqlTransaction, afterId?: string | null): Promise<readonly Approval[]>;

  /**
   * @inheritdoc
   */
  public listUnsentAnswersAsync(transaction?: SqlTransaction): Promise<readonly Approval[]>;

  /**
   * @inheritdoc
   */
  public listAsync(params: ChatIdParams, afterId?: string | null, messageId?: string | null): Promise<readonly Approval[]>;

  /**
   * @inheritdoc
   */
  public findAsync(approvalId: string, transaction?: SqlTransaction): Promise<Approval | null>;

  /**
   * @inheritdoc
   */
  public readContentAsync(params: ApprovalContentReadParams): Promise<readonly ContentRange[]>;

  /**
   * @inheritdoc
   */
  public listPendingAsync(messageId: string, transaction?: SqlTransaction): Promise<readonly Approval[]>;

  /**
   * @inheritdoc
   */
  public insertAsync(approval: Approval, transaction?: SqlTransaction): Promise<void>;

  /**
   * @inheritdoc
   */
  public updateAsync(approval: Approval, transaction?: SqlTransaction): Promise<void>;
}

/**
 * `IBackgroundTasksService`, in memory, and in the database when it is given one, so a chat's tasks stay listed after a restart. A start
 * gives the task TeamRun's id and publishes `BackgroundTaskUpdated`; output gathers for
 * `Resources.backgroundTaskOutputInterval` and publishes `BackgroundTaskOutput`; an end publishes
 * the rest of the output, then `BackgroundTaskUpdated`.
 */
export declare class BackgroundTasksService implements IBackgroundTasksService {
  /**
   * Initializes the service.
   * @param events Where the task events are published.
   * @param outputInterval Milliseconds output gathers before it is published;
   *   `Resources.backgroundTaskOutputInterval` by default.
   * @param stopWait Milliseconds `stop` waits for the provider to report the end;
   *   `Resources.backgroundTaskStopWait` by default.
   * @param log Where a teammate's task stop the provider refuses, and a saved task that can't be read, are written; `null`, the default, for none.
   * @param context The database that keeps each chat's tasks across a restart; `null`, the default, keeps them in memory only.
   */
  public constructor(events: IEventSink, outputInterval?: number, stopWait?: number, log?: ILog | null, context?: DatabaseContext | null);

  /**
   * Saves each task still running as stopped, with its output so far, as TeamRun closes, so the next start lists it; it publishes their
   * gathered output but no end, and keeps them running in this service's list. Nothing is saved after it, so a task that ends later leaves the
   * closed database alone.
   */
  public closeAsync(): Promise<void>;

  /**
   * @inheritdoc
   */
  public startAsync(chatId: string, messageId: string, kind: string, start: TaskStart, teammateId?: string | null): Promise<BackgroundTask | null>;

  /**
   * @inheritdoc
   */
  public write(messageId: string, taskId: string, text: string): void;

  /**
   * @inheritdoc
   */
  public endAsync(messageId: string, end: TaskEnd): Promise<void>;

  /**
   * @inheritdoc
   */
  public listAsync(params: ChatIdParams): Promise<readonly BackgroundTask[]>;

  /**
   * @inheritdoc
   */
  public pageAsync(params: BackgroundTaskListParams): Promise<BackgroundTaskPage>;

  /**
   * Reads one task of a conversation already listed, with its output, which comes from the store
   * for a task of an earlier run; once closed, such a task's output stays left out.
   * @param params The task.
   * @returns The task.
   * @throws ServiceException with `NotFound` for an unknown task.
   */
  public readAsync(params: BackgroundTaskIdParams): Promise<BackgroundTask>;

  /**
   * @inheritdoc
   */
  public stop(params: BackgroundTaskIdParams): Promise<BackgroundTask>;

  /**
   * @inheritdoc
   */
  public listRunning(): readonly BackgroundTask[];

  /**
   * @inheritdoc
   */
  public clearFinishedAsync(params: ChatIdParams): Promise<BackgroundTasksClearedPayload>;

  /**
   * @inheritdoc
   */
  public forget(chatIds: readonly string[]): void;

  /**
   * @inheritdoc
   */
  public stopTeammate(teammateId: string, chatId: string | null): void;
}

/**
 * `IWindowsService` in memory: the windows live while TeamRun runs and are not stored.
 */
export declare class WindowsService implements IWindowsService {
  /**
   * Initializes the service.
   * @param events Where `PanelRequested` and `WindowReloadRequested` are published.
   * @param chats Where a chat panel's chat is looked up.
   * @param answerWait Milliseconds a request waits for its window's answer; `Resources.panelAnswerWait` by default.
   */
  public constructor(events: IEventSink, chats: IChatsService, answerWait?: number);

  /**
   * @inheritdoc
   */
  public focus(params: WindowFocusedParams): void;

  /**
   * @inheritdoc
   */
  public close(params: WindowIdParams): void;

  /**
   * @inheritdoc
   */
  public answer(params: PanelAnsweredParams): void;

  /**
   * @inheritdoc
   */
  public reload(params: WindowIdParams): void;

  /**
   * @inheritdoc
   */
  public isShown(chatId: string): boolean;

  /**
   * @inheritdoc
   */
  public onShown(listener: (chatId: string) => void): () => void;

  /**
   * @inheritdoc
   */
  public requestAsync(panel: PanelName, chatId: string | null, open: boolean, callerChatId: string | null, signal?: AbortSignal): Promise<string>;
}

/**
 * The registered provider adapters, keyed by provider id.
 */
export declare class ProviderKindRegistry {
  /**
   * Which kinds' programs are in use, and which are being updated.
   */
  public readonly uses: ProviderUseGate;

  /**
   * Registers an adapter under its descriptor's id, with how TeamRun finds its command-line tool when the person installs one.
   * @param adapter The adapter.
   * @param tool How TeamRun finds the provider's command-line tool; `null` by default, for a provider without one or one TeamRun installs.
   * @throws ArgumentException when the provider is already registered.
   */
  public register(adapter: IProviderAdapter, tool?: IProviderTool | null): void;

  /**
   * Asks an adapter something that starts its program, counted as a use of it, once no update of the program holds it.
   * @param adapter The adapter.
   * @param ask What to ask.
   * @param signal Ends the wait for an update; none by default.
   * @returns What `ask` returns.
   */
  public usingAsync<T>(adapter: IProviderAdapter, ask: () => Promise<T>, signal?: AbortSignal | null): Promise<T>;

  /**
   * Returns whether a provider is registered.
   * @param kind The kind id.
   * @returns `true` when registered.
   */
  /**
   * Takes a kind off the list and returns its adapter, or `null` when it isn't listed.
   */
  public unregister(kind: string): IProviderAdapter | null;

  public has(kind: string): boolean;

  /**
   * Returns a provider's adapter.
   * @param kind The kind id.
   * @returns The adapter.
   * @throws ServiceException named `ErrorCode.NotFound` when the kind is not registered.
   */
  public get(kind: string): IProviderAdapter;

  /**
   * Returns every registered adapter, in registration order.
   * @returns The adapters.
   */
  public all(): readonly IProviderAdapter[];

  /**
   * Returns how TeamRun finds each registered provider's command-line tool, in registration order, for the providers that have one.
   * @returns The tools.
   */
  public tools(): readonly IProviderTool[];

  /**
   * Calls a listener each time a refresh changes a kind's descriptor.
   * @param listener The listener.
   */
  public onDescriptorChanged(listener: () => void): void;

  /**
   * Rebuilds a kind's descriptor with its adapter's `refreshDescriptorAsync`, one rebuild at a time for each kind. A caller that isn't
   * after a fresh descriptor joins the rebuild already running; one that is waits for a rebuild that starts after it. A kind whose
   * adapter has no `refreshDescriptorAsync` keeps its descriptor.
   * @param adapter The kind's adapter.
   * @param fresh Whether the caller needs a rebuild that starts after it asked, as one that reads the usual folder does.
   * @returns Whether the rebuild changed the descriptor.
   * @throws The adapter's failure; the kind keeps its last descriptor.
   */
  public refreshDescriptorAsync(adapter: IProviderAdapter, fresh: boolean): Promise<boolean>;
}

/**
 * Counts what uses each provider's program, and keeps new uses waiting while the program is updated.
 */
export declare class ProviderUseGate {
  /**
   * Whether an update holds a kind's program.
   */
  public isHeld(kind: string): boolean;

  /**
   * Whether anything uses a kind's program.
   */
  public isUsed(kind: string): boolean;

  /**
   * Counts a use once no update holds the program.
   * @param signal Ends the wait.
   * @returns The use, which its disposal ends.
   * @throws The signal's reason when it aborts first.
   */
  public enterAsync(kind: string, signal: AbortSignal): Promise<Disposable>;

  /**
   * Counts a use of a program that already runs, without waiting.
   */
  public use(kind: string): Disposable;

  /**
   * Holds a program for an update, while what uses it goes on.
   */
  public hold(kind: string): Disposable;

  /**
   * Holds a program for an update once nothing uses it; what starts meanwhile doesn't wait.
   * @param signal Ends the wait.
   * @throws The signal's reason when it aborts first.
   */
  public holdWhenIdleAsync(kind: string, signal: AbortSignal): Promise<Disposable>;
}

/**
 * A kind whose newest version was read, with the version it can be updated to.
 */
export declare class CheckedKind {
  public readonly kind: string;
  public readonly name: string;
  /**
   * The version to update to, or `null` when the kind isn't installed or has none newer.
   */
  public readonly update: string | null;
  /**
   * Whether TeamRun may act on it by itself, as its own check found it, and not only the person's.
   */
  public readonly isUnasked: boolean;
  public constructor(kind: string, name: string, update: string | null, isUnasked: boolean);
}

/**
 * What TeamRun knows about a provider's newest version, since when, and what it did about it, and its last update.
 */
export declare class ProviderUpdateRecord {
  public readonly kind: string;
  /**
   * The newest version, which the installed one can be updated to, or `null` when there is none.
   */
  public readonly version: string | null;
  /**
   * When TeamRun first saw that version as the newest, in milliseconds since 1970.
   */
  public readonly seenAt: number;
  public readonly offeredVersion: string | null;
  public readonly failedVersion: string | null;
  public readonly cancelledVersion: string | null;
  public readonly updatedVersion: string | null;
  public readonly updatedAt: number | null;
  public constructor(kind: string, version?: string | null, seenAt?: number, offeredVersion?: string | null, failedVersion?: string | null,
    cancelledVersion?: string | null, updatedVersion?: string | null, updatedAt?: number | null);
  public static fromReader(reader: JsonReader): ProviderUpdateRecord;
  public toJson(): JsonObject;

  /**
   * The record after a check: itself when the newest version is the same, else one whose day starts now. A time first seen in the future, as after the
   * clock was set back, starts the day again.
   */
  public seen(version: string | null, now: number): ProviderUpdateRecord;

  /**
   * When the version has been the newest for a day, or `null` when there is none.
   */
  public dueAt(): number | null;
  public isDue(now: number): boolean;
  public offered(): ProviderUpdateRecord;
  public failed(): ProviderUpdateRecord;
  public cancelled(): ProviderUpdateRecord;
  public updated(version: string, now: number): ProviderUpdateRecord;
}

/**
 * Keeps each provider's update record in the database.
 */
export declare class ProviderUpdateStore {
  public constructor(context: DatabaseContext);
  public listAsync(): Promise<readonly ProviderUpdateRecord[]>;
  public saveAsync(record: ProviderUpdateRecord): Promise<void>;
}

/**
 * Updates the installed providers, or offers their updates, once a version has been the newest for a day.
 */
export declare class ProviderUpdates implements Disposable, IUnaskedUpdate {
  /**
   * @param store Where each provider's record is kept.
   * @param kinds What reads the versions and installs them.
   * @param settings Whether to update or to ask, and whether TeamRun may do either by itself.
   * @param notices What the person sees.
   * @param timer Tells the time, and waits for the next check.
   * @param log Where a record that couldn't be kept is written, or `null`.
   * @param declareWork Declares that a provider installs, until what it returns is disposed.
   */
  public constructor(store: ProviderUpdateStore, kinds: ProviderKindsService, settings: IProviderUpdateSettings, notices: IProviderUpdateNotices, timer: ITimer,
    log: ILog | null, declareWork: () => Disposable);

  /**
   * Whether TeamRun may install an update by itself now: it isn't disposed, the update checks aren't off, and the person doesn't want to be asked.
   */
  public get isWanted(): boolean;

  /**
   * Reads the records, then follows every check, and checks by itself each `Resources.providerUpdateCheckInterval` and when a version's day ends.
   */
  public startAsync(): Promise<void>;

  /**
   * Resolves once what the checks so far brought is kept.
   */
  public whenIdleAsync(): Promise<void>;

  /**
   * @inheritdoc
   */
  public beginWork(): Disposable;

  /**
   * Stops checking; an install that runs goes on.
   */
  public [Symbol.dispose](): void;
}

/**
 * `IProviderKindsService` over the registry, the providers and the event sink.
 */
export declare class ProviderKindsService implements IProviderKindsService {
  /**
   * Initializes the service.
   * @param registry The registered adapters.
   * @param providers The providers, for `listModelsAsync` through a provider.
   * @param events Where `ProviderKindInstallationChanged` is published.
   * @param updateChecks Whether `listInstallations` and an install's end may ask the network for the latest versions.
   * @param planUsage Where `readPlanUsageAsync` keeps what it reads; a `PlanUsageService` on `events` by default.
   * @param teammates Whose speeds `modelCatalogAsync` clears when the catalog no longer lists them; none by default.
   * @param log Where `listAsync` writes a kind whose `refreshDescriptorAsync` failed, with the kind of failure; none by default.
   * @param keepSetting Saves the exact model in a setting that names one, given a provider's id and its catalog; none by default.
   */
  public constructor(registry: ProviderKindRegistry, providers: IProvidersService, events: IEventSink, updateChecks: IToolUpdateChecks,
    planUsage?: IPlanUsageService, teammates?: ITeammatesService | null, log?: ILog | null,
    keepSetting?: ((providerId: string, list: ProviderModelList) => void) | null);

  /**
   * Lists the registered kinds, each saying whether it can name a chat: whether its adapter has `askIsolated`.
   * @returns Their descriptors.
   */
  public list(): readonly ProviderKind[];

  /**
   * @inheritdoc
   */
  public listAsync(refresh: boolean): Promise<readonly ProviderKind[]>;

  /**
   * @inheritdoc
   */
  public listModelsAsync(params: ProviderListModelsParams): Promise<readonly string[]>;

  /**
   * Returns provider-discovered models and their reported capabilities, with whether the provider's
   * answer says it is signed in; a teammate of that provider whose model the catalog lists without the teammate's speed loses its speed.
   * A choice saved under a name that can move, such as `opus`, is saved again as the exact model the catalog lists for it.
   */
  public modelCatalogAsync(params: ProviderListModelsParams): Promise<ProviderModelList>;

  /**
   * See {@link IKnownModels.knownModelsOf}.
   */
  public knownModelsOf(providerId: string | null): readonly ProviderModel[];

  /**
   * @inheritdoc
   */
  public exactModelAsync(providerId: string, model: string | null): Promise<string | null>;

  /**
   * @inheritdoc
   */
  public listInstallations(): Promise<readonly ProviderKindInstallation[]>;

  /**
   * @inheritdoc
   */
  public checkInstallationsAsync(): Promise<readonly ProviderKindInstallation[]>;

  /**
   * Reads each installed kind's versions again, when the update checks allow one that nobody asked for.
   */
  public checkUnaskedAsync(): Promise<void>;

  /**
   * Calls a listener each time a kind's newest version was read.
   */
  public onChecked(listener: (checked: CheckedKind) => void): void;

  /**
   * Calls a listener each time an update of an installed kind ended without failing, with the version, or `null` when the person cancelled it.
   */
  public onEnded(listener: (kind: string, version: string | null) => void): void;

  /**
   * Takes a kind's record, whose last update the kind's installation carries.
   */
  public noteUpdated(record: ProviderUpdateRecord): void;

  /**
   * Updates a kind to a version nobody asked for by hand, if it is still the newest once the program may be replaced.
   * @param unasked Says after the wait whether it is still wanted, and declares the install as work.
   * @returns How it ended.
   * @throws ServiceException named `ErrorCode.Unavailable` with the reason when it fails.
   */
  public updateAsync(kind: string, version: string, unasked: IUnaskedUpdate): Promise<ProviderUpdateOutcome>;

  /**
   * Ends each update `updateAsync` started that can still be stopped; an install the person started goes on.
   */
  public dropUnasked(): void;

  /**
   * @inheritdoc
   */
  public listTools(): Promise<readonly ProviderTool[]>;

  /**
   * @inheritdoc
   */
  public install(params: ProviderKindInstallParams): Promise<ProviderKindInstallation>;

  /**
   * @inheritdoc
   */
  public isInstalling(kind: string): boolean;
  public cancelInstall(params: ProviderKindParams): void;

  /**
   * @inheritdoc
   */
  public readPlanUsageAsync(params: PlanUsageParams): Promise<PlanUsage | null>;
}

/**
 * A limit pool with no usage left: when that was seen, and when it resets. `PlanUsageService` holds the one of each pool.
 */
export declare class LimitStop {
  /** When the limit was seen, as an ISO 8601 time: when the provider refused a reply, or when the read that showed it began. */
  public readonly seenAt: string;
  /** When the limit resets, as an ISO 8601 time, or `null` when it isn't known. */
  public readonly resetsAt: string | null;

  /**
   * Initializes the stop.
   * @param seenAt When the limit was seen.
   * @param resetsAt When it resets, or `null`.
   */
  public constructor(seenAt: string, resetsAt: string | null);

  /**
   * The stop a read shows: the latest reset of its used-up windows, not known when one of them names none.
   * @param windows The windows of one pool.
   * @param readAt When the read began, as ISO 8601.
   * @param now The current time, in milliseconds since the epoch.
   * @returns The stop, or `null` when no window is used up or that reset has passed.
   */
  public static of(windows: readonly PlanWindow[], readAt: string, now: number): LimitStop | null;

  /**
   * The stop of a reset.
   * @param seenAt When the limit was seen, as ISO 8601.
   * @param reset The reset, in milliseconds since the epoch, or `null`.
   * @param now The current time, in milliseconds since the epoch.
   * @returns The stop, or `null` when the reset has passed.
   */
  public static at(seenAt: string, reset: number | null, now: number): LimitStop | null;

  /**
   * Tells whether a read shows room in a pool: its five-hour and its weekly window are both there, and none is used up.
   * @param windows The windows of one pool.
   */
  public static hasRoom(windows: readonly PlanWindow[]): boolean;

  /**
   * Tells whether the reset has passed; never for one that isn't known.
   * @param now The current time, in milliseconds since the epoch.
   */
  public isOver(now: number): boolean;

  /**
   * The stop once the provider refused another reply, with the later of both resets.
   * @param seenAt When it refused, as ISO 8601.
   * @param reset The reset it named, in milliseconds since the epoch, or `null`.
   * @param now The current time, in milliseconds since the epoch.
   * @returns The stop, or `null` when the reset has passed.
   */
  public afterNotice(seenAt: string, reset: number | null, now: number): LimitStop | null;

  /**
   * The stop after a read. Only one that began after the limit was seen and holds both windows counts: it ends the stop when both have room, and
   * moves a known reset later when its used-up windows all name theirs. Once the stop is over, the read alone tells.
   * @param windows The windows of one pool.
   * @param readAt When the read began, as ISO 8601.
   * @param now The current time, in milliseconds since the epoch.
   * @returns This stop when nothing changed, the one with the later reset, or `null` when it ended.
   */
  public afterRead(windows: readonly PlanWindow[], readAt: string, now: number): LimitStop | null;
}

/**
 * What a usage limit holds for: a provider's whole account, or one of its kind's limit pools, such as Antigravity's Gemini models.
 */
export declare class LimitedAccount {
  /** The `Provider` id. */
  public readonly providerId: string;
  /** The limit pool's id, or `null` for the whole account. */
  public readonly pool: string | null;

  /**
   * Initializes the account.
   * @param providerId The `Provider` id.
   * @param pool The limit pool's id, or `null`; `null` by default.
   */
  public constructor(providerId: string, pool?: string | null);

  /** The text that tells the account from others in a set: the provider's id, with the pool's after it when there is one. */
  public get key(): string;

  /**
   * Tells whether a set of keys holds the account, by its own key or by its provider's id, which stands for the whole account.
   * @param keys The keys.
   * @returns Whether the set holds it.
   */
  public isIn(keys: ReadonlySet<string>): boolean;
}

/**
 * Keeps, in the `accountLimits` table, each account, or limit pool of one, that reached a usage limit, so a limit outlives a restart.
 */
export declare class AccountLimits {
  /**
   * Reads and writes the rows in the context's database.
   * @param context The database the rows are kept in.
   */
  public constructor(context: DatabaseContext);

  /**
   * Keeps an account's limit, replacing the one it held.
   * @param account The account, or its limit pool.
   * @param seenAt When TeamRun saw the limit, as an ISO 8601 time.
   * @param resetsAt When the limit resets, as an ISO 8601 time, or `null` when the provider didn't say.
   * @param transaction The transaction to write in; the connection when left out.
   */
  public recordAsync(account: LimitedAccount, seenAt: string, resetsAt: string | null, transaction?: SqlTransaction): Promise<void>;

  /**
   * Deletes the limit kept for an account or its limit pool; nothing when there is none.
   * @param account The account, or its limit pool.
   */
  public forgetAsync(account: LimitedAccount): Promise<void>;

  /**
   * Lists the stops kept for limit pools, without the limits of whole accounts.
   * @returns Each pool with its stop.
   */
  public listStopsAsync(): Promise<ReadonlyMap<LimitedAccount, LimitStop>>;

  /**
   * Tells whether an account has no usage left: a plan read that began after the account's last limit shows a used-up window, or the
   * limit holds, until its reset time or, with none, until such a read shows room.
   * @param account The account, or its limit pool.
   * @param now The time to judge a reset by, in milliseconds since the epoch.
   * @param usage The account's latest plan usage, or `null` when none was read.
   * @param transaction The transaction to read in; the connection when left out.
   * @returns Whether the account is out.
   */
  public isOutAsync(account: LimitedAccount, now: number, usage: PlanUsage | null, transaction?: SqlTransaction): Promise<boolean>;

  /**
   * Reads when an account's kept limit resets.
   * @param account The account, or its limit pool.
   * @param transaction The transaction to read in; the connection when left out.
   * @returns The reset time, or `null` when the account has no kept limit or its limit named none.
   */
  public resetOfAsync(account: LimitedAccount, transaction?: SqlTransaction): Promise<string | null>;
}

/**
 * Chooses, at a turn's start, the Sustain entry a teammate's turn runs on.
 */
/**
 * A turn of the chat as a handover writes it.
 */
export declare class HandoverTurn {
  /**
   * The message's sequence number.
   */
  public readonly sequence: number;
  /**
   * The message as the handover writes it, its author's prefix included.
   */
  public readonly text: string;
  /**
   * Whether a tool result in it was cut by `Handover.cut`.
   */
  public readonly cut: boolean;
  /**
   * Whether it holds tool calls, each written as one line.
   */
  public readonly tools: boolean;

  public constructor(sequence: number, text: string, cut?: boolean, tools?: boolean);
}

/**
 * The start and the end a handover keeps of a text it cuts in the middle.
 */
export declare class HandoverEnds {
  /**
   * The text's start, up to the bytes it keeps.
   */
  public readonly start: string;
  /**
   * The text's end, up to the bytes it keeps.
   */
  public readonly end: string;

  public constructor(start: string, end: string);
}

/**
 * A run of consecutive messages a handover names, by their sequence numbers.
 */
export declare class HandoverRange {
  /**
   * The first message's sequence number.
   */
  public readonly from: number;
  /**
   * The last message's sequence number, the same as `from` for one message.
   */
  public readonly to: number;

  public constructor(from: number, to: number);
}

/**
 * The history a handover chose.
 */
export declare class HandoverHistory {
  /**
   * The history as the prompt writes it, its left-out line included.
   */
  public readonly text: string;
  /**
   * The indexes of the turns it keeps.
   */
  public readonly kept: ReadonlySet<number>;
  /**
   * The indexes of the turns its summary covers in their place, the chat's first included when the history doesn't keep it; empty when it carries no
   * summary or one without an author, whose turns count as left out.
   */
  public readonly covered: ReadonlySet<number>;

  public constructor(text: string, kept: ReadonlySet<number>, covered?: ReadonlySet<number>);
}

/**
 * The prompt of TeamRun's own summary of the chat a compaction covers.
 */
export declare class SummaryPrompt {
  /**
   * The last sequence number the summary covers.
   */
  public readonly through: number;
  /**
   * The prompt.
   */
  public readonly text: string;

  public constructor(through: number, text: string);
}

/**
 * A handover prompt and what it carried.
 */
export declare class HandoverPrompt {
  /**
   * The prompt.
   */
  public readonly text: string;
  /**
   * What it carried, one line each: the first message, the summary, the messages kept whole, those left out and the message it answers.
   */
  public readonly carried: readonly string[];
  /**
   * Whether it left messages out that neither its history nor its summary carries.
   */
  public readonly leftOut: boolean;

  public constructor(text: string, carried: readonly string[], leftOut: boolean);
}

/**
 * What a Sustain note keeps of the handover its new session was sent.
 */
export declare class HandoverNote {
  /**
   * The prompt as it was sent.
   */
  public readonly prompt: string;
  /**
   * What it carried, one line each.
   */
  public readonly carried: readonly string[];
  /**
   * The line saying the new session reads what was left out with `list-messages`, or null when nothing was.
   */
  public readonly reads: string | null;

  public constructor(prompt: string, carried: readonly string[], reads: string | null);
}

/**
 * The compaction summary a Sustain handover carries in place of the chat it summarizes.
 */
export declare class HandoverSummary {
  /**
   * The summary the provider wrote.
   */
  public readonly text: string;
  /**
   * The sequence number of the last message it summarizes; every message after it but the chat's first is handed over as it is.
   */
  public readonly through: number;
  /**
   * The name of the provider kind that wrote it, which the Sustain note names; null when the note doesn't name it, and the messages it covers count as left out.
   */
  public readonly author: string | null;
  /**
   * Whether it is the session's own compaction summary; else TeamRun asked for it for the handover.
   */
  public readonly isCompaction: boolean;

  public constructor(text: string, through: number, author?: string | null, isCompaction?: boolean);
}

/**
 * A summary of a chat that a Sustain handover carries, and who wrote it.
 */
export declare class ChatSummary {
  /**
   * The summary.
   */
  public readonly text: string;
  /**
   * The name of the provider kind that wrote it, or null when it is unknown, for a summary kept from before TeamRun recorded it or of a kind no longer installed.
   */
  public readonly author: string | null;
  /**
   * Whether it is the left session's own compaction summary; else TeamRun asked a provider for it for the handover.
   */
  public readonly isCompaction: boolean;

  public constructor(text: string, author: string | null, isCompaction: boolean);
}

/**
 * The first prompt of a new session that a Sustain move starts: a selection of the chat that fits the target's window.
 */
export declare class Handover {
  /**
   * The bytes a handover's history may take: the window, less the provider's room and what the prompt carries besides, at most `maximum`;
   * below zero when the prompt's other texts alone overrun the window, which `build` takes as no room.
   * @param windowTokens The target's window, or null when no reply on its provider's kind and model reported one.
   * @param reserved The prompt's other texts, such as the teammate's instructions and the message it answers.
   * @param attachments The attachments of the message it answers.
   * @param maximum The most the history may take, `handoverMaximumBytes` for a handover; a summary's request takes the whole window.
   */
  public static budgetOf(windowTokens: number | null, reserved: readonly string[], attachments: readonly MessageAttachment[], maximum?: number): number;

  /**
   * Chooses the chat's first turn, then the compaction summary, cut to its start and end when it alone doesn't fit, then turns after it from the
   * newest back until the next older one doesn't fit, and ends with a line naming those left out, the summarized turns included.
   * @param chatId The chat the left-out line names.
   * @param turns The chat's turns, oldest first.
   * @param budget The bytes the history may take, its separators and the left-out line included.
   * @param summary The session's compaction summary, or null for none.
   * @returns The history, every turn when they all fit, or null when they don't and even the left-out line doesn't fit.
   */
  public static build(chatId: string, turns: readonly HandoverTurn[], budget: number, summary?: HandoverSummary | null): string | null;

  /**
   * Chooses as `build` does, and says which turns it kept.
   * @param chatId The chat the left-out line names.
   * @param turns The chat's turns, oldest first.
   * @param budget The bytes the history may take, its separators and the left-out line included.
   * @param summary The session's compaction summary, or null for none.
   * @returns The history and the turns it keeps, the summarized turns not among them, or null when even the left-out line doesn't fit.
   */
  public static choose(chatId: string, turns: readonly HandoverTurn[], budget: number, summary?: HandoverSummary | null,
    edits?: ReadonlyMap<string, string>): HandoverHistory | null;

  /**
   * What a history carried, one line each: the messages whole when it kept them all; else the first message when kept, the summary by its author
   * and the messages it covers, the later ones kept whole with the results cut, and those neither kept nor covered left out.
   * @param turns The chat's turns, oldest first.
   * @param kept The indexes of the turns the history keeps.
   * @param first The name of the first turn's author, or null when it has none.
   * @param summary The summary the history carries, or null; one without an author is not named, and the turns it covers count as left out.
   * @param covered The indexes of the turns the summary covers, as `choose` says.
   */
  public static carriedOf(turns: readonly HandoverTurn[], kept: ReadonlySet<number>, first: string | null, summary?: HandoverSummary | null,
    covered?: ReadonlySet<number>): string[];

  /**
   * Cuts a tool result longer than `handoverResultBytes` to its start and end, with a line naming its message and how much was left out.
   * @param result The result.
   * @param sequence The sequence number of the message that holds it whole.
   */
  public static cut(result: string, sequence: number, edits?: ReadonlyMap<string, string>): string;

  /**
   * The text's size in UTF-8 bytes, which a handover counts as its tokens.
   */
  public static bytesOf(text: string): number;
}

export declare class SustainRouter {
  /**
   * @param limits The accounts' kept usage limits.
   * @param usages Reads every account's latest plan usage.
   * @param usableAsync Tells whether an entry's account can take a turn now, such as being enabled, reading inside the given transaction when one is given.
   * @param timer Tells the time a limit's reset is judged by.
   * @param poolOfAsync Finds the limit pool a model of an account belongs to, `null` for an account without pools; none by default.
   */
  public constructor(limits: AccountLimits, usages: () => readonly PlanUsage[], usableAsync: (providerId: string, transaction?: SqlTransaction) => Promise<boolean>,
    timer: ITimer, poolOfAsync?: (providerId: string, model: string | null, transaction?: SqlTransaction) => Promise<string | null>);

  /**
   * Chooses the entry: the teammate's own while it has usage left or while Sustain is off, else the usable fallback with usage left on the session's
   * account, so a session that moved stays there, then the first other one, in the list's order or, with `resetsSoonestFirst`, the one whose plan
   * window resets soonest; the teammate's own when none is left.
   * @param teammate The teammate whose turn starts.
   * @param own The teammate's own entry, with the turn's model and effort.
   * @param tried The accounts the reply's chain already tried, which it doesn't take again, the teammate's own included; none by default.
   * @param current The account the teammate's session in the chat is on, or `null` when it has none; `null` by default.
   * @param transaction The transaction to read in, such as a send's that binds the account its reply starts on; none by default.
   * @returns The entry the turn runs on, `own` itself when it stays.
   */
  public chooseAsync(teammate: Teammate, own: TeammateFallback, tried?: ReadonlySet<string>, current?: string | null,
    transaction?: SqlTransaction): Promise<TeammateFallback>;

  /**
   * Chooses the entry as `chooseAsync` does, but tells when none is left: the teammate's own while it has usage left and the chain hasn't tried it,
   * or while Sustain is off, else the usable fallback with usage left that the chain hasn't tried, on `current`'s account first.
   * @param teammate The teammate whose reply goes on.
   * @param own The teammate's own entry, with the turn's model and effort.
   * @param tried The accounts the reply's chain already tried, the teammate's own included.
   * @param current The account the teammate's session in the chat is on, or `null` when it has none; `null` by default.
   * @param transaction The transaction to read in; none by default.
   * @returns The entry, `own` itself when it stays, or `null` when no entry is left.
   */
  public nextAsync(teammate: Teammate, own: TeammateFallback, tried: ReadonlySet<string>, current?: string | null,
    transaction?: SqlTransaction): Promise<TeammateFallback | null>;

  /**
   * Tells whether an entry has no usage left now: the kept limit of its account, or of its model's limit pool, hasn't ended, or that plan is used up.
   * @param entry The entry.
   * @param transaction The transaction to read in; none by default.
   * @returns Whether it is out.
   */
  public isEntryOutAsync(entry: TeammateFallback, transaction?: SqlTransaction): Promise<boolean>;

  /**
   * Finds what an entry's usage limit holds for: its account, or its model's limit pool.
   * @param entry The entry.
   * @param transaction The transaction to read in; none by default.
   * @returns The account.
   */
  public accountOfAsync(entry: TeammateFallback, transaction?: SqlTransaction): Promise<LimitedAccount>;

  /**
   * Tells whether a set of `LimitedAccount` keys holds an entry's account or limit pool.
   * @param entry The entry.
   * @param tried The keys.
   * @param transaction The transaction to read in; none by default.
   * @returns Whether it does.
   */
  public isTriedAsync(entry: TeammateFallback, tried: ReadonlySet<string>, transaction?: SqlTransaction): Promise<boolean>;

  /**
   * Reads when an entry's usage resets: its kept limit's reset, else the reset of its used-up plan windows.
   * @param entry The entry.
   * @returns The reset time, or `null` when neither names one.
   */
  public resetOfAsync(entry: TeammateFallback): Promise<string | null>;

  /**
   * Tells whether a teammate can't go on: its own account is out and Sustain is off or has no usable fallback with usage left.
   * A fallback that can't keep the teammate's mode in the chat counts as none.
   * @param teammate The teammate.
   * @param unkept The providers of the fallbacks that can't keep the teammate's mode in the chat.
   * @returns Whether it is out.
   */
  public isOutAsync(teammate: Teammate, unkept?: ReadonlySet<string>): Promise<boolean>;

}

/**
 * Keeps each provider's plan use in memory and publishes each change.
 */
export declare class PlanUsageService implements IPlanUsageService, Disposable {
  /**
   * Initializes the service.
   * At a used-up provider's `usedUpUntil` it publishes `PlanUsageUpdated` again, no longer used up, with no new report: with the same windows, or
   * for a limit pool without its used-up ones.
   * While a pool is stopped, its used-up windows name no other reset than the stop's.
   * @param events Where `PlanUsageUpdated` is published.
   * @param timer The clock that tells whether a reset has passed and waits for the next one; a `NodeTimer` by default.
   */
  public constructor(events: IEventSink, timer?: ITimer);

  /**
   * @inheritdoc
   */
  public record(kind: string, providerId: string | null, windows: readonly PlanWindow[], readAt: string, plan?: string | null): PlanUsage;

  /**
   * @inheritdoc
   */
  public list(): readonly PlanUsage[];

  /**
   * @inheritdoc
   */
  public stop(kind: string, providerId: string | null, pool: string, resetsAt: string | null): void;

  /**
   * Takes up the stops of limit pools kept before a restart, drops those that have passed or whose provider is gone, and from then on keeps each change.
   * @param limits Where the stops are kept.
   * @param providers The providers.
   */
  public restoreAsync(limits: AccountLimits, providers: readonly Provider[]): Promise<void>;

  /**
   * Waits until the changes made so far are kept; one that can't be written is left out.
   */
  public whenKeptAsync(): Promise<void>;

  /**
   * Stops waiting for the resets; the plan uses kept stay as they are.
   */
  public [Symbol.dispose](): void;
}

/**
 * `IProvidersService` over a `DatabaseContext`, the registry, and the event sink.
 */
export declare class ProvidersService implements IProvidersService {
  /**
   * Initializes the service.
   * @param context The context of the data directory.
   * @param registry The registered adapters, for `createAsync` and `checkAsync`.
   * @param chats The conversations whose provider sessions a moved profile directory forgets.
   * @param events Where `ProviderUpdated` and `ProviderSignInsChanged` are published.
   * @param signInTimeout How long a sign-in may take, in milliseconds; five minutes by default.
   * @param log Where a sign-in check that throws or reports `Error` is logged, by its kind, provider and failure kind;
   *   nowhere by default.
   */
  public constructor(context: DatabaseContext, registry: ProviderKindRegistry, chats: IChatsService, events: IEventSink,
    signInTimeout?: number, log?: ILog | null);

  /**
   * @inheritdoc
   */
  public listAsync(transaction?: SqlTransaction): Promise<readonly Provider[]>;

  /**
   * @inheritdoc
   */
  public findAsync(providerId: string, transaction?: SqlTransaction): Promise<Provider | null>;

  /**
   * @inheritdoc
   */
  public findUsualAsync(kind: string, transaction?: SqlTransaction): Promise<Provider | null>;

  /**
   * @inheritdoc
   */
  public createAsync(params: ProviderCreateParams): Promise<Provider>;

  /**
   * @inheritdoc
   */
  public updateAsync(params: ProviderUpdateParams): Promise<Provider>;

  /**
   * @inheritdoc
   */
  public setEnabledAsync(params: ProviderEnabledParams): Promise<Provider>;

  /**
   * @inheritdoc
   */
  public setApiKeyAsync(providerId: string, apiKeyId: string | null): Promise<Provider>;

  /**
   * @inheritdoc
   */
  public checkAsync(params: ProviderIdParams): Promise<Provider>;

  /**
   * @inheritdoc
   */
  public noteSignInRefusedAsync(params: ProviderIdParams): Promise<Provider>;

  /**
   * @inheritdoc
   */
  public signInAsync(params: ProviderIdParams, signal?: AbortSignal): Promise<Provider>;
  public readSignInCommandAsync(params: ProviderIdParams): Promise<ProviderSignInCommand | null>;

  /**
   * @inheritdoc
   */
  public cancelSignIn(params: ProviderIdParams): void;

  /**
   * @inheritdoc
   */
  public signOutAsync(params: ProviderIdParams): Promise<Provider>;

  /**
   * @inheritdoc
   */
  public listSignIns(): ProviderSignIns;

  /**
   * @inheritdoc
   */
  public discoverAsync(params: ProviderProfileDiscoverParams): Promise<ProviderProfileDiscovery>;

  /**
   * @inheritdoc
   */
  public listOwnMcpServersAsync(params: ProviderIdParams): Promise<ProviderMcpServerList>;

  /**
   * @inheritdoc
   */
  public deleteAsync(params: ProviderIdParams): Promise<void>;

  /**
   * Asks each provider's adapter to release it, at startup, so it can remove what a run that crashed left outside TeamRun, such as Pi's
   * `auth.json` entry; a failure is logged by its kind, never its message, and the others go on.
   */
  public releaseAllAsync(): Promise<void>;

  /**
   * Keeps every check from saving its result from now on, and from starting, when TeamRun closes: a check that fails only because its
   * tool is stopped then says nothing about the provider.
   */
  public stopChecks(): void;

  /**
   * @inheritdoc
   */
  public readFirstLaunchAsync(transaction?: SqlTransaction): Promise<FirstLaunch>;

  /**
   * @inheritdoc
   */
  public finishFirstLaunchAsync(): Promise<FirstLaunch>;
}

/**
 * The in-process event bus: the core publishes, the runtime subscribes. Listeners are called in
 * registration order, synchronously; a listener that throws is logged and the next one still receives the event.
 */
export declare class EventHub implements IEventSink {
  /**
   * Initializes the hub.
   * @param log Where a listener's failure is written; the other listeners still receive the event.
   */
  public constructor(log?: ILog | null);

  /**
   * The number of active subscriptions.
   */
  public get listenerCount(): number;

  /**
   * Registers a listener.
   * @param listener The listener.
   * @returns The subscription; dispose it to stop the delivery.
   */
  public subscribe(listener: IEventListener): EventSubscription;

  /**
   * @inheritdoc
   */
  public publish(event: Event): void;
}

/**
 * The bookkeeping of one reply while its turn runs: it is the adapter's `ITurnListener`, persists
 * every change of the reply through the services, and publishes the events. Created by the engine
 * per `send`.
 */
/**
 * One file the working tree shows changed since a turn started.
 */
export declare class WorkingTreeChange {
  /**
   * The absolute path.
   */
  public readonly path: string;
  /**
   * `add`, `update`, or `delete`.
   */
  public readonly kind: string;
  /**
   * The bounded unified diff, or null for a binary or oversized one, or a path the checkpoints module couldn't read.
   */
  public readonly diff: string | null;

  /**
   * Initializes the change.
   * @param path The absolute path.
   * @param kind `add`, `update`, or `delete`.
   * @param diff The unified diff, or `null`.
   */
  public constructor(path: string, kind: string, diff: string | null);
}

/**
 * A file's state, as a reply's run reads it before and after a command that names it as written.
 */
export declare class FileSnapshot {
  /**
   * The state of a path where nothing exists.
   */
  public static readonly missing: FileSnapshot;

  /**
   * Whether anything exists at the path.
   */
  public readonly exists: boolean;
  /**
   * Whether it is a file, not a folder or anything else.
   */
  public readonly isFile: boolean;
  /**
   * The file's size in bytes; 0 for anything else.
   */
  public readonly size: number;
  /**
   * When it was last modified, in milliseconds since the epoch.
   */
  public readonly modified: number;
  /**
   * The file's text, or null when it is binary, larger than `Resources.maximumDiffBytes` or past what the reads have left to read.
   */
  public readonly text: string | null;

  /**
   * Initializes the snapshot.
   * @param exists Whether anything exists at the path.
   * @param isFile Whether it is a file.
   * @param size The file's size in bytes.
   * @param modified When it was last modified, in milliseconds since the epoch.
   * @param text The file's text, or null.
   */
  public constructor(exists: boolean, isFile: boolean, size: number, modified: number, text: string | null);

  /**
   * Returns whether another snapshot of the path shows it unchanged.
   * @param other The other snapshot.
   * @returns Whether both agree on every field, the text only when both read it, as a read past the reads' bytes doesn't.
   */
  public isSameAs(other: FileSnapshot): boolean;
}

/**
 * The runs of one hunk of a file's diff, close enough to share their context lines.
 */
export declare class DiffHunk {
  /**
   * The hunk's first run.
   */
  public readonly head: DiffRun;
  /**
   * The hunk's runs, from its first.
   */
  public get runs(): readonly DiffRun[];
  /**
   * The hunk's last run.
   */
  public get last(): DiffRun;

  /**
   * Initializes the hunk with its first run.
   * @param head The hunk's first run.
   */
  public constructor(head: DiffRun);

  /**
   * Adds a run after the hunk's last.
   * @param run The run.
   */
  public add(run: DiffRun): void;
}

/**
 * A run of lines a file's diff removes from the old text and adds from the new.
 */
export declare class DiffRun {
  /**
   * The run's first line in the old text, counted from 0.
   */
  public readonly oldAt: number;
  /**
   * The run's first line in the new text, counted from 0.
   */
  public readonly newAt: number;
  /**
   * How many lines of the old text it removes.
   */
  public readonly removed: number;
  /**
   * How many lines of the new text it adds.
   */
  public readonly added: number;

  /**
   * Initializes the run.
   * @param oldAt The run's first line in the old text, counted from 0.
   * @param newAt The run's first line in the new text, counted from 0.
   * @param removed How many lines of the old text it removes.
   * @param added How many lines of the new text it adds.
   */
  public constructor(oldAt: number, newAt: number, removed: number, added: number);
}

/**
 * The checkpoints module's service, as the engine uses it, which the module's runtime part publishes.
 */
export interface ICheckpointsService {
  captureAsync(request: CaptureRequest, signal?: AbortSignal): Promise<CaptureResult>;
  compareAsync(request: CompareRequest, signal?: AbortSignal): Promise<CompareResult>;
  readAsync(request: ReadRequest, signal?: AbortSignal): Promise<ReadResult>;
  previewRestoreAsync(request: PreviewRequest, signal?: AbortSignal): Promise<PreviewResult>;
  restoreAsync(request: RestoreRequest, signal?: AbortSignal): Promise<RestoreResult>;
  deleteFolderAsync(request: DeleteFolderRequest, signal?: AbortSignal): Promise<DeleteFolderResult>;
  releaseFolderAsync(request: ReleaseFolderRequest, signal?: AbortSignal): Promise<void>;
  listAsync(request: ListRequest, signal?: AbortSignal): Promise<CheckpointList>;
}

/**
 * What a rewind's restore of a project's folder did: how many paths it changed, or why it changed none, in plain words.
 */
export declare class CheckpointRestore {
  /**
   * How many paths the restore changed, or `null` when it changed none.
   */
  public readonly files: number | null;
  /**
   * Why nothing was restored, in plain words, or `null` when the restore finished.
   */
  public readonly refusal: string | null;

  /**
   * A restore that finished.
   * @param files How many paths it changed.
   */
  public static restored(files: number): CheckpointRestore;

  /**
   * A restore that changed nothing.
   * @param refusal Why, in plain words.
   */
  public static refused(refusal: string): CheckpointRestore;
}

/**
 * A reply's working-tree evidence, read from the checkpoint taken before it: the files it changed, or why the checkpoints module
 * couldn't compare them.
 */
export declare class ReplyEvidence {
  /**
   * The changes kept, at most `Resources.maximumEvidenceFiles`; none when the module couldn't compare.
   */
  public readonly changes: readonly WorkingTreeChange[];
  /**
   * Whether the changes hold every changed file the provider didn't report and Git doesn't ignore, and a diff for each one the budget of
   * `Resources.maximumEvidenceDiffBytes` left room for.
   */
  public readonly isComplete: boolean;
  /**
   * The checkpoints module's outcome when it couldn't compare, or `null` when it did.
   */
  public readonly refusal: string | null;
  /**
   * Whether the paths Git ignores were checked, so none of them is among the changes; when not, ignored files may be listed.
   */
  public readonly isIgnoreChecked: boolean;

  /**
   * Evidence the module compared.
   * @param changes The changes kept.
   * @param isComplete Whether nothing was left out.
   * @param isIgnoreChecked Whether the paths Git ignores were checked.
   */
  public static compared(changes: readonly WorkingTreeChange[], isComplete: boolean, isIgnoreChecked: boolean): ReplyEvidence;

  /**
   * Evidence the module couldn't compare.
   * @param refusal The module's outcome.
   */
  public static refused(refusal: string): ReplyEvidence;
}

/**
 * The folder a reply works in: its project's root, named by the project's id, a folder attached to its chat, named by its path, or a
 * chat's own folder, named by the conversation's id.
 */
export declare class WorkFolder {
  /**
   * The id the checkpoints module names the folder's checkpoints by.
   */
  public readonly id: string;
  /**
   * The folder's absolute path.
   */
  public readonly path: string;

  /**
   * @param id The id the checkpoints module names the folder's checkpoints by.
   * @param path The folder's absolute path.
   */
  public constructor(id: string, path: string);

  /**
   * The work folder of a folder attached to a chat, named by a hash of its path, compared without case on Windows.
   * @param path The attached folder's absolute path.
   * @param platform The platform the folder is on, as `process.platform` names it, which it is by default.
   * @returns The work folder.
   */
  public static attached(path: string, platform?: string): WorkFolder;
}

/**
 * TeamRun's MCP endpoint as one turn reaches it: its URL, and the bearer tokens a provider session presents to it, each issued for
 * the turn's tool session and revoked when that provider session ends.
 */
export declare class McpEndpoint {
  /** The endpoint's URL on the loopback address. */
  public readonly url: string;

  /**
   * Initializes the endpoint.
   * @param url The endpoint's URL.
   * @param tokens The registry that issues and revokes the tokens.
   * @param session The id of the turn's tool session.
   */
  public constructor(url: string, tokens: SessionTokens, session: string);

  /**
   * Issues a token for a provider session of the turn, to send only as that session's `Authorization` header.
   * @returns The token.
   */
  public issue(): string;

  /**
   * Issues a kept token for a provider session that outlives the turn, as an agent process that follows its background tasks or a Codex
   * thread does: it reaches this turn's tools, and then each later turn's or wake's of the same chat and member that adopts it, until it's
   * revoked as the provider session ends.
   * @returns The token.
   */
  public issueKept(): string;

  /**
   * Moves a kept token to this turn, as the next turn or wake of the provider session that holds it opens.
   * @param token The kept token.
   * @returns Whether it moved: false for a token not kept, revoked or expired, or one of another chat's or member's.
   */
  public adopt(token: string): boolean;

  /**
   * Issues a kept token for this turn in place of one that may have expired, for a provider session that can take a new one. The old one
   * holds as before until it's revoked.
   * @param token The kept token the provider session holds.
   * @returns The new token, or null for a token not kept or revoked, or one of another chat's or member's.
   */
  public renew(token: string): string | null;

  /**
   * Revokes a token as its provider session ends.
   * @param token The token.
   */
  public revoke(token: string): void;
}

/**
 * A chat member's tool token: the chat and teammate it was issued for, and when that teammate joined, so it stops holding once the member
 * leaves and joins again.
 */
export declare class MemberToken {
  /**
   * The chat's id.
   */
  public readonly chatId: string;

  /**
   * The teammate's id, or `null` for the chat's default responder.
   */
  public readonly teammateId: string | null;

  /**
   * When the teammate joined the chat, or `null` when it isn't a member.
   */
  public readonly joinedAt: string | null;

  /**
   * @param chatId The chat's id.
   * @param teammateId The teammate's id, or `null`.
   * @param joinedAt When the teammate joined, or `null`.
   */
  public constructor(chatId: string, teammateId: string | null, joinedAt: string | null);
}

/**
 * The tool tokens of a chat's members, one per member while it holds, kept only in memory.
 */
export declare class MemberTokens {
  /**
   * @param chats The chats, read for each member's membership.
   */
  public constructor(chats: IChatsService);

  /**
   * Issues a member's token, or gives the one it already holds, dropping tokens that no longer hold; calls for the same member that
   * run at once get the same token.
   * @param chatId The chat's id.
   * @param teammateId The teammate's id, or `null`.
   * @returns The token: `Resources.mcpTokenBytes` random bytes as base64url.
   */
  public issueAsync(chatId: string, teammateId: string | null): Promise<string>;

  /**
   * Finds the member a token was issued for, dropping it once it no longer holds.
   * @param token The token.
   * @returns The member, or `null` for a token that doesn't hold.
   */
  public findAsync(token: string): Promise<MemberToken | null>;
}

/**
 * The bearer tokens of provider sessions for TeamRun's MCP endpoint, kept only in memory as their SHA-256 hashes: each names the
 * turn's tool session it was issued for, and lasts until it is revoked or that tool session closes. A kept token, for a provider session
 * that outlives its turn, outlives its tool session's close too, reaching nothing until a later tool session of the same member adopts
 * it; it keeps every session that adopted it and reaches the latest still open, so a wake that runs beside its turn hands the token back
 * to the turn as it closes. It never expires while one of those sessions is open, and expires `Resources.sessionTokenLifetime` after the
 * last of them closed.
 */
export declare class SessionTokens {
  /**
   * @param now The clock, in milliseconds; `Date.now` by default.
   */
  public constructor(now?: () => number);

  /**
   * Opens a turn's tool session, whose tokens hold from now until it closes.
   * @param session The tool session's id.
   * @param owner The token of the chat's member the session is for, which never leaves the engine, so a kept token moves only within one membership.
   */
  public open(session: string, owner: string): void;

  /**
   * Closes a turn's tool session and drops its tokens but the kept ones, which go back to the latest other open session that adopted
   * them, or reach nothing, so a provider process kept open after the turn reaches nothing.
   * @param session The tool session's id.
   */
  public close(session: string): void;

  /**
   * Issues a token for a tool session, dropping those that no longer hold; the plaintext leaves only here.
   * @param session The tool session's id.
   * @returns The token: `Resources.mcpTokenBytes` random bytes as base64url.
   */
  public issue(session: string): string;

  /**
   * Issues a kept token for a tool session, as `issue` does: it outlives that session's close, until it's revoked or no session uses it for
   * `Resources.sessionTokenLifetime`.
   * @param session The tool session's id.
   * @returns The token: `Resources.mcpTokenBytes` random bytes as base64url.
   */
  public issueKept(session: string): string;

  /**
   * Moves a kept token to a later tool session of the same owner, as that provider session's next turn or wake opens; the sessions it
   * reached before keep it, for when the later one closes.
   * @param token The kept token.
   * @param session The later tool session's id.
   * @returns Whether the token moved: false for a token TeamRun didn't issue, one not kept, revoked or expired, one issued for a session
   * that wasn't open, or a session that isn't open or is another owner's.
   */
  public adopt(token: string, session: string): boolean;

  /**
   * Issues a kept token for a tool session in place of one of the same owner that may have expired; the old one is left as it is.
   * @param token The kept token to replace.
   * @param session The id of the tool session the new one is for.
   * @returns The new token, or null for a token TeamRun didn't issue, one not kept or revoked, one issued for a session that wasn't open,
   * or a session that isn't open or is another owner's.
   */
  public renew(token: string, session: string): string | null;

  /**
   * Finds the tool session a token reaches: the one it was issued for, or the latest still open that adopted it; a token that no longer
   * holds is dropped.
   * @param token The token a request presents.
   * @returns The session's id, or null when TeamRun didn't issue the token, or no session of it is open, or it expired or was revoked.
   */
  public find(token: string): string | null;

  /**
   * Finds the owner of a token that still holds, a kept one included while no session of it is open.
   * @param token The token a request presents.
   * @returns The owner its session was opened with, or null when TeamRun didn't issue the token, a token that isn't kept has no open
   * session, its session wasn't open at its issue, or it expired or was revoked.
   */
  public ownerOf(token: string): string | null;

  /**
   * Revokes a token, as the provider session that holds it ends; an unknown token is ignored.
   * @param token The token.
   */
  public revoke(token: string): void;
}

/**
 * The background commands the person stopped, kept in memory per chat and per teammate that started them as the note lines that tell the
 * teammate's next turn there, until a completed turn has been told them, the chat is deleted, or the teammate leaves it.
 */
export declare class StoppedCommands {
  /**
   * Keeps a stopped command's line for the teammate's next turn in the chat.
   * @param chatId The chat the command was started from.
   * @param teammateId The teammate whose turn started it; `null` for the chat's own provider.
   * @param line Its `Resources.formatStoppedCommand` line.
   */
  public add(chatId: string, teammateId: string | null, line: string): void;

  /**
   * The lines a teammate's next turn in a chat is told, in the order their commands were stopped.
   * @param chatId The chat.
   * @param teammateId The teammate; `null` for the chat's own provider.
   */
  public of(chatId: string, teammateId: string | null): readonly string[];

  /**
   * Drops the lines a completed turn was told, keeping those added while it ran.
   * @param chatId The chat.
   * @param teammateId The teammate; `null` for the chat's own provider.
   * @param lines The lines the turn was told.
   */
  public told(chatId: string, teammateId: string | null, lines: readonly string[]): void;

  /**
   * Drops the lines of deleted chats.
   * @param chatIds The deleted chats' ids.
   */
  public forget(chatIds: readonly string[]): void;

  /**
   * Drops a teammate's lines, in one chat or in every one.
   * @param teammateId The teammate, removed from the chat or deleted.
   * @param chatId The chat it left; `null` for every chat, when the teammate is deleted.
   */
  public forgetTeammate(teammateId: string, chatId: string | null): void;
}

/**
 * The checkpoints a work folder keeps in the checkpoints module, named to it by the folder's id: one taken before each reply,
 * the folder's changes since it, which are the reply's evidence, a rewind's restore of it through the module's preview, and the
 * delete of them all. The module never reads or writes the folder's own Git, so a folder without Git has them too; only the
 * evidence asks the person's Git, through `GitIgnores`, which changed paths it ignores, as `git status` leaves them out.
 * Every call to the module has a deadline, after which TeamRun stops waiting and aborts the call's signal, so a stalled module, or a call
 * queued behind another in the folder's queue, never holds a reply, a rewind or a chat's move or delete for good.
 */
export declare class ReplyCheckpoints {
  /**
   * A capture, a compare with its reads, a preview and a restore may each take `Resources.checkpointDeadline`, and a delete
   * `Resources.checkpointDeleteDeadline`, as the timer counts them.
   * @param service The checkpoints module's service.
   * @param timer Counts the deadlines; a `NodeTimer` by default.
   */
  public constructor(service: ICheckpointsService, timer?: ITimer);

  /**
   * Takes a checkpoint of the work folder before a reply.
   * @param folder The work folder.
   * @param replyId The reply's id, which the checkpoint's label names.
   * @param signal Stops the capture, as the reply's Stop and quitting do; none by default.
   * @returns The module's result: the checkpoint, or the outcome for which it took none, as for a missing folder or low disk space.
   * @throws {Error} The signal's reason, when it stops the capture.
   * @throws {TimeoutException} When the capture takes longer than the deadline, with `Resources.captureTimedOut`.
   */
  public captureAsync(folder: WorkFolder, replyId: string, signal?: AbortSignal): Promise<CaptureResult>;

  /**
   * Gives the folder's changes since a checkpoint that the provider didn't report and Git doesn't ignore, the first
   * `Resources.maximumEvidenceFiles` of them. Git is asked once with `git check-ignore`, which leaves tracked files in as `git status`
   * does, from the work folder; a folder in no repository, or a Git that can't run, ignores nothing.
   * Each comes with its diff with the folder now: kept only while it is text of at most `Resources.maximumDiffBytes`, and cut to its first
   * `Resources.maximumDiffLines` lines. A path either side couldn't read has none, and neither does a diff past what is left of
   * `Resources.maximumEvidenceDiffBytes`, which the reads never pass: the read cut there spends the rest, so the files after it have none.
   * @param workFolder The work folder.
   * @param checkpoint The checkpoint's id.
   * @param isReported Whether the provider reported the change at an absolute path, which the evidence then leaves out.
   * @param signal Stops the compare and the reads, as the reply's Stop and quitting do; none by default.
   * @param turnStarted When the turn started in milliseconds since the epoch. If given, additions under a nested repository whose `.git`
   * was created during the turn and whose history predates it are left out before counting files or reading diffs.
   * @returns The changes, at their absolute paths, and whether any were left out; or the module's outcome when it couldn't compare.
   * @throws {Error} The signal's reason, when it stops them.
   * @throws {TimeoutException} When the compare, the Git check and the reads together take longer than the deadline, with `Resources.compareTimedOut`.
   */
  public changesSinceAsync(workFolder: WorkFolder, checkpoint: string, isReported: (path: string) => boolean,
    signal?: AbortSignal, turnStarted?: number): Promise<ReplyEvidence>;

  /**
   * Restores the paths the removed replies changed to a checkpoint through the module's preview, leaving every other path as it is now,
   * or the whole work folder when the files are null. A file outside the work folder, or whose name holds a backslash, is left out.
   * @param workFolder The work folder.
   * @param checkpoint The checkpoint's id.
   * @param files The files the removed replies changed, absolute or relative to the work folder, as their changes details list them,
   * or null when their details may not list them all.
   * The preview and the restore each have the deadline. Past it, nothing more is awaited and the restore is refused with
   * `Resources.previewTimedOut` or `Resources.restoreTimedOut`; a restore left running holds the folder, so another restore of it is refused
   * with `Resources.restoreStillRunningRefusal` until the left one settles.
   * @returns How many paths the plan changed, or why nothing was restored.
   */
  public restoreAsync(workFolder: WorkFolder, checkpoint: string, files: readonly string[] | null): Promise<CheckpointRestore>;

  /**
   * The restore of the work folder left running past its deadline, while it runs.
   * @param workFolder The work folder.
   * @returns A promise of how it ended once it settles, the module's outcome or the failure's kind, which never rejects; or null when none runs.
   */
  public lateRestoreOf(workFolder: WorkFolder): Promise<string> | null;

  /**
   * Counts the work folder's checkpoints.
   * @param folder The work folder.
   * @param signal Ends the list when it aborts, as the checkpoints module's `List` does.
   * @returns The number of checkpoints the module lists for the folder.
   * @throws {Error} When the module fails to list them, or the signal aborts the list.
   * @throws {TimeoutException} When the list takes longer than `Resources.checkpointListDeadline`, with `Resources.listTimedOut`.
   */
  public countAsync(folder: WorkFolder, signal?: AbortSignal): Promise<number>;

  /**
   * Deletes all of the work folder's checkpoints.
   * @param folder The work folder.
   * @param signal Ends the delete when it aborts, as the checkpoints module's `DeleteFolder` does.
   * @returns Whether they are deleted; `false` while an interrupted restore of the folder holds them up.
   * @throws {Error} When the system refuses to move the folder's store aside, or the signal aborts the delete.
   * @throws {TimeoutException} When the delete takes longer than the delete deadline, with `Resources.deleteTimedOut`.
   */
  public deleteAsync(folder: WorkFolder, signal?: AbortSignal): Promise<boolean>;

  /**
   * Asks the checkpoints module to stop watching the work folder, which keeps its checkpoints.
   * @param folder The work folder.
   * @param signal Ends the release when it aborts.
   * @throws {Error} When the module refuses the release, or the signal aborts it.
   */
  public releaseAsync(folder: WorkFolder, signal?: AbortSignal): Promise<void>;
}

/**
 * The paths among a reply's working-tree changes that the person's Git ignores, asked of Git for those paths only, never by a walk of the
 * folder: the index takes out tracked paths and those inside a submodule, and `git check-ignore --stdin` checks the rest. Git is the one found in the path's absolute
 * folders, started in its own folder with `-C` and with the folder's `core.fsmonitor` program off, so no program the folder names runs.
 */
export declare class GitIgnores {
  /**
   * Checks the folder's own history without searching parent repositories.
   * @param folder The nested folder.
   * @param since The start of the turn in milliseconds since the epoch.
   * @param signal Stops the Git command.
   * @returns Whether Git found a commit reachable from HEAD dated before the turn's first second. An unavailable history returns false.
   */
  public hasHistoryBeforeAsync(folder: string, since: number, signal: AbortSignal): Promise<boolean>;

  /**
   * Gets the paths among `paths`, relative to `folder` with `/` between names, that Git ignores in `folder`: untracked paths it ignores, and
   * removed paths whose highest missing folder it ignores; a tracked path, a path in a submodule and a path outside `folder` are never
   * ignored. Git
   * is the first one in the path's absolute folders, read at each call, passing over macOS's stand-in when the active developer
   * folder is missing; it runs for at most `Resources.gitTimeout` milliseconds, or `Resources.gitTimeoutVariable`'s value.
   * @param folder The chat's folder.
   * @param paths The changed paths to check.
   * @param signal Stops the check.
   * @returns The ignored paths, checked: none when no path is given or no folder holding `folder` has a `.git` entry. Unchecked, with none,
   * when such a folder has one but no Git is found, or Git can't start, fails, runs out of time or is stopped, or the check is stopped
   * before it starts. It settles only once Git has ended, and throws any other failure.
   */
  public ignoredAsync(folder: string, paths: readonly string[], signal?: AbortSignal): Promise<IgnoredPaths>;
}

/**
 * The paths `GitIgnores` found Git ignores, and whether it could ask.
 */
export declare class IgnoredPaths {
  /**
   * No paths, from a check that couldn't ask Git in a folder that is in a repository.
   */
  public static readonly unchecked: IgnoredPaths;

  /**
   * The paths Git ignores; none when unchecked.
   */
  public readonly paths: ReadonlySet<string>;
  /**
   * Whether Git answered, or the folder is in no repository, so nothing is ignored.
   */
  public readonly isChecked: boolean;

  /**
   * The paths of a check that Git answered, or that needed no Git.
   * @param paths The ignored paths.
   */
  public static checked(paths: ReadonlySet<string>): IgnoredPaths;
}

/**
 * A command step's targets, as `CommandWrites.targetsOf` reads them.
 */
export declare class CommandTargets {
  /**
   * The files the step names, at absolute paths.
   */
  public readonly files: readonly string[];
  /**
   * The folders where the step may write files it doesn't name.
   */
  public readonly unnamedIn: readonly string[];
  /**
   * The files the step names as targets of its own output, through a redirect or `tee`, at absolute paths.
   */
  public readonly outputs: readonly string[];

  public constructor(files: readonly string[], unnamedIn: readonly string[], outputs?: readonly string[]);
}

/**
 * The files a reply's commands name as written outside the chat's folder, read when each command's step first comes and again after the
 * turn, for the reply's working-tree evidence of them.
 */
export declare class CommandWrites {
  /**
   * The chat's folder.
   */
  public readonly root: string;

  /**
   * Initializes the reads for one turn.
   * @param root The chat's folder.
   * @param since When the turn started, in milliseconds since the epoch: a named file modified since then that looks the same both times
   * was written before its first read, and is listed without a diff.
   * @param platform The platform the commands ran on, as `process.platform` names it, which it is by default.
   */
  public constructor(root: string, since: number, platform?: string);

  /**
   * Reads the state of each file a command's step names as written outside the chat's folder, the first time a step names it, for the
   * first `Resources.maximumEvidenceFiles` files.
   * @param payload The command step's payload.
   */
  public note(payload: JsonValue): void;

  /**
   * Reads the named files again and gives those that changed, each added, updated or deleted, with a unified diff of their text when both
   * reads kept it: text of at most `Resources.maximumDiffBytes`, within `Resources.maximumEvidenceDiffBytes` for all the reads.
   * @param isReported Whether the provider reported a change at an absolute path, which the evidence then leaves out.
   * @returns The changes, and whether files were left out because there were too many or a read failed.
   */
  public changesSince(isReported: (path: string) => boolean): ReplyEvidence;

  /**
   * Reads a command step's targets: the files it names, at absolute paths, and the folders where it may write files it doesn't name. A step
   * whose provider gave no targets may write anywhere in the folder it ran in. A path from the home folder resolves there, and on Windows a
   * path rooted without a drive counts as unnamed in its own folder as written, such as `/tmp`, since a POSIX shell and PowerShell read it
   * differently. The files it sends its own output to are among its files, and listed again as its outputs.
   * @param payload The command step's payload.
   * @param root The chat's folder, which the step's `cwd` and the targets resolve against.
   * @param platform The platform the command ran on, as `process.platform` names it, which it is by default.
   * @returns The files and folders.
   */
  public static targetsOf(payload: JsonValue, root: string, platform?: string): CommandTargets;

  /**
   * Returns the key two paths to one folder share: its nearest existing ancestor's real path, with the rest of the path after it.
   * @param path The absolute path.
   * @returns The key.
   */
  public static folderKey(path: string): string;

  /**
   * Returns whether a folder key is outside another's.
   * @param root The key of the chat's folder.
   * @param path The key to test.
   * @returns Whether it is outside.
   */
  public static isOutside(root: string, path: string): boolean;

  /**
   * Returns the key two paths to one file share: its folder's real path when it exists, and its name, in lower case.
   * @param path The path.
   * @returns The key.
   */
  public static pathKey(path: string): string;
}

/**
 * The times a reply's own tools ran, from each tool step's start to its end and each background task's, for telling
 * the files they changed from those something else changed in the folder meanwhile, such as a pull, a checkout or another program.
 */
export declare class ToolWindows {
  /**
   * Opens a tool step's window when it first comes, keyed by its tool use or else its item, and closes it when the step ends: its status
   * is one of `Resources.endedToolStatuses`, it carries an `output`, or a note with its tool use and no tool comes. A tool step is a
   * command, a file change, or any step whose payload names its `tool`, such as an ACP delete or move or an MCP tool call. A step Codex marks read-only opens
   * none, and a terminal tool's step or a Claude Code command run in the background stays open until `close`.
   * @param detail The step the provider reported.
   * @param at When it came, in milliseconds since the epoch.
   */
  public note(detail: TurnDetail, at: number): void;

  /**
   * Opens a window, unless it is open or has already closed.
   * @param key The window's key.
   * @param at When it opens, in milliseconds since the epoch.
   */
  public start(key: string, at: number): void;

  /**
   * Closes a window, unless it stays open until `close`.
   * @param key The window's key.
   * @param at When it closes, in milliseconds since the epoch.
   */
  public end(key: string, at: number): void;

  /**
   * Closes every window still open, when the turn ends.
   * @param at When the turn ended, in milliseconds since the epoch.
   */
  public close(at: number): void;

  /**
   * Returns whether a changed file is the tools': at or under a path a tool step reported, in its `files` or as a command's write
   * targets, a move's source and target included, whatever its times, though one at or above the chat's folder covers nothing under
   * it; otherwise whether it was written while a window was open, within
   * `Resources.toolWindowSlackMilliseconds`: the later of its
   * modified and status-change times, so a move or an extract that keeps the old modified time still counts, or for a file that's gone
   * its nearest existing folder's up to the chat's folder. A file whose time can't be read counts as
   * written by the tools.
   * @param path The file's absolute path.
   * @param root The chat's folder.
   * @returns Whether a tool may have written it.
   */
  public covers(path: string, root: string): boolean;
}

/**
 * A chat's title and the first line of a model's answer, as the chat list shows them.
 */
export declare class ChatTitle {
  /**
   * The first line with text, trimmed and cut to `Resources.maximumTitleLength` code points with an ellipsis. The cut ends on a
   * grapheme boundary, so a character a person sees as one, such as 👩‍💻, a flag or a keycap, is never split.
   */
  public readonly text: string;

  /**
   * Initializes the title from a chat's first message.
   * @param message The message, with at least one line that isn't blank.
   * @throws {ArgumentException} The message has no line that isn't blank.
   */
  public constructor(message: string);

  /**
   * Reads a title from what a model answered, without a label, marks, quotes or a closing period.
   * @param answer The model's answer.
   * @returns The title, or `null` when the answer holds none.
   */
  public static ofAnswer(answer: string): string | null;
}

/**
 * Whether a model's title is in the language of the chat's first message.
 */
export declare class TitleLanguage {
  /**
   * Tells whether a title fits the message: its main script is one the message uses, and when the common words of both name a language, it is the same one.
   * A title or a message whose common words name no single language passes that part, so a short title of names alone stays.
   * @param title The title, as `ChatTitle.ofAnswer` read it.
   * @param opening The start of the chat's first message.
   * @returns `false` when the title is in another script or language.
   */
  public static fits(title: string, opening: string): boolean;
}

/**
 * The model asked for a chat's title.
 */
export declare class TitleModel {
  /**
   * The provider, or `null` for the kind's usual one.
   */
  public readonly provider: Provider | null;
  /**
   * The provider's kind.
   */
  public readonly kind: string;
  /**
   * The model, or `null` for the provider's default.
   */
  public readonly model: string | null;

  /**
   * Initializes the model.
   * @param provider The provider, or `null` for the kind's usual one.
   * @param kind The provider's kind.
   * @param model The model, or `null` for the provider's default.
   */
  public constructor(provider: Provider | null, kind: string, model: string | null);

  /**
   * Tells whether another model is this one.
   * @param other The other model.
   * @returns Whether both name the same provider and model.
   */
  public isSameAs(other: TitleModel): boolean;
}

/**
 * One turn a provider said it will start on its own once it reads a background sub-agent's or task's end.
 */
export declare class OwedWake {
  /** The reply whose sender waits for the turn. */
  public readonly messageId: string;
  /** The reply's chat. */
  public readonly chatId: string;
  /** The sub-agent or task whose end the turn answers, or null when the provider can't name it. */
  public readonly taskId: string | null;

  /**
   * Initializes the mark.
   * @param messageId The reply.
   * @param chatId The reply's chat.
   * @param taskId The sub-agent or task.
   */
  public constructor(messageId: string, chatId: string, taskId: string | null);
}

/**
 * A schedule of five fields (minute, hour, day of the month, month, day of the week) in the computer's local time.
 */
export declare class CronSchedule {
  private constructor();

  /**
   * Reads a schedule.
   * @param text The five fields.
   * @returns The schedule, or `null` when the text isn't one.
   */
  public static parse(text: string): CronSchedule | null;

  /**
   * Finds the next time it names.
   * @param time A time in milliseconds since 1970.
   * @returns The first time after it, or `null` when there is none within five years.
   */
  public nextAfter(time: number): number | null;
}

/**
 * A reminder that waits in a provider's session: the prompt it starts a turn with, and when.
 */
export declare class TurnReminder {
  /**
   * Initializes the reminder.
   * @param id The provider's id of it.
   * @param schedule Its five-field schedule.
   * @param repeats Whether it stays after it ran.
   * @param prompt Its prompt.
   * @param isRestored Whether the provider keeps it when the session is closed and opened again.
   * @param dueAt When it is next due, in milliseconds since 1970.
   * @param lifetime For how many milliseconds after it was set the provider keeps it, or `null`, the default, for no limit.
   */
  public constructor(id: string, schedule: string, repeats: boolean, prompt: string, isRestored: boolean, dueAt: number, lifetime?: number | null);

  public readonly id: string;
  public readonly schedule: string;
  public readonly repeats: boolean;
  public readonly prompt: string;
  public readonly isRestored: boolean;
  public readonly dueAt: number;
  public readonly lifetime: number | null;
}

/**
 * The reminders that wait in a session at one time.
 */
export declare class ReminderReport {
  /**
   * Initializes the report.
   * @param sessionId The session.
   * @param openedAt When the session was opened, in milliseconds since 1970.
   * @param reportedAt When they were read.
   * @param reminders The reminders.
   * @param readyAt When the session had started, `openedAt` by default: a one-time reminder due between the two is one that no session ran.
   * @param isWhole Whether these are all that wait, as by default; otherwise the reminders the session held before the change aren't listed.
   * @param removedIds The provider's ids of the reminders that the teammate cancelled; none by default.
   */
  public constructor(sessionId: string, openedAt: number, reportedAt: number, reminders: readonly TurnReminder[], readyAt?: number, isWhole?: boolean,
    removedIds?: readonly string[]);

  public readonly sessionId: string;
  public readonly openedAt: number;
  public readonly reportedAt: number;
  public readonly reminders: readonly TurnReminder[];
  public readonly readyAt: number;
  public readonly isWhole: boolean;
  public readonly removedIds: readonly string[];
}

/**
 * A waiting reminder as TeamRun stores it, with the chat, the teammate and the session it belongs to.
 */
export declare class SessionReminder {
  /**
   * Initializes the stored reminder.
   * @param id Its own id.
   * @param chatId The chat.
   * @param teammateId The teammate, or `null` for the chat's default.
   * @param kind The provider kind.
   * @param sessionId The session it waits in.
   * @param sourceMessageId The reply that reported it last.
   * @param setByMessageId The reply that set it.
   * @param hop The hop its turns run at.
   * @param turns The turns its chain has run.
   * @param createdAt When it was first reported, in milliseconds since 1970.
   * @param reportedAt When it was reported last.
   * @param reminder The reminder.
   * @param isMissed Whether its turn was turned down when the provider started it, so TeamRun handles it.
   * @param isHeld Whether the person stopped the teammate's reply, and the teammate hasn't run since.
   */
  public constructor(id: string, chatId: string, teammateId: string | null, kind: string, sessionId: string, sourceMessageId: string, setByMessageId: string,
    hop: number, turns: number, createdAt: number, reportedAt: number, reminder: TurnReminder, isMissed?: boolean, isHeld?: boolean);

  /** Reads a stored reminder. */
  public static fromJson(value: unknown): SessionReminder;

  public readonly id: string;
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly kind: string;
  public readonly sessionId: string;
  public readonly sourceMessageId: string;
  public readonly setByMessageId: string;
  public readonly hop: number;
  public readonly turns: number;
  public readonly createdAt: number;
  public readonly reportedAt: number;
  public readonly reminder: TurnReminder;
  public readonly isMissed: boolean;
  public readonly isHeld: boolean;

  public get dueAt(): number;

  /**
   * Tells whether an open session will start this reminder's turn itself; one opened after a repeating reminder's lifetime doesn't bring it back.
   * @param sessionId The open session.
   * @param openedAt When it was opened.
   */
  public isHeldBy(sessionId: string, openedAt: number): boolean;

  /**
   * Tells whether TeamRun leaves this reminder's turn to an open session: as {@link isHeldBy}, except for a repeating reminder's run that was
   * missed before the session was opened, which the session has two minutes to start.
   * @param sessionId The open session.
   * @param openedAt When it was opened.
   * @param now The time in milliseconds since 1970.
   */
  public isAwaitedFrom(sessionId: string, openedAt: number, now: number): boolean;

  /**
   * Tells whether the provider dropped this one-time reminder, whose time passed while its session was starting.
   * @param openedAt When the session was opened.
   * @param readyAt When it had started.
   */
  public isDroppedBy(openedAt: number, readyAt: number): boolean;

  /** Tells whether its next run comes after the time for which the provider keeps it, which makes that run its last. */
  public get isExpired(): boolean;

  /**
   * The reminder after a newer report of it: it keeps its own id, the reply that set it, its whole prompt, its lifetime, a one-time reminder's due
   * time and that of a repeating one's run that was missed before the session was opened, or that came due since then and hasn't started yet.
   * @param next The reminder as reported.
   * @param openedAt When the session that reported it was opened.
   */
  public replacedBy(next: SessionReminder, openedAt: number): SessionReminder;

  /** The reminder once its turn was turned down. */
  public missed(): SessionReminder;

  /** The reminder once the person stopped the teammate's reply. */
  public held(): SessionReminder;

  /** A repeating reminder at its first time after both `now` and its own due time, or `null` when there is none or its lifetime is over by then. */
  public nextRun(now: number): SessionReminder | null;

  public toJson(): JsonObject;
}

/**
 * Stores the reminders that wait in the chats' sessions.
 */
export declare class SessionReminders {
  /**
   * Initializes the store.
   * @param context The database.
   * @param messages The messages, whose dividers tell whether a session was reset.
   * @param log Where a reminder that can't be read is noted once.
   * @param changed Called after reminders were reported.
   */
  public constructor(context: DatabaseContext, messages: IMessagesService, log: ILog | null, changed: () => void);

  public listAsync(transaction?: SqlTransaction): Promise<readonly SessionReminder[]>;
  public listOfAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<readonly SessionReminder[]>;

  /** Finds the reminder whose turn a provider starts now in the session of a reply: the one that is due first, up to two minutes early. */
  public firedAsync(source: Message, now: number): Promise<SessionReminder | null>;

  /**
   * Stores a report: new reminders are added, known ones updated, and cancelled ones and those its session kept and no longer lists removed. One
   * whose time passed while the session was starting stays, as missed.
   */
  public keepAsync(source: Message, kind: string, hop: number, turns: number, report: ReminderReport): Promise<void>;

  /** Marks a teammate's reminders in a chat as held, until the teammate runs again. */
  public holdAsync(chatId: string, teammateId: string | null): Promise<void>;
  public updateAsync(reminder: SessionReminder, transaction?: SqlTransaction): Promise<void>;

  /** Moves a repeating reminder to its next run, and removes a one-time one. */
  public moveOnAsync(reminder: SessionReminder, now: number, transaction?: SqlTransaction): Promise<void>;

  /** Stores a reminder as missed, also when it was removed already. */
  public keepMissedAsync(reminder: SessionReminder): Promise<void>;

  /** Removes a teammate's reminders in a chat. */
  public forgetAsync(chatId: string, teammateId: string | null, transaction: SqlTransaction): Promise<void>;
  public removeAsync(id: string, transaction?: SqlTransaction): Promise<void>;
}

/**
 * Creates the `sessionReminders` table: each reminder that waits in a chat's session, keyed by id, with its chat (deleted with it), its teammate,
 * its JSON and its update time, and an index on the chat.
 */
export declare class SessionRemindersMigration extends SqlMigration {
  /**
   * Uses the fixed session reminders migration id.
   */
  public constructor();

  /**
   * Creates the table and its chat index.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Holds the replies whose provider said it will start a turn on its own once it reads a background sub-agent's or task's end, so a sender
 * waiting for such a reply is woken after that turn, not before it. A mark ends when the provider starts its turn, or says it won't start it.
 */
export declare class OwedWakes {
  /**
   * Initializes the marks.
   * @param settle Settles the wakes watching a chat once a mark there is taken.
   */
  public constructor(settle: (chatId: string) => void);

  /**
   * Marks a reply whose provider will start a turn on its own once it reads a background sub-agent's or task's end, one mark per end.
   * @param message The reply.
   * @param taskId The sub-agent or task whose end the turn answers, or null when the provider can't name it.
   */
  public owe(message: Message, taskId: string | null): void;

  /**
   * Tells whether a reply still waits for the turn its provider said it would start.
   * @param messageId The reply.
   * @returns Whether the reply is marked.
   */
  public owes(messageId: string): boolean;

  /**
   * Tells whether any reply of a chat still holds a mark.
   * @param chatId The chat.
   */
  public owesChat(chatId: string): boolean;

  /**
   * Lists the replies of a chat whose marks a turn for a sub-agent or task answers, so that turn can carry their senders' wakes.
   * @param chatId The chat.
   * @param taskId The sub-agent or task the turn answers, or null for every mark in the chat.
   * @returns The replies' IDs.
   */
  public ownersOf(chatId: string, taskId: string | null): readonly string[];

  /**
   * Clears a chat's marks for a sub-agent or task once its provider started its turn for it, and settles the chat's wakes. A null task takes every
   * mark in the chat. A named task takes its own mark and every mark with no task, or every mark in the chat when there are neither, since the turn
   * may answer any of them.
   * @param chatId The chat.
   * @param taskId The sub-agent or task.
   */
  public take(chatId: string, taskId: string | null): void;

  /**
   * Clears a chat's marks for a sub-agent or task once its provider said it won't start its turn for it, and settles the chat's wakes when it
   * cleared any. A named task clears only its own mark, never another task's mark or a mark with no task, so a dropped turn for a task with no mark
   * leaves every other owed turn holding its sender. A null task, which drops every turn the session owed, clears every mark in the chat.
   * @param chatId The chat.
   * @param taskId The sub-agent or task, or null for every turn the session owed.
   */
  public drop(chatId: string, taskId: string | null): void;

  /**
   * Clears every mark without settling, at shutdown.
   */
  public clear(): void;
}

/**
 * Names a new chat with a title from a model, in a background session with no tools, without ever holding or failing the chat's turn: the model the
 * setting chooses, then the chat's, and the first characters stay when both fail. A title the person set is never replaced.
 */
export declare class ChatTitles {
  /**
   * Initializes the titles.
   * @param chats The chats.
   * @param providers The providers, to find the chosen one.
   * @param registry The provider kinds, whose adapters answer.
   * @param events Told when a chat's title changes.
   * @param folder The empty folder title sessions run in, made on the first ask.
   * @param readChoice Reads the Title model setting's value.
   * @param readEditsAsync Reads the person's edits of the texts TeamRun adds, for each ask.
   * @param log Takes a failure's provider kind, never its text; none by default.
   * @param timeout How long one model may take, in milliseconds; `Resources.titleAskTimeout` by default.
   */
  public constructor(
    chats: IChatsService,
    providers: IProvidersService,
    registry: ProviderKindRegistry,
    events: IEventSink,
    folder: string,
    readChoice: () => string,
    readEditsAsync: () => Promise<ReadonlyMap<string, string>>,
    log?: ILog | null,
    timeout?: number);

  /**
   * Starts asking for a chat's title and settles once the models are chosen, without waiting for their answers, asking no model when none can be asked, and takes the chat's agent's own title until its first
   * turn ends.
   * @param chatId The chat.
   * @param opening The chat's first message, with its attachments' names.
   * @param chatModel The model answering the first message, or `null` when none does.
   */
  public beginAsync(chatId: string, opening: string, chatModel: TitleModel | null): Promise<void>;

  /**
   * Takes a title the chat's provider gave its session during the chat's first turn, while no model's title was applied, which ends any ask still
   * running, even after every model failed; later titles are ignored.
   * @param chatId The chat.
   * @param title The provider's title.
   */
  public offerAsync(chatId: string, title: string): Promise<void>;

  /**
   * Stops taking the agent's own title once the chat's first turn ends; the asks still running go on.
   * @param chatId The chat.
   */
  public end(chatId: string): void;

  /**
   * Ends the asks for chats being deleted, and takes no agent title for them.
   * @param chatIds The chats.
   */
  public forget(chatIds: readonly string[]): void;

  /**
   * Ends every ask and waits for them.
   * @returns A promise that settles when none is left.
   */
  public shutdown(): Promise<void>;
}

export declare class ReplyRun implements ITurnListener, IPermissionDecider {
  /**
   * Initializes the run over the pending reply.
   * @param message The pending reply as persisted.
   * @param provenance The reply's provenance.
   * @param run The run's bookkeeping.
   * @param messages Where the reply is persisted.
   * @param approvals Where approvals are persisted.
   * @param events Where events are published.
   * @param dataDirectory The data directory, where generated images are stored as files.
   * @param chats The conversations, where a teammate's provider session is saved; none by default.
   * @param log Where the reply is logged if it ends in an error, by its kind, provider and failure kind; nowhere by
   *   default.
   * @param tasks Where the reply's background tasks are kept; nowhere by default.
   * @param planUsage Where the plan use the reply's provider reports is kept; nowhere by default.
   * @param wakes Starts the reply for a turn the provider began on its own after this one, at once or, for a wake with `waitsItsTurn`,
   *   once the chat has no other reply open, given the ids of the tasks this reply stopped; none by default, so no such turn shows.
   * @param checkpoints Where the reply takes a checkpoint of its work folder before its turn, and reads the files its turn changed as
   *   its evidence; none by default, so the reply has neither.
   * @param folder The folder the reply works in, its project's or its chat's own; none by default.
   * @param titles Takes a title the provider gave its session; none by default.
   * @param steerable Called when the turn offers a steer or why it takes none changes, with whether that reason changed, so the chat's waiting Steer messages can go into it; none by default.
   * @param account The account the reply runs on, as `Resources.formatStoppedAccount` names it, which a turn stopped at a usage limit names in its
   * error; none by default, when the error says the turn failed as any other.
   * @param chain The id of the first reply of the chain the reply continues after a usage limit; none by default, when the reply starts its
   * own chain. A reset of the teammate's session after that first reply keeps the reply's session from being saved.
   * @param owedWakes Marks the reply when its provider says it will start a turn once a background sub-agent or task ends; none by default.
   * @param ceiling The highest mode the reply's sub-agents may run in, from the settings its turn launched with; read-only by default.
   * @param releaseSession Resets the teammate's session when it still holds the given one, called when the reply's provider doesn't confirm a turn that
   * started while its chat plans first is planning, before the reply stops and its session closes; none by default, when only those two happen.
   * @param pool The limit pool the reply's model belongs to, whose plan use tells whether the reply's provider is used up; none by default.
   */
  public constructor(
    message: Message,
    provenance: Provenance,
    run: ActiveRun,
    messages: IMessagesService,
    approvals: IApprovalsService,
    events: IEventSink,
    dataDirectory: string,
    chats?: IChatsService | null,
    log?: ILog | null,
    tasks?: IBackgroundTasksService | null,
    planUsage?: IPlanUsageService | null,
    wakes?: ((source: Message, wake: TurnWake, stoppedTaskIds: ReadonlySet<string>) => Promise<WakeTurn | null>) | null,
    checkpoints?: ReplyCheckpoints | null,
    folder?: WorkFolder | null,
    sharedFailures?: ReportedSharedMcpFailures,
    titles?: ChatTitles | null,
    steerable?: ((isHoldChanged: boolean) => Promise<void>) | null,
    account?: string | null,
    chain?: string | null,
    owedWakes?: OwedWakes | null,
    ceiling?: ModeCeiling,
    releaseSession?: ((reply: Message, provenance: Provenance, session: string) => Promise<void>) | null,
    pool?: string | null,
    keepReminders?: ((source: Message, report: ReminderReport) => Promise<void>) | null);

  /**
   * The highest mode the reply's sub-agents may run in. Turning Plan first on lowers it to planning, and only the reply's own plan approval lifts it.
   */
  public readonly ceiling: ModeCeiling;

  /**
   * The settings the reply's turn launched with, on the provider it runs on, which after a Sustain move is not the one its message names.
   */
  public get requested(): RequestedSettings;

  /**
   * What the reply runs with as of now: the settings it launched with, and what its provider has said it uses.
   */
  public get running(): Provenance;

  /**
   * How much the reply's turn may do now: read only while it plans, else the level of the mode it works in, which is the one the person chose when the reply left its
   * plan. While that mode isn't known yet, the highest level.
   */
  public get workLevel(): number;

  /**
   * Ends the stopped line of a turn that stopped at a usage limit with the Sustain entries that are out, in place of its reset.
   * @param entries The entries, as `Resources.formatSustainAllOut` gives them.
   * @returns A promise that settles once the stopped line is stored.
   */
  public noteAllOutAsync(entries: string): Promise<void>;

  /**
   * Whether its launch gate refused the start, so no provider turn ran.
   */
  public get isRefused(): boolean;

  /**
   * Whether the reply's turn still runs: neither the run nor its message has ended.
   */
  public get isTurnOpen(): boolean;

  /**
   * Whether the turn offers a steer now; never after the run ends.
   */
  public get isSteerable(): boolean;

  /**
   * Why the turn can't take a message now although it may later, or `null`; always `null` after the run ends.
   */
  public get steerHold(): SteerHold | null;

  /**
   * Returns the files a reply's changes details list: the provider's own reports, a command's writes and the working-tree evidence.
   * @param details The reply's details.
   * @returns The files, as the details list them, absolute or relative to the work folder.
   */
  public static reportedFiles(details: readonly MessageDetail[]): readonly string[];

  /**
   * Returns whether a reply's details may not list every file it changed: its comparison failed, was refused, left files out or was stopped.
   * @param details The reply's details.
   * @returns True when a note of the details says so.
   */
  public static hasPartialEvidence(details: readonly MessageDetail[]): boolean;

  /**
   * Runs the turn to its end: marks the reply running, delegates to the adapter, records the
   * outcome as the reply's final status (`Completed`, `Failed` with an error detail, `Cancelled`
   * with a note when the user cancelled, `Interrupted` otherwise), and cancels approvals still
   * pending. While a sub-agent's row still runs or a background task it reported hasn't ended, the reply's approvals and questions stay open,
   * and a late ask shows a card in the reply without changing its status; once the last of that work ends, or a later report finds the reply deleted,
   * any card still open is cancelled.
   * @param adapter The provider's adapter.
   * @param request What to run.
   * @param notes Notes the reply shows before the provider's own details, such as a shared MCP server left out of the session; none by default.
   * @param moved The Sustain note of a turn that moved to another account, shown before the notes; none by default.
   * @param handover The first prompt the moved turn's new session was sent and what it carried, kept in the Sustain note's payload; none when the turn resumed a session.
   * @param posted Whether the engine already posted the Sustain note as the reply's last detail, before TeamRun's own summary ran; it then takes the
   * final text and payload in place, rather than a second note.
   */
  public executeAsync(adapter: IProviderAdapter, request: TurnRequest, notes?: readonly string[], moved?: string | null, handover?: HandoverNote | null,
    posted?: boolean): Promise<void>;

  /**
   * Runs a turn the provider began on its own as this reply, as `executeAsync` does a turn it asked for: the turn's kept reports first, then the
   * rest until the provider ends it. A failure to store the reply is thrown, for its group to fail.
   * @param wake The turn.
   * @param adapter The provider's adapter, which closes the turn's session when the provider didn't confirm that it plans first.
   */
  public followAsync(wake: WakeTurn, adapter: IProviderAdapter): Promise<void>;

  /**
   * The reply's id.
   */
  public get messageId(): string;

  /**
   * The reply with every step the run gave it, also one that couldn't be saved.
   */
  public get latest(): Message;
  /**
   * Whether the run's turn or wake has reached its provider.
   */
  public get isDispatched(): boolean;

  /**
   * Sets the gate the run's mode must pass right before its turn or wake reaches the provider.
   * A refusal there ends the reply stopped, with the refusal as its note, and cancels a refused wake.
   * @param gate The gate.
   */
  public guardMode(gate: ModeGate): void;

  /**
   * Checks the mode the run's provider uses against its gate again.
   * @param path Where the check comes from.
   * @returns The refusal, or `null` when the mode passes or the run has no gate or hasn't reached its gate yet.
   */
  public modeRefusalAsync(path: ModeGatePath): Promise<string | null>;

  /**
   * Checks an ask or a send of the run against its gate: whether the run's mode still passes, and whether its teammate's mode lets anything be
   * allowed at all.
   * @param path Where the check comes from.
   * @param helper The id of the helper whose turn asks, or `null` (the default) for the reply's own turn, whose plan the check reads.
   * @returns The verdict; an empty one when the run has no gate or hasn't reached its gate yet.
   */
  public grantVerdictAsync(path: ModeGatePath, helper?: string | null): Promise<ModeGateVerdict>;

  /**
   * Checks a decision allowing an approval card against what the reply may do now: a plan's card by the turn's working mode, any other as a grant,
   * and, while the reply's tools read only, whether the card is one of TeamRun's tools that isn't a read. The GitHub account's card passes, and so does
   * one asked while the tools already read only, such as a message to another chat.
   * @param approval The card.
   * @returns The verdict, read again until no mode changed meanwhile; with no refusal when the run has no gate and its tools don't read only.
   */
  public decisionVerdictAsync(approval: Approval): Promise<ModeGateVerdict>;

  /**
   * Sets where the run learns which tools its reply keeps once its tools read only, for {@link decisionVerdictAsync}.
   * @param readsAsync Gives the names of those tools, or `null` while the tools don't read only.
   */
  public followReads(readsAsync: () => Promise<readonly string[] | null>): void;

  /**
   * Withdraws each card of the reply that still waits and offers an Allow the reply's mode now refuses, so no late answer can grant it: each
   * card {@link decisionVerdictAsync} refuses. The card is saved as its Deny option, or cancelled when it has none, its update is published, its
   * waiting call gets that answer, and the reply stops when the refusal stops it. Questions and cards answered by a later message are left alone.
   * @returns When every refused card is withdrawn.
   */
  public withdrawRefusedAsync(): Promise<void>;

  /**
   * Whether a permission request comes from a call of one of the tools a read-only reply keeps.
   * @param payload The request's `PermissionPayload`.
   * @param reads The names of those tools.
   * @returns `false` also when the request names no tool.
   */
  public static readsWith(payload: JsonValue, reads: readonly string[]): boolean;

  /**
   * Notes which of the chat's Plan first requests came before the person approved a plan, so a later one withdraws that approval. A card that
   * doesn't hand in a plan is left alone. A handed teammate's card is told by its own provider's `planExitKind`, not by the reply's.
   * @param approval The card the person approved.
   * @param planVersion The gate's {@link ModeGate.planVersion} when the decision arrived.
   */
  public notePlanDecision(approval: Approval, planVersion: number): void;

  /**
   * Checks a turn's leaving of its plan mode against the gate, and stops the reply when the gate refuses it. A turn may not leave, and goes on
   * planning, once the person turned Plan first on after approving its plan; a note in the reply then says so.
   * @param helper The id of the helper whose turn leaves it, or `null` (the default) for the reply's own turn.
   * @returns Whether the turn may leave.
   */
  public onPlanLeavingAsync(helper?: string | null): Promise<boolean>;

  /**
   * Notes that a turn left its plan mode.
   * @param helper The id of the helper whose turn left it, or `null` (the default) for the reply's own turn.
   */
  public onPlanLeft(helper?: string | null): void;

  /**
   * Tells whether a turn that planned may now work: it left its plan mode, its tools no longer only read, the gate still allows its mode, and Plan
   * first wasn't turned on after its plan was approved.
   * @param helper The id of the helper whose turn it is, or `null` (the default) for the reply's own turn.
   * @returns Whether it may, so its shared MCP servers can be selected.
   */
  public hasLeftPlanAsync(helper?: string | null): Promise<boolean>;

  /**
   * Adds the notes about shared MCP servers a turn was left without, each only once in a reply.
   * @param notes The notes, one step each.
   */
  public noteServersAsync(notes: readonly string[]): Promise<void>;

  /**
   * Notes that the reply's own session returned to its plan mode after Plan first was turned on during the turn, so its gate checks a later plan
   * exit as one from planning, and that exit leaves plan mode again.
   */
  public onPlanReturned(): void;

  /**
   * Notes the mode the reply's session says it left its plan mode for, as `ModeCeiling.noteMode`, without lifting its mode ceiling.
   * @param mode The id of the mode.
   */
  public onWorkingMode(mode: string): void;

  /**
   * Notes a helper of this reply, so its asks are checked against its own planning when it is a handed teammate.
   * @param helper The helper.
   */
  public trackHelper(helper: ITrackedSubAgent): void;

  /**
   * The gate's version of the run's teammate and chat, which changes with every mode change; empty when the run has no gate or hasn't reached it.
   */
  public get modeGeneration(): string;

  /**
   * Checks that the run may send a message to another chat, and stops the run when its own mode no longer passes.
   * @param chatId The chat the message goes to.
   * @returns The gate's version the check passed at, to compare as the send is saved.
   * @throws {ServiceException} `Unauthorized` with the refusal when the gate refuses the send.
   */
  public requireSendAsync(chatId: string): Promise<string>;

  /**
   * Stops the run's turn because its gate refused its mode, with the refusal as its stop note.
   * @param refusal The refusal.
   */
  public stopRefused(refusal: string): void;

  /**
   * Keeps why a module stopped the turn, for the note the reply ends with once its turn is cancelled.
   * @param reason Why the module stopped it.
   */
  public noteStop(reason: string): void;

  /**
   * Ends the reply as completed with one note and no turn, as when there's nothing to run.
   * @param note The note.
   * @returns A promise that settles once the reply is stored as completed.
   */
  public answerAsync(note: string): Promise<void>;

  /**
   * Ends the reply as cancelled with no turn, as when Stop comes while a card asks before its turn starts.
   * @returns A promise that settles once the reply is stored as cancelled.
   */
  public endStoppedAsync(): Promise<void>;

  /**
   * @inheritdoc
   */
  public onStartedAsync(start: TurnStart): Promise<void>;

  /**
   * Guards the turn's launch: right before the provider is called, after every wait of the start, the run asks the gate again for as long as it isn't
   * current, and starts nothing, ending with a note, when the gate restricts the launch; the first start that names a native session is then handed to
   * the gate once the session is stored.
   * @param gate The launch's gate.
   */
  public guardLaunch(gate: ILaunchGate): void;

  /**
   * @inheritdoc
   * @remarks
   * Once the reply has ended, the details of its running sub-agents are stored one at a time, in the order they come, each over the reply as stored.
   */
  public onDetailAsync(detail: TurnDetail): Promise<void>;

  /**
   * @inheritdoc
   */
  public onThinking(): void;

  /**
   * @inheritdoc
   */
  public onCompacting(compacting: boolean): void;

  /**
   * Publishes `ReplyRetrying` with the retry, or `ReplyRetryEnded` for `null`, while the reply runs.
   */
  public onRetrying(retry: TurnRetry | null): void;

  /**
   * Queues what a tool call kept for its step, to add it to the step, which keeps it when the provider reports the step again; a record whose step
   * hasn't come yet waits for it, and a record after the reply ended is dropped. Its image is stored as a step's image is. Records are stored one
   * at a time, in the order they come, and the turn waits for them before it reports its outcome; a record that fails to store is logged as
   * `Resources.formatToolCallNotKept`, and the next one is still stored.
   * @param record The call's record.
   */
  public noteToolCall(record: ToolCallRecord): void;

  /**
   * @inheritdoc
   */
  public onTitleAsync(title: string): Promise<void>;

  /**
   * Asks the person to decide, as the turn listener does.
   * @param ask The ask.
   * @param signal Withdraws the card when it aborts.
   * @param helper The id of the helper whose turn asks, or `null` (the default) for the reply's own turn; the decision is checked by that turn's plan.
   * @returns The chosen option's id.
   */
  public onApprovalRequested(ask: ApprovalAsk, signal?: AbortSignal, helper?: string | null): Promise<string>;

  /**
   * @inheritdoc
   */
  public onQuestionsAsked(ask: QuestionAsk, signal?: AbortSignal): Promise<readonly QuestionAnswer[] | null>;

  /**
   * @inheritdoc
   */
  public onQuestionsPostedAsync(ask: QuestionAsk): Promise<void>;

  /**
   * Reads the provider's id a posted question's answer replies to.
   * @param approval The approval.
   * @returns The payload's `replyTo` of a `Question` approval posted through `onQuestionsPostedAsync`, or `null` for any other approval.
   */
  public static replyToOf(approval: Approval): string | null;

  /**
   * Shows a Noldova Desktop permission request as a `Permission` approval on the reply, with `Resources.chatPermissionOptions` when
   * the ask remembers its allowing for the chat, and otherwise Allow once, the module's allow-always label if it gives one, approved for the
   * session, Deny, and the module's take-over label if it gives one, denied for the session; and waits for the person's answer from the window.
   * @param ask The request.
   * @param signal Aborts when the answer is no longer wanted, at the request's expiry or withdrawal; the approval is then withdrawn.
   * @param readsOnly Whether the reply's tools read only already when it asks, so {@link decisionVerdictAsync} doesn't refuse the card for that; `false` by default.
   * @returns The option the person chose, as `Resources.permissionAnswers` maps it; `Denied` when they denied it, the signal aborted, or
   * the reply ended.
   */
  public onPermissionRequested(ask: PermissionAsk, signal: AbortSignal, readsOnly?: boolean): Promise<PermissionAnswer>;
  public askBeforeTurnAsync(ask: PermissionAsk, signal: AbortSignal): Promise<PermissionAnswer>;

  /**
   * Shows the request as `onPermissionRequested` does and waits for the person's decision, telling it apart from a failure.
   * @param ask The request.
   * @param signal Aborts when the answer is no longer wanted; the approval is then withdrawn.
   * @param readsOnly Whether the reply's tools read only already when it asks, as for `onPermissionRequested`.
   * @returns The option the person chose, as `Resources.permissionAnswers` maps it; `null` when no one decided: the signal aborted, the reply
   * ended, the approval couldn't be saved, or the option is one the map doesn't know.
   */
  public decideAsync(ask: PermissionAsk, signal: AbortSignal, readsOnly?: boolean): Promise<PermissionAnswer | null>;

  /**
   * @inheritdoc
   */
  public onObservedAsync(observed: ObservedSettings): Promise<void>;

  /**
   * Merges the usage into the reply's provenance and publishes the reply; nothing once the reply has finished.
   * @param usage The figures, `null` where the provider sent none.
   * @returns A promise that settles once the reply is stored.
   */
  public onUsageAsync(usage: ReplyUsage): Promise<void>;

  /**
   * Keeps the plan use under the reply's kind and provider, unless a later read is already kept.
   * @param windows The windows, each under the provider's own name.
   * @param readAt When the read began, as ISO 8601.
   * @returns A promise that settles once a failed turn's error, restated for the plan use, is stored.
   */
  public onPlanUsageAsync(windows: readonly PlanWindow[], readAt: string): Promise<void>;

  /**
   * Lifts the reply's mode ceiling to the mode its session confirmed it left plan mode for, as `ModeCeiling.leavePlan`, so a teammate sub-agent
   * the reply starts after its plan is approved runs under that mode rather than read-only.
   * @param mode The id of the mode the session now works in.
   * @returns A promise that settles at once.
   */
  public onPlanLeftAsync(mode: string): Promise<void>;

  /**
   * Keeps plan use a teammate sub-agent read on its own provider under that provider, not the reply's.
   * @param kind The sub-agent's provider kind.
   * @param providerId The sub-agent's provider.
   * @param windows The windows, each under the provider's own name.
   * @param readAt When the read began, as ISO 8601.
   */
  public notePlanUsage(kind: string, providerId: string, windows: readonly PlanWindow[], readAt: string): void;

  /**
   * @inheritdoc
   * @remarks
   * Kept after the reply ends: a provider that still owns the task reports it later. A task reported once the reply's teammate is no longer in
   * the chat, removed or deleted, is stopped at once and not kept. The task keeps the reply's run open from the moment it is reported, while
   * that check reads the chat.
   */
  public onTaskStartedAsync(start: TaskStart): Promise<void>;

  /**
   * @inheritdoc
   */
  public onTaskOutput(taskId: string, text: string): void;

  /**
   * @inheritdoc
   * @remarks
   * An end reported while the task's start is still being recorded waits for that start, so the task ends after it starts.
   */
  public onTaskEndedAsync(end: TaskEnd): Promise<void>;

  /** @inheritdoc */
  public onRemindersAsync(report: ReminderReport): Promise<void>;

  /**
   * Ends the run without a change to its message, for a run that only stands in for a finished reply.
   */
  public closeQuietly(): void;

  /**
   * @inheritdoc
   * @remarks
   * Marks the reply only once its turn has ended, since an end the provider reads during the turn is answered in that turn.
   */
  public onWakeOwed(taskId: string | null): void;

  /**
   * @inheritdoc
   * @remarks
   * Takes the chat's marks for that sub-agent or task and settles its wakes.
   */
  public onWakeDropped(taskId: string | null): void;

  /**
   * @inheritdoc
   * @remarks
   * Clears the chat's owed wakes once the turn started or was declined, so a sender waiting on them is woken when it should be.
   */
  public onWakeAsync(wake: TurnWake): Promise<WakeTurn | null>;

  /**
   * Notes the failure in the reply, unless its chat already noted the same failure since TeamRun started, or the reply has ended.
   * @param failure The server and why its provider couldn't use it.
   * @returns A promise that settles once the note is stored.
   */
  public onSharedServerFailedAsync(failure: SharedMcpFailure): Promise<void>;

  /**
   * Keeps the turn's steer, or drops it with `null`, and calls `steerable` when one is offered or the hold changes, without waiting for it: a failure of `steerable` is
   * logged as `Resources.formatWaitingMessageNotSent`; ignored after the run ends.
   * @param steer The adapter's steer, or `null`.
   * @param hold Why the turn can't take a message now, or `null`, the default.
   */
  public onSteerable(steer: ((steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>) | null, hold?: SteerHold | null): void;

  /**
   * Gives the provider a message through the turn's steer.
   * @param steer The message's text and attachments.
   * @param isAllowed Asked right before the provider gets the message, once the reply's mode gate let it through; `false` refuses it. Always allowed when left out.
   * @returns What became of it; `SteerOutcome.Unknown`, which is logged, when the steer rejected.
   */
  public steer(steer: TurnSteer, isAllowed?: () => boolean): Promise<SteerOutcome>;

  /**
   * Keeps a command's move until it settles or moves; ignored after the run ends.
   * @param command The command's tool use id and its move.
   */
  public onCommandMovable(command: MovableCommand): void;

  /**
   * Drops a command's move.
   * @param toolUseId The command's tool use id.
   */
  public onCommandSettled(toolUseId: string): void;

  /**
   * Moves the command of a detail to the background and appends a note naming who moved it, with the `source` `commandMoved`, the
   * `movedToolUseId` and the `byName`, to the reply as stored when the reply ended before the provider answered. The move takes the
   * command's offer before it starts, so a second move of it at the same time is refused, and refuses on a stopped reply; a failed move
   * offers it again unless the provider settled the command meanwhile or the reply stopped. A move the provider took stays taken when its
   * note can't be saved: the note is kept in the reply only once it is saved, and the failure goes to the log.
   * @param sequence The sequence of the command's detail.
   * @param by The moving teammate's name, or `null` for the person.
   * @returns The reply as the run holds it after the move.
   * @throws ServiceException named `ErrorCode.Conflict` when the detail is no command with a move or its command had already ended, and
   * `ErrorCode.ProviderError` with the reason when the move failed.
   */
  public moveCommandAsync(sequence: number, by: string | null): Promise<Message>;

  /**
   * Moves every command with a move to the background, in the order they were offered, noting each. Before each move it checks the mover
   * again and takes that command's offer only then, so a command that ended, moved by another caller or whose reply ended meanwhile is
   * left alone, and a failed move doesn't stop the others.
   * @param by The moving teammate's name, or `null` for the person.
   * @param allowAsync Checks the mover may still move, before each move; what it throws stops the remaining moves.
   * @returns The commands that moved, the ones that had already ended and the ones whose move failed, named by their steps' first lines.
   * @throws ServiceException named `ErrorCode.Conflict` when the reply has ended or offers none.
   */
  public moveCommandsAsync(by: string | null, allowAsync: () => Promise<void>): Promise<CommandMoveResult>;
}

/**
 * `IChatEngine` over the record, the registry, and the event sink: one open reply per
 * conversation, the provider's session resumed for the same kind and provider, and every change
 * of a reply persisted and published as it happens.
 * A teammate's completed reply that mentions other teammates, outside code and quotation marks, hands
 * the work to them: the reply keeps its resolved mentions, and each other teammate it names joins the conversation and replies after
 * the replies already queued, in mention order, until the chain reaches the hop limit. A failed or
 * cancelled reply, or one after a stop, hands off to no one, and a stop cancels every reply of the chain.
 */
export declare class ChatEngine implements IChatEngine, ILastingWorkSource, IOutsideMessages, IPermissionAsker, ISenderCommands, ISenderSends,
  ISenderTokens {
  /**
   * Initializes the engine.
   * @param context The context of the data directory, for the transaction that records a send.
   * @param projects The projects, for the working directory.
   * @param chats The conversations.
   * @param messages The messages.
   * @param approvals The approvals.
   * @param providers The providers.
   * @param registry The registered adapters.
   * @param events Where events are published.
   * @param readHopLimit Reads, when a teammate's reply mentions others or sends to another chat, how deep a chain may go: each mention or send
   * is one deeper, and a turn a wake starts keeps the depth of the turn that sent and waited; `Resources.defaultHopLimit` by default.
   * @param log Where a reply that ends in an error is logged, by its kind, provider and failure kind; nowhere by default.
   * @param readCommand Reads, when a teammate's turn starts, the command its instructions name and the variables its turn needs to run it,
   * such as a `PATH` led by the command's folder before the one the turn's provider starts with, or `null` when the app has none, and the
   * instructions then leave out the note on other chats; `Resources.defaultCommand` with no variables by default.
   * @param tasks Where replies keep their background tasks; nowhere by default.
   * @param planUsage Where replies keep the plan use their providers report; nowhere by default.
   * @param tools Opens each turn's agent session, which the turn's provider reaches as TeamRun's MCP server; none by default, and the
   * turns then have no tools. The engine issues each member of a chat, a teammate or the chat's default teammate, an MCP token at its
   * first turn, and keeps it until the member leaves the chat, the chat is deleted or the engine ends; each turn, a wake's included,
   * opens its own session, scoped `<chat id>/<teammate id>` or `<chat id>/default`, and ends it when the provider's run ends.
   * @param checkpoints The checkpoints module's service, where each reply takes a checkpoint of its project's folder and reads its
   *   evidence, and a rewind restores the folder; none by default, so replies have neither and a rewind restores no files.
   * @param sharedServers Chooses the shared MCP servers each turn gets, and the notes for those left out; none by default.
   * @param sharedImages Keeps the copies of written images shared with a window's page; the data folder's `shared-images` folder by
   * default, which the engine cleans of copies whose shares have ended when it starts.
   * @param commandStarter Starts a turn's background commands; none by default, so `startCommandAsync` is refused.
   * @param readTitleModel Reads the Title model setting's value when a chat's first message is sent: empty for the chat's own model, or the provider's id and the model's joined by `Resources.titleModelSeparator`.
   * @param readIdleCompaction Reads, as each turn starts and again when a provider asks to compact an idle chat, whether the person lets it; on by default.
   * @param timer Tells the time Sustain records a usage limit at and judges its reset by; the system clock by default.
   * @param readTurnLimit Reads, as a teammate's mention, send or wake would start a turn, how many turns a chain may take along its path from the
   * person's message: a mention's or a send's reply is one past its sender, and a wake's turn one past the latest work it waited for;
   * `Resources.defaultTurnLimit` by default.
   * @param readMemoryFollowsTeammate Reads, as each chat or sub-agent turn starts, whether a teammate's memory follows it into its own folder in the
   * data folder, `memory/<teammate id>`, whichever account runs it, rather than staying in the provider's usual folder; `true` by default.
   */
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
    attachments?: AttachmentStore | null,
    readHopLimit?: () => number,
    log?: ILog | null,
    readCommand?: () => Promise<TeammateCommand | null>,
    tasks?: IBackgroundTasksService | null,
    planUsage?: IPlanUsageService | null,
    tools?: ITurnToolSessions | null,
    checkpoints?: ICheckpointsService | null,
    sharedServers?: ISharedMcpServersService | null,
    sharedImages?: SharedImages | null,
    commandStarter?: ICommandStarter | null,
    readTitleModel?: () => string,
    readIdleCompaction?: () => boolean,
    timer?: ITimer,
    readTurnLimit?: () => number,
    readMemoryFollowsTeammate?: () => boolean);

  /**
   * The number of active sends, including their queued replies and finalization.
   */
  public get activeRunCount(): number;

  /**
   * The replies running now, without the queued ones and those only finishing.
   */
  public get runningReplies(): readonly RunningReply[];

  /**
   * Calls a listener when a reply stops running, a chat wake is added or changes state, a wake starts or stops being held for its
   * folder, or a sub-agent that outlived its reply ends; background tasks report their changes through `EventName.BackgroundTaskUpdated`.
   * @param listener The listener.
   * @returns What removes the listener.
   */
  public onLastingWorkChanged(listener: () => void): () => void;

  /**
   * Reads the work that runs apart from a running reply: each running background task, TeamRun's own commands
   * included; each sub-agent still running after its reply ended; each chat wake waiting for a command, a sub-agent or
   * another chat's replies; and each wake held while another reply or a rewind holds its chat's folder, dropped once its chat is
   * deleted. A task's and a sub-agent's work
   * stop it; a wake's has no stop, and a restart delivers it as lost.
   * @returns The work, each with a description that names its teammate.
   */
  public readLastingWorkAsync(): Promise<readonly LastingWork[]>;

  /**
   * @inheritdoc
   */
  public prepareAttachment(input: AttachmentInput): MessageAttachment;

  /**
   * @inheritdoc
   */
  public prepareOpenedAttachmentAsync(input: AttachmentInput, source: IOpenedFile): Promise<MessageAttachment>;

  /**
   * @inheritdoc
   */
  public refuseRaisedModeAsync(params: MessageSendParams): Promise<void>;

  /**
   * @inheritdoc
   */
  public discardAttachment(attachment: MessageAttachment): void;

  /**
   * @inheritdoc
   */
  public readAttachmentAsync(params: AttachmentReadParams, draft: Draft | null): Promise<AttachmentContent>;

  /**
   * @inheritdoc
   */
  public locateAttachmentAsync(params: AttachmentReadParams, draft: Draft | null): Promise<MessageAttachment>;

  /**
   * @inheritdoc
   */
  public hasAttachmentAsync(params: AttachmentReadParams): Promise<boolean>;

  /**
   * @inheritdoc
   */
  public listLinkedFolders(params: LinkedFolderListParams): Promise<LinkedPaths>;

  /**
   * @inheritdoc
   */
  public readLinkedFileAsync(params: LinkedFileReadParams): Promise<LinkedFile>;

  /**
   * @inheritdoc
   */
  public readWrittenImageAsync(params: WrittenImageReadParams): Promise<AttachmentContent>;

  /**
   * @inheritdoc
   */
  public locateWrittenImageAsync(params: WrittenImageReadParams): Promise<MessageAttachment>;

  /**
   * Marks every reply left pending, running, or awaiting an approval by an earlier runtime as interrupted, with a note,
   * and cancels its pending approvals. Marks every sub-agent an earlier runtime left running as stopped, in any reply, and cancels every approval
   * still pending, such as one a sub-agent asked after its reply ended. Keeps open the questions posted through
   * `ITurnListener.onQuestionsPosted`, which wait for no turn, and sends each answer to one that an earlier runtime stored but quit before
   * sending, as its conversation's next message. Removes the waiting files no kept waiting message holds, logging any it can't, and sends the
   * kept waiting messages. Call before the first send.
   * @returns The replies marked interrupted.
   */
  public reconcileAsync(): Promise<readonly Message[]>;

  /**
   * @inheritdoc
   */
  public sendAsync(params: MessageSendParams, signal?: AbortSignal, commandLine?: boolean): Promise<MessageSendResult>;

  /**
   * @inheritdoc
   */
  public describeSendAsync(params: MessageSendParams): Promise<SendAsk | null>;

  /**
   * @inheritdoc
   */
  public sendAllowedAsync(params: MessageSendParams, binding: string | null): Promise<MessageSendResult>;
  /**
   * @inheritdoc
   */
  public announceSend(params: MessageSendParams): string | null;
  /**
   * @inheritdoc
   */
  public abandonSend(sendId: string): void;

  /**
   * @inheritdoc
   */
  public listOutsideAsync(): Promise<readonly JsonObject[]>;

  /**
   * @inheritdoc
   */
  public sendOutsideAsync(teammateId: string | null, text: string, label: string, chatId?: string | null, revoked?: AbortSignal): Promise<string>;

  /**
   * @inheritdoc
   */
  public listOutsideChatsAsync(): Promise<readonly JsonObject[]>;

  /**
   * @inheritdoc
   */
  public readOutsideAsync(messageId: string): Promise<OutsideReply>;

  /**
   * @inheritdoc
   */
  public forgetOutsideAsync(): Promise<void>;

  /**
   * Ends the turn whose tool session a module stopped, from the person's own action such as a page's Stop teammate or Take over,
   * as the person's own stop of the reply does: the reply ends as cancelled with a note that gives the reason. A session
   * that isn't a running turn's changes nothing, and the chat's next message starts a new turn as usual.
   * @param session The tool session's id.
   * @param reason Why the module stopped it, which the reply's note gives.
   */
  public stopSessionAsync(session: string, reason: string): Promise<void>;

  /**
   * Ends every running reply in every chat, as the person's own stop of each does, with the sub-agents and the provider's own
   * tasks that outlive a reply, and holds every reply that would start by itself until {@link resumeAgentsAsync}: wakes and
   * messages that wait stay where they are, and a message that another chat, the command line or an app outside TeamRun sends
   * is stored with its reply pending. A message the person sends starts its reply. Shell commands run on. A stop that fails is
   * written to the log and stops no other.
   */
  public stopAgentsAsync(): Promise<void>;

  /**
   * Lets everything that waited since {@link stopAgentsAsync} go, in each chat's usual order. The replies the stop ended don't
   * start again.
   */
  public resumeAgentsAsync(): Promise<void>;

  /**
   * @inheritdoc
   */
  public cancelAsync(params: MessageIdParams): Promise<Message>;

  /**
   * @inheritdoc
   */
  public moveCommandAsync(params: CommandMoveParams): Promise<Message>;

  /**
   * @inheritdoc
   */
  public moveReportCommandsAsync(params: ReportCommandMoveParams): Promise<CommandMoveResult>;

  /**
   * @inheritdoc
   */
  public approvePlanAsync(params: MessageIdParams): Promise<MessageSendResult>;

  /**
   * @inheritdoc
   */
  public cancelChatAsync(params: ChatIdParams, senderToken?: string | null): Promise<readonly Message[]>;

  /**
   * @inheritdoc
   */
  public stopRunningAsync(params: MessageIdsParams): Promise<readonly Message[]>;

  /**
   * @inheritdoc
   */
  public addWaitingAsync(params: WaitingMessageAddParams, fromOutside?: boolean): Promise<WaitingMessage>;

  /**
   * @inheritdoc
   */
  public listWaitingAsync(params: ChatIdParams): Promise<WaitingMessagesPayload>;

  /**
   * @inheritdoc
   */
  public editWaitingAsync(params: WaitingMessageEditParams, fromOutside?: boolean): Promise<WaitingMessage>;

  /**
   * @inheritdoc
   */
  public removeWaitingAsync(params: WaitingMessageIdParams): Promise<void>;

  /**
   * @inheritdoc
   */
  public sendWaitingNowAsync(params: WaitingMessageIdParams, fromOutside?: boolean): Promise<WaitingMessage>;

  /**
   * @inheritdoc
   */
  public setResponderAsync(params: ChatResponderParams): Promise<Chat>;

  /**
   * @inheritdoc
   */
  public forgetAsync(chatIds: readonly string[]): Promise<void>;

  /**
   * @inheritdoc
   */
  public forgetTeammate(teammateId: string, chatId: string | null): void;

  /**
   * @inheritdoc
   */
  public cancelCommandLaunches(chatId: string | null): void;

  /**
   * @inheritdoc
   */
  public cancelTeammateLaunches(teammateId: string): void;

  /**
   * @inheritdoc
   */
  public modeChanged(teammateId: string | null, chatId: string | null): void;

  /**
   * @inheritdoc
   */
  public planFirstRequested(chatId: string): void;

  /**
   * @inheritdoc
   */
  public restrict(chatId: string | null): void;

  /**
   * @inheritdoc
   */
  public regateAsync(teammateId: string, chatId: string | null): Promise<void>;

  /**
   * @inheritdoc
   */
  public restrictionEpochOf(chatId: string): number;

  /**
   * @inheritdoc
   */
  public planFirstAsync(chatId: string): Promise<void>;

  /**
   * @inheritdoc
   */
  public decideAsync(params: ApprovalDecideParams): Promise<Approval>;

  /**
   * Removes a message and everything after it, marks the conversation so that its next reply starts a fresh provider
   * session fed with the kept transcript, and, when asked, restores the project's folder to the checkpoint the checkpoints
   * module took before the first removed reply, through the module's preview of the restore.
   * The rewind holds the project against turns and moves while it runs; when its restore outlived its deadline, until that restore
   * ends, which writes how it ended to the log.
   * @param params Which message to cut from and whether to restore files.
   * @returns The conversation as marked, the ids removed, how many files the restore changed (`null` without one), whether
   * the provider's session continues (forked through the last kept reply when the provider can and every removed reply ran
   * on that session; the transcript otherwise), and, for an asked-for restore that changed nothing, why in plain words.
   * @throws ServiceException `NotFound` for an unknown conversation, project, or message, or a message of another
   * conversation; `Conflict` while a reply is open.
   */
  public rewindAsync(params: ChatRewindParams): Promise<ChatRewindResult>;

  /**
   * See {@link IConversationEngine.rewindScopeAsync}.
   */
  public rewindScopeAsync(params: ChatRewindParams): Promise<ChatRewindScope>;

  /**
   * See {@link IConversationEngine.releaseFolderAsync}.
   */
  public releaseFolderAsync(chatId: string): Promise<void>;

  /**
   * See {@link IChatEngine.releaseProjectAsync}.
   */
  public releaseProjectAsync(project: Project): Promise<void>;

  /**
   * See {@link IChatEngine.leaveFolderAsync}.
   */
  public leaveFolderAsync<T>(chatId: string, change: (leavingAsync: (chat: Chat, transaction: SqlTransaction) => Promise<void>) => Promise<T>): Promise<T>;

  /**
   * See {@link IChatEngine.countProjectCheckpointsAsync}.
   */
  public countProjectCheckpointsAsync(project: Project): Promise<number | null>;

  /**
   * See {@link IConversationEngine.openOrganizationChatAsync}.
   */
  public openOrganizationChatAsync(chat: OrganizationChat): Promise<Chat>;

  /**
   * See {@link IConversationEngine.createChatAsync}.
   */
  public createChatAsync(params: ChatCreateParams): Promise<Chat>;

  /**
   * See {@link IConversationEngine.placeChatAsync}.
   */
  public placeChatAsync(params: ChatPlaceParams): Promise<Chat>;

  /**
   * See {@link IConversationEngine.resetSessionAsync}.
   */
  public resetSessionAsync(params: ChatSessionResetParams): Promise<Message>;

  /**
   * See {@link IConversationEngine.setMemberSettingsAsync}.
   */
  public setMemberSettingsAsync(params: ChatMemberSettingsParams): Promise<ChatMember>;

  /**
   * See {@link IConversationEngine.readOrganizationPlaceAsync}.
   */
  public readOrganizationPlaceAsync(teammateId: string): Promise<readonly JsonObject[]>;

  /**
   * See {@link IConversationEngine.openReportChatAsync}.
   */
  public openReportChatAsync(params: OrganizationReportParams): Promise<JsonObject>;

  /**
   * See {@link IConversationEngine.owesWake}.
   */
  public owesWake(chatId: string): boolean;

  /**
   * See {@link IConversationEngine.requireNothingRunningAsync}.
   */
  public requireNothingRunningAsync(chatId: string, change: string): Promise<void>;

  /**
   * See {@link IConversationEngine.sweepFoldersAsync}.
   */
  public sweepFoldersAsync(signal: AbortSignal): Promise<void>;

  /**
   * See {@link IConversationEngine.listMcpToolsAsync}.
   */
  public listMcpToolsAsync(params: McpToolListParams, signal?: AbortSignal): Promise<readonly JsonObject[]>;

  /**
   * See {@link IConversationEngine.callMcpToolAsync}.
   */
  public callMcpToolAsync(params: McpToolCallParams, signal?: AbortSignal): Promise<JsonObject>;

  /**
   * See {@link IConversationEngine.startSubAgentAsync}.
   */
  public startSubAgentAsync(params: SubAgentStartParams): Promise<SubAgent>;

  /**
   * See {@link IConversationEngine.waitSubAgents}.
   */
  public waitSubAgents(params: SubAgentWaitParams): Promise<SubAgentWaitResult>;

  /**
   * See {@link IConversationEngine.stopSubAgent}.
   */
  public stopSubAgent(params: SubAgentStopParams): Promise<SubAgent>;

  /**
   * See {@link IConversationEngine.startCommandAsync}.
   */
  public startCommandAsync(params: CommandStartParams, signal?: AbortSignal): Promise<BackgroundTask>;

  /**
   * See {@link IChatEngine.runningReplyOf}.
   */
  public runningReplyOf(senderToken: string): Message;

  /**
   * See {@link IChatEngine.listReplySettingsAsync}.
   */
  public listReplySettingsAsync(params: ChatListParams, models: IKnownModels): Promise<readonly ChatReplySettings[]>;

  /**
   * See {@link IChatEngine.readRunningSettingsAsync}.
   */
  public readRunningSettingsAsync(params: RunningSettingsParams, models: IKnownModels): Promise<RunningSettings>;

  /**
   * @inheritdoc
   */
  public startAskedCommandAsync(params: CommandStartParams, signal: AbortSignal, askAsync: (ask: CommandAsk) => Promise<void>): Promise<BackgroundTask>;

  /**
   * Resolves once every running turn has ended and the answers, waiting messages and steers those turns left to send have been sent or kept back.
   */
  public waitForIdle(): Promise<void>;

  /**
   * See {@link IPermissionAsker.askPermissionAsync}.
   */
  public askPermissionAsync(session: string, module: string, ask: PermissionAsk, signal: AbortSignal): Promise<PermissionAnswer>;

  /**
   * Checks a provider session's token for TeamRun's MCP endpoint.
   * @param token The token.
   * @returns Whether a turn's `McpEndpoint` issued it, its member's token still holds, a session of it is still open or it is a kept one,
   * and it hasn't expired or been revoked; a member's own token isn't one. A kept token with no open session is answered as a
   * member with no running turn is.
   */
  public acceptsSessionTokenAsync(token: string): Promise<boolean>;

  /**
   * See {@link ISenderTokens.senderTokenOf}.
   */
  public senderTokenOf(session: string): string | null;

  /**
   * Cancels every running turn, stops every sub-agent, and resolves once they have ended.
   */
  public shutdown(): Promise<void>;
}

/**
 * The one boundary between wire requests and the services: reads the method's parameters,
 * calls the service, and answers with a success carrying the result as JSON or a failure carrying
 * the info: a `ServiceException`'s own info, `ErrorCode.InvalidParams` for a `JsonException` or an
 * `ArgumentException`, `ErrorCode.UnknownMethod` for a method outside the catalog, and
 * `ErrorCode.Internal` for anything else, with the error's message. A deleted conversation, on its
 * own or with its project, publishes `ChatDeleted` for each, then a catalog change publishes
 * `StateInvalidated`; once the deletion is committed, each cleanup step after it runs on its own, and a step that fails is
 * logged rather than failing the request. A teammate created with a context window, or updated so that its provider, model or window changes while it has one,
 * is first checked against the windows its provider's model catalog offers for the model, and refused with `ErrorCode.InvalidParams`
 * when the model offers none or the size is outside them.
 */
export declare class RequestDispatcher {
  /**
   * Initializes the dispatcher over the services.
   * @param providers The provider methods.
   * @param providers The provider methods.
   * @param projects The project methods.
   * @param chats The conversation methods.
   * @param messages The message listing.
   * @param approvals The approval listing.
   * @param engine The message methods that involve a provider.
   * @param drafts The draft methods; without them the draft methods are unknown.
   * @param dataFolder Where TeamRun keeps its data; without it `DataFolderRead` is unknown.
   * @param tasks The background task methods; without them `BackgroundTaskList` and `BackgroundTaskStop` are unknown.
   * @param planUsage The kept plan use; without it `PlanUsageList` is unknown.
   * @param readingPositions The reading position methods; without them `ReadingPositionList` and `ReadingPositionSave` are unknown.
   * @param windows The open windows; without them `WindowFocused`, `WindowClosed` and `PanelAnswered` are unknown.
   * @param sharedServers The shared MCP server methods; without them the `SharedMcp` methods are unknown.
   * @param acpAgents The added ACP agents' methods; without them the `AcpAgent` and `AcpLocalCommand` methods are unknown.
   * @param organization The organization's methods; without them `OrganizationList` and the `Department` methods are unknown.
   * @param log Where a failed cleanup step after a chat's deletion is written; the deletion still succeeds.
   * @param instructions The Settings › Instructions methods; without them the `Instruction` methods are unknown.
   * @param personFlags The flags for the person; without them the `PersonFlag` methods are unknown.
   * @param branchPushes The pushed branches; without them `PushedRepositoryList` and `PullRequestsMatch` are unknown.
   * @param scratch The chats' scratch folders for the person; without them the `ChatScratch` methods are unknown.
   * @param scratchRules The cleanup rules for those folders; without them the `ScratchRules` methods are unknown.
   */
  public constructor(
    kinds: IProviderKindsService,
    providers: IProvidersService,
    projects: IProjectsService,
    chats: IChatsService,
    messages: IMessagesService,
    approvals: IApprovalsService,
    engine: IChatEngine,
    teammates: ITeammatesService,
    events?: IEventSink | null,
    drafts?: IDraftsService | null,
    dataFolder?: DataFolder | null,
    tasks?: IBackgroundTasksService | null,
    planUsage?: IPlanUsageService | null,
    readingPositions?: IReadingPositionsService | null,
    windows?: IWindowsService | null,
    sharedServers?: ISharedMcpServersService | null,
    computerUseGrants?: IComputerUseGrantsService | null,
    acpAgents?: IAcpAgentsService | null,
    organization?: IOrganizationService | null,
    log?: ILog | null,
    apiKeys?: IApiKeysService | null,
    instructions?: IInstructionsService | null,
    personFlags?: IPersonFlagsService | null,
    branchPushes?: IBranchPushesService | null,
    scratch?: IChatScratchService | null,
    scratchRules?: IScratchRulesService | null);

  /**
   * Answers one request; never throws.
   * @param request The request.
   * @param signal Aborts when the request's caller is gone; a running sign-in stops.
   * @returns The response with the request's id.
   */
  public dispatch(request: Request, signal?: AbortSignal): Promise<Response>;

  /**
   * Describes a failure as the response info a failed request carries: a `ServiceException` keeps its own info, a
   * `JsonException` becomes `InvalidParams` naming the field's path, an `ArgumentException` becomes `InvalidParams`
   * naming the parameter when it has one, and anything else becomes `Internal` with its message.
   * @param error The caught failure.
   * @returns The info for `Response.failure`.
   */
  public static describe(error: unknown): ServiceResponseInfo;
}

/**
 * Reads an image file inside a project folder, for a reply's written images.
 */
export declare class ProjectImageReader {
  /**
   * Reads an image file whose real path, after symbolic links and junctions, lies inside the project folder's real path.
   * The file is opened without blocking, read whole, and judged by its content; a file that changes while it is read is refused.
   * @param rootPath The project folder.
   * @param path The file's absolute path.
   * @returns The file's name, media type, size and base64 bytes.
   * @throws ServiceException `ErrorCode.NotFound` for a relative path, a path or link that leads outside the folder, a file that is gone,
   * changed or not a regular file, or one that is not a PNG, JPEG, GIF or WebP image; `ErrorCode.TooLarge` above `maximumAttachmentReadBytes`;
   * any error a file call raises that is not the file system's, as it is.
   */
  public static read(rootPath: string, path: string): AttachmentContent;
  /**
   * Reads an image file as `read` does, and readies a PNG, JPEG, GIF or WebP image for a share with a window's page.
   * @param rootPath The folder the file must lie inside.
   * @param path The file's absolute path.
   * @param copies Where a copy of the checked bytes is kept and shared, or `null` to share the file itself, for a file already in the data folder.
   * @returns The file's name, media type and size, and the path to share: the copy's, or the file's real path.
   * @throws ServiceException as `read` does, `ErrorCode.NotFound` for an SVG image, and what `SharedImages.keep` throws.
   */
  public static share(rootPath: string, path: string, copies: SharedImages | null): MessageAttachment;
}

/**
 * Keeps the copies of written images that `ProjectImageReader.share` shares with a window's page, in one folder of the data folder.
 * Each copy is named by the SHA-256 of its bytes and its kind's extension, so two different images never share a name, and an image shared
 * again reuses its copy. A copy is in use until a share's lifetime after it was written or last shared, and is never removed while in use.
 */
export declare class SharedImages {
  /**
   * Creates the store; nothing is written until a copy is kept.
   * @param directory The folder that holds the copies.
   * @param limit The most bytes the copies take together, `sharedImagesByteLimit` by default.
   * @param lifetime How long a copy stays in use after it was written or last shared, `fileShareLifetime` by default.
   * @param now The clock, in milliseconds since the epoch.
   * @param log Where a copy the system won't remove yet is logged; nowhere by default.
   */
  public constructor(directory: string, limit?: number, lifetime?: number, now?: () => number, log?: ILog | null);
  /**
   * Keeps a copy of an image's checked bytes, written whole and flushed to disk before it takes its name, so a crash can't leave a named
   * copy short of bytes, and marks it in use for a share's lifetime.
   * When the copies would pass the limit, the ones no longer in use go first, the longest unused first; a copy the system won't remove yet
   * is logged and stays, as `clean` leaves it.
   * @param bytes The image's bytes.
   * @param mediaType `image/png`, `image/jpeg`, `image/gif` or `image/webp`.
   * @returns The copy's path.
   * @throws ServiceException `ErrorCode.NotFound` for another media type; `ErrorCode.TooLarge` when the copies in use leave no room for it.
   * @throws Any error a removal made to make room raises that is not the file system's, before the new copy is written.
   */
  public keep(bytes: Buffer, mediaType: string): string;
  /**
   * Removes every copy, and any partly written one, that is no longer in use, such as when the engine starts; a copy the system won't
   * remove yet stays for a later clean.
   * @throws Any error a removal raises that is not the file system's.
   */
  public clean(): void;
}

/**
 * Opens an image for Protocol's `ImageHeaderReader`, which reads its size and density from its header without decoding it.
 */
export declare class ImageSizeReader {
  /**
   * Reads the header from an image's bytes, whatever their media type says.
   * @param data The image's bytes.
   * @returns The header, or `null` when `ImageHeaderReader` reads none.
   */
  public static readBuffer(data: Buffer): ImageHeader | null;
  /**
   * Names an image's kind from its bytes, whatever its file name says.
   * @param data The image's bytes.
   * @returns `image/png`, `image/gif`, `image/webp` or `image/jpeg` when that format's header reads; `image/svg+xml` when
   * the first 64 KiB, after any byte order mark, XML declaration, comments and doctype, open an `svg` root element; otherwise `null`.
   */
  public static mediaTypeOf(data: Buffer): string | null;
  /**
   * Reads the header from an image file, reading only the header's segments, in 64 KiB chunks, not the pixels.
   * The file is opened without blocking, and anything but a regular file, such as a named pipe, gives no header.
   * @param path The image file.
   * @returns The header, or `null` when `ImageHeaderReader` reads none.
   * @throws Error when the file can't be opened or read.
   */
  public static readFile(path: string): ImageHeader | null;
}

/**
 * Persists bounded composer attachments beneath the runtime data directory.
 * Files remain available after rewind and history deletion, like generated image assets.
 */
export declare class AttachmentStore {
  /**
   * Selects the storage owner; performs no filesystem writes.
   * @param dataDirectory Runtime data directory.
   */
  public constructor(dataDirectory: string);

  /**
   * Saves one input in transient storage, enforcing the image/file byte limit.
   * An image's record holds its pixel size, read from its header, as every write of this store does.
   * An input by grant is refused with `InvalidParams` here, as by `save` and `saveDraft`: only the runtime part redeems a grant,
   * and it prepares the file with `prepareOpenedAsync`.
   */
  public prepare(input: AttachmentInput): MessageAttachment;

  /**
   * Copies a file the person chose, which the runtime part redeemed by its grant, from its open handle into transient storage,
   * so its bytes never travel in a protocol message.
   * The file must be a regular file within the image/file byte limit; it is copied in 1 MiB chunks into a new store file,
   * and a file whose size or modification time changes while it is copied is refused.
   * A refused or failed copy leaves no file in the store. An image's record holds its pixel size, read from the copy's header.
   * @param input The granted input, whose name and media type the record keeps.
   * @param source The granted file, open; the caller closes it.
   * @returns The prepared attachment's metadata.
   * @throws ServiceException `InvalidParams` when the file can't be read or isn't a regular file, is over its limit,
   * or changed while it was copied, or when the transient directory is reached through a link the store refuses.
   * @throws Error on a failure writing the store's copy.
   */
  public prepareOpenedAsync(input: AttachmentInput, source: IOpenedFile): Promise<MessageAttachment>;

  /**
   * Deletes a direct transient entry; rejects paths outside the transient directory.
   * A transient directory reached through a link the store refuses is left alone.
   */
  public discardPrepared(attachment: MessageAttachment): void;

  /**
   * Copies attachments into uniquely named files, rolling back partial writes on failure.
   * An image's record holds its pixel size, which `ImageSizeReader` reads from the header, or none when the header can't be read.
   * @param inputs New base64 uploads or saved references from this store; at most 10.
   * @returns Saved metadata, with no retained byte buffers.
   * @throws ServiceException for malformed bytes, outside references, a reference or folder reached through a link the store refuses,
   * or limits above ten files / 100 MiB per file / 10 MiB per image.
   * @throws Error on filesystem failure.
   */
  public save(inputs: readonly AttachmentInput[]): readonly MessageAttachment[];

  /**
   * Removes copies whose containing message failed to persist.
   * @param attachments Only metadata returned by this store's current save operation.
   * @throws Error on filesystem failure.
   */
  public discard(attachments: readonly MessageAttachment[]): void;

  /**
   * Removes a file or folder of the store by its name, as `AttachmentNames` gives it, and the draft or waiting message's folder a removed file
   * leaves empty. One that is gone already counts as removed.
   * @param name The name, its parts separated by `Resources.attachmentNameSeparator`.
   * @throws {OutsideDataFolderException} When a part isn't a plain name, a link stands on the way below `attachments`, or
   * `attachments` is a link to a share or a device; it is left alone.
   * @throws Error on filesystem failure.
   */
  public remove(name: string): void;

  /**
   * Reads a saved attachment's bytes, after checking that its file is still the one saved.
   * The file must resolve inside the store before and after the read, be a regular file of the recorded size on the open handle,
   * and give exactly that many bytes.
   * @param attachment Metadata of a file in this store.
   * @returns The file's bytes.
   * The file is opened without blocking, so a named pipe is refused rather than waited on.
   * @throws ServiceException `ErrorCode.TooLarge` when the recorded size is above `maximumAttachmentReadBytes`, or the name and media type
   * would take the base64 answer past one 16 MiB protocol frame, checked before the file is opened;
   * `ErrorCode.NotFound` when the path is relative, gone, outside the store, reached through a link the store refuses, not a regular file, or of another size,
   * including when it goes or changes between the checks.
   * @throws Error on filesystem failure.
   */
  public load(attachment: MessageAttachment): Buffer;
  /**
   * Finds a saved attachment's file without reading it, after the checks `load` makes before it opens the file.
   * @param attachment Metadata of a file in this store.
   * @returns The attachment with its path resolved to the file's real path, inside the store.
   * @throws ServiceException `ErrorCode.NotFound` when the path is relative, gone, outside the store, reached through a link the store refuses,
   * not a regular file, or of another size.
   * @throws Error on filesystem failure.
   */
  public locateSaved(attachment: MessageAttachment): MessageAttachment;

  /**
   * Saves a draft's files in the conversation's draft folder: a file already there is kept, any other input is copied in.
   * An image's record holds its pixel size, read again from a kept file's header.
   * @param chatId An existing conversation's id.
   * @param inputs New base64 uploads or saved references from this store; at most 10.
   * @returns The draft's files, in input order; the files written are removed again when one input fails.
   * @throws ServiceException `NotFound` for a reference whose file is gone, or as `save` does for the rest.
   * @throws Error on filesystem failure.
   */
  public saveDraft(chatId: string, inputs: readonly AttachmentInput[]): readonly MessageAttachment[];

  /**
   * Saves a waiting message's files in its own folder under its chat's: a file already there is kept, any other input is copied in,
   * so the message keeps them until it goes, also across a restart.
   * @param chatId An existing chat's id.
   * @param waitingId The waiting message's id.
   * @param inputs New base64 uploads or saved references from this store, such as prepared files; at most 10.
   * @returns The message's files, in input order; the files written are removed again when one input fails.
   * @throws ServiceException `InvalidParams` for an id that isn't a plain folder name, or as `saveDraft` does for the rest.
   * @throws Error on filesystem failure.
   */
  public saveWaiting(chatId: string, waitingId: string, inputs: readonly AttachmentInput[]): readonly MessageAttachment[];

  /**
   * Tells whether an attachment's file is still there; one reached through a link the store refuses counts as gone.
   */
  public exists(attachment: MessageAttachment): boolean;

  /**
   * Adds durable file references to a provider prompt or reconstructed transcript.
   * @param text User text, possibly empty.
   * @param attachments Saved file metadata.
   * @returns Original text for no attachments; otherwise text followed by JSON-encoded name/path records.
   */
  public static formatPrompt(text: string, attachments: readonly MessageAttachment[]): string;
}

/**
 * Catalog operations for named participants.
 */
/** The organization under the person: departments, their leaders and their members. */
export interface IOrganizationService {
  /**
   * Returns every organization, each with every department and every placed teammate's place, by their order, then by when they were created.
   * @param transaction The transaction to read in, or none.
   */
  listAsync(transaction?: SqlTransaction): Promise<readonly Organization[]>;

  /**
   * Returns one organization with its tree, or null when none has the id.
   * @param transaction The transaction to read in, or none.
   */
  findAsync(organizationId: string, transaction?: SqlTransaction): Promise<Organization | null>;

  /** Creates an organization with no departments and no placed teammates, last in the list, and records it in the change feed. */
  createOrganizationAsync(params: OrganizationCreateParams): Promise<Organization>;

  /**
   * Renames an organization and sets its default folder, and records it in the change feed.
   * @throws ServiceException `NotFound` for an unknown organization.
   */
  updateOrganizationAsync(params: OrganizationUpdateParams): Promise<Organization>;

  /**
   * Moves an organization to another place in the list, an order past the last placing it last, and renumbers the others from 0,
   * in one transaction, recording each one whose place changed in the change feed.
   * @returns The ids of the organizations whose place changed; none when it was already there.
   * @throws ServiceException `NotFound` for an unknown organization.
   */
  moveOrganizationAsync(params: OrganizationMoveParams): Promise<readonly string[]>;

  /**
   * Deletes an organization with its departments, placements and layout, in one transaction; its teammates and their chats stay.
   * The last one too, which leaves none.
   * @throws ServiceException `NotFound` for an unknown organization.
   */
  deleteOrganizationAsync(params: OrganizationIdParams): Promise<void>;

  /**
   * Creates a department last among the departments under its parent and records it in the change feed; a leader given is placed
   * in it first, from wherever it was, as `placeAsync` places, and leads it, all in one transaction.
   * @throws ServiceException `NotFound` for a parent department or leader that doesn't exist or a parent teammate with no place,
   * `InvalidParams` when the department would sit under its leader.
   */
  createAsync(params: DepartmentCreateParams): Promise<Department>;

  /**
   * Renames a department or sets or clears its leader, and records it in the change feed; a leader who isn't a member is placed in
   * it first, last among its teammates.
   * @throws ServiceException `NotFound` for an unknown department or leader, `InvalidParams` when the department sits under the leader.
   */
  updateAsync(params: DepartmentUpdateParams): Promise<Department>;

  /**
   * Moves a department under another parent or to another place among its siblings, numbering the siblings it left and joined
   * from 0 again, and records each change in the change feed; a place past the last puts it last.
   * @throws ServiceException `NotFound` for an unknown department or parent, `InvalidParams` when the parent is the department or under it.
   */
  moveAsync(params: DepartmentMoveParams): Promise<Department>;

  /**
   * Deletes a department in one transaction: its departments take its place under its parent, and its teammates move to its parent
   * after the teammates already there; its leadership goes with it.
   * @throws ServiceException `NotFound` for an unknown department.
   */
  deleteAsync(params: DepartmentIdParams): Promise<void>;

  /**
   * Puts a teammate in a department, last among its teammates, or with no department last among the teammates directly under the
   * person, as `placeAsync` does; a teammate already there stays where it is.
   * @throws ServiceException `NotFound` for an unknown teammate or department.
   */
  setMemberAsync(params: DepartmentMemberSetParams): Promise<void>;

  /**
   * Adds a node type to an organization, last among its types, and records the organization's change in the change feed.
   * @throws ServiceException `NotFound` for an unknown organization, and `Conflict` when another of its types has the name, ignoring case.
   */
  createNodeTypeAsync(params: NodeTypeCreateParams): Promise<NodeType>;

  /**
   * Renames a node type or sets or clears its icon or color, and records the organization's change in the change feed.
   * @throws ServiceException `NotFound` for an unknown organization or type, and `Conflict` when another of its types has the name.
   */
  updateNodeTypeAsync(params: NodeTypeUpdateParams): Promise<NodeType>;

  /**
   * Deletes a node type, and records the organization's change in the change feed.
   * @throws ServiceException `NotFound` for an unknown organization or type, and `Conflict`, saying how many departments have it, with their ids, when any does.
   */
  deleteNodeTypeAsync(params: NodeTypeIdParams): Promise<void>;

  /**
   * Places a teammate under a parent at an order among the teammates there, numbering the siblings it left and joined from 0 again,
   * or takes it out of the organization, and records each change in the change feed. A teammate that no longer sits directly in a
   * department it leads stops leading it; what sits under a teammate taken out moves to its parent.
   * @throws ServiceException `NotFound` for an unknown teammate, parent department or unplaced parent teammate, `InvalidParams`
   * when the parent is the teammate or under it.
   */
  placeAsync(params: TeammatePlaceParams): Promise<void>;

  /**
   * Reads an organization's Organization view layout, or `null` when none is kept.
   * @param transaction The transaction to read in, or none.
   * @throws ServiceException `NotFound` for an unknown organization.
   */
  readLayoutAsync(params: OrganizationIdParams, transaction?: SqlTransaction): Promise<JsonObject | null>;

  /**
   * Keeps an organization's Organization view layout in the preferences, replacing the one kept, and records it in the change feed.
   * @returns The layout kept.
   */
  saveLayoutAsync(params: OrganizationLayoutSaveParams): Promise<JsonObject>;

  /**
   * Takes a teammate being deleted out of every organization and clears its leadership, in the deleting transaction.
   * @param teammateId The teammate's id.
   * @param transaction The deleting transaction.
   * @returns The ids of the organizations it was placed in.
   */
  removeTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<readonly string[]>;
}

/** Keeps the organization in the `departments` and `teammatePlacements` tables, recording each change in the change feed. */
export declare class OrganizationService implements IOrganizationService {
  /** Creates the service over the database. */
  public constructor(context: DatabaseContext);

  /** See {@link IOrganizationService.listAsync}. */
  public listAsync(transaction?: SqlTransaction): Promise<readonly Organization[]>;

  /** See {@link IOrganizationService.findAsync}. */
  public findAsync(organizationId: string, transaction?: SqlTransaction): Promise<Organization | null>;

  /** See {@link IOrganizationService.createOrganizationAsync}. */
  public createOrganizationAsync(params: OrganizationCreateParams): Promise<Organization>;

  /** See {@link IOrganizationService.updateOrganizationAsync}. */
  public updateOrganizationAsync(params: OrganizationUpdateParams): Promise<Organization>;

  /** See {@link IOrganizationService.moveOrganizationAsync}. */
  public moveOrganizationAsync(params: OrganizationMoveParams): Promise<readonly string[]>;

  /** See {@link IOrganizationService.deleteOrganizationAsync}. */
  public deleteOrganizationAsync(params: OrganizationIdParams): Promise<void>;

  /** See {@link IOrganizationService.createAsync}. */
  public createAsync(params: DepartmentCreateParams): Promise<Department>;

  /** See {@link IOrganizationService.updateAsync}. */
  public updateAsync(params: DepartmentUpdateParams): Promise<Department>;

  /**
   * Moves a department under another parent or to another place among its siblings, numbering the siblings it left and joined
   * from 0 again, and records each change in the change feed; a place past the last puts it last.
   * @throws ServiceException `NotFound` for an unknown department or parent, `InvalidParams` when the parent is the department or under it.
   */
  public moveAsync(params: DepartmentMoveParams): Promise<Department>;

  /** See {@link IOrganizationService.deleteAsync}. */
  public deleteAsync(params: DepartmentIdParams): Promise<void>;

  /** See {@link IOrganizationService.setMemberAsync}. */
  public setMemberAsync(params: DepartmentMemberSetParams): Promise<void>;

  /** See {@link IOrganizationService.createNodeTypeAsync}. */
  public createNodeTypeAsync(params: NodeTypeCreateParams): Promise<NodeType>;

  /** See {@link IOrganizationService.updateNodeTypeAsync}. */
  public updateNodeTypeAsync(params: NodeTypeUpdateParams): Promise<NodeType>;

  /** See {@link IOrganizationService.deleteNodeTypeAsync}. */
  public deleteNodeTypeAsync(params: NodeTypeIdParams): Promise<void>;

  /** See {@link IOrganizationService.placeAsync}. */
  public placeAsync(params: TeammatePlaceParams): Promise<void>;

  /**
   * Reads an organization's Organization view layout, or `null` when none is kept.
   * @param transaction The transaction to read in, or none.
   * @throws ServiceException `NotFound` for an unknown organization.
   */
  public readLayoutAsync(params: OrganizationIdParams, transaction?: SqlTransaction): Promise<JsonObject | null>;

  /**
   * Keeps an organization's Organization view layout in the preferences, replacing the one kept, and records it in the change feed.
   * @returns The layout kept.
   */
  public saveLayoutAsync(params: OrganizationLayoutSaveParams): Promise<JsonObject>;

  /** See {@link IOrganizationService.removeTeammateAsync}. */
  public removeTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<readonly string[]>;
}

export interface ITeammatesService {
  /**
   * Lists participants by name, in `NameOrder`; ties keep creation order.
   */
  listAsync(transaction?: SqlTransaction): Promise<readonly Teammate[]>;

  /**
   * Returns a participant or null.
   */
  findAsync(teammateId: string, transaction?: SqlTransaction): Promise<Teammate | null>;

  /**
   * Creates a unique participant bound to an existing provider.
   */
  createAsync(params: TeammateCreateParams): Promise<Teammate>;

  /**
   * Updates settings in one transaction, changing only the fields `params` names and keeping the stored value of each other one, so two
   * writers that change different fields both keep their change, and of two that change the same field the later one wins.
   * An update whose `expectedProviderId` is no longer the teammate's provider is refused with `Conflict`, so a model, effort, speed or mode
   * chosen under one provider never lands on another.
   * With `checked`, the teammate as its context window was checked, an update is refused with `Conflict` when its provider, model or
   * context window has changed since, so a size checked for one model never lands on another.
   * A provider change requires idle memberships and resets their sessions.
   * A rename retitles the teammate's Organization chats to `Organization · <name>`, in the same transaction, except one whose title the
   * person chose.
   */
  updateAsync(params: TeammateUpdateParams, checked?: Teammate | null): Promise<Teammate>;

  /**
   * Saves each choice of a provider's model made under a name that can move, one of a listed model's `movingIds`, as that model's exact
   * id: a teammate's own model and its take-over list, a chat's own model for a teammate and for the default teammate, the default
   * teammate and the message box's last choice. A take-over entry that then repeats an earlier one is left out.
   * @param providerId The provider whose catalog this is.
   * @param list The provider's catalog.
   * @returns Whether it changed a choice.
   */
  keepExactModelsAsync(providerId: string, list: ProviderModelList): Promise<boolean>;

  /**
   * Clears the speed of each teammate of a provider, and of the default teammate on it, unless the provider's catalog lists the model with that
   * speed, and their permission mode unless the catalog lists that mode; a catalog that names no modes clears none. A teammate's context window
   * is cleared too unless the catalog's model offers it. A teammate whose model the catalog no longer lists keeps its speed and context
   * window, since the catalog says nothing of them.
   * @param providerId The provider whose catalog this is.
   * @param list The provider's catalog.
   * @returns The teammates changed; a cleared default teammate is saved through the preference's own change.
   */
  clearUnlistedAsync(providerId: string, list: ProviderModelList): Promise<readonly Teammate[]>;

  /**
   * Deletes memberships while retaining historical messages and mentions, and answers whether the teammate left a department.
   */
  deleteAsync(params: TeammateIdParams): Promise<readonly string[]>;

  /**
   * Reads the default teammate set in Settings, or `null` when none is set.
   */
  readDefaultAsync(transaction?: SqlTransaction): Promise<DefaultTeammate | null>;

  /**
   * Sets or clears the default teammate a new chat starts from; a chosen provider must exist and belong to the chosen provider.
   * @returns The default teammate set, or `null` when cleared.
   */
  setDefaultAsync(params: DefaultTeammateSetParams, transaction?: SqlTransaction): Promise<DefaultTeammate | null>;

  /**
   * Gives a default teammate whose settings name no provider the provider `providerOf` finds for its kind; with none it stays as it is.
   * @param providerOf Finds a kind's provider id, or `null`, reading through the transaction it is given.
   * @returns The default teammate it set, or `null` when it moved none.
   */
  moveProviderlessDefaultAsync(providerOf: (kind: string, transaction: SqlTransaction) => Promise<string | null>): Promise<DefaultTeammate | null>;

  /**
   * Reads the composer's default choice, the settings last sent that a new chat uses until a default teammate is set.
   * @returns The choice's JSON object, or `null` when none is kept.
   */
  readComposerDefaultAsync(transaction?: SqlTransaction): Promise<JsonObject | null>;

  /**
   * Keeps the composer's default choice as it is, replacing the one kept, unless `onlyIfNone` finds one kept.
   * @param params The choice.
   * @returns The choice kept.
   */
  saveComposerDefaultAsync(params: ComposerDefaultSaveParams): Promise<JsonObject>;
}

/**
 * Persists participants and applies provider and name constraints.
 */
export declare class TeammatesService implements ITeammatesService {
  /**
   * Creates the service with its database, provider and membership owners, and the organization a deleted teammate leaves.
   */
  public constructor(context: DatabaseContext, providers: IProvidersService, chats: IChatsService, organization: IOrganizationService);

  /**
   * Lists participants by name, in `NameOrder`; ties keep creation order.
   */
  public listAsync(transaction?: SqlTransaction): Promise<readonly Teammate[]>;

  /**
   * Returns a participant or null.
   */
  public findAsync(teammateId: string, transaction?: SqlTransaction): Promise<Teammate | null>;

  /**
   * Creates a unique participant bound to an existing provider.
   */
  public createAsync(params: TeammateCreateParams): Promise<Teammate>;

  /**
   * Updates settings; a provider change requires idle memberships and resets their sessions, and a rename retitles the teammate's
   * Organization chats whose title the person didn't choose.
   */
  public updateAsync(params: TeammateUpdateParams, checked?: Teammate | null): Promise<Teammate>;

  /**
   * @inheritdoc
   */
  public keepExactModelsAsync(providerId: string, list: ProviderModelList): Promise<boolean>;

  /**
   * @inheritdoc
   */
  public clearUnlistedAsync(providerId: string, list: ProviderModelList): Promise<readonly Teammate[]>;

  /**
   * Deletes memberships while retaining historical messages and mentions; the teammate leaves its department, and a department
   * it led has no leader, in the same transaction; it answers whether the teammate left a department.
   */
  public deleteAsync(params: TeammateIdParams): Promise<readonly string[]>;

  /**
   * Reads the default teammate from the `preferences` table, or `null` when none is set.
   */
  public readDefaultAsync(transaction?: SqlTransaction): Promise<DefaultTeammate | null>;

  /**
   * Stores or removes the default teammate in the `preferences` table and records the change.
   * @throws ServiceException `NotFound` when the provider doesn't exist, or `InvalidParams` when it belongs to another kind.
   */
  public setDefaultAsync(params: DefaultTeammateSetParams, transaction?: SqlTransaction): Promise<DefaultTeammate | null>;

  /**
   * @inheritdoc
   */
  public moveProviderlessDefaultAsync(providerOf: (kind: string, transaction: SqlTransaction) => Promise<string | null>): Promise<DefaultTeammate | null>;

  /**
   * Reads the composer's default choice from the `preferences` table.
   * @returns The choice's JSON object, or `null` when none is kept.
   */
  public readComposerDefaultAsync(transaction?: SqlTransaction): Promise<JsonObject | null>;

  /**
   * Keeps the composer's default choice as it is in the `preferences` table, replacing the one kept unless `onlyIfNone`
   * finds one, and records it in the change feed.
   * @param params The choice.
   * @returns The choice kept.
   */
  public saveComposerDefaultAsync(params: ComposerDefaultSaveParams): Promise<JsonObject>;
}

/**
 * Where each conversation's history was left, which the window part stores and reads back after a restart. A conversation
 * deleted with `ChatsService.deleteAsync` loses its row with it.
 */
export interface IReadingPositionsService {
  /**
   * Returns every stored position, by conversation id.
   */
  listAsync(): Promise<readonly ChatPosition[]>;

  /**
   * Stores the positions, clears the cleared conversations' and clears each dropped position while it is still the one
   * stored, in one transaction, skipping a position whose conversation no longer exists.
   */
  saveAsync(params: ReadingPositionSaveParams): Promise<void>;
}

/**
 * Persists reading positions in the module database, one row per conversation.
 */
export declare class ReadingPositionsService implements IReadingPositionsService {
  /**
   * Creates the service over its database.
   */
  public constructor(context: DatabaseContext);

  /**
   * Returns every stored position, by conversation id.
   */
  public listAsync(): Promise<readonly ChatPosition[]>;

  /**
   * Stores the positions, clears the cleared conversations' and clears each dropped position while it is still the one
   * stored, in one transaction, skipping a position whose conversation no longer exists.
   */
  public saveAsync(params: ReadingPositionSaveParams): Promise<void>;
}

/**
 * A conversation's saved composer draft: text and attachments, whose files stay in the attachments directory.
 */
export interface IDraftsService {
  /**
   * Saves the draft with the next revision; the conversation must exist. A write that names its window is recorded as that window's last one.
   * @throws ServiceException `NotFound` for an unknown conversation or a reference whose file is gone; `Conflict` when the draft has another
   * revision than the one the save is based on.
   */
  saveAsync(params: DraftSaveParams): Promise<Draft>;

  /**
   * Returns the draft or null; a file that is gone is left out and named in `missing`.
   */
  readAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<Draft | null>;

  /**
   * Returns the draft, its revision and the asking window's last applied write, all from one transaction. When the window names an unanswered
   * write that isn't that last one, the transaction raises the revision too, so the write is refused if it arrives later.
   */
  readStateAsync(params: DraftReadParams): Promise<DraftState>;

  /**
   * Discards the draft and its files with the next revision, and records the write as its window's last one, as a save does.
   * @throws ServiceException `Conflict` when the draft has another revision than the one the discard is based on, and the draft stays.
   */
  discardAsync(params: DraftDiscardParams): Promise<DraftState>;

  /**
   * Deletes a conversation's draft row and its windows' last writes in the caller's transaction, or on the connection when none is given.
   */
  forgetAsync(chatId: string, transaction?: SqlTransaction): Promise<void>;

  /**
   * Removes a deleted conversation's draft files and its waiting messages' files, after its rows are gone.
   */
  removeChatFilesAsync(chatId: string): Promise<void>;

  /**
   * Removes the sent files of a deleted conversation's messages, or of the messages a rewind removed, after their rows are gone.
   */
  removeSentFilesAsync(chatId: string, paths: readonly string[]): Promise<void>;
}

/**
 * Persists drafts in the module database and their files through an `AttachmentStore`.
 */
export declare class DraftsService implements IDraftsService {
  /**
   * Creates the service over its database, the store that holds the files, and the log for the failures it recovers from.
   */
  public constructor(context: DatabaseContext, attachments: AttachmentStore, log: ILog);

  /**
   * Writes the files first, then the row and the window's last write, in one transaction with the read of the revision; a failed write leaves
   * the earlier draft and the earlier last write as they were.
   */
  public saveAsync(params: DraftSaveParams): Promise<Draft>;

  /**
   * Returns the draft or null; a file that is gone is left out and named in `missing`.
   */
  public readAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<Draft | null>;

  /**
   * Returns the draft, its revision and the asking window's last applied write, all from one transaction. When the window names an unanswered
   * write that isn't that last one, the transaction raises the revision too, so the write is refused if it arrives later.
   */
  public readStateAsync(params: DraftReadParams): Promise<DraftState>;

  /**
   * Discards the draft and its files with the next revision, and records the write as its window's last one, as a save does.
   */
  public discardAsync(params: DraftDiscardParams): Promise<DraftState>;

  /**
   * Deletes a conversation's draft row and its windows' last writes in the caller's transaction, or on the connection when none is given.
   */
  public forgetAsync(chatId: string, transaction?: SqlTransaction): Promise<void>;

  /**
   * Removes a deleted conversation's draft files and its waiting messages' files; what cannot go now is logged and stays owed, for `sweepAsync`.
   */
  public removeChatFilesAsync(chatId: string): Promise<void>;

  /**
   * Removes the sent files the paths name; what cannot go now is logged and stays owed, for `sweepAsync`.
   */
  public removeSentFilesAsync(chatId: string, paths: readonly string[]): Promise<void>;

  /**
   * Removes, at start-up, the files deletes wrote down in `owedRemovals` and couldn't remove, and no other: a file the database doesn't name
   * stays, since the database may be new or an older copy. A removal that fails writes a line to the log and stays owed.
   */
  public sweepAsync(): Promise<void>;

  /**
   * Deletes the last writes of windows Desktop has forgotten: those whose key isn't in the live set of keys it gives.
   */
  public sweepWritesAsync(windowKeys: ReadonlySet<string>): Promise<void>;
}

/**
 * Creates the `readingPositions` table: each conversation's reading position as JSON, keyed by its conversation, and its update time.
 */
/**
 * Creates the `sharedMcpServers` table: each shared MCP server's id, unique name, JSON and times.
 */
export declare class SharedMcpServersMigration extends SqlMigration {
  /**
   * Uses the fixed shared MCP servers migration id.
   */
  public constructor();

  /**
   * Creates the table and its unique name index.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * A shared MCP server a provider couldn't use, as its adapter reports it.
 */
export declare class SharedMcpFailure {
  /**
   * The provider's id.
   */
  public readonly providerId: string;
  /**
   * The provider's label, as the person named it.
   */
  public readonly providerLabel: string;
  /**
   * The server's name.
   */
  public readonly server: string;
  /**
   * Why the provider couldn't use it.
   */
  public readonly kind: SharedMcpFailureKind;
  /**
   * The provider's own reason, for a blocked server; `null` otherwise.
   */
  public readonly reason: string | null;
  /**
   * The provider's id, the server and the kind as one text, the same for equal failures.
   */
  public get key(): string;
  public constructor(providerId: string, providerLabel: string, server: string, kind: SharedMcpFailureKind, reason?: string | null);
}

/**
 * A helper of a reply, as {@link ReplyRun} checks its asks.
 */
export interface ITrackedSubAgent {
  /**
   * The helper's id.
   */
  readonly id: string;
  /**
   * The handed teammate's own planning, or `null` for a helper that plans with its reply.
   */
  readonly planner: HelperPlanner | null;
}

/**
 * Told when a reply's mode ceiling drops, so a running sub-agent can move down with it.
 */
export interface ICeilingWatcher {
  /**
   * Called once each time the ceiling drops.
   */
  onCeilingLowered(): void;
}

/**
 * The highest mode a turn's sub-agents may run in, on the hand-off ladder: read-only 0, asks before edits 1, edits unasked 2, unrestricted 3. It is fixed
 * from the settings the turn launched with, after any Sustain move. Turning Plan first on lowers it to planning, and only the turn's session
 * confirming it left plan mode, through `leavePlan`, lifts it.
 */
export declare class ModeCeiling {
  /**
   * Creates a ceiling.
   * @param work The level of the mode the turn works in.
   * @param workName The name of that mode.
   * @param planName The name of the provider's plan mode, or `null` when it has none, so Plan first never lowers the ceiling.
   * @param planning Whether the turn plans first, which holds the ceiling at read-only until its session leaves plan mode; `false` by default.
   * @param modes The modes the provider lists, which `leavePlan` reads the level of; none by default, so nothing lifts the ceiling.
   * @param planId The id of the provider's plan mode, which `leavePlan` never lifts to; `null` by default.
   */
  public constructor(work: number, workName: string, planName?: string | null, planning?: boolean, modes?: readonly ProviderMode[], planId?: string | null);

  /**
   * The ceiling's level now: read-only while the turn plans, else its work mode's.
   */
  public get level(): number;

  /**
   * Whether the turn plans now, which holds the ceiling at read-only until its plan is approved.
   */
  public get isPlanning(): boolean;

  /**
   * The name of the mode at the ceiling now.
   */
  public get name(): string;

  /**
   * The name of the mode the turn works in now: the plan mode while it plans, whether Plan was chosen directly or it plans first, then the mode it
   * left it for. It differs from `name` for a turn that left a plan mode chosen directly, whose ceiling stays read-only.
   */
  public get runningName(): string;

  /**
   * The ceiling of a turn launched with the settings. An omitted mode is the provider's default; a mode the provider doesn't list, or a kind
   * none of the adapters is, is read-only.
   * @param adapters The registered provider kinds.
   * @param requested The settings the turn launched with.
   */
  public static of(adapters: readonly IProviderAdapter[], requested: RequestedSettings): ModeCeiling;

  /**
   * A read-only ceiling, for a turn whose settings TeamRun can't read.
   */
  public static readOnly(): ModeCeiling;

  /**
   * The name a mode shows in sub-agent rows and refusals.
   * @param mode The mode, or `null` when the provider doesn't list it.
   * @param id The mode's id, or `null` when none was chosen.
   */
  public static nameOf(mode: ProviderMode | null, id: string | null): string;

  /**
   * Marks the moment a plan exit is granted, so a leave it starts lifts the ceiling only when Plan first isn't turned on again before the session
   * confirms it.
   * @returns The grant, which `leavePlan` takes.
   */
  public grantLeave(): number;

  /**
   * Lowers the ceiling to planning when Plan first is turned on during the turn, and tells each watcher; nothing when the provider has no plan mode or
   * the turn already plans. Either way, it cancels every leave granted before it, so one still pending never lifts the ceiling.
   */
  public planFirst(): void;

  /**
   * Lifts a planning ceiling to the level and name of the mode the turn's session confirmed it left plan mode for, which may differ from the mode
   * the turn launched in. Watchers aren't told, and sub-agents already stopped stay stopped; ones started after it run under the new level.
   * Nothing when the ceiling isn't planning, Plan first was turned on again since the grant, or the mode is the plan mode or one the provider
   * doesn't list, so the ceiling stays read-only. A turn whose plan mode was chosen directly isn't planning: only its `runningName` changes.
   * @param mode The id of the mode the session now works in.
   * @param grant The grant `grantLeave` gave when the plan exit was granted.
   */
  public leavePlan(mode: string, grant: number): void;

  /**
   * Notes the mode the turn's session says it left its plan mode for, which changes `runningName` alone and never the level. Nothing when the
   * turn already runs in another mode than the plan mode, Plan first was turned on again since the grant, or the mode is the plan mode or one the
   * provider doesn't list.
   * @param mode The id of the mode.
   * @param grant The grant `grantLeave` gave when the plan exit was granted.
   */
  public noteMode(mode: string, grant: number): void;

  /**
   * Tells the watcher each time the ceiling drops.
   * @param watcher The watcher.
   */
  public watch(watcher: ICeilingWatcher): void;

  /**
   * Stops telling the watcher.
   * @param watcher The watcher.
   */
  public unwatch(watcher: ICeilingWatcher): void;
}

/**
 * The shared MCP server failures each chat has noted since TeamRun started, so a chat notes each one once.
 */
export declare class ReportedSharedMcpFailures {
  /**
   * Records the failure for the chat.
   * @param chatId The chat.
   * @param failure The failure.
   * @returns `true` the first time the chat has the failure, `false` after.
   */
  public add(chatId: string, failure: SharedMcpFailure): boolean;

  /**
   * Drops what the chats have noted.
   * @param chatIds The chats, deleted.
   */
  public forget(chatIds: readonly string[]): void;
}

/**
 * Why a provider can't take a shared MCP server: the full sentence, and the same reason in a few words for the panel's folded line.
 */
export declare class SharedMcpRefusal {
  /**
   * Why, in a full sentence, as the panel shows it behind Show and a reply's note on a server left out says it.
   */
  public readonly reason: string;
  /**
   * The same reason in a few words, such as `sign-in not passed yet`, or `null` when it has none and the panel shows `reason` instead.
   */
  public readonly short: string | null;
  /**
   * Creates a validated immutable value.
   * @param short The reason in a few words; `null` by default.
   * @throws ArgumentException when `reason` or a given `short` are blank.
   */
  public constructor(reason: string, short?: string | null);
}

/**
 * The shared MCP servers a turn gets, and a note for each server its teammate gets that is left out of the session, with why.
 */
export declare class SharedMcpSelection {
  /**
   * No servers and no notes.
   */
  public static readonly none: SharedMcpSelection;
  /**
   * The servers the turn gets.
   */
  public readonly servers: readonly SharedMcpServerDefinition[];
  /**
   * The reply's notes on the servers left out.
   */
  public readonly notes: readonly string[];
  /**
   * The saved secrets' values of `servers`.
   */
  public readonly values: SharedMcpValues;
  public constructor(servers: readonly SharedMcpServerDefinition[], notes: readonly string[], values?: SharedMcpValues);
}

/**
 * The values of shared MCP servers' saved secrets for one turn, read from Noldova Desktop's secret store as the turn starts. They are kept in a
 * closure, so `JSON.stringify` and `util.inspect` of this object, or of a `TurnRequest` that holds it, show none of them.
 */
export declare class SharedMcpValues {
  /**
   * No values.
   */
  public static readonly none: SharedMcpValues;
  /**
   * Keeps a copy of the values.
   * @param values Each server's values, by the server's name and then the variable's.
   */
  public constructor(values: ReadonlyMap<string, ReadonlyMap<string, string>>);
  /**
   * A variable's saved value for a server, or `undefined` when the variable takes its value from the environment.
   */
  public valueOf(server: string, variable: string): string | undefined;
  /**
   * Tells whether a server's saved values changed, without telling them: a digest of them all, keyed with a random secret that this process alone
   * holds in memory. It differs once a value is added, replaced or removed, and means nothing in another process.
   * @returns The digest, or `null` when the server has no saved value.
   */
  public fingerprintOf(server: string): string | null;
}

/**
 * The part of Noldova Desktop's secret store that the shared MCP servers use, as a runtime part's `secrets` gives it: TeamRun saves no value
 * itself, since the window saves each one.
 */
export interface ISharedMcpSecrets {
  /**
   * Reads a saved value, or `null` when none is saved on this machine.
   * @throws Error with the store's reason when it can't read the value.
   */
  readAsync(name: string): Promise<string | null>;
  /**
   * Removes a saved value.
   * @throws Error with the store's reason when it can't remove it.
   */
  removeAsync(name: string): Promise<void>;
  /**
   * Says whether a value is saved on this machine.
   * @throws Error with the store's reason when it can't tell.
   */
  isSetAsync(name: string): Promise<boolean>;
}

/**
 * What a shared MCP server's sign-in gives a turn: the current access token, or why the server needs a sign-in again.
 */
export declare class SharedMcpAccess {
  /** The access token, empty when refused. */
  public readonly token: string;
  /** When the token expires, or `null` when the server didn't say. */
  public readonly expiresAt: string | null;
  /** Why the server needs a sign-in again, or `null` when the token can be used. */
  public readonly needsSignIn: string | null;
  private constructor();
  /** A token the turn can use until `expiresAt`. */
  public static granted(token: string, expiresAt: string | null): SharedMcpAccess;
  /** No token, with the reason the server needs a sign-in again. */
  public static refused(reason: string): SharedMcpAccess;
}

/**
 * Answers the token of an account a shared HTTP MCP server signs in with, such as the GitHub module's, which a turn passes as a bearer token;
 * the token is never logged, saved or shown.
 */
export interface ISharedMcpAccounts {
  /**
   * Reads the account's token for the repository checked out in the working directory, so a host with several accounts answers the one that reaches
   * it, or the first account's where the turn has no working directory; refused, with why, when the account isn't signed in or TeamRun can't reach
   * its sign-in. An account other than the first is used only when `consent` allows it; otherwise the first account's token is answered.
   * @param account The account the server signs in with.
   * @param workingDirectory The turn's folder, or `null` for none.
   * @param consent Asks the person, once for each chat, whether the chat may use an account other than the first, or `null` where no one can be asked.
   * @throws Error with the reason when the sign-in can't be read.
   */
  accessAsync(account: SharedMcpAccount, workingDirectory: string | null, consent: ISharedMcpAccountConsent | null): Promise<SharedMcpAccess>;
}

/**
 * Whether a chat may sign a shared MCP server in with an account other than the host's first, which the chat's turns would use for the
 * repository in their folder.
 */
export interface ISharedMcpAccountConsent {
  /**
   * Answers what the person answered for the account in this chat, asking them the first time.
   * @param login The account's login.
   * @param origin The repository the account reaches, as its host and path, which the question names.
   * @returns Whether the chat may use the account.
   */
  allowsAsync(login: string, origin: string): Promise<boolean>;
}

/**
 * A chat's consent to a GitHub account other than the first: it answers what the chat remembers for the account, and otherwise asks the person
 * on the turn's reply with Allow in this chat or Deny, naming the account and the repository, and remembers the person's answer in the chat.
 * Turns of one chat that need the same account at once share one question. A question the turn's end withdraws, or one that fails before
 * the person decides, is answered as refused and isn't remembered.
 */
export declare class ChatAccountConsent implements ISharedMcpAccountConsent {
  /**
   * Initializes the consent for one turn.
   * @param chatId The chat.
   * @param answers Reads the chat and saves the answer.
   * @param decider The turn's reply, which shows the question.
   * @param asks The questions in flight, shared by the engine's turns.
   * @param signal The turn's signal, which withdraws the question when it aborts.
   */
  public constructor(chatId: string, answers: IGitHubAccountAnswers, decider: IPermissionDecider, asks: GitHubAccountAsks, signal: AbortSignal);
  public allowsAsync(login: string, origin: string): Promise<boolean>;
}

/**
 * The GitHub account questions in flight, one per chat and login, so turns of a chat that need the same account at once ask once.
 */
export declare class GitHubAccountAsks {
  /**
   * Joins the question in flight for the chat and login, or starts it with `ask`. A turn leaves on its own stop with `false`, and a turn
   * whose question ended without a decision, its asker stopped or its approval unsaved, asks again with its own `ask`.
   * @param chatId The chat.
   * @param login The account.
   * @param signal The joining turn's stop.
   * @param ask Asks for the joining turn, when no question for the two is in flight: the answer, or `null` when it ended undecided.
   * @returns The question's answer, or `false` when the turn stopped or its own question ended undecided.
   */
  public joinAsync(chatId: string, login: string, signal: AbortSignal, ask: () => Promise<boolean | null>): Promise<boolean>;
}

/**
 * Signs in to a shared HTTP MCP server with OAuth and keeps its tokens in Noldova Desktop's secret store under a reference; tokens never leave it
 * but as the access token a turn passes as a bearer token.
 */
export interface ISharedMcpSignIn {
  /**
   * Starts a sign-in in the browser and returns the address to open, or `null` when a Sign out or a later start of the same reference ended it before it
   * had one; `finished` is called once, when the sign-in ends, fails or times out, and never for one that ended without an answer.
   * @param url The server's address, where discovery starts from its refusal.
   * @param reference Where the tokens are saved.
   */
  startAsync(url: string, reference: string, finished: (access: SharedMcpAccess) => void): Promise<string | null>;
  /**
   * Reads the access token, refreshed first when it expires soon; refused when there is none or the refresh fails.
   * @throws Error with the store's reason when it can't read the tokens.
   */
  accessAsync(url: string, reference: string): Promise<SharedMcpAccess>;
  /**
   * Removes the tokens saved under `reference`.
   * @throws Error with the store's reason when it can't remove them.
   */
  signOutAsync(reference: string): Promise<void>;
}

/**
 * The shared MCP servers and their switches: which provider and teammate gets which server.
 */
export interface ISharedMcpServersService {
  /**
   * Lists every server by name, each with the providers that can't take it and why, and each variable it names with where it takes its value
   * and whether one is there, from the environment read for this list and the secret store: a provider that takes it can't while a variable
   * it names, for its command, a header or its bearer token, isn't set or its saved secret isn't on this machine. Switches of a deleted
   * provider or teammate are left out.
   */
  listAsync(): Promise<readonly SharedMcpServerListing[]>;
  /**
   * Adds a server, off for every provider.
   * @throws ServiceException `Conflict` when the name is taken.
   */
  createAsync(definition: SharedMcpServerDefinition): Promise<SharedMcpServer>;
  /**
   * Changes a server's definition and keeps its switches and the saved secrets of the variables it still names; the others' values are
   * removed from the secret store, and so are its sign-in's tokens when it no longer signs in or its address changed.
   * @throws ServiceException `NotFound` for an unknown server, `Conflict` when the name is taken.
   */
  updateAsync(params: SharedMcpServerUpdateParams): Promise<SharedMcpServer>;
  /**
   * Removes a server, and its saved secrets' values and its sign-in's tokens from the secret store.
   * @throws ServiceException `NotFound` for an unknown server.
   */
  deleteAsync(params: SharedMcpServerIdParams): Promise<void>;
  /**
   * Turns a server on or off for a provider.
   * @throws ServiceException `NotFound` for an unknown server or provider.
   */
  setProviderAsync(params: SharedMcpProviderSetParams): Promise<SharedMcpServer>;
  /**
   * Sets a teammate's setting for a server; `AsProvider` removes its own.
   * @throws ServiceException `NotFound` for an unknown server or teammate.
   */
  setTeammateAsync(params: SharedMcpTeammateSetParams): Promise<SharedMcpServer>;
  /**
   * Sets where a server's variable takes its value: the saved secret the window saved under `reference`, or the environment for `null`. The
   * new reference is kept first, so a turn starting meanwhile still reads a value; then a replaced reference's value is removed from the secret
   * store, and a refusal there is logged by the variable's name only.
   * @throws ServiceException `NotFound` for an unknown server, `InvalidParams` for a variable the server doesn't name, `Conflict` for a reference
   * another variable already keeps.
   */
  setSecretAsync(params: SharedMcpSecretSetParams): Promise<SharedMcpServer>;
  /**
   * Starts a server's sign-in and returns the address the person opens; when it ends, the server keeps its sign-in's state, and the state is
   * published as changed. A sign-in that ends after the server was deleted, stopped signing in or changed its address is removed.
   * @throws ServiceException `NotFound` for an unknown server, `InvalidParams` for a server that doesn't sign in.
   */
  startSignInAsync(params: SharedMcpServerIdParams): Promise<SharedMcpSignInStarted>;
  /**
   * Drops a server's sign-in, then removes its tokens from the secret store, where a refusal is logged by the server's name only.
   * @throws ServiceException `NotFound` for an unknown server.
   */
  signOutOfAsync(params: SharedMcpServerIdParams): Promise<SharedMcpServer>;
  /**
   * Chooses the servers a turn gets, with their saved secrets' values: those that reach the teammate on the provider, left out with a note
   * when the provider can't take one, a variable it names isn't set in the environment read for that turn, or its saved secret isn't on this
   * machine or can't be read; none for a turn without a provider. A server that signs in passes its current access token as its bearer token,
   * under a variable TeamRun names, and is left out while it has no sign-in or its sign-in can't be read or refreshed.
   * @param provider The turn's provider, or `null`.
   * @param teammateId The turn's teammate, or `null` for the chat's default teammate, which follows its provider.
   * @param workingDirectory The turn's folder, which the provider is asked about with each server.
   * @param consent Asks the person whether the turn's chat may sign in with an account other than the first, or `null` where no one can be asked.
   */
  selectAsync(provider: Provider | null, teammateId: string | null, workingDirectory: string | null, consent: ISharedMcpAccountConsent | null)
    : Promise<SharedMcpSelection>;
}

/**
 * Keeps the shared MCP servers in the `sharedMcpServers` table, with no secret value: each names the variables of the runtime's environment that
 * hold its values, and the reference of each saved secret in Noldova Desktop's secret store. A change applies from a provider's next session; the
 * switches of a deleted provider or teammate are dropped at the server's next change.
 */
export declare class SharedMcpServersService implements ISharedMcpServersService {
  /**
   * @param readEnvironment Reads, for each `listAsync` and `selectAsync`, the environment where each variable must be set, such as the one the turn's
   * provider starts with. Its values are never read.
   * @param secrets The secret store, read only by `selectAsync`, for the servers a turn gets.
   * @param signIns The OAuth sign-ins of the servers that sign in.
   * @param accounts The account sign-ins of the servers that sign in with an account, read by `listAsync` to say whether each is signed in and by
   * `selectAsync` for the servers a turn gets.
   * @param events Takes the change of a sign-in that ends after `startSignInAsync` returned; `null` sends none.
   * @param log Takes a line when a saved secret no server names any more can't be removed; `null` by default.
   */
  public constructor(context: DatabaseContext, providers: IProvidersService, teammates: ITeammatesService, registry: ProviderKindRegistry,
    readEnvironment: () => Promise<Readonly<Record<string, string | undefined>>>, secrets: ISharedMcpSecrets, signIns: ISharedMcpSignIn,
    accounts: ISharedMcpAccounts, events: IEventSink | null, log?: ILog | null);
  public listAsync(): Promise<readonly SharedMcpServerListing[]>;
  public createAsync(definition: SharedMcpServerDefinition): Promise<SharedMcpServer>;
  public updateAsync(params: SharedMcpServerUpdateParams): Promise<SharedMcpServer>;
  public deleteAsync(params: SharedMcpServerIdParams): Promise<void>;
  public setProviderAsync(params: SharedMcpProviderSetParams): Promise<SharedMcpServer>;
  public setTeammateAsync(params: SharedMcpTeammateSetParams): Promise<SharedMcpServer>;
  public setSecretAsync(params: SharedMcpSecretSetParams): Promise<SharedMcpServer>;
  public startSignInAsync(params: SharedMcpServerIdParams): Promise<SharedMcpSignInStarted>;
  public signOutOfAsync(params: SharedMcpServerIdParams): Promise<SharedMcpServer>;
  public selectAsync(provider: Provider | null, teammateId: string | null, workingDirectory: string | null, consent: ISharedMcpAccountConsent | null)
    : Promise<SharedMcpSelection>;
}

/**
 * A computer-use grant the base's permission center remembers for a tool scope: `computer-use.controlApp`, whose subject is the app, or
 * `computer-use.controlScreen`, the screen.
 */
export declare class RememberedAppGrant {
  /** The remembered grant's id in the permission center. */
  public readonly id: string;
  /** The app's identity, the grant's subject; `null` for the screen. */
  public readonly app: string | null;
  /** The tool scope the grant was given for, `<chatId>/<teammateId or default>`. */
  public readonly scope: string;
  /** When the grant was given. */
  public readonly rememberedAt: Date;
  /**
   * @throws ArgumentException when `id` or `scope` is blank, or `app` is blank but not `null`.
   */
  public constructor(id: string, app: string | null, scope: string, rememberedAt: Date);
}

/**
 * The base's remembered computer-use grants of an app or the screen, which only the app's permissions module may read and revoke; the runtime implements it over
 * the permission center.
 */
export interface IRememberedAppGrants {
  /** Lists the remembered app grants. */
  list(): readonly RememberedAppGrant[];
  /**
   * Revokes a remembered grant.
   * @returns `false` when the center holds no grant with the id.
   */
  revoke(id: string): boolean;
}

/**
 * An installed app as computer use describes it: its name, and its icon as a base64 PNG 64 pixels a side.
 */
export declare class AppLook {
  /** The app's name. */
  public readonly name: string;
  /** The app's icon as a base64 PNG, or `null` when it couldn't be read. */
  public readonly icon: string | null;
  /**
   * @throws ArgumentException when `name` is blank, or `icon` is blank but not `null`.
   */
  public constructor(name: string, icon: string | null);
}

/**
 * Describes an app by its identity, a remembered grant's subject; the runtime implements it over computer use's apps service.
 */
export interface IAppDescriptions {
  /**
   * Describes the app.
   * @param app The app's identity, a lowercase program path on Windows or bundle identifier on macOS.
   * @param signal Ends the description.
   * @returns The app's name and icon, or `null` when it can't be described.
   */
  describeAsync(app: string, signal?: AbortSignal): Promise<AppLook | null>;
}

/**
 * Lists and revokes the computer-use grants, of an app or the screen, remembered for chats.
 */
export interface IComputerUseGrantsService {
  /**
   * Lists the grants, newest first, each with its chat's title and teammate's name where they still exist, and each app's name and icon
   * where they are kept from an earlier listing or can be read before this one's deadline.
   * @param signal Ends the listing.
   */
  listAsync(signal?: AbortSignal): Promise<readonly ComputerUseGrant[]>;
  /**
   * Revokes a grant through the permission center.
   * @throws ServiceException `NotFound` when the id is not a listed grant or the center no longer holds it.
   */
  revoke(params: ComputerUseGrantIdParams): void;
  /** Revokes every grant of the deleted chats, for any of their teammates, since a deleted chat's grant reaches nothing. */
  forget(chatIds: readonly string[]): void;
}

/**
 * How long the computer-use grants service waits for a listing's app descriptions, and keeps each one it finds.
 */
export declare class ComputerUseGrantTimings {
  /**
   * Milliseconds a listing waits for all its descriptions together.
   */
  public readonly describeWait: number;
  /**
   * Milliseconds a found description is kept before a listing asks for it again.
   */
  public readonly lifetime: number;

  /**
   * @param describeWait Milliseconds a listing waits for all its descriptions together; a positive integer.
   * @param lifetime Milliseconds a found description is kept; a positive integer.
   * @throws ArgumentOutOfRangeException when either isn't a positive integer.
   */
  public constructor(describeWait: number, lifetime: number);

  /**
   * Returns the production timings: `Resources.appDescriptionsWait` and `Resources.appDescriptionLifetime`.
   * @returns The timings.
   */
  public static createDefault(): ComputerUseGrantTimings;
}

/**
 * Tells the time and waits a given time, so that a test can drive the clock and the waits of the code that takes it.
 */
export interface ITimer {
  /**
   * Tells the time.
   * @returns The milliseconds since the Unix epoch, or since any fixed start.
   */
  now(): number;

  /**
   * Waits the given time.
   * @param milliseconds How long to wait.
   * @param signal Ends the wait early, rejecting it.
   */
  delayAsync(milliseconds: number, signal: AbortSignal): Promise<void>;
}

/**
 * Starts a turn's background commands for the engine, through the host's shell.
 */
export interface ICommandStarter {
  /**
   * Says why the host's shell can't run a command as written, before it starts.
   * @param command The command line.
   * @returns The reason, which the engine refuses the command with as invalid, or null when the shell runs it.
   */
  refusalOf(command: string): string | null;

  /**
   * Gets a command ready to start: reads what it needs, such as the person's environment and shell, so its start spawns it at once.
   * @param command The command line, run by the person's shell.
   * @returns The prepared command.
   * @throws Error When what it needs can't be read; nothing starts.
   */
  prepareAsync(command: string): Promise<IPreparedCommand>;
}

/**
 * A command an `ICommandStarter` prepared, which starts in the same call, with nothing left to wait for, so the engine's last checks
 * right before it still hold when it spawns.
 */
export interface IPreparedCommand {
  /**
   * Starts the command.
   * @param directory The real folder it runs in, as the engine checked it; the start fails, through the running command's exit, when the folder
   * no longer resolves to itself right before the spawn, such as when a folder on its path was swapped for a link.
   * @param output Receives its output and errors as they come.
   * @param signal Cancels the start until the process has spawned, such as when the reply is stopped, the task is stopped or the chat's
   * mode changes while the starter is still finding the shell, but not when the turn ends normally; it is not followed after the spawn.
   * @returns The running command, whose exit says why when it couldn't start.
   */
  start(directory: string, output: (text: string) => void, signal: AbortSignal): IRunningCommand;
}

/**
 * A background command an `ICommandStarter` started.
 */
export interface IRunningCommand {
  /**
   * Resolves, never rejects, with how the command ended, including when it couldn't start.
   */
  readonly exited: Promise<CommandExit>;

  /**
   * Ends the command and what it started.
   */
  stopAsync(): Promise<void>;
}

/**
 * Waits on Node's timers.
 */
export declare class NodeTimer implements ITimer {
  /**
   * Tells the time with `Date.now`.
   * @returns The milliseconds since the Unix epoch.
   */
  public now(): number;

  /**
   * Waits the given time with `node:timers/promises`.
   * @param milliseconds How long to wait.
   * @param signal Ends the wait early, rejecting it.
   */
  public delayAsync(milliseconds: number, signal: AbortSignal): Promise<void>;
}

/**
 * Shows the base's remembered computer-use grants by chat and teammate; a revoke goes to the base, which keeps the only copy of the grants.
 */
export declare class ComputerUseGrantsService implements IComputerUseGrantsService {
  /**
   * @param descriptions Describes each listed app that has no kept description; without it, or where it fails, gives `null` or hasn't
   * answered by the deadline, a grant carries its kept description or no app name or icon.
   * @param timings How long a listing waits for all its descriptions together, at whose deadline the descriptions' signal aborts, and how
   * long a found description is kept before a listing asks for it again; until a new one comes before a deadline, the kept one shows, a
   * `null` answer is not kept, and a revoke drops the app's kept description and any in flight.
   * @param timer Tells the time a description is kept from and waits out each listing's deadline, a wait the listing ends as it returns.
   */
  public constructor(grants: IRememberedAppGrants, chats: IChatsService, teammates: ITeammatesService,
    descriptions: IAppDescriptions | null, timings: ComputerUseGrantTimings, timer: ITimer);
  public listAsync(signal?: AbortSignal): Promise<readonly ComputerUseGrant[]>;
  public revoke(params: ComputerUseGrantIdParams): void;
  public forget(chatIds: readonly string[]): void;
}

export declare class ReadingPositionsMigration extends SqlMigration {
  /**
   * Uses the fixed reading positions migration id.
   */
  public constructor();

  /**
   * Creates the table.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `preferences` table: each preference's name, JSON value and update time.
 */
export declare class PreferencesMigration extends SqlMigration {
  /**
   * Uses the fixed preferences migration id.
   */
  public constructor();

  /**
   * Creates the table.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Gives each message the id of the checkpoint the checkpoints module took of its project's folder before it, for a reply that has one.
 */
export declare class ReplyCheckpointsMigration extends SqlMigration {
  /**
   * Uses the fixed reply checkpoints migration id.
   */
  public constructor();

  /**
   * Adds the messages' `checkpointId` column.
   * @param builder The migration builder.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Gives each chat still stored with the earlier default title "New conversation" the default title "New chat", in its row and in the change
 * feed's payloads for it, edited or not, as `edited` also marks a chosen responder, a move and a teammate added or removed. Its update time
 * stays, so the chat keeps its place in the Explorer and is still named after its first message.
 */
export declare class ChatTitlesMigration extends SqlMigration {
  /**
   * Uses the fixed chat titles migration id.
   */
  public constructor();

  /**
   * Adds the statements that rename the titles in the chats and in the change feed.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Lets a chat have no project: rebuilds the `conversations` table with a nullable `projectId`, still a foreign key to `projects`. It copies the
 * rows aside, drops the table, creates it again and copies them back, with foreign keys deferred so the messages, members, drafts and reading
 * positions that point at the chats stay valid at the commit.
 */
export declare class ProjectlessConversationsMigration extends SqlMigration {
  /**
   * Uses the fixed projectless conversations migration id.
   */
  public constructor();

  /**
   * Adds the statements that rebuild the table and its project index.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Renames the `providerAccounts` table to `providers` and its `provider` column to `kind`, renames the change feed's `ProviderAccount` entity to
 * `Provider`, and moves each stored `providerAccountId` field to `providerId` and each stored kind `provider` field to `kind`, at their known
 * paths only, so a tool input or detail with its own `provider` key keeps it.
 */
export declare class ProviderNamesMigration extends SqlMigration {
  /**
   * Uses the fixed provider names migration id.
   */
  public constructor();

  /**
   * Adds the statements, one per renamed field in its table and one in the change feed.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Renames the `conversations` and `conversationTeammates` tables to `chats` and `chatTeammates`, each `conversationId` column to `chatId` with its
 * indexes created again under the new names, and the change feed's `Conversation` and `ConversationMember` entities to `Chat` and `ChatMember`,
 * and moves each stored `conversationId` field to `chatId` at its known paths, in the rows and in the change feed's payloads.
 */
export declare class ChatNamesMigration extends SqlMigration {
  /**
   * Uses the fixed chat names migration id.
   */
  public constructor();

  /**
   * Adds the statements that rename the tables, columns, indexes, entities and fields.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Renames the Projects view layout's `pinnedConversations` and `conversationOrder` fields to `pinnedChats` and `chatOrder`, in the
 * `projectsLayout` preference and in its change feed payloads, so every window reads the new names and none has to move them.
 */
export declare class ChatLayoutNamesMigration extends SqlMigration {
  /**
   * Uses the fixed chat layout names migration id.
   */
  public constructor();

  /**
   * Adds the statements, one per renamed field in the preference and one in the change feed.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `backgroundTasks` table: each chat's background tasks, kept across a restart; keyed by id, with the chat (deleted with it), the
 * task's JSON and its last save, and an index on the chat.
 */
export declare class BackgroundTasksMigration extends SqlMigration {
  /**
   * Uses the fixed background tasks migration id.
   */
  public constructor();

  /**
   * Creates the table and its chat index.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `acpAgents` table: each added ACP agent's or local ACP command's kind, name, JSON and times. A local command's JSON holds references to saved secrets, never their values.
 */
export declare class AcpAgentsMigration extends SqlMigration {
  /**
   * Uses the fixed ACP agents migration id.
   */
  public constructor();

  /**
   * Creates the table.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `apiKeys` table: each API key's id, its `ApiKey` JSON and the reference of its value in Noldova Desktop's secret store, never the value.
 */
export declare class ApiKeysMigration extends SqlMigration {
  /**
   * Uses the fixed API keys migration id.
   */
  public constructor();

  /**
   * Creates the table.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Adds the partial indexes the SubAgents page and `ChatWrittenFolders` read a chat's matching messages through, so neither scans a long chat.
 */
export declare class ReplyPanelIndexesMigration extends SqlMigration {
  /**
   * Uses the fixed reply panel indexes migration id.
   */
  public constructor();

  /**
   * Creates both indexes.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Brings each Organization chat whose title the person didn't choose in line with its teammate's current name, `Organization · <name>`,
 * in the chats and the change feed, so a teammate renamed before titles followed renames no longer shows its old name.
 */
export declare class OrganizationChatTitlesMigration extends SqlMigration {
  /**
   * Uses the fixed Organization chat titles migration id.
   */
  public constructor();

  /**
   * Retitles the chats and their change feed payloads.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Adds the partial index the Plans page and a plan's later-reply check read a chat's plan replies through, so neither scans a long chat.
 */
export declare class PlanRepliesIndexMigration extends SqlMigration {
  /**
   * Uses the fixed plan replies index migration id.
   */
  public constructor();

  /**
   * Creates the index.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `createdPullRequests` table: the pull requests teammates opened through the GitHub module's tool, one row per chat and
 * page, removed with their chat.
 */
export declare class CreatedPullRequestsMigration extends SqlMigration {
  /**
   * Uses the fixed created pull requests migration id.
   */
  public constructor();

  /**
   * Creates the table.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Adds each approval's chat, filled from its message, and indexes the approvals a chat lists by chat, so `ApprovalList` reads only that chat's rows.
 */
export declare class ListedApprovalsIndexMigration extends SqlMigration {
  /**
   * Uses the fixed listed approvals index migration id.
   */
  public constructor();

  /**
   * Creates the index.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `instructionEdits` table: the person's text for each edited instruction by key, the default it was edited from, and when.
 */
export declare class InstructionEditsMigration extends SqlMigration {
  /**
   * Uses the fixed instruction edits migration id.
   */
  public constructor();

  /**
   * Creates the table.
   */
  public override apply(builder: MigrationBuilder): void;
}

/** The person's text for an instruction, with the default it was edited from, so a later default can be told apart and its changes marked. */
export declare class StoredInstructionEdit {
  public readonly key: InstructionKey;
  public readonly text: string;
  public readonly baseText: string;
  public readonly editedAt: string;
  public constructor(key: InstructionKey, text: string, baseText: string, editedAt: string);
}

/** Reads the person's instruction edits; a turn reads them as it starts, so an edit reaches every teammate from its next turn. */
export declare class InstructionEditStore {
  public constructor(context: DatabaseContext);
  /** The edits by key; a row whose key TeamRun no longer names is skipped. */
  public readAllAsync(transaction?: SqlTransaction): Promise<readonly StoredInstructionEdit[]>;
  /** The edited texts by key, locked ones left out, as `Resources.formatInstruction` takes them. */
  public readTextsAsync(transaction?: SqlTransaction): Promise<ReadonlyMap<string, string>>;
}

/** Settings › Instructions: every text TeamRun adds for teammates, its default and the person's edit. */
export interface IInstructionsService {
  /** Every instruction, in `InstructionKey` order. */
  listAsync(): Promise<readonly Instruction[]>;
  /** Saves the person's text, refusing a locked instruction and a text that drops a variable or names one TeamRun doesn't fill in. */
  editAsync(params: InstructionEditParams): Promise<Instruction>;
  /** Brings back one instruction's default, or every one's. */
  resetAsync(params: InstructionKeyParams): Promise<void>;
  /** Keeps the person's text over a changed default. */
  keepAsync(params: InstructionKeyParams): Promise<Instruction>;
}

/**
 * Keeps the person's instruction edits in the `instructionEdits` table and publishes `InstructionsChanged` after each change. One edit applies to every
 * teammate; a text equal to the default removes the edit, and Keep mine sets its base to the current default.
 */
export declare class InstructionsService implements IInstructionsService {
  public constructor(context: DatabaseContext, events: IEventSink);
  public listAsync(): Promise<readonly Instruction[]>;
  public editAsync(params: InstructionEditParams): Promise<Instruction>;
  public resetAsync(params: InstructionKeyParams): Promise<void>;
  public keepAsync(params: InstructionKeyParams): Promise<Instruction>;
}

/**
 * Creates `owedRemovals`, the files each delete left to remove.
 */
export declare class OwedRemovalsMigration extends SqlMigration {
  /**
   * Uses the fixed owed removals migration id.
   */
  public constructor();

  /**
   * Creates the table.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates `Resources.owedReclaimsTable`, so a reclaim's debt survives a restart and a migration can record the reclaim it owes in its own
 * transaction, and runs `Resources.replaceMessageTextInsert`, so a message saves while the search index is owed.
 */
export declare class OwedReclaimsMigration extends SqlMigration {
  /**
   * Uses the fixed owed reclaims migration id.
   */
  public constructor();

  /**
   * Creates the table.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Keeps one `Update` row per entity in the change feed: it deletes every earlier one, each entity's latest kept, and adds the trigger that deletes an
 * entity's earlier `Update` rows whenever another is appended. A reply's every later step used to append the whole message again.
 */
export declare class CoalescedChangesMigration extends SqlMigration {
  /**
   * Uses the fixed coalesced changes migration id.
   */
  public constructor();

  /**
   * Deletes the superseded rows with `secure_delete` at `FAST`, owes `Resources.vacuumWork` when it deleted any, turns `secure_delete` back
   * on and creates the trigger, all in the migration's transaction.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Adds the indexes of `Resources.createHistoryIndexes`, so a start and a chat's delete read only the rows they need, however long the history.
 */
export declare class HistoryIndexesMigration extends SqlMigration {
  /**
   * Uses the fixed history indexes migration id.
   */
  public constructor();

  /**
   * Creates the indexes.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Adds the `draftWrites` table, empty: each window's last applied save or discard of a chat's draft as JSON, keyed by the chat and Desktop's key
 * of the window.
 */
export declare class DraftWritesMigration extends SqlMigration {
  /** Uses the fixed draft writes migration id. */
  public constructor();

  /** Creates the table. */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `messageFacts` table, one row per message with what the lists ask of it, so a write no longer searches the message's whole JSON
 * for each index. It joins the steps of the open replies, fills the table from the indexes of `messages` that hold the same answers, reading no
 * other stored JSON, and drops those indexes and the triggers that read a message's text from its JSON.
 */
export declare class MessageFactsMigration extends SqlMigration {
  /** Uses the fixed message facts migration id. */
  public constructor();

  /** Creates and fills the table, and replaces the indexes and the triggers. */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Keys the `accountLimits` and `sustainAttempts` tables by an account's limit pool too, empty for the whole account: it keeps the limits stored
 * before, each for its whole account, and empties `sustainAttempts`, whose chains end at a restart.
 */
export declare class LimitPoolsMigration extends SqlMigration {
  /** Uses the fixed limit pools migration id. */
  public constructor();

  /** Rebuilds the two tables. */
  public override apply(builder: MigrationBuilder): void;
}

/** Creates the tables that keep long message values once and their triggers, adds `storedLength`, replaces the search index's update trigger, and owes `Resources.compactWork` for the messages already stored. */
export declare class MessageContentsMigration extends SqlMigration {
  /** Uses the fixed message contents migration id. */
  public constructor();

  /** Creates the tables, the index and the triggers, and owes the compaction. */
  public override apply(builder: MigrationBuilder): void;
}

/** Adds the `openReplySteps` table, empty: no message is moved, so it takes as long on a large database as on a small one. */
export declare class OpenReplyStepsMigration extends SqlMigration {
  /**
   * Uses the fixed open reply steps migration id.
   */
  public constructor();

  /**
   * Creates the table, one row for each message and position.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Owes the cut of each message's copies in the change feed, since `messages` holds the message: `MessageChangeCut` does it in the background, so a
 * large database opens at once. It reads and changes no message.
 */
export declare class MessageChangeIdsMigration extends SqlMigration {
  /**
   * Uses the fixed message change ids migration id.
   */
  public constructor();

  /**
   * Records the work, when the feed holds a copy.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * What the lists and the search ask of a message, worked out from the whole message: its row of `messageFacts` and its text in `messageText`.
 * Each flag is 1 or 0. `teammateId` is kept for a finished reply or one with usage, `endedAt` for a finished reply, and `text`, its text details
 * joined by spaces, for a message that isn't open.
 */
export declare class MessageFacts {
  public readonly messageId: string;
  public readonly chatId: string;
  public readonly sequence: number;
  public readonly teammateId: string | null;
  public readonly endedAt: string | null;
  public readonly isFinished: number;
  public readonly hasUsage: number;
  public readonly hasAttachments: number;
  public readonly hasPlan: number;
  public readonly hasSubAgent: number;
  public readonly hasRunningSubAgent: number;
  public readonly hasWrites: number;
  public readonly isOpen: boolean;
  public readonly text: string | null;
  public constructor(message: Message);
  /** The row's values, in the order `Resources.saveMessageFacts` takes them. */
  public get values(): readonly (string | number | null)[];
  /** Whether a message with the status is still open, and so isn't in the search yet. */
  public static isOpenStatus(status: MessageStatus): boolean;
  /**
   * Whether the lists get the same answers of a step before and after it changed.
   * @param before The step as it was, or undefined for a new one.
   * @param after The step as it is now.
   */
  public static tellsSame(before: MessageDetail | undefined, after: MessageDetail): boolean;
}

/**
 * One row of `openReplySteps`: what changed in an open reply since its message was last written whole, either the step at a position or, at
 * `Resources.headerPosition`, all but the steps.
 */
export declare class OpenReplyStep {
  public readonly messageId: string;
  public readonly position: number;
  public readonly json: string;
  public readonly updatedAt: string;
  public constructor(messageId: string, position: number, json: string, updatedAt: string);
}

/** An open reply as it was last saved, which the next save compares with to write only what changed. */
export declare class SavedReply {
  public readonly message: Message;
  public constructor(message: Message);
  /** Notes that the save was committed; until then, the next save writes the message whole. */
  public markStored(): void;
  /**
   * Whether the next save leaves the message's row of `messageFacts` and its text in the search as this one saved them.
   * @param next The same reply as it is saved now.
   * @param step The row that leads from this reply to the next, as `stepTo` gives it.
   * @returns True when the reply is open and the one step that changed gives the lists the same answers; false otherwise.
   */
  public tellsSameAs(next: SavedReply, step: OpenReplyStep): boolean;
  /**
   * The one row that leads from this reply to the next.
   * @param next The same reply as it is saved now.
   * @param updatedAt The time of the save.
   * @returns The row, or null when the message has to be written whole: this reply isn't stored, the status changed, or more than one step did.
   */
  public stepTo(next: SavedReply, updatedAt: string): OpenReplyStep | null;
}

/**
 * A message as a page past `Resources.shortenedReadLength` brings it: with its texts, its last detail and its newest steps up to
 * `Resources.foldedStepsLength`, and, when steps are left out, with `hasEarlierDetails` and the files the whole reply changed.
 */
export declare class FoldedReply {
  public readonly message: Message;
  public constructor(message: Message);
}

/** An open reply that may have rows in `openReplySteps`, kept in memory so a read that meets none needs no transaction. */
export declare class SteppedReply {
  public readonly messageId: string;
  public readonly chatId: string;
  public constructor(messageId: string, chatId: string);
}

/** The replies a statement on the messages table can meet while they still run, and so those written whole before it. */
export declare class MessageReach {
  /** None: the statement reads only closed messages, or nothing that a step, usage or a session changes. */
  public static readonly none: MessageReach;
  /** Every open reply. */
  public static readonly all: MessageReach;
  /** The query of the ids of the replies to write whole, or null for none. */
  public readonly unjoined: SqlQuery | null;
  /** Whether a reply that can't be read is left as it is, with its steps waiting, instead of failing the read. */
  public readonly skipsUnreadable: boolean;
  private constructor(unjoined: SqlQuery | null, messageIds: readonly string[] | null, chatId: string | null, skipsUnreadable?: boolean);
  /** The open replies of one chat. */
  public static ofChat(chatId: string): MessageReach;
  /** One message. */
  public static ofMessage(messageId: string): MessageReach;
  /** Some messages, leaving as it is any reply whose stored JSON or waiting steps can't be read, so it doesn't fail the read of the others. */
  public static ofReadable(messageIds: readonly string[]): MessageReach;
  /** The same reach without some of its messages. */
  public without(skipped: readonly string[]): MessageReach;
  /** Whether the statement can meet this reply. */
  public includes(reply: SteppedReply): boolean;
}

/** A message's place in its chat. */
export declare class MessageRow {
  public readonly messageId: string;
  public readonly sequence: number;
  public constructor(messageId: string, sequence: number);
}

/** A message's move from one sequence to another. */
export declare class MessageMove {
  public readonly messageId: string;
  public readonly from: number;
  public readonly to: number;
  public constructor(messageId: string, from: number, to: number);
}

/** The place before a chat's waiting replies, where whatever overtakes them goes. */
export declare class WaitingPlace {
  public readonly chatId: string;
  /** The sequence the first message inserted at the place takes. */
  public readonly sequence: number;
  /**
   * @param chatId The conversation id.
   * @param first The sequence of the first of the rows, or the chat's next one when there are none.
   * @param settled The rows from there on that don't wait, in the order they keep.
   * @param waiting The rows that wait, in the order they keep.
   */
  public constructor(chatId: string, first: number, settled?: readonly MessageRow[], waiting?: readonly MessageRow[]);
  /** The moves that put the waiting rows last, with room for `count` messages before them; a row that stays is left out. */
  public movesFor(count: number): readonly MessageMove[];
}

/** What a move of a chat's waiting replies changed. */
export declare class MovedMessages {
  public readonly chatId: string;
  /** The stored messages from the first changed place to the chat's end, without the ones the caller inserts. */
  public readonly messages: readonly Message[];
  /** Whether nothing moved. */
  public readonly isEmpty: boolean;
  public constructor(chatId: string, moves: readonly MessageMove[], messages: readonly Message[]);
  /** The message at its new sequence, or the message itself when it didn't move. */
  public placed(message: Message): Message;
  /** A place among the messages, such as a wake's, kept behind every message it was behind before the move. */
  public placeOf(place: number): number;
}

/** A statement on the messages table, with the replies it can meet while they still run. */
export declare class MessageQuery {
  public readonly query: SqlQuery;
  public readonly reach: MessageReach;
  public constructor(statement: string, parameters: readonly DataValue[], reach: MessageReach);
  /**
   * A statement of `Resources.formatMessagePageQuery`, which takes its parameters, the most bytes a message counts for, its parameters again, then the
   * limit and then the length.
   * @param statement The statement.
   * @param chatId The chat.
   * @param sequence The sequence the page starts after or ends before, or null when the statement takes none.
   * @param limit The most messages, or -1 for no limit.
   * @param readLength The bytes of stored messages to read; `Resources.messageReadLength` by default. The first message is read however long it is.
   * @param messageLength The most bytes one message counts for; the protocol's `messagePageLength`, which a reply cuts a message to, by default.
   */
  public static ofPage(statement: string, chatId: string, sequence: number | null, limit: number, readLength?: number,
    messageLength?: number): MessageQuery;
}

/**
 * Reads saved messages and approvals so that one that can't be read never takes the others with it. A value nested too deep loses only what
 * is beyond the depth. A step that can't be read becomes a note that keeps its JSON as text, and so does a message whose other fields can't
 * be read, so saving it again loses nothing. A row without even a usable id, chat or place, or an approval that can't be read, is left out.
 * Each is named in the log once.
 */
export declare class StoredMessageReader {
  public constructor(log?: ILog | null);
  /** Reads the rows' messages, in order, without the ones left out. */
  public readAll(records: readonly DataRecord[]): readonly Message[];
  /** Reads a row's message, or null when it is left out. */
  public read(record: DataRecord): Message | null;
  /** Reads only the steps of a row's message. */
  public readDetails(record: DataRecord): readonly MessageDetail[];
  /** Reads the rows' approvals, in order, without the ones left out. */
  public readApprovals(records: readonly DataRecord[]): readonly Approval[];
  /** Reads a row's approval, or null when it can't be read. */
  public readApproval(record: DataRecord): Approval | null;
  /** Names a message or approval that can't be read in the log, once. */
  public noteUnreadable(name: string, error: unknown): void;
}

/**
 * The messages table, the one place that reads and writes it. While a reply runs, a save writes only the step that changed, to
 * `openReplySteps`, so it costs the same however long the reply is. Each statement names the running replies it can meet, and those are first
 * written whole and their rows deleted, in the transaction that reads. A crash leaves the rows, and the first read that can meet a running reply joins them all.
 */
export declare class MessageTable {
  /** Reads the rows of messages and approvals. */
  public readonly reader: StoredMessageReader;
  /** Stores the long values of settled messages and puts them back in every read. */
  public readonly stored: StoredValues;
  /**
   * @param context The context of the data directory.
   * @param log Where a message that can't be read is named; by default nowhere.
   * @param stored Keeps the long values of settled messages apart; values of 2 KB and longer by default.
   */
  public constructor(context: DatabaseContext, log?: ILog | null, stored?: StoredValues);
  /**
   * Runs an action in a transaction, and once it is committed forgets the replies saved before it that the action wrote whole or deleted, so
   * a later read of them needs no transaction. One that fails, or a reply saved again meanwhile, forgets nothing. A transaction opened
   * elsewhere works too: its replies are forgotten by the next read that can meet them.
   */
  public runInTransactionAsync<T>(action: (transaction: SqlTransaction) => Promise<T>): Promise<T>;
  /**
   * Reads messages, after it wrote the running replies within the query's reach whole.
   * @param query The statement and its reach.
   * @param transaction The transaction to read in; by default one of its own, when a reply has to be written.
   * @param signal Stops a read in a transaction before its next statement once it aborts, also between the replies it writes whole.
   */
  public queryAsync(query: MessageQuery, transaction?: SqlTransaction, signal?: AbortSignal): Promise<readonly DataRecord[]>;
  /** Lists which of the messages still have steps waiting in `openReplySteps`, such as steps that can't be read. */
  public listUnjoinedAsync(messageIds: readonly string[], transaction: SqlTransaction): Promise<ReadonlySet<string>>;
  /**
   * Reads rows of a damaged database: the running replies within the query's reach stay as they are when they can't be written whole, and a stored
   * value that can't be read is missing from its step.
   * @returns The rows, with the stored values that can be read put back.
   */
  public queryDamagedAsync(query: MessageQuery, signal?: AbortSignal): Promise<readonly DataRecord[]>;
  /**
   * Runs a statement that changes rows by what messages say, after it wrote the running replies within its reach whole.
   * @returns The number of rows changed.
   */
  public executeAsync(query: MessageQuery, transaction?: SqlTransaction): Promise<number>;
  /** Adds a message with its JSON, whole, and its `Insert` to the change feed, and marks a settled one for `MessageShortening`. */
  public insertAsync(message: Message, json: string, transaction: SqlTransaction): Promise<void>;
  /**
   * Writes a message whole with its JSON, deletes its rows of `openReplySteps` and, when the message is still there, adds its `Update` to the
   * change feed. A step the message shows as unreadable stays in its row as it was stored, with its stored values, and a row that can't be read
   * at all isn't written.
   * @returns Whether the message was written.
   */
  public updateAsync(message: Message, json: string, transaction: SqlTransaction): Promise<boolean>;
  /**
   * Saves an open reply in a transaction of its own: only the step, or the part without the steps, when that is all that changed since its
   * last save here, and whole otherwise. The same transaction adds the reply's `Update` to the change feed, so a reader finds each save after the
   * last change it read. A save that fails leaves what was saved, and the next one writes the reply whole.
   */
  public updateOpenAsync(message: Message): Promise<void>;
  /**
   * Saves what the lists and the search ask of a message, its row of `messageFacts` and its text in `messageText`, from the message itself, never
   * from its stored JSON. Every write of a message goes through here, and one that leaves the text as it was leaves the search index alone.
   */
  public saveFactsAsync(message: Message, transaction: SqlTransaction): Promise<void>;
  /**
   * Moves a chat's messages to other sequences, in their rows, their stored forms, their facts and the chat's reading position, and adds each
   * one's `Update` to the change feed. The caller gives each sequence to one message only.
   */
  public moveAsync(chatId: string, moves: readonly MessageMove[], transaction: SqlTransaction): Promise<void>;
  /** Deletes a chat's messages and their rows of `openReplySteps`. */
  public deleteByChatAsync(chatId: string, transaction: SqlTransaction): Promise<void>;
  /** Deletes a chat's messages from a sequence on and their rows of `openReplySteps`. */
  public deleteFromSequenceAsync(chatId: string, sequence: number, transaction: SqlTransaction): Promise<void>;
}

/**
 * Creates the `personFlags` table: each open flag for the person by id, with its chat, the reply that raised it and its JSON.
 */
export declare class PersonFlagsMigration extends SqlMigration {
  /**
   * Uses the fixed person flags migration id.
   */
  public constructor();

  /**
   * Creates the table.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Reads and writes the `personFlags` table. The lists are in the order the flags were raised.
 */
export declare class PersonFlagStore {
  public constructor(context: DatabaseContext);
  /** Lists every chat's open flags. */
  public listAsync(transaction?: SqlTransaction): Promise<readonly PersonFlag[]>;
  /** Lists the open flags of a teammate in every chat, or with no teammate those of the chat's default teammate. */
  public listOfAsync(chatId: string, teammateId: string | null, transaction?: SqlTransaction): Promise<readonly PersonFlag[]>;
  /** Gives a chat's open flags as `PersonFlagsChanged` carries them. */
  public ofChatAsync(chatId: string, transaction?: SqlTransaction): Promise<PersonFlagsPayload>;
  /** Gives the chat's open flags with these ids, leaving out an id that names none of them. */
  public answeredAsync(chatId: string, ids: readonly string[], transaction?: SqlTransaction): Promise<readonly PersonFlag[]>;
  /** Keeps a flag. */
  public addAsync(flag: PersonFlag, transaction: SqlTransaction): Promise<void>;
  /** Removes a flag, or does nothing when it isn't kept. */
  public removeAsync(id: string, transaction: SqlTransaction): Promise<void>;
  /**
   * Removes the flags a message to the chat answers, leaving alone an id that names none of the chat's open flags, or one
   * of a teammate that doesn't get the message.
   * @param recipients The teammates that get the message, with `null` for the chat's default teammate.
   * @returns The chat's flags that stay open, or `null` when none was removed.
   */
  public removeAnsweredAsync(chatId: string, ids: readonly string[], recipients: readonly (string | null)[],
    transaction: SqlTransaction): Promise<PersonFlagsPayload | null>;
  /** Removes a deleted teammate's flags. */
  public removeTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<void>;
  /** Removes the flags a removed reply raised. */
  public removeMessageAsync(messageId: string, transaction: SqlTransaction): Promise<void>;
  /** Removes a deleted chat's flags. */
  public removeChatAsync(chatId: string, transaction: SqlTransaction): Promise<void>;
  /**
   * The text a teammate reads after a person's message in a chat: its open flags there with their ids, after a blank line, or an empty
   * text when it has none.
   * @param answeredIds The flags that message answers, which the text leaves out; defaults to empty.
   */
  public promptOfAsync(chatId: string, teammateId: string | null, edits: ReadonlyMap<string, string>, answeredIds?: readonly string[]): Promise<string>;
}

/**
 * Creates the `branchPushes` table, with who pushed which commit to which branch, and the `teammatePullRequests` table, and starts the
 * reading of the pushes of earlier replies.
 */
export declare class BranchPushesMigration extends SqlMigration {
  public constructor();
  /** Creates the tables. */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `providerUpdates` table, with what TeamRun knows about each provider's newest version and its last update.
 */
export declare class ProviderUpdatesMigration extends SqlMigration {
  public constructor();
  /** Creates the table. */
  public override apply(builder: MigrationBuilder): void;
}

/** A repository's address on its host. */
export declare class PushRemote {
  /** The host's name, such as `github.com`. */
  public readonly host: string;
  /** The repository's path, as `owner/repository`. */
  public readonly path: string;
  public constructor(host: string, path: string);
}

/** Where the pushes of teammates get the address of a clone's remote; the runtime asks the Git module. */
export interface IPushRemotes {
  /** Whether addresses can be read yet. */
  readonly isReady: boolean;
  /** Reads a remote's address, or `null` when the clone has no such remote or its address names no repository. */
  readAsync(folder: string, remote: string): Promise<PushRemote | null>;
}

/** A checkout and its shared Git folder, which every worktree of one clone has in common. */
export declare class GitPlace {
  /** The checkout's folder. */
  public readonly folder: string;
  /** The clone's shared Git folder. */
  public readonly gitFolder: string;
  public constructor(folder: string, gitFolder: string);
}

/** One push from Git's own log of a remote branch. */
export declare class PushLogEntry {
  /** The clone's shared Git folder. */
  public readonly gitFolder: string;
  /** A checkout of the clone. */
  public readonly folder: string;
  /** The remote's name, such as `origin`. */
  public readonly remote: string;
  /** The pushed branch. */
  public readonly branch: string;
  /** The commit the branch got. */
  public readonly commit: string;
  /** When Git logged it, in seconds since 1970. */
  public readonly seconds: number;
  public constructor(gitFolder: string, folder: string, remote: string, branch: string, commit: string, seconds: number);
  /** When Git logged it, as an ISO 8601 timestamp. */
  public get pushedAt(): string;
}

/** Git's log of one remote branch, as its file stood when it was looked at. */
export declare class PushLogFile {
  /** The remote's name, such as `origin`. */
  public readonly remote: string;
  /** The branch. */
  public readonly branch: string;
  /** The log file's path. */
  public readonly path: string;
  /** When the file was last written, in milliseconds since 1970. */
  public readonly writtenAt: number;
  /** The file's size in bytes. */
  public readonly size: number;
  /** What tells the file from another one at the same path. */
  public readonly identity: string;
  public constructor(remote: string, branch: string, path: string, writtenAt: number, size: number, identity: string);
  /** Whether it is the same file, neither written nor resized between two looks at it. */
  public isSameAs(other: PushLogFile): boolean;
}

/** A push as a line of Git's log tells it. */
export declare class PushLogLine {
  /** The commit the branch got. */
  public readonly commit: string;
  /** When Git logged it, in seconds since 1970. */
  public readonly seconds: number;
  public constructor(commit: string, seconds: number);
}

/** Keeps the pushes read from log files, so a file that hasn't changed is read once. */
export declare class KeptPushLogs {
  /**
   * @param limit The size in bytes of the files it keeps the pushes of, 16 MB by default. The ones read first go first.
   * @param countLimit How many files it keeps the pushes of, 50,000 by default.
   */
  public constructor(limit?: number, countLimit?: number);
  /** The size in bytes of the files whose pushes it keeps. */
  public get bytes(): number;
  /** How many files it keeps the pushes of. An empty file isn't kept. */
  public get count(): number;
  /** Gives a log's pushes, and reads its file only when it isn't kept or has changed since. */
  public readAsync(file: PushLogFile): Promise<readonly PushLogLine[]>;
}

/** The pushes read from the logs of some clones. */
export declare class PushLog {
  /** The pushes. */
  public readonly entries: readonly PushLogEntry[];
  /** The checkouts whose log couldn't be read. */
  public readonly unread: readonly string[];
  public constructor(entries: readonly PushLogEntry[], unread: readonly string[]);
}

/** A push a command's output shows. */
export declare class ShownPush {
  /** The branch. */
  public readonly branch: string;
  /** The start of the commit, or `null` when the output shows none, as for a new branch. */
  public readonly commit: string | null;
  public constructor(branch: string, commit: string | null);
  /** Whether a logged push is the shown one. */
  public shows(entry: PushLogEntry): boolean;
}

/** A command or tool call of a reply that names a push or shows one in its output. */
export declare class PushStep {
  /** When it started, in milliseconds since 1970. */
  public readonly startedAt: number;
  /** When it ended, in milliseconds since 1970, or when its reply ended when its own end isn't known. */
  public readonly endedAt: number;
  /** The branches it names: none unless it is known to have ended well. */
  public readonly branches: readonly string[];
  /** How many pushes it has that name no branch and may be of any: none unless it is known to have ended well and printed nothing. */
  public readonly unnamed: number;
  /** The pushes its output shows. */
  public readonly shown: readonly ShownPush[];
  public constructor(startedAt: number, endedAt: number, branches: readonly string[], unnamed: number, shown: readonly ShownPush[]);
  /**
   * Gives the logged pushes that are this step's, of those Git logged while it ran: the ones its output shows, and for a branch it names without
   * showing it, or a push that names none, the ones it must have made. When Git logged more than it made, nothing tells which are its own, so it has none.
   */
  public matchesOf(entries: readonly PushLogEntry[]): readonly PushLogEntry[];
}

/** The pushes a reply's steps name or show, and the folders its commands ran in or entered. */
export declare class ReplyPushes {
  /** The steps. */
  public readonly steps: readonly PushStep[];
  /** The folders. */
  public readonly folders: readonly string[];
  public constructor(steps: readonly PushStep[], folders: readonly string[]);
  /** When the first step started, in milliseconds since 1970. */
  public get since(): number;
}

/** A push as the `branchPushes` table keeps it. */
export declare class BranchPush {
  /** What makes it one: its teammate, chat, clone, branch, commit and time. */
  public readonly id: string;
  /** The chat whose reply pushed. */
  public readonly chatId: string;
  /** The teammate that pushed, or `null` for the chat's default teammate. */
  public readonly teammateId: string | null;
  /** The host's name. */
  public readonly host: string;
  /** The repository's path. */
  public readonly path: string;
  /** The branch. */
  public readonly branch: string;
  /** The commit. */
  public readonly commitId: string;
  /** The clone's shared Git folder. */
  public readonly gitFolder: string;
  /** A checkout of the clone. */
  public readonly folder: string;
  /** When it was pushed, as an ISO 8601 timestamp. */
  public readonly pushedAt: string;
  /** Whether the clone is the chat's main folder. */
  public readonly isHome: boolean;
  public constructor(chatId: string, teammateId: string | null, remote: PushRemote, entry: PushLogEntry, isHome: boolean);
}

/** What open pull requests gave the teammates and chats that pushed to their branches. */
export declare class PullRequestClaims {
  /** The pull requests new to a chat. */
  public readonly created: readonly CreatedPullRequest[];
  /** The pages of the pull requests that need all their commits to decide about a push. */
  public readonly undecided: readonly string[];
  /** Whether a teammate got one that is new to it. */
  public readonly isGiven: boolean;
  public constructor(created: readonly CreatedPullRequest[], undecided: readonly string[], isGiven: boolean);
}

/** A push a chat has now, and what the chats that had it before lost. */
export declare class PushClaim {
  /** The push. */
  public readonly push: BranchPush;
  /** The pull requests other chats no longer have, since they had them only for this push. */
  public readonly released: readonly CreatedPullRequest[];
  public constructor(push: BranchPush, released: readonly CreatedPullRequest[]);
}

/**
 * Walks a shell command's text once and gives the words of each command in it, those that run inside another one before it. Comments and
 * here-documents are left out. What comes after a quote or a group that never ends isn't read.
 */
export declare class CommandText {
  public constructor(text: string);
  /** The words of each command, without quotes and redirections. */
  public get commands(): readonly (readonly string[])[];
  /** How many characters it read. */
  public get reads(): number;
}

/** The words of the commands of a shell's text while `CommandText` reads them. */
export declare class CommandWords {
  public constructor();
  /** The commands that have ended. */
  public get commands(): readonly (readonly string[])[];
  /** The word being read. */
  public get word(): string;
  /** Whether nothing of the command is read yet. */
  public get isAtStart(): boolean;
  /** Adds text to the word. */
  public add(text: string): void;
  /** Adds the commands that run inside this one. */
  public include(commands: readonly (readonly string[])[]): void;
  /** Ends the word and drops the next one, the target of a redirection. */
  public redirect(): void;
  /** Ends the word. */
  public endWord(): void;
  /** Ends the command. */
  public endCommand(): void;
}

/** A shell's here-document whose text is still to come. */
export declare class CommandHeredoc {
  /** The line that ends it. */
  public readonly end: string;
  /** Whether that line may start with tabs. */
  public readonly isIndented: boolean;
  public constructor(end: string, isIndented: boolean);
}

/** A program that runs the command after it, such as `sudo`. */
export declare class CommandLauncher {
  /** Its name. */
  public readonly name: string;
  /** The options without a value it may have before the command. */
  public readonly flags: readonly string[];
  /** The options with a value it may have before the command. */
  public readonly valueOptions: readonly string[];
  /** How many words it takes itself between its options and the command. */
  public readonly operands: number;
  public constructor(name: string, flags?: readonly string[], valueOptions?: readonly string[], operands?: number);
}

/**
 * The folders and the pushes of a shell command, with those of a command a shell is given as one text. Git counts only where a command starts: first, after
 * a separator, or after a launcher whose options it knows. Where it can't tell, it finds nothing.
 */
export declare class CommandScan {
  public constructor(command: string);
  /** How many characters and words it read. */
  public get reads(): number;
  /** The folders it enters or gives to `git -C`. */
  public get folders(): readonly string[];
  /** The words after each `git push`, without quotes and redirections. */
  public get pushes(): readonly (readonly string[])[];
}

/** Reads the pushes a reply's steps name or show. */
export declare class PushStepReader {
  /**
   * Reads a reply's pushes. A step whose end isn't known while the reply runs is left out.
   * @param chatFolder The chat's main folder, against which a command's own folder is resolved.
   */
  public static pushesOf(reply: Message, chatFolder: string): ReplyPushes;
  /** The id of the call a step gives the result of, or `null` when it isn't such a step. */
  public static resultIdOf(detail: MessageDetail): string | null;
  /** The id of the call a step starts when it names a push, or `null`. */
  public static startedIdOf(detail: MessageDetail): string | null;
  /** Whether a step names a push or shows one in its output. */
  public static showsPush(detail: MessageDetail): boolean;
  /** The branches a command pushes by name. */
  public static branchesIn(command: string): readonly string[];
  /** How many pushes of a command name no branch. */
  public static unnamedIn(command: string): number;
  /** The pushes an output shows, without the branches Git fetched. */
  public static shownIn(output: string): readonly ShownPush[];
}

/** Finds clones and reads their logs of pushed branches. One reader looks at each folder and each log file once. */
export declare class PushLogReader {
  /** @param logs What readers that follow one another keep of the logs; its own by default. */
  public constructor(logs?: KeptPushLogs);
  /**
   * Whether the reader can go on being used.
   * @param interval For how long after it was made, in milliseconds.
   * @param limit With how many log files looked at, so what it keeps stays small; 50,000 by default.
   */
  public isFresh(interval: number, limit?: number): boolean;
  /** Whether a reply ended before the reader was made, so its pushes were in the logs when the reader first looked at them. */
  public covers(endedAt: string | null): boolean;
  /** Finds the checkout a folder is in, or `null`. */
  public placeOfAsync(folder: string): Promise<GitPlace | null>;
  /** Finds the checkout a folder is in and, unless the folder is its top, those directly in the folder. */
  public placesUnderAsync(folder: string): Promise<readonly GitPlace[]>;
  /**
   * Reads the pushes of each clone once, without its default branch. When the clone doesn't know the remote's, that is the one of `main` and `master`
   * it has, or else the one branch first pushed from a repository that wasn't cloned. When that isn't clear, no branch is left out.
   * @param since The time, in milliseconds since 1970, before which a log last written is left unread.
   */
  public readAsync(places: readonly GitPlace[], since: number): Promise<PushLog>;
}

/** Reads and writes the pushes and the teammates' pull requests. */
export declare class BranchPushStore {
  public constructor(context: DatabaseContext);
  /**
   * Keeps a push once. When two chats match one push, the chat whose main folder is the clone has it. When that
   * ties between two teammates, or the default teammates of two chats, neither has it. The chats and the teammates that had it before
   * lose the pull requests found by its branch, unless another push or a tool call of theirs gives them.
   * @returns The push and what was lost, or `null` when it isn't new.
   */
  public addAsync(push: BranchPush, transaction: SqlTransaction): Promise<PushClaim | null>;
  /** Lists the repositories teammates pushed to or have pull requests in, the latest first. */
  public listRepositoriesAsync(): Promise<readonly PushedRepository[]>;
  /**
   * Keeps each pull request for the teammates and chats that pushed one of its commits to its branch. A branch name alone gives nothing, since it can
   * be used again for other work.
   * @returns Those new to a chat, those that need all their commits to decide about a pusher, and whether a teammate got a new one.
   */
  public matchAsync(found: PullRequestsMatchParams, createdAt: string, transaction: SqlTransaction): Promise<PullRequestClaims>;
  /** Lists the pushed branches of a repository. */
  public listBranchesAsync(host: string, path: string, transaction: SqlTransaction): Promise<readonly string[]>;
  /** Gives a teammate a pull request its tool call opened. */
  public giveCreatedAsync(teammateId: string, created: CreatedPullRequest, transaction: SqlTransaction): Promise<void>;
  /** Lists a teammate's pull requests, the newest first. */
  public listOfTeammateAsync(teammateId: string): Promise<readonly TeammatePullRequest[]>;
  /** Lists the repositories a teammate pushed to, the one with the latest push first. */
  public listRepositoriesOfTeammateAsync(teammateId: string): Promise<readonly PushedRepository[]>;
  /** The checkouts whose log couldn't be read the last time a reply of the teammate pushed there; kept only while the app runs. */
  public unreadFoldersOf(teammateId: string): readonly string[];
  /**
   * Notes which checkouts were read for a teammate and which of them couldn't be.
   * @returns Whether the unread ones changed.
   */
  public noteRead(teammateId: string, folders: readonly string[], unread: readonly string[]): boolean;
  /** Lets a deleted chat go: a named teammate keeps its pushes, and the default teammate's are forgotten. */
  public removeChatAsync(chatId: string, transaction: SqlTransaction): Promise<void>;
  /** Forgets a deleted teammate's pushes and pull requests. */
  public removeTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<void>;
}

/** What a row of `owedRemovals` names. */
export declare enum OwedRemovalKind {
  /** A chat's own folder with its checkpoints, by the chat's id. */
  ChatFolder = "ChatFolder",
  /** A chat's scratch folder, by the chat's id. */
  Scratch = "Scratch",
  /** A chat's pages, by the chat's id. */
  Pages = "Pages",
  /** A file or folder of the attachments, by its name as `AttachmentNames` gives it. */
  Attachment = "Attachment"
}

/**
 * Reads and writes `owedRemovals`: the files that go with a delete, written down in the delete's own transaction and forgotten once they are
 * gone, so a start finishes what a crash or a failure cut short and never removes a file only because the database doesn't know it.
 */
export declare class OwedRemovalStore {
  public constructor(context: DatabaseContext);
  /**
   * Writes files down in the transaction of the delete they go with; none for an empty list.
   */
  public addAsync(kind: OwedRemovalKind, names: readonly string[], transaction: SqlTransaction): Promise<void>;
  /** Lists the names of what a kind still owes, oldest first. */
  public listAsync(kind: OwedRemovalKind): Promise<readonly string[]>;
  /** Forgets files that are gone, or that a draft or waiting message holds again. */
  public settleAsync(kind: OwedRemovalKind, names: readonly string[], transaction?: SqlTransaction): Promise<void>;
}

/**
 * Names files and folders of the attachments by their place in the store, so a moved data folder still finds them.
 */
export declare class AttachmentNames {
  /** Names everything of a chat: its draft folder, its waiting messages' folder and its sent files. */
  public static ofChat(chatId: string, sentPaths: readonly string[]): readonly string[];
  /** Names sent files by their paths' last parts, each once, leaving out a path whose last part isn't a plain name. */
  public static sent(paths: readonly string[]): readonly string[];
  /** Names a chat's draft folder. */
  public static draftFolder(chatId: string): string;
  /** Names files of a chat's draft. */
  public static draft(chatId: string, paths: readonly string[]): readonly string[];
  /** Names a waiting message's folder; without a message, the folder of all the chat's. */
  public static waitingFolder(chatId: string, waitingId?: string | null): string;
  /** Names files of a waiting message. */
  public static waiting(chatId: string, waitingId: string, paths: readonly string[]): readonly string[];
  /** Lists a name with the names of the folders it is in, the outermost first. */
  public static withFolders(name: string): readonly string[];
  /** Whether a text is a plain file or folder name: not blank, not a dot folder, and with no separator. */
  public static isName(name: string): boolean;
}

/**
 * Finds files TeamRun may remove: only plain places in its data folder. A top folder, such as `attachments`, may be a link the person made; below
 * it, no link is followed.
 */
export declare class OwnFiles {
  /**
   * Finds a file or folder by its names below the data directory, the top folder first, which is resolved once when it is a link.
   * @returns Its path; `null` when it is missing.
   * @throws {OutsideDataFolderException} When a name isn't plain, or it or a folder on the way below the top folder is a link.
   * @throws {Error} When the top folder is a link that leads nowhere now, such as to a drive that isn't there.
   */
  public static find(dataDirectory: string, names: readonly string[]): string | null;
}

/**
 * Removes attachments a committed delete wrote down in `owedRemovals`, and forgets each one that is gone.
 */
export declare class AttachmentRemovals {
  public constructor(context: DatabaseContext, attachments: AttachmentStore, log: ILog | null);
  /**
   * Tries every name in one transaction, which first reads what messages, drafts and waiting messages name: a file in use again stays and is
   * forgotten, as is one that is gone. Writes one log line when any failed; those stay owed. Never rejects.
   * @param describe Composes the line from the first failure.
   */
  public finishAsync(names: readonly string[], describe: (error: unknown) => string): Promise<void>;
  /** Tries every attachment still owed, as the start does. Never rejects. */
  public finishOwedAsync(): Promise<void>;
}

/** What the trash did with an item of a scratch folder. */
export declare enum ScratchTrashOutcome {
  /** The trash took it. */
  Moved = "Moved",
  /** It wasn't there any more. */
  Gone = "Gone",
  /** The trash didn't take it, so it stays where it was. */
  Refused = "Refused"
}

/** The system's trash, for the items of a scratch folder. */
export interface IScratchTrash {
  /**
   * Moves one item, a link itself and never what it points to; never deletes it for good.
   * @param folder The scratch folder's path.
   * @param name The item's name in it.
   */
  moveAsync(folder: string, name: string): Promise<ScratchTrashOutcome>;
}

/** The chats' scratch folders for the person: what they hold, how much, and moving it to the trash. */
export interface IChatScratchService {
  /** Lists the chats whose scratch folder holds something, with the size last counted and the chat's last use. */
  listAsync(signal?: AbortSignal): Promise<readonly ChatScratchSize[]>;
  /**
   * Finds when a chat was last used: its last message, reply, command or sub-agent, or now while one runs. What TeamRun notes itself, such as a
   * session reset, a rename and a move don't count.
   * @returns The ISO 8601 time, the chat's creation when nobody wrote in it, or `null` for an unknown chat.
   */
  findLastUseAsync(chatId: string): Promise<string | null>;
  /** Whether a cleaning would be refused now, since a reply, a turn the provider owes, a command or a sub-agent may use the folder. */
  isInUseAsync(chatId: string): Promise<boolean>;
  /** Reads what is at the top of a chat's scratch folder; a folder that is a link isn't read. */
  readAsync(params: ChatIdParams): Promise<ChatScratch>;
  /** Counts the bytes of a chat's scratch folder or of one item in it; a count of the whole folder answers for a minute. */
  measureAsync(params: ChatScratchMeasureParams, signal?: AbortSignal): Promise<number>;
  /** Moves the named items to the trash, one at a time, while no reply and nothing a reply left running can use them. */
  cleanAsync(params: ChatScratchCleanParams): Promise<ChatScratchCleanResult>;
}

/** Answers from the folders on the disk; keeps only the counted sizes, in memory. */
export declare class ChatScratchService implements IChatScratchService {
  /**
   * @param trash The system's trash; without it `cleanAsync` fails with `Unavailable`.
   * @param log Where an item the trash failed on is noted, without its name.
   */
  public constructor(context: DatabaseContext, chats: IChatsService, messages: IMessagesService, engine: IChatEngine, trash: IScratchTrash | null,
    log?: ILog | null, timer?: ITimer);
  public listAsync(signal?: AbortSignal): Promise<readonly ChatScratchSize[]>;
  public findLastUseAsync(chatId: string): Promise<string | null>;
  public isInUseAsync(chatId: string): Promise<boolean>;
  public readAsync(params: ChatIdParams): Promise<ChatScratch>;
  public measureAsync(params: ChatScratchMeasureParams, signal?: AbortSignal): Promise<number>;
  public cleanAsync(params: ChatScratchCleanParams): Promise<ChatScratchCleanResult>;
}

/** The person's rules for cleaning the chats' scratch folders. */
export interface IScratchRulesService {
  /** Reads the rules; until the person chooses, none cleans anything. */
  readAsync(): Promise<ScratchRules>;
  /** Keeps the rules. */
  saveAsync(rules: ScratchRules): Promise<ScratchRules>;
  /** Lists the chats the rules would clean now, the one used longest ago first, without moving anything. */
  planAsync(signal?: AbortSignal): Promise<readonly ChatScratchSize[]>;
  /** Cleans the given chats, of those the rules still choose and nobody used since the plan that listed them. */
  runAsync(params: ScratchRulesRunParams): Promise<ScratchRulesResult>;
}

/** Keeps the rules among the preferences and cleans through the scratch folders' service, so the same guards hold. */
export declare class ScratchRulesService implements IScratchRulesService {
  /** @param log Where each time the rules are followed by themselves is noted, with counts only. */
  public constructor(context: DatabaseContext, scratch: IChatScratchService, log?: ILog | null, timer?: ITimer);
  public readAsync(): Promise<ScratchRules>;
  public saveAsync(rules: ScratchRules): Promise<ScratchRules>;
  public planAsync(signal?: AbortSignal): Promise<readonly ChatScratchSize[]>;
  public runAsync(params: ScratchRulesRunParams): Promise<ScratchRulesResult>;
  /** Follows the rules once a day while they are automatic, until the signal aborts. Never rejects. */
  public followAsync(signal: AbortSignal): Promise<void>;
}

/** Keeps a cleaning of a chat's scratch folder and the runs that use the folder apart. */
export declare class ScratchActivity {
  /**
   * Counts a run in, after the cleaning that holds the folder ends. An aborted run doesn't wait: it is on its way to its end.
   * @param signal Ends the wait. Without one, `releaseWaiting` does.
   * @returns Counts the run out; a second call does nothing.
   */
  public enterAsync(chatId: string, signal?: AbortSignal): Promise<() => void>;
  /** Whether a run counts as a user of the chat's folder now. */
  public isUsed(chatId: string): boolean;
  /**
   * Holds the folder for a cleaning.
   * @returns Lets the folder go, or `null` when a run or another cleaning has it.
   */
  public tryClean(chatId: string): (() => void) | null;
  /** Lets in the runs that wait now without a signal of their own, as the engine stops. */
  public releaseWaiting(): void;
}

/** Counts what folders hold, one count at a time and a few items at once, without following links. */
export declare class ScratchMeter {
  /** Adds up the bytes at a path, 0 when nothing is there; what can't be read and folders on another disk count for nothing. */
  public measureAsync(path: string, signal?: AbortSignal): Promise<number>;
  /** Reads what is at a path, a link itself, or `null` when it can't be read. */
  public static statAsync(path: string): Promise<Stats | null>;
  /** Whether a folder can be read and holds something. */
  public static holdsAsync(folder: string): Promise<boolean>;
  /** Hands over a folder's names a few at a time; a folder that can't be read ends the reading, with the names read until then. */
  public static readNamesAsync(folder: string, takeAsync: (names: readonly string[]) => Promise<void>): Promise<void>;
}

/** The repositories teammates pushed to, and the matching of their open pull requests. */
export interface IBranchPushesService {
  /** Lists the repositories teammates pushed to or have pull requests in. */
  listRepositoriesAsync(): Promise<PushedRepositoryList>;
  /** Lists a teammate's recorded pull requests, the repositories it pushed to and what isn't known. */
  listOfTeammateAsync(teammateId: string): Promise<TeammatePullRequestList>;
  /** Keeps open pull requests for the teammates and chats that pushed their branches. */
  matchAsync(params: PullRequestsMatchParams): Promise<PullRequestsMatch>;
}

/** Answers from the `branchPushes` table and publishes `PullRequestCreated` for each pull request new to a chat and `TeammatePullRequestsChanged` when a teammate got one. */
export declare class BranchPushesService implements IBranchPushesService {
  public constructor(context: DatabaseContext, events: IEventSink);
  public listRepositoriesAsync(): Promise<PushedRepositoryList>;
  public listOfTeammateAsync(teammateId: string): Promise<TeammatePullRequestList>;
  public matchAsync(params: PullRequestsMatchParams): Promise<PullRequestsMatch>;
}

/**
 * Records the branches teammates push. A push is a teammate's when Git's own log shows it in that clone and one of the teammate's commands of
 * that time names the push or shows it. The log is read only when such a command ends and when its reply does. From the command's start until the
 * ended reply is recorded, `owedPushes` names the reply, so a quit, a crash or a failure loses nothing.
 */
export declare class PushRecorder implements IEventListener {
  /**
   * @param remotes Where a remote's address comes from.
   * @param events Where `BranchPushed`, `PullRequestReleased` and `TeammatePullRequestsChanged` go.
   * @param log Where a log that can't be read and a failure are written.
   */
  public constructor(context: DatabaseContext, messages: MessagesService, remotes: IPushRemotes, events: IEventSink, log: ILog);
  public onEvent(event: Event): void;
  /** Waits for the replies whose steps have ended to be read. */
  public whenIdleAsync(): Promise<void>;
  /**
   * Records a reply's pushes, and publishes `PullRequestReleased` for each pull request another chat lost, `BranchPushed` once per repository with
   * a new push, and `TeammatePullRequestsChanged` when a teammate's list may have changed.
   * @param reader What reads the logs; a new one by default, which sees them as they are now.
   * @returns Whether it is recorded: `false` while the Git module isn't there to name the repositories.
   */
  public recordAsync(reply: Message, reader?: PushLogReader): Promise<boolean>;
  /**
   * Records a reply's pushes and keeps it in `owedPushes` unless that succeeded and the reply has ended. A failure is written to the log.
   * @param reader What reads the logs, unless the reply ended after it was made; a new one by default, which sees them as they are now.
   */
  public settleAsync(messageId: string, reader?: PushLogReader): Promise<void>;
}

/** Reads the pushes of the replies saved before TeamRun recorded them, in small steps, and goes on where it was after a restart. The run looks at the
 * clones at most once a minute and reads a log again only when its file has changed. */
export declare class EarlierPushes {
  /** @param lookInterval How long, in milliseconds, the run goes on with what it saw of the clones and their log files; a minute by default. */
  public constructor(context: DatabaseContext, recorder: PushRecorder, remotes: IPushRemotes, log: ILog, timer?: ITimer, lookInterval?: number);
  /** Reads until every saved reply is read or the signal stops it. A reply that can't be recorded is left to `OwedPushes`. */
  public runAsync(signal: AbortSignal): Promise<void>;
}

/** Records the pushes of the replies in `owedPushes`: at the start, when the Git module is ready, and every 30 minutes after that. */
export declare class OwedPushes {
  public constructor(context: DatabaseContext, recorder: PushRecorder, remotes: IPushRemotes, log: ILog, timer?: ITimer);
  /** Runs until the signal stops it. */
  public runAsync(signal: AbortSignal): Promise<void>;
}

/** The teammates' flags for the person: something to decide or look at that can wait. */
export interface IPersonFlagsService {
  /** Lists every chat's open flags, the oldest first. */
  listAsync(): Promise<readonly PersonFlag[]>;
  /**
   * Raises a flag for the reply's teammate, with the answer it suggests, if any.
   * @throws ServiceException `Conflict` when the teammate already has `maximumPersonFlags` open flags; the message lists them.
   */
  addAsync(reply: Message, line: string, suggestedAnswer?: string | null): Promise<PersonFlag>;
  /**
   * Takes back a flag of the reply's teammate.
   * @throws ServiceException `NotFound` when the teammate has no such open flag.
   */
  removeAsync(reply: Message, flagId: string): Promise<void>;
  /** Ends a flag for the person, or does nothing when it isn't open any more. */
  endAsync(params: PersonFlagIdParams): Promise<void>;
}

/** Keeps the flags in the `personFlags` table and publishes `PersonFlagsChanged` after each change. */
export declare class PersonFlagsService implements IPersonFlagsService {
  public constructor(context: DatabaseContext, events: IEventSink);
  public listAsync(): Promise<readonly PersonFlag[]>;
  public addAsync(reply: Message, line: string, suggestedAnswer?: string | null): Promise<PersonFlag>;
  public removeAsync(reply: Message, flagId: string): Promise<void>;
  public endAsync(params: PersonFlagIdParams): Promise<void>;
}

/** An API key as the `apiKeys` table keeps it: the key and the reference of its value in the secret store. */
export declare class StoredApiKey {
  public readonly key: ApiKey;
  public readonly reference: string;
  public constructor(key: ApiKey, reference: string);
  /** The key's id. */
  public get id(): string;
  /** When the key was added. */
  public get createdAt(): string;
  /** When the key was last renamed, or added. */
  public get updatedAt(): string;
}

/**
 * What TeamRun keeps of a removed API key to hide it where it was quoted while in use: its whole value's length, rolling hash and SHA-256 digest,
 * never the value or a digest of any piece of it; a cut-off piece of a removed key isn't hidden. `ApiKeysService` keeps one only for a value of at least
 * `Resources.minimumKeptDigestLength` characters, since the rolling hash or digest of a shorter one could be searched back to it. Rows are kept for
 * good, on this computer only, and aren't in the Changes feed.
 */
export declare class RemovedApiKeyDigest {
  public readonly id: string;
  public readonly vendor: ApiKeyVendor;
  public readonly length: number;
  public readonly rolling: number;
  public readonly digest: string;
  public readonly removedAt: string;
  public constructor(id: string, vendor: ApiKeyVendor, length: number, rolling: number, digest: string, removedAt: string);
  /**
   * The digest of a key being removed.
   * @param vendor The key's vendor.
   * @param value The key's value, used only for the digest and not kept.
   * @param removedAt When the key was removed.
   */
  public static of(vendor: ApiKeyVendor, value: string, removedAt: string): RemovedApiKeyDigest;
  /** The digest as its row keeps it, with the length, rolling hash and digest in the row's JSON. */
  public static fromJson(id: string, vendor: ApiKeyVendor, removedAt: string, value: unknown): RemovedApiKeyDigest;
  /** The length, rolling hash and digest, for the row's JSON. */
  public toJson(): JsonObject;
}

/** Creates the `removedApiKeyDigests` table: each removed key's digest id, vendor, digest JSON and removal time. */
export declare class RemovedApiKeyDigestsMigration extends SqlMigration {
  /** Uses the fixed removed API key digests migration id. */
  public constructor();
  /** Creates the table. */
  public override apply(builder: MigrationBuilder): void;
}

/** An added ACP agent or local ACP command as the `acpAgents` table keeps it; only the catalog reads its JSON. */
export declare class AcpStoredAgent {
  public readonly kind: string;
  public readonly name: string;
  public readonly json: JsonObject;
  public constructor(kind: string, name: string, json: JsonObject);
}

/** A registry agent that can be added, with why it can't on this computer, or `null` when it can. */
export declare class AcpAgentOffer {
  public readonly stored: AcpStoredAgent;
  public readonly unavailable: string | null;
  public constructor(stored: AcpStoredAgent, unavailable: string | null);
}

/** What `AcpAgentsService` needs from the providers' side, which Core can't import: the registry's list, and an adapter for a stored agent. */
export interface IAcpAgentCatalog {
  /** The registry's list for this computer with the stored agents marked; a failed read with no kept list is the listing's `failure`. */
  listAsync(stored: readonly AcpStoredAgent[]): Promise<AcpAgentListing>;
  /** A registry agent's icon as a data address, or `null`. */
  readIconAsync(id: string): Promise<string | null>;
  /** The listed agent as it would be stored, or `null` when it isn't listed for this computer. */
  readOfferAsync(id: string): Promise<AcpAgentOffer | null>;
  /** The local command as it would be stored, under a kind `isTaken` refuses. */
  localOf(params: AcpLocalCommandAddParams, isTaken: (kind: string) => boolean): AcpStoredAgent;
  /** The stored agent's adapter; `save` keeps a newer version once it is installed. */
  openAsync(stored: AcpStoredAgent, save: (json: JsonObject) => Promise<void>): Promise<IProviderAdapter>;
  /** The saved secrets the stored agent refers to. */
  referencesOf(stored: AcpStoredAgent): readonly string[];
  /** Removes the stored agent's installed files: all of them leave their place in one step, or all stay when they can't be moved. */
  removeFilesAsync(stored: AcpStoredAgent): Promise<void>;
  /** Removes what an earlier removal left when it was cut short, as far as it can; never rejects. */
  sweepAsync(): Promise<void>;
}

/** The API keys the person added, by vendor, and the key each provider runs on. */
export interface IApiKeysService {
  /** The keys, oldest first; never their values. */
  listAsync(): Promise<readonly ApiKey[]>;
  /** Adds a key whose value the window saved under `params.reference`; refuses a reference another key has. */
  createAsync(params: ApiKeyCreateParams): Promise<ApiKey>;
  /** Renames a key. */
  renameAsync(params: ApiKeyRenameParams): Promise<ApiKey>;
  /**
   * Removes a key: the providers on it go back to their own sign-in, and its value leaves the secret store. It first reads the value to keep its
   * `RemovedApiKeyDigest`, and refuses the removal, keeping the key and its providers, when the secret store can't give the value.
   * @throws ServiceException named `ErrorCode.Unavailable` with `Resources.formatApiKeyNotRemoved` when the value can't be read.
   */
  removeAsync(params: ApiKeyIdParams): Promise<void>;
  /** Sets the key a provider runs on, refusing a key of a vendor its kind's `apiKeyVendor` isn't, or any key for a kind with none. */
  setProviderKeyAsync(params: ProviderApiKeySetParams): Promise<Provider>;
}

/** Reads the value of the API key a provider runs on, for its adapter to pass only in that provider's process environment. */
export interface IProviderApiKeys {
  /**
   * The value, or `null` when the provider runs on its own sign-in.
   * @throws ServiceException named `ErrorCode.NotFound` when its key is gone, or `ErrorCode.Unavailable` when the secret store can't give its value;
   * neither names the value.
   */
  readAsync(provider: Provider): Promise<string | null>;
  /**
   * The value, read only while the provider's stored row is still the one asked for: enabled, on the same key, profile folder and server address.
   * An adapter reads the key it hands to a program with it, under its own lock, right before it hands it over, so a provider turned off, moved to
   * another key or folder, or deleted since the adapter was asked gets no key.
   * @returns The value, or `null` when the provider runs on its own sign-in or its stored row has changed or is gone.
   * @throws ServiceException as `readAsync` does.
   */
  readCurrentAsync(provider: Provider): Promise<string | null>;
  /**
   * The label of the key the provider runs on, to name it where Anthropic refused it, never its value.
   * @returns The label, or `null` when the provider runs on its own sign-in or its key is gone.
   */
  readLabelAsync(provider: Provider): Promise<string | null>;
  /**
   * The vendor of the key the provider runs on, for a tool that keeps a credential per vendor, such as Pi; never its value.
   * @returns The vendor, or `null` when the provider runs on its own sign-in or its key is gone.
   */
  readVendorAsync(provider: Provider): Promise<ApiKeyVendor | null>;
  /**
   * The values of every stored key of the vendor, only to mask them where text written under an earlier key may quote one, never to hand one over.
   * @param vendor The vendor whose keys are read; no other vendor's value is read.
   * @returns The values, oldest key first, leaving out a key with no saved value on this computer.
   * @throws ServiceException named `ErrorCode.Unavailable` when the secret store can't give a key's value, which names the key and leaves out
   * the secret store's own reason, which could quote a value.
   */
  readVendorKeysAsync(vendor: ApiKeyVendor): Promise<readonly string[]>;
  /**
   * The digests of the vendor's removed keys, to keep hiding a removed key in text written while it was in use.
   * @param vendor The vendor whose removed keys' digests are read.
   * @returns The digests, oldest removal first.
   */
  readRemovedDigestsAsync(vendor: ApiKeyVendor): Promise<readonly RemovedApiKeyDigest[]>;
}

/**
 * Reads the `apiKeys` table and, for a provider's adapter, the value of the key the provider runs on from Noldova Desktop's secret store; it needs
 * only the database and the store, so the adapters can have it before the services.
 */
export declare class ApiKeyStore implements IProviderApiKeys {
  /** Logs a key whose vendor TeamRun no longer offers by its vendor and id, once per key. */
  public constructor(context: DatabaseContext, secrets: ISharedMcpSecrets, log?: ILog | null);
  /** The stored keys, oldest first, including one whose vendor TeamRun no longer offers, whose `vendor` is null. */
  public readAllAsync(transaction?: SqlTransaction): Promise<readonly StoredApiKey[]>;
  /**
   * The stored key.
   * @throws ServiceException named `ErrorCode.NotFound` when there's none.
   */
  public requireAsync(id: string, transaction?: SqlTransaction): Promise<StoredApiKey>;
  public readAsync(provider: Provider): Promise<string | null>;
  public readCurrentAsync(provider: Provider): Promise<string | null>;
  public readLabelAsync(provider: Provider): Promise<string | null>;
  public readVendorAsync(provider: Provider): Promise<ApiKeyVendor | null>;
  public readVendorKeysAsync(vendor: ApiKeyVendor): Promise<readonly string[]>;
  public readRemovedDigestsAsync(vendor: ApiKeyVendor): Promise<readonly RemovedApiKeyDigest[]>;
}

/**
 * Keeps the API keys in the `apiKeys` table, their values in Noldova Desktop's secret store, and publishes `ApiKeysChanged` when one is added, renamed
 * or removed. A value it can't remove from the store is logged by the key's name, never the value.
 */
export declare class ApiKeysService implements IApiKeysService {
  public constructor(context: DatabaseContext, store: ApiKeyStore, registry: ProviderKindRegistry, providers: IProvidersService, secrets: ISharedMcpSecrets,
    events: IEventSink, log?: ILog | null);
  public listAsync(): Promise<readonly ApiKey[]>;
  public createAsync(params: ApiKeyCreateParams): Promise<ApiKey>;
  public renameAsync(params: ApiKeyRenameParams): Promise<ApiKey>;
  public removeAsync(params: ApiKeyIdParams): Promise<void>;
  public setProviderKeyAsync(params: ProviderApiKeySetParams): Promise<Provider>;
}

/** The added ACP agents and local ACP commands. */
export interface IAcpAgentsService {
  listAsync(): Promise<AcpAgentListing>;
  readIconAsync(params: AcpAgentIdParams): Promise<string | null>;
  addAsync(params: AcpAgentIdParams): Promise<ProviderKind>;
  addLocalAsync(params: AcpLocalCommandAddParams): Promise<ProviderKind>;
  removeAsync(params: AcpAgentIdParams): Promise<void>;
}

/**
 * Keeps the added ACP agents and local ACP commands in the `acpAgents` table and registers each as a kind, at start and when added. Adding one publishes
 * `ProviderKindsChanged`; so does removing one, which is refused while it has providers or an install runs, and which forgets its saved secrets and its files.
 * A stored agent that can't be opened at start is logged and left out, and the others still start.
 */
export declare class AcpAgentsService implements IAcpAgentsService {
  public constructor(context: DatabaseContext, registry: ProviderKindRegistry, kinds: IProviderKindsService, providers: IProvidersService, catalog: IAcpAgentCatalog,
    secrets: ISharedMcpSecrets, events: IEventSink, log?: ILog | null);
  /** Registers every stored agent as a kind. */
  public startAsync(): Promise<void>;
  public listAsync(): Promise<AcpAgentListing>;
  public readIconAsync(params: AcpAgentIdParams): Promise<string | null>;
  public addAsync(params: AcpAgentIdParams): Promise<ProviderKind>;
  public addLocalAsync(params: AcpLocalCommandAddParams): Promise<ProviderKind>;
  public removeAsync(params: AcpAgentIdParams): Promise<void>;
}

/**
 * Removes the person's email, plan, organization and sign-in method that each reply kept in its observed settings before, from the stored
 * messages and their change feed entries; only the provider's row keeps them.
 */
export declare class ReplyIdentityMigration extends SqlMigration {
  /**
   * Uses the fixed reply identity migration id.
   */
  public constructor();

  /**
   * Adds the two statements: one on the messages, one on the change feed's message entries.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `messageText` FTS5 trigram index over each message's text details, its triggers and its first rows, so a message
 * search answers from the index as the person types.
 */
export declare class MessageTextMigration extends SqlMigration {
  /**
   * Uses the fixed message text migration id.
   */
  public constructor();

  /**
   * Creates the table and its triggers, and fills it from the saved messages.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `accountLimits` table: one row per account that reached a usage limit, keyed by its provider, with when TeamRun saw the
 * limit and when it resets, `null` when the provider didn't say.
 */
export declare class AccountLimitsMigration extends SqlMigration {
  /**
   * Uses the fixed account limits migration id.
   */
  public constructor();

  /**
   * Creates the table.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `sustainAttempts` table: the accounts a chain of replies tried for a teammate under Sustain, keyed by the chain's first reply, the
 * teammate and the account, with the chat, so a chain tries each entry once and the rows go with the chat.
 */
export declare class SustainAttemptsMigration extends SqlMigration {
  /**
   * Uses the fixed Sustain attempts migration id.
   */
  public constructor();

  /**
   * Creates the table and its index on the chat.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the table of TeamRun's own handover summaries, one per chat and teammate, with the last sequence number each covers.
 */
export declare class HandoverSummariesMigration extends SqlMigration {
  /**
   * Uses the fixed handover summaries migration id.
   */
  public constructor();

  /**
   * Creates the table, keyed by chat and teammate, its chat a foreign key.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Keeps the provider kind that wrote each of TeamRun's own handover summaries, so a Sustain note names it.
 */
export declare class HandoverSummaryKindsMigration extends SqlMigration {
  /**
   * Uses the fixed handover summary kinds migration id.
   */
  public constructor();

  /**
   * Adds the column with `Resources.addHandoverSummaryKind`.
   */
  public override apply(builder: MigrationBuilder): void;
}

/** Indexes the Completed provider replies by their teammate and end time, which the last-reply query walks. */
export declare class TeammateLastRepliesMigration extends SqlMigration {
  /** Uses the fixed teammate last replies migration id. */
  public constructor();

  /** Creates the partial index. */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Moves the organization to a tree: adds the `teammatePlacements` table, copies each department membership to a placement under
 * its department, drops `departmentMembers`, and rewrites each department's JSON to hold its parent node.
 */
export declare class TeammatePlacementsMigration extends SqlMigration {
  /** Uses the fixed teammate placements migration id. */
  public constructor();

  /** Creates the table keyed to `teammates` and moves the data. */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Gives the organization its own row, so there can be several: adds the `organizations` table with "My organization", makes
 * `departments` and `teammatePlacements` again keyed to their organization with every row in "My organization", places each teammate
 * that had no place directly under the person, and renames the Organization view's layout preference to "My organization"'s.
 */
export declare class OrganizationsMigration extends SqlMigration {
  /** Uses the fixed organizations migration id. */
  public constructor();

  /** Creates the table, makes the two tables again and moves the data. */
  public override apply(builder: MigrationBuilder): void;
}

/** Adds the `organizationMessages` table, each message kept as its JSON; kept so databases that applied it still open. */
export declare class OrganizationMessagesMigration extends SqlMigration {
  /** Uses the fixed organization messages migration id. */
  public constructor();

  /** Creates the table keyed by the message's id. */
  public override apply(builder: MigrationBuilder): void;
}

/** Drops the `organizationMessages` table, since the Organization view writes through each teammate's Organization chat. */
export declare class OrganizationMessagesDropMigration extends SqlMigration {
  /** Uses the fixed organization messages drop migration id. */
  public constructor();

  /** Drops the table. */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Names the unique indexes `UX_<table>_<columns>`, as context 0.0.12's `createUniqueIndex` does: a database made before it holds them as `IX_`, so each is
 * created under its `UX_` name, when missing, before its `IX_` one is dropped; no row changes.
 */
export declare class UniqueIndexNamesMigration extends SqlMigration {
  /** Uses the fixed unique index names migration id. */
  public constructor();

  /** Creates each unique index under its `UX_` name and drops its `IX_` one. */
  public override apply(builder: MigrationBuilder): void;
}

/** Adds the `clearedPlans` table: each reply whose plan a chat's Plan panel no longer shows, keyed by the reply, with its chat, the sequence of the plan detail it was cleared at, and when. */
export declare class ClearedPlansMigration extends SqlMigration {
  /** Uses the fixed cleared plans migration id. */
  public constructor();

  /** Creates the table, keyed by `messageId`, with `chatId` referencing `chats` and indexed. */
  public override apply(builder: MigrationBuilder): void;
}

/** Numbers the teammates under each parent by name once, in the table and the change feed, as the lists that sorted them by name showed them. */
export declare class PlacementNameOrderMigration extends SqlMigration {
  /** Uses the fixed placement name order migration id. */
  public constructor();

  /** Runs `Resources.numberPlacementsByName`. */
  public override apply(builder: MigrationBuilder): void;
}

/** Gives each node type without a color a palette color its organization's other types don't use yet, in the tables and the change feed. */
export declare class NodeTypeColorsMigration extends SqlMigration {
  /** Uses the fixed node type colors migration id. */
  public constructor();

  /** Runs `Resources.addNodeTypeColors`. */
  public override apply(builder: MigrationBuilder): void;
}

/** Gives each organization with departments the Department node type, each other one no types, and each department that type, in the tables and the change feed. */
export declare class NodeTypesMigration extends SqlMigration {
  /** Uses the fixed node types migration id. */
  public constructor();

  /** Runs `Resources.addDefaultNodeTypes`. */
  public override apply(builder: MigrationBuilder): void;
}

/** Adds the `departments` and `departmentMembers` tables; a teammate has at most one membership row. */
export declare class DepartmentsMigration extends SqlMigration {
  /** Uses the fixed departments migration id. */
  public constructor();

  /** Creates both tables, keyed to `teammates` and to each other, with an index on each parent column. */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Keeps the id of the folder each reply's turn ran in, so a rewind restores from that folder's own checkpoints after the chat's folder changes and back.
 */
export declare class CheckpointFoldersMigration extends SqlMigration {
  /**
   * Uses the fixed checkpoint folders migration id.
   */
  public constructor();

  /**
   * Adds the column with `Resources.addMessageCheckpointFolder`; an earlier checkpoint's folder stays empty.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * The listener of a title session: it keeps the answer's last text, refuses every approval and question, and reports nothing else.
 */
export declare class TitleTurn implements ITurnListener {
  /**
   * Runs one isolated turn through the adapter's `askIsolated` and reads its answer.
   * @param adapter The adapter of the title's model.
   * @param request The isolated turn.
   * @param signal Aborts the turn.
   * @returns The answer's last text, or `null` when the adapter runs no isolated turn, or the turn didn't complete or gave none.
   * @throws Whatever `askIsolated` throws.
   */
  public static ask(adapter: IProviderAdapter, request: TurnRequest, signal: AbortSignal): Promise<string | null>;
  /** @inheritdoc */
  public onStartedAsync(): Promise<void>;
  /** @inheritdoc */
  public onDetailAsync(detail: TurnDetail): Promise<void>;
  /** @inheritdoc */
  public onThinking(): void;
  /** @inheritdoc */
  public onCompacting(): void;
  /**
   * Refuses the approval.
   * @param ask What the provider asks.
   * @returns The refusing option's id; rejected when the ask has none.
   */
  public onApprovalRequested(ask: ApprovalAsk): Promise<string>;
  /**
   * Refuses the questions.
   * @returns `null`.
   */
  public onQuestionsAsked(): Promise<readonly QuestionAnswer[] | null>;
  /** @inheritdoc */
  public onQuestionsPostedAsync(): Promise<void>;
  /** @inheritdoc */
  public onObservedAsync(): Promise<void>;
  /** @inheritdoc */
  public onUsageAsync(): Promise<void>;
  /** @inheritdoc */
  public onPlanUsageAsync(): Promise<void>;
  /** @inheritdoc */
  public onPlanLeftAsync(): Promise<void>;
  /** @inheritdoc */
  public onTaskStartedAsync(): Promise<void>;
  /** @inheritdoc */
  public onTaskOutput(): void;
  /** @inheritdoc */
  public onTaskEndedAsync(): Promise<void>;
  /**
   * Starts no wake.
   * @returns `null`.
   */
  public onWakeAsync(): Promise<WakeTurn | null>;
  /** @inheritdoc */
  public onSharedServerFailedAsync(): Promise<void>;
}

/**
 * Listens to a one-shot summary request and keeps its answer: every text the reply writes, each item at its latest text.
 */
export declare class SummaryTurn implements ITurnListener {
  /**
   * Runs the request and returns its answer.
   * @param adapter The adapter of the entry the request runs on.
   * @param request The request, isolated and without TeamRun's tools.
   * @param signal Aborts the request.
   * @returns The answer's texts in order, joined by blank lines, or `null` when the adapter runs no isolated turn for the request's provider;
   * it rejects when the request doesn't complete or writes no text.
   */
  public static ask(adapter: IProviderAdapter, request: TurnRequest, signal: AbortSignal): Promise<string | null>;

  public onStartedAsync(): Promise<void>;
  public onDetailAsync(detail: TurnDetail): Promise<void>;
  public onThinking(): void;
  public onCompacting(): void;

  /**
   * Denies the approval with its denying option.
   * @returns The denying option's id; it rejects when the ask has none.
   */
  public onApprovalRequested(ask: ApprovalAsk): Promise<string>;

  /**
   * Answers no question.
   */
  public onQuestionsAsked(): Promise<readonly QuestionAnswer[] | null>;

  public onQuestionsPostedAsync(): Promise<void>;
  public onObservedAsync(): Promise<void>;
  public onUsageAsync(): Promise<void>;
  public onPlanUsageAsync(): Promise<void>;
  public onPlanLeftAsync(): Promise<void>;
  public onTaskStartedAsync(): Promise<void>;
  public onTaskOutput(): void;
  public onTaskEndedAsync(): Promise<void>;
  public onWakeAsync(): Promise<WakeTurn | null>;
  public onSharedServerFailedAsync(): Promise<void>;
}

/**
 * Adds the `reason` of each Sustain attempt, why the chain recorded it: it stopped at a usage limit or had no room for the handover.
 */
export declare class SustainAttemptReasonsMigration extends SqlMigration {
  /**
   * Uses the fixed Sustain attempt reasons migration id.
   */
  public constructor();

  /**
   * Adds the column with `Resources.addSustainAttemptReason`.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `runOutputs` table: the output of each earlier Run on a reply's shell block, kept so it shows after a reload; keyed by
 * the message, its part and the block, with the chat (deleted with it), the output's JSON and its update time, and an index on the chat.
 */
export declare class RunOutputsMigration extends SqlMigration {
  /**
   * Uses the fixed run outputs migration id.
   */
  public constructor();

  /**
   * Creates the table and its chat index.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `waitingMessages` table: each message a person sent to a chat while its reply ran, to go once it ends; keyed by id, with
 * the chat (deleted with it), the message's JSON and its update time, and an index on the chat.
 */
export declare class WaitingMessagesMigration extends SqlMigration {
  /**
   * Uses the fixed waiting messages migration id.
   */
  public constructor();

  /**
   * Creates the table and its chat index.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Creates the `chatWakes` table: each wake a chat is owed when the work it sent elsewhere, or a sub-agent that outlived its turn, ends;
 * keyed by id, with the woken chat (deleted with it), the wake's state, its JSON and its update time, and an index on the state.
 */
export declare class ChatWakesMigration extends SqlMigration {
  /**
   * Uses the fixed chat wakes migration id.
   */
  public constructor();

  /**
   * Creates the table and its state index.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * A stored JSON field a migration moves: its table, change feed entity, old and new paths, and the row name it is limited to.
 */
export declare class RenamedJsonField {
  public readonly table: string;
  public readonly entity: string;
  public readonly from: string;
  public readonly to: string;
  public readonly name: string | null;

  public constructor(table: string, entity: string, from: string, to: string, name?: string | null);
}

/**
 * Gives each provider the native sessions its moved profile directories held, which a resume skips.
 */
export declare class ForgottenSessionsMigration extends SqlMigration {
  /**
   * Uses the fixed forgotten sessions migration id.
   */
  public constructor();

  /**
   * Adds the column with `Resources.addForgottenSessions`.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Gives every stored approval option the scope options now require.
 */
export declare class ApprovalScopesMigration extends SqlMigration {
  /**
   * Uses the fixed approval scopes migration id.
   */
  public constructor();

  /**
   * Rewrites each stored approval's options with `Resources.addApprovalOptionScopes`.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Additive schema for a draft per conversation.
 */
export declare class DraftsMigration extends SqlMigration {
  /**
   * Uses the fixed drafts migration id.
   */
  public constructor();

  /**
   * Creates the drafts table, keyed by its conversation.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * Additive schema for teammates and conversation memberships.
 */
export declare class TeammatesMigration extends SqlMigration {
  /**
   * Uses the fixed teammates migration id.
   */
  public constructor();

  /**
   * Creates both tables, membership foreign keys and lookup indexes.
   */
  public override apply(builder: MigrationBuilder): void;
}

/**
 * One pending reply with the provider and role snapshot and cancellation state, and the message it answers.
 */
export declare class ReplyWork {
  /**
   * The provider captured at send time.
   */
  public readonly provider: Provider | null;
  /**
   * The role captured at send time.
   */
  public readonly instructions: string | null;
  /**
   * The message this reply answers: the person's message, or the teammate's reply that mentioned it.
   */
  public readonly trigger: Message;
  /**
   * Approval and cancellation ownership for this reply.
   */
  public readonly run: ActiveRun;
  /**
   * The turn the provider began on its own that this reply shows, or `null` for a reply to a message.
   */
  public readonly wake: WakeTurn | null;

  /**
   * Captures the immutable inputs and creates reply cancellation state.
   */
  public constructor(message: Message, provider: Provider | null, instructions: string | null, trigger: Message, hop: number, wake?: WakeTurn | null,
    chain?: string | null, continued?: Message | null, turns?: number);

  /**
   * The same work before it starts, with its reply marked as one whose answer another chat waits for (`Message.isAwaited`).
   * @returns The marked work.
   */
  public withAwaited(): ReplyWork;

  /**
   * The reply as it was when its turn began, or the pending one before that; its identity is fixed before any participant runs.
   */
  public get message(): Message;

  /**
   * How deep in its chain this reply is: 0 for a reply to the person's message, one more for each mention or send that led to it, the deepest
   * of the hand-offs it joined, and for a wake's turn the depth of the turn that sent and waited.
   */
  public get hop(): number;

  /**
   * Where this reply stands among the waiting replies to other chats' messages and the ready wakes of its chat: its message's number, or for a
   * wake's reply the number the chat's next message had when the wake became ready.
   */
  public get place(): number;

  /**
   * How many turns led to this one along its chain's path, counting itself: 1 for a reply to the person's message, one more for each mention,
   * send or wake, and the most of the hand-offs it joined; `hop` and one unless the constructor says otherwise.
   */
  public get turns(): number;

  /**
   * The reply's provenance: the kind it was asked of, and its provider.
   * @throws ServiceException `Internal` when the reply's message holds no provenance.
   */
  public get provenance(): Provenance;

  /**
   * The other teammates' replies that handed work to this reply's teammate before it started, in the order they ended.
   */
  public get handOffs(): readonly Message[];

  /**
   * The replies this reply stands in for, as when another teammate's reply ran out of usage and handed its message to this one, with what they
   * stood in for and the hand-offs they had joined; a hand-off check reads their teammates' modes as the senders'.
   */
  public get standsFor(): readonly Message[];

  /**
   * The replies whose turn sent the message this reply answers from another chat, with what they stood in for, the hand-offs they had joined and
   * the replies that sent their own message; a hand-off check reads their teammates' modes as the senders', as it does a hand-off's.
   */
  public get sentBy(): readonly Message[];

  /**
   * Whether the reply's participant has started its turn.
   */
  public get isStarted(): boolean;

  /**
   * Whether the reply has ended: its turn ran, or it was cancelled before it started.
   */
  public get isEnded(): boolean;

  /**
   * Settles once the reply has ended.
   */
  public get ended(): Promise<void>;

  /**
   * The teammates this reply's turn has sent a message to with its sender token, in any chat: those the message starts.
   * A mention of one of them in the reply hands nothing off, since the reply reports the send.
   */
  public get sentTo(): ReadonlySet<string>;

  /**
   * Takes the new sequences of the reply, of the message it answers and of its place after a move in its chat.
   * @param moved The move, of any chat.
   */
  public renumber(moved: MovedMessages): void;

  /**
   * Joins a hand-off from another teammate's reply before this reply starts, so that it answers both, and keeps the longer chain.
   * @param handOff The handing reply, with its mentions.
   * @param hop The hand-off's chain length: the handing reply's `hop` and one.
   * @param turns The hand-off's turns: the handing reply's `turns` and one; `hop` and one by default.
   */
  public join(handOff: Message, hop: number, turns?: number): void;

  /**
   * Records that this reply stands in for an outgoing one, as a usage hand-off does, so that the outgoing teammate's mode, and those it stood in
   * for or had joined, still bound what this reply may start in without asking.
   * @param outgoing The reply whose message this one answers instead.
   */
  public standIn(outgoing: ReplyWork): void;

  /**
   * Records that the message this reply answers was sent from another chat by a teammate's turn, so that the sending teammate's mode, and those
   * its reply stood in for, had joined or was sent by, bound what this reply may start in without asking, as a hand-off's does.
   * @param origin The sending reply.
   */
  public sendFrom(origin: ReplyWork): void;

  /**
   * The urgent messages of other teammates that this reply read while it ran, in the order it read them.
   */
  public get takenIn(): readonly Message[];

  /**
   * Records that this running reply read another teammate's urgent message, so that it keeps the longer chain, and the sending teammate's mode
   * bounds what this reply may start in without asking.
   * @param urgent The waiting reply the message would have started, which never runs.
   */
  public takeIn(urgent: ReplyWork): void;

  /**
   * Gives this reply another `place`, as a wake's reply keeps the one the wake took when it became ready.
   * @param place The number to stand at.
   */
  public moveToPlace(place: number): void;

  /**
   * Adds the teammates a send with this reply's sender token went to.
   * @param teammateIds The teammates the send starts.
   */
  public recordSend(teammateIds: readonly string[]): void;

  /**
   * Marks the reply's turn as started.
   */
  public start(): void;

  /**
   * Makes `message` the running reply, so whoever reads it shows and stops it as one while its turn is still prepared.
   * @param startedAt When the turn began.
   */
  public beginTurn(startedAt: string): void;

  /**
   * Marks the reply as ended and settles `ended`; ending it again changes nothing.
   */
  public end(): void;
}

/**
 * Checks a teammate's chat settings against what its provider's model list offers.
 */
export declare class OfferedSettings {
  /**
   * Gives the reason a provider doesn't take the settings, or `null` when it does or its list can't tell: a model the list doesn't name, an effort
   * that model's levels don't name, or a speed it doesn't offer, where the model is the one set, else the teammate's own, else the list's default.
   * An effort or speed the settings leave out is the teammate's own, and the reason says so. A partial or empty list, and a teammate's own model
   * the list doesn't name, check nothing.
   * @param provider The provider's label, for the reason.
   * @param list The provider's model list.
   * @param ownModel The teammate's own model, or `null` for the provider's default.
   * @param settings The settings to check.
   * @param ownEffort The teammate's own effort, which fills in an effort the settings leave out; none by default.
   * @param ownSpeed The teammate's own speed, which fills in a speed the settings leave out; none by default.
   * @returns The reason, which names what the provider offers, or `null`.
   */
  public static refusalOf(provider: string, list: ProviderModelList, ownModel: string | null, settings: ChatMemberSettings, ownEffort?: string | null,
    ownSpeed?: string | null): string | null;
  /**
   * Gives the setting a provider doesn't take and why, as `refusalOf` does, or `null` when it takes them or its list can't tell.
   * A model matches the list by its id or the name it resolves to.
   * @param provider The provider's label, for the reason.
   * @param list The provider's model list.
   * @param ownModel The teammate's own model, or `null` for the provider's default.
   * @param settings The settings to check.
   * @param ownEffort The teammate's own effort, which fills in an effort the settings leave out; none by default.
   * @param ownSpeed The teammate's own speed, which fills in a speed the settings leave out; none by default.
   * @returns The refused setting's field, `model`, `effort` or `speed`, with the reason, or `null`.
   */
  public static settingRefusalOf(provider: string, list: ProviderModelList, ownModel: string | null, settings: ChatMemberSettings, ownEffort?: string | null,
    ownSpeed?: string | null): SettingRefusal | null;
}

/**
 * A setting a provider doesn't take: the setting's field, and why, naming what the provider offers.
 */
export declare class SettingRefusal {
  /**
   * The refused setting's field: `model`, `effort` or `speed`.
   */
  public readonly field: string;
  /**
   * Why the provider doesn't take it, naming what it offers.
   */
  public readonly reason: string;
  /**
   * Creates a validated immutable value.
   * @param field The refused setting's field.
   * @param reason Why the provider doesn't take it.
   * @throws ArgumentException when `field` or `reason` are blank.
   */
  public constructor(field: string, reason: string);
}

/**
 * The provider and shared MCP servers a run launches with.
 */
export declare class LaunchServers {
  /** The provider to launch on, with its own servers off for a read-only run, or `null` for none. */
  public readonly provider: Provider | null;
  /** The shared MCP servers, with their notes and values; none for a read-only run. */
  public readonly shared: SharedMcpSelection;

  /**
   * @param provider The provider to launch on, or `null` for none.
   * @param shared The shared MCP servers.
   */
  public constructor(provider: Provider | null, shared: SharedMcpSelection);
}

/**
 * The one place that decides whether a mode may run: every point where a provider is about to use a mode asks it, with the exact mode it will use.
 */
export declare class ModeGate {
  /**
   * Creates the gate.
   * @param adapterOf Gives the adapter of a kind.
   * @param ceilingOfAsync Gives the ceiling the item's teammate allows now, or `null` when the item has no teammate.
   */
  public constructor(adapterOf: (kind: string) => IProviderAdapter, ceilingOfAsync: (item: ModeGateItem) => Promise<ModeGateCeiling | null>);

  /**
   * Checks an item's mode against its teammate's ceiling now.
   * A mode the kind doesn't list is refused, an item that should plan first and doesn't is refused, and the kind's plan mode always passes.
   * @param item The item.
   * @returns The refusal, or `null` when the mode passes.
   */
  public passAsync(item: ModeGateItem): Promise<string | null>;

  /**
   * Gives the path a decision on an approval card goes through: `PlanExit` for the kind's `planExitKind` card, `ApprovalDecision` for any other.
   * @param kind The kind running the turn.
   * @param nativeKind The card's native kind.
   * @returns The path.
   */
  public decisionPathOf(kind: string, nativeKind: string): ModeGatePath;

  /**
   * Checks an item like {@link ModeGate.passAsync}, and for an ask or a send also refuses, without stopping the run, when the teammate's mode only reads.
   * A check that read the settings while they changed runs again.
   * @param item The item.
   * @returns The verdict.
   */
  public verdictAsync(item: ModeGateItem): Promise<ModeGateVerdict>;

  /**
   * Notes that a teammate's mode, or a chat's, changes, so checks that read the settings before it run again.
   * @param teammateId The teammate, or `null` for a change of the whole chat.
   * @param chatId The chat, or `null` for every chat.
   */
  public changed(teammateId: string | null, chatId: string | null): void;

  /**
   * Notes that the person turns a chat's Plan first on.
   * @param chatId The chat.
   */
  public planFirst(chatId: string): void;

  /**
   * How many times Plan first was turned on, over all chats.
   */
  public get planVersion(): number;

  /**
   * Tells whether the person turned a chat's Plan first on after a decision.
   * @param chatId The chat.
   * @param version The {@link ModeGate.planVersion} when the decision arrived.
   * @returns `true` only for a later request of that chat.
   */
  public plansAgainSince(chatId: string, version: number): boolean;

  /**
   * The version of an item's teammate and chat, which changes with every change {@link ModeGate.changed} notes.
   * @param item The item.
   * @returns The version.
   */
  public generationOf(item: ModeGateItem): string;
}

/**
 * What {@link ModeGate} decides for an item.
 */
export declare class ModeGateVerdict {
  /**
   * The refusal, or `null` when the item passes.
   */
  public readonly refusal: string | null;
  /**
   * Whether the refusal stops the run, rather than only the ask or send.
   */
  public readonly stops: boolean;
  /**
   * The generation of the teammate's and chat's modes the check read, or empty when nothing was checked.
   */
  public readonly generation: string;

  /**
   * Creates the verdict.
   * @param refusal The refusal, or `null` when the item passes.
   * @param stops Whether the refusal stops the run.
   * @param generation The generation the check read, or empty when nothing was checked.
   */
  public constructor(refusal: string | null, stops: boolean, generation?: string);
}

/**
 * What {@link ModeGate} checks: the reply, the kind that will run it and the exact mode that kind will use.
 */
export declare class ModeGateItem {
  /**
   * Where the check comes from.
   */
  public readonly path: ModeGatePath;
  /**
   * The reply.
   */
  public readonly reply: Message;
  /**
   * The kind that will run it.
   */
  public readonly kind: string;
  /**
   * The mode the kind will use, or its working mode while it plans first; `null` for the kind's default.
   */
  public readonly mode: string | null;
  /**
   * Whether the reply plans first.
   */
  public readonly planning: boolean;
  /**
   * Whether the reply planned first and has left its plan mode since the person approved the plan; Plan first then no longer refuses it.
   */
  public readonly leftPlan: boolean;
  /**
   * The handed teammate whose own Plan first a helper's ask is checked against, or `null` for the reply's own.
   */
  public readonly planner: HelperPlanner | null;

  /**
   * Creates the item.
   * @param path Where the check comes from.
   * @param reply The reply.
   * @param kind The kind that will run it.
   * @param mode The mode the kind will use, or its working mode while it plans first; `null` for the kind's default.
   * @param planning Whether the reply plans first.
   * @param leftPlan Whether the reply planned first and has left its plan mode since the person approved the plan.
   * @param planner The handed teammate whose own Plan first the check reads for a helper's ask, or `null` (the default) for the reply's.
   */
  public constructor(path: ModeGatePath, reply: Message, kind: string, mode: string | null, planning: boolean, leftPlan?: boolean,
    planner?: HelperPlanner | null);
}

/**
 * A handed teammate's own planning, which {@link ModeGate} reads for that helper's asks instead of the reply's.
 */
export declare class HelperPlanner {
  /**
   * The handed teammate's id, whose Plan first is read.
   */
  public readonly teammateId: string;
  /**
   * The kind the helper runs on.
   */
  public readonly kind: string;
  /**
   * Whether the helper plans first.
   */
  public readonly planning: boolean;

  /**
   * Creates the planner.
   * @param teammateId The handed teammate's id.
   * @param kind The kind the helper runs on.
   * @param planning Whether the helper plans first.
   */
  public constructor(teammateId: string, kind: string, planning: boolean);
}

/**
 * What a teammate allows now, for {@link ModeGate}.
 */
export declare class ModeGateCeiling {
  /**
   * The teammate's name, for the refusal.
   */
  public readonly teammate: string;
  /**
   * The level of the teammate's own mode now.
   */
  public readonly level: number;
  /**
   * Whether the chat plans first for the teammate on the item's kind.
   */
  public readonly plansFirst: boolean;
  /**
   * The teammate's own kind, or null when TeamRun no longer has it.
   */
  public readonly ownKind: string | null;
  /**
   * The mode the teammate runs in on its own kind now.
   */
  public readonly ownMode: string | null;

  /**
   * Creates the ceiling.
   * @param teammate The teammate's name.
   * @param level The level of the teammate's own mode now.
   * @param plansFirst Whether the chat plans first for the teammate on the item's kind.
   * @param ownKind The teammate's own kind, or null when TeamRun no longer has it.
   * @param ownMode The mode the teammate runs in on its own kind now.
   */
  public constructor(teammate: string, level: number, plansFirst: boolean, ownKind: string | null, ownMode: string | null);
}

/**
 * How far a mode lets a run go, by the levels the hand-off check uses: read-only, asks before edits, edits unasked and unrestricted.
 * It also translates a teammate's mode to another kind's mode for a Sustain fallback, by what the mode allows and never by its id.
 */
export declare class ModeLevels {
  /**
   * The level of a mode by its marks.
   * @param mode The mode, or `null` when there is none.
   * @param unknown The level for no mode, or for a mode with none of the marks.
   * @returns The level.
   */
  public static of(mode: ProviderMode | null, unknown: number): number;

  /**
   * The mode with the highest level at or under a level, counting a mode with none of the marks as unrestricted.
   * @param modes The modes to choose from.
   * @param level The highest level allowed.
   * @returns The first such mode, or `null` when none is at or under the level.
   */
  public static highestUpTo(modes: readonly ProviderMode[], level: number): ProviderMode | null;

  /**
   * The level of an adapter's mode; a mode with none of the marks asks before edits.
   * @param adapter The adapter whose modes the id names.
   * @param id The mode, or `null` for the adapter's default.
   * @returns The level, or read-only when the adapter doesn't list the mode.
   */
  public static levelOf(adapter: IProviderAdapter, id: string | null): number;

  /**
   * The mode of another kind that stays within a ceiling: one at the highest level at or under it, the adapter's default first.
   * The adapter's plan mode is never chosen.
   * @param adapter The adapter of the kind to run on.
   * @param ceiling The highest level the run may have.
   * @returns The mode's id, or `null` when none stays within the ceiling.
   */
  public static translate(adapter: IProviderAdapter, ceiling: number): string | null;

  /**
   * Whether a mode is one the adapter lists, isn't its plan mode, and stays within a ceiling.
   * @param adapter The adapter whose modes the id names.
   * @param id The mode, or `null` for the adapter's default.
   * @param ceiling The highest level the run may have.
   * @returns Whether the mode may run.
   */
  public static allows(adapter: IProviderAdapter, id: string | null, ceiling: number): boolean;
}

/**
 * What a read-only run may launch with: a reply turn whose mode only reads or that plans first, a Helper such a turn starts, and every Explorer.
 * Such a run gets no shared MCP servers, and its provider's own are turned off where its launch can; otherwise the provider's own Plan or
 * read-only mode, which every read-only run is in, is trusted to keep them from changing things.
 */
export declare class ReadOnlyLaunch {
  /**
   * The one test of whether a run only reads, which both the launch and the TeamRun tools a turn is offered go by.
   * @param mode The mode the run is in, or `null` for none.
   * @param planning Whether the run plans first and its plan isn't approved yet.
   * @returns `true` while it plans first, whatever its plan mode says, or when its mode is marked read-only.
   */
  public static readsOnly(mode: ProviderMode | null, planning: boolean): boolean;

  /**
   * Tells whether settings make a run read-only, by `readsOnly`.
   * @param requested The settings the run starts with.
   * @param adapter The adapter of their kind, whose modes say which only read.
   * @returns `true` when they plan first, or their mode, or else the adapter's default mode, is one the adapter marks read-only.
   */
  public static isReadOnly(requested: RequestedSettings, adapter: IProviderAdapter): boolean;

  /**
   * The mode a turn's TeamRun tools go by: a planning turn in a plan mode not marked read-only gets a read-only copy of it, so it is offered and
   * may call only the reads its launch was cut to.
   * @param mode The turn's mode, or `null` for none.
   * @param planning Whether the turn plans first and its plan isn't approved yet.
   * @returns The read-only copy, keeping the mode's id, name and description, when `readsOnly` says it only reads and the mode isn't marked so;
   * otherwise the mode itself.
   */
  public static toolModeOf(mode: ProviderMode | null, planning: boolean): ProviderMode | null;

  /**
   * The provider and shared MCP servers a run launches with, which every request builder takes from here: a read-only run gets its provider as a
   * copy with its own servers off, or as it is when it is `null` or they are already off, and no shared servers, without selecting any; any other
   * run gets the provider as it is and the servers the selection gives.
   * @param readOnly Whether the run is read-only, as `isReadOnly` tells or `true` for an Explorer.
   * @param provider The provider the run launches on: the parent's, or a named teammate's own.
   * @param selectAsync Selects the shared servers for that provider, called only when the run isn't read-only.
   * @returns The provider and the shared servers.
   */
  public static serversAsync(readOnly: boolean, provider: Provider | null,
    selectAsync: (provider: Provider | null) => Promise<SharedMcpSelection>): Promise<LaunchServers>;

  /**
   * The shared MCP servers a run that began in plan mode works with, once the person approved its plan; notes on the reply which were left out.
   * @param run The reply the run belongs to.
   * @param helper The Helper that planned, or `null` for the reply itself.
   * @param signal Ends the selection: it then gives none.
   * @param selectAsync Selects the servers, called only once the run has left its plan.
   * @returns The servers, or none while the run may not work, checked before and after the selection.
   */
  public static plannedServersAsync(run: ReplyRun, helper: string | null, signal: AbortSignal,
    selectAsync: () => Promise<SharedMcpSelection>): Promise<SharedMcpSelection>;

  /**
   * The provider a read-only run launches on, which `serversAsync` gives it and a background wake is checked against.
   * @param provider The provider the run launches on, or `null` for the kind's usual one.
   * @returns A copy with its own servers off, or the provider as it is when it is `null` or they are already off.
   */
  public static providerOf(provider: Provider | null): Provider | null;
}

/**
 * Builds capped participant context from existing message history without a stored read cursor.
 */
export declare class ParticipantContext {
  /**
   * Uses the existing message paging boundary, the teammates for the names that mention tokens are written with, and the conversations
   * for the title of the chat a message from another chat came from. The instruction edits, when given, replace the default texts of the
   * omitted-context, continued and summary notes it writes. The flags, when given, put the answering teammate's open flags of the chat
   * after a person's message, except after a slash command.
   */
  public constructor(messages: IMessagesService, teammates: ITeammatesService, chats: IChatsService, instructions?: InstructionEditStore | null,
    flags?: PersonFlagStore | null);

  /**
   * Returns the current question with intervening context, or a first-join transcript when the session is fresh. Each mention token in a
   * message is written as `@` and the teammate's current full name, the name the message stored when the teammate is gone, or else the
   * token's label. An earlier message from another chat names the teammates whose replies answered it, so that a teammate reads it as sent
   * to them, with the reader as `you` and named only beside others. A teammate that another teammate's reply hands work to gets a close that
   * names that teammate and quotes the parts of the reply addressed to it: from each line that addresses it to the next line that addresses
   * anyone, or the whole reply when no line addresses it. A close that quotes the whole reply leaves it out of the transcript above, and a
   * prompt with no other new message is the close alone. A message steered into a reply of the session it resumes is left out, whatever
   * waited or ran since, as the provider has it.
   * @param handOffs The other teammates' replies that handed work to this reply's teammate before it started, each closing the
   * prompt in the same way.
   */
  public createAsync(reply: Message, sent: Message, nativeSessionId: string | null, forked?: boolean, handOffs?: readonly Message[]): Promise<string>;

  /**
   * Returns the first prompt of a new session that a Sustain move starts: the chat before the reply, or before the reply a continuation goes
   * on from, after the teammate's last session reset before the reply, so a reset that lands after the continued reply leaves no earlier history,
   * chosen by `Handover.build` within the target's window, each message with its author, a tool call as one line and a long result
   * cut by `Handover.cut`; then the message it answers, the closes `createAsync` writes, and for a continuation what the failed reply wrote, whole; a hand-off
   * quoted whole in its close is left out of the history, its tool calls and results with it, since the close carries only its text, and the
   * window leaves room for the opening line and the closes.
   * @param reply The reply the prompt is for.
   * @param sent The message it answers.
   * @param continued The reply that stopped at a usage limit, which a continuation goes on from, or null.
   * @param handOffs The other teammates' replies that handed work to this reply's teammate before it started.
   * @param windowTokens The target's window, or null when no reply on its provider's kind and model reported one.
   * @param instructions The teammate's instructions, which the window leaves room for.
   * @param summary The summary of the chat and who wrote it, or null; what it carried names it and the messages it covers; with it, the history is the chat's first message, the summary,
   * and the messages from the last reply of the teammate's, the continued one included, that holds a compaction note of its own, not a
   * sub-agent's, on.
   * @returns The prompt with what it carried, or null when even the handover's left-out line doesn't fit.
   */
  public createHandoverAsync(reply: Message, sent: Message, continued: Message | null, handOffs: readonly Message[], windowTokens: number | null,
    instructions: string | null, summary?: ChatSummary | null): Promise<HandoverPrompt | null>;

  /**
   * Builds the prompt of TeamRun's own summary of the chat a compaction covers, for a session whose provider's summary can't be read.
   * @param reply The reply the handover is for.
   * @param sent The message it answers, left out of the summary.
   * @param continued The reply that stopped at a usage limit, or null.
   * @param windowTokens The window of the entry the request runs on, or null.
   * @returns The prompt and the last sequence number the summary covers, before the point `compactedAsync` finds, with the prompt's chat chosen as a
   * handover's history is, to the window's budget; or null without a point, or when not even the left-out line fits.
   */
  public createSummaryPromptAsync(reply: Message, sent: Message, continued: Message | null, windowTokens: number | null): Promise<SummaryPrompt | null>;

  /**
   * Builds the prompt of TeamRun's own summary of the teammate's session after one of its replies, for a session TeamRun compacts itself. A message
   * whose reply by the teammate hasn't started is left out, since its own turn brings it.
   * @param reply The reply that ended, the last message the summary covers.
   * @param triggerId The message that asked for the compaction, left out of the summary, or null.
   * @param windowTokens The session's window.
   * @returns The prompt and the reply's sequence number, or null when not even the left-out line fits.
   */
  public createCompactionPromptAsync(reply: Message, triggerId: string | null, windowTokens: number): Promise<SummaryPrompt | null>;

  /**
   * Returns the texts of the chat up to a reply since the teammate's last compaction, that compaction's own summary first, to estimate how full its
   * session is. It leaves out the messages `createCompactionPromptAsync` leaves out.
   * @param reply The last message to take.
   */
  public transcriptSinceCompactionAsync(reply: Message): Promise<string>;

  /**
   * Whether a reply of the teammate's before the reply, or the continued reply itself, holds a compaction note of its own, not a sub-agent's,
   * so a handover asks for the session's summary only then.
   * @param reply The reply the handover is for.
   * @param continued The reply that stopped at a usage limit, or null.
   */
  public compactedAsync(reply: Message, continued: Message | null): Promise<boolean>;

  /**
   * Whether the reply's teammate had its session in the reply's chat reset after the reply that opened the session, by a divider later in the
   * chat, so a turn that was running when the reset landed doesn't save its session. A background task's reply goes on in the session of the
   * reply it continues, so that one's place counts.
   * @param messages The messages to read the chat's later dividers from.
   * @param reply The reply whose teammate's reset is looked for.
   * @param before Only dividers before this sequence count; every later one by default.
   * @param transaction The transaction to read in; none by default.
   */
  public static isResetSinceAsync(messages: IMessagesService, reply: Message, before?: number, transaction?: SqlTransaction): Promise<boolean>;

  /**
   * Whether the reply is a background task's that goes on in a session its teammate has left by a reset, so nothing of that session is saved.
   * @param messages The messages to read the reply's opener and the chat's later dividers from.
   * @param reply The reply to check.
   */
  public static isLeftByResetAsync(messages: IMessagesService, reply: Message): Promise<boolean>;

  /**
   * Whether the message is TeamRun's divider for a reset of the teammate's session, null for the default teammate.
   * @param message The message to check.
   * @param teammateId The teammate whose reset is looked for, or null for the default teammate.
   */
  public static isResetOf(message: Message, teammateId: string | null): boolean;
}
