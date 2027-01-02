/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Server } from "node:http";
import type { SQLOutputValue } from "node:sqlite";
import type { Readable, Writable } from "node:stream";

import type { OAuthClientInformationFull, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import type { JSONRPCMessage, MessageExtraInfo } from "@modelcontextprotocol/sdk/types.js";
import type { ICliCommandHandler, ICliPartContext, ICliSecrets } from "@noldova/desktop.cli";
import type { NotificationPost, WorkKind } from "@noldova/desktop.protocol";
import type {
  ClientClosure,
  EventChannel,
  IDailyBackupRepair,
  IMethodHandler,
  IModuleDailyBackup,
  IModuleDatabase,
  IModuleLog,
  IModuleSecrets,
  IModuleSettings,
  IModuleTrash,
  IPermissionAnswerer,
  IPermissionDetail,
  IPermissionsContext,
  IRuntimeFiles,
  IRuntimePart,
  IRuntimePartContext,
  IRuntimeWebViews,
  IToolDescriptor,
  IToolHandler,
  IToolsContext,
  MethodFailureException,
  Migration,
  NotificationHandle,
  PermissionDecision,
  PermissionQuestion,
  Registration,
  RequestContext,
  ToolCall,
  ToolContent,
  ToolFailure,
  ToolResult,
  ToolRisk,
  ToolSession,
  WorkItem
} from "@noldova/desktop.runtime";
import type { Exception } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader, JsonValue } from "@noldova/context.json";
import type {
  AppLook,
  AutomationCheck,
  AutomationFindings,
  AutomationMode,
  AutomationOrigin,
  AutomationPlace,
  ChatEngine,
  DatabaseContext,
  EventSubscription,
  IAcpAgentCatalog,
  IAppDescriptions,
  IAutomationWatcher,
  IAutomationEngine,
  IAutomationsService,
  ICommandStarter,
  IScratchTrash,
  ScratchTrashOutcome,
  IApprovalsService,
  IChatEngine,
  IChatsService,
  IEventListener,
  IEventSink,
  ILastingWorkSource,
  IBackgroundReader,
  IClock,
  IHeldTime,
  ILog,
  IOpenedFile,
  IOrganizationService,
  IOutsideMessages,
  IPermissionAsker,
  IPreparedCommand,
  IMessagesService,
  IProjectsService,
  IProviderApiKeys,
  IProvidersService,
  IRememberedAppGrants,
  ISenderCommands,
  ISenderSends,
  ISenderTokens,
  ISharedMcpAccountConsent,
  ISharedMcpAccounts,
  ISharedMcpSecrets,
  ISharedMcpSignIn,
  ITeammatesService,
  ITimer,
  IProviderUpdateNotices,
  IToolUpdateChecks,
  IProviderUpdateSettings,
  ProviderUpdateChoice,
  QuietTime,
  SpaceMove,
  ITurnToolSession,
  ITurnToolSessions,
  IWindowsService,
  KnownDrives,
  ProviderKindRegistry,
  RememberedAppGrant,
  RequestDispatcher,
  RunningReply,
  SharedMcpAccess,
  TeammateCommand,
  ToolCallRecord,
  IPushRemotes,
  OwedRemovalStore,
  PushRemote,
  StoppedBackupStore
} from "@noldova/teamrun.core";
import type { DataRecord, DataSource } from "@noldova/context.data";
import type { SqlConnection, SqlDialect, SqlProvider, SqlQuery, SqlSession, SqlTransaction } from "@noldova/context.data.sql";
import type {
  AttachmentInput,
  Automation,
  AutomationEventKind,
  AutomationWatch,
  AutomationRule,
  Chat,
  ChatWork,
  CreatedPullRequest,
  Event,
  IMcpTransport,
  McpToolCallParams,
  McpToolListParams,
  MessageAttachment,
  MessageDetail,
  MessageSendParams,
  MethodName,
  OutsideConnection,
  PageAuthor,
  Provider,
  ProviderModelList,
  ServedCall,
  SharedMcpAccount,
  UrgentDelivery,
  WaitingMessagesTaken,
  WindowIdParams
} from "@noldova/teamrun.protocol";
import type { ExecutableLocator, IProcessStarter, ProcessCommand, ProcessOrigin, StartedProcess } from "@noldova/teamrun.providers";
import type { RuntimeTerminalOwners } from "@noldova/terminal.protocol";

/**
 * The base of every exception the runtime package throws, which its callers catch as one.
 */
export declare abstract class RuntimeException extends Exception {
  /**
   * Initializes the exception.
   * @param message What went wrong.
   * @param cause The error that caused it, if any.
   */
  protected constructor(message: string, cause?: unknown);
}

/**
 * Noldova Desktop refused to start a program with a value that isn't an `Error`, which this exception carries as its cause.
 */
export declare class ProcessNotStartedException extends RuntimeException {
  /**
   * The exception's name, `"ProcessNotStartedException"`, which the class sets itself so that it stays the same in a minified build.
   */
  public override readonly name: string;
  /**
   * The file name of the program Noldova Desktop refused to start.
   */
  public readonly program: string;

  /**
   * Initializes the exception, with its message naming the program.
   * @param program The file name of the program Noldova Desktop refused to start.
   * @param cause The value the start was refused with.
   */
  public constructor(program: string, cause: unknown);
}

/**
 * The answer of the tool that opened a pull request can't be read as one, so the pull request isn't kept for the chat.
 */
export declare class CreatedPullRequestUnreadException extends RuntimeException {
  /**
   * The exception's name, `"CreatedPullRequestUnreadException"`, which the class sets itself so that it stays the same in a minified build.
   */
  public override readonly name: string;

  /**
   * Initializes the exception.
   * @param message What of the answer couldn't be read.
   */
  public constructor(message: string);
}

/**
 * TeamRun's runtime part cannot do what was asked in its state.
 */
export declare class RuntimePartException extends RuntimeException {
  /**
   * The exception's name, `"RuntimePartException"`, which the class sets itself so that it stays
   * the same in a minified build.
   */
  public override readonly name: string;

  /**
   * Initializes the exception.
   * @param message Why.
   */
  public constructor(message: string);
}

/**
 * An installed app as computer use describes it.
 */
export interface IComputerUseAppDescription {
  /**
   * The app's name, as the person knows it.
   */
  readonly name: string;

  /**
   * The app's icon as a square PNG, or `null` when it couldn't be read.
   */
  readonly icon: Uint8Array | null;
}

/**
 * The GitHub module's answer while signed in.
 */
export interface IGitHubGrant {
  /** The token the GitHub module's sign-in holds; never logged, kept or shown. */
  readonly token: string;
  /** The signed-in account's login. */
  readonly login: string;
}

/**
 * The GitHub module's answer when it can't give a token.
 */
export interface IGitHubRefusal {
  /** Why, in words the person can act on. */
  readonly reason: string;
}

/**
 * The GitHub module's access service, `git-github.access`, as TeamRun calls it: the signed-in token with its login, or why there is none.
 */
export interface IGitHubAccess {
  /**
   * Answers the token the GitHub module's sign-in holds, with the account's login, or the reason it can't.
   * @param signal Withdraws the call.
   */
  accessAsync(signal: AbortSignal): Promise<IGitHubGrant | IGitHubRefusal>;
  /**
   * Answers the token of the account that reaches a repository, when the person keeps several; absent from a GitHub module older than that.
   * @param repository The repository's host and path, and the folder of its checkout.
   * @param signal Withdraws the call.
   */
  accessForAsync?(repository: GitHubRepositoryQuery, signal: AbortSignal): Promise<IGitHubGrant | IGitHubRefusal>;
}

/**
 * A remote's address as the Git module reads it.
 */
export interface IGitRemoteAddress {
  /** The address's host, such as `github.com`, or `null` when it has none, as a local folder's. */
  readonly host: string | null;
  /** The repository's path on the host, such as `noldova-com/teamrun`, or `null` when it has none. */
  readonly path: string | null;
}

/**
 * The Git module's reads, `git.repositories`, as TeamRun calls them; the Git module's `GitRepositories` answers it.
 */
export interface IGitRepositories {
  /**
   * Reads the messages of the commits a push brought to a remote branch; missing in a Git module that doesn't give them.
   * @param folder The folder.
   * @param remote The remote's name, such as `origin`.
   * @param branch The branch's name on the remote.
   * @param commit The pushed commit.
   * @param signal Withdraws the call.
   * @param previous The commit the branch was at before the push, whose commits are left out, or `null` for a push that made the branch.
   * @returns The messages, or `null` when the repository doesn't hold one of the commits.
   */
  readPushedMessagesAsync?(folder: string, remote: string, branch: string, commit: string, signal: AbortSignal,
    previous: string | null): Promise<readonly string[] | null>;
  /**
   * Reads one remote of the repository that holds a folder.
   * @param folder The folder.
   * @param name The remote's name, such as `origin`.
   * @param signal Withdraws the call.
   * @returns The remote's host and path, each `null` when its address has none, or `null` when the repository has no remote of that name.
   */
  readRemoteAsync(folder: string, name: string, signal: AbortSignal): Promise<IGitRemoteAddress | null>;
}

/**
 * The repository a GitHub account is asked for: its host and path, and the folder of its checkout, whose remote names the account Git already uses there.
 */
export declare class GitHubRepositoryQuery {
  public readonly host: string;
  public readonly path: string;
  public readonly folder: string;
  public constructor(host: string, path: string, folder: string);
}

/**
 * Computer use's apps service, `computer-use.apps`, as TeamRun calls it.
 */
export interface IComputerUseApps {
  /**
   * Describes an app by the identity a remembered grant names.
   * @param identity The app's identity: a program's path on Windows, a bundle identifier on macOS.
   * @param signal Aborts the description.
   * @returns The description, or `null` while computer use is off, when no installed app has the identity, when it fails or after its
   * time limit.
   */
  describeAsync(identity: string, signal: AbortSignal): Promise<IComputerUseAppDescription | null>;
}

/**
 * What TeamRun's MCP endpoint serves: the provider sessions' tokens it accepts, and the tools of the turn each token was issued for.
 */
export interface IMcpEndpointHost {
  /**
   * Checks a token a request presents.
   * @param token The bearer token.
   * @returns Whether TeamRun issued it to a provider session whose turn is still open, or kept it for a provider session between turns,
   * and it hasn't expired or been revoked.
   */
  acceptsSessionTokenAsync(token: string): Promise<boolean>;

  /**
   * Lists the tools of the token's turn, from its open tool session.
   * @param params The token.
   * @param signal Stops the listing.
   * @returns The tools.
   */
  listMcpToolsAsync(params: McpToolListParams, signal?: AbortSignal): Promise<readonly JsonObject[]>;

  /**
   * Calls a tool in the token's turn.
   * @param params The token, the tool's name and its arguments.
   * @param signal Stops the call.
   * @returns The tool's result.
   */
  callMcpToolAsync(params: McpToolCallParams, signal?: AbortSignal): Promise<JsonObject>;
}

/**
 * The MCP SDK's server transport as TeamRun's transport wraps it.
 */
export interface IMcpSdkTransport {
  /**
   * Takes each message the transport receives; the wrapping transport sets it.
   */
  onmessage: ((message: JSONRPCMessage, extra?: MessageExtraInfo) => void) | undefined;

  /**
   * Called when the transport closes; the wrapping transport sets it.
   */
  onclose: (() => void) | undefined;

  /**
   * Starts the transport.
   */
  start(): Promise<void>;

  /**
   * Sends a message.
   * @param message The message.
   */
  send(message: JSONRPCMessage): Promise<void>;

  /**
   * Closes the transport.
   */
  close(): Promise<void>;
}

/**
 * Builds the providers the runtime part offers.
 */
export interface IProviderKindRegistryFactory {
  /**
   * Builds the registry of providers.
   * @param productVersion The app's version, which the providers report to their programs.
   * @param dataDirectory The module's folder, where the providers keep their profiles.
   * @param starter Starts the providers' programs.
   * @param log Where a provider writes what the person can't see otherwise, such as a model listing that failed; none by default.
   * @param apiKeys Reads the API key a provider runs on, for the providers whose tool takes one; none by default.
   * @param readStepLimit The most steps one Claude reply may take, read as each reply starts, or `null` for no limit; 400 steps by default.
   * @param timer Waits for the ACP providers' answers; Node's timers by default.
   * @returns The registry.
   */
  create(productVersion: string, dataDirectory: string, starter: IProcessStarter, log?: ILog | null, apiKeys?: IProviderApiKeys | null,
    readStepLimit?: () => number | null, timer?: ITimer): ProviderKindRegistry;
  /**
   * The ACP agents' catalog over the same folder; without it the app has no ACP agents.
   */
  createAcpCatalog?(productVersion: string, dataDirectory: string, starter: IProcessStarter, secrets: ISharedMcpSecrets, log?: ILog | null,
    timer?: ITimer): IAcpAgentCatalog;
}

/**
 * The app's windows as the outside sessions follow them: a window opening or closing, or the main process connecting or going.
 */
export interface IAppWindowChanges {
  /**
   * Listens for a change to the app's windows.
   * @param listener Called on each change.
   * @returns Stops the listening.
   */
  onChanged(listener: () => void): () => void;
}

/**
 * The chat pages that go when their chat is deleted.
 */
export interface IChatPages {
  /**
   * Removes a chat's pages.
   * @param chatId The deleted chat.
   */
  removeChatAsync(chatId: string): Promise<void>;
}

/**
 * Finds a chat by its id.
 */
export interface IChatLookup {
  /**
   * Finds a chat.
   * @param chatId The chat's id.
   * @returns The chat, or `null` when there is none.
   */
  findAsync(chatId: string): Promise<Chat | null>;
}

/**
 * The events a listener subscribes to.
 */
export interface IEventSubscriptions {
  /**
   * Subscribes a listener to every event.
   * @param listener The listener.
   * @returns The subscription, which ends it when disposed.
   */
  subscribe(listener: IEventListener): EventSubscription;
}

/**
 * The module's files, which a method reads a person's file through.
 */
export interface IFilesContext {
  /**
   * The files the person grants.
   */
  readonly files: IRuntimeFiles;
}

/**
 * The module's files with the log a method writes to.
 */
export interface ILoggingFilesContext extends IFilesContext {
  /**
   * The module's log.
   */
  readonly log: IModuleLog;
}

/**
 * What posting a notification needs: the module, its log and the post.
 */
export interface INotificationContext {
  /**
   * The module's id.
   */
  readonly moduleId: string;

  /**
   * The module's log.
   */
  readonly log: IModuleLog;

  /**
   * Posts a notification.
   * @param post The notification.
   * @returns The posted notification's handle.
   */
  postNotification(post: NotificationPost): NotificationHandle;
}

/**
 * Prepares a file the person opened as a message's attachment.
 */
export interface IOpenedAttachmentPreparer {
  /**
   * Prepares the attachment.
   * @param input The attachment's input.
   * @param source The opened file.
   * @returns The attachment.
   */
  prepareOpenedAttachmentAsync(input: AttachmentInput, source: IOpenedFile): Promise<MessageAttachment>;
}

/**
 * Finds a provider by its id.
 */
export interface IProviderLookup {
  /**
   * Finds a provider.
   * @param providerId The provider's id.
   * @returns The provider, or `null` when there is none.
   */
  findAsync(providerId: string): Promise<Provider | null>;
}

/**
 * The replies running now, which the module's work waits for.
 */
export interface IReplyRuns {
  /**
   * How many replies are running.
   */
  readonly activeRunCount: number;

  /**
   * The replies running now, without the queued ones.
   */
  readonly runningReplies: readonly RunningReply[];

  /**
   * Calls a listener when a reply stops running, or other work that outlives a reply may have changed.
   * @param listener The listener.
   * @returns What removes the listener.
   */
  onLastingWorkChanged(listener: () => void): () => void;

  /**
   * Waits until no reply runs.
   */
  waitForIdle(): Promise<void>;
}

/**
 * The chats a window shows.
 */
export interface IShownChats {
  /**
   * Checks whether a window shows a chat.
   * @param chatId The chat's id.
   * @returns Whether a window shows it.
   */
  isShown(chatId: string): boolean;

  /**
   * Listens for a chat that a window starts showing.
   * @param listener Called with the chat's id.
   * @returns Stops the listening.
   */
  onShown(listener: (chatId: string) => void): () => void;
}

/**
 * Closes a chat's window.
 */
export interface IWindowCloser {
  /**
   * Closes the window.
   * @param params The window's id.
   */
  close(params: WindowIdParams): void;
}

/**
 * Begins the module's work that keeps the app from quitting.
 */
export interface IWorkContext {
  /**
   * Begins work.
   * @param description What the work is, as the person sees it.
   * @returns The work, which ends when disposed.
   */
  beginWork(description: string): WorkItem;
}

/**
 * Keeps the computer from idle sleep for the module.
 */
export interface IAwakeContext {
  /**
   * Asks to keep the computer from idle sleep.
   * @param reason Why, as the person sees it.
   * @returns The ask, which ends when disposed.
   */
  keepAwake(reason: string): WorkItem;
}

/**
 * The runtime part's canonical values.
 */
export declare class Resources {
  public static readonly acpAgentsFolderName: string;
  public static readonly acpRegistryFileName: string;
  public static readonly acpIconsFolderName: string;
  public static readonly acpInstallsFolderName: string;
  public static readonly acpRegistryTimeout: number;
  /** How long a request to a shared MCP server or its authorization server may take, in milliseconds. */
  public static readonly sharedMcpRequestTimeout: number;
  /** Why a shared MCP server's sign-in ended when the browser didn't come back in time. */
  public static readonly sharedMcpSignInTimedOut: string;
  /** Why a shared MCP server's sign-in ended when its answer's `state` wasn't the one sent. */
  public static readonly sharedMcpSignInStateMismatch: string;
  /** Why a shared MCP server's sign-in ended when its answer carried neither a code nor an error. */
  public static readonly sharedMcpSignInWithoutCode: string;
  /** Why a shared MCP server has no access token: no sign-in is saved for it. */
  public static readonly sharedMcpSignInMissing: string;
  /** Why a shared MCP server has no access token: it expired with no refresh token. */
  public static readonly sharedMcpSignInExpiredForGood: string;
  /** Why a shared MCP server has no access token: the server refused the refresh. */
  public static readonly sharedMcpRefreshRefused: string;
  /** Why a shared MCP server has no access token: the server refused a token without an expiry, with no refresh token. */
  public static readonly sharedMcpSignInRevoked: string;
  /** The page the browser shows once a sign-in is finished. */
  public static readonly sharedMcpSignedInPage: string;
  /** Why an attach was refused before the person was asked, with Core's reason. */
  public static formatAttachRefused(reason: string): string;
  /** The log line for a pull request a teammate opened whose answer couldn't be read, with why. */
  public static formatCreatedPullRequestUnread(reason: string): string;
  /** The log line for a pull request a teammate opened that the chat couldn't keep, with its page and why. */
  public static formatCreatedPullRequestUnkept(url: string, reason: string): string;
  /** Why a sign-in ended when the authorization server sent an error, with it. */
  public static formatSharedMcpSignInDenied(reason: string): string;
  /** Why a sign-in ended when its code couldn't be exchanged, with why. */
  public static formatSharedMcpSignInFailed(reason: string): string;
  /** Why a shared MCP server has no access token when its refresh failed, with why. */
  public static formatSharedMcpRefreshFailed(reason: string): string;
  /** The log line for background saves that couldn't start, with why. */
  public static formatBackgroundSavesNotStarted(reason: string): string;
  /** The log line for lasting work that couldn't be read, with why. */
  public static formatLastingWorkUnread(reason: string): string;
  /** The log line for waiting answers that couldn't be read, with why. */
  public static formatWaitingAnswersUnread(reason: string): string;
  /** The running work of a teammate's reply, such as "Alice is replying.". */
  public static formatReplyWork(teammate: string): string;
  /** The tray menu's row for a reply that waits for the person, such as "Alice waits for you in Release plan". */
  public static formatWaitingAnswer(teammate: string, chat: string): string;
  /** The log line for lasting work whose stop failed, with its description and why. */
  public static formatLastingWorkNotStopped(description: string, reason: string): string;
  /** The setting that turns outside sessions on, `teamrun.outsideSessions`. */
  public static readonly outsideSessionsSetting: string;
  /** The setting that names the outside endpoint's port, `teamrun.outsidePort`. */
  public static readonly outsidePortSetting: string;
  /** The setting that keeps the computer from idle sleep while teammates reply, `teamrun.preventSleep`, on unless set to `false`. */
  public static readonly preventSleepSetting: string;
  /** The outside endpoint's port when the setting names none, 47391. */
  public static readonly outsideDefaultPort: number;
  /** The secret that keeps the outside token, `teamrun.outsideToken`. */
  public static readonly outsideTokenSecret: string;
  /** The outside tool that lists the teammates. */
  public static readonly outsideListTool: string;
  /** The outside tool that lists the most recent chats. */
  public static readonly outsideChatsTool: string;
  /** The outside tool that sends a teammate a message. */
  public static readonly outsideSendTool: string;
  /** The outside tool that reads the replies. */
  public static readonly outsideReadTool: string;
  /** The most characters an outside message may hold, 20,000. */
  public static readonly outsideTextLimit: number;
  /** The most message ids one read may name, 50. */
  public static readonly outsideReadLimit: number;
  /** The most seconds one read may wait, 30. */
  public static readonly outsideWaitLimit: number;
  /** Why the outside endpoint refused a token. */
  public static readonly outsideTokenRefused: string;
  /** Why the sessions don't listen when the machine can't keep the token, or the secret call fails for no reason a module can act on. */
  public static readonly outsideTokenUnkept: string;
  /** The connection's note while the sessions listen with a new token, made because the kept one couldn't be decrypted. */
  public static readonly outsideTokenRemade: string;
  /** Why the sessions don't listen when the app has no device identity to keep the token for. */
  public static readonly outsideTokenNoDevice: string;
  /** Why a teammate refused an outside message while it answers an earlier one. */
  public static readonly outsideTeammateBusy: string;
  /** Why a chat refused an outside message while it answers an earlier one. */
  public static readonly outsideChatBusy: string;
  /** Why a send named no teammate the list gives. */
  public static readonly outsideTeammateRequired: string;
  /** Why a send's chat id isn't an id. */
  public static readonly outsideChatRequired: string;
  /** Why a send's text is missing or too long. */
  public static readonly outsideTextRequired: string;
  /** Why a send's `from` isn't text. */
  public static readonly outsideFromNotText: string;
  /** Why a read's message ids are missing or too many. */
  public static readonly outsideIdsRequired: string;
  /** Why a read's wait isn't a whole number from 0 to 30. */
  public static readonly outsideWaitOutOfRange: string;
  /** Why the outside endpoint refused a tool it doesn't have, with its name. */
  public static formatOutsideToolUnknown(name: string): string;
  /** Why the outside endpoint couldn't listen on a port, with the system's error code, if any. */
  public static formatOutsidePortFailure(port: number, code: string | null): string;
  /** The log line for outside sessions settings that couldn't be applied, with the failure's kind. */
  public static formatOutsideNotApplied(kind: string): string;
  /** The log line for an outside endpoint that couldn't listen on a port, with the failure's kind. */
  public static formatOutsideNotListening(port: number, kind: string): string;
  /** The log line for a shared MCP sign-in's callback listener that failed once listening, with the failure's kind. */
  public static formatSharedMcpCallbackFailed(kind: string): string;
  /** The log line for an attached file that couldn't be closed after its copy, with the failure's kind. */
  public static formatAttachmentNotClosed(kind: string): string;
  /** The client a tool's request to the part's methods names, `teamrun.tools`. */
  public static readonly toolsClient: string;
  /** The connection a tool's request to the part's methods names, 0, for none. */
  public static readonly toolsConnection: number;
  /** The start of every TeamRun tool's name, `teamrun_`. */
  public static readonly toolPrefix: string;
  /** Terminal's agent tools, which TeamRun's MCP server serves beside its own, by these exact names, and Codex runs without asking, since each asks the person for itself where it must. */
  public static readonly terminalTools: readonly string[];
  /** Computer use's tools as computer-use 0.0.12 declares them, which TeamRun's MCP server serves beside Terminal's, by these exact names, while computer use offers them, and Codex runs without asking, since computer use asks the person for itself before it controls the screen or an app. */
  public static readonly computerUseTools: readonly string[];
  /** The binding of a session's working folder for Terminal's tools, `terminal.folder`. */
  public static readonly terminalFolderBinding: string;
  /** The binding of the terminals the person shared with a session, `terminal.shared`. */
  public static readonly terminalSharedBinding: string;
  /** The binding of the owner a session's terminals take, `terminal.owner`: the chat's, `teamrun.chat/<id>`. */
  public static readonly terminalOwnerBinding: string;
  /** The Browser module's agent tools, which TeamRun's MCP server serves and its providers run without asking, since the module asks the person for itself by each call's risk. */
  public static readonly browserTools: readonly string[];
  /** The Git modules' agent tools, the Git module's eleven and the GitHub module's three, which TeamRun's MCP server serves and its providers run without asking, since each module asks the person for itself where it must. */
  public static readonly gitTools: readonly string[];
  /** The GitHub module's tool that opens a pull request, `git_github_pr_create`, whose answer the chat keeps. */
  public static readonly pullRequestCreateTool: string;
  /** Name of the answer's reference field: `reference`. */
  public static readonly referenceField: string;
  /** Name of the answer's page field: `url`. */
  public static readonly urlField: string;
  /** Name of the answer's changes field: `changes`. */
  public static readonly changesField: string;
  /** Name of the changes' head branch field: `headBranch`. */
  public static readonly headBranchField: string;
  /** Name of the reference's owner field: `owner`. */
  public static readonly ownerField: string;
  /** Name of the reference's repository field: `repository`. */
  public static readonly repositoryField: string;
  /** Name of the reference's number field: `number`. */
  public static readonly numberField: string;
  /** How long reading the address of a pushed clone's remote may take: 30 seconds. */
  public static readonly pushRemoteTimeout: number;
  /** Why pushed commits can't be read once the Git module is gone. */
  public static readonly gitMessagesGone: string;
  /** Why an opened pull request's answer can't be read: it has no text. */
  public static readonly createdPullRequestTextMissing: string;
  /** The binding of a session's working folder for the Git modules' tools, `git.folder`. */
  public static readonly gitFolderBinding: string;
  /** The binding of the Browser page a session drives, `page`: the chat's own, whose instance is the chat's id. */
  public static readonly browserPageBinding: string;
  /** The binding of the Browser workspace of a session's page, `profileKey`: the chat's project, or `teamrun-chats` outside projects. */
  public static readonly browserProfileBinding: string;
  /** The binding of the agent's name the Browser page shows while the agent acts, `agentName`: the teammate's. */
  public static readonly browserAgentBinding: string;
  /** The Browser module's code for a call whose page isn't open, `browser.viewClosed`, on which TeamRun opens the chat's page and calls again. */
  public static readonly browserViewClosedCode: string;
  /** The Browser's module code for a call bound to another workspace than its page's: `browser.unbound`. */
  public static readonly browserUnboundCode: string;
  /** How long, 250 ms, a Browser call waits before it is called again while the chat's page it opened isn't showing yet. */
  public static readonly pageShowStep: number;
  /** The panel of a chat's own Browser page, `Page`, which a panel tool's answer names as the chat's page. */
  public static readonly pagePanel: string;
  /** The start of a tool answer's origin, `teamrun:`. */
  public static readonly toolOriginPrefix: string;
  /** Noldova Desktop's failure code `Refused`. */
  public static readonly refusedFailure: string;
  /** MCP's content type for an image, `image`. */
  public static readonly mcpImageType: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly listProjectsTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly listChatsTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly listMessagesTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly listApprovalsTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly listProvidersTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly checkProviderTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly listTeammatesTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly readContentTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly readCutTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly openPanelTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly closePanelTool: string;
  /** The command-line command the tool of the same name runs. */
  public static readonly listProjectsCommand: string;
  /** The command-line command the tool of the same name runs. */
  public static readonly listChatsCommand: string;
  /** The command-line command the tool of the same name runs. */
  public static readonly listMessagesCommand: string;
  /** The command-line command the tool of the same name runs. */
  public static readonly listApprovalsCommand: string;
  /** The command-line command the tool of the same name runs. */
  public static readonly listProvidersCommand: string;
  /** The command-line command the tool of the same name runs. */
  public static readonly checkProviderCommand: string;
  /** The command-line command the tool of the same name runs. */
  public static readonly listTeammatesCommand: string;
  /** The command-line command the tool of the same name runs. */
  public static readonly readContentCommand: string;
  /** The command-line command the tool of the same name runs. */
  public static readonly readCutCommand: string;
  /** A tool argument's name, in snake case. */
  public static readonly projectIdArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly chatIdArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly panelArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly beforeArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly limitArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly pendingArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly providerIdArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly messageIdArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly pathArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly detailArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly offsetArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly lengthArgument: string;
  /** The command-line value a tool argument becomes. */
  public static readonly projectValue: string;
  /** The command-line value a tool argument becomes. */
  public static readonly chatIdValue: string;
  /** The command-line value a tool argument becomes. */
  public static readonly beforeValue: string;
  /** The command-line value a tool argument becomes. */
  public static readonly limitValue: string;
  /** The command-line value a tool argument becomes. */
  public static readonly pendingValue: string;
  /** The command-line value a tool argument becomes. */
  public static readonly providerIdValue: string;
  /** The command value that carries the calling teammate's id to `teamrun.listTeammates`: "caller". */
  public static readonly callerValue: string;
  /** The command-line value a tool argument becomes. */
  public static readonly messageIdValue: string;
  /** The command-line value a tool argument becomes. */
  public static readonly pathValue: string;
  /** The command-line value a tool argument becomes. */
  public static readonly detailValue: string;
  /** The command-line value a tool argument becomes. */
  public static readonly offsetValue: string;
  /** The command-line value a tool argument becomes. */
  public static readonly lengthValue: string;
  /** How many characters `teamrun_read_content` reads when its `length` is left out: 100,000, a part an agent reads in one go. */
  public static readonly readContentLength: number;
  /** A tool's title. */
  public static readonly listProjectsTitle: string;
  /** A tool's title. */
  public static readonly listChatsTitle: string;
  /** A tool's title. */
  public static readonly listMessagesTitle: string;
  /** A tool's title. */
  public static readonly listApprovalsTitle: string;
  /** A tool's title. */
  public static readonly listProvidersTitle: string;
  /** A tool's title. */
  public static readonly checkProviderTitle: string;
  /** A tool's title. */
  public static readonly listTeammatesTitle: string;
  /** A tool's title. */
  public static readonly readContentTitle: string;
  /** A tool's title. */
  public static readonly readCutTitle: string;
  /** A tool's title. */
  public static readonly openPanelTitle: string;
  /** A tool's title. */
  public static readonly closePanelTitle: string;
  /** A tool's description, for the agent. */
  public static readonly listProjectsDescription: string;
  /** A tool's description, for the agent. */
  public static readonly listChatsDescription: string;
  /** A tool's description, for the agent. */
  public static readonly listMessagesDescription: string;
  /** A tool's description, for the agent. */
  public static readonly listApprovalsDescription: string;
  /** A tool's description, for the agent. */
  public static readonly listProvidersDescription: string;
  /** A tool's description, for the agent. */
  public static readonly checkProviderDescription: string;
  /** A tool's description, for the agent. */
  public static readonly listTeammatesDescription: string;
  /** The name of the tool that reads the caller's own running settings. */
  public static readonly ownSettingsTool: string;
  /** Its title. */
  public static readonly ownSettingsTitle: string;
  /** Its description. */
  public static readonly ownSettingsDescription: string;
  /** Its refusal once the calling turn has ended. */
  public static readonly ownSettingsNoRunningTurn: string;
  /** A tool's description, for the agent. */
  public static readonly readContentDescription: string;
  /** A tool's description, for the agent. */
  public static readonly readCutDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly projectIdDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly chatIdDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly beforeDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly limitDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly pendingDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly providerIdDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly messageIdDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly contentPathDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly cutPathDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly detailDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly contentOffsetDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly cutOffsetDescription: string;
  /** A tool argument's description, for the agent. */
  public static readonly lengthDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly openPanelDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly closePanelDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly panelDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly panelChatIdDescription: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly openProjectTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly forgetProjectTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly createChatTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly renameChatTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly moveChatTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly archiveChatTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly unarchiveChatTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly deleteChatTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly giveIssueTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly addTeammateToChatTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly removeTeammateFromChatTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly attachChatFolderTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly addChatFolderTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly removeChatFolderTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly sendMessageTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly cancelRepliesTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly createTeammateTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly updateTeammateTool: string;
  /** The tool that moves teammates to another account of their Sustain list. */
  public static readonly moveTeammatesTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly deleteTeammateTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly organizationPlaceTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly messageReportTool: string;
  /** The name of the tool that resets a teammate's session in the caller's chat. */
  public static readonly resetSessionTool: string;
  /** The name of the tool that moves the running commands of a direct report's reply to the background. */
  public static readonly moveCommandTool: string;
  /** The name of the tool that sets the model, effort or speed a teammate uses in the caller's chat. */
  public static readonly setChatSettingsTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly readOrganizationTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly createOrganizationTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly renameOrganizationTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly moveOrganizationTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly deleteOrganizationTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly createUnitTypeTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly renameUnitTypeTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly deleteUnitTypeTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly createUnitTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly updateUnitTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly moveUnitTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly deleteUnitTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly placeTeammateTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly removeTeammateFromOrganizationTool: string;
  /** A tool's title. */
  public static readonly openProjectTitle: string;
  /** A tool's title. */
  public static readonly forgetProjectTitle: string;
  /** A tool's title. */
  public static readonly createChatTitle: string;
  /** A tool's title. */
  public static readonly renameChatTitle: string;
  /** A tool's title. */
  public static readonly moveChatTitle: string;
  /** A tool's title. */
  public static readonly archiveChatTitle: string;
  /** A tool's title. */
  public static readonly unarchiveChatTitle: string;
  /** A tool's title. */
  public static readonly deleteChatTitle: string;
  /** A tool's title. */
  public static readonly addTeammateToChatTitle: string;
  /** A tool's title. */
  public static readonly removeTeammateFromChatTitle: string;
  /** A tool's title. */
  public static readonly attachChatFolderTitle: string;
  /** A tool's title. */
  public static readonly addChatFolderTitle: string;
  /** A tool's title. */
  public static readonly removeChatFolderTitle: string;
  /** A tool's title. */
  public static readonly sendMessageTitle: string;
  /** A tool's title. */
  public static readonly cancelRepliesTitle: string;
  /** A tool's title. */
  public static readonly createTeammateTitle: string;
  /** A tool's title. */
  public static readonly updateTeammateTitle: string;
  /** The title of `teamrun_move_teammates`. */
  public static readonly moveTeammatesTitle: string;
  /** A tool's title. */
  public static readonly deleteTeammateTitle: string;
  /** A tool's title. */
  public static readonly organizationPlaceTitle: string;
  /** A tool's title. */
  public static readonly messageReportTitle: string;
  /** The title of `teamrun_reset_session`. */
  public static readonly resetSessionTitle: string;
  /** The title of `teamrun_move_command_to_background`. */
  public static readonly moveCommandTitle: string;
  /** The title of `teamrun_set_chat_settings`. */
  public static readonly setChatSettingsTitle: string;
  /** A tool's title. */
  public static readonly readOrganizationTitle: string;
  /** A tool's title. */
  public static readonly createOrganizationTitle: string;
  /** A tool's title. */
  public static readonly renameOrganizationTitle: string;
  /** A tool's title. */
  public static readonly moveOrganizationTitle: string;
  /** A tool's title. */
  public static readonly deleteOrganizationTitle: string;
  /** A tool's title. */
  public static readonly createUnitTypeTitle: string;
  /** A tool's title. */
  public static readonly renameUnitTypeTitle: string;
  /** A tool's title. */
  public static readonly deleteUnitTypeTitle: string;
  /** A tool's title. */
  public static readonly createUnitTitle: string;
  /** A tool's title. */
  public static readonly updateUnitTitle: string;
  /** A tool's title. */
  public static readonly moveUnitTitle: string;
  /** A tool's title. */
  public static readonly deleteUnitTitle: string;
  /** A tool's title. */
  public static readonly placeTeammateTitle: string;
  /** A tool's title. */
  public static readonly removeTeammateFromOrganizationTitle: string;
  /** A tool's description, which the teammate reads. */
  public static readonly openProjectDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly forgetProjectDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly createChatDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly organizationPlaceDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly messageReportDescription: string;
  /** The description of `teamrun_reset_session`. */
  public static readonly resetSessionDescription: string;
  /** The description of `teamrun_reset_session`'s `teammate_id`. */
  public static readonly resetTeammateIdDescription: string;
  /** The refusal of `teamrun_reset_session` when its turn has ended. */
  public static readonly resetNoRunningTurn: string;
  /** The description of `teamrun_move_command_to_background`. */
  public static readonly moveCommandDescription: string;
  /** The description of `teamrun_move_command_to_background`'s `chat_id`. */
  public static readonly moveCommandChatIdDescription: string;
  /** The refusal of `teamrun_move_command_to_background` when its turn has ended. */
  public static readonly moveCommandNoRunningTurn: string;
  /** The title of `teamrun_answer_person`. */
  public static readonly answerPersonTitle: string;
  /** The description of `teamrun_answer_person`. */
  public static readonly answerPersonDescription: string;
  /** The description of `teamrun_answer_person`'s `text`. */
  public static readonly answerPersonTextDescription: string;
  /** What `teamrun_answer_person` answers once the person has the text. */
  public static readonly answerPersonShown: string;
  /** The refusal of `teamrun_answer_person` when its turn has ended. */
  public static readonly answerPersonNoRunningTurn: string;
  /** The title of `teamrun_take_waiting_messages`. */
  public static readonly takeWaitingTitle: string;
  /** The description of `teamrun_take_waiting_messages`, which says that a long reply should take in what waits. */
  public static readonly takeWaitingDescription: string;
  /** The refusal of `teamrun_take_waiting_messages` when its turn has ended. */
  public static readonly takeWaitingNoRunningTurn: string;
  /** What `teamrun_take_waiting_messages` answers when nothing waits. */
  public static readonly takeWaitingNone: string;
  /** How the taken messages come, and that their work keeps the order the person asked for. */
  public static readonly takeWaitingOrder: string;
  /** The `_meta` of a tool that Claude Code puts into a session's first request instead of loading it on demand. */
  public static readonly alwaysLoadedMeta: JsonObject;
  /** The name of the tool that raises a flag for the person. */
  public static readonly flagTool: string;
  /** The GitHub module's service for one issue or pull request, `git-github.references`, which `IssueGiveTool` finds as an optional dependency's service. */
  public static readonly gitHubReferencesService: string;
  /** The GitHub module's service for what happens in a repository, `git-github.repositoryEvents`, which `GitHubAutomationWatcher` finds. */
  public static readonly gitHubEventsService: string;
  /** The GitHub module's name of each event an automation waits for. */
  public static readonly gitHubEventKinds: Readonly<Record<AutomationEventKind, string>>;
  /** Why GitHub can't be read for an automation while the GitHub module isn't on. */
  /** What TeamRun makes of the GitHub module's reasons to start over; any other means a lost place. */
  public static readonly gitHubRestarts: ReadonlyMap<string, AutomationPlace>;
  /** What TeamRun makes of the GitHub module's answers about people; any other means nobody is signed in. */
  public static readonly gitHubCheckStates: ReadonlyMap<string, AutomationPlace>;
  /** The most people the GitHub module takes in one question. */
  public static readonly gitHubActorsAtOnce: number;
  public static readonly automationGitHubNotOn: string;
  /** Why GitHub can't be read for an automation when it doesn't show the repository. */
  public static formatAutomationRepositoryHidden(repository: string): string;
  /** The kind the GitHub module gives an issue. */
  public static readonly gitHubIssueKind: string;
  /** Why an issue couldn't be read while the GitHub module isn't on. */
  public static readonly gitHubNotOn: string;
  /** Why an issue couldn't be read when GitHub doesn't show its repository. */
  public static readonly gitHubRepositoryHidden: string;
  /** Why an issue couldn't be read when the answer took too long. */
  public static readonly gitHubTooSlow: string;
  /** How long `teamrun_give_issue` waits for GitHub, in milliseconds. */
  public static readonly issueReadTimeout: number;
  /** An issue's or pull request's short name, `owner/repository#12`. */
  public static formatIssueName(path: string, number: number): string;
  /** The refusal of an issue GitHub doesn't find. */
  public static formatIssueNotFound(name: string): string;
  /** The refusal of a pull request. */
  public static formatNotAnIssue(name: string): string;
  /** The refusal of a closed issue. */
  public static formatIssueClosed(name: string): string;
  /** The answer when an issue was given but couldn't be read. */
  public static formatIssueGivenUnread(name: string, reason: string): string;
  /** The title of `teamrun_give_issue`. */
  public static readonly giveIssueTitle: string;
  /** The description of `teamrun_give_issue`. */
  public static readonly giveIssueDescription: string;
  /** `teamrun_give_issue`'s argument for the issue. */
  public static readonly issueArgument: string;
  /** The description of `teamrun_give_issue`'s `issue`. */
  public static readonly issueDescription: string;
  /** The description of `teamrun_give_issue`'s `teammate_id`. */
  public static readonly issueTeammateIdDescription: string;
  /** The field of `TeammateIssueGive` for the issue. */
  public static readonly issueField: string;
  /** The title of `teamrun_flag_for_person`. */
  public static readonly flagTitle: string;
  /** The description of `teamrun_flag_for_person`. */
  public static readonly flagDescription: string;
  /** The argument with a flag's line: `line`. */
  public static readonly lineArgument: string;
  /** The description of `teamrun_flag_for_person`'s `line`. */
  public static readonly flagLineDescription: string;
  /** The argument with a flag's suggested answer: `suggested_answer`. */
  public static readonly suggestedAnswerArgument: string;
  /** The description of `teamrun_flag_for_person`'s `suggested_answer`. */
  public static readonly suggestedAnswerDescription: string;
  /** The name of the tool that takes a flag back. */
  public static readonly removeFlagTool: string;
  /** The title of `teamrun_remove_flag`. */
  public static readonly removeFlagTitle: string;
  /** The description of `teamrun_remove_flag`. */
  public static readonly removeFlagDescription: string;
  /** The argument with a flag's id: `flag_id`. */
  public static readonly flagIdArgument: string;
  /** The description of `teamrun_remove_flag`'s `flag_id`. */
  public static readonly flagIdDescription: string;
  /** The refusal of a flag tool from a call whose turn has ended. */
  public static readonly flagNoRunningTurn: string;
  /** The name of the tool that lists the caller's waiting reminders. */
  public static readonly listRemindersTool: string;
  /** The title of `teamrun_list_reminders`. */
  public static readonly listRemindersTitle: string;
  /** The description of `teamrun_list_reminders`. */
  public static readonly listRemindersDescription: string;
  /** The name of the tool that cancels one of the caller's waiting reminders. */
  public static readonly cancelReminderTool: string;
  /** The title of `teamrun_cancel_reminder`. */
  public static readonly cancelReminderTitle: string;
  /** The description of `teamrun_cancel_reminder`. */
  public static readonly cancelReminderDescription: string;
  /** The argument with a reminder's id: `reminder_id`. */
  public static readonly reminderIdArgument: string;
  /** The description of `teamrun_cancel_reminder`'s `reminder_id`. */
  public static readonly reminderIdDescription: string;
  /** The refusal of a reminder tool from a call whose turn has ended. */
  public static readonly remindersNoRunningTurn: string;
  /** The description of `teamrun_set_chat_settings`'s `teammate_id`. */
  public static readonly settingsTeammateIdDescription: string;
  /** The description of `teamrun_set_chat_settings`'s `model`. */
  public static readonly chatModelDescription: string;
  /** The description of `teamrun_set_chat_settings`'s `effort`. */
  public static readonly chatEffortDescription: string;
  /** The description of `teamrun_set_chat_settings`'s `speed`. */
  public static readonly chatSpeedDescription: string;
  /** The description of `teamrun_set_chat_settings`'s `clear`. */
  public static readonly clearSettingsDescription: string;
  /** The description of `teamrun_set_chat_settings`. */
  public static readonly setChatSettingsDescription: string;
  /** The refusal of `teamrun_set_chat_settings` from a call whose turn has ended. */
  public static readonly settingsNoRunningTurn: string;
  /** The refusal of `teamrun_set_chat_settings` that names neither a value nor `clear`. */
  public static readonly settingsNothingToSet: string;
  /** The refusal of `teamrun_set_chat_settings` that names values and `clear` together. */
  public static readonly settingsClearWithValues: string;
  /** A tool's description, which the teammate reads. */
  public static readonly renameChatDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly moveChatDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly archiveChatDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly unarchiveChatDescription: string;
  /** What `anyway` of the tool that archives a chat does, which the teammate reads. */
  public static readonly anywayDescription: string;
  /** The archive tool's argument for a chat in which something still goes on. */
  public static readonly anywayArgument: string;
  /** The field of `ChatArchiveParams` that argument fills. */
  public static readonly anywayField: string;
  /** A tool's description, which the teammate reads. */
  public static readonly deleteChatDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly addTeammateToChatDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly removeTeammateFromChatDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly attachChatFolderDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly addChatFolderDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly removeChatFolderDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly sendMessageDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly cancelRepliesDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly createTeammateDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly updateTeammateDescription: string;
  /** The description of `teamrun_move_teammates`. */
  public static readonly moveTeammatesDescription: string;
  /** The description of `teamrun_move_teammates`'s `teammate_ids`. */
  public static readonly moveTeammatesTeammateIdsDescription: string;
  /** The description of one of `teamrun_move_teammates`'s `teammate_ids`. */
  public static readonly moveTeammatesTeammateIdDescription: string;
  /** The description of `teamrun_move_teammates`'s `chat_id`. */
  public static readonly moveTeammatesChatIdDescription: string;
  /** The description of `teamrun_move_teammates`'s `provider_id`. */
  public static readonly moveTeammatesProviderIdDescription: string;
  /** The description of `teamrun_move_teammates`'s `model`. */
  public static readonly moveTeammatesModelDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly deleteTeammateDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly readOrganizationDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly createOrganizationDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly renameOrganizationDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly moveOrganizationDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly deleteOrganizationDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly createUnitTypeDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly renameUnitTypeDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly deleteUnitTypeDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly createUnitDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly updateUnitDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly moveUnitDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly deleteUnitDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly placeTeammateDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly removeTeammateFromOrganizationDescription: string;
  /** A tool argument's name, in snake case. */
  public static readonly folderArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly titleArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly teammateIdArgument: string;
  /** The argument for several teammates. */
  public static readonly teammateIdsArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly organizationIdArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly unitIdArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly textArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly nameArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly roleArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly modelArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly effortArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly speedArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly clearArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly wakeWhenDoneArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly urgentArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly contextWindowArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly orderArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly typeIdArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly leadIdArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly colorArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly underUnitIdArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly underTeammateIdArgument: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly folderDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly changedProjectIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly targetProjectIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly newChatProjectIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly newChatTitleDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly chatTitleDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly teammateIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly newChatOrganizationIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly newChatUnitIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly newChatTeammateIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly reportIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly folderChatIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly folderReportIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly chatFolderDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly organizationIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly readOrganizationIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly organizationNameDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly unitIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly unitNameDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly unitColorDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly unitTypeDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly typeIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly unitTypeNameDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly leadIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly underUnitIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly underTeammateIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly orderDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly placedTeammateIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly reportOrganizationIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly messageTextDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly wakeWhenDoneDescription: string;
  /** The field of a send tool's answer that tells the sending teammate in words where its urgent message went. */
  public static readonly urgentNoteField: string;
  /** What a send tool's answer says for each place an urgent message can go. */
  public static readonly urgentNotes: Readonly<Record<UrgentDelivery, string>>;
  /** A tool argument's description, which the teammate reads. */
  public static readonly urgentDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly teammateNameDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly roleDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly teammateProviderDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly modelDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly effortDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly contextWindowDescription: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly rootPathField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly projectIdField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly chatIdField: string;
  /** A move's or delete's payload field with the files counted in the chat's own folder when the tool checked or asked. */
  public static readonly expectedFilesField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly teammateIdField: string;
  /** The field for several teammates. */
  public static readonly teammateIdsField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly organizationIdField: string;
  /** The field `teamrun_create_chat`'s `unit_id` fills, which `ChangeSubjects.placedAsync` turns into the place. */
  public static readonly departmentIdField: string;
  /** The field `teamrun_create_chat`'s `teammate_id` fills, which `ChangeSubjects.placedAsync` turns into the place. */
  public static readonly placeTeammateIdField: string;
  /** A method payload's field for a chat's place. */
  public static readonly placeField: string;
  /** A method payload's field for a unit's or teammate's parent in an organization. */
  public static readonly parentField: string;
  /** A method payload's field for a new organization's folder, which the organization tools leave `null`. */
  public static readonly folderField: string;
  /** A method payload's field for a place among siblings, 0 first. */
  public static readonly orderField: string;
  /** A method payload's field for a unit's type. */
  public static readonly typeIdField: string;
  /** A method payload's field for a unit's own color. */
  public static readonly colorField: string;
  /** A method payload's field for the teammate who leads a unit. */
  public static readonly leaderIdField: string;
  /** The field `under_unit_id` fills, which `ChangeSubjects.organizedAsync` turns into the parent. */
  public static readonly underUnitIdField: string;
  /** The field `under_teammate_id` fills, which `ChangeSubjects.organizedAsync` turns into the parent. */
  public static readonly underTeammateIdField: string;
  /** A field of `teamrun_read_organization`'s answer. */
  public static readonly idField: string;
  /** A field of `teamrun_read_organization`'s answer. */
  public static readonly leadIdField: string;
  /** A field of `teamrun_read_organization`'s answer. */
  public static readonly unitIdField: string;
  /** A field of `teamrun_read_organization`'s answer. */
  public static readonly reportsToIdField: string;
  /** A field of `teamrun_read_organization`'s answer. */
  public static readonly unitTypesField: string;
  /** A field of `teamrun_read_organization`'s answer. */
  public static readonly unitsField: string;
  /** A field of `teamrun_read_organization`'s answer. */
  public static readonly teammatesField: string;
  /** A method payload's field for a teammate's direct report. */
  public static readonly reportIdField: string;
  /** The field of `teamrun_message_report`'s result for the send's result. */
  public static readonly sentField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly titleField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly nameField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly roleField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly providerIdField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly harnessField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly modelField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly effortField: string;
  /** A method payload's field that a tool argument fills. */
  public static readonly speedField: string;
  /** A method payload's field that a teammate's change clears with a new provider. */
  public static readonly modeField: string;
  /** A method payload's field that a tool argument fills, and a teammate's change clears with a new provider. */
  public static readonly contextWindowField: string;
  /** A method payload's field that holds the provider a teammate's change was read on. */
  public static readonly expectedProviderIdField: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly projectLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly folderLabel: string;
  /** A permission request detail's label, which the person sees: the main folder an attached one replaces. */
  public static readonly replacesLabel: string;
  /** A permission request detail's label, which the person sees: a chat folder change's path as the teammate gave it, when it isn't the folder. */
  public static readonly givenLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly chatsLabel: string;
  /** A permission request detail's label, which the person sees: how many files a chat without a project holds. */
  public static readonly filesLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly chatLabel: string;
  /** Labels what still goes on in the chat a teammate asks to archive. */
  public static readonly openWorkLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly teammateLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly nameLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly roleLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly providerLabel: string;
  /** The label of a change card's model server: the address a teammate's chats go to when its provider names one. */
  public static readonly serverLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly modelLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly effortLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly speedLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly modeLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly contextWindowLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly organizationLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly unitLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly unitsLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly teammatesLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly typeLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly colorLabel: string;
  /** A permission request detail's value for a unit that takes its type's color again, which the person sees. */
  public static readonly typeColorLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly unitTypeLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly leadLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly underLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly reportsToLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly positionLabel: string;
  /** The Under detail's value for the top of an organization: "Top of the organization". */
  public static readonly topValue: string;
  /** The Lead detail's value for a unit without a lead: "None". */
  public static readonly noLeadValue: string;
  /** The Provider detail's value when the teammate's provider was deleted and the change keeps it: "No provider". */
  public static readonly noProviderValue: string;
  /** The Permission mode detail's value when a move to another kind of provider gives the teammate the closest mode there: "the closest that allows no more". */
  public static readonly closestModeValue: string;
  /** The `Stale` failure's message when what the person allowed changed before TeamRun acted: "What the person allowed changed before TeamRun acted, so nothing changed." */
  public static readonly changedBeforeAllowed: string;
  /** A change tool's refusal of a change its caller's reply couldn't record: "A teammate can't delete the chat it is answering in, since its reply couldn't record the result." */
  public static readonly ownChatRefused: string;
  /** A change tool's refusal to delete a chat of the project its caller answers in, which a running turn keeps from changing: "A teammate can't delete a chat in the project it is answering in, since TeamRun changes no chat of a project while a turn runs there." */
  public static readonly ownProjectChatRefused: string;
  /** A change tool's refusal of a change its caller's reply couldn't record: "A teammate can't forget the project of the chat it is answering in, since its reply couldn't record the result." */
  public static readonly ownProjectRefused: string;
  /** A change tool's refusal of a change its caller's reply couldn't record: "A teammate can't remove itself from the chat it is answering in, since its reply couldn't record the result." */
  public static readonly ownMembershipRefused: string;
  /** A change tool's refusal of a change its caller's reply couldn't record: "A teammate can't delete itself while it answers, since its reply couldn't record the result." */
  public static readonly callerRefused: string;
  /** A change tool's refusal to move a chat whose files the person hasn't agreed to copy: "A teammate can't move a chat without a project whose folder holds files; the person moves it with Move to project… in TeamRun's window, which asks first." */
  public static readonly chatFilesMoveRefused: string;
  /** A change tool's refusal to delete or move a chat whose folder's files it couldn't count, such as an unreadable subfolder: "Couldn't count the chat's files, so nothing changed." */
  public static readonly chatFilesNotCounted: string;
  /** The refusal of a send from a session whose turn has ended: "This call's turn has ended, so it can't send as its teammate." */
  public static readonly noRunningTurn: string;
  /** The refusal of an organization change whose card can't be built, since something it names doesn't exist; it is never sent unasked. */
  public static readonly organizationSubjectMissing: string;
  /** The refusal of a change whose call's scope names no chat and teammate: "The call names no chat and teammate, so nothing changed." */
  public static readonly unscopedCallRefused: string;
  /** The refusal of an organization tool from a call that names no teammate. */
  public static readonly teammateOnlyRefused: string;
  /** The refusal of `teamrun_create_chat` naming a unit without `organization_id`, or an organization with neither `unit_id` nor `teammate_id`. */
  public static readonly placeIncomplete: string;
  /** The refusal of `teamrun_create_chat` for a chat where nobody would answer: "Name the teammate who answers in this chat." */
  public static readonly chatTeammateRequired: string;
  /** The refusal of `teamrun_create_chat` placing a chat in an organization the caller isn't placed in. */
  public static readonly placeOutsideRefused: string;
  /** The refusal of a chat folder change naming neither or both of `chat_id` and `teammate_id`, or `organization_id` beside `chat_id`. */
  public static readonly folderChatIncomplete: string;
  /** The refusal of an organization change in an organization the caller isn't placed in, or from a call that names no teammate. */
  public static readonly organizationOutsideRefused: string;
  /** The refusal of a call naming both `under_unit_id` and `under_teammate_id`. */
  public static readonly underIncomplete: string;
  /** The refusal of `teamrun_read_organization` naming an organization the caller isn't placed in. */
  public static readonly organizationReadOutsideRefused: string;
  /** The refusal of a sub-agent tool call from a session whose turn has ended. */
  public static readonly subAgentNoRunningTurn: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly startSubAgentTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly waitSubAgentsTool: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly stopSubAgentTool: string;
  /** A tool's title. */
  public static readonly startSubAgentTitle: string;
  /** A tool's title. */
  public static readonly waitSubAgentsTitle: string;
  /** A tool's title. */
  public static readonly stopSubAgentTitle: string;
  /** A tool's description, which the teammate reads. */
  public static readonly startSubAgentDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly waitSubAgentsDescription: string;
  /** A tool's description, which the teammate reads. */
  public static readonly stopSubAgentDescription: string;
  /** The read-only agent `teamrun_start_sub_agent` starts: `explorer`. */
  public static readonly explorerAgent: string;
  /** The agent `teamrun_start_sub_agent` starts to work as its caller does: `helper`. */
  public static readonly helperAgent: string;
  /** A tool argument's name, in snake case. */
  public static readonly agentArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly descriptionArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly briefArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly teammateArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly subAgentIdArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly subAgentIdsArgument: string;
  /** A tool argument's name, in snake case. */
  public static readonly secondsArgument: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly agentDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly subAgentDescriptionDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly briefDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly teammateDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly subAgentIdDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly subAgentIdsDescription: string;
  /** A tool argument's description, which the teammate reads. */
  public static readonly secondsDescription: string;
  /** The refusal of a background command from a session whose turn has ended. */
  public static readonly commandNoRunningTurn: string;
  /** A tool's name, as `module.json` declares it. */
  public static readonly runInBackgroundTool: string;
  public static readonly runInBackgroundTitle: string;
  public static readonly runInBackgroundDescription: string;
  public static readonly commandArgument: string;
  public static readonly commandDescription: string;
  public static readonly commandDescriptionDescription: string;
  /** The `data` event of a background command's output. */
  public static readonly dataEvent: string;
  public static readonly utf8Encoding: BufferEncoding;
  public static readonly windowsPlatform: string;
  /** The shell of a background command on Windows when `ComSpec` names none, run with `/d /s /c`. */
  public static readonly windowsShell: string;
  public static readonly windowsShellVariable: string;
  public static readonly windowsShellFlags: readonly string[];
  /** A line break, which `cmd.exe /c` ends a command at. */
  public static readonly windowsLineBreaks: RegExp;
  public static readonly windowsCommandLineBreak: string;
  /** The shell of a background command elsewhere when `SHELL` names none, run with `-c`. */
  public static readonly posixShell: string;
  public static readonly posixShellVariable: string;
  public static readonly posixShellFlag: string;
  /** The failure's message when a permission request ends denied: "The person didn't allow it, so nothing changed." */
  public static readonly permissionDenied: string;
  /** The failure's message when a permission request ends expired: "Nobody answered in time, so nothing changed." */
  public static readonly permissionExpired: string;
  /** The failure's message when a permission request ends withdrawn: "The call ended before the person answered, so nothing changed." */
  public static readonly permissionWithdrawn: string;
  /** A change tool's answer when its method answers nothing: "Done." */
  public static readonly changeDone: string;
  public static readonly stoppedField: string;
  public static readonly helpersStoppedField: string;
  public static readonly toolTextBytes: number;
  public static readonly toolTextPartLength: number;
  public static readonly toolAnswerBytes: number;
  public static readonly toolAnswerCut: string;
  public static readonly clientName: string;
  public static readonly clientTitle: string;
  /**
   * The name the checkpoints module publishes its service under, for the engine's reply checkpoints and rewinds: `checkpoints.service`.
   */
  public static readonly checkpointsServiceName: string;
  /**
   * The name Terminal publishes its owners service under, which closes a deleted chat's terminals: `terminal.owners`.
   */
  public static readonly terminalOwnersServiceName: string;
  public static readonly grokProfileSegments: readonly string[];
  public static readonly opencodeProfileSegments: readonly string[];
  public static readonly cursorProfileSegments: readonly string[];
  public static readonly copilotWorkSegments: readonly string[];
  public static readonly providerLaunchSegments: readonly string[];
  public static readonly antigravityProfileSegments: readonly string[];
  public static readonly antigravityInstallSegments: readonly string[];
  public static readonly antigravityUnpackTimeout: number;
  /**
   * Where Claude Code's downloads are staged, under the data folder; Claude Code's own setup puts it in its own place.
   */
  public static readonly claudeInstallSegments: readonly string[];
  /**
   * Where Claude Code's key token folders go, under the data folder, which only the person's account can read; leftovers are cleared when the
   * key server starts.
   */
  public static readonly claudeKeySegments: readonly string[];
  /** Where Pi's key token folders go, under the data folder, like `claudeKeySegments`. */
  public static readonly piKeySegments: readonly string[];
  /**
   * Where Copilot's versions are installed on Windows, under the data folder; elsewhere it goes in `~/.local/bin`.
   */
  public static readonly copilotInstallSegments: readonly string[];
  /**
   * How long reading a tool's latest version from its release channel may take when the installations are listed, in milliseconds.
   */
  public static readonly releaseChannelTimeout: number;
  /**
   * How long unpacking a downloaded Codex package may take, in milliseconds.
   */
  public static readonly codexUnpackTimeout: number;
  /** The time limit for unpacking a Grok download, in milliseconds. */
  public static readonly grokUnpackTimeout: number;
  /**
   * Where the Codex app server downloads are kept in the data folder, `providers/codex-app-server`.
   */
  public static readonly codexAppServerSegments: readonly string[];
  /**
   * How long unpacking a downloaded Copilot archive may take, in milliseconds.
   */
  public static readonly copilotUnpackTimeout: number;
  /**
   * Where TeamRun installs Cursor's CLI, under the module's data folder: one folder per pinned version.
   */
  public static readonly cursorInstallSegments: readonly string[];
  /**
   * How long unpacking a downloaded Cursor archive may take, in milliseconds.
   */
  public static readonly cursorUnpackTimeout: number;
  public static readonly antigravityTempSegments: readonly string[];
  public static readonly piExtensionSegments: readonly string[];
  public static readonly chainHopLimitSetting: string;
  /**
   * The setting bounding how many turns a chain of teammates takes from the person's message.
   */
  public static readonly chainTurnLimitSetting: string;
  /**
   * The setting bounding how many steps one Claude reply takes.
   */
  public static readonly replyStepLimitSetting: string;
  /**
   * The setting naming the model that titles a new chat.
   */
  public static readonly titleModelSetting: string;
  public static readonly dataSourceName: string;
  public static readonly databaseFileExtension: string;
  /** The guard Desktop keeps in its backups folder, a database too. */
  public static readonly backupGuardFileName: string;
  public static readonly foreignKeysStatement: string;
  public static readonly secureDeleteStatement: string;
  public static readonly selectChangeCount: string;
  public static readonly countColumn: string;
  public static readonly requestId: string;
  public static readonly nameSeparator: string;
  /** What stands between the names of a list. */
  public static readonly listSeparator: string;
  public static readonly migrationIdSeparator: string;
  public static readonly migrationIdWordSeparator: string;
  public static readonly environmentNamePattern: RegExp;
  /**
   * The variable that names the app's crash handler pipe, which the programs TeamRun starts and its command scripts go without.
   */
  public static readonly crashPipeVariable: string;
  public static readonly errorField: string;
  public static readonly argumentsField: string;
  public static readonly rejectedStatus: string;
  public static readonly replyWork: string;
  public static readonly replyAwake: string;
  /** The events after which the lasting work is read again: a background task's update, and a deleted chat, whose tasks and wakes go with it. */
  public static readonly lastingWorkEvents: ReadonlySet<string>;
  /** The events after which what waits for the person's answer is read again: an approval's start or change, and a deleted chat. */
  public static readonly waitingAnswerEvents: ReadonlySet<string>;
  /** How the tray's menu counts running background tasks. */
  public static readonly commandKind: WorkKind;
  /** How the tray's menu counts sub-agents. */
  public static readonly subAgentKind: WorkKind;
  /** How the tray's menu counts replies. */
  public static readonly replyKind: WorkKind;
  /** The notice kind of a reply that failed off screen, without the module's id: `replyFailed`. */
  public static readonly replyFailedNotice: string;
  /** The notice kind of daily backups that stopped, without the module's id: `backupsStopped`. */
  public static readonly backupsStoppedNotice: string;
  /** The title of that notice. */
  public static readonly backupsStoppedTitle: string;
  /** The window's command that asks to delete the kept backups, without the module's id. */
  public static readonly letBackupsGoCommand: string;
  /** The notice's action for it. */
  public static readonly letBackupsGoAction: string;
  /** The window's command that shows a kept backup in its folder, without the module's id. */
  public static readonly showKeptBackupCommand: string;
  /** The notice's action for it. */
  public static readonly showKeptBackupAction: string;
  /** The notice kind of saves that wait for the disk, without the module's id: `diskWaiting`. */
  public static readonly diskWaitNotice: string;
  /** The title of the notice that saves wait for the disk. */
  public static readonly diskWaitTitle: string;
  /** What TeamRun waits for while saves can't reach the disk, in one sentence. */
  public static readonly diskWaitText: string;
  /** The same, while a queued message the person stopped isn't saved as stopped yet, so a restart may still send it. */
  public static readonly diskWaitReturnText: string;
  /** How long a save waits for the disk before the person is told, in milliseconds. */
  public static readonly diskWaitNoticeDelay: number;
  /** How long TeamRun waits before it asks the disk again after a failure, in milliseconds. */
  public static readonly diskRetryPause: number;
  /** How long the part waits, as it deactivates, for the replies it stopped before it ends the providers' programs, in milliseconds. */
  public static readonly repliesStopWait: number;
  /** How long a save may take before the log names it, in milliseconds. */
  public static readonly longSaveDelay: number;
  /** The steps in which a save waits for the disk. */
  public static readonly diskSteps: ReadonlySet<SaveStep>;
  /** How often `HeldRuntime` looks whether the runtime was held, in milliseconds; the line gives a hold as a range this wide. */
  public static readonly heldCheckPause: number;
  /** For how long the runtime may have been held, at most, to get a line in the log, in milliseconds. */
  public static readonly heldRuntimeLimit: number;
  /** From how long on a hold without any measured work counts as the computer's sleep, in milliseconds. */
  public static readonly sleepLimit: number;
  /** How many pieces of work the line about a held runtime names at most. */
  public static readonly heldNameCount: number;
  public static readonly microsecondsPerMillisecond: number;
  /**
   * Names a statement by its verb and its table, such as `UPDATE messages`; a single word stays as it is.
   * @param statement The statement's text.
   * @returns The name, which holds no value.
   */
  public static nameStatement(statement: string): string;
  /**
   * Formats the line about a runtime that was held.
   * @param held For how long, in milliseconds.
   * @param processor How much of that its thread ran on the processor; the rest it waited, such as for the disk.
   * @param times The time of each measured piece of work, by name.
   * @param requests The names of the requests that were being answered meanwhile.
   * @returns The line.
   */
  public static formatHeldRuntime(held: number, processor: number, times: ReadonlyMap<string, number>, requests: readonly string[]): string;
  /** The command that opens the page of the automations. */
  public static readonly showAutomationsCommand: string;
  /** The argument naming the automation `showAutomations` leads to: `automationId`. */
  public static readonly automationIdArgument: string;
  /** The kind of the notice that an automation turned itself off, without the module's id. */
  public static readonly automationOffNotice: string;
  /** The kind of the notice that a run of an automation waits for the person's permission, without the module's id. */
  public static readonly automationWaitsNotice: string;
  /** The text of the notice that a run waits for the person's permission. */
  public static readonly automationWaitsText: string;
  /** The notice kind of a provider's new version, without the module's id. */
  public static readonly providerUpdateAvailableNotice: string;
  /** The notice kind of an update that ended well, without the module's id. */
  public static readonly providerUpdatedNotice: string;
  /** The notice kind of an update that failed, without the module's id. */
  public static readonly providerUpdateFailedNotice: string;
  /** The window command that shows the Providers page, without the module's id. */
  public static readonly showProvidersCommand: string;
  /** The window command that updates a provider, without the module's id. */
  public static readonly updateProviderCommand: string;
  public static readonly updateProviderAction: string;
  public static readonly providerKindArgument: string;
  public static readonly providerVersionArgument: string;
  /** The setting that says whether TeamRun updates the providers by itself. */
  public static readonly providerUpdatesSetting: string;
  public static formatProviderUpdateAvailable(name: string, version: string): string;
  public static formatProviderUpdated(name: string, version: string): string;
  public static formatProviderNotUpdated(name: string, version: string): string;
  public static formatProviderNotUpdatedReason(reason: string): string;
  /** The window command that opens a chat, without the module's id: `openChat`. */
  public static readonly openChatCommand: string;
  /** The tool that proposes an automation: `teamrun_propose_automation`. */
  public static readonly proposeAutomationTool: string;
  /** The title of `teamrun_propose_automation`. */
  public static readonly proposeAutomationTitle: string;
  /** The description of `teamrun_propose_automation`. */
  public static readonly proposeAutomationDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationNameDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationTextDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationRepeatDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationTimeDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationDateDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationDaysDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationHoursDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationEventDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationRepositoryDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationOnlyMineDescription: string;
  /** A description of an argument of `teamrun_propose_automation`. */
  public static readonly automationInThisChatDescription: string;
  /** An argument of `teamrun_propose_automation`. */
  public static readonly repeatArgument: string;
  /** An argument of `teamrun_propose_automation`. */
  public static readonly timeArgument: string;
  /** An argument of `teamrun_propose_automation`. */
  public static readonly dateArgument: string;
  /** An argument of `teamrun_propose_automation`. */
  public static readonly daysArgument: string;
  /** An argument of `teamrun_propose_automation`. */
  public static readonly hoursArgument: string;
  /** An argument of `teamrun_propose_automation`. */
  public static readonly eventArgument: string;
  /** An argument of `teamrun_propose_automation`. */
  public static readonly repositoryArgument: string;
  /** An argument of `teamrun_propose_automation`. */
  public static readonly onlyMineArgument: string;
  /** An argument of `teamrun_propose_automation`. */
  public static readonly inThisChatArgument: string;
  /** The days of the week, from Sunday. */
  public static readonly weekdayNames: readonly string[];
  /** Why a run an automation started proposes nothing. */
  public static readonly automationRunRefused: string;
  /** Why the default teammate proposes nothing, and what to do. */
  public static readonly automationNeedsTeammate: string;
  /** Why a call without a running turn proposes nothing. */
  public static readonly automationNoRunningTurn: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly startsLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly automationTextLabel: string;
  /** A permission request detail's label, which the person sees. */
  public static readonly automationModeLabel: string;
  /** The mode's name when its provider names none. */
  public static readonly automationOwnMode: string;
  /** Where the runs write when not in an existing chat. */
  public static readonly automationOwnChat: string;
  /** What each event an automation can wait for is called on the card. */
  public static readonly gitHubEventTexts: Readonly<Record<AutomationEventKind, string>>;
  /** The card's title. */
  public static formatProposeAutomationRequest(name: string, teammate: string): string;
  /** The mode on the card, with what it does without asking where that is everything or unknown. */
  public static formatAutomationMode(mode: AutomationMode): string;
  /** The tool's answer once the automation is saved. */
  public static formatAutomationAdded(name: string): string;
  /** When a rule starts, in words. */
  public static formatAutomationStarts(rule: AutomationRule): string;
  /** The argument naming the chat `openChat` opens: `chatId`. */
  public static readonly openChatIdArgument: string;
  public static readonly rewindWork: string;
  public static readonly moveWork: string;
  public static readonly scratchCleanWork: string;
  public static readonly unusedCleanWork: string;
  public static readonly unusedCheckpointsWork: string;
  public static readonly unusedFinishWork: string;
  public static readonly installWork: string;
  public static readonly signInWork: string;
  public static readonly discoverWork: string;
  public static readonly unsupportedValue: string;
  public static readonly partAlreadyActive: string;
  public static readonly providersDidNotStop: string;
  /**
   * The log line when Noldova Desktop refuses TeamRun as the answerer of permission requests, because the app names another permissions
   * module: "TeamRun answers no permission requests, since it isn't this app's permissions module."
   */
  public static readonly answererNotRegistered: string;
  /**
   * The refusal of an answer from a client other than the app's main process: "Only the person answers this, from TeamRun's window."
   */
  public static readonly mainProcessOnly: string;
  /**
   * The folder in the module's folder that holds the command teammates' turns run: `command`.
   */
  public static readonly commandFolderName: string;

  /**
   * Names a module's database file as Noldova Desktop keeps it in the module's folder: the module's id and `.sqlite`.
   * @param moduleId The module's id.
   * @returns The file's name.
   */
  public static formatDatabaseFileName(moduleId: string): string;

  /** Why a tool refuses a call whose argument, named here, is missing or isn't text that isn't blank. */
  public static formatBlankArgument(name: string): string;

  /** Why TeamRun can't register a tool: no command or method handler is registered under its name. */
  public static formatHandlerMissing(name: string): string;

  /**
   * Says why a shared MCP server that signs in with an account is left out while the account's module isn't on.
   * @param account The account.
   * @returns The reason.
   */
  public static formatSharedMcpAccountInactive(account: string): string;

  /**
   * @param kind The failure's kind, such as `TypeError`.
   * @returns The log line for a working folder whose origin can't be read.
   */
  public static formatSharedMcpRemoteUnreadable(kind: string): string;

  /**
   * @param host The origin's host, such as `github.com`.
   * @param path The origin's path, such as `octo/site`.
   * @returns The repository as the account question names it, such as `github.com/octo/site`.
   */
  public static formatGitHubOrigin(host: string, path: string): string;

  /** The GitHub module's access service, `git-github.access`, which `SharedMcpAccounts` finds as an optional dependency's service. */
  public static readonly gitHubAccessService: string;

  /** The Git module's reads, `git.repositories`, which `SharedMcpAccounts` finds as an optional dependency's service. */
  public static readonly gitRepositoriesService: string;

  /** The remote whose host and path name a working folder's repository. */
  public static readonly originRemote: string;
  /** The host whose origins the GitHub module is asked for an account by repository; any other host keeps the first account. */
  public static readonly gitHubHost: string;

  /**
   * Wraps a background command in the quotes `cmd.exe /s /c` takes away, so the command's own quotes and operators reach
   * the shell as written.
   * @param command The command as the teammate wrote it.
   * @returns The command in quotes.
   */
  public static formatWindowsShellCommand(command: string): string;

  /**
   * Names a method or an event as Noldova Desktop qualifies it: the module's id, a dot, and the name
   * with a lowercase first letter.
   * @param moduleId The module's id.
   * @param name TeamRun's name for the method or event.
   * @returns The qualified name.
   */
  public static formatQualifiedName(moduleId: string, name: string): string;

  /**
   * The command line's words for the module's commands: the app's command, its product slug, then the module's id.
   * @param productSlug The product's slug.
   * @param moduleId The module's id.
   * @returns The words, such as `teamrun teamrun`.
   */
  public static formatCommand(productSlug: string, moduleId: string): string;

  /**
   * The log line for a deleted chat whose terminals could not be closed.
   * @param chatId The chat's id.
   * @param kind The failure's kind: the error's name, and its code when it has one.
   * @returns The line.
   */
  public static formatChatTerminalsNotClosed(chatId: string, kind: string): string;

  /**
   * The log line for a deleted chat whose pages could not be removed.
   * @param chatId The chat's id.
   * @param kind The failure's kind: the error's name, and its code when it has one.
   * @returns The line.
   */
  public static formatChatPagesNotRemoved(chatId: string, kind: string): string;

  /**
   * The title of the notice that a run waits for the person's permission.
   * @param name The automation's name when the run started.
   * @returns The title.
   */
  public static formatAutomationWaits(name: string): string;
  /**
   * The title of the notice that an automation turned itself off.
   * @param name The automation's name.
   * @returns The title.
   */
  public static formatAutomationOff(name: string): string;
  /**
   * The title of a failed reply's notice.
   * @param name The teammate's name, or null for a reply from before every reply had a teammate.
   * @returns The title, such as "Alice's reply failed".
   */
  public static formatReplyFailed(name: string | null): string;

  /**
   * The log line for a notice Noldova Desktop refused.
   * @param kind The notice's qualified kind.
   * @param failure The failure's kind.
   * @returns The line.
   */
  public static formatNoticeNotPosted(kind: string, failure: string): string;

  /**
   * The log line for an MCP endpoint that could not listen, so that every teammate's turn fails, saying so, until TeamRun restarts.
   * @param kind The failure's kind: the error's name, and its code when it has one.
   * @returns The line, which holds no token.
   */
  public static formatEndpointNotListening(kind: string): string;

  /**
   * The log line for a module's stop of one tool session whose turn TeamRun couldn't end.
   * @param kind The failure's kind: the error's name, and its code when it has one.
   * @returns The line.
   */
  public static formatSessionStopFailed(kind: string): string;

  /**
   * The log line for a stop of every agent that TeamRun couldn't carry out to its end.
   * @param kind The failure's kind: the error's name, and its code when it has one.
   * @returns The line.
   */
  public static formatStopFailed(kind: string): string;

  /**
   * The log line for a resume of every agent that couldn't let each chat go on.
   * @param kind The failure's kind: the error's name, and its code when it has one.
   * @returns The line.
   */
  public static formatResumeFailed(kind: string): string;

  /**
   * The log line for an error the MCP endpoint's server raised once it listened.
   * @param kind The failure's kind: the error's name, and its code when it has one.
   * @returns The line, which holds no token.
   */
  public static formatEndpointFailed(kind: string): string;

  /**
   * The log line for a command teammates' turns can't run, because its folder could not be written.
   * @param kind The failure's kind: the error's name, and its code when it has one.
   * @returns The line.
   */
  public static formatCommandNotWritten(kind: string): string;

  /**
   * Composes a panel tool's answer: the panel, or the chat it opened or closed.
   * @param panel The panel's name.
   * @param chatId The chat's id for a chat, else null.
   * @param open Whether the panel was opened.
   * @returns The answer.
   */
  public static formatPanelAnswer(panel: string, chatId: string | null, open: boolean): string;

  /**
   * The answer of a Browser call that found the chat's page closed when TeamRun couldn't open it: the Browser's failure, then why, so the
   * agent can tell the person.
   * @param failure The Browser's failure message.
   * @param reason Why the page didn't open, such as the person typing.
   * @returns The message.
   */
  public static formatPageNotOpened(failure: string, reason: string): string;

  /**
   * What `teamrun_take_waiting_messages` answers: how many messages come in, and which stay, with why.
   * @param taken The method's result.
   */
  public static formatWaitingTaken(taken: WaitingMessagesTaken): string;

  /**
   * The origin of a tool's answer, which marks the answer untrusted: it holds what people and teammates wrote.
   * @param tool The tool's name.
   * @returns `teamrun:<tool>`.
   */
  public static formatToolOrigin(tool: string): string;

  /**
   * Names a change tool's permission action as Noldova Desktop takes it: the module's id, a dot, and the tool's name without its
   * `teamrun_` prefix in camel case, such as `teamrun.deleteChat`.
   * @param moduleId The module's id.
   * @param tool The tool's name.
   * @returns The action.
   */
  public static formatPermissionAction(moduleId: string, tool: string): string;

  /**
   * The title of the request to forget a project, such as `Forget the project "Site" and delete its 3 chats`.
   * @param name The project's name.
   * @param chats How many chats it has.
   * @returns The title.
   */
  public static formatForgetProjectRequest(name: string, chats: number): string;

  /**
   * Titles the ask for archiving a chat.
   * @param title The chat's title.
   */
  public static formatArchiveChatRequest(title: string): string;

  /**
   * The title of the request to delete a chat, naming the files a chat without a project holds.
   * @param title The chat's title.
   * @param files How many files its folder holds; 0 for a chat of a project.
   * @returns The title.
   */
  public static formatDeleteChatRequest(title: string, files: number): string;

  /**
   * The title of the request to remove a teammate from a chat.
   * @param teammate The teammate's name.
   * @param title The chat's title.
   * @returns The title.
   */
  public static formatRemoveTeammateRequest(teammate: string, title: string): string;

  /**
   * The title of the ask before a teammate resets another teammate's session.
   * @param teammate The name of the teammate whose session it resets.
   * @param title The chat's title.
   */
  public static formatResetSessionRequest(teammate: string, title: string): string;

  /**
   * The refusal of `teamrun_reset_session` and `teamrun_set_chat_settings` for a teammate that isn't in the caller's chat.
   * @param teammateId The teammate's id.
   */
  public static formatResetTeammateNotInChat(teammateId: string): string;

  /**
   * The title of the ask before `teamrun_set_chat_settings` sets another teammate's values.
   * @param teammate The teammate's name.
   * @param title The chat's title.
   * @param values The values set, each as its argument's name and value, such as "model opus".
   */
  public static formatSetChatSettingsRequest(teammate: string, title: string, values: readonly string[]): string;

  /**
   * The title of the ask before `teamrun_set_chat_settings` clears another teammate's values.
   * @param teammate The teammate's name.
   * @param title The chat's title.
   */
  public static formatClearChatSettingsRequest(teammate: string, title: string): string;

  /**
   * The title of the request to stop another chat's replies.
   * @param title The chat's title.
   * @returns The title.
   */
  public static formatCancelRepliesRequest(title: string): string;

  /**
   * The title of the request to attach a chat's main folder.
   * @param title The chat's title.
   * @returns The title.
   */
  public static formatAttachFolderRequest(title: string): string;

  /**
   * The title of the request to add a chat's extra folder.
   * @param title The chat's title.
   * @returns The title.
   */
  public static formatAddFolderRequest(title: string): string;

  /**
   * The title of the request to remove a chat's extra folder.
   * @param title The chat's title.
   * @returns The title.
   */
  public static formatRemoveFolderRequest(title: string): string;

  /**
   * The refusal of a chat folder change whose folder isn't a full path.
   * @param folder The folder as the call names it.
   * @returns The refusal.
   */
  public static formatFolderNotAbsolute(folder: string): string;

  /**
   * The refusal of attaching or adding a folder that doesn't exist.
   * @param folder The folder.
   * @returns The refusal.
   */
  public static formatFolderMissing(folder: string): string;

  /**
   * The refusal of attaching or adding a folder that can't be read or didn't answer in time.
   * @param folder The folder.
   * @returns The refusal.
   */
  public static formatFolderUnreachable(folder: string): string;

  /**
   * The refusal of opening, attaching or adding a folder whose real place, looked up once the person allowed it, isn't the one the card showed.
   * @param folder The folder the card showed.
   * @param real The folder's real path.
   * @returns The refusal.
   */
  public static formatFolderElsewhere(folder: string, real: string): string;

  /**
   * The refusal of attaching a main folder to a chat in a project, whose folder is the chat's.
   * @param title The chat's title.
   * @returns The refusal.
   */
  public static formatChatInProject(title: string): string;

  /**
   * The refusal of removing a folder that isn't one of the chat's extra folders.
   * @param folder The folder as the call names it.
   * @param title The chat's title.
   * @returns The refusal.
   */
  public static formatNotExtraFolder(folder: string, title: string): string;

  /**
   * The title of the request to add a teammate.
   * @param name The new teammate's name.
   * @returns The title.
   */
  public static formatCreateTeammateRequest(name: string): string;

  /**
   * The title of the request to change a teammate.
   * @param name The teammate's name now.
   * @returns The title.
   */
  public static formatUpdateTeammateRequest(name: string): string;
  /** The question before teammates move to another account: the one teammate's name, or how many. */
  public static formatMoveTeammatesRequest(names: readonly string[], account: string): string;

  /**
   * A context window as a permission request shows it.
   * @param tokens The window in tokens.
   * @returns The window, such as `200,000 tokens`.
   */
  public static formatContextWindowTokens(tokens: number): string;

  /**
   * The title of the request to delete a teammate.
   * @param name The teammate's name.
   * @returns The title.
   */
  public static formatDeleteTeammateRequest(name: string): string;

  /**
   * The title of the request to create an organization.
   * @param name The organization's name.
   * @returns The title.
   */
  public static formatCreateOrganizationRequest(name: string): string;

  /**
   * The title of the request to rename an organization.
   * @param name The organization's name.
   * @returns The title.
   */
  public static formatRenameOrganizationRequest(name: string): string;

  /**
   * The title of the request to move an organization.
   * @param name The organization's name.
   * @returns The title.
   */
  public static formatMoveOrganizationRequest(name: string): string;

  /**
   * The title of the request to delete an organization.
   * @param name The organization's name.
   * @returns The title.
   */
  public static formatDeleteOrganizationRequest(name: string): string;

  /**
   * The title of the request to add a unit to an organization.
   * @param name The unit's name.
   * @param organization The organization's name.
   * @returns The title.
   */
  public static formatCreateUnitRequest(name: string, organization: string): string;

  /**
   * The title of the request to add a unit type to an organization.
   * @param name The unit type's name.
   * @param organization The organization's name.
   * @returns The title.
   */
  public static formatCreateUnitTypeRequest(name: string, organization: string): string;

  /**
   * The title of the request to rename a unit type.
   * @param name The unit type's name.
   * @returns The title.
   */
  public static formatRenameUnitTypeRequest(name: string): string;

  /**
   * The title of the request to delete a unit type.
   * @param name The unit type's name.
   * @returns The title.
   */
  public static formatDeleteUnitTypeRequest(name: string): string;

  /**
   * The title of the request to change a unit.
   * @param name The unit's name.
   * @returns The title.
   */
  public static formatUpdateUnitRequest(name: string): string;

  /**
   * The title of the request to move a unit.
   * @param name The unit's name.
   * @returns The title.
   */
  public static formatMoveUnitRequest(name: string): string;

  /**
   * The title of the request to delete a unit.
   * @param name The unit's name.
   * @returns The title.
   */
  public static formatDeleteUnitRequest(name: string): string;

  /**
   * The title of the request to place a teammate in an organization.
   * @param name The teammate's name.
   * @param organization The organization's name.
   * @returns The title.
   */
  public static formatPlaceTeammateRequest(name: string, organization: string): string;

  /**
   * The title of the request to remove a teammate from an organization.
   * @param name The teammate's name.
   * @param organization The organization's name.
   * @returns The title.
   */
  public static formatRemoveTeammateFromOrganizationRequest(name: string, organization: string): string;

  /**
   * The failure of a question about a change whose method shows no change to ask about.
   * @param method The method's qualified name.
   * @returns The failure.
   */
  public static formatNoChangeView(method: string): string;

  /**
   * The refusal of a tool's request for a method the runtime part doesn't register.
   * @param method The method's qualified name.
   * @returns The refusal.
   */
  public static formatNoMethodForTools(method: string): string;

  /**
   * The refusal of a call, through TeamRun's MCP server, of a tool that is neither TeamRun's nor Terminal's.
   * @param tool The tool's name.
   * @returns The refusal.
   */
  public static formatNotTeamRunTool(tool: string): string;

  /**
   * Writes a migration's id as Noldova Desktop accepts it: lowercase, with hyphens for underscores.
   * @param id The chat engine's migration id.
   * @returns The id.
   */
  public static formatMigrationId(id: string): string;

  /**
   * Composes the log line for a program that could not start, naming it by its executable's file name, the provider and
   * the provider's id ending it runs for, and the failure by its kind, never by its message.
   * @param program The executable's file name.
   * @param origin The kind and provider the program runs for, or `null` for a tool that runs for no provider.
   * @param kind The failure's kind: the error's name, and its code when it has one.
   * @returns The line.
   */
  public static formatProgramNotStarted(program: string, origin: ProcessOrigin | null, kind: string): string;
}

/** A sub-agent tool: its descriptor, the method it runs, and how it reads its input and the turn's token into that method's parameters. */
export declare class SubAgentMethod {
  /** What Noldova Desktop's tool registry takes. */
  public readonly descriptor: IToolDescriptor;
  /** The method it runs. */
  public readonly method: MethodName;
  /** Reads the tool's input and the turn's token into the method's parameters. */
  public readonly paramsOf: (input: JsonObject, token: string) => JsonObject;
  /** Creates the value. */
  public constructor(descriptor: IToolDescriptor, method: MethodName, paramsOf: (input: JsonObject, token: string) => JsonObject);
}

/**
 * One of TeamRun's tools: its descriptor, and the command-line command it runs.
 */
export declare class TeamRunTool {
  /** What Noldova Desktop's tool registry takes: the name, title, description, schema, hints, risk and deadline. */
  public readonly descriptor: IToolDescriptor;
  /** The command's name, such as `teamrun.listChats`. */
  public readonly command: string;

  /**
   * Initializes the tool.
   * @param descriptor The descriptor.
   * @param command The command's name.
   * @param values Which command value each argument becomes, by argument name; none by default.
   * @param defaults The command values given when an argument is left out; none by default.
   * @param callerValue The command value that carries the calling teammate's id, which the call's scope gives and no argument
   * can set; none by default.
   */
  public constructor(descriptor: IToolDescriptor, command: string, values?: ReadonlyMap<string, string>,
    defaults?: Readonly<Record<string, JsonValue>>, callerValue?: string | null);

  /** Whether the command takes the calling teammate's id, so a call needs a teammate's scope. */
  public get takesCaller(): boolean;

  /**
   * The command's values for a call's arguments: the defaults, then each argument the call gives, except a `false` flag, which
   * the command takes as unset, then, when the tool takes a caller, the caller's id, or an empty text for a call with no teammate.
   * @param input The call's checked arguments.
   * @param caller The calling teammate's id, or `null`; ignored unless the tool takes a caller. `null` by default.
   * @returns The values.
   */
  public toValues(input: JsonObject, caller?: string | null): Record<string, JsonValue>;
}

/**
 * TeamRun's read-only tools, which teammates reach over MCP: `teamrun_list_projects`, `teamrun_list_chats`, `teamrun_list_messages`,
 * `teamrun_list_approvals`, `teamrun_list_providers`, `teamrun_check_provider` and `teamrun_list_teammates`. Each asks no permission,
 * with a low risk and a deadline of 30 seconds, 60 for a provider's check, and at most 120; `teamrun_list_messages` lists 20 messages
 * when no limit is given. Each is marked read-only, so an MCP client calls it without asking, except a provider's check, marked open-world and not
 * read-only since it can open a session in the provider, so a client such as Codex asks the person first.
 */
export declare class TeamRunTools {
  /** Every tool that runs a command-line command, in the order `module.json` declares them. */
  public static readonly all: readonly TeamRunTool[];
  /**
   * `teamrun_open_panel`: opens a panel, `panel` one of `PanelName`'s values, and `chat_id` with `Chat` only; it asks no permission,
   * and since it isn't marked read-only, it is among the tools each provider runs without asking, as `closePanel` is; it is resumable,
   * since opening or closing a panel again changes nothing, and has a low risk and a deadline of 30 seconds, and at most 120.
   */
  public static readonly openPanel: IToolDescriptor;
  /** `teamrun_close_panel`: closes a panel, with the same arguments, risk and deadline as `openPanel`. */
  public static readonly closePanel: IToolDescriptor;
  /**
   * `teamrun_own_settings`, which reads what the caller's running reply runs with.
   */
  public static readonly ownSettings: IToolDescriptor;
  /** `teamrun_list_reminders`, which lists the caller's waiting reminders in its chat. */
  public static readonly listReminders: IToolDescriptor;

  /**
   * `teamrun_organization_place`: reads the calling teammate's place in each organization, as `MethodName.OrganizationPlaceRead` gives it;
   * read-only, with no arguments, and refused to a call that names no teammate.
   */
  public static readonly organizationPlace: IToolDescriptor;
  /**
   * `teamrun_answer_person`: shows the person the calling turn's answer to a message they sent while its reply runs; read-only, since it writes
   * only into that reply, so it also works in a read-only mode, and listed only to a turn whose adapter `answersPersonByTool`.
   */
  public static readonly answerPerson: IToolDescriptor;
  /**
   * `teamrun_take_waiting_messages`: takes the messages that wait for the calling turn's reply into it; read-only, since it writes only into that reply,
   * with no arguments, and listed only to a turn whose adapter `takesNotes`.
   */
  public static readonly takeWaitingMessages: IToolDescriptor;

  /**
   * `teamrun_read_organization`: reads the whole of each organization the calling teammate is placed in, or of the one `organization_id` names;
   * read-only, and refused to a call that names no teammate.
   */
  public static readonly readOrganization: IToolDescriptor;
}

/**
 * Handles `teamrun_open_panel` and `teamrun_close_panel`: asks the windows to open or close the panel, the caller's chat taken
 * from the call's scope.
 */
export declare class PanelTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id, which names a failure's module code.
   * @param windows The open windows.
   * @param open Whether the tool opens the panel; false closes it.
   */
  public constructor(moduleId: string, windows: IWindowsService, open: boolean);

  /**
   * Asks the window that shows the caller's chat, or else the window focused last, to open or close the panel.
   * @param call The call.
   * @returns What the window did, as TeamRun's own text.
   * @throws ToolFailureException `Refused` for an unknown chat, a chat given or left out against its panel, or a window that
   * refuses while the person types, and `Unavailable` when no window answers or for any other failure; the module code is `<module>.<code>`, such as
   * `teamrun.unavailable`.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Keeps a tool's answer within what Noldova Desktop takes: 256 KiB for each text and 2 MiB for the whole answer.
 */
export declare class FittedTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param tool The tool's own handler.
   */
  public constructor(tool: IToolHandler);

  /**
   * Runs the tool.
   * @param call The call.
   * @returns The tool's answer, with each text over 256 KiB in several texts, cut at a line's end where one is near and never inside a
   * character; neighbouring texts of one origin that are over it together are cut as one text, each on lines of its own; an answer over the
   * whole limit ends with a text that says the rest was left out.
   * @throws ToolFailureException The tool's own failure.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;

  /**
   * Puts the texts of an answer this class gave together again where it cut them.
   * @param content The answer's content.
   * @returns The content with each cut text whole, with nothing added where it was cut, and every other part as it is.
   */
  public static join(content: readonly ToolContent[]): readonly ToolContent[];
}

/**
 * Registers tools whose answers are kept within Noldova Desktop's limits.
 */
export declare class FittedTools implements IPageToolRegistry {
  /**
   * Initializes the registry.
   * @param tools The registry the tools go to.
   */
  public constructor(tools: IPageToolRegistry);

  /**
   * Registers a tool behind a `FittedTool`.
   * @param descriptor The tool.
   * @param handler Its own handler.
   * @returns The registration.
   */
  public register(descriptor: IToolDescriptor, handler: IToolHandler): Registration;
}

/**
 * What `teamrun_cancel_replies` answers.
 */
export declare class StoppedReplies {
  /**
   * The short answer for what a cancel stopped.
   * @param result The `ChatStoppedReply` of each stopped reply and of each ended one whose helpers were stopped, as `MethodName.ChatCancel` gives them.
   * @returns `stopped`, with each stopped reply's `id`, `teammateId` and `teammateName`, both `null` for a reply without a teammate, and
   * `helpersStopped`, with the same of each ended reply whose helpers were stopped.
   */
  public static answerOf(result: JsonValue): JsonObject;
}

/**
 * Handles a tool's calls by running its command-line command.
 */
export declare class CommandTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id, which names a failure's module code.
   * @param tool The tool.
   * @param handler The command's handler.
   */
  public constructor(moduleId: string, tool: TeamRunTool, handler: ICliCommandHandler);

  /**
   * Runs the command with the call's values and signal, and a console with no input and no events: asking gives `null`, as at
   * the end of the input, and a listener hears nothing.
   * @param call The call.
   * @returns The lines the command wrote, then its text, one per line, marked untrusted with the tool's origin.
   * @throws ToolFailureException `Refused` for a usage failure or a method's `InvalidParams`, `NotFound`, `Conflict` or
   * `Unauthorized`, and `Unavailable` for any other failure; a method's failure gives the module code `<module>.<code>`, such as
   * `teamrun.notFound`.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Which change a teammate's reply can't make because the reply couldn't record its result; a change tool refuses it.
 */
export declare enum ChangeGuard {
  /** No guard. */
  None = "None",
  /** The project of the caller's chat. */
  OwnProject = "OwnProject",
  /** The caller's chat. */
  OwnChat = "OwnChat",
  /** The caller's own membership of its chat. */
  OwnMembership = "OwnMembership",
  /** The calling teammate. */
  Caller = "Caller",
  /** A chat without a project whose folder holds files, which only the person moves, from the window. */
  ChatFiles = "ChatFiles",
  /** A new chat's place, which must be complete and in an organization the caller is placed in. */
  Place = "Place",
  /** An organization change, which must be in an organization the caller is placed in. */
  Organization = "Organization",
  /**
   * A chat folder change, naming its chat by `chat_id`, or by `teammate_id` for the caller's direct report's Organization chat, which opens when
   * it doesn't exist yet; the folder must be a full path, present for an attach or an add, one of the chat's extra folders for a remove, as typed,
   * resolved or with links followed, and an attach's chat must have no project.
   */
  ChatFolder = "ChatFolder",
  /** A chat something still goes on in, which only a call that says `anyway` archives. */
  OpenWork = "OpenWork"
}

/**
 * What a change's permission request shows the person, and the state the change acts on.
 */
export declare class ChangeView {
  /** What the change is on: the project's, chat's or teammate's id, the chat's and teammate's ids for a membership, or a new teammate's name. */
  public readonly subject: string;
  /** The request's one-line title. */
  public readonly title: string;
  /** The labeled details the person reads. */
  public readonly details: readonly IPermissionDetail[];
  /** The subject's state as JSON, which must be the same once the person allows the change. */
  public readonly state: string;
  /** The files counted in a chat's own folder that the request names, which the change then expects; `null` when it counts none. */
  public readonly files: number | null;
  /**
   * The folder a chat folder change attaches or adds: the given path resolved, `..` worked out and links followed, which the card shows and the
   * change sends in place of the given path; `null` when the change names none to send. With `locateAsync`, links aren't followed yet.
   */
  public readonly folder: string | null;
  /**
   * The risk the request asks at in place of the tool's default, as a teammate update that moves the teammate to another provider asks at High;
   * `null` for the tool's default.
   */
  public readonly risk: ToolRisk | null;
  /**
   * Looks at `folder` once the person allowed the change and gives its real path, for a folder on another network share than the chat's, which nothing
   * looks at before; it refuses one that is missing, can't be read or is really elsewhere. `null` when the folder was looked at already.
   */
  public readonly locateAsync: (() => Promise<string>) | null;

  /**
   * Initializes the view.
   * @param subject What the change is on.
   * @param title The title.
   * @param details The details.
   * @param state The state as JSON.
   * @param files The files counted in a chat's own folder; `null`, the default, when the view counts none.
   * @param folder The folder to send in place of the given path; `null`, the default, when the change names none.
   * @param risk The risk to ask at in place of the tool's default; `null`, the default, for the tool's default.
   * @param locateAsync Looks at the folder once allowed; `null`, the default, when it was looked at already.
   */
  public constructor(subject: string, title: string, details: readonly IPermissionDetail[], state: string, files?: number | null, folder?: string | null,
    risk?: ToolRisk | null, locateAsync?: (() => Promise<string>) | null);
}

/**
 * A permission request's title as Noldova Desktop takes it: on one line, with no control or bidirectional control character.
 */
export declare class PermissionTitle {
  /**
   * Cleans a title built from names and titles that people or agents wrote: removes each bidirectional embedding, override and isolate
   * (U+202A–U+202E and U+2066–U+2069), and turns each run of white space and control characters, such as a tab or a line break, into one space.
   * The marks U+061C, U+200E and U+200F, which place digits in a right-to-left name, and other format characters, such as the zero-width joiner
   * in an emoji, stay.
   * @param text The title as built.
   * @returns The title, trimmed.
   */
  public static clean(text: string): string;
}

/**
 * One of TeamRun's change tools: its descriptor, the method it calls, and whether and when it asks the person first.
 */
export declare class TeamRunChange {
  /** What Noldova Desktop's tool registry takes. */
  public readonly descriptor: IToolDescriptor;
  /** The method the tool calls. */
  public readonly method: MethodName;
  /** Whether the tool asks the person before it acts. */
  public readonly asks: boolean;
  /** Whether it asks for a change in the caller's own chat too; when false, it asks only for another chat's. */
  public readonly asksInOwnChat: boolean;
  /** The change it refuses outright. */
  public readonly guard: ChangeGuard;

  /**
   * Initializes the change.
   * @param descriptor The descriptor.
   * @param method The method.
   * @param fields Which payload field each argument fills, by argument name.
   * @param asks Whether it asks first; false by default.
   * @param guard The change it refuses; `None` by default.
   * @param defaults The payload fields given when their arguments are left out; none by default.
   * @param asksInOwnChat Whether it asks in the caller's own chat too; true by default.
   * @param answer Makes the tool's answer from the method's result; the result itself by default.
   */
  public constructor(descriptor: IToolDescriptor, method: MethodName, fields: ReadonlyMap<string, string>, asks?: boolean, guard?: ChangeGuard,
    defaults?: Readonly<Record<string, JsonValue>>, asksInOwnChat?: boolean, answer?: (result: JsonValue) => JsonValue);

  /**
   * The text the tool answers with.
   * @param result The method's result.
   * @returns The answer as JSON, or `Done.` when the method gives none.
   */
  public answerOf(result: JsonValue): string;

  /**
   * The method's payload for a call's arguments: the defaults, then the current values, then each argument the call gives.
   * @param input The call's checked arguments.
   * @param current The values a left-out argument keeps; none by default.
   * @returns The payload.
   */
  public payloadOf(input: JsonObject, current?: Readonly<Record<string, JsonValue>>): Record<string, JsonValue>;
}

/**
 * TeamRun's change tools, which teammates reach over MCP: each marks the point it sends, has a deadline of 30 seconds and at most 120,
 * and offers the person only Allow once and Deny. `teamrun_forget_project`, `teamrun_delete_chat`, `teamrun_delete_teammate`, `teamrun_move_teammates`,
 * `teamrun_delete_organization`, `teamrun_delete_unit_type` and `teamrun_delete_unit` are high risk, `teamrun_remove_teammate_from_chat`, `teamrun_cancel_replies`,
 * `teamrun_attach_chat_folder`, `teamrun_add_chat_folder`, `teamrun_remove_chat_folder`, `teamrun_create_teammate`, `teamrun_update_teammate` and the other organization tools medium, and the rest low; the medium and high ones ask
 * the person first, `teamrun_cancel_replies` only for another chat than the caller's.
 */
export declare class TeamRunChanges {
  /** Every tool that calls one method, in the order `module.json` declares them. */
  public static readonly all: readonly TeamRunChange[];
  /**
   * `teamrun_send_message`: sends `text` to `chat_id` as from the calling teammate's turn, without waiting for its replies; it asks nothing.
   * With `wake_when_done`, the turn is woken with a new turn once the replies, and their hand-offs in that chat, have ended.
   * With `urgent`, the message goes into the reply its teammate is writing, when the provider takes one there.
   */
  public static readonly send: IToolDescriptor;
  /**
   * `teamrun_message_report`: sends `text` to the Organization chat of `teammate_id`, a direct report of the calling teammate, in
   * `organization_id` or the first organization where it reports to the caller, making the chat when there is none; it asks as `send` does,
   * and always wakes the calling turn with a new turn once the replies, and their hand-offs in that chat, have ended, so it takes no `wake_when_done`.
   * It takes `urgent` as `send` does.
   */
  public static readonly messageReport: IToolDescriptor;
  /** `teamrun_reset_session`: resets a teammate's session in the caller's chat, or the caller's own, asking the person first for another's. */
  public static readonly resetSession: IToolDescriptor;
  /** `teamrun_move_command_to_background`: moves a direct report's running commands in a chat to the background, without asking. */
  public static readonly moveCommand: IToolDescriptor;
  /** `teamrun_propose_automation`, which always asks the person first. */
  public static readonly proposeAutomation: IToolDescriptor;
  /** `teamrun_flag_for_person`: puts one line in front of the person, for something that can wait, without asking. */
  public static readonly flag: IToolDescriptor;
  /** `teamrun_remove_flag`: takes back one of the caller's flags, without asking. */
  public static readonly removeFlag: IToolDescriptor;
  /** `teamrun_cancel_reminder`: cancels one of the caller's waiting reminders in its chat, without asking. */
  public static readonly cancelReminder: IToolDescriptor;
  /**
   * `teamrun_set_chat_settings`: sets or clears the model, effort or speed a teammate uses in the caller's chat, or the caller's own, asking the person
   * first for another's.
   */
  public static readonly setChatSettings: IToolDescriptor;
}

/**
 * Reads what a change acts on, for its permission request and to tell whether it changed before the person allowed it.
 */
export declare class ChangeSubjects {
  /**
   * Initializes the reader.
   * @param projects The projects.
   * @param chats The chats.
   * @param teammates The teammates.
   * @param providers The providers.
   * @param organization The organizations, which tell whether the caller is placed in a new chat's or an organization change's organization,
   * and what an organization change shows the person.
   * @param works Reads what still goes on in a chat, which the request to archive it names.
   * @param times Writes the time of a reminder in that request in the person's format.
   * @param platform The platform, as `process.platform` names it, which it is by default; on Windows a folder on another network share than the
   * caller's chat's folders, also one a link or a mapped drive leads to, is shown before anything looks at it.
   * @param realPathOfAsync Gives a folder's real path, with its links followed; `realpath` by default.
   */
  public constructor(projects: IProjectsService, chats: IChatsService, teammates: ITeammatesService, providers: IProvidersService,
    organization: IOrganizationService, works: Pick<IChatEngine, "readChatWorkAsync">, times: WrittenTimes, platform?: string,
    realPathOfAsync?: (path: string) => Promise<string>);

  /**
   * Reads what still goes on in a chat.
   * @param chatId The chat's id.
   * @returns What goes on, or `null` when nothing does or the chat doesn't exist.
   */
  public openWorkOfAsync(chatId: string): Promise<ChatWork | null>;

  /**
   * Turns a new chat's place fields into the teammate who answers there and its `place`, when the call names one.
   * @param payload The method's payload, with the place's organization, unit and teammate fields as the call named them.
   * @param teammateId The calling teammate, or `null` for a call that names none.
   * @returns The payload without those fields, with `teammateId` when the call named a teammate, and with `place` when it named an organization:
   * under the unit, or else under the teammate.
   * @throws {ToolFailureException} `Refused` with `Resources.chatTeammateRequired` when the call names neither a teammate nor a unit with a lead,
   * with `Resources.placeIncomplete` when the place lacks the organization or names neither a unit nor a teammate, and with `Resources.placeOutsideRefused` when the caller isn't placed in that organization.
   */
  public placedAsync(payload: Readonly<Record<string, JsonValue>>, teammateId: string | null): Promise<Record<string, JsonValue>>;

  /**
   * Checks that the caller is placed in an organization change's organization, and turns a new or moved unit's or teammate's
   * `under_unit_id` and `under_teammate_id` into its parent: its current one when the call names neither, or the top for a new one,
   * with its current place among its siblings, or the last, when the call names no order; a new unit without a type takes the organization's first.
   * @param change The change.
   * @param payload The method's payload, with the under fields as the call named them.
   * @param teammateId The calling teammate, or `null` for a call that names none.
   * @returns The payload without the under fields, and with the parent and order where the change places something.
   * @throws {ToolFailureException} `Refused` with `Resources.organizationOutsideRefused` when the caller isn't placed in the organization
   * or the call names no teammate, and with `Resources.underIncomplete` when the call names both under fields.
   */
  public organizedAsync(change: TeamRunChange, payload: Readonly<Record<string, JsonValue>>, teammateId: string | null): Promise<Record<string, JsonValue>>;

  /**
   * The fields a teammate's change clears besides the ones it names: its speed when the call names a model or a provider, and its
   * mode and context window when the call names a provider; none for another change, so a field the call leaves out keeps its value.
   * A call that names a model, effort, context window or provider also carries the provider it read the teammate on, so Core refuses it once the teammate
   * has moved.
   * @param change The change.
   * @param input The call's checked arguments.
   * @returns The cleared fields.
   */
  public clearedOfAsync(change: TeamRunChange, input: JsonObject): Promise<Readonly<Record<string, JsonValue>>>;

  /**
   * What a change that asks first shows the person.
   * @param change The change.
   * @param payload The method's payload.
   * @param chatId The caller's chat, whose folders tell which network share may be looked at before the person allows it; `null`, the default, for none.
   * @returns The view, or `null` when what it acts on isn't found, which the method then refuses.
   * @throws {ToolFailureException} `Refused` when it can't count the files of a deleted chat without a project, or when a chat folder change's
   * folder isn't a full path, is missing or can't be reached, isn't one of the chat's extra folders for a remove, or is attached to a chat in a project.
   */
  public viewOfAsync(change: TeamRunChange, payload: Readonly<Record<string, JsonValue>>, chatId?: string | null): Promise<ChangeView | null>;

  /**
   * Counts the files in a chat's own folder, without holding up Core's other requests.
   * @param chatId The chat.
   * @returns How many files it holds.
   * @throws {ToolFailureException} `Refused` when the folder can't be read, so the change does nothing.
   */
  public countFilesOfAsync(chatId: string): Promise<number>;
}

/**
 * Turns the failure of a method a tool called past its point of no return into the tool's.
 */
export declare class MethodFailures {
  /**
   * The tool failure for a method's failure.
   * @param moduleId The module's id, which names the module code.
   * @param error The failure.
   * @returns `OutcomeUncertain`, as Noldova Desktop reports any failure past the point of no return, with the error's message and, for a method's failure,
   * the module code `<module>.<code>`, such as `teamrun.notFound`.
   */
  public static of(moduleId: string, error: unknown): ToolFailure;

  /**
   * The tool failure for the failure of a method that changes nothing when it refuses, such as a read or an open that checks first.
   * @param moduleId The module's id, which names the module code.
   * @param error The failure.
   * @returns `Refused` with the module code for an invalid, missing, conflicting or unauthorized request, and otherwise what `of` gives.
   */
  public static ofRefusable(moduleId: string, error: unknown): ToolFailure;

  /**
   * The tool failure for a permission request the person didn't allow.
   * @param decision The request's decision.
   * @returns `Expired` or `Withdrawn` when nobody answered in time or the call ended first, and `Denied` otherwise; each says nothing changed.
   */
  public static ofDecision(decision: PermissionDecision): ToolFailure;
}

/**
 * Handles a change tool's calls: refuses its guarded change, asks the person first when the change does, and calls its method.
 */
export declare class MethodTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param change The change.
   * @param handler The method's handler.
   * @param subjects What reads the change's subject.
   * @param chats The chats, which give the caller's project.
   * @param placer The handler of `MethodName.TeammatePlace`, which places the calling teammate at the top of the organization the change creates;
   * `null` by default, for a change that creates none.
   * @param opener The handler of `MethodName.OrganizationReportChatOpen`, which opens the Organization chat of the direct report a chat folder change
   * names by `teammate_id`; `null` by default, for a change that names its chat by `chat_id` only.
   * @param senders What gives a running turn's sender token, sent with a change that names who made it; `null` by default, for one that doesn't.
   */
  public constructor(moduleId: string, change: TeamRunChange, handler: IMethodHandler, subjects: ChangeSubjects, chats: IChatsService,
    placer?: IMethodHandler | null, opener?: IMethodHandler | null, senders?: ISenderTokens | null);

  /**
   * Makes the change for the caller its scope names.
   * @param call The call.
   * @returns The method's answer as JSON, or `Resources.changeDone` when it answers nothing, marked with the tool's origin.
   * @throws ToolFailureException `Refused` for a guarded change, a call whose scope names no chat and teammate (`Resources.unscopedCallRefused`), or an
   * organization change whose card can't be built (`Resources.organizationSubjectMissing`); `Denied`, `Expired` or `Withdrawn` when the person didn't allow it;
   * `Stale` when what the person allowed changed first; and the method's failure as `MethodFailures.of` gives it.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_run_in_background`: starts the command through Core's in-process start, which runs every check, and asks the person
 * through the call's own permission request where Core would show its card, so the call's deadline waits for the answer.
 */
export declare class CommandStartTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param senders What gives a running turn's sender token.
   * @param commands What starts a command whose ask the caller makes.
   */
  public constructor(moduleId: string, senders: ISenderTokens, commands: ISenderCommands);

  /**
   * Starts the command under the turn's sender token. Where Core says the command needs the person's answer, it asks first, with a High
   * request with Allow once and Deny that names the command, the folder's real path and what the command is for; in a mode that asks for
   * nothing it starts without a request. Core then checks again that the turn runs, its mode isn't read-only, the folder is the same and a
   * command that needed no answer still needs none, right before it starts the command. A start Core would refuse raises no request. The
   * call marks sending right before the start.
   * @param call The call.
   * @returns The running task as JSON, marked with the tool's origin.
   * @throws ToolFailureException `Refused` when the session's turn has ended, the person's answer as `MethodFailures.ofDecision` gives it when
   * they didn't allow it, and Core's failure as `MethodFailures.of` gives it.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_send_message`: asks the person first through the call's own permission request, so the call's deadline waits for the
 * answer, then sends as the teammate whose running turn opened the call's session, through Core's in-process send that skips Core's own ask.
 */
export declare class SendTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param senders What gives a running turn's sender token.
   * @param sends What describes a send's ask and sends it once allowed.
   * @param teammates The teammates the text may mention.
   */
  public constructor(moduleId: string, senders: ISenderTokens, sends: ISenderSends, teammates: ITeammatesService);

  /**
   * Sends the text, with the teammates it mentions, under the turn's sender token, once the person allows it: a medium-risk request with Allow once
   * and Deny, naming the chat, whose reply it starts as `ISenderSends.describeSendAsync` says, and the text, which TeamRun's approval allows without
   * asking in a mode that skips asking. After an allow it describes the send again and sends only when Starts is unchanged. A send Core would
   * refuse raises no request, and then fails as Core refuses it.
   * @param call The call.
   * @returns The send's result as JSON, marked with the tool's origin.
   * @throws ToolFailureException `Refused` when `chat_id` or `text` is blank or the session's turn has ended, the person's answer as
   * `MethodFailures.ofDecision` gives it when they didn't allow it, `Stale` when Starts changed before the allow, and Core's failure as
   * `MethodFailures.of` gives it.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;

  /**
   * Sends text to a chat, as `handleAsync` does, with the permission request naming the given tool.
   * @param call The call.
   * @param chatId The chat.
   * @param text The text, which starts the teammates it addresses with `@<name>` at its start or at the start of a line.
   * @param tool The tool name the permission request's action names.
   * @param isWaking Whether the calling turn is woken once the replies end: the call's `wake_when_done` for `teamrun_send_message`, always for
   * `teamrun_message_report`.
   * @param isUrgent Whether the message goes into the reply its teammate is writing: the call's `urgent`.
   * @returns The send's result.
   * @throws ToolFailureException as `handleAsync` does.
   */
  public sendToAsync(call: ToolCall, chatId: string, text: string, tool: string, isWaking: boolean, isUrgent: boolean): Promise<JsonObject>;
}

/**
 * Handles `teamrun_organization_place`: reads the calling teammate's place in each organization.
 */
export declare class OrganizationPlaceTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param handler The handler of `MethodName.OrganizationPlaceRead`.
   */
  public constructor(moduleId: string, handler: IMethodHandler);

  /**
   * The calling teammate its scope names.
   * @param call The call.
   * @returns The teammate's id.
   * @throws ToolFailureException `Refused` with `Resources.teammateOnlyRefused` for a call that names no teammate.
   */
  public static callerOf(call: ToolCall): string;

  /**
   * Reads the place.
   * @param call The call.
   * @returns The places as JSON, marked with the tool's origin.
   * @throws ToolFailureException `Refused` for a call that names no teammate, and the method's failure as `MethodFailures.ofRefusable` gives it.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_read_organization`: reads the whole of each organization the calling teammate is placed in, asking the person nothing.
 */
export declare class OrganizationReadTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param organization The organizations.
   * @param teammates The teammates, for their names.
   */
  public constructor(organization: IOrganizationService, teammates: ITeammatesService);

  /**
   * Reads the organizations: each one's id, name and unit types, its units with their type, parent and lead, and its teammates with
   * their unit and manager, both depth-first in placement order, as the left menu shows them.
   * @param call The call, whose `organization_id`, when given, picks one organization.
   * @returns The organizations as JSON, marked with the tool's origin.
   * @throws ToolFailureException `Refused` with `Resources.teammateOnlyRefused` for a call that names no teammate, and with
   * `Resources.organizationReadOutsideRefused` when `organization_id` names an organization the caller isn't placed in.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_message_report`: opens the Organization chat of the caller's direct report and sends there as `SendTool` does.
 */
export declare class ReportTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param handler The handler of `MethodName.OrganizationReportChatOpen`.
   * @param send The send tool that sends to the chat.
   */
  public constructor(moduleId: string, handler: IMethodHandler, send: SendTool);

  /**
   * Opens the report's chat and sends to it, always waking the calling turn once the replies end.
   * @param call The call.
   * @returns The `organizationId`, `chatId` and `made` of the chat and the send's result as `sent`, marked with the tool's origin.
   * @throws ToolFailureException `Refused` for a call that names no teammate, and for a blank `teammate_id`, `text` or given `organization_id`; the method's
   * failure as `MethodFailures.ofRefusable` gives it, such as a teammate that isn't a direct report; and the send's failures as `SendTool.sendToAsync`
   * gives them.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_move_command_to_background`: moves every command a direct report's running reply in a chat offers to the background, through
 * `MethodName.ReportCommandMove` with the calling turn's token, without asking the person, since a move ends nothing and the command keeps running in
 * the background.
 */
export declare class CommandMoveTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param handler The handler of `MethodName.ReportCommandMove`.
   * @param senders The source of the calling turn's token.
   */
  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens);

  /**
   * Moves the commands of `teammate_id`'s running reply in `chat_id`.
   * @param call The call.
   * @returns The reply's message, marked with the tool's origin.
   * @throws ToolFailureException `Refused` for a blank `teammate_id` or `chat_id` and once the calling turn has ended; the method's failure as
   * `MethodFailures.ofRefusable` gives it, such as a teammate that isn't a direct report or a reply with nothing to move.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_answer_person`: shows the person the calling turn's answer to the messages they sent into its reply, through
 * `MethodName.PersonAnswer` with the calling turn's token.
 */
export declare class AnswerPersonTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param handler The handler of `MethodName.PersonAnswer`.
   * @param senders The source of the calling turn's token.
   */
  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens);

  /**
   * Shows `text` to the person.
   * @param call The call.
   * @returns That the answer was shown, marked with the tool's origin.
   * @throws ToolFailureException `Refused` for a blank `text` and once the calling turn has ended; the method's failure as
   * `MethodFailures.ofRefusable` gives it when no message of the person's waits for an answer.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_take_waiting_messages`: takes the messages that wait for the calling turn's reply into it, through
 * `MethodName.WaitingMessagesTake` with the calling turn's token.
 */
export declare class TakeWaitingMessagesTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param handler The handler of `MethodName.WaitingMessagesTake`.
   * @param senders The source of the calling turn's token.
   */
  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens);

  /**
   * Takes the waiting messages in.
   * @param call The call.
   * @returns How many come in and which stay, marked with the tool's origin.
   * @throws ToolFailureException `Refused` once the calling turn has ended; the method's failure as `MethodFailures.ofRefusable` gives it when the
   * reply can't take a message in.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_flag_for_person` and `teamrun_remove_flag`: raises or takes back a flag for the person, through `MethodName.PersonFlagAdd` or
 * `MethodName.PersonFlagRemove` with the calling turn's token.
 */
export declare class PersonFlagTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param descriptor The tool's descriptor.
   * @param handler The method's handler.
   * @param senders The source of the calling turn's token.
   * @param argument The tool's required argument.
   * @param field The method's parameter that takes it.
   * @param optionals The tool's optional arguments, each with the method's parameter that takes it; none by default.
   */
  public constructor(moduleId: string, descriptor: IToolDescriptor, handler: IMethodHandler, senders: ISenderTokens, argument: string, field: string,
    optionals?: ReadonlyMap<string, string>);

  /**
   * Calls the method with the arguments.
   * @param call The call.
   * @returns The method's answer as JSON, marked with the tool's origin.
   * @throws ToolFailureException `Refused` for a blank argument and once the calling turn has ended; the method's failure as
   * `MethodFailures.ofRefusable` gives it, such as a sixth flag.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_list_reminders` and `teamrun_cancel_reminder`: lists the calling teammate's waiting reminders in its chat or cancels one, through
 * `MethodName.OwnReminderList` or `MethodName.OwnReminderCancel` with the calling turn's token, and asks no one.
 */
export declare class OwnRemindersTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param descriptor The tool's descriptor.
   * @param handler The method's handler.
   * @param senders The source of the calling turn's token.
   * @param cancels Whether the tool cancels the reminder its `reminder_id` names, rather than listing them.
   */
  public constructor(moduleId: string, descriptor: IToolDescriptor, handler: IMethodHandler, senders: ISenderTokens, cancels: boolean);

  /**
   * Calls the method.
   * @param call The call.
   * @returns The method's answer as JSON, marked with the tool's origin.
   * @throws ToolFailureException `Refused` for a blank argument and once the calling turn has ended; the method's failure as
   * `MethodFailures.ofRefusable` gives it, such as a reminder that no longer waits.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_own_settings`: reads what the calling turn's reply runs with, through `MethodName.RunningSettingsRead`, and asks no one.
 */
export declare class OwnSettingsTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param handler The handler of `MethodName.RunningSettingsRead`.
   * @param senders The source of the calling turn's token.
   */
  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens);

  /**
   * Reads the settings.
   * @param call The call, which takes no arguments.
   * @returns The provider, model, effort, speed and mode as JSON, without those that aren't set.
   * @throws ToolFailureException `Refused` when the calling turn has ended.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_propose_automation`: shows the person the task, when it starts and the mode, and saves nothing until they allow it, in every mode. A
 * run that an automation started can't propose one.
 */
export declare class AutomationProposeTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param automations The automations, which it saves the allowed one in.
   * @param engine The engine, which knows the caller's mode and whether an automation started the calling turn.
   * @param senders The source of the calling turn's token.
   * @param chats The chats, to name the chat in the ask.
   * @param teammates The teammates, to name the teammate in the ask.
   */
  public constructor(moduleId: string, automations: Pick<IAutomationsService, "addAsync">,
    engine: Pick<IAutomationEngine, "automationModeAsync" | "startedByItselfAsync">, senders: ISenderTokens, chats: IChatsService,
    teammates: ITeammatesService);

  /**
   * Asks the person and saves the automation once they allow it.
   * @param call The call.
   * @returns A line that it was added.
   * @throws {ToolFailureException} `Refused` for a run an automation started, for an ended turn and for a time or repository that isn't valid; the
   * person's denial.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/** An issue or pull request as the GitHub module's `git-github.references` answers it, with the fields TeamRun reads. */
export interface IGitHubItem {
  /** What it is: `Issue` or `PullRequest`. */
  readonly kind: string;
  /** When it was closed, or `null` while it is open. */
  readonly closedAt: number | null;
}

/** What happened in a repository, as the GitHub module's `git-github.repositoryEvents` answers it, with the fields TeamRun reads. */
export interface IGitHubRepositoryEvent {
  /** What tells the event from every other one of the repository. */
  readonly id: string;
  readonly number: number;
  readonly isPullRequest: boolean;
  /** Whether the person who caused it, for checks the pull request's author, is known to be able to write to the repository. */
  readonly canWrite: boolean;
  /** Whether the signed-in account caused it. */
  readonly isOwn: boolean;
  /** Whether the signed-in account opened the issue or the pull request. */
  readonly isOnOwnItem: boolean;
  /** The id of the person who caused it, for checks the pull request's author; `null` where GitHub names none. */
  readonly actorId: string | null;
  /** Whether it is about a pull request whose branch lies in another repository, or one GitHub doesn't name. */
  readonly isFromFork: boolean;
}

/** The GitHub module's service for what happens in a repository, `git-github.repositoryEvents`, as TeamRun calls it. */
export interface IGitHubRepositoryEvents {
  /**
   * Waits, without a time limit, until the module has finished reading the stored sign-ins or stops.
   * @param signal Cancels the wait; the promise then rejects with the signal's reason.
   * @returns A promise that resolves when reading has finished, whether or not it succeeded, or when the module stops before that.
   */
  waitForSignInsAsync(signal: AbortSignal): Promise<void>;
  /**
   * Reads what happened since the place an earlier read reached.
   * @param host The repository's host.
   * @param path The repository's owner and name.
   * @param kind The event's name there.
   * @param since The earlier read's `until`, unchanged, or `null` to start now, which answers no events.
   * @param signal Withdraws the call.
   * @returns The events and the place reached, which is `null` while signed out or for a repository GitHub doesn't show.
   * @throws {MethodFailureException} When GitHub can't be read for another reason.
   */
  readAsync(host: string, path: string, kind: string, since: string | null, signal: AbortSignal): Promise<{
    readonly rows: readonly IGitHubRepositoryEvent[];
    readonly until: string | null;
    /** Why the read couldn't go on from `since`, such as `OtherRepository`, or `null`. */
    readonly restart: string | null;
    /** The repository's id, `null` where `until` is. */
    readonly repositoryId: string | null;
    /** The id of the account it was read with, `null` where `until` is. */
    readonly accountId: string | null;
    readonly isSignedIn: boolean;
  }>;
  /**
   * Asks whether a read's repository and account are still the same ones, and who of these people can write to the repository now.
   * @param host The repository's host.
   * @param path The repository's owner and name.
   * @param repositoryId The read's repository.
   * @param accountId The read's account.
   * @param actorIds The people, at most 40, each once.
   * @param signal Withdraws the call.
   * @returns The state, `Checked` where the people were asked for, and those of them who can write.
   * @throws {MethodFailureException} When GitHub can't be asked.
   */
  checkActorsAsync(host: string, path: string, repositoryId: string, accountId: string, actorIds: readonly string[], signal: AbortSignal): Promise<{
    readonly state: string;
    readonly writerIds: readonly string[];
  }>;
}

/**
 * Looks at GitHub for the automations through the GitHub module, an optional dependency. Only what a person who can write to the repository caused starts
 * a run, a comment of the signed-in account's own never does, nor do checks of a pull request from a fork, and a rule for one's own items leaves out the rest.
 */
export declare class GitHubAutomationWatcher implements IAutomationWatcher {
  /** @param find Finds the GitHub module's service, or `null` while the module isn't on. */
  public constructor(find: () => IGitHubRepositoryEvents | null);
  /** Whether a service found by its name has the methods TeamRun calls. */
  public static isRepositoryEvents(service: object): service is IGitHubRepositoryEvents;
  public readAsync(watch: AutomationWatch, cursor: string | null, signal: AbortSignal): Promise<AutomationFindings>;
  public checkAsync(watch: AutomationWatch, origin: AutomationOrigin, actorIds: readonly string[], signal: AbortSignal): Promise<AutomationCheck>;
}

/** The GitHub module's service for one issue or pull request, `git-github.references`, as TeamRun calls it. */
export interface IGitHubReferences {
  /**
   * Reads the issue or pull request with this number.
   * @param host The repository's host.
   * @param path The repository's owner and name.
   * @param number The number.
   * @param signal Withdraws the call.
   * @returns The item, or `null` only when GitHub answered "not found", which it also does for a repository no signed-in account can read.
   * @throws {MethodFailureException} When it can't be read for another reason, such as nobody being signed in.
   */
  readAsync(host: string, path: string, number: number, signal: AbortSignal): Promise<IGitHubItem | null>;

  /**
   * Says whether a signed-in account can read the repository, which tells an issue that isn't there from one in a repository GitHub doesn't show.
   * @param host The repository's host.
   * @param path The repository's owner and name.
   * @param signal Withdraws the call.
   * @returns Whether GitHub shows the repository.
   * @throws {MethodFailureException} When GitHub can't be asked, such as when nobody is signed in.
   */
  canReadAsync(host: string, path: string, signal: AbortSignal): Promise<boolean>;
}

/** Handles `teamrun_give_issue`: reads the issue first, so that the caller hears of one that isn't there. */
export declare class IssueGiveTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param giver The tool that gives the issue or takes it away.
   * @param find Finds the GitHub module's service, or `null` while that module isn't on.
   * @param timeout How long the read may take, in milliseconds.
   */
  public constructor(giver: IToolHandler, find: () => IGitHubReferences | null, timeout?: number);

  /** Whether a published service is the GitHub module's service for one issue or pull request. */
  public static isGitHubReferences(service: object): service is IGitHubReferences;

  /**
   * Gives the issue once GitHub shows it as an open issue, and also when it can't be read, which the answer then says with the reason. Taking an issue
   * away reads nothing.
   * @param call The call.
   * @returns The giver's answer, or a line that the issue was given unread.
   * @throws {ToolFailureException} `Refused` when GitHub shows the repository but not the issue, when it is closed or a pull request; and the giver's failures.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_reset_session`: resets the session of a teammate in the caller's chat, or the caller's own, through
 * `MethodName.ChatSessionReset` with the calling turn's token.
 */
export declare class SessionResetTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param handler The handler of `MethodName.ChatSessionReset`.
   * @param senders The source of the calling turn's token.
   * @param chats The chats, to name the chat in the ask.
   * @param teammates The teammates, to name the teammate in the ask.
   */
  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens, chats: IChatsService, teammates: ITeammatesService);

  /**
   * Resets the session of `teammate_id`, or the caller's own without it; another teammate's only after the person allows it, in an ask that names the
   * teammate and the chat.
   * @param call The call.
   * @returns The divider the reset posted, marked with the tool's origin.
   * @throws ToolFailureException `Refused` without a running turn or a teammate, for a blank `teammate_id`, or for a teammate that
   * isn't in the chat; the person's refusal; and the method's failure as `MethodFailures.ofRefusable` gives it.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles `teamrun_set_chat_settings`: sets or clears the model, effort or speed a teammate uses in the caller's chat, or the caller's own, through
 * `MethodName.ChatSetMemberSettings` with the calling turn's token.
 */
export declare class ChatSettingsTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param handler The handler of `MethodName.ChatSetMemberSettings`.
   * @param senders The source of the calling turn's token.
   * @param chats The chats, to name the chat in the ask.
   * @param teammates The teammates, to name the teammate in the ask.
   */
  public constructor(moduleId: string, handler: IMethodHandler, senders: ISenderTokens, chats: IChatsService, teammates: ITeammatesService);

  /**
   * Sets the given `model`, `effort` and `speed` of `teammate_id`, or the caller's own without it, replacing what was set for it in the chat
   * before, or clears them with `clear`; another teammate's only after the person allows it, in an ask that names the teammate, the chat and the values.
   * @param call The call.
   * @returns The changed member, marked with the tool's origin.
   * @throws ToolFailureException `Refused` for a blank argument, for values with `clear` or neither, without a running turn or a
   * teammate, or for a teammate that isn't in the chat; the person's refusal; and the method's failure, such as a value the provider doesn't
   * offer, as `MethodFailures.ofRefusable` gives it.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * Handles a sub-agent tool, `teamrun_start_sub_agent`, `teamrun_wait_sub_agents` or `teamrun_stop_sub_agent`, or
 * `teamrun_run_in_background`, for the running turn that opened the call's session.
 */
export declare class SubAgentTool implements IToolHandler {
  /**
   * Initializes the handler.
   * @param moduleId The module's id.
   * @param descriptor The tool's descriptor; the call marks sending when it does.
   * @param handler The method's handler.
   * @param senders What gives a running turn's sender token.
   * @param paramsOf Turns the call's arguments and the turn's sender token into the method's parameters.
   */
  public constructor(moduleId: string, descriptor: IToolDescriptor, handler: IMethodHandler, senders: ISenderTokens,
    paramsOf: (input: JsonObject, token: string) => JsonObject);

  /**
   * Calls the method under the turn's sender token.
   * @param call The call.
   * @returns The method's answer as JSON, marked with the tool's origin.
   * @throws ToolFailureException `Refused` when the session's turn has ended, and the method's failure as `MethodFailures.of` gives it.
   */
  public handleAsync(call: ToolCall): Promise<ToolResult>;
}

/**
 * The `teamrun_run_in_background` tool's descriptor, and how it turns its arguments into `CommandStartParams`. It runs any command
 * the person's shell runs, so it is destructive, open-world and of high risk: it isn't among a turn's approved tools, so each call
 * asks as the provider's own shell would.
 */
export declare class CommandTools {
  /**
   * The tool, with `command` and `description`.
   */
  public static readonly run: IToolDescriptor;

  /**
   * Turns the call's arguments into the method's parameters.
   * @param input The call's arguments.
   * @param token The turn's sender token.
   * @returns The `CommandStartParams` as JSON.
   */
  public static runParamsOf(input: JsonObject, token: string): JsonObject;
}

/**
 * The sub-agent tools' descriptors, and how each turns its arguments into its method's parameters. Starting and stopping change
 * nothing outside the turn's own reply and stay within the turn's permission, so neither is destructive nor open-world; waiting is
 * read-only and may take up to 50 seconds, inside Codex's 60-second tool timeout.
 */
export declare class SubAgentTools {
  /** `teamrun_start_sub_agent`: starts an explorer or a helper on a brief and answers at once with its row. */
  public static readonly start: IToolDescriptor;
  /** `teamrun_wait_sub_agents`: waits for the turn's sub-agents for at most `seconds`, 30 by default and at most 50. */
  public static readonly wait: IToolDescriptor;
  /** `teamrun_stop_sub_agent`: stops one of the turn's sub-agents, with `teamrun_wait_sub_agents` as its next tool. */
  public static readonly stop: IToolDescriptor;
  /** The three, in the order `module.json` declares them. */
  public static readonly all: readonly IToolDescriptor[];
  /** The three with the method each runs and how it reads its input into that method's parameters. */
  public static readonly methods: readonly SubAgentMethod[];

  /**
   * The parameters of `SubAgentStart`.
   * @param input The call's arguments.
   * @param token The turn's sender token.
   * @throws JsonException when an argument is missing or of the wrong type; it names the argument's path.
   */
  public static startParamsOf(input: JsonObject, token: string): JsonObject;

  /**
   * The parameters of `SubAgentWait`: all of the turn's sub-agents when `sub_agent_ids` is left out, for 30 seconds when `seconds` is.
   * @param input The call's arguments.
   * @param token The turn's sender token.
   * @throws JsonException when an argument is missing or of the wrong type; it names the argument's path.
   */
  public static waitParamsOf(input: JsonObject, token: string): JsonObject;

  /**
   * The parameters of `SubAgentStop`.
   * @param input The call's arguments.
   * @param token The turn's sender token.
   * @throws JsonException when an argument is missing or of the wrong type; it names the argument's path.
   */
  public static stopParamsOf(input: JsonObject, token: string): JsonObject;
}

/**
 * The command-line part's context inside the runtime: it keeps the commands the part registers, answers their requests
 * with the runtime part's own method handlers, and keeps their secrets in the runtime part's own.
 */
export declare class InProcessCliContext implements ICliPartContext {
  /** The module's id. */
  public readonly moduleId: string;
  /** The registered commands, by name. */
  public readonly commands: Map<string, ICliCommandHandler>;
  /** The commands' secrets, kept in the runtime part's own once the command's signal is checked; never read back. */
  public readonly secrets: ICliSecrets;

  /**
   * Initializes the context.
   * @param moduleId The module's id.
   * @param methods The part's method handlers, by qualified name.
   * @param secrets The runtime part's secrets, which the commands' secrets go to.
   */
  public constructor(moduleId: string, methods: ReadonlyMap<string, IMethodHandler>, secrets: IModuleSecrets);

  /**
   * Keeps a command.
   * @param name The command's name.
   * @param handler The command's handler.
   */
  public registerCommand(name: string, handler: ICliCommandHandler): void;

  /**
   * Answers a command's request with the method's handler, as the client `teamrun.tools` on connection 0.
   * @param method The method's qualified name.
   * @param payload The request's payload.
   * @param signal Aborts the request.
   * @returns The method's payload.
   * @throws RuntimePartException when the part registers no such method; the method's own failure reaches the caller.
   */
  public requestAsync(method: string, payload: JsonValue, signal: AbortSignal): Promise<JsonValue>;
}

/** Reads the address of a pushed clone's remote through the Git module. */
export declare class PushRemotes implements IPushRemotes {
  /** @param find Finds the Git module's repositories, or gives `null` while the module isn't running. */
  public constructor(find: () => IGitRepositories | null);
  public get isReady(): boolean;
  public get hasMessages(): boolean;
  public readAsync(folder: string, remote: string): Promise<PushRemote | null>;
  public readMessagesAsync(folder: string, remote: string, branch: string, commitId: string, previousCommitId: string | null): Promise<readonly string[] | null>;
}

/**
 * Where `CreatedPullRequests` keeps a pull request a teammate opened; Core's chats are one.
 */
export interface ICreatedPullRequestStore {
  /**
   * Keeps the pull request once per chat and page.
   * @param pullRequest The pull request.
   * @param teammateId The teammate that opened it, or `null` for one from before every reply had a teammate.
   * @returns `true` when it is new, `false` when it was already kept.
   */
  recordPullRequestAsync(pullRequest: CreatedPullRequest, teammateId: string | null): Promise<boolean>;
}

/**
 * Keeps the pull requests teammates open through the GitHub module's `git_github_pr_create` tool, for the chat and teammate whose session called it, and
 * tells the windows about each new one with `PullRequestCreated`.
 */
export declare class CreatedPullRequests {
  /**
   * Initializes the keeper.
   * @param chats The chats, which keep the pull requests.
   * @param events Where `PullRequestCreated` goes.
   * @param log Where an answer it can't read or keep is written.
   * @param clock When a pull request is kept; the current time by default.
   */
  public constructor(chats: ICreatedPullRequestStore, events: IEventSink, log: ILog, clock?: () => Date);

  /**
   * Reads the pull request from the tool's answer, the `HostItem` JSON of its first text, and keeps it for the chat: its host from its page's
   * address, its repository's owner and name, its number and its head branch. An answer it can't read, and a failure to keep it, are written to
   * the log and never fail the call; one the chat already kept sends no event.
   * @param chatId The chat whose session called the tool.
   * @param teammateId The teammate whose session called it, or `null` for a session without one.
   * @param result The tool's answer.
   */
  public keepAsync(chatId: string, teammateId: string | null, result: ToolResult): Promise<void>;
}

/**
 * A turn's agent session of Noldova Desktop's tool registry, as TeamRun's MCP server sees it.
 */
export declare class RuntimeToolSession implements ITurnToolSession {
  /**
   * Initializes the session.
   * @param session The registry's session.
   * @param openPage Opens the chat's Browser page, for a Browser tool's call that finds it closed, which then runs again until the page shows,
   * within the tool's deadline; none by default.
   * @param timer Waits between those calls; Node's timers by default.
   * @param record Takes each Browser call's record for its step in the reply: the result's fields, or a failure's code and module code
   * under `failure`, and its first image; none by default.
   * @param calls The served calls in flight, shared with the permission answerer: each call is opened in it under the `callId` it
   * passes to the registry, and closed when the call ends; a set of its own by default.
   * @param opened Takes the result of each `git_github_pr_create` call that opened a pull request; none by default.
   * @param former The sessions bound to the workspaces the chat had before it moved. A Browser tool's call that finds the page in another workspace
   * runs in them, one after another, and later Browser calls start with the one that found it; none by default.
   */
  public constructor(session: ToolSession, openPage?: ((signal: AbortSignal) => Promise<void>) | null, timer?: ITimer,
    record?: (call: ToolCallRecord) => void, calls?: ServedCalls, opened?: ((result: ToolResult) => void) | null,
    former?: readonly ToolSession[]);

  /**
   * The registry's session's id, which its tool calls and permission requests name.
   */
  public get id(): string;

  /**
   * Whether an id is the registry's session's or one of the former ones'.
   * @param id The id a permission request names.
   * @returns Whether it is.
   */
  public isSession(id: string): boolean;

  /**
   * Lists TeamRun's own tools, those named `teamrun_`, as MCP tools: name, title when there is one, description, input schema,
   * output schema when there is one, and the read-only, destructive and open-world hints.
   * @returns The tools.
   */
  public listToolsAsync(): Promise<readonly JsonObject[]>;

  /**
   * Names the tools `listToolsAsync` lists whose modules declare them as only reading, where they register them, for a turn in a read-only mode.
   * @returns The names, in the order the session lists them.
   */
  public readTools(): readonly string[];

  /**
   * Calls one of TeamRun's tools in the session.
   * @param name The tool's name.
   * @param input The arguments.
   * @param signal Withdraws the call.
   * @returns The MCP `tools/call` result: the content, with images as `image` items, and the structured fields as
   * `structuredContent`, or for a failure `isError` with `<code> (<module code>): <message>` and the failure's content; a tool that
   * isn't TeamRun's is refused without a call.
   */
  public callToolAsync(name: string, input: JsonObject, signal: AbortSignal): Promise<JsonObject>;

  /**
   * Ends the registry's session and the former ones, which aborts their calls in flight.
   */
  public end(): void;
}

/**
 * Signs in to a shared HTTP MCP server with OAuth 2.1 through the MCP SDK's client: discovery from the server's 401 and its metadata, dynamic
 * client registration, the authorization code with PKCE in the person's browser, and a redirect to a one-use listener on 127.0.0.1 at a port the
 * system picks, open for five minutes at most. The client, its tokens and when the access token expires are kept in Noldova Desktop's secret store
 * under the sign-in's reference, never logged or written elsewhere.
 */
export declare class SharedMcpOauth implements ISharedMcpSignIn {
  /**
   * @param secrets Noldova Desktop's secret store of the module.
   * @param log The module's log, where a failure of a sign-in's listener once it listens is written by its kind.
   * @param expiry Gives each started sign-in the signal whose abort ends it while the browser hasn't answered, with `sharedMcpSignInTimedOut`;
   * by default it aborts after five minutes. Once the answer arrives, the signal no longer ends the sign-in.
   * @param now The clock that expiry is read against.
   * @param deadline Gives each request to the server or its authorization server the signal whose abort ends it; by default it aborts after
   * five seconds.
   * @param serverOf Makes each sign-in's listener; by default an HTTP server.
   */
  public constructor(secrets: IModuleSecrets, log: IModuleLog, expiry?: () => AbortSignal, now?: () => number, deadline?: () => AbortSignal, serverOf?: () => Server);
  /**
   * Registers the sign-in under `reference` at once, ending an earlier one there without an answer, then asks the server for its 401, registers
   * TeamRun as a client and returns the address of the authorization server's sign-in page, or `null` when a Sign out or a later start of the same
   * reference ended it first. The listener
   * answers one request at its callback path, ending the sign-in: refused when its state isn't the one sent or it carries an error, otherwise the
   * code is exchanged for tokens, which are saved. A request at another path gets 404 and doesn't end it.
   * @throws The server's or the SDK's error when discovery or registration fails, or `RuntimePartException` when the server sends no sign-in page.
   */
  public startAsync(url: string, reference: string, finished: (access: SharedMcpAccess) => void): Promise<string | null>;
  /**
   * Reads the access token; one that expires within a minute is refreshed first, and the new tokens are saved. Refused when no sign-in is saved,
   * none can renew it, or the refresh fails. Reads of the same reference share one refresh.
   * @throws The store's error when it can't read the sign-in.
   */
  public accessAsync(url: string, reference: string): Promise<SharedMcpAccess>;
  /** Removes the saved sign-in. */
  public signOutAsync(reference: string): Promise<void>;
}

/**
 * Answers a shared MCP server's account sign-in from the GitHub module's `git-github.access`, an optional dependency, read afresh for each
 * listing and each turn so signing out of GitHub stops the next turn's token; the token is never logged or kept.
 */
export declare class SharedMcpAccounts implements ISharedMcpAccounts {
  /**
   * @param find Finds the GitHub module's access service, or `null` while that module isn't on at the version TeamRun names.
   * @param findRepositories Finds the Git module's `git.repositories`, or `null` while that module isn't on.
   * @param log Takes the line for a working folder whose origin can't be read.
   */
  public constructor(find: () => IGitHubAccess | null, findRepositories: () => IGitRepositories | null, log: IModuleLog);
  /** Whether a published service is the GitHub module's access service. */
  public static isGitHubAccess(service: object): service is IGitHubAccess;
  /** Whether a published service is the Git module's `git.repositories`. */
  public static isGitRepositories(service: object): service is IGitRepositories;
  /**
   * Asks for the account that reaches the working folder's `origin` when the folder has one on `github.com` with a path and the GitHub module answers per
   * repository; else for the first account. A folder outside a repository leaves the first account quietly; an origin that can't be read for another
   * reason is logged and leaves the first account. An account other than the first is used only when `consent` allows it, asked with the account's
   * login and the origin as `formatGitHubOrigin` writes it, and the first account's answer, its token or its refusal, is given otherwise; that
   * holds when the first account is refused too, so another account is never used without the chat's consent.
   * @param account The account the server signs in with.
   * @param workingDirectory The turn's working directory, or `null`.
   * @param consent The chat's consent to another account, or `null` where no one can be asked.
   * @returns The token, granted with no expiry; or refused with the GitHub module's reason, or `formatSharedMcpAccountInactive` while it isn't on.
   * @throws The service's error, or a timeout after five seconds for the module's answers; the person's answer has no time limit.
   */
  public accessAsync(account: SharedMcpAccount, workingDirectory: string | null, consent: ISharedMcpAccountConsent | null): Promise<SharedMcpAccess>;
}

/**
 * TeamRun's MCP endpoint: streamable HTTP, stateless and with JSON answers, at `/mcp` on 127.0.0.1 and a port the system picks, open while
 * the runtime part is active. A request must name exactly that address and port as its `Host`, and carry no `Origin`, or it gets 403; another
 * path gets 404; a missing, malformed, unknown, expired or revoked bearer token gets 401 with `WWW-Authenticate: Bearer`, as does any token
 * before `serve`; then a method other than POST gets 405. Each POST gets its own MCP server over the SDK's streamable HTTP transport, whose
 * tools are those of the turn the token was issued for. A request that fails otherwise has its connection destroyed. Nothing about a request
 * is logged.
 */
export declare class McpHttpEndpoint {
  /**
   * Initializes the endpoint, which answers the server's requests from now on.
   * @param log Takes a line, with no token, for each error the server raises once it listens.
   * @param server The HTTP server it listens with; a new one by default.
   */
  public constructor(log: ILog, server?: Server);

  /**
   * Starts listening on 127.0.0.1.
   * @param port The port; 0, the default, lets the system pick one.
   * @returns The endpoint's URL, `http://127.0.0.1:<port>/mcp`.
   * @throws The server's listen error, such as `EADDRINUSE` for a port in use, or `RuntimePartException` when the server listens on an address
   * without a port.
   */
  public listenAsync(port?: number): Promise<string>;

  /**
   * Starts answering with a host's tools; until then every request gets 401.
   * @param host The host, the chat engine.
   */
  public serve(host: IMcpEndpointHost): void;

  /**
   * Closes the endpoint and every connection to it; does nothing when it isn't listening.
   */
  public closeAsync(): Promise<void>;
}

/**
 * Answers a method the person's own action calls, such as opening a chat, scrolling in it or typing, and keeps the space moves waiting meanwhile.
 */
export declare class PersonMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method The handler that answers.
   * @param quiet What the space moves ask whether it's quiet.
   */
  public constructor(method: IMethodHandler, quiet: QuietTime);

  /**
   * Answers through the handler.
   * @param request The request.
   * @returns The handler's answer.
   * @throws Whatever the handler throws.
   */
  public handleAsync(request: RequestContext): Promise<JsonValue>;
}

/**
 * Packs the pages' older versions, one in each step, in the order they were written; a new move looks at all of them again.
 */
export declare class PageVersionMove extends SpaceMove {
  /**
   * Initializes the move.
   * @param connection The database's connection.
   * @param pages The pages.
   */
  public constructor(connection: SqlConnection, pages: Pages);

  /** Packs the next version. */
  public override moveNextAsync(): Promise<boolean>;
}

/**
 * Answers a method through another handler and runs an action once, after the first answer or failure: the runtime starts an owed
 * reclaim this way once the first window has read its catalog, whose last read is `ProviderKindInstallationList`.
 */
export declare class AfterFirstAnswerMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method The handler that answers.
   * @param act The action to run once, after the first answer or failure.
   */
  public constructor(method: IMethodHandler, act: () => void);

  /**
   * Answers through the handler, then, the first time only, runs the action.
   * @param request The request.
   * @returns The handler's answer.
   * @throws Whatever the handler throws.
   */
  public handleAsync(request: RequestContext): Promise<JsonValue>;
}

/**
 * Answers `OutsideConnectionRead` or `OutsideTokenReset` with the outside connection an action gives.
 */
export declare class OutsideConnectionMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param act Reads the connection, or resets its token and reads it.
   */
  public constructor(act: () => Promise<OutsideConnection>);

  /**
   * Runs the action.
   * @returns The connection's JSON.
   * @throws Whatever the action throws.
   */
  public handleAsync(): Promise<JsonValue>;
}

/**
 * Outside sessions: a coding agent running outside TeamRun on this computer reaches the teammates through a second MCP endpoint on
 * 127.0.0.1, on the port `teamrun.outsidePort` names, while `teamrun.outsideSessions` is on. One token, a secret named
 * `Resources.outsideTokenSecret`, opens it; the class keeps only its SHA-256 and compares in constant time. Its three tools list the
 * teammates, send one a message as an outside sender, and read the replies by the handles the sends gave, waiting up to 30 seconds.
 */
export declare class OutsideSessions implements IMcpEndpointHost {
  /**
   * Initializes the sessions; nothing listens until `startAsync`.
   * @param settings The module's settings, for `teamrun.outsideSessions` and `teamrun.outsidePort`.
   * @param secrets The module's secrets, for the token.
   * @param outside The engine's outside list, sends and replies.
   * @param events The events a waiting read wakes on.
   * @param timer The timer that ends a waiting read.
   * @param endpointOf Makes the endpoint each time the sessions start listening.
   * @param log Takes a line when the port can't be opened.
   * @param appWindows The app's windows, whose change, a window opening or closing or the main process connecting or going, applies a token read that waited again.
   * @param sink Gets `OutsideConnectionChanged` each time changed settings start to be applied, were applied, or the token was reset, until `closeAsync`.
   */
  public constructor(settings: IModuleSettings, secrets: IModuleSecrets, outside: IOutsideMessages,
    events: IEventSubscriptions, timer: ITimer, endpointOf: () => McpHttpEndpoint, log: ILog,
    appWindows: IAppWindowChanges, sink: IEventSink);

  /**
   * Follows both settings and the app's windows from now on and, without waiting, starts applying them: when the sessions are on,
   * makes the token if there is none and listens on the port. A port that can't be opened leaves the sessions off with the failure
   * that `readAsync` reports. A token read that fails with `SecretFailureReason.NotConnected` leaves them waiting with no failure,
   * and they apply again at the app's next change, or at once when it changed during the read; `Undecryptable` makes and keeps a new token and
   * listens, with the note that `readAsync` reports once that token is kept, until the next apply; `NoDevice` and every other failure leave them off with the
   * failure that `readAsync` reports.
   */
  public startAsync(): Promise<void>;

  /**
   * Reads the connection.
   * @returns Whether the sessions are on, the URL, the token or null before the first, the failure while on, and the note while they listen.
   */
  public readAsync(): Promise<OutsideConnection>;

  /**
   * Makes and saves a new token, ends every waiting read, and forgets every message handle, so the old token's handles read as unknown.
   * A send the old token let in that hasn't sent its message by the time the new token is saved is refused, and the handles are forgotten
   * only once every send let in before has ended, so none is kept after.
   * @returns The connection with the new token.
   */
  public resetAsync(): Promise<OutsideConnection>;

  /**
   * Stops listening and ends every waiting read for good.
   */
  public closeAsync(): Promise<void>;

  /**
   * Checks a bearer token.
   * @param token The token.
   * @returns True while the sessions are on and the token is theirs.
   */
  public acceptsSessionToken(token: string): boolean;

  /**
   * Checks a bearer token, as the MCP endpoint asks.
   * @param token The token.
   * @returns A promise of true while the sessions are on and the token is theirs.
   */
  public acceptsSessionTokenAsync(token: string): Promise<boolean>;

  /**
   * Lists the three tools.
   * @param params The token.
   * @returns The tools' MCP descriptions.
   * @throws ServiceException `Unauthorized` with `Resources.outsideTokenRefused` for a token it doesn't accept.
   */
  public listMcpToolsAsync(params: McpToolListParams): Promise<readonly JsonObject[]>;

  /**
   * Calls a tool. A refused token, an unknown tool, invalid arguments, an unknown teammate and a busy teammate each answer an MCP tool
   * error; a busy teammate's is `Resources.outsideTeammateBusy`.
   * @param params The token, the tool and its arguments.
   * @param signal Ends a waiting read.
   * @returns The tool's MCP result, its JSON as text.
   * @throws Whatever fails other than a `ServiceException`.
   */
  public callMcpToolAsync(params: McpToolCallParams, signal?: AbortSignal): Promise<JsonObject>;
}

/**
 * TeamRun's MCP server over one request's streamable HTTP transport of the SDK: it hands the server each message the client sends and the
 * transport's close, and checks each message the server sends against the SDK's JSON-RPC schema before the transport sends it.
 */
export declare class McpHttpTransport implements IMcpTransport {
  /** Set by the server: hears each message the client sends. */
  public onmessage?: ((message: unknown) => void) | undefined;
  /** Set by the server: hears the transport's close. */
  public onclose?: (() => void) | undefined;

  /**
   * Initializes the adapter, taking over the transport's message and close handlers.
   * @param transport The SDK's transport.
   */
  public constructor(transport: IMcpSdkTransport);

  /** Starts the transport. */
  public start(): Promise<void>;

  /**
   * Sends a message to the client.
   * @param message The JSON-RPC message.
   * @returns Resolves once sent; rejects when the message isn't JSON-RPC, or the transport refuses it.
   */
  public send(message: JsonObject): Promise<void>;

  /** Closes the transport. */
  public close(): Promise<void>;
}

/**
 * Opens each turn's agent session of Noldova Desktop's tool registry, with no bindings.
 */
export declare class RuntimeToolSessions implements ITurnToolSessions {
  /** The tools a provider runs without asking the person, copied on construction. */
  public readonly approvedTools: readonly string[];
  /** The URL of TeamRun's MCP endpoint, or null without one. */
  public readonly endpoint: string | null;

  /**
   * Initializes the sessions.
   * @param tools The part's tool registry.
   * @param approvedTools The tools a provider runs without asking the person.
   * @param endpoint The URL of TeamRun's MCP endpoint; none by default.
   * @param windows The windows, which open a chat's Browser page, asked for by the chat itself; none by default.
   * @param timer Waits for a page the windows opened to show; Node's timers by default.
   * @param calls The served calls in flight, shared by every session it opens and the permission answerer; a set of its own by default.
   * @param pullRequests Keeps each pull request a session's `git_github_pr_create` call opened, for the session's chat; none by default.
   */
  public constructor(tools: IToolsContext, approvedTools: readonly string[], endpoint?: string | null,
    windows?: IWindowsService | null, timer?: ITimer, calls?: ServedCalls, pullRequests?: CreatedPullRequests | null);

  /**
   * Opens a session, binding Terminal's tools to the chat's working folder, with no shared terminals and the chat as their owner, the Git modules'
   * tools to the same folder, and the Browser's tools to the chat's own page, in the chat's project's workspace, as the teammate.
   * @param scope The session's scope.
   * @param chatId The chat whose turn the session serves.
   * @param teammateId The teammate the turn runs as, or null for none.
   * @param workFolder The chat's working folder: its project's root or its own folder.
   * @param projectId The chat's project, or null outside projects.
   * @param agentName The teammate's name.
   * @param record Takes each Browser call's record for its step in the reply.
   * @param formerPageWorkspaces The workspaces the chat had before it moved, each of which gets a session of its own for the Browser's tools; none by default.
   * @returns The session.
   */
  public open(scope: string, chatId: string, teammateId: string | null, workFolder: string, projectId: string | null, agentName: string,
    record: (call: ToolCallRecord) => void, formerPageWorkspaces?: readonly string[]): ITurnToolSession;
}

/**
 * One of the chat engine's methods, answered through its request dispatcher.
 */
export declare class DispatchedMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method TeamRun's name for the method.
   * @param dispatcher The chat engine's dispatcher.
   * @param held Measures its replies and names its statements; by default nothing does.
   */
  public constructor(method: string, dispatcher: RequestDispatcher, held?: HeldRuntime);

  /**
   * Answers a request with the dispatcher's payload, made fit for one frame by `WireContent.replyOf`.
   * @param context The request.
   * @returns The payload.
   * @throws MethodFailureException when the dispatcher fails the request: its code is the
   * dispatcher's error when Noldova Desktop has one of that name and `Internal` otherwise, and its
   * details hold the dispatcher's `error` and `arguments`; or, with `FrameTooLarge` and a message
   * naming the method, when the reply is still longer than the frame cap less `Resources.frameMargin`.
   */
  public handleAsync(context: RequestContext): Promise<JsonValue>;

  /**
   * Makes a method's result fit for one frame as `handleAsync` does, for a result the chat engine gave outside its dispatcher.
   * @param method TeamRun's name for the method.
   * @param payload The request's payload.
   * @param result The result.
   * @returns The reply, made fit by `WireContent.replyOf`.
   * @throws MethodFailureException with `FrameTooLarge` and a message naming the method when the reply is still
   * longer than the frame cap less `Resources.frameMargin`.
   */
  public static replyOf(method: string, payload: JsonValue, result: JsonValue): JsonValue;

  /**
   * Describes an error the chat engine throws outside its dispatcher as the dispatcher would, and wraps it as `handleAsync` does.
   * @param error The error.
   * @returns The method failure to throw.
   */
  public static failureOf(error: unknown): MethodFailureException;
}

/**
 * An event listener that calls a callback for each event, whatever it names.
 */
export declare class EventCallback implements IEventListener {
  /**
   * Initializes the listener.
   * @param callback The callback, called once per event.
   */
  public constructor(callback: () => void);

  /**
   * Calls the callback.
   */
  public onEvent(): void;
}

/**
 * Removes a deleted chat's pages through the Pages API when a `ChatDeleted` event names it, logging a removal that fails for
 * Pages' sweep at the next start to finish; other events are left out.
 */
export declare class ChatPagesRemover implements IEventListener {
  /**
   * Initializes the remover.
   * @param pages Pages.
   * @param log The log.
   */
  public constructor(pages: IChatPages, log: ILog);

  /**
   * Starts removing the pages of the chat a `ChatDeleted` event names, without waiting for it; a removal that fails is logged.
   * @param event The event.
   */
  public onEvent(event: Event): void;
}

/**
 * TeamRun's side of the Pages API: a call's chat and teammate come from its scope, `<chatId>/<teammateId>` or `<chatId>/default` for the
 * chat's own teammate, which authors with no id; its name and folder come from the session's bindings; the deleted chats come from `owedRemovals`.
 */
export declare class TeamRunPagesHost implements IPagesHost {
  /**
   * Initializes the host.
   * @param chats The chats.
   * @param removals The files each delete left to remove.
   */
  public constructor(chats: IChatLookup, removals: OwedRemovalStore);

  /** @inheritdoc */
  public chatOf(call: ToolCall): string;

  /**
   * @inheritdoc
   * @throws JsonException when the session has no work folder.
   */
  public folderOf(call: ToolCall): string;

  /** @inheritdoc */
  public extraFoldersOfAsync(call: ToolCall): Promise<readonly string[]>;

  /** @inheritdoc */
  public authorOf(call: ToolCall): PageAuthor;

  /** @inheritdoc */
  public findOwnFiles(dataDirectory: string, names: readonly string[]): string | null;

  /** @inheritdoc */
  public isHeld(path: string): boolean;

  /** @inheritdoc */
  public hasChatAsync(chatId: string): Promise<boolean>;

  /** @inheritdoc */
  public deletedChatsAsync(): Promise<readonly string[]>;

  /** @inheritdoc */
  public pagesRemovedAsync(chatId: string): Promise<void>;
}

/**
 * Closes a deleted chat's terminals, those Terminal keeps for the owner `teamrun.chat/<id>`, through Terminal's owners service, whether or not a
 * window is open to hear the delete.
 */
export declare class ChatTerminalsCloser implements IEventListener {
  /**
   * Initializes the closer.
   * @param owners Reads Terminal's owners service when a chat is deleted.
   * @param log Takes a line for a chat whose terminals could not be closed, such as when Terminal's service is missing or its close fails.
   */
  public constructor(owners: () => RuntimeTerminalOwners, log: ILog);

  /**
   * Closes the terminals of the chat a `ChatDeleted` event names, without waiting; other events are left out.
   * @param event The event.
   */
  public onEvent(event: Event): void;
}

/**
 * Publishes the chat engine's events on the module's event channels.
 */
export declare class EventForwarder implements IEventListener {
  /**
   * Initializes the forwarder.
   * @param channels The channel for each of TeamRun's event names.
   * @param log The log that names an event too large to send.
   * @param held Measures the events; by default nothing does.
   */
  public constructor(channels: ReadonlyMap<string, EventChannel>, log: ILog, held?: HeldRuntime);

  /**
   * Publishes the event's payload on its channel, made fit for one frame by `WireContent.eventOf`; an event without a channel is
   * left out, and one still longer than the frame cap less `Resources.frameMargin` is logged by name and not sent, and `StateInvalidated` is published in its place so the window reloads.
   * @param event The event.
   */
  public onEvent(event: Event): void;
}

/**
 * Keeps chat content within one frame on its way to a window: every message and detail in a reply or an event has each string value
 * longer than `Resources.contentClipLength` (protocol) cut to a preview with a `ContentClip`, and, while the message is still longer than
 * `Resources.messagePageLength`, its next-longest values too; a message still longer than that keeps its latest details, at least
 * one, while they fit, and sets `hasEarlierDetails`. A `MessageListOpen` reply cuts each message so to an equal share of that length, keeping
 * every message even with no details. A message whose details it clips, shortens or leaves out comes with `files`, what its whole details changed;
 * a `MessageDetailsPage` or `MessageDetailsAfter` reply, which holds only part of them, never does, and the first has its steps' strings cut to
 * `Resources.contentShortPreviewLength` (protocol) when its params set `shortensSteps`. A message page, and a reply-panel page such as `MessageActivityPage`, keep only as many items as
 * fit that length from the end they read from, at least one, and set `hasEarlier` or `hasLater`. A `MessageList`, `ApprovalList` or
 * `ApprovalListPending` reply keeps as many from its first, at least one; an approval list's reader reads on with `afterId` after the last
 * approval it holds. A chat's waiting list keeps as many from its first, at least one, and sets `hasLater`.
 * A message page asked for with `foldsReplies` may fill four times that length: its steps' long strings are shortened until the page fits the
 * one length or can't be shortened further, and steps are left out only once it passes the four.
 * A waiting message, alone or in a list, has its strings clipped as a message's details are, and an approval has every string longer than
 * `Resources.contentPreviewLength` (protocol) cut to its preview with a `ContentClip` in its `clips`, since no reader needs an approval's
 * values whole. A single detail, approval or waiting message still longer than that length has its longest strings over
 * `Resources.contentShortPreviewLength` (protocol) cut to that shorter preview until it fits, each named once in its `clips`, and if it still
 * does not fit, the arrays under its payload cut from their ends, the shortest that holds the excess first, else the longest, and then its
 * objects' fields from their ends the same way, each only when emptying it frees more than its entry in `cuts` adds, and each named with
 * its full count in its `cuts`; if it is still over that length, its whole payload is cut, named by one entry.
 * A `MessageCutRead` range has its strings longer than `Resources.contentClipLength` (protocol), and its longest ones until it fits that
 * length, cut to their previews, each named in its `clips` by its path in the detail.
 * @remarks
 * Runs only at the runtime's edge, so the engine and its tools in the runtime keep the full values; a window reads a clipped value whole
 * with `MessageContentRead`, a cut array or object's rest with `MessageCutRead`, and a cut message's later details with `MessageDetailsPage`.
 */
export declare class WireContent {
  /**
   * Makes a method's reply fit a frame.
   * @param method TeamRun's name for the method.
   * @param payload The request's payload, which tells a page's direction.
   * @param result The dispatcher's payload.
   * @returns The reply with its chat content clipped and, for `MessagePage`, cut by length with `hasEarlier` or `hasLater` set; for
   * `MessageListOpen`, each message cut to its share of the length.
   */
  public static replyOf(method: string, payload: JsonValue, result: JsonValue): JsonValue;

  /**
   * Makes an event's payload fit a frame.
   * @param payload The event's payload.
   * @returns The payload with its chat content clipped.
   */
  public static eventOf(payload: JsonValue): JsonValue;

  /**
   * Measures a value as a frame carries it.
   * @param value The value.
   * @returns The length of its JSON text.
   */
  public static lengthOf(value: JsonValue): number;
}

/**
 * Reads the Title model setting.
 */
export declare class TitleModelSetting {
  /**
   * Makes a reader of the setting's current value.
   * @param settings The module's settings.
   * @returns A function giving the value: empty for the chat's own model, or the provider's id and the model's.
   */
  public static readerOf(settings: IModuleSettings): () => string;

  /**
   * Makes a function that saves the exact model when the setting names one of a provider's models by a name that can move, such as `opus`.
   * @param settings The module's settings.
   * @returns A function taking the provider's id and its catalog.
   */
  public static keeperOf(settings: IModuleSettings): (providerId: string, list: ProviderModelList) => void;
}

/**
 * Answers `DailyBackupRead` with how the daily backup of TeamRun's database stands.
 */
export declare class DailyBackupMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param backup The daily backup Noldova Desktop makes of the module's database.
   */
  public constructor(backup: IModuleDailyBackup);

  /**
   * Reads the status.
   * @returns A `DailyBackup`'s JSON.
   * @throws Whatever the read throws.
   */
  public handleAsync(): Promise<JsonValue>;
}

/**
 * Answers `RestorableBackupRead` with when the backup was made that the damaged database can be restored from.
 */
export declare class RestorableBackupMethod implements IMethodHandler {
  /** @param database The module's database, which knows its checked backups once it met damage. */
  public constructor(database: IModuleDatabase);

  /**
   * Finds the backup.
   * @returns When it was made, as an ISO 8601 date and time, or `null` without one or when Noldova Desktop can't restore.
   * @throws Whatever the search throws.
   */
  public handleAsync(): Promise<JsonValue>;
}

/**
 * Answers `DailyBackupLetGo` with whether every kept backup it was asked to delete is gone.
 */
export declare class DailyBackupLetGoMethod implements IMethodHandler {
  /** @param backup The daily backup Noldova Desktop makes of the module's database. */
  public constructor(backup: IModuleDailyBackup);
  /** @inheritdoc */
  public handleAsync(request: RequestContext): Promise<JsonValue>;
}

/**
 * Posts one `teamrun.backupsStopped` notice when the kept backups leave no place for a new one, and dismisses it once new ones are made again. What
 * it told of is kept in the database, so the notice doesn't come back each day or with each start.
 */
export declare class StoppedBackupNotice implements Disposable {
  /**
   * Initializes the notice and follows the daily backup.
   * @param context Posts the notice and logs one that couldn't be posted.
   * @param backup The daily backup Noldova Desktop makes of the module's database.
   * @param store Where what it told of is kept.
   * @param times Writes the time in the person's format.
   */
  public constructor(context: INotificationContext, backup: IModuleDailyBackup, store: StoppedBackupStore, times: WrittenTimes);

  /**
   * Reads how the daily backup stands and posts or dismisses the notice, one read after the other.
   * @returns A promise that resolves when it is done; a failure is logged.
   */
  public refreshAsync(): Promise<void>;

  /** Stops following the daily backup. */
  public [Symbol.dispose](): void;
}

/**
 * Lists the databases in the app's data directory, for `HeldDatabases`: the ownership database, Noldova Desktop's, the backups' guard and each
 * module's `.sqlite` files. A module's is listed whether it is open or not, since the runtime can open it at any moment.
 */
export declare class AppDatabaseFiles {
  /** @param moduleFolder This module's own folder in the data directory. */
  public constructor(moduleFolder: string);
  /** Reads the module folders and lists the databases' paths, without the files SQLite keeps beside them. */
  public list(): readonly string[];
}

/**
 * Has Noldova Desktop compare each new daily backup with the older one, brings what TeamRun's database lost or can't read back from it, and has the
 * windows read their chat again when anything came back.
 */
export declare class DailyBackupRepair implements IDailyBackupRepair {
  /** `MissingValues.script`. */
  public readonly script: string;
  /**
   * @param database TeamRun's running database.
   * @param events Where `StateResyncRequested` goes.
   */
  public constructor(database: DatabaseContext, events: IEventSink);
  /** @inheritdoc */
  public repairAsync(backup: string, missing: string, signal: AbortSignal): Promise<void>;
}

/**
 * Follows `teamrun.dailyBackup`, whether Noldova Desktop makes a daily backup of TeamRun's database.
 */
export declare class DailyBackupSetting {
  /**
   * Turns the daily backup on or off as the setting says, now and at each change, and publishes `DailyBackupChanged` after each try.
   * @param settings The module's settings.
   * @param backup The daily backup of the module's database.
   * @param events Where to publish.
   * @returns Stops the publishing.
   */
  public static follow(settings: IModuleSettings, backup: IModuleDailyBackup, events: IEventSink): () => void;
}

/**
 * Reads `teamrun.idleCompaction`, whether a provider may compact an idle chat's live session before its prompt cache expires.
 */
export declare class IdleCompactionSetting {
  /**
   * Makes a reader of the setting's current value.
   * @param settings The module's settings.
   * @returns A function giving `false` only when the person turned the setting off, and `true` otherwise.
   */
  public static readerOf(settings: IModuleSettings): () => boolean;
}

/**
 * Follows `teamrun.providerUpdates`, whether TeamRun updates the providers by itself, the default, or asks, and whether the update checks are off.
 */
export declare class ProviderUpdatesSetting implements IProviderUpdateSettings {
  /**
   * @param settings The module's settings.
   * @param checks What follows the Check for updates setting.
   */
  public constructor(settings: IModuleSettings, checks: ToolUpdateChecks);

  /**
   * @inheritdoc
   */
  public get choice(): ProviderUpdateChoice;

  /**
   * @inheritdoc
   */
  public get allowsUnasked(): boolean;

  /**
   * @inheritdoc
   */
  public onChanged(listener: () => void): void;
}

/**
 * Posts the notices about the providers' updates, keyed by the provider's kind; each opens the Providers page.
 */
export declare class ProviderUpdateNotices implements IProviderUpdateNotices {
  /**
   * @param context The part's context, which posts the notices and logs one it refuses.
   */
  public constructor(context: INotificationContext);

  /**
   * @inheritdoc
   */
  public offer(kind: string, name: string, version: string): void;

  /**
   * @inheritdoc
   */
  public withdraw(kind: string): void;

  /**
   * @inheritdoc
   */
  public updated(kind: string, name: string, version: string): void;

  /**
   * @inheritdoc
   */
  public failed(kind: string, name: string, version: string, reason: string): void;
}

/**
 * Reads `teamrun.claudeMemory`, whether a teammate's Claude Code memory follows the teammate into its own folder, the default, or stays in
 * Claude Code's usual folder.
 */
export declare class ClaudeMemorySetting {
  /**
   * Makes a reader of the setting's current value.
   * @param settings The module's settings.
   * @returns A function giving `false` only when the person chose the usual folder, and `true` otherwise.
   */
  public static readerOf(settings: IModuleSettings): () => boolean;
}

/**
 * Reads `teamrun.replyStepLimit`, how many steps one Claude reply may take.
 */
export declare class ReplyStepLimitSetting {
  /**
   * Makes a reader of the setting's current value, so a change applies from the next message on.
   * @param settings The module's settings.
   * @returns A function giving the number the person set, `null`, no limit, for Unlimited, and 400 for any other value.
   */
  public static readerOf(settings: IModuleSettings): () => number | null;
}

/**
 * Reads the chain's limits for the chat engine: how deep it goes, `teamrun.chainHopLimit`, and how many turns it takes, `teamrun.chainTurnLimit`.
 */
export declare class HopLimitSetting {
  /**
   * Returns a function that reads the limit each time it is called, so a change applies to the next hand-off; it gives
   * `Number.POSITIVE_INFINITY`, no limit, for Unlimited, which the setting stores as `null`, and 0, no hand-offs, for any other value that
   * isn't a number.
   * @param settings The module's settings.
   */
  public static readerOf(settings: IModuleSettings): () => number;

  /**
   * Returns a function that reads the turn limit each time it is called, so a change applies to the next turn a chain would start; it gives 0,
   * no turns, for a value that isn't a number.
   * @param settings The module's settings.
   */
  public static turnsReaderOf(settings: IModuleSettings): () => number;
}

/**
 * Whether the provider kinds may look for their tools' newer versions without the person asking, following the app's Check for updates
 * setting, `desktop.updateChecks`, for this device.
 */
export declare class ToolUpdateChecks implements IToolUpdateChecks {
  /**
   * Reads the update setting and subscribes to its changes. If the device is unknown, also subscribes to `onDeviceKnown`.
   * @param settings The module's settings.
   */
  public constructor(settings: IModuleSettings);

  /**
   * Whether the person checks for updates only by hand: `OnRequest`.
   */
  public get isOff(): boolean;

  /**
   * `true` for `Automatic`, and for `AtStart` until the first check; `false` for `OnRequest`, and for every choice until the runtime knows
   * its device, since `read` gives only the default until then. The choice is the value `read` gives at construction, and then each
   * change; a value that isn't a string, such as a reset's, counts as the default, `Automatic`.
   */
  public takeCheck(): boolean;

  /**
   * Calls `listener` each time a change of the setting, or the runtime learning its device, allows a check that wasn't allowed before.
   * @param listener What to call.
   */
  public onAllowed(listener: () => void): void;

  /**
   * Calls `listener` each time the setting changes.
   * @param listener What to call.
   */
  public onChosen(listener: () => void): void;
}

/**
 * The chat engine's migrations and Pages', as the statements Noldova Desktop applies to the module's database.
 */
export declare class HostedMigrations {
  /**
   * Each migration of the chat engine's catalog, with its id in Noldova Desktop's form and its SQLite statements,
   * and each of `Pages.migrations`, all in the order of their ids.
   */
  public static readonly all: readonly Migration[];
}

/**
 * The method `teamrun.attachmentShare`: it shares the attachment the method it wraps finds, through Noldova Desktop's
 * `IRuntimeFiles.shareAsync`, with the page of the window part that asked, and answers the share's grant and, for a picture, the
 * size it shows at, so neither the file's path nor its bytes reach the window, which loads the file by the grant's address.
 */
export declare class FileShareMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method The method that answers the attachment, a `MessageAttachment` whose path is the file's real path.
   * @param context The runtime part's context, whose files share it; read at each request.
   */
  public constructor(method: IMethodHandler, context: IFilesContext);

  /**
   * Shares the attachment the method answers with the asking page, as its own media type.
   * @param request The window part's request.
   * @returns An `AttachmentShare` with the share's grant and the size a picture shows at, null when it can't be read.
   * @throws MethodFailureException whatever the method throws, and Noldova Desktop's refusals of the share as they are: `Unauthorized` outside
   * a request from a window's page, `InvalidParams` for a file outside the module's folders, `NotFound` for one that can't be read, and
   * `Conflict` when the window holds 256 live grants and shares.
   */
  public handleAsync(request: RequestContext): Promise<JsonValue>;
}

/**
 * The method `teamrun.attachmentPrepare`: for an input by grant, it redeems the grant through Noldova Desktop's `IRuntimeFiles.redeemAsync`
 * in the request that brings it, so only a file the person gave the asking page is read, and has the chat engine copy the open file into
 * transient storage; no bytes or path reach it from the window. Every other input goes to the method it wraps.
 */
export declare class GrantedAttachmentMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method The method that prepares an input by its bytes or saved path.
   * @param context The runtime part's context, whose files redeem the grant, read at each request, and whose log takes a failure to close the
   * granted file after the copy, by its kind, without failing the request.
   * @param engine The chat engine, which copies the granted file.
   */
  public constructor(method: IMethodHandler, context: ILoggingFilesContext, engine: IOpenedAttachmentPreparer);

  /**
   * Prepares the input the request carries.
   * @param request The window part's request, an `AttachmentInput`.
   * @returns The prepared `MessageAttachment`.
   * @throws MethodFailureException `InvalidParams` with "The file's grant is unknown, already used or expired." when Noldova Desktop refuses
   * the grant, and the chat engine's refusals of the copy as the dispatcher would give them; the granted file is closed either way.
   */
  public handleAsync(request: RequestContext): Promise<JsonValue>;
}

/**
 * A method that sends a message, or adds, edits or sends a waiting one, which answers a client other than the app's main process as from outside.
 */
export declare class OutsideSendMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method The method that answers the main process.
   * @param outside Answers every other client in the method's place, such as by marking a waiting message it adds as from outside, a send without a
   * sender token as from the command line, or a Send now as one the person didn't ask for in the window.
   */
  public constructor(method: IMethodHandler, outside: (request: RequestContext) => Promise<JsonValue>);

  /**
   * Answers the request.
   * @param request The request.
   * @returns The answer.
   * @throws MethodFailureException The failure of the method that answered.
   */
  public handleAsync(request: RequestContext): Promise<JsonValue>;
}

/**
 * A method only the app's main process may call, the client `ShellClients.mainProcess` that speaks for TeamRun's
 * window, so only the person answers through it: the command line, a module's own entry, and so a program a
 * teammate runs, can't. What the client's name proves on each platform is Noldova Desktop's, in its `RUNTIME.md`.
 */
export declare class MainProcessMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method The method that answers the main process's requests.
   * @param field The payload field that limits the method to the main process only when a request sets it, or `null` to limit every request.
   */
  public constructor(method: IMethodHandler, field?: string | null);

  /**
   * Answers a request of the main process through the method.
   * @param request The request.
   * @returns The method's payload.
   * @throws MethodFailureException `Unauthorized`, with `Resources.mainProcessOnly` and the details
   * `{ error: "Unauthorized", arguments: [] }`, for a request from any other client, which the method never sees;
   * otherwise whatever the method throws.
   */
  public handleAsync(request: RequestContext): Promise<JsonValue>;
}

/**
 * The `teamrun.providerCreate` method, which takes a new provider's profile folder only from the app's main process, since a
 * provider such as Codex runs hooks and commands its profile folder names: another client may add a provider, which then gets a
 * folder of its own in TeamRun's data folder, but not name its folder.
 */
export declare class ProviderCreateMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method The method that creates the provider.
   */
  public constructor(method: IMethodHandler);

  /**
   * Answers the main process through the method; answers any other client through it too unless its request gives a profile folder.
   * A payload it can't read goes on to the method, which refuses it.
   * @param request The request.
   * @returns The created provider.
   * @throws MethodFailureException `Unauthorized`, with `Resources.mainProcessOnly` and the details `{ error: "Unauthorized", arguments: [] }`,
   * for a profile folder from another client, which the method never sees; otherwise whatever the method throws.
   */
  public handleAsync(request: RequestContext): Promise<JsonValue>;
}

/**
 * The `teamrun.providerUpdate` method, which takes a provider's profile folder and own MCP servers' switch only from the app's main
 * process, since a provider such as Codex runs hooks and commands its profile folder names: another client may rename a provider, but
 * not move it to another folder or switch its own servers.
 */
export declare class ProviderUpdateMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method The method that updates the provider.
   * @param providers Finds the stored provider the request names.
   */
  public constructor(method: IMethodHandler, providers: IProviderLookup);

  /**
   * Answers the main process through the method; answers any other client through it too unless its request names a stored provider
   * and gives a profile folder that, resolved, differs from the stored one, or an own servers' switch that differs from the stored one.
   * A payload it can't read goes on to the method, which refuses it.
   * @param request The request.
   * @returns The updated provider.
   * @throws MethodFailureException `Unauthorized`, with `Resources.mainProcessOnly` and the details `{ error: "Unauthorized", arguments: [] }`,
   * for such a change from another client, which the method never sees, or the failure of reading the stored provider.
   */
  public handleAsync(request: RequestContext): Promise<JsonValue>;
}

/**
 * Tells the person that saves wait for the disk.
 */
export interface IDiskWaitNotice {
  /**
   * Shows the notice, in place of the one shown before.
   * @param mayStillSend Whether a queued message the person stopped may still be sent after a restart.
   */
  show(mayStillSend: boolean): void;

  /**
   * Takes the notice away.
   */
  hide(): void;
}

/**
 * Shows the wait for the disk as a `teamrun.diskWaiting` notice.
 */
export declare class DiskWaitNotice implements IDiskWaitNotice {
  /**
   * Initializes the notice.
   * @param context Posts the notice and logs one that couldn't be posted.
   */
  public constructor(context: INotificationContext);

  /**
   * Posts the notice, in place of the one posted before.
   * @param mayStillSend Whether a queued message the person stopped may still be sent after a restart, which the notice then says.
   */
  public show(mayStillSend: boolean): void;

  /**
   * Dismisses the notice, if it was posted.
   */
  public hide(): void;
}

/**
 * The changes that are in the module's database and wait for the disk. A change the disk refused is asked for again until it is on the disk or
 * TeamRun closes, so an action never fails with its change left in the database.
 */
export declare class DiskWaits {
  /**
   * Initializes the waits.
   * @param timer Times the pauses.
   * @param notice Shown once a wait has lasted `Resources.diskWaitNoticeDelay`, and hidden once none is that late any more.
   */
  public constructor(timer: ITimer, notice?: IDiskWaitNotice | null);

  /**
   * Follows a wait for the disk, for the notice.
   * @param work The wait.
   * @returns The wait's own result.
   */
  public followAsync<T>(work: Promise<T>): Promise<T>;

  /**
   * Follows the return of a queued message the person stopped; the notice says meanwhile that a restart may still send it.
   * @param returned Settles once the return is saved, or TeamRun closes.
   * @returns The return's own result.
   */
  public followReturnAsync(returned: Promise<void>): Promise<void>;

  /**
   * Flushes the changes the disk refused, until it takes them. Calls made meanwhile share the work.
   * @param flushAsync Flushes everything that is in the database.
   * @returns A promise that settles once the changes made before this call are on the disk.
   * @throws {SaveUnfinishedException} When the disk still fails after `close`.
   */
  public flushAgainAsync(flushAsync: () => Promise<void>): Promise<void>;

  /**
   * Asks the disk only once more for what still waits, since TeamRun closes.
   */
  public close(): void;
}

/**
 * What a save is doing.
 */
export declare enum SaveStep {
  /**
   * It waits for its turn, since another piece of work has the database.
   */
  Turn = "Turn",

  /**
   * It has its turn and waits until the database's log has started anew.
   */
  LogRestart = "LogRestart",

  /**
   * It has its turn and runs its statements.
   */
  Write = "Write",

  /**
   * Its change is in the database, and it waits for the disk.
   */
  Flush = "Flush"
}

/**
 * A piece of work with the database, with the step it is in, for the log.
 */
export declare class LoggedSave {
  /**
   * When it was asked for.
   */
  public readonly begun: number;

  /**
   * Initializes a save that waits for its turn.
   * @param now The time.
   * @param statement Its statement, if it has only one.
   * @param held How long the runtime was held before, in milliseconds.
   */
  public constructor(now: number, statement?: string | null, held?: number);

  /**
   * The step it is in.
   */
  public get step(): SaveStep;

  /**
   * The step that took longest of those it has left.
   */
  public get longestStep(): SaveStep;

  /**
   * How long that step took.
   */
  public get longestMilliseconds(): number;

  /**
   * The statement that names it, or null before it ran one.
   */
  public get statement(): string | null;

  /**
   * The verb and the table of its last change, such as `UPDATE messages`, or of its last read while it has changed nothing; never a value.
   */
  public get name(): string;

  /**
   * Leaves the step it is in for another one.
   * @param step The next step.
   * @param now The time.
   * @param held How long the runtime was held so far.
   */
  public enter(step: SaveStep, now: number, held?: number): void;

  /**
   * Notes the statement it runs. One that only begins or ends a transaction doesn't name the save, nor does a read after a change.
   * @param statement The statement's text.
   */
  public run(statement: string): void;

  /**
   * Measures it from its start.
   * @param now The time.
   * @returns How long it has taken so far.
   */
  public measure(now: number): number;

  /**
   * Measures the step it is in. A step in `Resources.diskSteps` leaves out the time the runtime was held, since that wasn't the disk's.
   * @param now The time.
   * @param held How long the runtime was held so far.
   * @returns How long the step has taken so far.
   */
  public measureStep(now: number, held?: number): number;

  /**
   * Measures how long the runtime was held since the save was asked for, never longer than the save itself.
   * @param now The clock's time, in milliseconds.
   * @param held How long the runtime was held so far.
   * @returns The milliseconds.
   */
  public measureHeld(now: number, held: number): number;
}

/**
 * Writes into the log what a save that takes longer than `Resources.longSaveDelay` waits for, and once more when it is done. While one is named,
 * the saves behind it are only counted.
 */
export declare class SaveLog {
  /**
   * Initializes the log of the saves.
   * @param log Takes the lines; by default none are written.
   * @param timer Times when a save has become long.
   * @param clock Times the saves and their steps.
   * @param held Tells how long the runtime was held, which no wait for the disk counts.
   */
  public constructor(log?: ILog | null, timer?: ITimer, clock?: IClock, held?: IHeldTime);

  /**
   * The statement that names the work that has the database, or null while none has it or it ran none yet.
   */
  public get statement(): string | null;

  /**
   * Follows a save until it has ended.
   * @param statement The save's statement, if it has only one.
   * @param work Does the save.
   * @returns The save's own result.
   */
  public followAsync<T>(statement: string | null, work: (save: LoggedSave) => Promise<T>): Promise<T>;

  /**
   * Notes who has the database while a piece of work has its turn.
   * @param save The save that has it, or null for any other work, such as a read.
   * @param work The work.
   * @returns The work's own result.
   */
  public holdAsync<T>(save: LoggedSave | null, work: () => Promise<T>): Promise<T>;

  /**
   * Notes the step a save has come to.
   * @param step The step.
   * @param save The save; by default the work that has the database.
   */
  public enter(step: SaveStep, save?: LoggedSave | null): void;

  /**
   * Notes the statement that runs now.
   * @param statement The statement's text, of which the log shows only the verb and the table.
   */
  public noteStatement(statement: string): void;

  /**
   * Keeps the kind of a failed flush, until a flush succeeds.
   * @param error The failure.
   */
  public noteFailure(error: unknown): void;

  /**
   * Forgets the last failure, since the disk took a flush.
   */
  public noteFlushed(): void;
}

/**
 * One piece of work that `HeldRuntime` measured, with the time it took in all.
 */
export declare class HeldPart {
  /**
   * Initializes the piece of work, without any time yet.
   * @param request The request it belongs to, or null for work no request asked for.
   * @param work The method's or event's name, or the statement's text.
   */
  public constructor(request: string | null, work: string);

  /**
   * The request's name and the work's, a statement only by its verb and its table.
   */
  public get name(): string;

  /**
   * How long it took so far, in milliseconds.
   */
  public get time(): number;

  /**
   * Adds the time of one more run.
   * @param milliseconds The time.
   */
  public add(milliseconds: number): void;
}

/**
 * Writes into the log what held the runtime's thread for `Resources.heldRuntimeLimit` or longer, since every request waits meanwhile: for how long,
 * how much of it on the processor, which statements, replies and events took how much of it, and which requests were being answered. It names
 * only methods, events, and statements by their verb and table.
 */
export declare class HeldRuntime implements Disposable, IHeldTime {
  /**
   * Initializes the watch, which begins with `start`.
   * @param log Takes the lines; by default none are written and nothing is measured.
   * @param timer Times the looks.
   * @param clock Times the holds and the work.
   * @param readProcessor Reads how long the thread has run on the processor, in milliseconds; by default the current thread's.
   */
  public constructor(log?: ILog | null, timer?: ITimer, clock?: IClock, readProcessor?: () => number);

  /**
   * How long the thread was held since the watch began, in milliseconds, a hold that goes on included. A hold counts once it lasts
   * `Resources.heldRuntimeLimit`, without the pause between two looks.
   */
  public get heldTime(): number;

  /**
   * Begins to watch, unless it watches already or has no log.
   */
  public start(): void;

  /**
   * Notes that a request is being answered, and names the statements it runs meanwhile after it; work it started that runs on has no request.
   * @param request The request's method.
   * @param work Answers it.
   * @returns The answer.
   */
  public answerAsync<T>(request: string, work: () => Promise<T>): Promise<T>;

  /**
   * Measures a piece of work that keeps the thread to itself.
   * @param name The method's or event's name, or the statement's text, of which the log shows only the verb and the table.
   * @param work The work.
   * @returns The work's own result.
   */
  public measure<T>(name: string, work: () => T): T;

  /**
   * Ends the watch.
   */
  public [Symbol.dispose](): void;
}

/**
 * The chat engine's SQL connection over the module's database.
 * It turns on foreign keys, which the chat engine's schema relies on, and secure delete, so SQLite overwrites deleted and replaced content with
 * zeros rather than leaving it in free pages; it runs its work through a `ModuleDatabaseSession`.
 * Once the database saves in the background, a disk that stalls doesn't hold the runtime. A statement or a transaction that changed something
 * settles only once the change is on the disk, outside the connection's turn, so other work goes on meanwhile; only an `UnflushedTransaction`
 * doesn't wait, and the flush of one run by `runFollowedAsync` is followed in the background. A flush that fails is asked for once more, in a turn
 * of its own, since the database then flushes all it owes. When that fails too, the promise is rejected although the change is in the database.
 */
export declare class ModuleDatabaseConnection extends SqlConnection {
  /**
   * Initializes the connection and turns on foreign keys.
   * @param dataSource The data source it names.
   * @param database The module's database.
   * @param waits Follows the changes that wait for the disk, and asks it again when it fails; by default without a notice.
   * @param log Follows each save for the log; by default without lines.
   * @param held Measures each statement; by default nothing does.
   */
  public constructor(dataSource: DataSource, database: IModuleDatabase, waits?: DiskWaits, log?: SaveLog, held?: HeldRuntime);

  /**
   * The SQLite dialect.
   */
  public override get dialect(): SqlDialect;

  /**
   * Runs a statement, once the log takes new saves.
   * @param query The statement.
   * @returns A promise of how many rows it changed, once a change is on the disk.
   */
  public override executeAsync(query: SqlQuery): Promise<number>;

  /**
   * Runs an insert, once the log takes new saves.
   * @param query The statement.
   * @returns A promise of the inserted row's id, once it is on the disk.
   */
  public override insertAsync(query: SqlQuery): Promise<number>;

  /**
   * Runs an action in a transaction, once the log takes new saves. A transaction that changed nothing doesn't wait for the disk.
   * @param action Runs the statements.
   * @returns A promise of the action's result, once its changes are on the disk, or committed for an `UnflushedTransaction`.
   */
  public override runInTransactionAsync<T>(action: (transaction: SqlTransaction) => Promise<T>): Promise<T>;

  protected override beginTransactionCoreAsync(): Promise<SqlTransaction>;
}

/**
 * A transaction of `ModuleDatabaseConnection` that says when it has committed a change, for the flush of that change to begin.
 */
export declare class ModuleDatabaseTransaction extends SqlTransaction {
  /**
   * Begins to count its changes.
   * @param statements The session it runs on, its transaction already begun.
   * @param onChangeCommitted Runs right after a commit that changed something, still in the connection's turn, so no other transaction is open yet.
   */
  public constructor(statements: ModuleDatabaseSession, onChangeCommitted: (transaction: SqlTransaction) => void);

  protected override commitCoreAsync(): Promise<void>;
}

/**
 * Reads the module's database in Noldova Desktop's own thread, so a long query holds no other request.
 */
export declare class ModuleDatabaseReader implements IBackgroundReader {
  /**
   * Initializes the reader.
   * @param database The module's database.
   * @param without Reads instead when Noldova Desktop can't read in a thread.
   */
  public constructor(database: IModuleDatabase, without: IBackgroundReader);

  /**
   * Reads the rows of a query, as they were committed when the thread started it.
   * @param query The query, which only reads.
   * @param signal Stops the read when it aborts; a read that hasn't started is then never run.
   * @returns A promise of the rows, in the query's order.
   * @throws DataException when a value is not text, a number or null.
   */
  public readAsync(query: SqlQuery, signal?: AbortSignal): Promise<readonly DataRecord[]>;
}

/**
 * The SQL session over the module's database that a `ModuleDatabaseConnection` runs its statements in.
 */
export declare class ModuleDatabaseSession extends SqlSession {
  /**
   * Initializes the session.
   * @param database The module's database.
   * @param log Told of each statement; by default none.
   * @param held Measures each statement; by default nothing does.
   */
  public constructor(database: IModuleDatabase, log?: SaveLog | null, held?: HeldRuntime);

  /**
   * How many rows the database's connection has changed since it opened, to tell whether a piece of work changed any.
   */
  public get changeCount(): number;

  /**
   * Whether the session is open; closing leaves the database to its host.
   */
  public override get isOpen(): boolean;

  /**
   * Runs a statement.
   * @param query The statement.
   * @returns How many rows it changed.
   */
  public override executeAsync(query: SqlQuery): Promise<number>;

  /**
   * Runs an insert.
   * @param query The statement.
   * @returns The inserted row's id.
   */
  public override insertAsync(query: SqlQuery): Promise<number>;

  /**
   * Reads rows.
   * @param query The statement.
   * @returns The rows.
   * @throws DataException when a value is not text, a number or null.
   */
  public override queryAsync(query: SqlQuery): Promise<readonly DataRecord[]>;

  /**
   * Closes the session, not the database.
   */
  public override closeAsync(): Promise<void>;

  /**
   * Makes a record of a row.
   * @param row The row as SQLite gives it.
   * @returns The record.
   * @throws DataException when a value is not text, a number or null.
   */
  public static toRecord(row: Record<string, SQLOutputValue>): DataRecord;
}

/**
 * The chat engine's data provider over the module's database.
 */
export declare class ModuleDatabaseProvider extends SqlProvider {
  /**
   * Initializes the provider.
   * @param database The module's database.
   * @param waits What its connections follow their waits for the disk with; by default without a notice.
   * @param log What its connections follow their saves with for the log; by default without lines.
   * @param held What its connections measure their statements with; by default nothing does.
   */
  public constructor(database: IModuleDatabase, waits?: DiskWaits, log?: SaveLog, held?: HeldRuntime);

  /**
   * Opens a connection over the module's database.
   * @param dataSource The data source it names.
   * @returns The connection.
   */
  public override openConnection(dataSource: DataSource): ModuleDatabaseConnection;
}

/**
 * A shared MCP server's saved sign-in, as kept in the module's secrets: where the sign-in returns, the server's metadata and scope, the
 * registered client, its tokens and when the access token expires.
 */
export declare class SharedMcpSavedSignIn {
  /**
   * The address the sign-in returns to.
   */
  public readonly redirectUrl: string;
  /**
   * The server's protected resource metadata address, or `null` when it named none.
   */
  public readonly resourceMetadataUrl: string | null;
  /**
   * The scope asked for, or `null` when the server named none.
   */
  public readonly scope: string | null;
  /**
   * The client registered with the server's authorization server.
   */
  public readonly client: OAuthClientInformationFull;
  /**
   * The tokens the sign-in gave.
   */
  public readonly tokens: OAuthTokens;
  /**
   * When the access token expires, as an ISO time, or `null` when the server didn't say.
   */
  public readonly expiresAt: string | null;

  /**
   * Initializes the saved sign-in.
   * @param redirectUrl The address the sign-in returns to.
   * @param resourceMetadataUrl The server's protected resource metadata address, or `null`.
   * @param scope The scope asked for, or `null`.
   * @param client The registered client.
   * @param tokens The tokens.
   * @param expiresAt When the access token expires, or `null`.
   */
  public constructor(redirectUrl: string, resourceMetadataUrl: string | null, scope: string | null, client: OAuthClientInformationFull, tokens: OAuthTokens,
    expiresAt: string | null);

  /**
   * Reads a saved sign-in from the text `toText` wrote.
   * @param text The text.
   * @returns The saved sign-in.
   * @throws JsonException when the text isn't JSON, a field is missing or of another type, or the redirect address is blank.
   * @throws ZodError when the client or the tokens don't match the OAuth schemas.
   */
  public static parse(text: string): SharedMcpSavedSignIn;

  /**
   * Writes the saved sign-in as JSON text.
   * @returns The text.
   */
  public toText(): string;
}

/**
 * The served tool calls in flight across a part's turn sessions, by the id each call passes to the registry as its `callId`, so a
 * permission request can name the call that asked it.
 */
export declare class ServedCalls {
  /**
   * Opens a call.
   * @param tool The tool's served name.
   * @param input The call's input.
   * @returns The call's new id.
   */
  public open(tool: string, input: JsonObject): string;

  /**
   * Closes a call; closing one that isn't open does nothing.
   * @param id The call's id.
   */
  public close(id: string): void;

  /**
   * Finds an open call.
   * @param id The call's id, or `null`.
   * @returns The call's tool and input, or `null` for no id or one that isn't open.
   */
  public find(id: string | null): ServedCall | null;
}

/**
 * TeamRun's answerer of Noldova Desktop's permission requests, as the app's permissions module: it asks the person on the reply
 * whose turn opened the request's session, with the request's Allow once and Deny, and the module's own labels for Allow always and
 * Take over when the request offers them, such as the Browser's `Allow for this chat` and `I'll type it myself`. Computer use's grants of
 * the screen, `computer-use.controlScreen`, and of one app, `computer-use.controlApp`, are the exceptions when they offer Allow always:
 * each is asked with Allow in this chat, and an allowing is answered `AllowedAlways`, which the base remembers for the chat's scope.
 */
export declare class PermissionAnswerer implements IPermissionAnswerer {
  /**
   * Initializes the answerer.
   * @param asker What asks the person on a running reply: the chat engine.
   * @param calls The served calls in flight, shared with the tool sessions, which name the call a request's `callId` is for; a set of
   * its own by default.
   */
  public constructor(asker: IPermissionAsker, calls?: ServedCalls);

  /**
   * Answers one request: `Denied` at once when it doesn't offer Allow once and isn't computer use's grant of the screen or of one
   * app offering Allow always; otherwise a `Permission` approval on the reply, whose payload holds the module, the subject, the risk
   * and the details, a secret's value left out, and the served call that asked, by its tool and its input with each place a secret detail's
   * value appears in a string replaced through `SecretMask`, so the approval keeps no secret, when the request's `callId`
   * names a call still in flight in `calls` (a request without one, from a Desktop that doesn't name a question's call, names none),
   * and the decision of the person's answer: `AllowedAlways` for such a grant's allowing
   * or the module's allow-always label, `TakenOver` for its take-over label, `AllowedOnce` for Allow once, and `Denied` otherwise.
   * @param question The request, with its module, session and scope.
   * @param signal Aborts when the answer is no longer wanted, which withdraws the approval.
   * @returns `AllowedOnce`, `AllowedAlways`, `TakenOver` or `Denied`.
   */
  public answerAsync(question: PermissionQuestion, signal: AbortSignal): Promise<PermissionDecision>;
}

/**
 * Names the apps of computer use's grants through computer use's apps service, with each icon's PNG as base64.
 */
export declare class RuntimeAppDescriptions implements IAppDescriptions {
  /**
   * Initializes the descriptions.
   * @param find Finds computer use's apps service for each description; `null` while computer use isn't active or has none.
   */
  public constructor(find: () => IComputerUseApps | null);

  /**
   * Tells whether a service found under `computer-use.apps` has the apps service's shape.
   * @param service The service.
   * @returns `true` when it has a `describeAsync` method.
   */
  public static isApps(service: object): service is IComputerUseApps;

  /**
   * Describes an app.
   * @param app The app's identity, as its grant names it.
   * @param signal Aborts the description; by default none.
   * @returns The app's name and its icon's PNG as base64, `null` when it has none; `null` when computer use doesn't describe the app or
   * its apps service isn't found.
   */
  public describeAsync(app: string, signal?: AbortSignal): Promise<AppLook | null>;
}

/**
 * Computer use's grants that Noldova Desktop's permission center remembers allowed always, of one app, `computer-use.controlApp`, or of the
 * screen, `computer-use.controlScreen`, read and revoked through the center; TeamRun keeps no copy of them. Only the app's permissions
 * module may call it.
 */
export declare class RuntimeRememberedAppGrants implements IRememberedAppGrants {
  /**
   * Initializes the grants.
   * @param permissions The part's access to the permission center.
   */
  public constructor(permissions: IPermissionsContext);

  /**
   * Lists the remembered grants, each with its app, `null` for the screen, and the tool scope it was given for.
   * @throws PermissionAccessException when the module isn't the app's permissions module, or Noldova Desktop's database isn't open.
   */
  public list(): readonly RememberedAppGrant[];

  /**
   * Revokes a remembered grant through the center, so computer use refuses the chat's next input to the app without asking, or asks for
   * the screen again at the chat's next session.
   * @returns `false` when the center holds no grant with the id.
   */
  public revoke(id: string): boolean;

  /**
   * Resolves once the center has saved every revoked grant or failed to save one, which Noldova Desktop shows the person in a
   * notification and keeps trying.
   */
  public settledAsync(): Promise<void>;
}

/**
 * Builds Codex, Claude, Grok, GitHub Copilot and Antigravity with the programs it finds.
 */
export declare class ProviderKindRegistryFactory implements IProviderKindRegistryFactory {
  /**
   * Initializes the factory.
   * @param baseEnvironment The environment the providers clean for their programs.
   * @param locator Finds the providers' programs.
   */
  public constructor(baseEnvironment: NodeJS.ProcessEnv, locator: ExecutableLocator);

  /**
   * The factory for this process's environment and programs.
   * @returns The factory.
   */
  public static fromProcess(): ProviderKindRegistryFactory;

  /**
   * Builds Codex, Claude, Grok, GitHub Copilot and Antigravity, in that order, each with its program or none.
   * @param productVersion The app's version.
   * @param dataDirectory The folder Grok's and Antigravity's default profiles live under, with Copilot's work folder and the Antigravity server TeamRun installs.
   * @param starter Starts the providers' programs.
   * @param log Where GitHub Copilot writes a model listing that failed; none by default.
   * @param apiKeys Reads the API key a provider runs on, which Claude passes to its program; none by default.
   * @param readStepLimit The most steps one Claude reply may take, read as each reply starts, or `null` for no limit; 400 steps by default.
   * @param timer Waits for the ACP providers' answers; Node's timers by default.
   * @returns The registry.
   */
  public create(productVersion: string, dataDirectory: string, starter: IProcessStarter, log?: ILog | null,
    apiKeys?: IProviderApiKeys | null, readStepLimit?: () => number | null, timer?: ITimer): ProviderKindRegistry;

  /**
   * The ACP agents' catalog: the registry's list and icons kept under the app's folder, and each agent installed there per version.
   */
  public createAcpCatalog(productVersion: string, dataDirectory: string, starter: IProcessStarter, secrets: ISharedMcpSecrets, log?: ILog | null,
    timer?: ITimer): IAcpAgentCatalog;
}

/**
 * Writes the times that stand in a detail's text in the person's own formats, `desktop.timeFormat` and `desktop.dateTimeFormat`, for a text the
 * runtime itself shows.
 */
export declare class WrittenTimes {
  /**
   * Initializes the writer.
   * @param settings The module's settings, read each time, so a change applies to the next text.
   */
  public constructor(settings: IModuleSettings);
  /**
   * Writes a detail's text.
   * @param detail The detail.
   * @returns Its text, with each time its payload holds in the person's format, and with the date, short as the window writes it, when it is on another
   * day than the detail; a detail without times keeps its words.
   */
  public textOf(detail: MessageDetail): string;
  /**
   * Writes a time with its date.
   * @param at The time, as an ISO 8601 time.
   * @returns It in `desktop.dateTimeFormat`.
   */
  public dateTimeOf(at: string): string;
}

/**
 * Posts `teamrun.automationOff` for an automation that turned itself off, with the reason, which opens the automations, and
 * `teamrun.automationWaits` for a run that waits for the person's permission, which opens the run's chat. The first goes once the automation is
 * turned on or changed, or is gone; the second once a window shows that chat or the run waits no longer, and
 * a later request of the run posts it again.
 */
export declare class AutomationNotices implements IEventListener, Disposable {
  /**
   * Initializes the notices and starts following the shown chats.
   * @param context The part's context, which posts the notices and logs one it refuses.
   * @param windows Core's windows, which tell whether a window shows a chat and when one does.
   * @param automations The automations as they are now, so that one already off isn't told again.
   */
  public constructor(context: INotificationContext, windows: IShownChats, automations: readonly Automation[]);

  /**
   * Posts and dismisses the notices as `AutomationsChanged` reports the automations and their runs, and `MessageUpdated` a run's reply.
   * @param event Core's event.
   */
  public onEvent(event: Event): void;

  /**
   * Stops following the shown chats and dismisses the notices still up.
   */
  public [Symbol.dispose](): void;
}

/**
 * Posts `teamrun.replyFailed` for a reply that failed while no window showed its chat, keyed by the chat, titled by the
 * teammate, with the reply's last error as its text and Open chat; it goes once any window shows the chat or the chat is
 * deleted. Replies that stop since the same accounts are full share one notice, keyed and titled by those accounts, with
 * when the first is back; it's posted once until then, and goes once a window shows one of their chats. The runtime part owns it, so every window sees one notice, and Core's windows say which chats are on screen.
 */
export declare class ReplyFailureNotices implements IEventListener, Disposable {
  /**
   * Initializes the notices and starts following the shown chats.
   * @param context The part's context, which posts the notices and logs one it refuses.
   * @param windows Core's windows, which tell whether a window shows a chat and when one does.
   * @param times Writes the times of the failure's text in the person's format.
   */
  public constructor(context: INotificationContext, windows: IShownChats, times: WrittenTimes);

  /**
   * Posts a provider's reply that `MessageUpdated` reports failed, unless a window shows its chat, and dismisses a deleted
   * chat's notice; a refused post goes to the log by its failure's kind.
   * @param event Core's event.
   */
  public onEvent(event: Event): void;

  /**
   * Stops following the shown chats and dismisses the notices still up.
   */
  public [Symbol.dispose](): void;
}

/**
 * Reports to Noldova Desktop, one work item each, the work that runs apart from a running reply, as `ChatEngine.readLastingWorkAsync`
 * reads it, so a restart to update or a quit asks first. Desktop's Stop aborts each item's signal, which stops a task or sub-agent;
 * a wake's item has nothing of its own to stop, so the restart goes ahead and delivers the wake as lost.
 */
export declare class LastingWorkReport implements IEventListener, Disposable {
  /**
   * Initializes the report, which reads the work again whenever the engine says it changed.
   * @param context The part's context, which begins the work and logs.
   * @param engine What reads the work and says when it changed, such as the chat engine.
   */
  public constructor(context: IRuntimePartContext, engine: ILastingWorkSource);

  /**
   * Reads the work again after one of `Resources.lastingWorkEvents`.
   * @param event The event.
   */
  public onEvent(event: Event): void;

  /**
   * Reads the work again, once more after a read under way; begins an item for new work and ends the item of work that ended.
   * A read that fails is logged, and the items stay as they were.
   * @returns A promise that settles once no read is left to do.
   */
  public refresh(): Promise<void>;

  /**
   * Ends every item and stops following the engine.
   */
  public [Symbol.dispose](): void;
}

/**
 * Holds back a quit while the chat engine runs a reply.
 */
export declare class ReplyWork implements IEventListener, Disposable {
  /**
   * Initializes the work.
   * @param context The part's context, which begins the work.
   * @param engine The chat engine, whose running replies it counts and waits for.
   */
  public constructor(context: IRuntimePartContext, engine: IReplyRuns);

  /**
   * Begins a piece of work for each reply that runs, or one that isn't counted while replies are only queued or finishing, and ends
   * each when its reply does. Once begun, the work also ends when the engine's replies have all ended, completed, failed or stopped,
   * without waiting for another event.
   */
  public onEvent(): void;

  /**
   * Leaves the replies that wait for the person out of the count of running work, and keeps their work so a quit still asks.
   * @param messageIds The message ids of the replies that wait.
   */
  public setWaiting(messageIds: ReadonlySet<string>): void;

  /**
   * Ends the work.
   */
  public [Symbol.dispose](): void;
}

/**
 * Lists in Noldova Desktop's tray menu each reply that waits for the person's answer, and leaves it out of the count of running work.
 */
export declare class WaitingAnswers implements IEventListener, Disposable {
  /**
   * Initializes the list.
   * @param context The part's context, which lists what waits and logs.
   * @param approvals The approvals, which say which replies wait.
   * @param messages The messages, which say whose reply waits and in which chat.
   * @param chats The chats, which give the chat's title.
   * @param replies The work of the running replies, which leaves the waiting ones out of its count.
   */
  public constructor(context: IRuntimePartContext, approvals: IApprovalsService, messages: IMessagesService, chats: IChatsService, replies: ReplyWork);

  /**
   * Reads what waits again after one of `Resources.waitingAnswerEvents`.
   * @param event The event.
   */
  public onEvent(event: Event): void;

  /**
   * Reads what waits again, once more after a read under way. A read that fails is logged, and the list stays as it was.
   * @returns A promise that settles once no read is left to do.
   */
  public refresh(): Promise<void>;

  /**
   * Empties the list and reads nothing more.
   */
  public [Symbol.dispose](): void;
}

/**
 * Keeps the computer from idle sleep while the chat engine runs a reply, including one that waits for the person to answer a
 * permission card, when the `teamrun.preventSleep` setting is on.
 */
export declare class ReplyAwake implements IEventListener, Disposable {
  /**
   * Initializes the ask and follows the setting, taking or ending the ask as it changes.
   * @param context The part's context, which keeps the computer awake.
   * @param settings The module's settings, whose `teamrun.preventSleep` it reads.
   * @param engine The chat engine, whose running replies it counts and waits for.
   */
  public constructor(context: IAwakeContext, settings: IModuleSettings, engine: IReplyRuns);

  /**
   * Asks to stay awake when a reply runs and the setting is on, and ends the ask when none runs or the setting is off. Once
   * asked, the ask also ends when the engine's replies have all ended, completed, failed or stopped, without waiting for another event.
   */
  public onEvent(): void;

  /**
   * Ends the ask, and takes none again.
   */
  public [Symbol.dispose](): void;
}

/**
 * The folder of the command teammates' turns run to reach other chats: the runtime's own program in Node mode, with the command
 * line's entry and the runtime's data directory, so it reaches this runtime in a development app and an installed one alike.
 * It holds a `sh` script named after the product's slug, which Bash and other POSIX shells run, and on Windows a `.cmd` beside
 * it, which PowerShell and `cmd.exe` run; the turn's `PATH` leads with the folder.
 * The `.cmd` holds only ASCII, since `cmd.exe` reads it in the console's code page: it reads the program, the entry and the data
 * directory from the turn's `TEAMRUN_COMMAND_PROGRAM`, `TEAMRUN_COMMAND_ENTRY` and `TEAMRUN_COMMAND_DATA_DIR`, and refuses without them.
 * Both clear `CHROME_CRASHPAD_PIPE_NAME`, so the program in Node mode doesn't open the app's crash handler pipe, which a sandboxed shell
 * can't, and write the failure into a `debug.log` in the turn's folder.
 */
export declare class TeammateCommandFolder {
  /**
   * Initializes the folder's writer.
   * @param program The runtime's program, which runs the command line in Node mode.
   * @param entry The command line's entry script.
   * @param platform The platform the commands run on, such as `win32`.
   * @param environment The environment TeamRun started with, whose `PATH` the command `writeAsync` returns extends; on Windows its
   * own spelling of the name, such as `Path`, is kept.
   */
  public constructor(program: string, entry: string, platform: string, environment: Readonly<Record<string, string | undefined>>);

  /**
   * The writer for this process: its program, Noldova Desktop's command line entry, its platform and its environment.
   */
  public static fromProcess(): TeammateCommandFolder;

  /**
   * Writes the folder, `command` in the module's folder, replacing what an earlier start wrote.
   * @param moduleFolder The module's folder, `modules/<id>` in the data directory.
   * @param productSlug The product's slug, the command's name.
   * @param moduleId The module's id.
   * @returns A promise of the command: its words, such as `teamrun teamrun`, and the turn's `PATH`.
   * @throws Error Rejected when the folder or a file can't be written.
   */
  public writeAsync(moduleFolder: string, productSlug: string, moduleId: string): Promise<TeammateCommand>;

  /**
   * Gives the command the folder runs, without writing it, for a turn whose provider starts with the environment.
   * @param moduleFolder The module's folder, `modules/<id>` in the data directory.
   * @param productSlug The product's slug, the command's name.
   * @param moduleId The module's id.
   * @param environment The environment the turn's provider starts with, whose `PATH` the turn's extends; on Windows its own spelling
   * of the name, such as `Path`, is kept.
   * @returns The command: its words, such as `teamrun teamrun`, and the turn's `PATH`.
   */
  public commandOf(moduleFolder: string, productSlug: string, moduleId: string, environment: Readonly<Record<string, string | undefined>>): TeammateCommand;
}

/**
 * TeamRun's runtime part: the chat engine and its providers, its database through the module's
 * context, its methods and its events, each named `<id>.<name>`.
 */
export declare class RuntimePart implements IRuntimePart {
  /**
   * The chat engine's migrations.
   */
  public readonly migrations: readonly Migration[];

  /**
   * Always true: the part settles a restored database before anything of it can start.
   */
  public readonly settlesRestore: boolean;

  /**
   * Initializes the part; it only sets fields.
   * @param registries Builds the providers; by default from this process's environment and programs.
   * @param productVersion The app's version; by default the runtime's build's.
   * @param commands Writes, as the part activates, the command teammates' instructions name; by default for this process's program.
   * When it can't be written, the part writes a line to its log, and teammates' instructions leave out the note on other chats.
   * @param endpoints Makes, as the part activates, TeamRun's MCP endpoint with the part's log; by default one on its own HTTP server.
   * When it can't listen, the part writes a line to its log and goes on without it, and every teammate's turn fails,
   * saying so.
   * @param databaseTimer Rests the database's clean-up between its steps; by default Node's timer.
   * @param drives Knows where Windows' drives lead; `KnownDrives.shared` by default. The part starts it as it activates and stops it as it
   * deactivates.
   * @param voices Makes the speech service as the part activates, or gives `null` while speech is switched off; `VoiceService.of` by default.
   */
  public constructor(registries?: IProviderKindRegistryFactory, productVersion?: string | null, commands?: TeammateCommandFolder,
    endpoints?: (log: ILog) => McpHttpEndpoint, databaseTimer?: ITimer, drives?: KnownDrives,
    voices?: (context: IRuntimePartContext) => VoiceService | null);

  /**
   * Returns the command or method handler registered under the name.
   * @throws RuntimePartException with `Resources.formatHandlerMissing` when none is, so that a tool never goes missing in silence.
   */
  public static handlerAt<T>(handlers: ReadonlyMap<string, T>, name: string): T;

  /**
   * Composes the chat engine over the module's database, with the hand-off limit `HopLimitSetting` reads at each hand-off,
   * settles what waited when the database came back from a backup, so that nothing of it starts by itself, turns the daily backup on or
   * off through `DailyBackupSetting`, finishes the replies a stopped runtime left running, and registers its methods and events, and `TeamRunTools`' tools in
   * Noldova Desktop's tool registry, each running its command-line command in this process. Each teammate's turn opens its own agent
   * session of the registry, which every provider reaches through TeamRun's MCP endpoint.
   * `teamrun.approvalDecide` answers only the app's main process, through `MainProcessMethod`, and so do
   * `teamrun.acpLocalCommandAdd`, `teamrun.sharedMcpServerCreate`, `teamrun.sharedMcpServerUpdate`, `teamrun.sharedMcpProviderSet`,
   * `teamrun.sharedMcpTeammateSet` and `teamrun.sharedMcpSecretSet`, while `teamrun.providerCreate` takes a profile folder only from it,
   * through `ProviderCreateMethod`, and `teamrun.providerUpdate` takes a changed profile folder or own servers' switch only from it,
   * through `ProviderUpdateMethod`, and a `binaryPath`, an empty one included, only from it, through `MainProcessMethod`, so only the
   * person chooses what TeamRun runs. It registers `PermissionAnswerer` as the
   * app's answerer of permission requests, and answers `ComputerUseGrantList` and `ComputerUseGrantRevoke` through
   * `RuntimeRememberedAppGrants`; when Noldova Desktop refuses it, because the app names another permissions module, the part logs
   * `Resources.answererNotRegistered`, answers none and fails those two methods as `UnknownMethod`.
   * @param context The part's context.
   * @throws RuntimePartException when the part is already active; any other failure undoes the
   * activation and reaches the caller.
   */
  public activateAsync(context: IRuntimePartContext): Promise<void>;

  /**
   * Removes the answerer of permission requests first, so Noldova Desktop denies those still waiting, then waits for the rewinds
   * and the moves still running, so none fails on a closed connection after it has restored or copied files, then ends the
   * replies and the providers' programs, and closes the connection. A rewind, a move, an install and a sign-in each hold a work
   * item while their request runs, so Noldova Desktop asks the person before quitting during one.
   * @throws RuntimePartException when a provider did not stop.
   */
  public deactivateAsync(): Promise<void>;
}

/** Moves a scratch folder's items to the system's trash: an item that isn't there is `Gone`, and any other refusal of the app `Refused`. */
export declare class RuntimeScratchTrash implements IScratchTrash {
  public constructor(trash: IModuleTrash);
  public moveAsync(folder: string, name: string): Promise<ScratchTrashOutcome>;
}

/**
 * Starts a turn's background commands in the person's current environment, which the process starter's `readEnvironmentAsync`
 * reads, through the shell it names, `ComSpec` or `cmd.exe` with `/d /s /c` and the command in quotes, as verbatim arguments,
 * on Windows and `SHELL` or `/bin/sh` with `-c` elsewhere, with a process starter, which under TeamRun is the `RuntimeProcessStarter`, whose stop ends
 * the command and what it started.
 */
export declare class RuntimeCommandStarter implements ICommandStarter {
  /**
   * Initializes the starter.
   * @param starter Starts the shell.
   * @param environment The runtime's own environment, which the starter's `readEnvironmentAsync` is given; `process.env` by default.
   * @param platform The platform whose shell is used; `process.platform` by default.
   */
  public constructor(starter: IProcessStarter, environment?: NodeJS.ProcessEnv, platform?: string);

  /**
   * Refuses a command with a line break on Windows, since `cmd.exe /c` runs only its first line.
   * @param command The command line.
   * @returns `Resources.windowsCommandLineBreak` for such a command, else null.
   */
  public refusalOf(command: string): string | null;

  /**
   * Reads the person's current environment and picks its shell, so the prepared command's `start` spawns it in the same call.
   * @param command The command line.
   * @returns The prepared command, whose `start` takes the folder and an output that receives its output and errors as text as they
   * come, and gives the running command, whose `exited` gives its exit code and signal once its output is read, or the error of the start.
   * @throws Error The environment's read error; nothing starts.
   */
  public prepareAsync(command: string): Promise<IPreparedCommand>;
}

/**
 * Starts the providers' programs through Noldova Desktop Runtime, which owns and ends them; a start Runtime refuses
 * emits `error`, then `exit` and `close` with no exit code.
 */
export declare class RuntimeProcessStarter implements IProcessStarter {
  /**
   * Initializes the starter.
   * @param context The part's context.
   * @param workFolder The working folder of a program that names none.
   * @param platform The platform the programs run on, as `process.platform`.
   * @param onRefused Told whose program it was when Noldova Desktop refuses a start because it prepares an update; no one by default.
   */
  public constructor(context: IRuntimePartContext, workFolder: string, platform: string, onRefused?: ((origin: ProcessOrigin | null) => void) | null);

  /**
   * Whether Noldova Desktop prepares an update, while which it refuses every program.
   */
  public get isPaused(): boolean;

  /**
   * Starts the program with the environment's variables as the request's own.
   * @param command How to run the program.
   * @param environment The program's environment, as `SharedMcpLauncher.environmentToStart` gives it for the platform; unset variables, names Noldova Desktop refuses and `Resources.crashPipeVariable` are left out, so a provider's Electron tools don't open the app's crash handler pipe.
   * @param directory The program's working folder, or `null` for the work folder.
   * @param signal Passed to Noldova Desktop, which stops the program when it is aborted; `null` for none. A spent secret fails the start without asking
   * Desktop.
   * @param expectedFolder Passed to Noldova Desktop as the request's expected folder, which refuses the start, through the process's failure,
   * when `directory` no longer resolves to it right before the spawn; `null` for no check.
   * @returns The process.
   */
  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null, signal?: AbortSignal | null, expectedFolder?: string | null)
    : StartedProcess;

  /**
   * Reads the person's current environment from Noldova Desktop, as `IRuntimePartContext.readEnvironmentAsync` gives it, in place of the one
   * TeamRun started with, so a provider started now sees a tool installed or a variable set since, and on macOS what the login shell
   * exports.
   * @param _own The environment TeamRun started with, which Noldova Desktop's takes the place of.
   * @returns A promise of a copy of the environment, which never rejects.
   */
  public readEnvironmentAsync(_own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv>;
}

/**
 * The Noldova Desktop window and connection a TeamRun window reported from.
 */
export declare class WindowClient {
  /**
   * The connection the window reported over.
   */
  public readonly connection: number;

  /**
   * The Noldova Desktop window it reported from, or `null` when the report named none.
   */
  public readonly window: number | null;

  /**
   * Initializes the client.
   * @param connection The connection the window reported over.
   * @param window The Noldova Desktop window it reported from, or `null` when the report named none.
   */
  public constructor(connection: number, window: number | null);
}

/**
 * The `teamrun.windowFocused` method, which also keeps which Noldova Desktop window and connection each TeamRun window
 * reported from, so Core forgets a TeamRun window once its Noldova Desktop window or connection closes, or once its
 * page is replaced, as on a reload, by a page that reports another TeamRun window from the same window.
 */
export declare class WindowClients implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method The method that answers the window reports.
   * @param windows The windows Core knows, which it tells of each TeamRun window that is gone.
   */
  public constructor(method: IMethodHandler, windows: IWindowCloser);

  /**
   * Answers a window report through the method, then keeps the window's client and tells `windows` that any other
   * TeamRun window that reported from that same client is gone.
   * @param request The request, whose payload is a `WindowFocusedParams`.
   * @returns The method's payload.
   * @throws Whatever the method throws, before the client is kept.
   */
  public handleAsync(request: RequestContext): Promise<JsonValue>;

  /**
   * Tells `windows` that each TeamRun window that reported from the closed window, or from any window of a closed
   * connection, is gone.
   * @param closure The window or connection that closed, as `IRuntimePartContext.onClientClosed` reports it.
   */
  public close(closure: ClientClosure): void;
}

/**
 * A method whose requests each hold a work item while they run, so Noldova Desktop asks the
 * person before quitting during one.
 */
export declare class WorkingMethod implements IMethodHandler {
  /**
   * Initializes the method.
   * @param method The method that answers the requests.
   * @param context Where the work items begin.
   * @param description The work item's text, as the person reads it.
   */
  public constructor(method: IMethodHandler, context: IWorkContext, description: string);

  /**
   * Answers a request through the method, holding a work item until it ends.
   * @param request The request.
   * @returns The method's payload.
   * @throws MethodFailureException `Unavailable` once the method is closed, starting no work.
   * @throws Whatever the method throws, once the work item has ended.
   */
  public handleAsync(request: RequestContext): Promise<JsonValue>;

  /**
   * Closes the method, so it refuses every later request as `Unavailable`; the requests already running go on.
   */
  public close(): void;

  /**
   * Waits for the requests still running to end.
   * @returns A promise that resolves once every request running now has ended, whether it
   * succeeded or failed.
   */
  public whenIdle(): Promise<void>;
}

/**
 * What Pages asks of the app it runs in: whose chat a call is for, where that chat's files are, who is calling, and which
 * deleted chats still have pages to remove. Pages takes nothing else from the app.
 */
export interface IPagesHost {
  /**
   * The chat a call is for.
   * @param call The call.
   * @returns The chat's id.
   */
  chatOf(call: ToolCall): string;

  /**
   * The folder whose files a call may show as pages.
   * @param call The call.
   * @returns The folder's path.
   * @throws Error when the call's chat has no folder.
   */
  folderOf(call: ToolCall): string;

  /**
   * The chat's other folders, from which a page's images may also be read.
   * @param call The call.
   * @returns The folders' paths, none when the chat has none or is gone.
   */
  extraFoldersOfAsync(call: ToolCall): Promise<readonly string[]>;

  /**
   * Who is calling, recorded as a page's author.
   * @param call The call.
   * @returns The author.
   */
  authorOf(call: ToolCall): PageAuthor;

  /**
   * Finds files Pages may remove: a plain place in the data folder, whose top folder may be a link the person made.
   * @param dataDirectory The data folder.
   * @param names The names below it, the top folder first.
   * @returns The path; `null` when it is missing.
   * @throws {Error} When a name leads out of the folder, or a link stands on the way below the top folder.
   */
  findOwnFiles(dataDirectory: string, names: readonly string[]): string | null;

  /**
   * Whether the app holds a file open that must not be opened again, such as one of its databases; Pages treats one as a file it can't read.
   * @param path The file.
   */
  isHeld(path: string): boolean;

  /**
   * Whether the chat is still there, or there again, read right before its pages are removed; Pages keeps the pages of one that is.
   * @param chatId The chat's id.
   */
  hasChatAsync(chatId: string): Promise<boolean>;

  /**
   * The chats deleted whose pages may still be there, as each delete wrote them down; Pages removes only these when it sweeps.
   * @returns The chats' ids.
   */
  deletedChatsAsync(): Promise<readonly string[]>;

  /**
   * Notes that a deleted chat's pages are gone.
   * @param chatId The chat's id.
   */
  pagesRemovedAsync(chatId: string): Promise<void>;
}

/**
 * The time and the waits of Pages' ping, so a test can run them on its own clock.
 */
export interface IPagesClock {
  /**
   * Tells the time.
   * @returns The time in milliseconds, which the ping compares only with other times of this clock.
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
 * Where Pages registers its tools.
 */
export interface IPageToolRegistry {
  /**
   * Registers a tool.
   * @param descriptor The tool's descriptor.
   * @param handler Handles the tool's calls.
   * @returns The registration, which removes the tool when disposed.
   */
  register(descriptor: IToolDescriptor, handler: IToolHandler): Registration;
}

/**
 * What Pages serves through: the module, its web views, and its methods and events.
 */
export interface IPagesServingContext {
  /**
   * The module's id.
   */
  readonly moduleId: string;

  /**
   * The module's web views, which show the pages.
   */
  readonly webViews: IRuntimeWebViews;

  /**
   * Registers a method.
   * @param name The method's qualified name.
   * @param handler Handles the method's requests.
   */
  registerMethod(name: string, handler: IMethodHandler): void;

  /**
   * Declares an event.
   * @param name The event's qualified name.
   * @returns The event's channel.
   */
  declareEvent(name: string): EventChannel;
}

/**
 * Pages, the part that lets a teammate show a page it wrote, behind the small API an app uses: its migrations, its tools, and a chat's
 * removal. It takes a connection to the app's database, data folder, log and an `IPagesHost`, and nothing else of the app, so that it can
 * move to its own module. Showing reads an HTML file of the chat's folder, links resolved, of at most 5 MB as read and as text; showing
 * again with a page's id needs the version last read and is refused `Stale` when the page changed since, as editing is; each change
 * checks the version and writes the next one in one transaction, so of two changes from the same version one is refused. Titles are 1 to 120
 * characters, and each change keeps the page's last 50 versions and writes its current HTML to `pages/<chatId>/<pageId>.html` under the
 * data folder.
 */
export declare class Pages {
  /**
   * Pages' migrations, for the app to apply to its database among its own, by id.
   */
  public static readonly migrations: readonly Migration[];

  /**
   * The page tools, then the canvas tools: showing, editing and each canvas change write only the chat's own pages and canvases and are of
   * low risk; listing and reading are read-only. Each page tool names `teamrun_list_pages` for where things stand, and each canvas tool
   * `teamrun_canvas_read`.
   */
  public static readonly tools: readonly IToolDescriptor[];

  /**
   * Initializes Pages.
   * @param connection The connection to the database that holds Pages' tables, shared with the app's own work on it.
   * @param dataDirectory The data folder for the pages' saved copies.
   * @param host What Pages asks of the app.
   * @param log Where a sweep that can't list the chats, or a chat it can't sweep, is logged, and what serving the window can't do.
   * @param server The HTTP server the page server listens with; a new one by default.
   */
  public constructor(connection: SqlConnection, dataDirectory: string, host: IPagesHost, log: IModuleLog, server?: Server);

  /**
   * Packs one older version of a page. A page's newest version stays whole. Of every ten versions the last is packed by itself once a newer
   * one follows it, and the nine before it as what differs from it, so a version never needs an older one and trimming the oldest loses nothing.
   * Reading a version gives the same HTML before and after.
   * @param after The place of the version packed last, so that a step doesn't look through the ones before it again; 0 for the first.
   * @param writeAsync Runs the write in a transaction.
   * @returns A promise of the packed version's place, or null without one left to pack after that place.
   */
  public packNextAsync(after: number, writeAsync: (action: (transaction: SqlTransaction) => Promise<void>) => Promise<void>): Promise<number | null>;

  /**
   * Registers the page tools, each answering with the page as JSON, the chat's pages under `pages` and its canvases under `canvases`, or, for reading, the `page`, the
   * `version` read, its `editedBy`, its `html` and `htmlTrust: "untrusted"`; and the canvas tools, each answering with the `canvas`, its
   * `version` and its `manifest`, or, for an artboard's change, the `canvas`, the `artboard` and its `page`. A refusal ends the call
   * `Refused`, `Stale` or `TooLarge`, and anything else as `OutcomeUncertain`.
   * @param moduleId The module's id, which marks each answer's origin.
   * @param tools Where to register them.
   */
  public register(moduleId: string, tools: IPageToolRegistry): void;

  /**
   * Serves the window: declares the page events, sending `pageShown` when a tool shows a page, `pageUpdated` when an edit or a
   * restore makes its next version, `pageStopped` when an open view of it misses its ping and `pageAnswered` when none of its views is
   * missing its ping any more; registers the page methods, each taking a
   * `PageRequest`, `pageOpen` answering a `PageView`, `pageRead` a version's HTML, `pageRestore` the page and `canvasOpen` a
   * `CanvasView`; starts the page server on the loopback address, which also serves a canvas version's stage, a page with no script
   * that frames each shown artboard of the canvas's first page at its place; and pings each open `<moduleId>.page` and
   * `<moduleId>.canvas` view every 5 seconds with a 3-second timeout, once its page has loaded or 10 seconds
   * after it opened or began to load again. A server that can't
   * listen is logged, and the methods then answer `Unavailable`; an event that can't be sent is logged.
   * @param context The runtime part's context, whose web views are read only when a method or the ping needs them.
   * @param clock The clock the ping waits on.
   */
  public serveAsync(context: IPagesServingContext, clock: IPagesClock): Promise<void>;

  /**
   * Stops the ping and closes the page server.
   */
  public closeAsync(): Promise<void>;

  /**
   * Removes a chat's pages, their versions and their copies, then tells the host they are gone.
   * @param chatId The chat's id.
   */
  public removeChatAsync(chatId: string): Promise<void>;

  /**
   * Removes the pages of the deleted chats the host names, such as one deleted right before a crash, and no other; a chat it can't sweep is
   * logged with the failure's kind, and the rest are still swept; a listing of the chats that fails is logged and ends the sweep.
   */
  public sweepAsync(): Promise<void>;
}

/**
 * The kinds of message the speech process takes and answers with, one JSON object on each line of its standard input and output.
 */
export declare enum VoiceEngineMessage {
  /** Adds recorded sound to a dictation. */
  Hear = "Hear",
  /** Ends a dictation. */
  HearEnd = "HearEnd",
  /** Says one sentence. */
  Say = "Say",
  /** Ends a text being said. */
  SayEnd = "SayEnd",
  /** Stops saying a text. */
  SayStop = "SayStop",
  /** Answers with what a dictation holds so far, or at its end. */
  Heard = "Heard",
  /** Answers with a piece of a sentence's sound. */
  Sound = "Sound",
  /** Answers that a text was said to its end. */
  Said = "Said",
  /** Answers that a dictation or a sentence failed. */
  Failed = "Failed"
}

/** Sound as samples from -1 to 1. */
export interface ISherpaWave {
  /** The samples. */
  readonly samples: Float32Array;
  /** How many samples make a second. */
  readonly sampleRate: number;
}

/** The sound given to the recognizer for one reading. */
export interface ISherpaStream {
  /**
   * Adds sound.
   * @param wave The sound.
   */
  acceptWaveform(wave: ISherpaWave): void;
}

/** What the recognizer read. */
export interface ISherpaHeard {
  /** The words. */
  readonly text: string;
}

/** The speech library's recognizer, with its model loaded. */
export interface ISherpaRecognizer {
  /** Makes an empty stream. */
  createStream(): ISherpaStream;
  /**
   * Reads a stream.
   * @param stream The stream.
   */
  decodeAsync(stream: ISherpaStream): Promise<ISherpaHeard>;
}

/** The speech library's speaker, with its model loaded. */
export interface ISherpaSpeaker {
  /**
   * Makes the sound of a text. `onProgress` gets each new piece and returns 0 to stop.
   * @param request The text and how to say it.
   */
  generateAsync(request: { readonly text: string; readonly enableExternalBuffer: boolean; readonly generationConfig: object;
    readonly onProgress: (progress: { readonly samples: Float32Array }) => number }): Promise<ISherpaWave>;
}

/** What TeamRun uses of the speech library. */
export interface ISherpa {
  /** Makes recognizers. */
  readonly OfflineRecognizer: { createAsync(config: object): Promise<ISherpaRecognizer> };
  /** Makes speakers. */
  readonly OfflineTts: { createAsync(config: object): Promise<ISherpaSpeaker> };
  /** The settings of one generation. */
  readonly GenerationConfig: new (config: object) => object;
  /**
   * Reads a WAV file.
   * @param file The file's path.
   * @param enableExternalBuffer Whether the samples stay in the library's memory.
   */
  readWave(file: string, enableExternalBuffer: boolean): ISherpaWave;
}

/** Turns speech into words. */
export interface IVoiceHearing {
  /**
   * Reads the words in a piece of sound.
   * @param samples The sound, 16,000 samples a second.
   */
  hearAsync(samples: Float32Array): Promise<string>;
}

/** Turns text into speech. */
export interface IVoiceSpeech {
  /**
   * Says a text, piece by piece.
   * @param text The text.
   * @param goesOn Whether the text is still wanted.
   * @param canWait Whether enough sound is ahead that the next piece can wait.
   * @param onSound Takes each piece, 24,000 samples a second.
   */
  sayAsync(text: string, goesOn: () => boolean, canWait: () => boolean, onSound: (sound: Float32Array) => void): Promise<void>;
}

/** What the speech program uses of its process. */
export interface IVoiceProgramHost {
  /** The messages it takes, one a line. */
  readonly stdin: Readable;
  /** Takes its answers, one a line. */
  readonly stdout: Writable;
  /** Ends the process. */
  exit(): void;
}

/** What a dictation holds. Each one replaces the one before. */
export declare class Understood {
  /** The words that two readings in a row agreed on, or that a pause settled. A later reading can still change the ones no pause settled. */
  public readonly certain: string;
  /** The words after them. */
  public readonly possible: string;

  /**
   * Initializes the words.
   * @param certain The words that readings agreed on or a pause settled.
   * @param possible The words after them.
   */
  public constructor(certain: string, possible: string);
}

/** One dictation: collects its sound and reads it again as it grows, settling the words before each pause. */
export declare class Dictation {
  /**
   * Starts an empty dictation.
   * @param understand Reads the words in a piece of sound.
   */
  public constructor(understand: (sound: Float32Array) => Promise<string>);

  /** Whether enough new sound came since the last reading. */
  public get isDue(): boolean;

  /**
   * Adds sound.
   * @param sound The sound, 16,000 samples a second.
   */
  public add(sound: Float32Array): void;

  /**
   * Reads the sound that isn't settled yet.
   * @param isEnd Whether the dictation is over, which makes every word certain.
   */
  public understandAsync(isEnd: boolean): Promise<Understood>;
}

/** Hears with the speech library. Loads its model at the first use, and again at the next one when that failed. */
export declare class SherpaHearing implements IVoiceHearing {
  /**
   * Prepares hearing without loading its model.
   * @param sherpa The speech library.
   * @param folder Where the model is.
   */
  public constructor(sherpa: ISherpa, folder: VoiceFolder);
  public hearAsync(samples: Float32Array): Promise<string>;
}

/** Speaks with the speech library. Loads its model at the first use, and again at the next one when that failed. */
export declare class SherpaSpeech implements IVoiceSpeech {
  /**
   * Prepares speech without loading its model.
   * @param sherpa The speech library.
   * @param folder Where the model and the voice's sample are.
   */
  public constructor(sherpa: ISherpa, folder: VoiceFolder);
  public sayAsync(text: string, goesOn: () => boolean, canWait: () => boolean, onSound: (sound: Float32Array) => void): Promise<void>;
}

/** Shortens the silence before and after a sentence's sound, and fades its end, and its start where silence comes before it. */
export declare class SoundCutter {
  /**
   * Starts with no sound.
   * @param least How many samples to hold before the first piece goes on; {@link end} passes on fewer.
   * @param onSound Takes each piece.
   */
  public constructor(least: number, onSound: (sound: Float32Array) => void);

  /** Whether a piece went on before {@link end}. */
  public get isBegun(): boolean;

  /**
   * Adds sound.
   * @param sound The sound.
   */
  public add(sound: Float32Array): void;

  /** Passes on what is left. */
  public end(): void;
}

/** Adjusts a sentence's sound towards one loudness, within a limit and, once sound went on, little by little. */
export declare class SoundLeveler {
  /**
   * Starts with no sound.
   * @param canWait Whether more sound can be collected before the first piece goes on.
   * @param onSound Takes each piece.
   */
  public constructor(canWait: () => boolean, onSound: (sound: Float32Array) => void);

  /**
   * Adds sound.
   * @param sound The sound.
   */
  public add(sound: Float32Array): void;

  /** Passes on what is left. */
  public end(): void;
}

/** What the speech process does with each message. */
export declare class VoiceEngine {
  /**
   * Starts with no dictation and no text.
   * @param hearing Hears.
   * @param speech Speaks.
   * @param tell Takes each answer.
   */
  public constructor(hearing: IVoiceHearing, speech: IVoiceSpeech, tell: (message: JsonObject) => void);

  /**
   * Takes one message.
   * @param message The message, of a {@link VoiceEngineMessage} kind.
   * @throws JsonException when a field it needs is missing.
   */
  public take(message: JsonReader): void;
}

/** The speech program, which answers the messages of its input on its output. */
export declare class VoiceEngineProgram {
  /**
   * Creates the program.
   * @param host The process it runs in, this process by default.
   */
  public constructor(host?: IVoiceProgramHost);

  /**
   * Loads the speech library and answers until the input ends, then ends the process.
   * @param main Whether its file was started; does nothing when it was only loaded.
   * @param root The path of the folder of the speech library and its models.
   */
  public run(main: boolean, root: string): void;
}

/** The folder of the speech library and its models. */
export declare class VoiceFolder {
  /** The folder's path. */
  public readonly root: string;

  /**
   * Names the folder.
   * @param root Its path.
   */
  public constructor(root: string);

  /** Whether the library's folder and each model file are there; what they hold isn't checked. */
  public get exists(): boolean;
  /** The speech library's folder. */
  public get library(): string;
  /** The voice's sample. */
  public get voice(): string;

  /**
   * The path of one of hearing's files.
   * @param file Its name.
   */
  public hearing(file: string): string;

  /**
   * The path of one of speech's files.
   * @param file Its name.
   */
  public saying(file: string): string;
}

/** The speech process: starts it with the first message, and stops it after five minutes without a message or an answer. */
export declare class VoiceProcess {
  /**
   * Prepares the process without starting it.
   * @param context Starts the process.
   * @param folder The speech library and its models.
   * @param onMessage Takes each answer.
   * @param onEnded Told once for each process, when it ended, didn't start or is being stopped.
   * @param timer Measures the five minutes.
   * @param platform The system; on macOS the process starts through `sandbox-exec`, which refuses it network connections.
   */
  public constructor(context: IRuntimePartContext, folder: VoiceFolder, onMessage: (message: JsonReader) => void, onEnded: () => void, timer?: ITimer,
    platform?: NodeJS.Platform);

  /**
   * Checks that a message fits the limit of 1,048,576 bytes, its line end included.
   * @param line The message, one line of JSON.
   * @throws ArgumentException when it is longer.
   */
  public static requireFits(line: string): void;

  /**
   * Sends a message, starting the process when none runs. A start waits for the end of the process stopped before it.
   * A message whose process was stopped before it could be sent is dropped.
   * @param line The message, one line of JSON.
   * @throws ArgumentException when {@link requireFits} refuses it. Nothing starts then.
   */
  public tellAsync(line: string): Promise<void>;

  /** Stops the process and waits for its end. An answer that can't be read or is longer than 4,194,304 bytes stops it too, and so does a failure of its input. */
  public stopAsync(): Promise<void>;
}

/** Takes what a dictation understood. */
export interface IHearingListener {
  /**
   * Takes the words so far.
   * @param words The words.
   * @param isEnd Whether these are the last.
   */
  heard(words: Understood, isEnd: boolean): void;

  /**
   * Told that the dictation failed; nothing follows.
   * @param reason What went wrong.
   */
  failed(reason: string): void;
}

/** Takes the sound of a text. */
export interface ISpeechListener {
  /**
   * Takes the next piece of sound.
   * @param index The sentence it belongs to.
   * @param sound The sound as {@link VoiceSound} writes it, 24,000 samples a second.
   */
  said(index: number, sound: string): void;

  /** Told that everything was said. */
  ended(): void;

  /**
   * Told that the speech failed; nothing follows.
   * @param reason What went wrong.
   */
  failed(reason: string): void;
}

/** One dictation, made by {@link VoiceService.hear}. It fails when the process can't do it or ends, and ignores every call once it ended or failed. */
export declare class DictationRequest {
  private constructor();

  /** Its id in the messages of the speech process. */
  public readonly id: string;

  /**
   * Adds sound; ignored after {@link end}.
   * @param sound The sound as {@link VoiceSound} writes it, 16,000 samples a second.
   * @throws ArgumentException when the whole request, its line end included, is longer than 1,048,576 bytes. Nothing is sent then.
   */
  public add(sound: string): void;

  /** Asks for the last words. The process is stopped when it answers nothing about this dictation for a minute. */
  public end(): void;
}

/** One speech, made by {@link VoiceService.say}. It fails when the process can't say a sentence or ends, and ignores every call once it ended, failed or was stopped. */
export declare class SpeechRequest {
  private constructor();

  /** Its id in the messages of the speech process. */
  public readonly id: string;

  /**
   * Says a sentence after every sentence asked for before it, other speeches' too; ignored after {@link end}.
   * The process is stopped when it answers nothing about the first unanswered sentence or end for a minute.
   * @param text The sentence.
   * @throws ArgumentException when the sentence is longer than 500 characters and isn't ignored. Nothing is sent then.
   */
  public say(text: string): void;

  /** Tells that no sentence follows. */
  public end(): void;

  /** Stops the speech. Its listener gets nothing more, neither an end nor a failure. */
  public stop(): void;
}

/**
 * Hears and speaks through the speech process. When the process ends, everything unfinished fails. After a process failure, the next request starts a new one.
 * When a listener throws, the log gets a line that says only that, and the other requests go on.
 */
export declare class VoiceService {
  /**
   * Creates the service without starting the process.
   * @param context Starts the process.
   * @param folder The speech library and its models.
   * @param timer Measures the time without an answer.
   */
  public constructor(context: IRuntimePartContext, folder: VoiceFolder, timer?: ITimer);

  /**
   * Creates the service when speech is switched on.
   * @param context Starts the process, and names the module's folder, which holds the speech folder.
   * @param isOn Whether speech is switched on; TeamRun's own constant by default, which is off.
   */
  public static of(context: IRuntimePartContext, isOn?: boolean): VoiceService | null;

  /**
   * Makes a dictation. Nothing is sent before its first sound or its end.
   * @param listener Takes its words, until their end or a failure.
   */
  public hear(listener: IHearingListener): DictationRequest;

  /**
   * Makes a speech. Nothing is sent before its first sentence or its end.
   * @param listener Takes its sound, until its end, a failure or a stop.
   */
  public say(listener: ISpeechListener): SpeechRequest;

  /** Fails whatever isn't finished and waits for the process to end. Later requests can't start another process. */
  public closeAsync(): Promise<void>;
}

/** Sound as text in a message: 16-bit samples in base64. */
export declare class VoiceSound {
  /**
   * Whether a text is at least one sample of sound, as {@link fromSamples} writes it.
   * @param text The text.
   */
  public static isSound(text: string): boolean;

  /**
   * Reads the samples.
   * @param sound The text.
   */
  public static toSamples(sound: string): Float32Array;

  /**
   * Writes the samples, cutting each to the range from -1 to 1.
   * @param samples The samples.
   */
  public static fromSamples(samples: Float32Array): string;
}
