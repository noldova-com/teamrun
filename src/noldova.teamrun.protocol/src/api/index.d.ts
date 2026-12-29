/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Exception } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader, JsonValue } from "@noldova/context.json";
import type { ServiceResponse, ServiceResponseInfo, ServiceResponseStatus } from "@noldova/teamrun.services";

/**
 * What answers TeamRun's MCP server: the tools of one member's running turn.
 */
export interface IMcpToolHost {
  /**
   * Lists the tools.
   * @param signal Aborts the listing when the client cancels it.
   * @returns MCP tool objects, each with its `name`, `description`, `inputSchema` and annotations.
   */
  listToolsAsync(signal: AbortSignal): Promise<readonly JsonObject[]>;
  /**
   * Calls a tool.
   * @param name The tool's name.
   * @param input The call's arguments.
   * @param signal Withdraws the call when the client cancels it.
   * @returns The MCP `tools/call` result, which is `isError` when the tool failed.
   */
  callToolAsync(name: string, input: JsonObject, signal: AbortSignal): Promise<JsonObject>;
}

/**
 * Carries an MCP server's JSON-RPC messages, in the shape of the MCP TypeScript SDK's `Transport`, so the SDK's streamable
 * HTTP transport, which TeamRun's MCP endpoint serves through, fits it.
 */
export interface IMcpTransport {
  /** Set by the server: hears each message the client sends, already parsed. */
  onmessage?: ((message: unknown) => void) | undefined;
  /** Set by the server: hears the transport's close. */
  onclose?: (() => void) | undefined;
  /** Starts carrying messages. */
  start(): Promise<void>;
  /** Sends a message to the client. */
  send(message: JsonObject): Promise<void>;
  /** Closes the transport. */
  close(): Promise<void>;
}

/**
 * Dispatches validated local requests into one process's supported operations.
 */
export interface IRequestDispatcher {
  /**
   * Handles a request, including unsupported-method and application failures.
   * @param request Validated request.
   * @returns The correlated success or failure response.
   */
  dispatch(request: Request): Promise<Response>;
}

/**
 * The fields a teammate update changes; a field left out keeps the teammate's own value, and a field given as `null` clears it.
 */
export interface ITeammateChanges {
  readonly name?: string;
  readonly role?: string | null;
  readonly providerId?: string;
  readonly harness?: Harness;
  readonly model?: string | null;
  readonly effort?: string | null;
  readonly speed?: string | null;
  readonly mode?: string | null;
  readonly contextWindow?: number | null;
  readonly usageHandOffs?: readonly string[];
  readonly sustain?: boolean;
  readonly fallbacks?: readonly TeammateFallback[];
  readonly fallbackEdits?: readonly TeammateFallbackEdit[];
  readonly resetsSoonestFirst?: boolean;
}

/**
 * Reads a typed payload from its JSON value: a model's `fromJson`, or a function over a primitive.
 * The path, `$.payload`, is reported by the `JsonException` the reader throws.
 */
export declare type PayloadReader<T> = (value: JsonValue, path: string) => T;

/**
 * Writes a typed payload as JSON: a model's `toJson`, or a function over a primitive.
 */
export declare type PayloadWriter<T> = (value: T) => JsonValue;

/**
 * Discriminator carried by every wire message in its `kind` field.
 */
export declare enum WireMessageKind {
  /**
   * The first message on a connection, sent by the client.
   */
  Hello = "Hello",
  /**
   * A call from a client to the runtime.
   */
  Request = "Request",
  /**
   * The answer to a request, its result or its failure, or a connection-level answer.
   */
  Response = "Response",
  /**
   * A notification pushed by the runtime.
   */
  Event = "Event"
}

/**
 * Classification of a protocol error, stable across versions so clients can act on it.
 */
export declare enum ErrorCode {
  /**
   * The request's parameters did not satisfy the method's contract.
   */
  InvalidParams = "InvalidParams",
  /**
   * The runtime has no method of the requested name.
   */
  UnknownMethod = "UnknownMethod",
  /**
   * The referenced entity does not exist.
   */
  NotFound = "NotFound",
  /**
   * The request conflicts with the current state, such as starting a run on a busy task.
   */
  Conflict = "Conflict",
  /**
   * The hello carried a missing or wrong capability token.
   */
  Unauthorized = "Unauthorized",
  /**
   * The client's protocol version cannot be served by this runtime.
   */
  VersionMismatch = "VersionMismatch",
  /**
   * A provider failed; the message carries the provider's own explanation.
   */
  ProviderError = "ProviderError",
  /**
   * The runtime cannot serve the request now, for example while stopping.
   */
  Unavailable = "Unavailable",
  /**
   * The answer would exceed what one protocol frame carries, such as an attachment too large to read back.
   */
  TooLarge = "TooLarge",
  /**
   * An unexpected failure inside the runtime.
   */
  Internal = "Internal"
}

/**
 * What a provider asks permission for.
 */
export declare enum ApprovalKind {
  /**
   * Running a shell command.
   */
  Command = "Command",
  /**
   * Writing to files in the workspace.
   */
  FileChange = "FileChange",
  /**
   * Using a tool the provider gates behind a permission, such as a web fetch.
   */
  Tool = "Tool",
  /**
   * Going on with the plan the provider wrote in its plan mode: the summary is the plan's title, and the payload's `plan` the whole plan as Markdown.
   */
  Plan = "Plan",
  /**
   * Questions for the person, answered with the chosen options or their own text.
   */
  Question = "Question",
  /**
   * A Noldova Desktop permission request from a call of a tool in the reply's turn, such as TeamRun's own
   * `teamrun_delete_chat`: its action, subject, risk and details are in the payload.
   */
  Permission = "Permission"
}

/**
 * What choosing an approval option means for the provider's request.
 */
export declare enum ApprovalOutcome {
  /**
   * The request is granted, for as long as the option's scope says.
   */
  Approved = "Approved",
  /**
   * The request is refused.
   */
  Denied = "Denied"
}

/**
 * How much a Noldova Desktop permission request risks, as the module that raised it says; the values are Noldova Desktop's.
 */
export declare enum PermissionRisk {
  /**
   * Little or nothing is lost if the action is wrong.
   */
  Low = "Low",
  /**
   * The action changes something the person can put back.
   */
  Medium = "Medium",
  /**
   * The action deletes or changes something the person can't easily put back.
   */
  High = "High"
}

/**
 * How the window shows one detail of a permission request; the values are Noldova Desktop's.
 */
export declare enum PermissionDetailKind {
  /**
   * Plain text.
   */
  Text = "Text",
  /**
   * Code or a path, shown in a fixed-width font.
   */
  Code = "Code",
  /**
   * A secret, shown hidden; its value is never kept.
   */
  Secret = "Secret",
  /**
   * Words the agent wrote, shown as such.
   */
  AgentText = "AgentText"
}

/**
 * How long the answer an approval option gives lasts, as the provider defines it.
 */
export declare enum ApprovalScope {
  /**
   * Only this request.
   */
  Once = "Once",
  /**
   * This request and the same kind of request for the rest of the provider's session.
   */
  Session = "Session",
  /**
   * This request and the same kind of request from now on, beyond the session.
   */
  Always = "Always"
}

/**
 * Why a request ended without a person's decision.
 */
export declare enum ApprovalRefusal {
  /**
   * The permission mode changed while the request was waiting.
   */
  ModeChanged = "ModeChanged",
  /**
   * The permission mode already prevented the grant.
   */
  Restricted = "Restricted",
  /**
   * Nobody answered before the deadline.
   */
  Expired = "Expired",
  /**
   * The reply stopped while the request was waiting.
   */
  Stopped = "Stopped",
  /**
   * The request was withdrawn. A module request does not identify who withdrew it.
   */
  Withdrawn = "Withdrawn"
}

/**
 * Where an approval request stands.
 */
export declare enum ApprovalStatus {
  /**
   * Waiting for the user's decision.
   */
  Pending = "Pending",
  /**
   * The user allowed it.
   */
  Approved = "Approved",
  /**
   * The request was denied.
   */
  Denied = "Denied",
  /**
   * The reply ended before a decision was made.
   */
  Cancelled = "Cancelled"
}

/**
 * Where a step of an agent's plan stands.
 */
export declare enum PlanStepStatus {
  /**
   * Not started.
   */
  Pending = "Pending",
  /**
   * The step the agent is working on.
   */
  InProgress = "InProgress",
  /**
   * Done.
   */
  Completed = "Completed"
}

/**
 * A plan window a provider reports usage for, named as the provider names it; TeamRun never maps one provider's window onto another's.
 */
export declare enum PlanWindowName {
  /**
   * The rolling 5-hour window, from Claude's `five_hour` or a Codex window of about 300 minutes.
   */
  FiveHour = "FiveHour",
  /**
   * A Codex window of about a day.
   */
  Daily = "Daily",
  /**
   * The weekly window, from Claude's `seven_day` or a Codex window of about 10080 minutes.
   */
  Weekly = "Weekly",
  /**
   * Claude's weekly window for Opus models, `seven_day_opus`.
   */
  WeeklyOpus = "WeeklyOpus",
  /**
   * Claude's weekly window for Sonnet models, `seven_day_sonnet`.
   */
  WeeklySonnet = "WeeklySonnet",
  /**
   * A Codex window of about 30 days.
   */
  Monthly = "Monthly",
  /**
   * A Codex window of about a year.
   */
  Yearly = "Yearly",
  /**
   * GitHub Copilot's monthly premium requests, `premium_interactions`.
   */
  MonthlyPremiumRequests = "MonthlyPremiumRequests",
  /**
   * GitHub Copilot's monthly chat requests, `chat`.
   */
  MonthlyChatRequests = "MonthlyChatRequests",
  /**
   * GitHub Copilot's monthly code completions, `completions`.
   */
  MonthlyCompletions = "MonthlyCompletions",
  /**
   * Grok's credits in a weekly billing period.
   */
  WeeklyCredits = "WeeklyCredits",
  /**
   * Grok's credits in a monthly billing period, or GitHub Copilot's AI credits, a budget in `ai_credits`.
   */
  MonthlyCredits = "MonthlyCredits",
  /**
   * Codex's credits, a balance with no period, `credits`.
   */
  Credits = "Credits",
  /**
   * A GitHub Copilot budget with no name TeamRun knows, in `providerQuotas`; reported only when the service says it is used up.
   */
  Quota = "Quota"
}

/**
 * How a person's message sent while a reply runs reaches the chat.
 */
export declare enum MessageDelivery {
  /**
   * Read by the running teammate at its next step, in the same turn; until a provider can take it, it waits like `Queue`.
   */
  Steer = "Steer",
  /**
   * Waits, and goes as the next turn once the running reply ends.
   */
  Queue = "Queue",
  /**
   * Stops the chat's running replies, and goes as the next turn, before the messages that queue.
   */
  StopAndSend = "StopAndSend"
}

/**
 * Why a steered message still waits although the running reply's provider takes one.
 */
export declare enum SteerHold {
  /**
   * The provider takes it while it uses a tool, and it uses none now.
   */
  Tool = "Tool",
  /**
   * A permission or question waits for the person, and the message would withdraw it.
   */
  Question = "Question",
  /**
   * The provider's version takes none during a reply, so it goes once the reply ends.
   */
  ReplyEnd = "ReplyEnd"
}

/**
 * Where a teammate's urgent message went when it was sent. It says nothing about whether it was read.
 */
export declare enum UrgentDelivery {
  /**
   * It is being handed to the reply its teammate is writing, now or as soon as that reply takes one.
   */
  Handing = "Handing",
  /**
   * The running reply takes no message now, so it waits before the other teammates' messages; it still goes in when that changes.
   */
  Waiting = "Waiting",
  /**
   * Its teammate writes no reply in that chat, so it starts one, before the other teammates' messages when others wait.
   */
  NoRunningReply = "NoRunningReply",
  /**
   * Its teammate may do more than the sender without asking, so the person is asked before a reply of its own reads it, and it waits
   * before the other teammates' messages.
   */
  NeedsPermission = "NeedsPermission",
  /**
   * It addresses more than one teammate, so each reads it in a reply of its own, before the other teammates' messages.
   */
  SeveralTeammates = "SeveralTeammates"
}

/**
 * Where a background task stands, as its provider or the process that owns it reports it.
 */
export declare enum BackgroundTaskStatus {
  /**
   * The task still runs.
   */
  Running = "Running",
  /**
   * The task ended by itself and its provider reports success.
   */
  Completed = "Completed",
  /**
   * The task ended by itself and its provider reports a failure, or a nonzero exit code.
   */
  Failed = "Failed",
  /**
   * The task was stopped, from TeamRun or by its provider.
   */
  Stopped = "Stopped",
  /**
   * The task ended with the session that owned it, and no status was reported: a Claude task ends
   * with its reply, and a Codex task with the Codex process.
   */
  Ended = "Ended"
}

/**
 * Where a provider TeamRun installs stands on this computer.
 */
export declare enum ProviderKindInstallState {
  /**
   * TeamRun can install it, and it isn't installed.
   */
  NotInstalled = "NotInstalled",
  /**
   * An install is downloading or unpacking it.
   */
  Installing = "Installing",
  /**
   * It is installed and ready to start.
   */
  Installed = "Installed",
  /**
   * TeamRun can't install it on this computer; the reason says why.
   */
  Unavailable = "Unavailable"
}

/**
 * What the last check of a provider observed about its sign-in.
 */
export declare enum AuthStatus {
  /**
   * Never checked, or the check could not tell.
   */
  Unknown = "Unknown",
  /**
   * The provider tooling reported a signed-in account.
   */
  LoggedIn = "LoggedIn",
  /**
   * The provider tooling reported no provider.
   */
  LoggedOut = "LoggedOut",
  /**
   * The provider tooling reported credentials that need a new sign-in.
   */
  Expired = "Expired",
  /**
   * The check itself failed; `Provider.lastError` says why.
   */
  Error = "Error"
}

/**
 * What a detail of a message carries; the renderer picks the presentation from it.
 */
export declare enum DetailKind {
  /**
   * Plain prose.
   */
  Text = "Text",
  /**
   * The provider's reasoning summary, when it emits one.
   */
  Reasoning = "Reasoning",
  /**
   * A command the provider ran; the payload carries output and exit code.
   */
  Command = "Command",
  /**
   * Files the provider changed; the payload carries the paths and diff.
   */
  FileChange = "FileChange",
  /**
   * A note from TeamRun inside a message, such as a resumed session.
   */
  Note = "Note",
  /**
   * The agent's plan as a checklist; the payload is a `ReplyPlan`, and the text summarizes its progress.
   */
  Plan = "Plan",
  /**
   * A sub-agent the agent started, under the step that started it; the payload is a `SubAgent`, and the text is its description.
   * Its own steps are details whose `parentSequence` names it; its text is never the reply's, so no `Text` detail is nested.
   */
  SubAgent = "SubAgent",
  /**
   * An error from the provider or TeamRun.
   */
  Error = "Error"
}

/**
 * Who wrote a message.
 */
export declare enum MessageAuthor {
  /**
   * The user, typing in the chat.
   */
  User = "User",
  /**
   * The provider, replying to the user.
   */
  Provider = "Provider",
  /**
   * TeamRun itself, such as status notes and results.
   */
  TeamRun = "TeamRun"
}

/**
 * Where a message stands. The user's and TeamRun's messages are complete when stored; a provider's
 * moves through the open states.
 */
export declare enum MessageStatus {
  /**
   * Recorded and not yet sent to the provider.
   */
  Pending = "Pending",
  /**
   * The provider is working.
   */
  Running = "Running",
  /**
   * The provider asked for permission and waits for the user.
   */
  AwaitingApproval = "AwaitingApproval",
  /**
   * The message is complete.
   */
  Completed = "Completed",
  /**
   * The provider or TeamRun reported an error; an `error` detail says which.
   */
  Failed = "Failed",
  /**
   * The provider's account reached its usage limit and the teammate goes on in the reply after it, on another account.
   */
  Moved = "Moved",
  /**
   * The user stopped the reply.
   */
  Cancelled = "Cancelled",
  /**
   * The runtime stopped before the reply finished, such as on shutdown.
   */
  Interrupted = "Interrupted"
}

/**
 * Known operation identifiers carried in a request's `method` field. Values exactly match the
 * PascalCase member names, such as `ProviderKindList`. Each member describes its parameter and result
 * types; a method without parameters carries `null`, and one without a result answers `null`.
 */
export declare enum MethodName {
  /**
   * Lists saved teammates. Parameters: `null`. Result: an array of `Teammate`.
   */
  TeammateList = "TeammateList",
  /**
   * Creates a teammate. Parameters: `TeammateCreateParams`. Result: `Teammate`.
   */
  TeammateCreate = "TeammateCreate",
  /**
   * Updates a teammate. Parameters: `TeammateUpdateParams`. Result: `Teammate`.
   */
  TeammateUpdate = "TeammateUpdate",
  /**
   * Moves teammates to another account of their own lists, in all their chats or in one, and leaves their own settings and permission modes as they are.
   * Parameters: `TeammateMoveToParams`. Result: a `TeammateMoveResult` for each teammate, in the order asked.
   */
  TeammateMoveTo = "TeammateMoveTo",
  /**
   * Deletes a teammate. Parameters: `TeammateIdParams`. Result: `null`.
   */
  TeammateDelete = "TeammateDelete",
  /**
   * Lists every organization, each with its departments and where each teammate placed in it sits, by their order, the one every
   * database starts with first. Parameters: `null`. Result: `Organization[]`.
   * Each method below that names an organization fails with `NotFound` when it doesn't exist, and a department of another
   * organization is `NotFound` too.
   */
  OrganizationList = "OrganizationList",
  /**
   * Creates an organization with no departments and no placed teammates, last in the list, and publishes `OrganizationChanged`.
   * Parameters: `OrganizationCreateParams`. Result: `Organization`.
   */
  OrganizationCreate = "OrganizationCreate",
  /**
   * Renames an organization and sets its default folder, and publishes `OrganizationChanged`. A teammate's Organization chat
   * with no folder of its own works in the new folder from its next turn. Parameters: `OrganizationUpdateParams`.
   * Result: `Organization`.
   */
  OrganizationUpdate = "OrganizationUpdate",
  /**
   * Moves an organization to another place in the list, renumbering the others, and publishes `OrganizationChanged` for each
   * organization whose place changed. An order past the last places it last. Parameters: `OrganizationMoveParams`.
   * Result: `Organization`; an organization that doesn't exist fails with `NotFound`.
   */
  OrganizationMove = "OrganizationMove",
  /**
   * Deletes an organization with its departments, placements and layout, and publishes `OrganizationRemoved`; its teammates
   * and their chats stay; the last one too, which leaves none. Parameters: `OrganizationIdParams`.
   * Result: `null`.
   */
  OrganizationDelete = "OrganizationDelete",
  /**
   * Creates a department, last among the departments under its parent, and publishes `OrganizationChanged`; a leader given is
   * placed in it first, from wherever it was, and leads it, in the same transaction. Parameters: `DepartmentCreateParams`.
   * Result: `Department`; a parent, leader or node type that doesn't exist fails with `NotFound`, and a leader the department would
   * sit under fails with `InvalidParams`.
   */
  DepartmentCreate = "DepartmentCreate",
  /**
   * Renames a department, changes its node type, or sets or clears its leader, and publishes `OrganizationChanged`.
   * Parameters: `DepartmentUpdateParams`. Result: `Department`; a leader who isn't a member is placed in it first, last among its
   * teammates, a leader the department sits under fails with `InvalidParams`, and a type the organization doesn't have fails with `NotFound`.
   */
  DepartmentUpdate = "DepartmentUpdate",
  /**
   * Moves a department under another parent, or to another place among its siblings, and publishes `OrganizationChanged`.
   * Parameters: `DepartmentMoveParams`. Result: `Department`; a parent that doesn't exist fails with `NotFound`, and a move under
   * itself or anything under it fails with `InvalidParams`.
   */
  DepartmentMove = "DepartmentMove",
  /**
   * Deletes a department, moving its teammates and departments to its parent, and publishes `OrganizationChanged`.
   * Parameters: `DepartmentIdParams`. Result: `null`.
   */
  DepartmentDelete = "DepartmentDelete",
  /**
   * Puts a teammate in a department, or in none, and publishes `OrganizationChanged`; a leader who leaves stops leading.
   * Parameters: `DepartmentMemberSetParams`. Result: `null`.
   */
  DepartmentMemberSet = "DepartmentMemberSet",
  /**
   * Adds a node type to an organization, last among its types, and publishes `OrganizationChanged`.
   * Parameters: `NodeTypeCreateParams`. Result: `NodeType`; a name another of its types has, ignoring case, fails with `Conflict`.
   */
  NodeTypeCreate = "NodeTypeCreate",
  /**
   * Renames a node type or sets or clears its icon or color, and publishes `OrganizationChanged`.
   * Parameters: `NodeTypeUpdateParams`. Result: `NodeType`; a type that doesn't exist fails with `NotFound`, and a name another of
   * its organization's types has, ignoring case, fails with `Conflict`.
   */
  NodeTypeUpdate = "NodeTypeUpdate",
  /**
   * Deletes a node type no department has, and publishes `OrganizationChanged`. Parameters: `NodeTypeIdParams`. Result: `null`;
   * a type that doesn't exist fails with `NotFound`, and one a department has fails with `Conflict`.
   */
  NodeTypeDelete = "NodeTypeDelete",
  /**
   * Places a teammate under the person, a department or another teammate at an order among the teammates there, or takes it
   * out of the organization, and publishes `OrganizationChanged`. A teammate that leaves a department stops leading it; what
   * sits under a teammate that leaves the organization moves to its parent.
   * Parameters: `TeammatePlaceParams`. Result: `null`.
   */
  TeammatePlace = "TeammatePlace",
  /**
   * Reads an Organization view's layout: its collapsed departments and what its cards show.
   * Parameters: `OrganizationIdParams`. Result: the layout's JSON object, or `null` when none is kept.
   */
  OrganizationLayoutRead = "OrganizationLayoutRead",
  /**
   * Keeps the Organization view's layout, replacing the one kept, and publishes `OrganizationLayoutUpdated`. Parameters:
   * `OrganizationLayoutSaveParams`. Result: the layout's JSON object.
   */
  OrganizationLayoutSave = "OrganizationLayoutSave",
  /**
   * Finds a teammate's Organization chat in one organization, or makes it when there is none yet, without sending anything.
   * Parameters: `OrganizationChat`. Result: `Chat`.
   */
  OrganizationChatOpen = "OrganizationChatOpen",
  /**
   * Reads a teammate's place in each organization it is placed in: the organization's id and name, its `manager` (`teammateId`, `name` and the
   * Organization chat's `chatId`, `null` when none exists yet) or `null` under the person, the `units` it is in or leads (`departmentId`,
   * `name`, `leads`), its direct `reports` in the manager's shape, and the `chats` placed under it (`chatId`, `title`).
   * Parameters: `TeammateIdParams`. Result: an array of those objects.
   * @throws ServiceException `NotFound` when the teammate doesn't exist.
   */
  OrganizationPlaceRead = "OrganizationPlaceRead",
  /**
   * Finds or makes the Organization chat of a teammate's direct report, in the given organization or the first one where it reports to the
   * teammate. Parameters: `OrganizationReportParams`. Result: the `organizationId`, the `chatId` and whether the chat was `made`.
   * @throws ServiceException `NotFound` when either teammate doesn't exist; `InvalidParams` when the report isn't the teammate's direct report,
   * naming the direct report to go through when it is deeper under the teammate.
   */
  OrganizationReportChatOpen = "OrganizationReportChatOpen",
  /**
   * Moves the commands a direct report's running reply in a chat waits on to the background, for the teammate whose turn holds the token,
   * without asking the person, as a Stop would. The reply notes who moved them. Parameters: `ReportCommandMoveParams`. Result:
   * `CommandMoveResult`, naming the commands that moved, the ones that had already ended, the ones another move had already taken and the
   * ones the provider couldn't move, the moved ones whose note couldn't be saved, and whether the caller lost the right to move them midway.
   * @throws ServiceException `NotFound` when the token, the report or the chat is unknown; `InvalidParams` when the report isn't the
   * teammate's direct report; `Conflict` when the report runs no reply there or its reply waits on no command that can move.
   */
  ReportCommandMove = "ReportCommandMove",
  /**
   * Adds a teammate to a chat. Parameters: `ChatMemberParams`. Result: `ChatMember`.
   */
  ChatAddMember = "ChatAddMember",
  /**
   * Removes a teammate from a chat. Parameters: `ChatMemberParams`. Result: `null`.
   */
  ChatRemoveMember = "ChatRemoveMember",
  /**
   * Lists chat memberships. Parameters: `ChatIdParams`. Result: an array of `ChatMember`.
   */
  ChatListMembers = "ChatListMembers",
  /**
   * Sets a teammate's permission mode in one chat, or `null` to follow the teammate's own; it applies from the teammate's next reply in the chat.
   * Parameters: `ChatMemberModeParams`. Result: `ChatMember`.
   */
  ChatSetMemberMode = "ChatSetMemberMode",
  /**
   * Sets a teammate's model, effort and speed in one chat, or `null` to follow the teammate's own; it applies from the teammate's next reply in the chat.
   * A value the teammate's provider doesn't offer is refused with `invalidParams`, naming it and what the provider offers. Only a change to the stored choice adds a line,
   * a note whose `source` is `memberSettingsSource`, saying who set what. With a `senderToken`, the teammate whose turn holds it sets them, in
   * that turn's chat only.
   * Parameters: `ChatMemberSettingsParams`. Result: `ChatMember`.
   */
  ChatSetMemberSettings = "ChatSetMemberSettings",
  /**
   * Turns a chat's Plan first on or off for every member; while on, each member's replies start in its provider's plan mode until its own plan is approved.
   * Parameters: `ChatPlanFirstParams`. Result: `Chat`.
   */
  ChatSetPlanFirst = "ChatSetPlanFirst",
  /** Prepares one bounded file for a subsequent message; AttachmentInput in, MessageAttachment out. */
  AttachmentPrepare = "AttachmentPrepare",
  /** Discards a prepared MessageAttachment; refuses committed message assets. */
  AttachmentDiscard = "AttachmentDiscard",
  /**
   * Reads the bytes of one of a chat's attachments, from its messages or its saved draft; AttachmentReadParams in, AttachmentContent out.
   * Refuses with NotFound anything that isn't one of them, or whose file is gone or changed, and with TooLarge a file over maximumAttachmentReadBytes.
   */
  AttachmentRead = "AttachmentRead",
  /**
   * Shares one of a chat's attachments, from its messages or its saved draft, with the asking window's page, so the page loads it by
   * address and no bytes pass as text; AttachmentReadParams in, AttachmentShare out.
   * Refuses with NotFound anything that isn't one of them, or whose file is gone or changed, and Noldova Desktop's refusals of the share as they are.
   */
  AttachmentShare = "AttachmentShare",
  /**
   * Says whether the saved file of one of a chat's message attachments is still there; AttachmentReadParams in, a boolean out.
   * Refuses with NotFound anything that isn't one of the chat's message attachments.
   */
  AttachmentExists = "AttachmentExists",
  /**
   * Reads the bytes of an image file a reply wrote in its chat's project, or that its Markdown draws from one of the chat's extra folders
   * or its scratch folder; WrittenImageReadParams in, AttachmentContent out.
   * Refuses with NotFound a path WrittenImageReader doesn't find in that reply, one whose real path is outside the folder it is in,
   * a file that isn't a PNG, JPEG, GIF or WebP image by its content, or one that is gone or changed, and with TooLarge a file over
   * maximumAttachmentReadBytes.
   */
  WrittenImageRead = "WrittenImageRead",
  /**
   * Shares a PNG, JPEG, GIF or WebP image file a reply wrote in its chat's project with the asking window's page, so the page loads it by
   * address and no bytes pass as text; WrittenImageReadParams in, AttachmentShare out. A project file is shared as a copy of the bytes
   * checked as WrittenImageRead checks them, kept in TeamRun's data folder; an image Core stored there is shared as it is.
   * Refuses as WrittenImageRead does, with NotFound an SVG image, with TooLarge when the copies shared within a share's lifetime leave no room
   * for it, and Noldova Desktop's refusals of the share as they are.
   */
  WrittenImageShare = "WrittenImageShare",
  /**
   * Says which of the given paths a reply links to are folders on this computer; LinkedFolderListParams in, LinkedPaths of the paths that are
   * folders out, in the order given. A path that isn't absolute, names a network share, or holds a control character is never looked at, and
   * one that is gone, can't be read, or is a file is left out. Unless the person clicked the link, a path outside the chat's own folder is never
   * looked at either, and one reached through a symbolic link is left out without following the link.
   */
  LinkedFolderList = "LinkedFolderList",
  /**
   * Reads the head of a file a chat's message links to, for its card; LinkedFileReadParams in, LinkedFile out. Only a regular file inside the
   * chat's own folder or one of the folders added to the chat is read, reached without a symbolic link, and only its first lines, never more
   * than a few kilobytes. A path that isn't absolute, names a network share, holds a control character, lies outside those folders, passes
   * through a symbolic link, is gone or isn't a regular file fails with NotFound.
   */
  LinkedFileRead = "LinkedFileRead",
  /** Saves a chat's unsent draft, replacing the one it holds; DraftSaveParams in, Draft out; `Conflict` when the draft has another revision. */
  DraftSave = "DraftSave",
  /** Reads a chat's unsent draft, its revision and the asking window's last applied write; DraftReadParams in, DraftState out. */
  DraftRead = "DraftRead",
  /** Discards a chat's unsent draft, at a revision or whatever it holds; DraftDiscardParams in, DraftState out; `Conflict` when the draft has another revision. */
  DraftDiscard = "DraftDiscard",
  /** Lists every chat's stored reading position; no parameters, ChatPosition array out. */
  ReadingPositionList = "ReadingPositionList",
  /** Stores and clears chats' reading positions, skipping a chat that no longer exists; ReadingPositionSaveParams in, null out. */
  ReadingPositionSave = "ReadingPositionSave",
  /** Lists the kept output of a chat's earlier Runs, the person's own and never read by teammates; ChatIdParams in, RunOutput array out. */
  RunOutputList = "RunOutputList",
  /** Keeps a Run's output with its block, replacing what that block kept before; RunOutput in, null out. */
  RunOutputSave = "RunOutputSave",
  /** Reads where TeamRun keeps its data on this computer; no parameters, DataFolder out. */
  DataFolderRead = "DataFolderRead",
  /** Reads whether the person has finished or skipped the first launch; no parameters, FirstLaunch out. */
  FirstLaunchRead = "FirstLaunchRead",
  /** Records that the person finished or skipped the first launch, keeping the first time; no parameters, FirstLaunch out. */
  FirstLaunchFinish = "FirstLaunchFinish",
  /**
   * Pages provider action summaries using MessagePageParams; returns ReplyPage.
   */
  MessageActivityPage = "MessageActivityPage",
  /**
   * Pages file change summaries using MessagePageParams; returns ReplyPage.
   */
  MessageChangesPage = "MessageChangesPage",
  /**
   * Pages the replies with a plan using MessagePageParams; returns ReplyPage.
   */
  MessagePlanPage = "MessagePlanPage",
  /**
   * Pages the replies with a sub-agent of their own using MessagePageParams; returns ReplyPage.
   */
  MessageSubAgentsPage = "MessageSubAgentsPage",
  /**
   * Reads one ReplySummary using MessageIdParams, or null after deletion.
   */
  MessageSummary = "MessageSummary",
  /**
   * Reads one message with its non-text details using MessageIdParams, or null after deletion.
   */
  MessageDetails = "MessageDetails",
  /**
   * Reads one message with only the non-text details after a sequence, and the held ones that changed, using
   * MessageDetailsAfterParams; null after deletion.
   */
  MessageDetailsAfter = "MessageDetailsAfter",
  /**
   * Reads one message with its latest details, of every kind, before a sequence or from the last, using MessageDetailsPageParams, or
   * null after deletion; a reply over 1 MB keeps its latest details and sets `hasEarlierDetails`, so a reader asks again before
   * the first sequence it got.
   */
  MessageDetailsPage = "MessageDetailsPage",
  /**
   * Reads at most 1 MB of one clipped value of a message's detail, from an offset, using MessageContentReadParams; the payload is a
   * ContentRange.
   */
  MessageContentRead = "MessageContentRead",
  /**
   * Reads the next entries of an array or object cut from a message's detail, from an entry offset, using MessageContentReadParams
   * with `offset` counting entries; the payload is a CutRange.
   */
  MessageCutRead = "MessageCutRead",

  /**
   * Lists all currently open provider replies; the payload is null.
   */
  MessageListOpen = "MessageListOpen",
  /**
   * Lists the currently pending approvals in the order they were stored, with `ApprovalPendingParams` or null to list from the first; a reply over 1 MB keeps
   * them from the first, at least one, so a reader asks again after the last approval it got until a reply brings no new one.
   */
  ApprovalListPending = "ApprovalListPending",
  /**
   * Reads on in strings of an approval that its `clips` name, with `ApprovalContentReadParams`; answers a list with a `ContentRange` for each path in turn,
   * as many as fit in `Resources.contentRangeLength` characters together, so a reader asks again from where the last one stopped.
   */
  ApprovalContentRead = "ApprovalContentRead",
  /**
   * Lists the registered kinds. Parameters: `ProviderKindListParams`, or `null`. Result: an array of `ProviderKind`. Without `refresh` it answers at
   * once with the descriptors the runtime has and rebuilds them in the background, publishing `ProviderKindsChanged` once one changes;
   * with it, it answers once each has been rebuilt.
   */
  ProviderKindList = "ProviderKindList",
  /**
   * Lists the models a provider reports, optionally through a given provider. Parameters:
   * `ProviderListModelsParams`. Result: an array of model names.
   */
  ProviderListModels = "ProviderListModels",
  ProviderModelCatalog = "ProviderModelCatalog",
  /**
   * Lists the providers TeamRun installs, each with where its installation stands. Parameters: none, `null` on the wire. Result: an array of
   * `ProviderKindInstallation`.
   */
  ProviderKindInstallationList = "ProviderKindInstallationList",
  /**
   * Reads each provider's versions now, the latest ones off the network included, as the person asked for it, whatever the app's Check for updates
   * setting says. Parameters: none, `null` on the wire. Result: an array of `ProviderKindInstallation`, once the reads end.
   */
  ProviderKindInstallationCheck = "ProviderKindInstallationCheck",
  /**
   * Finds each provider's command-line tool afresh, by where its provider installs it and the tool's own version command. Parameters: none,
   * `null` on the wire. Result: an array of `ProviderTool`, one per kind that has a command-line tool.
   */
  ProviderToolList = "ProviderToolList",
  /**
   * Installs a provider, or joins the install already running for it. Parameters: `ProviderKindParams`. Result: the `ProviderKindInstallation` once
   * it ends: `Installed`, or `NotInstalled` when it was cancelled. A failed install fails the request with its reason, which the next
   * `ProviderKindInstallation` also carries.
   */
  ProviderKindInstall = "ProviderKindInstall",
  /**
   * Stops the provider's running install, if any, for every window that joined it; nothing of it stays. Parameters: `ProviderKindParams`.
   * Result: none, `null` on the wire.
   */
  ProviderKindInstallCancel = "ProviderKindInstallCancel",
  /**
   * Lists the providers. Parameters: none, `null` on the wire. Result:
   * an array of `Provider`.
   */
  ProviderList = "ProviderList",
  /**
   * Creates a provider for a profile directory the provider tooling will own. Parameters:
   * `ProviderCreateParams`. Result: `Provider`.
   */
  ProviderCreate = "ProviderCreate",
  /**
   * Changes a provider's label and profile directory and keeps its id and provider; a
   * new profile directory clears the last sign-in check. Parameters:
   * `ProviderUpdateParams`. Result: `Provider`.
   */
  ProviderUpdate = "ProviderUpdate",
  /**
   * Enables or disables a provider and keeps everything else about it. A disabled provider's
   * sign-in isn't checked, its usage isn't read, and a send to one of its teammates is refused.
   * Parameters: `ProviderEnabledParams`. Result: `Provider`.
   */
  ProviderSetEnabled = "ProviderSetEnabled",
  /** Lists the orders of accounts the person set, at most one for a kind of provider. Parameters: none. Result: `AccountOrder[]`. */
  AccountOrderList = "AccountOrderList",
  /** Saves a kind's order of accounts and keeps the account in use. Parameters: `AccountOrder`. Result: `AccountOrder`. */
  AccountOrderSet = "AccountOrderSet",
  /** Puts every teammate that follows the order on one of its accounts. Parameters: `ProviderIdParams`. Result: `AccountOrder`. */
  AccountOrderUse = "AccountOrderUse",
  /**
   * Runs the adapter's sign-in check and records what it observed. Parameters:
   * `ProviderIdParams`. Result: `Provider`.
   */
  ProviderCheck = "ProviderCheck",
  /**
   * Starts the provider's own sign-in for the provider's profile directory, waits up to five
   * minutes for it to finish, then runs the sign-in check and records what it observed. Only a
   * provider whose descriptor has `supportsSignIn`; one sign-in per provider at a time.
   * Parameters: `ProviderIdParams`. Result: `Provider`, unchanged when the sign-in
   * was cancelled.
   */
  ProviderSignIn = "ProviderSignIn",

  /** Reads the command a provider's agent signs in with in a terminal, `null` when it has none. */
  ProviderSignInCommand = "ProviderSignInCommand",

  /** Lists the ACP registry's agents for this computer and the local ACP commands. */
  AcpAgentList = "AcpAgentList",

  /** Reads a registry agent's icon as a data address, `null` when it has none or it can't be read. */
  AcpAgentIcon = "AcpAgentIcon",

  /** Adds a registry agent as a kind. */
  AcpAgentAdd = "AcpAgentAdd",

  /** Adds a local ACP command as a kind. */
  AcpLocalCommandAdd = "AcpLocalCommandAdd",

  /** Removes an added ACP agent or a local ACP command. */
  AcpAgentRemove = "AcpAgentRemove",
  /**
   * Cancels the provider's running sign-in, if any. Parameters: `ProviderIdParams`. Result:
   * none, `null` on the wire.
   */
  ProviderSignInCancel = "ProviderSignInCancel",
  /**
   * Lists the providers whose sign-in runs now, whichever window started it. Parameters: none,
   * `null` on the wire. Result: `ProviderSignIns`.
   */
  ProviderSignInList = "ProviderSignInList",
  /**
   * Signs the provider's profile out of the provider, then runs the sign-in check and records what it observed. Only a provider
   * whose descriptor has `supportsSignOut`, and not while its sign-in runs. Parameters: `ProviderIdParams`. Result: `Provider`.
   */
  ProviderSignOut = "ProviderSignOut",
  /**
   * Lists a provider's own MCP servers by name and state, without `teamrun` and without connecting to any of them; `servers` is
   * `null` for a kind that offers no list. Parameters: `ProviderIdParams`. Result: `ProviderMcpServerList`.
   */
  ProviderOwnMcpServerList = "ProviderOwnMcpServerList",
  /**
   * Looks for profile folders on this computer that no provider uses yet, and asks each kind's own tooling whether each is signed in.
   * A call for the same kinds while one runs gets that one's result. Parameters: `ProviderProfileDiscoverParams`. Result:
   * `ProviderProfileDiscovery`.
   */
  ProviderProfileDiscover = "ProviderProfileDiscover",
  /**
   * Tells what deleting a provider does to each teammate that uses it, and changes nothing. Parameters: `ProviderIdParams`. Result: a
   * `ProviderRemovalEffect` for each teammate, by name, that isn't temporary and has it as its own, works on it, uses it in a chat or has it in its
   * Sustain list.
   */
  ProviderRemovalPreview = "ProviderRemovalPreview",
  /**
   * Forgets a provider and sends the teammates on it on, as `ProviderRemovalPreview` tells; the profile directory is left in place. Parameters:
   * `ProviderIdParams`. Result: none, `null` on the wire.
   */
  ProviderDelete = "ProviderDelete",
  /**
   * Lists the projects, oldest first, each with whether its folder is missing, unreachable or no
   * longer a folder. Checks every folder at once, waits a short bound for the checks, and answers
   * with each folder's last known state; a check that ends later still publishes its change.
   * Parameters: none, `null` on the wire. Result: an array of `ProjectListing`.
   */
  ProjectList = "ProjectList",
  /**
   * Opens a folder as a project, creating the project on first open. Parameters:
   * `ProjectOpenParams`. Result: `Project`.
   */
  ProjectOpen = "ProjectOpen",
  /**
   * Forgets a project and its chats; the folder is left untouched. Parameters:
   * `ProjectIdParams`. Result: none, `null` on the wire.
   */
  ProjectForget = "ProjectForget",
  /**
   * Counts a project's checkpoints, for the confirmation of its forget, which deletes them. Parameters: `ProjectIdParams`.
   * Result: the number, or `null` when the checkpoints module isn't there or didn't answer.
   */
  ProjectCheckpointCount = "ProjectCheckpointCount",
  /**
   * Reads the Projects view's layout: its pins, its order of projects and chats, and its collapsed projects.
   * Parameters: none. Result: the layout's JSON object, or `null` when none is kept.
   */
  ProjectsLayoutRead = "ProjectsLayoutRead",
  /**
   * Keeps the Projects view's layout, replacing the one kept, and tells every window. Parameters:
   * `ProjectsLayoutSaveParams`. Result: the layout's JSON object.
   */
  ProjectsLayoutSave = "ProjectsLayoutSave",
  /**
   * Lists a project's chats, or the chats without a project. Parameters: `ChatListParams`. Result:
   * an array of `Chat`.
   */
  ChatList = "ChatList",
  /**
   * Lists a project's chats, or the chats without a project, one part after another, the chats changed last first.
   * Parameters: `ChatListPartParams`. Result: `ChatListPart`.
   */
  ChatListPart = "ChatListPart",
  /**
   * Lists a project's empty chats, or the empty ones without a project: no message, and no draft text, attachment or missing
   * file. Parameters: `ChatListParams`. Result: an array of `Chat`.
   */
  ChatListEmpty = "ChatListEmpty",
  /**
   * Lists the archived chats of every project and those without one, the one archived last first, in parts. Parameters: `ChatListArchivedParams`.
   * Result: `ChatListPart`, whose `next` holds the time the last chat was archived as `updatedAt`.
   */
  ChatListArchived = "ChatListArchived",
  /**
   * Archives a chat: `ChatListPart` and `ChatListEmpty` leave it out, and nothing of it is deleted. A message to it or a question in it takes it
   * back. The chat of a teammate that is in an organization is refused, and so is one `ChatWorkRead` finds work in, as `Conflict`, unless the
   * parameters say `anyway`; its work then goes on. Parameters: `ChatArchiveParams`. Result: `Chat`.
   */
  ChatArchive = "ChatArchive",
  /**
   * Takes a chat back from the archive; one that isn't archived stays as it is. Parameters: `ChatIdParams`. Result: `Chat`.
   */
  ChatUnarchive = "ChatUnarchive",
  /**
   * Reads what still goes on in a chat: who replies or waits for an answer, its running background tasks, and its next reminder.
   * Parameters: `ChatIdParams`. Result: `ChatWork`.
   */
  ChatWorkRead = "ChatWorkRead",
  /**
   * Notes that the person looks at an archived chat, so that it no longer has news. Parameters: `ChatIdParams`. Result: `Chat`.
   */
  ChatArchiveSeen = "ChatArchiveSeen",
  /**
   * Reads one chat, archived or not. Parameters: `ChatIdParams`. Result: `Chat`; one that doesn't exist, such as a deleted one, is `NotFound`.
   */
  ChatRead = "ChatRead",
  /**
   * Creates a chat in a project. With a place, the chat sits under that unit or teammate: a unit's chat starts with its lead and
   * direct members and its lead as the responder, and a teammate's chat with that teammate as the responder. Parameters: `ChatCreateParams`.
   * Result: `Chat`.
   * @throws ServiceException `NotFound` when the place's organization or unit doesn't exist, or its teammate isn't placed there.
   */
  ChatCreate = "ChatCreate",
  /**
   * Renames a chat. Parameters: `ChatRenameParams`. Result: `Chat`.
   */
  ChatRename = "ChatRename",
  /**
   * Marks a chat as just used, so it lists first among the newest. Parameters: `ChatIdParams`. Result:
   * `Chat`.
   */
  ChatTouch = "ChatTouch",
  /**
   * Sets or clears the teammate who answers in a chat when a message addresses no one, keeping the chat's update time. With `start`, it sets the responder
   * only when the chat holds none and otherwise changes nothing. Parameters: `ChatResponderParams`. Result: `Chat`, as stored
   * after the request.
   */
  ChatResponderSet = "ChatResponderSet",
  /**
   * Gives a chat from before teammates to the teammate who goes on in it, as the window does when the chat is opened: the member the person
   * mentioned last there, or else the teammate the person used last. Every other chat, and one with no teammate to give it to, stays as it is.
   * Parameters: `ChatIdParams`. Result: the `Chat`.
   */
  ChatGoOn = "ChatGoOn",
  /**
   * Lists the teammates in the order the person used them. Parameters: none. Result: `UsedTeammatesPayload`.
   */
  UsedTeammateList = "UsedTeammateList",
  /**
   * Moves a chat into a project. A chat without a project first has its own folder's files copied into the project,
   * refused whole when the project already holds a file of one of their names, and its folder is then deleted. Refused while a reply
   * runs in the chat, and with `Conflict` naming what runs while a background command, a helper or a teammate's background work of the
   * chat still runs. With `expectedFiles`, refused with `Conflict` when the chat's own folder no longer holds that many files.
   * Parameters: `ChatMoveParams`. Result: the `Chat`.
   */
  ChatMove = "ChatMove",
  /**
   * Places a chat under a unit or a teammate of an organization, or with no place takes it back to Chats. Parameters: `ChatPlaceParams`.
   * Result: the `Chat`.
   * @throws ServiceException `NotFound` when the chat, the place's organization or unit doesn't exist, or its teammate isn't placed there.
   */
  ChatPlace = "ChatPlace",
  /**
   * Resets a teammate's session in a chat: its next turn starts a new provider session
   * that carries nothing from before, neither the chat's messages nor a summary, and a divider posted in the chat, whose note's `source` is
   * `sessionResetSource`, says whose session was reset and which teammate reset it, or none for the person. A turn that
   * runs while the reset lands, or was asked for before it, ends as it would, and its session is dropped. With a `senderToken`, the teammate
   * whose turn holds it resets, in that turn's chat only.
   * Parameters: `ChatSessionResetParams`. Result: the divider's `Message`.
   * @throws ServiceException `NotFound` when the chat or the teammate doesn't exist; `InvalidParams` when the teammate isn't in the chat;
   * `Unauthorized` when the sender's turn has ended; `InvalidParams` when the sender's turn runs in another chat.
   */
  ChatSessionReset = "ChatSessionReset",
  /**
   * Deletes a chat with its messages and approvals, and a chat without a project also with its own folder and that
   * folder's checkpoints. With `expectedFiles`, refused with `Conflict` when that folder no longer holds that many files.
   * Parameters: `ChatDeleteParams`. Result: none, `null` on the wire.
   */
  ChatDelete = "ChatDelete",
  /**
   * Counts the files in a chat's own folder, without its `.git`; 0 for a chat in a project. Parameters:
   * `ChatIdParams`. Result: the count, a number.
   */
  ChatFolderCount = "ChatFolderCount",
  /**
   * Attaches an existing folder to a chat without a project, or replaces the one attached: its teammates work in it, in place, from the
   * next turn, and nothing is copied; the chat's own folder stays for a detach. Refused with `Conflict` while a reply runs in the chat or
   * its background commands, helpers or a teammate's background work still run, naming them, or for a chat in a project, `NotFound` for an unknown chat, and `InvalidParameters` when the folder isn't an absolute path to a folder
   * TeamRun can read. Parameters: `ChatFolderAttachParams`. Result: the `Chat`.
   */
  ChatFolderAttach = "ChatFolderAttach",
  /**
   * Detaches a chat's attached folder, leaving its files as they are, so that its teammates work in the chat's own folder again from
   * the next turn. Refused with `Conflict` when another folder is attached than the one the parameters name, or while a reply runs in the
   * chat or its background commands, helpers or a teammate's background work still run, naming them, `NotFound` for an unknown chat.
   * Parameters: `ChatFolderAttachParams`, whose folder is the attached one. Result: the `Chat`.
   */
  ChatFolderDetach = "ChatFolderDetach",
  /**
   * Adds an existing folder to a chat's extra folders, which its teammates can read and edit beside its main folder from the next turn;
   * the main folder stays the starting folder. A folder already among them leaves the chat as it is. Refused with `NotFound` for an
   * unknown chat, and `InvalidParameters` when the folder isn't an absolute path to a folder TeamRun can read.
   * Parameters: `ChatFolderAttachParams`. Result: the `Chat`.
   */
  ChatFolderAdd = "ChatFolderAdd",
  /**
   * Removes a folder from a chat's extra folders, leaving its files as they are; a folder not among them leaves the chat as it is.
   * Refused with `NotFound` for an unknown chat. Parameters: `ChatFolderAttachParams`. Result: the `Chat`.
   */
  ChatFolderRemove = "ChatFolderRemove",
  /**
   * Checks a chat's extra folders, so the window can show the missing ones. Refused with `NotFound` for an unknown chat.
   * Parameters: `ChatIdParams`. Result: `ChatMissingFolders`.
   */
  ChatFolderCheck = "ChatFolderCheck",
  /**
   * Lists the attached folders of the chats without a project, each with whether it is missing or unreachable, so a window shows the
   * chats whose folder is gone. It checks every folder at once, waits up to the listing's wait, and answers with each folder's last
   * known state. Parameters: none. Result: an array of `AttachedFolderState`.
   */
  AttachedFolderList = "AttachedFolderList",
  /**
   * Removes a message and everything after it, marks the chat so that its next reply starts a fresh provider
   * session fed with the kept transcript, and optionally restores the project's files to the snapshot taken before the
   * removed reply started (with or without Git). Parameters: `ChatRewindParams`. Result:
   * `ChatRewindResult`. Fails with `Conflict` while a reply is open, `NotFound` for an unknown chat
   * or message, and `Internal` when the messages can't be removed; after files were restored, that refusal says so, with the error's message.
   */
  ChatRewind = "ChatRewind",
  /**
   * Answers what a `ChatRewind` with the same parameters would restore, without restoring or removing anything:
   * why it would put back the whole folder rather than only the files the removed replies changed, or `null` when it would restore
   * only those files, none, or refuse. Parameters: `ChatRewindParams`. Result: `ChatRewindScope`. Fails with `NotFound` for an
   * unknown chat or message.
   */
  ChatRewindScope = "ChatRewindScope",
  /**
   * Lists the chats whose scratch folder holds something, each with the size it had when it was last counted and when the chat
   * was last used. Parameters: none.
   * Result: an array of `ChatScratchSize`.
   */
  ChatScratchList = "ChatScratchList",
  /**
   * Reads what is at the top of a chat's scratch folder, without counting its folders. Parameters: `ChatIdParams`.
   * Result: `ChatScratch`. Fails with `NotFound` for an unknown chat.
   */
  ChatScratchRead = "ChatScratchRead",
  /**
   * Counts the bytes of a chat's scratch folder, or of one item at its top, link by link without following any and without going into
   * another disk. It counts one folder at a time, and stops when the caller does. Parameters: `ChatScratchMeasureParams`.
   * Result: the number of bytes, 0 for an item that isn't there. Fails with `NotFound` for an unknown chat.
   */
  ChatScratchMeasure = "ChatScratchMeasure",
  /**
   * Moves items at the top of a chat's scratch folder to the system's trash, one at a time. A reply that starts meanwhile waits until it
   * ends. Only the app's window may ask. Parameters: `ChatScratchCleanParams`. Result: `ChatScratchCleanResult`. Fails with `NotFound` for
   * an unknown chat, `InvalidParams` for a name that is a path, `Conflict` while a reply, or work a reply left running, may use the folder or
   * another cleaning runs, and `Unavailable` where the app has no trash.
   */
  ChatScratchClean = "ChatScratchClean",
  /**
   * Reads the cleanup rules for scratch folders. Parameters: none. Result: `ScratchRules`, which clean nothing until the person chooses one.
   */
  ScratchRulesRead = "ScratchRulesRead",
  /**
   * Saves the cleanup rules for scratch folders. Only the app's window may ask. Parameters: `ScratchRules`. Result: the saved `ScratchRules`.
   * Fails with `InvalidParams` for a number below 1.
   */
  ScratchRulesSave = "ScratchRulesSave",
  /**
   * Lists the chats whose scratch folder the saved rules would clean now, the one used longest ago first, each with its size. It counts the
   * folders, moves nothing, and leaves out a chat whose reply runs. Parameters: none. Result: an array of `ChatScratchSize`.
   */
  ScratchRulesPlan = "ScratchRulesPlan",
  /**
   * Moves everything in the scratch folders of the given chats to the system's trash, of those the saved rules still choose. A chat that was
   * used since the plan that listed it, or whose folder is in use, is left as it is. Only the app's window may ask. Parameters: `ScratchRulesRunParams`.
   * Result: `ScratchRulesResult`. Fails with `Unavailable` where the app has no trash.
   */
  ScratchRulesRun = "ScratchRulesRun",
  /**
   * Reads the files of one kind in TeamRun's data folder that belong to no chat, each item counted. It counts only when asked, stops when the
   * caller does, and leaves out what it can't tell: an item written since TeamRun started, one TeamRun already removes by itself, a folder a
   * chat or a project works in, and all sent files while a message's attachments can't be read. Parameters: `UnusedFilesParams`. Result: `UnusedFiles`.
   */
  UnusedFilesRead = "UnusedFilesRead",
  /**
   * Moves items that belong to no chat to the system's trash, one at a time, each checked again right before it moves. An item that a chat uses by
   * then, or that is gone, is left out of the result. Only the app's window may ask. Parameters: `UnusedFilesCleanParams`.
   * Result: `ChatScratchCleanResult`. Fails with `Unavailable` where the app has no trash.
   */
  UnusedFilesClean = "UnusedFilesClean",
  /**
   * Lists the checkpoints that belong to no project, chat or folder TeamRun knows, the largest first. Parameters: none.
   * Result: an array of `UnusedCheckpoints`.
   */
  UnusedCheckpointsList = "UnusedCheckpointsList",
  /**
   * Deletes the checkpoints of one folder for good, checked again right before it that nothing TeamRun knows uses them. Nothing in the folder
   * itself is read or changed, unless the parameters give up a restore that stopped partway there: its files that were moved aside then go into a
   * folder of their own first. Only the app's window may ask. Parameters: `UnusedCheckpointsDeleteParams`. Result: `UnusedCheckpointsDeleteResult`.
   */
  UnusedCheckpointsDelete = "UnusedCheckpointsDelete",
  /**
   * Finishes a restore that stopped partway in the folder of checkpoints that nothing TeamRun knows uses, or undoes it when it can't be finished.
   * The checkpoints stay. No reply, rewind or move starts in the folder meanwhile. Only the app's window may ask.
   * Parameters: `UnusedCheckpointsFinishParams`. Result: `UnusedCheckpointsFinishResult`. Fails with `Conflict` while a reply runs in the folder.
   */
  UnusedCheckpointsFinish = "UnusedCheckpointsFinish",
  /**
   * Finds chats whose title or message texts contain a text, case-insensitively for ASCII, one hit per
   * chat (the title when it matches, else the latest matching message with a snippet), the latest first.
   * Parameters: `ChatSearchParams`. Result: `ChatSearchResult`.
   */
  ChatSearch = "ChatSearch",
  /**
   * Finds chats for the window's search: with a blank query the latest updated, else those whose title contains it,
   * case-insensitively for ASCII, the latest updated first, each with its teammates' names, and how many there are in all.
   * Parameters: `ChatFindParams`. Result: `ChatFindResult`.
   */
  ChatFind = "ChatFind",
  /**
   * Lists the folders of the files a chat's replies changed, each once, in the order the replies changed them, with a relative
   * path resolved against the chat's folder. A file in the chat's scratch folder isn't listed. With a `messageId`, lists only
   * that reply's folders. Chats whose folders aren't known yet take turns, one the window shows (`isShown`) ahead of the others. Parameters:
   * `ChatWrittenFoldersParams`. Result: `ChatWrittenFolders`. A chat with no message, or a reply that isn't the chat's, lists none.
   */
  ChatWrittenFolders = "ChatWrittenFolders",
  /**
   * Lists the pull requests teammates opened through the GitHub module's `git_github_pr_create` tool, for every chat, the newest
   * first. Parameters: none. Result: `CreatedPullRequestList`.
   */
  CreatedPullRequestList = "CreatedPullRequestList",
  /**
   * Lists the repositories teammates pushed branches to or have pull requests in, the latest first. Parameters: none. Result:
   * `PushedRepositoryList`.
   */
  PushedRepositoryList = "PushedRepositoryList",
  /**
   * Takes open pull requests of a repository, as its host listed them, and keeps each for the teammates and chats that pushed its branch,
   * once, so two windows may send the same ones. Publishes `PullRequestCreated` for each one new to a chat. Parameters:
   * `PullRequestsMatchParams`. Result: `PullRequestsMatch`.
   */
  PullRequestsMatch = "PullRequestsMatch",
  /**
   * Lists a teammate's recorded pull requests, the newest first, with the repositories it pushed to and what isn't known yet. Parameters:
   * `TeammateIdParams`. Result: `TeammatePullRequestList`.
   */
  TeammatePullRequestList = "TeammatePullRequestList",
  /**
   * Keeps which issues the text of a teammate's pull request names, for `TeammateIssueList`. Payload: `PullRequestTextParams`. Result: none.
   */
  PullRequestTextSave = "PullRequestTextSave",
  /**
   * Lists the issues teammates have. Payload: none. Result: `TeammateIssueList`.
   */
  TeammateIssueList = "TeammateIssueList",
  /**
   * Leaves numbers the host has as closed issues or as pull requests out of `TeammateIssueList`, until a message, a push or a pull request names one again.
   * Payload: `TeammateIssueList`, with each issue as it was listed when the host was asked. Result: none.
   */
  IssuesSettle = "IssuesSettle",
  /**
   * Gives an issue to a teammate, whoever has it now, or takes it from the teammate that has it. It counts from then on, before any work on the issue.
   * With `seenTeammateId`, it fails with `ErrorCode.Conflict` and changes nothing when by then the issue is with a teammate
   * that is neither that one nor `teammateId`.
   * Payload: `TeammateIssueGiveParams`. Result: none.
   */
  TeammateIssueGive = "TeammateIssueGive",
  /**
   * Finds messages whose text contains a text as it was typed, with any spaces around it, case-insensitively, through the message
   * text index, the newest first, each with a snippet around the match, and how many there are in all. Parameters: `ChatSearchParams`. Result: `MessageSearchResult`.
   */
  MessageSearch = "MessageSearch",
  /**
   * Lists a chat's messages with their details, optionally after a sequence. Parameters:
   * `MessageListParams`. Result: an array of `Message`.
   */
  MessageList = "MessageList",
  MessagePage = "MessagePage",
  /**
   * Reads when each of a chat's messages before a sequence was written and how long its text is, with no text, using
   * MessageShapeListParams; returns MessageShapes.
   */
  MessageShapeList = "MessageShapeList",
  TeammateAsk = "TeammateAsk",
  /**
   * Stores the user's message and queues its replies. While a reply is pending or running, the message waits as one added with
   * `MessageDelivery.Queue` does, but a teammate's fails with `Conflict`. Parameters: `MessageSendParams`. Result: `MessageSendOutcome`.
   */
  MessageSend = "MessageSend",
  /**
   * Cancels one reply: a working reply stops and the next waiting one starts; a waiting reply leaves
   * the queue. Parameters: `MessageIdParams`. Result: `Message`.
   */
  MessageCancel = "MessageCancel",
  /**
   * Gives a waiting message from another chat to the running reply of its teammate, as an urgent message goes in; nothing is stopped. Until the reply
   * takes it, the message is marked with `Resources.steeredField`. Parameters: `MessageIdParams`, the waiting reply. Result: the `Message` it answers.
   * @throws ServiceException `NotFound` when the reply doesn't exist; `Conflict` when it no longer waits or its message can't go in.
   */
  MessageSteer = "MessageSteer",
  /**
   * Approves the plan a plan-first reply ended with: marks it approved, records that its member's plan is approved, and sends "Go ahead with the
   * plan." to the same responder in its usual mode. Parameters: `MessageIdParams`. Result: `MessageSendOutcome`, that send.
   */
  MessageApprovePlan = "MessageApprovePlan",
  /**
   * Moves a command a running reply waits on to the background, through its provider: the reply carries on, the command shows among the
   * background tasks, and its end wakes the teammate. Parameters: `CommandMoveParams`, the reply and the sequence of the command's detail.
   * Result: the reply's `Message`.
   * @throws ServiceException `NotFound` when the reply doesn't exist; `Conflict` when it isn't running or its command can't move now;
   * `ProviderError` when the provider refused the move.
   */
  MessageCommandMove = "MessageCommandMove",
  /**
   * Cancels every open reply of a chat's send, the working one and those waiting their
   * turn, and takes back the person's messages still being saved; with `unsentOnly`, only
   * those messages. Parameters: `ChatCancelParams`. Result: an array of `ChatStoppedReply`, the replies it stopped
   * and the ended ones whose helpers it stopped.
   */
  ChatCancel = "ChatCancel",
  /**
   * Stops the named replies that have started and not ended when the runtime takes the request, also one that is still prepared or waits for
   * an answer. One that has ended or waits for its turn is left as it is, and one that is already stopping isn't cancelled a second time.
   * Parameters: `MessageIdsParams`. Result: an array of `Message`, the replies it stopped or found stopping, once each has ended; empty when
   * none ran.
   */
  RunningRepliesStop = "RunningRepliesStop",
  /**
   * Lists a chat's pending approvals and its `Question` approvals of any status, so an
   * answered question stays in the reply. Parameters: `ApprovalListParams`, whose `afterId` reads on after the last id a reader got,
   * since a reply over 1 MB keeps them from the first, at least one; a reader asks again until a reply brings no new one. Result: an
   * array of `Approval`.
   */
  ApprovalList = "ApprovalList",
  /**
   * Decides a pending approval by choosing one of its options. Parameters: `ApprovalDecideParams`.
   * Result: `Approval`.
   */
  ApprovalDecide = "ApprovalDecide",
  /**
   * Lists every provider's plan use as its provider last reported it, from turns or reads. Parameters: none. Result: an array of `PlanUsage`.
   */
  PlanUsageList = "PlanUsageList",
  /**
   * Asks the provider for its plan use now, keeps it, and publishes it. Parameters: `PlanUsageParams`. Result: `PlanUsage`, or `null`
   * when the provider reports no plan use.
   */
  PlanUsageRead = "PlanUsageRead",
  /**
   * Uses one of the extra usage resets of a provider's account, which can't be taken back, then reads and publishes its plan use. Only the
   * person's window asks for it: no command line command and no teammate's tool does. Parameters: `UsageResetParams`. Result: a `UsageResetAnswer`.
   */
  UsageResetUse = "UsageResetUse",
  /**
   * Lists, for each teammate in each chat, the usage of its latest reply that reports any, while that reply is in the teammate's current
   * session there. Parameters: none. Result: an array of `TeammateUsage`, one per teammate and chat, leaving out the pairs whose replies
   * report none or whose latest such reply is from a session since reset, such as by a provider change.
   */
  TeammateUsageList = "TeammateUsageList",
  /**
   * Lists each teammate's latest completed reply that has text, in any chat. Parameters: none. Result: an array of `TeammateLastReply`,
   * one per teammate that has one.
   */
  TeammateLastReplyList = "TeammateLastReplyList",
  /**
   * Lists a page of a chat's background tasks: every running one on the first page, then its
   * finished commands, newest first and at most `limit` a page, each with its output left out and
   * its command cut to `Resources.maximumListedCommand` characters. A finished sub-agent is not listed.
   * Parameters: `BackgroundTaskListParams`. Result: `BackgroundTaskPage`.
   */
  BackgroundTaskList = "BackgroundTaskList",
  /**
   * Reads one background task of a chat already listed, with its output.
   * Parameters: `BackgroundTaskIdParams`. Result: `BackgroundTask`.
   */
  BackgroundTaskRead = "BackgroundTaskRead",
  /**
   * Stops a running background task through the provider or the process that owns it, and waits
   * for its end. Parameters: `BackgroundTaskIdParams`. Result: `BackgroundTask`.
   */
  BackgroundTaskStop = "BackgroundTaskStop",
  /**
   * Forgets a chat's background tasks that had ended by a time, keeping its running ones and those
   * that ended later, and publishes `BackgroundTasksCleared`. Parameters: `BackgroundTaskClearParams`.
   * Result: `BackgroundTasksClearedPayload`.
   */
  BackgroundTaskClearFinished = "BackgroundTaskClearFinished",
  /**
   * Lists the reminders that wait in a chat, the one that is due first on top, without those the person cancelled.
   * Parameters: `ChatIdParams`. Result: `ChatRemindersPayload`.
   */
  ReminderList = "ReminderList",
  /**
   * Cancels a waiting reminder for the person, so that it never starts a reply; one that is gone already changes nothing.
   * Publishes `RemindersChanged`. Parameters: `ReminderCancelParams`. Result: `ChatRemindersPayload`, with those that still wait.
   */
  ReminderCancel = "ReminderCancel",
  /** Lists the checks of a chat's replies. Parameters: `ChatIdParams`. Result: `WorkChecksPayload`. */
  WorkCheckList = "WorkCheckList",
  /**
   * Reads who can check a reply's work and what would build and test it, or why no check can start. Parameters: `MessageIdParams`.
   * Result: `WorkCheckOptions`.
   */
  WorkCheckRead = "WorkCheckRead",
  /**
   * Starts a check of a reply's work and publishes `WorkChecksChanged` at every step. Parameters: `WorkCheckStartParams`. Result: `WorkCheck`;
   * `Conflict` while one runs, for a change that is checked already, for changed commands, and where `WorkCheckRead` tells a refusal, and
   * `Unavailable` for a teammate that can't check.
   */
  WorkCheckStart = "WorkCheckStart",
  /** Stops a running check with everything it started, and answers once it has ended. Parameters: `MessageIdParams`. Result: `null`. */
  WorkCheckStop = "WorkCheckStop",
  /** Notes that the person accepts checked work; commits nothing. Parameters: `MessageIdParams`. Result: `null`; `Conflict` while it runs. */
  WorkCheckAccept = "WorkCheckAccept",
  /**
   * Sends checked work back to its author, with the person's words and what the check left open, and ends the check. Parameters:
   * `WorkCheckSendBackParams`. Result: `null`; `Conflict` while it runs or is on its way back already.
   */
  WorkCheckSendBack = "WorkCheckSendBack",
  /** Reads the list of private folders. Parameters: `null`. Result: `PrivateFoldersPayload`. */
  PrivateFolderList = "PrivateFolderList",
  /**
   * Puts new folders on the list of private folders. Parameters: `PrivateFoldersParams`. Result: `null`; a whole drive is `InvalidParams`.
   */
  PrivateFolderAdd = "PrivateFolderAdd",
  /**
   * Puts a folder back on the list that left it without a click. Parameters: `PrivateFolder`, as `PrivateFolderList` or `WorkCheckRead` gave it.
   * Result: `null`; `Conflict` when the entries to ask about, or the place they lead to, changed meanwhile.
   */
  PrivateFolderKeep = "PrivateFolderKeep",
  /**
   * Takes one folder off the list of private folders. Parameters: `PrivateFolder`, as `PrivateFolderList` gave it. Result: `null`; `Conflict` when its
   * entries, or the place they lead to, changed meanwhile.
   */
  PrivateFolderRemove = "PrivateFolderRemove",
  /**
   * Notes that a folder that left the list is no longer private. Parameters: `PrivateFolder`, as `PrivateFolderList` or `WorkCheckRead` gave it.
   * Result: `null`; `Conflict` when the list holds it again, or the entries to ask about, or the place they lead to, changed meanwhile.
   */
  PrivateFolderFree = "PrivateFolderFree",
  /**
   * Lists the reminders the running turn's teammate has waiting in the turn's chat, also those it set in an earlier session, the one that is due
   * first on top. Parameters: `OwnReminderListParams`. Result: `ChatRemindersPayload`; an ended turn is `Unauthorized`.
   */
  OwnReminderList = "OwnReminderList",
  /**
   * Cancels a reminder the running turn's teammate has waiting in the turn's chat, so that it never starts a reply, and publishes
   * `RemindersChanged`. Parameters: `OwnReminderCancelParams`. Result: `ChatRemindersPayload`, with those of the teammate that still wait; an
   * ended turn is `Unauthorized`, and a reminder that doesn't wait there or is another teammate's is `NotFound`.
   */
  OwnReminderCancel = "OwnReminderCancel",
  /**
   * Hides a chat's finished plans from its Plan panel: every reply whose plan is approved or whose
   * reply has ended, keeping a plan still running or waiting for approval, and the replies themselves.
   * A hidden reply's plan shows again once the reply has a newer plan. Publishes `PlansCleared`.
   * Parameters: `ChatIdParams`. Result: `PlansClearedPayload`.
   */
  PlanClearFinished = "PlanClearFinished",
  /**
   * Starts a sub-agent for the running turn whose sender token it carries: a fresh turn of that turn's provider, model and mode,
   * in the chat's folder, with the brief as its prompt and none of TeamRun's tools; it shows as a running `SubAgent` row in the
   * turn's reply, with its steps under the row. With `teammate`, the named teammate of the chat runs it instead, on its own provider, model,
   * role and memory, in its own mode or, when that is above the turn's, the highest of its provider's modes not above it, which the row names
   * in `cappedFrom`. Refused when the turn has ended, when `agent` is not `helper`, or when the reply already runs four; with `teammate`, also
   * when no teammate of the chat has that name, when it names the turn's own teammate, when its provider is off or signed out, or when its
   * provider has no mode low enough. Parameters: `SubAgentStartParams`. Result: the row's `SubAgent`, whose `toolUseId` is its id.
   */
  SubAgentStart = "SubAgentStart",
  /**
   * Waits until one of the named sub-agents of the running turn's reply ends, or for at most `seconds`, and answers at once when
   * none of them runs. Parameters: `SubAgentWaitParams`. Result: `SubAgentWaitResult`.
   */
  SubAgentWait = "SubAgentWait",
  /**
   * Stops a sub-agent of the running turn's reply and waits for its end. Parameters: `SubAgentStopParams`. Result: its `SubAgent`.
   */
  SubAgentStop = "SubAgentStop",
  /**
   * Runs a shell command in the background for the running turn, in the chat's folder, with the turn's environment. It shows as a
   * running `BackgroundTask` of kind `command` in the chat's Background tasks, with its output and Stop. When the command ends, the
   * teammate that started it is woken with a new turn quoting its exit code, signal and last lines; stopping it, or stopping the
   * turn, ends it without a wake. Refused when the turn has ended or when the chat already runs four.
   * Parameters: `CommandStartParams`. Result: the `BackgroundTask`.
   */
  CommandStart = "CommandStart",
  /**
   * Lists every chat's open flags for the person, the oldest first. Parameters: `null`. Result: `PersonFlagList`.
   */
  PersonFlagList = "PersonFlagList",
  /**
   * Shows the person the running turn's answer to the messages they sent into its reply, word for word, as a text of that reply. Parameters:
   * `PersonAnswerParams`. Result: `null`; an ended turn is `Unauthorized`, and `Conflict` when no such message waits for its answer.
   */
  PersonAnswer = "PersonAnswer",
  /**
   * Takes the messages that wait for the end of the running turn's reply into it, the person's first. Parameters: `WaitingMessagesTakeParams`.
   * Result: `WaitingMessagesTaken`; an ended turn is `Unauthorized`, and `Conflict` when the reply can't take a message in.
   */
  WaitingMessagesTake = "WaitingMessagesTake",
  /**
   * Raises a flag for the person from the running turn: something to decide or look at that can wait. It belongs to the turn's
   * chat, teammate and reply, and publishes `PersonFlagsChanged`. Parameters: `PersonFlagAddParams`. Result: the `PersonFlag`; an
   * ended turn is `Unauthorized`, and a sixth open flag of one teammate is `Conflict`.
   */
  PersonFlagAdd = "PersonFlagAdd",
  /**
   * Takes back a flag the running turn's teammate raised, in any chat, and
   * publishes `PersonFlagsChanged`. Parameters: `PersonFlagRemoveParams`. Result: `null`; an ended turn is `Unauthorized`, and a flag
   * that isn't open or is another teammate's is `NotFound`.
   */
  PersonFlagRemove = "PersonFlagRemove",
  /**
   * Ends a flag the person is done with, and publishes `PersonFlagsChanged`. Parameters: `PersonFlagIdParams`. Result: `null`,
   * also when the flag isn't open any more.
   */
  PersonFlagDone = "PersonFlagDone",
  /**
   * Lists the folders with files a restore couldn't put back, of every project and chat, the oldest first: those the person hasn't said
   * Done to and that are still there. Parameters: `null`. Result: `NotPutBackList`.
   */
  NotPutBackList = "NotPutBackList",
  /**
   * The person has seen where the files are, so no chat of that folder shows it any more, unless it was named again since it was listed. Publishes `NotPutBackChanged`. Parameters:
   * `NotPutBackDoneParams`. Result: `null`, also when it isn't listed any more.
   */
  NotPutBackDone = "NotPutBackDone",
  /**
   * A TeamRun window was focused, or the chat its middle area shows changed; the engine keeps the chat it shows and puts it first
   * in its focus order only when `focused` is true, so a window behind keeps its place and one the engine doesn't know yet joins
   * last. Answers only the app's main process. Parameters: `WindowFocusedParams`. Result: null.
   */
  WindowFocused = "WindowFocused",
  /**
   * A TeamRun window closed; the engine drops it from its focus order. Answers only the app's main process.
   * Parameters: `WindowIdParams`. Result: null.
   */
  WindowClosed = "WindowClosed",
  /**
   * Asks the window part with this id to load again what it failed to load, as its Try again does; the engine publishes
   * `WindowReloadRequested` for it. Answers only the app's main process. Parameters: `WindowIdParams`. Result: null.
   */
  WindowReload = "WindowReload",
  /**
   * The window a `PanelRequested` named answers it with the request's id, its own window id and the `PanelOutcome`. A window
   * that doesn't answer in time fails the request, which goes to no other window; it keeps its place in the focus order but is
   * skipped until it answers or reports itself again. Answers only the app's main process. Parameters: `PanelAnsweredParams`.
   * Result: null.
   */
  PanelAnswered = "PanelAnswered",
  /**
   * Lists the shared MCP servers, each with the providers that can't take it and why. Parameters: `null`. Result: an array of
   * `SharedMcpServerListing`.
   */
  SharedMcpServerList = "SharedMcpServerList",
  /**
   * Adds a shared MCP server, off for every provider. Parameters: `SharedMcpServerDefinition`. Result: `SharedMcpServer`; a taken name is `Conflict`.
   */
  SharedMcpServerCreate = "SharedMcpServerCreate",
  /**
   * Changes a shared MCP server's definition and keeps its switches. Parameters: `SharedMcpServerUpdateParams`. Result: `SharedMcpServer`; an unknown
   * server is `NotFound` and a taken name `Conflict`.
   */
  SharedMcpServerUpdate = "SharedMcpServerUpdate",
  /**
   * Removes a shared MCP server. Parameters: `SharedMcpServerIdParams`. Result: `null`; an unknown server is `NotFound`.
   */
  SharedMcpServerDelete = "SharedMcpServerDelete",
  /**
   * Turns a shared MCP server on or off for a provider. Parameters: `SharedMcpProviderSetParams`. Result: `SharedMcpServer`; an unknown server or
   * provider is `NotFound`.
   */
  SharedMcpProviderSet = "SharedMcpProviderSet",
  /**
   * Sets a teammate's setting for a shared MCP server. Parameters: `SharedMcpTeammateSetParams`. Result: `SharedMcpServer`; an unknown server or
   * teammate is `NotFound`.
   */
  SharedMcpTeammateSet = "SharedMcpTeammateSet",
  /**
   * Sets where one of a shared MCP server's variables takes its value: a `reference` to the saved secret the window saved in Noldova Desktop's
   * secret store, or `null` for this machine's environment, which removes the saved secret. No value crosses this method. Parameters:
   * `SharedMcpSecretSetParams`. Result: `SharedMcpServer`; an unknown server is `NotFound`, and a variable the server doesn't name is
   * `InvalidArgument`.
   */
  SharedMcpSecretSet = "SharedMcpSecretSet",
  /** Lists the API keys, as `ApiKey`s; never their values. */
  ApiKeyList = "ApiKeyList",
  /** Adds an API key the window saved in the secret store, with `ApiKeyCreateParams`; only the main process may call it. */
  ApiKeyCreate = "ApiKeyCreate",
  /** Renames an API key, with `ApiKeyRenameParams`. */
  ApiKeyRename = "ApiKeyRename",
  /** Removes an API key, with `ApiKeyIdParams`: its value leaves the secret store and the providers using it go back to their own sign-in. */
  ApiKeyRemove = "ApiKeyRemove",
  /** Chooses an API key for a provider, or none, with `ProviderApiKeySetParams`. */
  ProviderApiKeySet = "ProviderApiKeySet",
  /** Lists every text TeamRun adds for teammates, each with its default and the person's edit; no parameters. Result: an array of `Instruction`. */
  InstructionList = "InstructionList",
  /**
   * Saves the person's text for an instruction, with `InstructionEditParams`; every teammate gets it from its next turn. A locked instruction, a text that
   * drops one of its variables or names one TeamRun doesn't know is `InvalidParams`; a text equal to the default removes the edit. Result: `Instruction`.
   */
  InstructionEdit = "InstructionEdit",
  /** Brings back the default of one instruction, or of all of them when the key is `null`, with `InstructionKeyParams`. */
  InstructionReset = "InstructionReset",
  /** Keeps the person's text of an instruction whose default changed, so it is marked no more, with `InstructionKeyParams`. Result: `Instruction`. */
  InstructionKeep = "InstructionKeep",
  /**
   * Starts the OAuth sign-in of a shared HTTP MCP server that signs in: TeamRun finds the server's authorization server from its `401`, registers
   * itself there when it has no client yet, and answers the address the person opens in the browser, with PKCE and a one-use local redirect, or no address
   * when a Sign out or a later start ended it first; the server's `signIn` changes once the browser comes back. Parameters: `SharedMcpServerIdParams`. Result: `SharedMcpSignInStarted`; an unknown
   * server is `NotFound`, and one that doesn't sign in is `InvalidArgument`.
   */
  SharedMcpSignInStart = "SharedMcpSignInStart",
  /**
   * Signs a shared MCP server out: removes its tokens from Noldova Desktop's secret store and its `signIn`. Parameters: `SharedMcpServerIdParams`.
   * Result: `SharedMcpServer`; an unknown server is `NotFound`.
   */
  SharedMcpSignOut = "SharedMcpSignOut",
  /**
   * Lists the apps, and the screen, the permission center remembers a chat may control through computer use, newest first. Only where the app runs on Noldova Desktop.
   * Parameters: none, `null` on the wire. Result: an array of `ComputerUseGrant`; elsewhere `Unavailable`.
   */
  ComputerUseGrantList = "ComputerUseGrantList",
  /**
   * Revokes a remembered computer-use grant: the chat's next input to an app is refused without asking, and the chat's next session asks for the screen again. Parameters:
   * `ComputerUseGrantIdParams`. Result: `null`; an unknown grant is `NotFound`, and elsewhere than Noldova Desktop `Unavailable`.
   */
  ComputerUseGrantRevoke = "ComputerUseGrantRevoke",
  /**
   * Adds a person's message to a chat's waiting messages, at the end, or before the ones that queue when it stops and sends, and
   * publishes `WaitingMessagesChanged`. Stop and send stops the chat's running replies. The waiting messages go one at a time, each
   * as `MessageSend` sends it, once the chat has no running reply and no answer to a question waits; one added to an idle chat goes
   * at once. Steer waits like Queue until a provider can take it into its running turn. Parameters: `WaitingMessageAddParams`.
   * Result: `WaitingMessage`; an unknown chat is `NotFound`, and a send whose `mentionedTeammateIds` aren't the teammates its text
   * mentions, as `MessageSend` resolves them for a person's text, is `Conflict`, as for `WaitingMessageEdit`.
   */
  WaitingMessageAdd = "WaitingMessageAdd",
  /**
   * Lists a chat's waiting messages in the order they go, after `afterId` when one is given. Parameters: `WaitingListParams`, or
   * `ChatIdParams` to list from the first. Result: `WaitingMessagesPayload`, whose `hasLater` says a reply over 1 MB kept only the
   * first ones; an unknown chat is `NotFound`.
   */
  WaitingMessageList = "WaitingMessageList",
  /**
   * Replaces a waiting message's send, keeping its place and clearing a failure, and publishes `WaitingMessagesChanged`. Parameters:
   * `WaitingMessageEditParams`. Result: `WaitingMessage`; an unknown waiting message is `NotFound`, a send to another chat is
   * `InvalidParams`, and a send whose `mentionedTeammateIds` aren't the teammates its new text mentions, as `MessageSend` resolves them, is
   * `Conflict`: the engine resolves none, so the caller resolves them from the new text.
   */
  WaitingMessageEdit = "WaitingMessageEdit",
  /**
   * Removes a waiting message and publishes `WaitingMessagesChanged`. Parameters: `WaitingMessageIdParams`. Result: `null`; an
   * unknown waiting message is `NotFound`.
   */
  WaitingMessageRemove = "WaitingMessageRemove",
  /**
   * Sends a waiting message now: it becomes Stop and send, goes before the others, clears a failure and stops the chat's running
   * replies. Parameters: `WaitingMessageIdParams`. Result: `WaitingMessage`; an unknown waiting message is `NotFound`.
   */
  WaitingMessageSendNow = "WaitingMessageSendNow",
  /**
   * Reads how a session outside TeamRun reaches teammates: whether the switch is on, the endpoint's URL, its token and why it isn't
   * listening, if it isn't. Parameters: none. Result: `OutsideConnection`.
   */
  OutsideConnectionRead = "OutsideConnectionRead",
  /**
   * Replaces the outside token, so that every outside session's next request is refused, ends their waits and forgets the message ids
   * they were given. Parameters: none. Result: `OutsideConnection`.
   */
  OutsideTokenReset = "OutsideTokenReset",
  /**
   * Reads what a teammate worked on: the folder of the chat it last answered in, every folder of a chat it answered in, and the Markdown and
   * text files its replies created or changed. Parameters: `TeammateIdParams`. Result: `TeammateWork`.
   */
  TeammateWorkRead = "TeammateWorkRead",
  /**
   * Lists the chats in which a teammate has a permission mode, or a model, effort and speed, chosen for that chat, which its replies there use
   * instead of its own. Parameters: `TeammateIdParams`. Result: an array of `TeammateChatSettings`, the chat last updated first.
   */
  TeammateChatSettingsList = "TeammateChatSettingsList",
  /**
   * Lists what the next reply of each teammate in each chat of a project will use, with the provider a limit moves it to. Parameters: `ChatListParams`.
   * Result: an array of `ChatReplySettings`: one for each teammate in a chat whose provider can run.
   */
  ChatReplySettingsList = "ChatReplySettingsList",
  /**
   * Reads what the reply of a running turn runs with, as the names a person sees. Parameters: `RunningSettingsParams`. Result: `RunningSettings`.
   * Fails with `Unauthorized` for a token of no running turn.
   */
  RunningSettingsRead = "RunningSettingsRead",
  /**
   * Reads how the daily backup of TeamRun's database stands. Parameters: none. Result: `DailyBackup`.
   */
  DailyBackupRead = "DailyBackupRead",
  /**
   * Deletes older backups that are kept, once the person was asked and agreed. Parameters: `DailyBackupLetGoParams`. Result: a boolean, whether all
   * of them are gone. Only the window may ask.
   */
  DailyBackupLetGo = "DailyBackupLetGo",
  /**
   * Finds when the newest checked backup was made that TeamRun's damaged database can be restored from. Parameters: none. Result: that time as an
   * ISO 8601 date and time, or `null` while no read found damage, when no backup passed its check or when Noldova Desktop can't restore.
   */
  RestorableBackupRead = "RestorableBackupRead",
  /**
   * Lists the model lists that have waited for a saved secret for two seconds or longer, such as while the system's keyring asks for the
   * person's password. Parameters: none. Result: an array of `ModelListSource`.
   */
  ModelListWaitList = "ModelListWaitList"
}

/**
 * Known event identifiers carried in an event's `name` field. Values exactly match the PascalCase
 * member names, such as `MessageCreated`. Each member describes its payload; models use their JSON form.
 */
export declare enum EventName {
  /**
   * Catalog or connection state changed; clients reload their catalog and active work, preserving message windows. Payload: null.
   */
  StateInvalidated = "StateInvalidated",
  /**
   * The desktop reconnected and may have missed message events, or saved messages were repaired; reload catalog, active work, and the selected chat.
   * Payload: null.
   */
  StateResyncRequested = "StateResyncRequested",
  /**
   * A message was stored: the user's, a provider's pending reply, or a note from TeamRun. Payload:
   * `Message`.
   */
  MessageCreated = "MessageCreated",
  /**
   * A message's status, provenance, or end time changed. Payload: `Message`.
   */
  MessageUpdated = "MessageUpdated",
  /**
   * Messages of a chat took new sequences, because something was written before replies that still wait, or a waiting reply
   * started before others. It names every message from the first changed place to the chat's end, also a new one, whose
   * `MessageCreated` follows. Payload: `MessagesMovedPayload`.
   */
  MessagesMoved = "MessagesMoved",
  /**
   * A detail was added to a message. Payload: `DetailEventPayload`.
   */
  DetailAppended = "DetailAppended",
  /**
   * An existing detail changed, such as streamed text or command output. Payload:
   * `DetailEventPayload`.
   */
  DetailUpdated = "DetailUpdated",
  /**
   * A running reply's provider is thinking without text to show. Sent at the first thinking progress of a reply and again
   * only after a detail other than thinking text, and never stored, so a reloaded window does not see it. Payload:
   * `MessageIdParams`.
   */
  ReplyThinking = "ReplyThinking",
  /**
   * A running reply started taking its folder's checkpoint, before its provider starts. Sent before the checkpoint and never stored, so a
   * reloaded window does not see it. Payload: `MessageIdParams`.
   */
  ReplyCheckpointStarted = "ReplyCheckpointStarted",
  /**
   * A running reply's checkpoint ended, taken, not taken, failed or stopped. Never stored. Payload: `MessageIdParams`.
   */
  ReplyCheckpointEnded = "ReplyCheckpointEnded",
  /**
   * A running reply's provider started compacting its context. Never stored, so a reloaded window does not see it. Payload:
   * `MessageIdParams`.
   */
  ReplyCompactionStarted = "ReplyCompactionStarted",
  /**
   * A running reply's provider ended compacting its context, compacted or not; the compaction's note, a detail, may come
   * instead. Never stored. Payload: `MessageIdParams`.
   */
  ReplyCompactionEnded = "ReplyCompactionEnded",
  /**
   * A running reply's provider is retrying a request that failed, such as on a rate limit, an overloaded service or a lost connection, so the
   * reply doesn't look hung; each retry sends it anew. Never stored. Payload: `ReplyRetryingPayload`.
   */
  ReplyRetrying = "ReplyRetrying",
  /** A running reply's provider went on after its retries, or ended them. Never stored. Payload: `MessageIdParams`. */
  ReplyRetryEnded = "ReplyRetryEnded",
  /**
   * A provider asked for permission. Payload: `Approval`.
   */
  ApprovalCreated = "ApprovalCreated",
  /**
   * An approval was decided or cancelled. Payload: `Approval`.
   */
  ApprovalUpdated = "ApprovalUpdated",
  /**
   * A provider's observed state changed after a check. Payload: `Provider`.
   */
  ProviderUpdated = "ProviderUpdated",
  /**
   * A provider's sign-in started or ended. Payload: `ProviderSignIns`, every sign-in
   * that runs now.
   */
  ProviderSignInsChanged = "ProviderSignInsChanged",
  /**
   * A provider's install started, moved on by a whole percent, or ended. Payload: `ProviderKindInstallation`.
   */
  ProviderKindInstallationChanged = "ProviderKindInstallationChanged",

  /** The list of kinds changed: an ACP agent or a local ACP command was added or removed. */
  ProviderKindsChanged = "ProviderKindsChanged",
  /** The API keys were added, renamed or removed. */
  ApiKeysChanged = "ApiKeysChanged",
  /** An instruction was edited, reset or kept. */
  InstructionsChanged = "InstructionsChanged",
  /**
   * A provider's sign-in has a page to open in the browser; the window that started the
   * sign-in opens it. Payload: `SignInLinkPayload`.
   */
  SignInLink = "SignInLink",
  /**
   * A chat was cut: every message from a sequence on is gone. Payload: `ChatRewoundPayload`.
   */
  ChatRewound = "ChatRewound",
  /**
   * A chat was deleted, on its own or with its project; every window drops it, closes its
   * documents and forgets what it kept of it. Payload: `ChatIdParams`.
   */
  ChatDeleted = "ChatDeleted",
  /**
   * A teammate opened a pull request through the GitHub module's `git_github_pr_create` tool, or one was found for a branch a teammate
   * pushed, and the chat keeps it. Payload: `CreatedPullRequest`.
   */
  PullRequestCreated = "PullRequestCreated",
  /**
   * A chat no longer keeps a pull request found for a pushed branch, since the push turned out to be another chat's. Payload: `CreatedPullRequest`.
   */
  PullRequestReleased = "PullRequestReleased",
  /**
   * A teammate pushed a branch, so its repository may have a new pull request of the teammate. Payload: `PushedRepository`.
   */
  BranchPushed = "BranchPushed",
  /**
   * A `TeammatePullRequestList` answer changed: a teammate got a pull request or pushed, or a log of pushes couldn't be read or could
   * again. Payload: none.
   */
  TeammatePullRequestsChanged = "TeammatePullRequestsChanged",
  /**
   * The issues teammates have may have changed. Read `TeammateIssueList` again. Payload: none.
   */
  TeammateIssuesChanged = "TeammateIssuesChanged",
  /**
   * A provider's plan use changed, from a turn or a read. Payload: `PlanUsage`.
   */
  PlanUsageUpdated = "PlanUsageUpdated",
  /**
   * A provider's plan uses belong to an account or a plan it no longer runs on. Drop every one kept for it and read again. Payload: `PlanUsageParams`.
   */
  PlanUsageCleared = "PlanUsageCleared",
  /**
   * A background task started or ended. Payload: `BackgroundTask`, with its output so far.
   */
  BackgroundTaskUpdated = "BackgroundTaskUpdated",
  /**
   * A running background task wrote output. Payload: `BackgroundTaskOutputPayload`.
   */
  BackgroundTaskOutput = "BackgroundTaskOutput",
  /**
   * The Projects view's layout was kept; every window shows it. Payload: the layout's JSON object.
   */
  ProjectsLayoutUpdated = "ProjectsLayoutUpdated",
  /**
   * A check of a project's folder, by a turn, a listing or Open folder, found it missing, unreachable
   * or no longer a folder, or back after that. Payload: `ProjectFolderChange`.
   */
  ProjectFolderChanged = "ProjectFolderChanged",
  /**
   * A check of a chat's attached folder, by a turn, a listing or attaching it, found it missing, unreachable or no longer a folder,
   * or back after that. Payload: `AttachedFolderState`.
   */
  AttachedFolderChanged = "AttachedFolderChanged",
  /**
   * A message of the person changed which teammate was used last. Payload: `UsedTeammatesPayload`.
   */
  UsedTeammatesChanged = "UsedTeammatesChanged",

  /**
   * A chat's finished background tasks were forgotten. Payload: `BackgroundTasksClearedPayload`.
   */
  BackgroundTasksCleared = "BackgroundTasksCleared",
  /**
   * A chat's waiting reminders may have changed. Payload: `ChatRemindersPayload`, with all that wait now.
   */
  RemindersChanged = "RemindersChanged",
  /** A check of a chat's replies started, went on or ended. Payload: `WorkChecksPayload`, with all of the chat. */
  WorkChecksChanged = "WorkChecksChanged",
  /**
   * A chat's finished plans were hidden from its Plan panel. Payload: `PlansClearedPayload`.
   */
  PlansCleared = "PlansCleared",
  /**
   * A teammate's tool asked one window to open or close a panel; only that window acts, and answers with `PanelAnswered`.
   * Payload: `PanelRequestedPayload`.
   */
  PanelRequested = "PanelRequested",

  /**
   * A Try again on a failed load's notice asked the window part with this id to load again what it failed to load; only that
   * window part acts. Payload: `WindowIdParams`.
   */
  WindowReloadRequested = "WindowReloadRequested",
  /**
   * A chat's waiting messages changed: one was added, edited, removed, sent, failed or moved to go next. Payload:
   * `WaitingMessagesPayload`, with all of the chat's waiting messages in the order they go.
   */
  WaitingMessagesChanged = "WaitingMessagesChanged",
  /**
   * A chat's open flags for the person changed: one was raised, taken back or done. Payload: `PersonFlagsPayload`, with all of the
   * chat's open flags, the oldest first.
   */
  PersonFlagsChanged = "PersonFlagsChanged",
  /**
   * A restore made a folder for files it couldn't put back, the person said Done to one, or one turned out to be gone. Payload: `null`;
   * `NotPutBackList` gives them.
   */
  NotPutBackChanged = "NotPutBackChanged",
  /**
   * An organization changed: it was created, renamed or given another folder, a department was created, renamed, moved or deleted,
   * a leader was set or cleared, a teammate changed department, or a deleted teammate left its department. Payload: `Organization`,
   * the whole organization after the change.
   */
  OrganizationChanged = "OrganizationChanged",
  /**
   * An organization was deleted. Payload: `OrganizationIdParams`.
   */
  OrganizationRemoved = "OrganizationRemoved",
  /**
   * An Organization view's layout was saved. Payload: `OrganizationLayoutSaveParams`, the organization's id and the layout.
   */
  OrganizationLayoutUpdated = "OrganizationLayoutUpdated",
  /**
   * A teammate started sending a message to another chat with its send tool, once the send is allowed and before the message
   * exists. Payload: `MessageSendingPayload`. The message's `MessageCreated` follows, or `MessageSendAbandoned` when the send
   * is refused, cancelled or fails.
   */
  MessageSending = "MessageSending",
  /**
   * A send that `MessageSending` announced ended without a message: it was refused, cancelled or failed.
   * Payload: `MessageSendAbandonedPayload`.
   */
  MessageSendAbandoned = "MessageSendAbandoned",
  /** A try to make the daily backup ended, so `DailyBackupRead` can answer something else. Payload: none. */
  DailyBackupChanged = "DailyBackupChanged",
  /**
   * A provider's model list has waited for a saved secret for two seconds, or the secret's read ended. Payload: every list that waits now, as
   * `ModelListWaitList` answers.
   */
  ModelListWaitsChanged = "ModelListWaitsChanged",
  /** The outside sessions' settings were applied or their token was reset, so `OutsideConnectionRead` can answer something else. Payload: none. */
  OutsideConnectionChanged = "OutsideConnectionChanged"
}

/**
 * The base of every exception the protocol package throws, which its callers catch as one.
 */
export declare abstract class ProtocolException extends Exception {
  /**
   * Initializes the exception.
   * @param message What went wrong.
   */
  protected constructor(message: string);
}

/**
 * A request to TeamRun's MCP server that it answers with a JSON-RPC error, such as a method it doesn't have.
 */
export declare class McpRequestException extends ProtocolException {
  /**
   * The exception's name, `"McpRequestException"`, which the class sets itself so that it stays the same in a minified build.
   */
  public override readonly name: string;

  /**
   * The JSON-RPC error code the server answers with.
   */
  public readonly code: number;

  /**
   * Initializes the exception.
   * @param code The JSON-RPC error code the server answers with.
   * @param message What went wrong, which the server answers with.
   */
  public constructor(code: number, message: string);
}

/**
 * Every literal of the protocol package: wire field names, the version separator, and message
 * texts. Code reads names only; enum values stay in their enums.
 */
export declare class Resources {
  /** The most characters a flag's line has, and a suggested answer. */
  public static readonly maximumPersonFlagLength: number;
  /** The most flags one teammate has open at a time. */
  public static readonly maximumPersonFlags: number;
  /** The wire name of a flag's suggested answer. */
  public static readonly suggestedAnswerField: string;
  /** Finds what a person can't see in a text: a control, line break or invisible character, other than the joiners and variation selectors of words and emoji. */
  public static readonly unseenTextPattern: RegExp;

  /** A character that shows by itself: not whitespace, a joiner, an emoji style mark or the blank Braille pattern. */
  public static readonly seenTextPattern: RegExp;

  /** The refusal of a flag's line that nothing shows in, or that holds a control or invisible character. */
  public static readonly personFlagUnseen: string;
  /** The refusal of a suggested answer that isn't one plain line. */
  public static readonly suggestedAnswerNotOneLine: string;
  /** The wire name of a flag's line. */
  public static readonly lineField: string;
  /** The wire name of a flag's id in the parameters that name one. */
  public static readonly flagIdField: string;
  /** The line a provider puts before a PowerShell script to have its output in UTF-8, matched in time that grows in step with the script's length. */
  public static readonly powerShellEncodingLinePattern: RegExp;
  public static readonly mentionMarker: string;
  public static readonly mentionEscape: string;
  public static readonly mentionBacktick: string;
  public static readonly mentionTilde: string;
  public static readonly mentionFenceLength: number;
  /** How many columns further in than the block's own marker the marker that closes a code block may stand. */
  public static readonly mentionFenceIndent: number;
  /** What may stand on a line before the marker that opens a code block: spaces, tabs and list markers. */
  public static readonly mentionFenceLeadPattern: RegExp;
  /** The start of a line that can open a code block: what may stand before the marker, then the marker. */
  public static readonly mentionFenceOpenPattern: RegExp;
  /** The first character of a code block's marker. */
  public static readonly mentionFenceMarkerPattern: RegExp;
  public static readonly mentionTab: string;
  /** A tab reaches to the next multiple of this many columns. */
  public static readonly mentionTabWidth: number;
  /** A line that can close a code block: its indentation, then its marker, and nothing else. */
  public static readonly mentionFenceClosePattern: RegExp;
  /** The emphasis mark that a teammate's name can hold too. */
  public static readonly mentionEmphasis: string;
  public static readonly mentionCandidatePattern: RegExp;
  public static readonly mentionNextWordPattern: RegExp;
  public static readonly mentionQuotes: ReadonlyMap<string, readonly string[]>;
  public static readonly mentionQuoteWordPattern: RegExp;
  public static readonly modelFilePathPattern: RegExp;
  public static readonly modelFileNamePattern: RegExp;
  public static readonly modelFileTrailingSeparatorsPattern: RegExp;
  /** The model-file extensions `ProviderModel.nameOf` leaves off a file path's name, matched in any case. */
  public static readonly modelFileExtensions: readonly string[];
  public static readonly mentionAddressLeadPattern: RegExp;
  public static readonly mentionAddressJoinPattern: RegExp;
  /**
   * Participant send protocol literal.
   */
  public static readonly mentionedTeammateIdsField: string;
  /**
   * Name of a send result's addressed teammates field: `addressedTeammateIds`.
   */
  public static readonly addressedTeammateIdsField: string;
  /**
   * Participant send protocol literal.
   */
  public static readonly responderTeammateIdField: string;
  /**
   * Participant send protocol literal.
   */
  public static readonly responderField: string;
  /**
   * The teammates field of `UsedTeammatesPayload`.
   */
  public static readonly teammateIdsField: string;

  /**
   * The layout field of `ProjectsLayoutSaveParams` and `OrganizationLayoutSaveParams`.
   */
  public static readonly layoutField: string;
  /**
   * Participant send protocol literal.
   */
  public static readonly invalidChatResponder: string;
  /**
   * Participant send protocol literal.
   */
  public static readonly roleAppliedField: string;
  /** Name of a reply's provenance field that says its command went without the chat: `commandAlone`. */
  public static readonly commandAloneField: string;
  /**
   * The field of a failed reply's error detail payload that names the action that fixes the failure, a `ReplyAction`.
   */
  public static readonly actionField: string;
  /** Wire field name. */
  public static readonly teammateIdField: string;
  /** Wire field name of `TeammateIssueGiveParams.seenTeammateId`. */
  public static readonly seenTeammateIdField: string;
  /** Wire field name of `MessageSender.outside`. */
  public static readonly outsideField: string;
  /** Wire field name of `MessageSender.commandLine`. */
  public static readonly commandLineField: string;
  /** The label of a `MessageSender` that came from the command line without a sender token: `teamrun send`. */
  public static readonly commandLineSenderLabel: string;
  /** Wire field name. */
  public static readonly teammateNameField: string;
  /** Wire field name. */
  public static readonly roleField: string;
  /** Wire field name. */
  public static readonly harnessField: string;
  /** Wire field name. */
  public static readonly joinedAtField: string;
  /** Wire field name. */
  public static readonly mentionsField: string;
  /** A model name a person may type: a letter or digit, then letters, digits, `.`, `_`, `:`, `/` or `-`, up to 100 characters. */
  public static readonly modelNamePattern: RegExp;
  /** Participant validation literal. */
  public static readonly teammateNamePattern: RegExp;
  /**
   * A default teammate's sender name, after NFC normalization: 1 to 100 characters with no control character and no line or paragraph
   * separator, so that it stays one line in the header providers read.
   */
  public static readonly defaultSenderNamePattern: RegExp;
  /**
   * What an outside sender's label allows: 1 to 40 characters on one line, with no control or format character, line or paragraph separator, or `@`,
   * so that it can't start a mention or hide its text's order.
   */
  public static readonly outsideLabelPattern: RegExp;
  public static readonly teammateNameSpaces: RegExp;
  public static readonly teammateNameSpace: string;
  public static readonly teammateInitialsWords: number;
  /** Participant validation literal. */
  public static readonly teammateNameNormalization: "NFC";
  /**
   * The data directory's folder for the profile folders it makes: `profiles`.
   */
  public static readonly profilesDirectoryName: string;
  /**
   * The folder in TeamRun's data folder that holds each chat's scratch folder, named by the chat's id.
   */
  public static readonly scratchDirectoryName: string;
  /**
   * The most characters a new profile folder's name keeps from its label: 60, so at most 240 bytes
   * in UTF-8, under the 255 that file systems allow.
   */
  public static readonly profileFolderNameLimit: number;
  /**
   * What a profile folder's name can't hold: `<>:"/\|?*` and control characters.
   */
  public static readonly profileFolderUnsafePattern: RegExp;
  /**
   * The dots and spaces a profile folder's name can't start or end with.
   */
  public static readonly profileFolderEdgePattern: RegExp;
  /**
   * The names Windows reserves for devices, alone or before an extension, such as `CON`, `nul.txt`, `COM0` or `LPT¹`.
   */
  public static readonly reservedFolderNamePattern: RegExp;
  /**
   * What goes before a reserved profile folder name: `_`.
   */
  public static readonly profileFolderReservedPrefix: string;
  /**
   * What stands in for each character a profile folder's name can't hold: `-`.
   */
  public static readonly profileFolderReplacement: string;
  /**
   * The separators a folder path's end can carry, which `ProfileFolderPath` leaves out.
   */
  public static readonly trailingFolderSeparatorPattern: RegExp;
  /**
   * A Windows path: one that starts with a drive letter or holds a backslash, which `ProfileFolderPath` compares in any case.
   */
  public static readonly windowsPathPattern: RegExp;
  /** Why a default teammate's sender name is refused: it is blank, longer than 100 characters, or holds a line break or other control character. */
  public static readonly invalidDefaultSenderName: string;
  /** Why an outside sender's label is refused: it is blank, longer than 40 characters, or holds a line break, other control or format character, or `@`. */
  public static readonly invalidOutsideLabel: string;
  /** Why an outside sender with a teammate id is refused. */
  public static readonly outsideSenderWithTeammate: string;
  /** Why a command-line sender that isn't an outside sender named `commandLineSenderLabel` is refused. */
  public static readonly commandLineSenderNotOutside: string;
  /** Participant validation literal. */
  public static readonly invalidTeammateName: string;
  /** Participant validation literal. */
  public static readonly invalidHarness: string;
  /** Why a move that names neither a teammate nor a chat is refused. */
  public static readonly teammateMoveUnnamed: string;
  /** Why a teammate update that changes no field is refused. */
  public static readonly emptyTeammateUpdate: string;
  /** Why a teammate update that sets its model, effort, speed or mode without the provider it read, or a new one, is refused. */
  public static readonly teammateUpdateProviderUnread: string;
  /** Participant validation literal. */
  public static readonly invalidTeammateAuthor: string;
  /** Participant validation literal. */
  public static readonly invalidMessageMentions: string;
  public static readonly invalidMessageSender: string;
  public static readonly senderField: string;
  public static readonly senderTokenField: string;
  /** The refusal of a send that names its sender other than by its turn's token. */
  public static readonly senderFromTokenOnly: string;
  public static readonly wakeWhenDoneField: string;
  public static readonly answeredFlagIdsField: string;
  /** The refusal of a send by a teammate's turn that answers flags. */
  public static readonly answersFromPersonOnly: string;
  public static readonly wakeFromTokenOnly: string;
  /** Name of the field that says a teammate's message is urgent: `urgent`. */
  public static readonly urgentField: string;
  /**
   * The answersQuestionField protocol value.
   */
  public static readonly answersQuestionField: string;
  /**
   * The answerGoesToAsker protocol value.
   */
  public static readonly answerGoesToAsker: string;
  /** The refusal of an urgent send that comes from no teammate's turn or has no text. */
  public static readonly urgentFromTokenOnly: string;
  public static readonly deliveryField: string;
  /** The refusal of a waiting message with a teammate's sender token. */
  public static readonly waitingFromPersonOnly: string;
  /** The refusal of a chat's waiting messages that hold another chat's. */
  public static readonly waitingMessageOfAnotherChat: string;
  /**
   * The longest command `CommandStart` runs, in characters.
   */
  public static readonly maximumCommandLength: number;
  public static readonly commandTooLong: string;
  public static readonly wakeIdField: string;
  /** The variable that carries the token of the teammate's turn a process runs for. */
  public static readonly senderTokenVariable: string;
  public static readonly descriptionField: string;
  public static readonly isDefaultField: string;
  public static readonly resolvedModelField: string;
  public static readonly supportsImagesField: string;
  /** Name of a provider model's default effort level field: `defaultEffort`. */
  public static readonly defaultEffortField: string;
  /** Name of a provider model's effort level names field: `effortNames`. */
  public static readonly effortNamesField: string;
  /** Name of a provider model's speeds field: `speeds`. */
  public static readonly speedsField: string;
  /** Name of a provider model's default speed field: `defaultSpeed`. */
  public static readonly defaultSpeedField: string;
  /** Name of a requested, observed or teammate speed field: `speed`. */
  public static readonly speedField: string;
  /** The wire field that says a chat uses its model's default effort. */
  public static readonly usesDefaultEffortField: string;
  /** The wire field that says a chat uses its model's default speed. */
  public static readonly usesDefaultSpeedField: string;
  /** Name of the observed settings' field saying why the requested speed can't serve: `speedUnavailable`. */
  public static readonly speedUnavailableField: string;
  /** Name of a teammate's, an update's and requested settings' chosen context window field: `contextWindow`. */
  public static readonly contextWindowField: string;
  /** Name of a provider model's context windows field: `contextWindows`. */
  public static readonly contextWindowsField: string;
  /** Name of a provider model's field saying why it can't be chosen: `unavailableReason`. */
  public static readonly unavailableReasonField: string;
  /** Name of a provider model's field naming the effort the provider's configuration sets: `configuredEffort`. */
  public static readonly configuredEffortField: string;
  /** Name of a model's context windows' presets field: `presets`. */
  public static readonly presetsField: string;
  /** Name of a model's context windows' smallest size field: `minimum`. */
  public static readonly minimumField: string;
  /** Name of a model's context windows' largest size field: `maximum`. */
  public static readonly maximumField: string;
  public static readonly reportedField: string;
  /** Tokens in a thousand, the unit a context window's name counts in below a million. */
  public static readonly thousandTokens: number;
  /** Tokens in a million, the unit of a context window's name such as `1M`. */
  public static readonly millionTokens: number;
  /** A context window's size as a person types it: a number of up to seven digits and three decimals, then optionally a space and `K` or `M`, in either case. */
  public static readonly contextWindowSizePattern: RegExp;
  /** The unit after a context window's size in thousands: `K`. */
  public static readonly thousandUnit: string;
  /** The unit after a context window's size in millions: `M`. */
  public static readonly millionUnit: string;
  /** Name of a provider model list's modes field: `modes`. */
  public static readonly modesField: string;
  /** Name of a provider model list's plan mode field: `planMode`. */
  public static readonly planModeField: string;
  /** Name of a provider model list's default mode field: `defaultMode`. */
  public static readonly defaultModeField: string;
  /** Name of a provider model list's field saying its default model takes any listed model's effort level: `defaultTakesListedEfforts`. */
  public static readonly defaultTakesListedEffortsField: string;
  /** Name of a requested or teammate permission mode field: `mode`. */
  public static readonly modeField: string;
  /** Name of a chat member's own model, effort and speed field: `settings`. */
  public static readonly settingsField: string;
  /** Name of the field naming the account a chat member's session runs on: `sessionProviderId`. */
  public static readonly sessionProviderIdField: string;
  /** The wire field of a member's kept sessions. */
  public static readonly keptSessionsField: string;
  /** The wire field of the providers a member's chat mode keeps it from going on with: `unfitProviderIds`. */
  public static readonly unfitProviderIdsField: string;
  /** Name of the field saying a chat or a turn plans first: `planFirst`. */
  public static readonly planFirstField: string;
  /** Name of a chat's field for the teammates whose plan was approved since Plan first turned on: `approvedPlanTeammates`. */
  public static readonly approvedPlanTeammatesField: string;
  /** Name of a chat's field saying its own provider's plan was approved since Plan first turned on: `approvedResponderPlan`. */
  public static readonly approvedResponderPlanField: string;
  /** Name of a chat's field saying a person chose its title. */
  public static readonly titleChosenField: string;
  /** Name of a chat's field for the existing folder a person attached to it: `attachedFolder`. */
  public static readonly attachedFolderField: string;
  /** Name of a chat's field for the folder its teammates work in: `folder`. */
  public static readonly folderField: string;
  /** Name of a chat's field for the extra folders its teammates can use beside its main folder: `extraFolders`. */
  public static readonly extraFoldersField: string;
  /** Name of a chat's field for the GitHub accounts a person allowed though another is the default: `allowedGitHubAccounts`. */
  public static readonly allowedGitHubAccountsField: string;
  /** Name of a chat's field for the GitHub accounts a person refused: `refusedGitHubAccounts`. */
  public static readonly refusedGitHubAccountsField: string;
  /** Name of a chat's field for the default teammate's settings kept while a named teammate answers: `defaultResponder`. */
  public static readonly defaultResponderField: string;
  /** Name of a chat's field for the folder TeamRun keeps for it: `ownFolder`. */
  public static readonly ownFolderField: string;
  /** Name of a chat's field for the Browser workspaces of the projects it moved away from: `pageWorkspaces`. */
  public static readonly pageWorkspacesField: string;
  /** Name a blank GitHub account is reported under: `gitHubAccounts`. */
  public static readonly gitHubAccountsField: string;
  /** Name of a chat's field for the organization and teammate whose Organization chat it is: `organizationChat`. */
  public static readonly organizationChatField: string;
  /** Name of a chat's field for the unit or teammate it is placed under: `place`. */
  public static readonly placeField: string;
  /** Name of the field for a teammate's direct report: `reportId`. */
  public static readonly reportIdField: string;
  /** Name of the field for an organization's id: `organizationId`. */
  public static readonly organizationIdField: string;
  /** Name of a teammate update's field for the provider its sender read: `expectedProviderId`. */
  public static readonly expectedProviderIdField: string;
  /** Name of a provider mode's field saying it lifts the provider's restrictions: `unrestricted`. */
  public static readonly unrestrictedField: string;
  /**
   * Attachment array wire key.
   */
  public static readonly attachmentsField: string;
  /**
   * Media type wire key.
   */
  public static readonly mediaTypeField: string;
  /**
   * Base64 payload wire key.
   */
  public static readonly dataField: string;
  /**
   * File share grant wire key.
   */
  public static readonly grantField: string;
  /**
   * Byte size wire key.
   */
  public static readonly sizeField: string;
  /**
   * Argument of a refused attachment whose file or folder is reached through a link to a network or device path, or one that can't be read: `attachmentLink`.
   */
  public static readonly attachmentLinkRefusal: string;
  /**
   * Invalid attachment source diagnostic.
   */
  public static readonly attachmentSourceRequired: string;
  /**
   * Name of the field holding a draft: `draft`.
   */
  public static readonly draftField: string;
  /**
   * Name of the field naming a draft's write: `write`.
   */
  public static readonly writeField: string;
  /**
   * Name of the field naming the draft write a window got no answer to: `unansweredId`.
   */
  public static readonly unansweredIdField: string;
  /**
   * Name of the field holding a window's last applied write of a draft: `lastWrite`.
   */
  public static readonly lastWriteField: string;
  /**
   * Too many attachments in a draft diagnostic.
   */
  public static readonly draftAttachmentsTooMany: string;
  /**
   * Invalid draft revision diagnostic.
   */
  public static readonly draftRevisionInvalid: string;
  /**
   * Invalid diagnostic of the revision a draft's write is based on.
   */
  public static readonly draftBaseRevisionInvalid: string;
  /**
   * A reading position save that names a chat twice diagnostic.
   */
  public static readonly readingPositionRepeated: string;
  /**
   * Maximum files in one send: 10.
   */
  public static readonly maximumAttachments: number;
  /**
   * The effort levels from lowest to highest, as the providers name them, for ordering levels gathered from several models; a level not in it comes after them.
   */
  public static readonly effortLevelOrder: readonly string[];
  /**
   * Maximum raw bytes per file: 100 MiB.
   */
  public static readonly maximumAttachmentBytes: number;
  /**
   * Maximum bytes per native image: 10 MiB.
   */
  public static readonly maximumAttachmentImageBytes: number;
  /**
   * Maximum bytes AttachmentRead returns: 12 MiB less 64 KiB, so the base64 answer and its envelope fit one 16 MiB protocol frame.
   */
  public static readonly maximumAttachmentReadBytes: number;
  /**
   * The message JSON property holding the sizes its linked and written pictures show at.
   */
  public static readonly pictureSizesField: string;
  /**
   * The most picture sizes a message keeps.
   */
  public static readonly maximumPictureSizes: number;
  /**
   * How long a file share TeamRun asks Noldova Desktop for lives, ten minutes, the longest it allows; a copy shared for WrittenImageShare stays
   * at least that long after its last share.
   */
  public static readonly fileShareLifetime: number;
  /**
   * PNG, JPEG, GIF and WebP MIME types accepted for native image input.
   */
  public static readonly attachmentImageMediaTypes: readonly string[];

  /**
   * The maximumPreviewTitleLength protocol value.
   */
  public static readonly maximumPreviewTitleLength: number;
  /**
   * The previewField protocol value.
   */
  public static readonly previewField: string;
  /**
   * The awaitedField protocol value.
   */
  public static readonly awaitedField: string;
  /**
   * The chatStartedField protocol value.
   */
  public static readonly chatStartedField: string;
  /**
   * The filesField protocol value.
   */
  public static readonly filesField: string;
  /**
   * The emptyTextsField protocol value.
   */
  public static readonly emptyTextsField: string;
  /**
   * The repliesField protocol value.
   */
  public static readonly repliesField: string;
  /**
   * The additionsField protocol value.
   */
  public static readonly additionsField: string;
  /**
   * The deletionsField protocol value.
   */
  public static readonly deletionsField: string;
  /**
   * The hasDiffField protocol value.
   */
  public static readonly hasDiffField: string;
  /**
   * The imageGenerationItemType protocol value.
   */
  public static readonly imageGenerationItemType: string;
  /**
   * The itemTypeField protocol value.
   */
  public static readonly itemTypeField: string;
  /**
   * The workingTreeSource protocol value.
   */
  public static readonly workingTreeSource: string;
  /**
   * Lines kept of a diff Core reports: a working-tree diff with this many lines and no line separator at its end was cut.
   */
  public static readonly maximumDiffLines: number;
  /**
   * The handOffSource protocol value: the `source` of the note that a chain of teammate hand-offs stopped at the limit.
   */
  public static readonly handOffSource: string;
  /**
   * The usageHandOffSource protocol value: the `source` of the note that ends a reply that ran no turn because its teammate was out of usage, handed off or not.
   */
  public static readonly usageHandOffSource: string;
  /**
   * The handedOffField protocol value: the payload field of that note which says whether another teammate took the turn.
   */
  public static readonly handedOffField: string;
  /**
   * The chatWakeSource protocol value: the `source` of the message a chat's wake posts when the work it sent to another chat ends, whose text is what its teammate reads.
   */
  public static readonly chatWakeSource: string;
  /**
   * The steeredIntoField protocol value: the payload field of a message sent into a running reply that names that reply.
   */
  public static readonly steeredIntoField: string;
  /**
   * The steeredField protocol value: the payload field of a message from another chat that says the person steered it while it waited for its turn.
   */
  public static readonly steeredField: string;
  /**
   * The payload field of a reply's text that `PersonAnswer` added, `true`: the answer to a message the person sent into it: `answersPerson`.
   */
  public static readonly answersPersonField: string;
  /**
   * The payload field of the note on a waiting reply that never ran, because a running reply read its message, that names that reply: `readBy`.
   */
  public static readonly readByField: string;
  /**
   * Name of a send result's field that says where an urgent message went: `urgentDelivery`.
   */
  public static readonly urgentDeliveryField: string;
  /**
   * The wakeSourceMessageField protocol value: the payload field of a message a chat's wake posts that names the message the wake was asked for by.
   */
  public static readonly wakeSourceMessageField: string;
  /**
   * The wakeSource protocol value: the `source` of the note at the top of a reply that the end of a background task started.
   */
  public static readonly wakeSource: string;
  /**
   * The paragraphSeparator protocol value: what stands between the texts of one reply joined into one.
   */
  public static readonly paragraphSeparator: string;
  /**
   * The wakeReceivedSource protocol value: the `source` of the note at the top of a reply that a chat's wake started, which names the chat and its replies for the person.
   */
  public static readonly wakeReceivedSource: string;
  /**
   * The memberSettingsSource protocol value: the `source` of the note a chat's model, effort and speed for a teammate posts as the chat's line,
   * whose payload names the teammate by `teammateId` and `teammateName`, the teammate that set them by `byTeammateId` and `byName`, both `null`
   * for the person, and the values set as `settings`, `null` when they were cleared. `names` has the set model's, effort's and speed's names as
   * the person sees them, and `provider`, on a change of provider, the one the teammate uses there now, `null` for its own.
   * `defaultOf` has the chat's provider when the teammate went back to that provider's default model.
   */
  public static readonly memberSettingsSource: string;
  /**
   * The planPassingSources protocol values: the `source` of each of TeamRun's own notes after which a plan still waits for the person's approval.
   */
  public static readonly planPassingSources: readonly string[];
  /**
   * The sessionResetSource protocol value: the `source` of the note a session reset posts as the chat's divider, whose payload names the
   * teammate whose session was reset by `teammateId`, `null` for the chat's default teammate, and `teammateName`, and the teammate that reset it
   * by `byTeammateId` and `byName`, both `null` for the person.
   */
  public static readonly sessionResetSource: string;
  /**
   * The sessionChangedSource protocol value: the `source` of the note that says why a teammate's next reply in a chat doesn't go on in its last
   * session there: its own provider changed, that provider's profile folder or server address changed, or it took over a chat that had no
   * teammate. Its payload names the teammate by `teammateId` and `teammateName`.
   */
  public static readonly sessionChangedSource: string;
  /**
   * The wentAheadSource protocol value: the `source` of the note that tells a reply waits on the person while later replies in its chat go ahead.
   * In a manager's chat it's TeamRun's own message, whose payload names the waiting reply by `messageId`, its chat by `chatId` and its teammate by
   * `teammateName`; a note written before 0.0.28 names the chat alone.
   */
  public static readonly wentAheadSource: string;
  /**
   * The sessionCompactedSource protocol value: the `source` of the note TeamRun writes when it compacts a teammate's session itself, as the chat's
   * divider after a turn or as the answer of the reply to `/compact`, whose payload names the teammate by `teammateId`, `null` for the chat's default
   * teammate, and `teammateName`, the last message and the time its summary covers by `throughSequence` and `throughAt`, and the summary by
   * `summary`; all three are `null` when the compaction failed, and the note's text then says why.
   */
  public static readonly sessionCompactedSource: string;
  /**
   * The throughSequence protocol field: in a compaction's divider, the sequence of the last message its summary covers.
   */
  public static readonly throughSequenceField: string;
  /**
   * The throughAt protocol field: in a compaction's divider, when the last message its summary covers was written.
   */
  public static readonly throughAtField: string;
  /**
   * The newSession protocol field: in a compaction's divider, `true` when TeamRun couldn't rewrite the tool's session, so the next turn starts a new
   * session from the summary.
   */
  public static readonly newSessionField: string;
  /**
   * The byTeammateId protocol field: in a session reset's divider, the id of the teammate that reset, or `null` for the person.
   */
  public static readonly byTeammateIdField: string;
  /**
   * The byName protocol field: in a session reset's divider, the name of the teammate that reset, or `null` for the person.
   */
  public static readonly byNameField: string;
  /**
   * Name of the field carrying the ID of the chat a wake came from: `wakeChatId`.
   */
  public static readonly wakeChatField: string;
  /**
   * Name of the field carrying a wake's replies for the person, each with its teammate's `name`, its `status` and its `text` or null: `wakeReplies`.
   */
  public static readonly wakeRepliesField: string;
  /**
   * Name of the field carrying the ID of the reply a chat's wake started: `wakeReplyId`.
   */
  public static readonly wakeReplyField: string;
  /**
   * Name of the field carrying the message sender a wake returned this answer to: `replyTo`.
   */
  public static readonly replyToField: string;
  /**
   * Name of the field saying why a chat's wake brought no replies back, `lost` or `chatDeleted`, absent when they came back: `wakeEnd`.
   */
  public static readonly wakeEndField: string;
  /**
   * Name of the field carrying, for a sub-agent's or background command's wake, what the person sees of it: its `kind`, `subAgent` or
   * `command`, its `name`, how it `ending`, in words without IDs, or null while it never ended, and its result `text` or null: `wakeTask`.
   * A reminder's wake has the `kind` `reminder`, the time it was due as its `name`, why it started no reply, or null, as its `ending`,
   * and the reminder itself as its `text`.
   */
  public static readonly wakeTaskField: string;
  public static readonly wakeTasksField: string;
  /**
   * Name of the field carrying, for one wake that folds the replies a restart cut in several chats, each chat's `wakeChatId`, the `count` of
   * replies cut there and its `wakeEnd`, `lost` or `chatDeleted`: `wakeChats`.
   */
  public static readonly wakeChatsField: string;
  /**
   * The `kind` of a sub-agent's wake in `wakeTask`: `subAgent`.
   */
  public static readonly wakeSubAgentTask: string;
  /**
   * The `kind` of a background command's wake in `wakeTask`: `command`.
   */
  public static readonly wakeCommandTask: string;
  /**
   * The `kind` of the wake of a reminder a teammate set for itself in `wakeTask`: `reminder`.
   */
  public static readonly wakeReminderTask: string;
  /**
   * The `kind` in `wakeTask` of the wake that tells a teammate that a line in its reply reached no one: `unreached`. Its `name` holds the names the line
   * was for, and its `teammateName` the teammate that wrote it.
   */
  public static readonly wakeUnreachedTask: string;
  /**
   * Name of the field carrying how a sub-agent or background command ended, in words: `ending`.
   */
  public static readonly endingField: string;
  /**
   * Name of the field carrying the id of the stop that ended a wake's reply, the same for each reply one stop ended: `stop`.
   */
  public static readonly stopField: string;
  /**
   * Name of the field carrying the name of the teammate that stopped a wake's reply, or null for the person: `stoppedBy`.
   */
  public static readonly stoppedByField: string;
  /**
   * Name of the field carrying the start of the message a wake's unfinished reply was for: `asked`.
   */
  public static readonly askedField: string;
  /**
   * Name of the field that marks a wake's reply that ended before it read its message: `unread`.
   */
  public static readonly unreadField: string;
  /**
   * The `wakeEnd` of a wake TeamRun lost by restarting before the work it sent ended: `lost`.
   */
  public static readonly wakeLostEnd: string;
  /**
   * The `wakeEnd` of a wake whose chat was deleted before the work sent there ended: `chatDeleted`.
   */
  public static readonly wakeChatDeletedEnd: string;
  /**
   * The `wakeEnd` of a reminder that is shown in its chat without starting a reply: `notStarted`.
   */
  public static readonly wakeNotStartedEnd: string;
  /**
   * The `ending` in `wakeTask` of an `unreached` wake that names a teammate that work was handed to and that didn't start: `unanswered`.
   */
  public static readonly wakeUnansweredEnd: string;
  /**
   * The fixed opening of the text of a chat's wake TeamRun lost by restarting, which tells such a wake stored without a `wakeEnd` apart.
   */
  public static readonly wakeLostOpening: string;
  /**
   * The fixed opening of the text of a chat's wake whose chat was deleted, which tells such a wake stored without a `wakeEnd` apart.
   */
  public static readonly wakeChatDeletedOpening: string;
  /**
   * The fixed opening of the text of a background command's wake TeamRun lost by restarting, which tells such a wake stored without a view apart.
   */
  public static readonly wakeCommandLostOpening: string;
  /**
   * The fixed opening of the text of a sub-agent's wake TeamRun lost by restarting, which tells such a wake stored without a view apart.
   */
  public static readonly wakeSubAgentLostOpening: string;
  /**
   * The resumeSource protocol value: the `source` of the note that a provider could not resume a chat's native session and started a fresh one.
   */
  public static readonly resumeSource: string;
  /**
   * The changesNoteField protocol value: the payload field, `true`, of a working-tree note the Changes panel lists, such as the note that a reply's
   * commands ran outside the chat's folder.
   */
  public static readonly changesNoteField: string;
  /**
   * The partialEvidenceField protocol value: the payload field, `true`, of a reply's note that its changes details may not list every file it changed.
   */
  public static readonly partialEvidenceField: string;
  /**
   * The checkpointReasonField protocol value: the payload field of the note that no checkpoint was taken before a reply, holding why, such as
   * `checkpointTooLargeReason`, another capture outcome of the checkpoints module, or `Failed`.
   */
  public static readonly checkpointReasonField: string;
  /**
   * The repeatedNoteField protocol value: the payload field, `true`, of a note that only repeats the note of the chat's earlier reply, so the Changes
   * panel doesn't show it again.
   */
  public static readonly repeatedNoteField: string;
  /**
   * The checkpointTooLargeReason protocol value: the reason of a note that the chat's folder was too large to checkpoint.
   */
  public static readonly checkpointTooLargeReason: string;
  /**
   * The scratchRootField protocol value: the payload field of a reply's file change detail that names its chat's scratch folder, the folder for the
   * teammate's own temporary files, whose files the reply's files card and the Changes panel leave out.
   */
  public static readonly scratchRootField: string;
  /**
   * The writesField protocol value: the payload field of a command step that lists the files its command names as written, as the command
   * gives them, relative to the folder it ran in or absolute.
   */
  public static readonly writesField: string;
  /**
   * The unnamedWritesField protocol value: the payload field of a command step that lists the folders, relative to the folder the command
   * ran in or absolute, where it ran something that may write files it doesn't name.
   */
  public static readonly unnamedWritesField: string;
  /**
   * The outputWritesField protocol value: the payload field of a command step that lists the files, given like its writes, that the command
   * sends its own output to, through a redirect or `tee`, rather than changing them some other way.
   */
  public static readonly outputWritesField: string;
  /**
   * The commandOutputField protocol value: the field, `true`, of a working-tree change whose file a command of the reply sent its own
   * output to, which the reply's edited-files card leaves out and the Changes panel still lists.
   */
  public static readonly commandOutputField: string;
  /**
   * The texts of the notes that replies stored before TeamRun stopped writing them say when they were cancelled; a cancelled reply's note
   * with one of these texts is its status, not a step.
   */
  public static readonly cancelledReplyNotes: readonly string[];
  /**
   * The sourceField protocol value.
   */
  public static readonly sourceField: string;
  /**
   * The isErrorField protocol value.
   */
  public static readonly isErrorField: string;
  /**
   * Name of the field a provider sets to `true` on a step the person denied: `denied`.
   */
  public static readonly deniedField: string;
  /**
   * Name of the field a provider sets on a call's result, or on a step that carries its own result, to record that the call moved to the background: `detached`.
   * It holds the last state the provider reported: `false` only when the call's end was recorded there, and `true` otherwise.
   * `true` alone doesn't say that the call still runs, since its end may never have been recorded.
   */
  public static readonly detachedField: string;
  /**
   * Name of the field that says why a steered message still waits: `hold`.
   */
  public static readonly holdField: string;
  /**
   * The toolUseIdField protocol value.
   */
  public static readonly toolUseIdField: string;
  /**
   * Name of a command step's field saying its provider offers to move the running command to the background: `movable`.
   */
  public static readonly movableField: string;
  /**
   * Name of a command move note's field naming the moved command's tool call, kept apart from `toolUseId` so the note is never taken as
   * the command's result: `movedToolUseId`.
   */
  public static readonly movedToolUseIdField: string;
  /**
   * Name of a command move result's field listing the commands that moved, and of a scratch folder's cleaning listing the items: `moved`.
   */
  public static readonly movedField: string;
  /**
   * Name of the field listing the items the system's trash didn't take: `refused`.
   */
  public static readonly refusedField: string;
  /**
   * Name of the field listing the names of a scratch folder's items: `names`.
   */
  public static readonly namesField: string;
  /**
   * Name of the field with the provider whose default model a teammate went back to in a chat: `defaultOf`.
   */
  public static readonly defaultOfField: string;
  /**
   * Name of a scratch folder's field listing its items: `items`.
   */
  public static readonly itemsField: string;
  /**
   * Name of a scratch folder's field that says whether it is there: `exists`.
   */
  public static readonly existsField: string;
  /**
   * Name of the cleanup rules' field that says whether they clean unused chats: `cleansUnused`.
   */
  public static readonly cleansUnusedField: string;
  /**
   * Name of the cleanup rules' field with the days after which a chat counts as unused: `unusedDays`.
   */
  public static readonly unusedDaysField: string;
  /**
   * Name of the cleanup rules' field that says whether they limit the total size: `limitsTotal`.
   */
  public static readonly limitsTotalField: string;
  /**
   * Name of the cleanup rules' field with the total size in gigabytes: `totalGigabytes`.
   */
  public static readonly totalGigabytesField: string;
  /**
   * Name of the cleanup rules' field that says whether they are followed once a day: `isAutomatic`.
   */
  public static readonly isAutomaticField: string;
  /**
   * Name of the field listing the chats to clean: `chats`.
   */
  public static readonly chatsField: string;
  /**
   * Name of a cleaning's field with the number of chats cleaned: `cleaned`.
   */
  public static readonly cleanedField: string;
  /**
   * Name of a cleaning's field with the number of chats left as they were or cleaned only in part: `kept`.
   */
  public static readonly keptField: string;
  /**
   * The days after which a chat counts as unused until the person chooses: 30.
   */
  public static readonly scratchRuleDays: number;
  /**
   * The total size in gigabytes until the person chooses: 30.
   */
  public static readonly scratchRuleGigabytes: number;
  /**
   * Name of a command move result's field listing the commands that had already ended: `ended`.
   */
  public static readonly endedField: string;
  /**
   * Name of a command move result's field listing the commands the provider couldn't move, each with its reason: `failed`.
   */
  public static readonly failedField: string;
  /**
   * Name of a command move result's field listing the commands another move had already taken: `skipped`.
   */
  public static readonly skippedField: string;
  /**
   * Name of a command move result's field listing the moved commands whose note TeamRun couldn't save: `unrecorded`.
   */
  public static readonly unrecordedField: string;
  /**
   * Name of a command move result's field telling whether the move stopped before it reached every command: `interrupted`.
   */
  public static readonly interruptedField: string;
  /**
   * The moveKind protocol value.
   */
  public static readonly moveKind: string;
  /**
   * The jsonObjectStart protocol value.
   */
  public static readonly jsonObjectStart: string;
  /**
   * The typeField protocol value.
   */
  public static readonly typeField: string;
  /**
   * The earlierPathsField protocol value.
   */
  public static readonly earlierPathsField: string;
  /**
   * The pastField protocol value.
   */
  public static readonly pastField: string;
  /**
   * The birthField protocol value.
   */
  public static readonly birthField: string;
  /**
   * The originsField protocol value.
   */
  public static readonly originsField: string;
  /**
   * The replacedField protocol value.
   */
  public static readonly replacedField: string;
  /**
   * The touchedField protocol value.
   */
  public static readonly touchedField: string;
  /**
   * The newFileMark protocol value.
   */
  public static readonly newFileMark: string;
  /**
   * The movePathField protocol value.
   */
  public static readonly movePathField: string;
  /**
   * The diffContextPrefix protocol value.
   */
  public static readonly diffContextPrefix: string;
  /**
   * The diffRemovedPrefix protocol value.
   */
  public static readonly diffRemovedPrefix: string;
  /**
   * The diffAddedPrefix protocol value.
   */
  public static readonly diffAddedPrefix: string;
  /**
   * The diffHunkPrefix protocol value.
   */
  public static readonly diffHunkPrefix: string;

  /**
   * The diffHunkPattern protocol value, whose groups are the marks of a hunk's header, its old ranges and its new line count.
   * A merge's combined diff has one mark more than it has parents, and one old range for each parent.
   */
  public static readonly diffHunkPattern: RegExp;

  /**
   * The diffOldRangePattern protocol value, which finds each old range of a hunk's header, with its line count as the group.
   */
  public static readonly diffOldRangePattern: RegExp;
  /**
   * The diffRemovedFilePrefix protocol value.
   */
  public static readonly diffRemovedFilePrefix: string;
  /**
   * The diffAddedFilePrefix protocol value.
   */
  public static readonly diffAddedFilePrefix: string;
  /**
   * The lineSeparator protocol value.
   */
  public static readonly lineSeparator: string;
  /**
   * The contentField protocol value.
   */
  public static readonly contentField: string;
  /**
   * The addKind protocol value.
   */
  public static readonly addKind: string;
  /**
   * The writeTool protocol value.
   */
  public static readonly writeTool: string;
  /**
   * The editsField protocol value.
   */
  public static readonly editsField: string;
  /**
   * The multiEditTool protocol value.
   */
  public static readonly multiEditTool: string;
  /**
   * The newStringField protocol value.
   */
  public static readonly newStringField: string;
  /**
   * The oldStringField protocol value.
   */
  public static readonly oldStringField: string;
  /**
   * The updateKind protocol value.
   */
  public static readonly updateKind: string;
  /**
   * The editTool protocol value.
   */
  public static readonly editTool: string;
  /**
   * The filePathField protocol value.
   */
  public static readonly filePathField: string;
  /**
   * The notebookEditTool protocol value: Claude's tool that changes one cell of a Jupyter notebook.
   */
  public static readonly notebookEditTool: string;
  /**
   * The notebookPathField protocol value: the input field that names the notebook a NotebookEdit changes.
   */
  public static readonly notebookPathField: string;
  /**
   * The newSourceField protocol value: the input field that holds a NotebookEdit's new cell source.
   */
  public static readonly newSourceField: string;
  /**
   * The editModeField protocol value: the input field that says whether a NotebookEdit replaces, inserts or deletes its cell.
   */
  public static readonly editModeField: string;
  /**
   * The deleteEditMode protocol value: the edit mode of a NotebookEdit that deletes its cell.
   */
  public static readonly deleteEditMode: string;
  /**
   * The inputField protocol value.
   */
  public static readonly inputField: string;
  /**
   * The toolField protocol value.
   */
  public static readonly toolField: string;
  public static readonly servedToolField: string;
  public static readonly servedInputField: string;
  /** Matches a command echoed with a prompt, tool name or quotation marks in a step title. */
  public static readonly commandTitleWrapper: RegExp;
  /**
   * The shellCommandField protocol value: the payload field of a command step that holds the command it runs, as the person reads it.
   */
  public static readonly shellCommandField: string;
  /**
   * The shellLanguageField protocol value: the payload field of a command step that names its command's language for coloring, `bash`, `powershell` or `bat`.
   */
  public static readonly shellLanguageField: string;
  /**
   * The shellOutputField protocol value: the payload field of a command step whose output comes in its own text, holding that output alone.
   */
  public static readonly shellOutputField: string;
  /**
   * The shellOutputLanguageField protocol value: the payload field of a command step that only prints one file or a range of it, naming the file's extension, such as `ts`, for coloring its output.
   */
  public static readonly shellOutputLanguageField: string;
  /**
   * The shortest command output, in characters, that a detail read from JSON holds once, in its text: 256. A shorter one costs less
   * as its own copy.
   */
  public static readonly sharedOutputMinimumLength: number;
  /**
   * The readOutputLanguageField protocol value: the payload field of a file-read tool's step, naming the read file's extension, such as `ts`, for coloring its output.
   */
  public static readonly readOutputLanguageField: string;
  /**
   * The readOutputNumberedField protocol value: the payload field of a file-read tool's step, true when its output starts each line with the line's number.
   */
  public static readonly readOutputNumberedField: string;
  /**
   * The patchField protocol value: the payload field of an edit tool's result step, its unified diff with each hunk's real line numbers, when the
   * provider gives one.
   */
  public static readonly patchField: string;
  /**
   * The patchedTools protocol value: the Claude Code tools whose result step may carry a patch, Edit, MultiEdit and Write.
   */
  public static readonly patchedTools: readonly string[];
  /**
   * The writingTools protocol value: the Claude Code tools whose input names the file they write, the patched ones and NotebookEdit.
   */
  public static readonly writingTools: readonly string[];
  /**
   * The newFilePatchStart protocol value: how a patch that makes a file starts, its first hunk with no old lines.
   */
  public static readonly newFilePatchStart: string;
  /**
   * The clipsField protocol value: a detail's field listing its values cut to a preview.
   */
  public static readonly clipsField: string;
  /**
   * The cutsField protocol value: an item's field listing, by JSON path and full count, the arrays under its `payload`, then its objects'
   * fields, cut from the end because the item was still over its length with every string clipped; what was cut is not read back.
   */
  public static readonly cutsField: string;
  /**
   * The longest value, in characters of its JSON text, that crosses a frame whole; a longer one crosses as a preview and a `ContentClip`.
   */
  public static readonly contentClipLength: number;
  /**
   * The length of a clipped value's preview.
   */
  public static readonly contentPreviewLength: number;
  /**
   * The length of a clipped value's preview when one value, such as a detail or an approval, is still over its length once every
   * value longer than `contentPreviewLength` is clipped: its next largest values are clipped to this many characters.
   */
  public static readonly contentShortPreviewLength: number;
  /**
   * The most characters one `MessageContentRead` range carries.
   */
  public static readonly contentRangeLength: number;
  /**
   * The most characters of JSON text one message page carries, beside its count limit; one message is always sent.
   */
  public static readonly messagePageLength: number;
  /**
   * The most nested levels a step's or an approval's payload keeps, which leaves room for the levels of the messages that carry it.
   */
  public static readonly payloadMaximumDepth: number;
  /** Holds, in the payload of a note that stands for an unreadable step or message, its saved JSON as text. */
  public static readonly storedJsonField: string;
  /**
   * Composes a written time's words in the person's own format, such as `at 3:00 PM` or `on Nov 12, 3:00 PM`.
   * @param time The time, with its date when it is on another day.
   * @param isSameDay Whether it is on the day the text was written.
   */
  public static formatWrittenTime(time: string, isSameDay: boolean): string;
  /**
   * The name the system gives its trash.
   * @param platform The system, as Node.js's `process.platform` or the browser's `navigator.platform` names it.
   */
  public static trashNameOf(platform: string): string;
  /** What stands where a value nests deeper than the levels kept. */
  public static formatNestedTooDeep(levels: number): string;
  /**
   * The protocol's frame cap, in characters.
   */
  public static readonly frameLength: number;
  /**
   * The lengthField protocol value: a clipped value's full length.
   */
  public static readonly lengthField: string;
  /**
   * The offsetField protocol value: where a ranged read starts.
   */
  public static readonly offsetField: string;
  /**
   * The isEndField protocol value: whether a range ends its value.
   */
  public static readonly isEndField: string;
  /**
   * The nextField protocol value: where the next range starts.
   */
  public static readonly nextField: string;
  /**
   * The root of a content path, `$`.
   */
  public static readonly contentPathRoot: string;
  /**
   * The escape before a quote or a backslash in a content path's key.
   */
  public static readonly contentPathEscape: string;
  /**
   * The characters of a key that a content path escapes: a quote and a backslash.
   */
  public static readonly contentPathSpecialPattern: RegExp;
  /**
   * An escaped character of a content path's key, with the character in its group.
   */
  public static readonly contentPathEscapedPattern: RegExp;
  /**
   * The quote around a content path's key.
   */
  public static readonly contentPathQuote: string;
  /**
   * What a content path's key starts with: a dot and a quote.
   */
  public static readonly contentPathKeyOpening: string;
  /**
   * What a content path's index starts with.
   */
  public static readonly contentPathIndexOpening: string;
  /**
   * What a content path's index ends with.
   */
  public static readonly contentPathIndexClosing: string;
  /**
   * A character that isn't a digit.
   */
  public static readonly notDigitPattern: RegExp;
  /**
   * The message for a cut range whose value is neither an array nor an object.
   */
  public static readonly invalidCutRangeValue: string;
  /**
   * The message for a content path that isn't one.
   */
  public static readonly invalidContentPath: string;
  /**
   * Formats one key of a content path, such as `."output"`.
   *
   * @param key The key, without a quote or an escape.
   * @returns The key's part of the path.
   */
  public static formatContentPathKey(key: string): string;
  /**
   * Formats one index of a content path, such as `[2]`.
   *
   * @param index The index.
   * @returns The index's part of the path.
   */
  public static formatContentPathIndex(index: number): string;
  /**
   * The diffField protocol value.
   */
  public static readonly diffField: string;
  /**
   * The pathField protocol value.
   */
  public static readonly pathField: string;
  /**
   * The pathsField protocol value.
   */
  public static readonly pathsField: string;
  /**
   * The clickedField protocol value.
   */
  public static readonly clickedField: string;
  /**
   * The changesField protocol value.
   */
  public static readonly changesField: string;
  /**
   * The deleteKind protocol value.
   */
  public static readonly deleteKind: string;
  /**
   * The savedPathField protocol value.
   */
  public static readonly savedPathField: string;
  /**
   * The imageDataField protocol value.
   */
  public static readonly imageDataField: string;
  /**
   * The payload field a provider sets to `true` on a step that only reads, searches or lists, such as a Codex command whose every
   * action Codex parsed is a read, a listing or a search.
   */
  public static readonly readOnlyField: string;
  /**
   * The JSON field of whether a provider mode makes file edits without asking.
   */
  public static readonly editsUnaskedField: string;
  /**
   * The JSON field of whether a provider mode is one TeamRun knows asks before file edits.
   */
  public static readonly asksBeforeEditsField: string;
  /**
   * The payload `tool` names of steps that only read, search or fetch: Claude Code's reading tools.
   */
  public static readonly readingTools: readonly string[];
  /**
   * The Agent Client Protocol's read, search and fetch tool kinds, which a step's payload `tool` names only on a step with a
   * {@link acpToolCallIdField}.
   */
  public static readonly acpReadingKinds: readonly string[];
  /**
   * The payload field that holds an Agent Client Protocol tool call's id, which only an Agent Client Protocol step carries.
   */
  public static readonly acpToolCallIdField: string;
  /**
   * Matches a path that ends in an image kind's extension.
   */
  public static readonly writtenImagePathPattern: RegExp;
  /**
   * Finds absolute paths to image files within a reply's text.
   */
  public static readonly writtenImagePathSearch: RegExp;
  /**
   * The backslash protocol value.
   */
  public static readonly backslash: string;
  /**
   * The slash protocol value.
   */
  public static readonly slash: string;
  /**
   * Matches a path's trailing slashes.
   */
  public static readonly trailingSlashesPattern: RegExp;
  /**
   * Name of a message shape's longest line: `personLineLength`.
   */
  public static readonly personLineLengthField: string;
  /**
   * The beforeSequenceField protocol value.
   */
  public static readonly beforeSequenceField: string;
  /**
   * The kindsField protocol value.
   */
  public static readonly kindsField: string;
  /**
   * The messagesField protocol value.
   */
  public static readonly messagesField: string;
  /**
   * The hasEarlierField protocol value.
   */
  public static readonly hasEarlierField: string;
  /**
   * The hasLaterField protocol value.
   */
  public static readonly hasLaterField: string;
  /**
   * The isSendingField protocol value.
   */
  public static readonly isSendingField: string;
  /**
   * The unsentOnlyField protocol value.
   */
  public static readonly unsentOnlyField: string;
  /**
   * The isShownField protocol value.
   */
  public static readonly isShownField: string;
  /**
   * The helpersOnlyField protocol value.
   */
  public static readonly helpersOnlyField: string;
  /**
   * The ranCommandsField protocol value.
   */
  public static readonly ranCommandsField: string;
  /**
   * The hasUnreadableField protocol value.
   */
  public static readonly hasUnreadableField: string;
  /**
   * The countField protocol value.
   */
  public static readonly countField: string;
  /**
   * The maximumPageSize protocol value.
   */
  public static readonly maximumPageSize: number;
  /**
   * The most messages a page that folds replies may ask for.
   */
  public static readonly maximumFoldedPageSize: number;
  /**
   * The pageCursorsMismatch protocol value.
   */
  public static readonly pageCursorsMismatch: string;

  /**
   * The protocol version this package implements as `major.minor` text, stamped by the build from
   * the root manifest's `teamrun.protocolVersion`. A `0` major means pre-release.
   */
  public static readonly protocolVersion: string;
  /**
   * The first Claude Code version that reads its API key on file descriptor 3, for the provider adapter and the window's note that a key goes through
   * the helper below it.
   */
  public static readonly claudeKeyDescriptorVersion: string;
  /** `claudeKeyDescriptorVersion`'s major, minor and patch: 2, 1 and 300. */
  public static readonly claudeKeyDescriptorParts: readonly number[];
  /** The first `major.minor.patch` in a Claude Code version output, with its prerelease when it has one. */
  public static readonly claudeVersionPattern: RegExp;
  /**
   * Separator between the parts of a protocol version: `.`.
   */
  public static readonly versionSeparator: string;
  /**
   * Decimal major/minor text pattern; the parser requires the match to cover the entire input.
   */
  public static readonly versionTextPattern: RegExp;
  /**
   * Name of the field that carries a message's `WireMessageKind`, a provider kind's id, or another kind: `kind`.
   */
  public static readonly kindField: string;
  /** The wire field with when the daily backups stopped. */
  public static readonly stoppedSinceField: string;
  /**
   * Name of the field that correlates requests and responses: `id`.
   */
  public static readonly idField: string;
  /**
   * Name of the hello's version field: `version`.
   */
  public static readonly versionField: string;
  /**
   * Name of a provider tool's found field: `found`.
   */
  public static readonly foundField: string;
  /**
   * Name of a provider tool's install command field: `installCommand`.
   */
  public static readonly installCommandField: string;
  /**
   * Name of a provider tool's subscribe page field: `subscribeUrl`.
   */
  public static readonly subscribeUrlField: string;
  /**
   * Name of the first launch's finished time field: `finishedAt`.
   */
  public static readonly finishedAtField: string;
  /**
   * Name of a protocol version's major field: `major`.
   */
  public static readonly majorField: string;
  /**
   * Name of a protocol version's minor field: `minor`.
   */
  public static readonly minorField: string;
  /**
   * Name of the hello's token field: `token`.
   */
  public static readonly tokenField: string;
  /**
   * Name of the hello's client field: `client`.
   */
  public static readonly clientField: string;
  /**
   * Name of a request's method field: `method`.
   */
  public static readonly methodField: string;
  /**
   * Name of an error's message field: `message`.
   */
  public static readonly messageField: string;
  /**
   * Name of an error's detail field: `detail`.
   */
  public static readonly detailField: string;
  /**
   * Name of an event's name field: `name`.
   */
  public static readonly nameField: string;
  /**
   * Name of the field that carries a request's parameters, a response's result, or an event's
   * payload: `payload`.
   */
  public static readonly payloadField: string;
  /**
   * Name of the response field that carries the failure's info: `info`.
   */
  public static readonly infoField: string;
  /**
   * Name of the info field that carries the failure's arguments: `arguments`.
   */
  public static readonly argumentsField: string;
  /**
   * Path reported for a response's payload when a reader rejects it: `$.payload`.
   */
  public static readonly payloadPath: string;
  /**
   * Name of the creation timestamp field of a model: `createdAt`.
   */
  public static readonly createdAtField: string;
  /**
   * Name of a message detail's field naming the sub-agent detail it belongs to: `parentSequence`.
   */
  public static readonly parentSequenceField: string;
  /**
   * Name of a sub-agent's field saying whether it runs in the background: `isBackground`.
   */
  public static readonly isBackgroundField: string;
  public static readonly isTeamRunField: string;
  /**
   * Name of a sub-agent's field naming the teammate that runs it, and of the start parameter that names it: `teammate`.
   */
  public static readonly teammateField: string;
  /**
   * Name of a sub-agent's field naming the teammate's own mode when TeamRun ran it in a lower one: `cappedFrom`.
   */
  public static readonly cappedFromField: string;
  /**
   * Name of a sub-agent's field counting its tool calls: `toolUses`.
   */
  public static readonly toolUsesField: string;
  /**
   * Name of a sub-agent's field counting its tokens: `tokens`.
   */
  public static readonly tokensField: string;
  /**
   * Name of a sub-agent's field giving how long it has run, in milliseconds: `durationMs`.
   */
  public static readonly durationMsField: string;
  /**
   * Name of the last-update timestamp field of a model: `updatedAt`.
   */
  public static readonly updatedAtField: string;
  /** Name of a department's leader field: `leaderId`. */
  public static readonly leaderIdField: string;
  /** Name of a department's order field among its siblings: `order`. */
  public static readonly orderField: string;
  /** Name of a department id field: `departmentId`. */
  public static readonly departmentIdField: string;
  /** Name of an organization's departments field: `departments`. */
  public static readonly departmentsField: string;
  /** Name of a department's or placement's parent field: `parent`. */
  public static readonly parentField: string;
  /** Name of a department's node type id field: `typeId`. */
  public static readonly typeIdField: string;
  /** Name of an organization's node types field: `nodeTypes`. */
  public static readonly nodeTypesField: string;
  /** Name of a node type's icon field: `icon`. */
  public static readonly iconField: string;
  /** Name of a node type's color field: `color`. */
  public static readonly colorField: string;
  /** Why a node type name is refused: it isn't 1 to 100 characters on one line, or is only spaces. */
  public static readonly invalidNodeTypeName: string;
  /** What a node type's icon may be: a Material Symbols name of 1 to 64 lowercase letters, digits or underscores. */
  public static readonly nodeTypeIconPattern: RegExp;
  /** Why a node type's icon is refused. */
  public static readonly invalidNodeTypeIcon: string;
  /** The kit colors a new node type takes by default, in order: blue, teal, green, amber, orange, red, magenta and purple. */
  public static readonly nodeTypePalette: readonly string[];
  /** What a node type's color may be: a kit color's name, or a #rrggbb color in lowercase. */
  public static readonly nodeTypeColorPattern: RegExp;
  /** Why a node type's color is refused. */
  public static readonly invalidNodeTypeColor: string;
  /** Why an organization with two node types of one id or one name, ignoring case, is refused. */
  public static readonly duplicateNodeType: string;
  /** Why a department whose type isn't one of its organization's node types is refused. */
  public static readonly unknownNodeType: string;
  /** Why a node type update that changes nothing is refused. */
  public static readonly emptyNodeTypeUpdate: string;
  /** Why deleting a node type that a department has is refused. */
  public static readonly nodeTypeInUse: string;
  /** Name of an organization's placements field: `placements`. */
  public static readonly placementsField: string;
  /** What a department name may be: 1 to 100 characters with no line break or other control character. */
  public static readonly departmentNamePattern: RegExp;
  /** Why a department name is refused: it is blank, longer than 100 characters, or holds a line break or other control character. */
  public static readonly invalidDepartmentName: string;
  /** Why a department's order is refused: it isn't a whole number from 0. */
  public static readonly invalidDepartmentOrder: string;
  /** Why a department naming itself as its parent is refused. */
  public static readonly departmentOwnParent: string;
  /** Why a department update that changes nothing is refused. */
  public static readonly emptyOrganizationUpdate: string;
  public static readonly emptyDepartmentUpdate: string;
  /** Why an organization with two departments of one id is refused. */
  public static readonly duplicateDepartment: string;
  /** Why a parent that names no id for a teammate or department, or an id for the person, is refused. */
  public static readonly organizationParentIdRequired: string;
  /** Why a chat placed under the person is refused. */
  public static readonly chatPlaceUnderPerson: string;
  /** Why a teammate or department under itself, directly or through others, is refused. */
  public static readonly organizationNodeUnderItself: string;
  /** Why a place's order that isn't a whole number from 0 is refused. */
  public static readonly invalidOrganizationOrder: string;
  /** Why a parent that is neither the person, a placed teammate nor one of the organization's departments is refused. */
  public static readonly unknownOrganizationParent: string;
  /** Why an organization that places a teammate twice is refused. */
  public static readonly teammatePlacedTwice: string;
  /** Why an organization name that isn't 1 to 100 characters on one line is refused. */
  public static readonly invalidOrganizationName: string;
  /** Why a blank default folder is refused. */
  public static readonly blankOrganizationFolder: string;
  /** Why an organization's order in the list that isn't a whole number from 0 is refused. */
  public static readonly invalidOrganizationListOrder: string;
  /** The id of the organization every database starts with, "My organization". */
  public static readonly defaultOrganizationId: string;
  /** Why moving the person is refused. */
  public static readonly personCannotMove: string;
  /**
   * Name of a draft's revision field: `revision`.
   */
  public static readonly revisionField: string;
  /**
   * Name of the field listing a draft's files that are gone: `missing`.
   */
  public static readonly missingField: string;
  public static readonly stateField: string;
  public static readonly reasonField: string;
  /**
   * The attemptField protocol value.
   */
  public static readonly attemptField: string;
  /** Name of a shared MCP server unavailability's reason in a few words: `short`. */
  public static readonly shortField: string;
  public static readonly receivedField: string;
  public static readonly totalField: string;
  /**
   * Name of the field carrying the newer version an update would install: `update`.
   */
  public static readonly updateField: string;
  public static readonly cancellableField: string;
  /**
   * Name of the field carrying the program an install lacks: `missingTool`.
   */
  public static readonly missingToolField: string;
  /**
   * Name of a kind installation's path of a program found outside TeamRun's own install: `foundPath`.
   */
  public static readonly foundPathField: string;
  /**
   * Name of a tool's line on how its found copy updates: `updateHint`.
   */
  public static readonly updateHintField: string;
  /**
   * Name of a kind installation's notice about how TeamRun runs it: `notice`.
   */
  public static readonly noticeField: string;
  public static readonly waitsField: string;
  /**
   * Name of the message a send left waiting: `waiting`.
   */
  public static readonly waitingField: string;
  public static readonly updatedVersionField: string;
  /**
   * Name of a permission detail's field that marks it shown without its label: `isBare`.
   */
  public static readonly isBareField: string;
  /**
   * Name of a provider's label field: `label`.
   */
  public static readonly labelField: string;
  /**
   * Name of a permission detail's value field: `value`.
   */
  public static readonly valueField: string;
  /**
   * Name of a permission payload's requesting module field: `module`.
   */
  public static readonly moduleField: string;
  /**
   * Name of a permission payload's subject field: `subject`.
   */
  public static readonly subjectField: string;
  /**
   * Name of a permission payload's risk field: `risk`.
   */
  public static readonly riskField: string;
  /**
   * Name of a provider's profile directory field: `profileDir`.
   */
  public static readonly profileDirField: string;
  /**
   * Name of a provider's `AuthStatus` field: `authStatus`.
   */
  public static readonly authStatusField: string;
  /**
   * Name of a provider's identity field: `identity`.
   */
  public static readonly identityField: string;
  /**
   * Name of an observed harness version field: `harnessVersion`.
   */
  public static readonly harnessVersionField: string;
  public static readonly unavailableModelField: string;
  /**
   * Name of a provider's last-check timestamp field: `lastCheckedAt`.
   */
  public static readonly lastCheckedAtField: string;
  /**
   * Name of a provider's last-error field: `lastError`.
   */
  public static readonly lastErrorField: string;
  /**
   * Name of a provider identity's email field: `email`.
   */
  public static readonly emailField: string;
  /**
   * Name of a provider identity's plan field: `plan`.
   */
  public static readonly planField: string;
  /**
   * Name of a provider identity's organization field: `organization`.
   */
  public static readonly organizationField: string;
  /**
   * Name of a provider identity's authentication method field: `authMethod`.
   */
  public static readonly authMethodField: string;
  /**
   * Name of a provider identity's user name field: `userName`.
   */
  public static readonly userNameField: string;
  /**
   * The account line of a signed-in provider that reports neither an email nor a user name.
   */
  public static readonly accountNotReported: string;
  /**
   * Name of a project's root path field: `rootPath`.
   */
  public static readonly rootPathField: string;
  /**
   * Name of the field with what tells a folder from another one at its path: `mark`.
   */
  public static readonly markField: string;
  /**
   * Name of the field referencing a project: `projectId`.
   */
  public static readonly projectIdField: string;
  /**
   * Name of the field holding a project: `project`.
   */
  public static readonly projectField: string;
  /**
   * Name of the field saying whether a project's folder is missing, unreachable or no longer a
   * folder: `folderMissing`.
   */
  public static readonly folderMissingField: string;
  /**
   * Name of a title field: `title`.
   */
  public static readonly titleField: string;
  /**
   * Name of the field referencing a chat: `chatId`.
   */
  public static readonly chatIdField: string;
  /**
   * Name of the field naming the chat a message goes to: `toChatId`.
   */
  public static readonly toChatIdField: string;
  /**
   * Name of the field naming one send of a teammate's message: `sendId`.
   */
  public static readonly sendIdField: string;
  /**
   * Name of the field naming the chat a window shows: `shownChatId`.
   */
  public static readonly shownChatIdField: string;
  /**
   * Name of the field naming a window: `windowId`.
   */
  public static readonly windowIdField: string;
  /**
   * Name of the field holding Desktop's key of a window, which stays the same through its reloads and restarts: `windowKey`.
   */
  public static readonly windowKeyField: string;
  /**
   * Name of the field naming a panel request: `requestId`.
   */
  public static readonly requestIdField: string;
  /**
   * Name of the field naming a panel: `panel`.
   */
  public static readonly panelField: string;
  /**
   * Name of the field saying whether a panel opens: `open`.
   */
  public static readonly openField: string;
  /**
   * Name of the field saying whether the person focused the window: `focused`.
   */
  public static readonly focusedField: string;
  /**
   * Name of a message's position field: `sequence`.
   */
  public static readonly sequenceField: string;
  /**
   * Name of a message's `MessageAuthor` field: `author`.
   */
  public static readonly authorField: string;
  /**
   * Name of the field referencing the message a reply answers: `inReplyTo`.
   */
  public static readonly inReplyToField: string;
  /**
   * Name of a message's details field: `details`.
   */
  public static readonly detailsField: string;
  /**
   * Name of a provider message's provenance field: `provenance`.
   */
  public static readonly provenanceField: string;
  /**
   * Name of the field referencing a message: `messageId`.
   */
  public static readonly messageIdField: string;
  /**
   * Name of a reading position's distance field: `distance`.
   */
  public static readonly distanceField: string;
  /**
   * Name of a reading position save's positions field: `positions`.
   */
  public static readonly positionsField: string;
  /**
   * Name of a reading position save's cleared chats field: `cleared`.
   */
  public static readonly clearedField: string;
  /**
   * Name of a reading position save's dropped positions field: `dropped`.
   */
  public static readonly droppedField: string;
  /**
   * Name of a message's text field: `text`.
   */
  public static readonly textField: string;
  /**
   * Name of a plan step's active text field: `activeText`.
   */
  public static readonly activeTextField: string;
  /**
   * Name of a plan's steps field: `steps`.
   */
  public static readonly stepsField: string;
  /**
   * Name of a plan's explanation field: `explanation`.
   */
  public static readonly explanationField: string;
  /**
   * Name of the field saying the person refused a plan-mode plan: `rejected`.
   */
  public static readonly rejectedField: string;
  /**
   * Name of the field saying the person approved a plan-mode plan: `approved`.
   */
  public static readonly approvedField: string;
  /**
   * Name of the field referencing a provider: `providerId`.
   */
  public static readonly providerIdField: string;
  public static readonly resetIdField: string;
  public static readonly resetsField: string;
  public static readonly availableField: string;
  public static readonly knownField: string;
  public static readonly usageResetsInvalid: string;
  /**
   * Name of a provider field, by which a chat's reply settings mark a provider set in that chat: `provider`.
   */
  public static readonly providerField: string;
  /**
   * Name of the field saying whether a provider is enabled: `enabled`.
   */
  public static readonly enabledField: string;
  /**
   * Name of the field listing providers: `providerIds`.
   */
  public static readonly providerIdsField: string;
  /**
   * Name of a sign-in link's page field: `url`.
   */
  public static readonly urlField: string;
  /**
   * Name of a created pull request's host field: `host`.
   */
  public static readonly hostField: string;
  /**
   * Name of a created pull request's number field: `number`.
   */
  public static readonly numberField: string;
  /**
   * Name of a created pull request's branch field: `branch`.
   */
  public static readonly branchField: string;
  /**
   * Name of the field listing created pull requests: `pullRequests`.
   */
  public static readonly pullRequestsField: string;
  /**
   * Name of the field listing pushed repositories: `repositories`.
   */
  public static readonly repositoriesField: string;
  /**
   * Name of the field listing the pushed branches no pull request was opened from: `unmatchedBranches`.
   */
  public static readonly unmatchedBranchesField: string;
  /** JSON field: `undecided`. */
  public static readonly undecidedField: string;
  /** JSON field: `commitIds`. */
  public static readonly commitIdsField: string;
  /** JSON field: `isWhole`. */
  public static readonly isWholeField: string;
  /**
   * Name of the field listing the checkouts whose log of pushes could not be read: `unreadFolders`.
   */
  public static readonly unreadFoldersField: string;

  /**
   * Name of the field listing the pushed commits whose messages could not be read: `unreadCommits`.
   */
  public static readonly unreadCommitsField: string;
  /**
   * Name of a provenance's requested settings field: `requested`.
   */
  public static readonly requestedField: string;
  /**
   * Name of a provenance's observed settings field: `observed`.
   */
  public static readonly observedField: string;
  /**
   * Name of a model name field: `model`.
   */
  public static readonly modelField: string;
  /**
   * Name of a reasoning effort field: `effort`.
   */
  public static readonly effortField: string;
  /**
   * Name of a provenance's native session field: `nativeSessionId`.
   */
  public static readonly nativeSessionIdField: string;
  /**
   * Name of a provenance's resumed-session flag: `resumedNativeSession`.
   */
  public static readonly resumedNativeSessionField: string;
  /**
   * Name of a provenance's native turn id: `nativeTurnId`.
   */
  public static readonly nativeTurnIdField: string;
  /**
   * Name of a forked session's turn to resume at: `resumeAt`.
   */
  public static readonly resumeAtField: string;
  /**
   * Name of a forked session's origin, the session it was forked from: `origin`.
   */
  public static readonly originField: string;
  /**
   * Name of a status field: `status`.
   */
  public static readonly statusField: string;
  /**
   * The status a finished step's payload carries when it succeeded: `completed`.
   */
  public static readonly completedStatus: string;
  /**
   * Name of a reply's start timestamp field: `startedAt`.
   */
  public static readonly startedAtField: string;
  /**
   * Name of a message's end timestamp field: `endedAt`.
   */
  public static readonly endedAtField: string;
  /**
   * Name of an approval's summary field: `summary`.
   */
  public static readonly summaryField: string;
  /**
   * Name of the field saying that an approval's summary holds the whole request: `summaryWhole`.
   */
  public static readonly summaryWholeField: string;
  /**
   * Name of an approval's decision timestamp field: `decidedAt`.
   */
  public static readonly decidedAtField: string;
  /**
   * Name of an approval's provider-defined kind field: `nativeKind`.
   */
  public static readonly nativeKindField: string;
  /**
   * Name of an approval's options field: `options`.
   */
  public static readonly optionsField: string;
  /**
   * Name of an approval's decision field: `decision`.
   */
  public static readonly decisionField: string;
  /**
   * Optional reason for an automatic refusal.
   */
  public static readonly refusalField: string;
  /**
   * Name of an approval option's outcome field: `outcome`.
   */
  public static readonly outcomeField: string;
  /**
   * Name of an approval option's scope field: `scope`.
   */
  public static readonly scopeField: string;
  /**
   * Name of a provider descriptor's display name field: `displayName`.
   */
  public static readonly displayNameField: string;
  /**
   * Name of a provider model's effort levels field: `effortLevels`.
   */
  public static readonly effortLevelsField: string;
  /**
   * Name of a provider descriptor's resume flag: `supportsResume`.
   */
  public static readonly supportsResumeField: string;
  /**
   * Name of a provider descriptor's sign-in check flag: `supportsSignInCheck`.
   */
  public static readonly supportsSignInCheckField: string;
  /**
   * Name of a provider descriptor's fork flag: `supportsFork`.
   */
  public static readonly supportsForkField: string;
  /**
   * Name of a provider descriptor's sign-in flag: `supportsSignIn`.
   */
  public static readonly supportsSignInField: string;
  /**
   * Name of a provider descriptor's sign-out flag: `supportsSignOut`.
   */
  public static readonly supportsSignOutField: string;
  /**
   * Name of a provider descriptor's command for signing out in the provider's own tool: `signOutCommand`.
   */
  public static readonly signOutCommandField: string;
  /**
   * Name of a provider descriptor's flag for a sign-out command that runs by itself and ends the sign-out: `signOutEndsWithCommand`.
   */
  public static readonly signOutEndsWithCommandField: string;
  /**
   * Name of a provider descriptor's reason that this computer takes one provider of the kind: `singleAccount`.
   */
  public static readonly singleAccountField: string;
  /**
   * Name of a provider descriptor's note on what its own-MCP-servers switch covers: `ownMcpServersNote`.
   */
  public static readonly ownMcpServersNoteField: string;
  /**
   * Name of a provider descriptor's note in a few words: `ownMcpServersShortNote`.
   */
  public static readonly ownMcpServersShortNoteField: string;
  /**
   * Name of a provider descriptor's flag that its sign-in is known for sure only once a prompt runs: `confirmsSignInAtPrompt`.
   */
  public static readonly confirmsSignInAtPromptField: string;
  /**
   * Name of a provider's chosen server path: `binaryPath`.
   */
  public static readonly binaryPathField: string;
  /**
   * Name of a provider's model server address: `serverAddress`.
   */
  public static readonly serverAddressField: string;
  /**
   * The URL protocol of an address that isn't encrypted: `http:`.
   */
  public static readonly httpProtocol: string;
  /**
   * The URL protocols a model server address may have: `http:` and `https:`.
   */
  public static readonly serverProtocols: readonly string[];
  /**
   * Matches a URL host name on this computer only: `localhost`, a `127.x.x.x` address or `[::1]`.
   */
  public static readonly loopbackHostPattern: RegExp;
  /**
   * Matches the `/v1` an OpenAI-style server address may end with.
   */
  public static readonly versionSuffixPattern: RegExp;
  /**
   * Name of a provider descriptor's flag that a provider of the kind can name a model server by its address: `takesServerAddress`.
   */
  public static readonly takesServerAddressField: string;
  /**
   * Name of a provider descriptor's flag that a provider of the kind can name the server it runs: `choosesServerPath`.
   */
  public static readonly choosesServerPathField: string;
  /**
   * Name of a provider descriptor's flag that TeamRun reads the kind's usage limits: `reportsLimits`.
   */
  public static readonly reportsLimitsField: string;
  /**
   * Name of a provider descriptor's field for the groups of models that each have limits of their own: `limitPools`.
   */
  public static readonly limitPoolsField: string;
  /**
   * Name of a provider descriptor's flag that the kind can give an account free resets of its limits: `offersUsageResets`.
   */
  public static readonly offersUsageResetsField: string;

  /**
   * Name of a provider descriptor's flag that the kind learns its modes from its sessions: `learnsModes`.
   */
  public static readonly learnsModesField: string;

  /**
   * Name of the field in a teammate update's answer for the permission modes the update lowered, each as a sentence: `loweredModes`.
   */
  public static readonly loweredModesField: string;
  /**
   * Name of a limit pool's field for how its models' ids start: `modelPrefix`.
   */
  public static readonly modelPrefixField: string;
  /**
   * Name of a provider descriptor's flag that the kind's sessions go on under another of its accounts: `carriesSessions`.
   */
  public static readonly carriesSessionsField: string;
  /**
   * Name of a provider descriptor's flag that the kind's `carriesSessions` was checked rather than assumed: `sessionsChecked`.
   */
  public static readonly sessionsCheckedField: string;
  /**
   * Name of a teammate's list of teammates that take a turn when its usage runs out: `usageHandOffs`.
   */
  public static readonly usageHandOffsField: string;
  /**
   * Name of a teammate's Sustain switch: `sustain`.
   */
  public static readonly sustainField: string;
  /**
   * Name of a teammate's Sustain entries after its own: `fallbacks`.
   */
  public static readonly fallbacksField: string;
  /** Name of the field with the fallback entries a teammate's update changed in place: `fallbackEdits`. */
  public static readonly fallbackEditsField: string;
  /** Name of the field with what something changed to: `to`. */
  public static readonly toField: string;
  /**
   * Name of a teammate's option that the entry whose usage resets soonest goes first: `resetsSoonestFirst`.
   */
  public static readonly resetsSoonestFirstField: string;
  /**
   * Name of the field that marks a teammate made for one check: `temporary`.
   */
  public static readonly temporaryField: string;
  /** Name of a teammate's field with the entry it works on: `worksOn`. */
  public static readonly worksOnField: string;
  /** Name of a teammate's field that says it was moved by hand: `worksOnChosen`. */
  public static readonly askUsageField: string;
  public static readonly worksOnChosenField: string;
  /** Name of the field with the entry a teammate goes on with: `goesOnWith`. */
  public static readonly goesOnWithField: string;
  /** Name of the field that says how a teammate uses a provider: `use`. */
  public static readonly useField: string;
  public static readonly defaultModelNameField: string;
  /**
   * Name of a provider descriptor's flag that its own configuration names its defaults: `followsOwnConfig`.
   */
  public static readonly followsOwnConfigField: string;
  /** Name of a provider descriptor's answers for each ability: `abilities`. */
  public static readonly abilitiesField: string;
  /** Name of a provider's answers keyed by ability: `cells`. */
  public static readonly cellsField: string;
  /** Name of an ability's answer: `answer`. */
  public static readonly answerField: string;
  /**
   * Name of a provider descriptor's flag that it can name a chat: `namesChats`.
   */
  public static readonly namesChatsField: string;
  /**
   * Name of a model list's flag that a read behind it failed: `partial`.
   */
  public static readonly partialField: string;
  /**
   * Name of a model list request's folder: `workingDirectory`.
   */
  public static readonly workingDirectoryField: string;
  /**
   * Name of a message listing's lower bound field: `afterSequence`.
   */
  public static readonly afterSequenceField: string;
  public static readonly restoreFilesField: string;
  /**
   * Name of a search's text: `query`.
   */
  public static readonly queryField: string;
  /**
   * Name of a search's limit: `limit`.
   */
  public static readonly limitField: string;
  public static readonly shortensStepsField: string;
  /**
   * Name of a message page's flag for leaving the steps of folded replies out: `foldsReplies`.
   */
  public static readonly foldsRepliesField: string;
  /**
   * Name of a search result's hits: `hits`.
   */
  public static readonly hitsField: string;
  /**
   * Name of whether a search's total is capped: `capped`.
   */
  public static readonly cappedField: string;
  /**
   * Name of a search hit's snippet: `snippet`.
   */
  public static readonly snippetField: string;
  /**
   * Name of a found chat's teammates' names: `teammateNames`.
   */
  public static readonly teammateNamesField: string;
  /**
   * The most hits a search may ask for: 100.
   */
  public static readonly maximumSearchLimit: number;
  /**
   * Message of the exception a search limit outside 1–100 raises.
   */
  public static readonly searchLimitOutOfRange: string;
  public static readonly removedMessageIdsField: string;
  public static readonly restoredFilesField: string;
  public static readonly fromSequenceField: string;
  public static readonly sessionResetField: string;
  /**
   * Name of a chat's field that says it was changed, so New chat doesn't reuse it: `edited`.
   */
  public static readonly editedField: string;
  /**
   * Name of the field that says the person chose a chat's responder settings: `chosen`.
   */
  public static readonly chosenField: string;
  /**
   * Name of the field that asks to set a chat's responder only when the chat holds none: `start`.
   */
  public static readonly startField: string;
  /**
   * Name of a chat's forked session field: `forkedSession`.
   */
  public static readonly forkedSessionField: string;
  /**
   * The field with what the default teammate left in a chat: `inheritance`.
   */
  public static readonly inheritanceField: string;
  /**
   * The field with a chat's place in the archive: `archive`.
   */
  public static readonly archiveField: string;
  /**
   * The field with the message that took a chat back from the archive: `returnedBy`.
   */
  public static readonly returnedByField: string;
  /**
   * The field with when the person last looked at an archived chat: `seenAt`.
   */
  public static readonly seenAtField: string;
  /**
   * The field with whether a reply ended in an archived chat since: `hasNews`.
   */
  public static readonly hasNewsField: string;

  /**
   * The field with the teammate who waits for its mode in a chat the default teammate left: `heirId`.
   */
  public static readonly heirIdField: string;
  /**
   * The field with whether the default teammate's plan was approved: `planApproved`.
   */
  public static readonly planApprovedField: string;
  /**
   * Name of a rewind result's kept-session flag: `sessionKept`.
   */
  public static readonly sessionKeptField: string;
  /**
   * Name of a rewind result's field that says why no files were restored: `restoreRefusal`.
   */
  public static readonly restoreRefusalField: string;
  /**
   * Name of a rewind scope's field that says why no files can go back: `noRestoreReason`.
   */
  public static readonly noRestoreReasonField: string;
  /**
   * Name of a rewind scope's field that says whether the next reply still knows what was said before: `keepsSession`.
   */
  public static readonly keepsSessionField: string;
  /**
   * Name of a rewind scope's field that says which teammates will forget the chat: `lostSessionTitle`.
   */
  public static readonly lostSessionTitleField: string;
  /**
   * Name of a rewind scope's field that says why teammates will forget the chat: `lostSessionReason`.
   */
  public static readonly lostSessionReasonField: string;
  /**
   * Name of a rewind scope's field that says where the rewind goes back to instead of the chosen message: `startReason`.
   */
  public static readonly startReasonField: string;
  /**
   * Name of a rewind result's field holding the person's message to offer back instead of the chosen one: `draft`.
   */
  public static readonly rewoundDraftField: string;
  /**
   * Name of a rewind result's field holding the chat: `chat`.
   */
  public static readonly chatField: string;
  /**
   * Name of a send result's stored user message field: `sent`.
   */
  public static readonly sentField: string;
  /**
   * Name of the field referencing an approval: `approvalId`.
   */
  public static readonly approvalIdField: string;
  /**
   * Name of the field naming a chosen approval option: `optionId`.
   */
  public static readonly optionIdField: string;
  /**
   * Name of a provenance's reply usage: `usage`.
   */
  public static readonly usageField: string;
  /**
   * Name of a reply's input tokens: `inputTokens`.
   */
  public static readonly inputTokensField: string;
  /**
   * Name of a reply's output tokens: `outputTokens`.
   */
  public static readonly outputTokensField: string;
  /**
   * Name of a reply's cost in US dollars: `costUsd`.
   */
  public static readonly costUsdField: string;
  /**
   * Name of a reply's context use: `context`.
   */
  public static readonly contextField: string;
  /**
   * Name of the tokens in a session's context: `usedTokens`.
   */
  public static readonly usedTokensField: string;
  /**
   * Name of a context window's size in tokens: `windowTokens`.
   */
  public static readonly windowTokensField: string;
  /**
   * Name of the context use at which the provider compacts: `compactAtTokens`.
   */
  public static readonly compactAtTokensField: string;
  /**
   * Name of a plan usage's windows: `windows`.
   */
  public static readonly windowsField: string;
  /**
   * Name of a plan window's used percentage: `usedPercent`.
   */
  public static readonly usedPercentField: string;
  /**
   * Name of a plan window's reset time: `resetsAt`.
   */
  public static readonly resetsAtField: string;
  /**
   * Name of the time a plan usage was read: `readAt`.
   */
  public static readonly readAtField: string;
  /**
   * Name of whether a plan usage is used up: `usedUp`.
   */
  public static readonly usedUpField: string;
  /**
   * Name of the time a plan usage stops being used up: `usedUpUntil`.
   */
  public static readonly usedUpUntilField: string;
  public static readonly refusedWindowField: string;
  /**
   * Name of the times a detail's text holds, in its payload or beside a reply's ending, as `WrittenTime.toJson` writes them: `times`.
   */
  public static readonly timesField: string;
  /**
   * Name of a written time's own time, in ISO form: `at`.
   */
  public static readonly atField: string;
  /**
   * The short date's format where a person's format, shortened, holds nothing: `d MMM`.
   */
  public static readonly defaultShortDateFormat: string;
  /**
   * Splits one of Noldova Desktop's date formats into its tokens and quoted text, at the odd places, and the text between them.
   */
  public static readonly datePatternToken: RegExp;
  /**
   * What starts and ends a date format's quoted text: an apostrophe.
   */
  public static readonly datePatternQuote: string;
  /**
   * The date format tokens that write the year and the weekday.
   */
  public static readonly yearAndWeekdayTokens: readonly string[];
  /**
   * A whole window's percentage, 100, the least a used-up window rounds to.
   */
  public static readonly fullPercent: number;
  /**
   * How far, in milliseconds, a window's reset may lie from the end of a stop and still be the one that ends it: one minute.
   */
  public static readonly stopResetTolerance: number;
  /**
   * Name of the field naming a background task: `taskId`.
   */
  public static readonly taskIdField: string;
  /**
   * Name of the field holding when a chat's finished background tasks were cleared: `clearedAt`.
   */
  public static readonly clearedAtField: string;
  /**
   * Name of the field listing the replies whose plans a chat's Plan panel stopped showing: `messageIds`.
   */
  public static readonly messageIdsField: string;
  /**
   * Name of the field marking a reply summary whose plan was cleared from the Plan panel: `planCleared`.
   */
  public static readonly planClearedField: string;
  /**
   * Name of the field marking a reply summary whose unfinished plan a later plan of the same teammate superseded in the Plan panel: `planSuperseded`.
   */
  public static readonly planSupersededField: string;
  /**
   * Name of the field carrying a background task's command line: `command`.
   */
  public static readonly commandField: string;
  /**
   * Name of the field carrying a background task's exit code: `exitCode`.
   */
  public static readonly exitCodeField: string;
  /**
   * Name of the field carrying a background task's output, or a Run's kept output: `output`.
   */
  public static readonly outputField: string;
  /**
   * Name of the field carrying the part of a message a Run's block is in: `site`.
   */
  public static readonly siteField: string;
  /**
   * Name of the field carrying a Run's block, by its index in its part of the message: `block`.
   */
  public static readonly blockField: string;
  /**
   * Name of the field carrying a background task's sub-agent: `subAgentId`.
   */
  public static readonly subAgentIdField: string;
  /**
   * Name of the field carrying an approval's questions: `questions`.
   */
  public static readonly questionsField: string;
  /**
   * Name of the field carrying the person's answers to an approval's questions: `answers`.
   */
  public static readonly answersField: string;
  /**
   * Name of the field carrying a question's short header: `header`.
   */
  public static readonly headerField: string;
  /**
   * Name of the field saying whether a question takes several options: `multiple`.
   */
  public static readonly multipleField: string;
  /**
   * Name of the field saying whether a question takes the person's own text: `other`.
   */
  public static readonly otherField: string;
  /**
   * Name of the field saying whether a question's text answer is masked and never stored: `secret`.
   */
  public static readonly secretField: string;
  /**
   * Name of the field naming the question an answer is for: `questionId`.
   */
  public static readonly questionIdField: string;
  /**
   * Name of the field carrying an answer's chosen option labels: `choices`.
   */
  public static readonly choicesField: string;
  /**
   * The most characters of output a background task keeps: its latest 65536.
   */
  public static readonly maximumBackgroundTaskOutput: number;
  /**
   * The most characters of a command a list carries for a background task: its first 4096.
   */
  public static readonly maximumListedCommand: number;
  /**
   * The first UTF-16 code unit of a high surrogate, which a cut command never ends on.
   */
  public static readonly firstHighSurrogate: number;
  /**
   * The last UTF-16 code unit of a high surrogate.
   */
  public static readonly lastHighSurrogate: number;
  /**
   * The fields of a step whose strings are never cut to a preview, such as its command and its paths.
   */
  public static readonly wholeStepFields: readonly string[];
  /**
   * What the names of TeamRun's own tools start with.
   */
  public static readonly ownToolPrefix: string;
  /**
   * Name of the field saying a list cut a background task's command: `commandCut`.
   */
  public static readonly commandCutField: string;
  /** JSON field: why TeamRun ended a background task, `endReason`. */
  public static readonly endReasonField: string;
  /**
   * Name of the field naming the background task a page starts after: `afterTaskId`.
   */
  public static readonly afterTaskIdField: string;
  /**
   * Name of the field listing background tasks: `tasks`.
   */
  public static readonly tasksField: string;
  /**
   * Message for provenance present on a message that is not a provider's, or absent on one that is.
   */
  public static readonly provenanceMismatch: string;
  /**
   * Message for an end time present on an open message or absent on an ended one.
   */
  public static readonly messageEndMismatch: string;
  /**
   * Message for a start time on a message that is not a provider's reply or on a reply still waiting, or none on a provider's
   * reply that runs or awaits approval.
   */
  public static readonly messageStartMismatch: string;
  /**
   * Message for a provider's message flagged as resumed without a native session id.
   */
  public static readonly resumedWithoutSession: string;

  /**
   * Message for a chat member whose session account is set without a native session.
   */
  public static readonly sessionProviderWithoutSession: string;
  /**
   * Message for an approval whose decision timestamp contradicts its status.
   */
  public static readonly approvalDecisionMismatch: string;
  /**
   * Message for a refusal reason on a pending or approved request.
   */
  public static readonly approvalRefusalMismatch: string;
  /**
   * Message for an approval with no options or with duplicate option ids.
   */
  public static readonly approvalWithoutOptions: string;
  /**
   * Message for a text detail that names a sub-agent detail as its parent: the reply's text is always its own.
   */
  public static readonly nestedTextDetail: string;
  /**
   * Message for a decision present on a pending or cancelled approval, or absent on a decided one.
   */
  public static readonly decisionStatusMismatch: string;
  /**
   * Message for a decision that names no offered option.
   */
  public static readonly unknownDecision: string;
  /**
   * Message for a chosen option whose outcome contradicts the approval's status.
   */
  public static readonly decisionOutcomeMismatch: string;
  /**
   * Message for a secret permission detail with a value, or another detail without one.
   */
  public static readonly secretValueMismatch: string;
  /**
   * Message for a question approval with no questions or two sharing an id, or another approval with questions.
   */
  public static readonly questionsKindMismatch: string;
  /**
   * Message for answers on an approval that isn't an approved question approval, or answers naming an unknown or repeated question.
   */
  public static readonly answersStatusMismatch: string;
  /**
   * Message for a question with two options sharing a label.
   */
  public static readonly questionOptionRepeated: string;
  /** The refusal of a model whose default effort level isn't one of its effort levels, or whose named level is neither one of them nor its configured effort. */
  public static readonly effortNotListed: string;
  /** The refusal of a model with two speeds of the same id. */
  public static readonly speedRepeated: string;
  /** The refusal of a model whose default speed isn't one of its speeds. */
  public static readonly speedNotListed: string;
  /** The refusal of a model's context windows whose bounds or presets don't hold together. */
  public static readonly contextWindowsInvalid: string;
  /** The refusal of a chosen context window that isn't a positive whole number of tokens. */
  public static readonly chosenContextWindowInvalid: string;
  /** The refusal of a provider list with two modes of the same id. */
  public static readonly modeRepeated: string;
  /** The refusal of a provider list whose default mode isn't one of its modes. */
  public static readonly modeNotListed: string;
  /** The refusal of a panel request whose chat is missing for a chat panel, or given for another panel. */
  public static readonly panelChatMismatch: string;
  /**
   * Diagnostic for a panel answer whose outcome isn't a `PanelOutcome`.
   */
  public static readonly invalidPanelOutcome: string;
  /** Diagnostic for an ability answer that isn't an `AbilityAnswer`. */
  public static readonly invalidAbilityAnswer: string;
  /** Diagnostic for an ability source that isn't an `AbilitySource`. */
  public static readonly invalidAbilitySource: string;
  /** Diagnostic for a source given with an answer other than `Works`, or missing with `Works`. */
  public static readonly abilitySourceOnlyWhenWorks: string;
  /** Diagnostic for a blank detail, or a missing one with an answer other than `Works`. */
  public static readonly abilityDetailRequired: string;
  /** Diagnostic for a provider's answers that name a key that isn't an ability. */
  public static readonly unknownAbility: string;
  /** An ability's name, as the table and the Settings page show it: `Run and stop a turn`. */
  public static readonly abilityRunTurnName: string;
  /** An ability's name, as the table and the Settings page show it: `Resume a chat`. */
  public static readonly abilityResumeName: string;
  /** An ability's name, as the table and the Settings page show it: `Rewind within the provider's session`. */
  public static readonly abilityForkName: string;
  /** An ability's name, as the table and the Settings page show it: `Compact the context`. */
  public static readonly abilityCompactName: string;
  /** An ability's name, as the table and the Settings page show it: `Compacts on its own`. */
  public static readonly abilityAutoCompactName: string;
  /** An ability's name, as the table and the Settings page show it: `Images in a message`. */
  public static readonly abilityImagesName: string;
  /** An ability's name, as the table and the Settings page show it: `Files in a message`. */
  public static readonly abilityFilesName: string;
  public static readonly abilityExtraFoldersName: string;
  /** An ability's name, as the table and the Settings page show it: `Steer a message into a running turn`. */
  public static readonly abilitySteerTurnName: string;
  /** An ability's name, as the table and the Settings page show it: `Chat title written by the model`. */
  public static readonly abilityChatTitleName: string;
  /** An ability's name, as the table and the Settings page show it: `Choose a model`. */
  public static readonly abilityChooseModelName: string;
  /** An ability's name, as the table and the Settings page show it: `Choose an effort`. */
  public static readonly abilityChooseEffortName: string;
  /** An ability's name, as the table and the Settings page show it: `Choose a fast speed`. */
  public static readonly abilityChooseSpeedName: string;
  /** An ability's name, as the table and the Settings page show it: `Choose a context size`. */
  public static readonly abilityChooseContextName: string;
  /** An ability's name, as the table and the Settings page show it: `Plan mode`. */
  public static readonly abilityPlanModeName: string;
  /** An ability's name, as the table and the Settings page show it: `Read-only mode`. */
  public static readonly abilityReadOnlyModeName: string;
  /** An ability's name, as the table and the Settings page show it: `Unrestricted mode`. */
  public static readonly abilityUnrestrictedModeName: string;
  /** An ability's name, as the table and the Settings page show it: `Permission cards`. */
  public static readonly abilityPermissionCardsName: string;
  /** An ability's name, as the table and the Settings page show it: `TeamRun's approved tools run without asking`. */
  public static readonly abilityApprovedToolsName: string;
  /** An ability's name, as the table and the Settings page show it: `The provider asks the person questions`. */
  public static readonly abilityQuestionsName: string;
  /** An ability's name, as the table and the Settings page show it: `Plan checklist in the reply`. */
  public static readonly abilityPlanChecklistName: string;
  /** An ability's name, as the table and the Settings page show it: `Tokens and cost of a reply`. */
  public static readonly abilityReplyUsageName: string;
  /** An ability's name, as the table and the Settings page show it: `Plan-limit meters`. */
  public static readonly abilityPlanLimitsName: string;
  /** An ability's name, as the table and the Settings page show it: `Rows for the provider's own sub-agents`. */
  public static readonly abilitySubAgentRowsName: string;
  /** An ability's name, as the table and the Settings page show it: `A background sub-agent outlives its turn`. */
  public static readonly abilityBackgroundSubAgentsName: string;
  /** An ability's name, as the table and the Settings page show it: `Stop one sub-agent`. */
  public static readonly abilityStopSubAgentName: string;
  /** An ability's name, as the table and the Settings page show it: `Follow and stop background tasks`. */
  public static readonly abilityBackgroundCommandsName: string;
  /** An ability's name, as the table and the Settings page show it: `Move a running command to the background`. */
  public static readonly abilityMoveCommandName: string;
  /** An ability's name, as the table and the Settings page show it: `TeamRun's explorer sub-agent`. */
  public static readonly abilityExplorerName: string;
  /** An ability's name, as the table and the Settings page show it: `Generated images in the reply`. */
  public static readonly abilityGeneratedImagesName: string;
  /** An ability's name, as the table and the Settings page show it: `TeamRun's tools in a turn`. */
  public static readonly abilityTeamRunToolsName: string;
  /** An ability's name, as the table and the Settings page show it: `Shared MCP servers, stdio`. */
  public static readonly abilitySharedStdioServersName: string;
  /** An ability's name, as the table and the Settings page show it: `Shared MCP servers, HTTP`. */
  public static readonly abilitySharedHttpServersName: string;
  /** An ability's name, as the table and the Settings page show it: `Switch the person's own servers on`. */
  public static readonly abilityOwnServersSwitchName: string;
  /** An ability's name, as the table and the Settings page show it: `List the person's own servers`. */
  public static readonly abilityOwnServersListName: string;
  /** An ability's name, as the table and the Settings page show it: `Sign in from TeamRun`. */
  public static readonly abilitySignInName: string;
  /** An ability's name, as the table and the Settings page show it: `Sign out from TeamRun`. */
  public static readonly abilitySignOutName: string;
  /** An ability's name, as the table and the Settings page show it: `Several accounts`. */
  public static readonly abilitySeveralAccountsName: string;
  /** An ability's name, as the table and the Settings page show it: `Show the signed-in account`. */
  public static readonly abilityAccountName: string;
  /** An ability's name, as the table and the Settings page show it: `Install and update from TeamRun`. */
  public static readonly abilityInstallName: string;
  /** An ability's name, as the table and the Settings page show it: `/compact`. */
  public static readonly abilityCompactCommandName: string;
  /** An ability's name, as the table and the Settings page show it: `Commands the provider lists`. */
  public static readonly abilityListedCommandsName: string;
  /** An ability's name, as the table and the Settings page show it: `Other built-in commands`. */
  public static readonly abilityBuiltInCommandsName: string;
  /** An ability's name, as the table and the Settings page show it: `Custom commands, prompts and skills`. */
  public static readonly abilityCustomCommandsName: string;
  /** An ability's name, as the table and the Settings page show it: `/logout`. */
  public static readonly abilityLogoutCommandName: string;
  /** The answer of an ability that works, before where it comes from. */
  public static readonly abilityWorksLabel: string;
  /** The answer of an ability the provider can't do. */
  public static readonly abilityCannotLabel: string;
  /** The answer of an ability TeamRun hasn't built for the provider. */
  public static readonly abilityNotBuiltLabel: string;
  /** The answer of an ability no one has seen work or fail against the provider. */
  public static readonly abilityNotCheckedLabel: string;
  /** The words a not-built reason starts with, for a control or command that has no answer beside it: `TeamRun doesn't support this for it yet`. */
  public static readonly abilityNotBuiltLead: string;
  /** The marks that may join `abilityNotBuiltLead` to the reason that follows it. */
  public static readonly abilityLeadJoins: string;
  /** The pronoun a reason may start with for the provider, which the Settings page gives as its name: `it `. */
  public static readonly abilityItSubject: string;
  /** The possessive a reason may start with for the provider, which the Settings page gives as its name's: `its `. */
  public static readonly abilityItsSubject: string;
  /** Where an ability comes from: ACP's own methods. */
  public static readonly abilityAcpSource: string;
  /** Where an ability comes from: the provider's addition to ACP. */
  public static readonly abilityAcpAdditionSource: string;
  /** Where an ability comes from: a path outside ACP. */
  public static readonly abilityOutsideSource: string;
  /** Where a working ability comes from, as the Settings page says it: ACP's own methods. */
  public static readonly abilityAcpNote: string;
  /** Where a working ability comes from, as the Settings page says it: the provider's addition to ACP. */
  public static readonly abilityAcpAdditionNote: string;
  /** Where a working ability comes from, as the Settings page says it: a path outside ACP. */
  public static readonly abilityOutsideNote: string;
  /**
   * Message for a question with no options that doesn't take the person's own text either.
   */
  public static readonly questionWithoutAnswer: string;
  /**
   * Message for an answer with a blank or repeated choice.
   */
  public static readonly answerChoiceInvalid: string;
  /**
   * Message for an answer with no choice and no text.
   */
  public static readonly answerWithoutChoice: string;
  /**
   * Message for a token count that isn't a non-negative integer, or a cost that isn't a non-negative number.
   */
  public static readonly usageFigureNegative: string;
  /**
   * Message for a context window or compaction point that isn't a positive integer.
   */
  public static readonly contextWindowInvalid: string;
  /**
   * Message for a plan window's used percentage that isn't a non-negative number.
   */
  public static readonly usedPercentInvalid: string;
  /**
   * Message for a plan usage that names a window twice.
   */
  public static readonly planWindowRepeated: string;
  /**
   * Message for a plan usage whose windows belong to several pools.
   */
  public static readonly planWindowPoolsMixed: string;
  /**
   * Message for a plan usage that names when it stops being used up while it isn't used up.
   */
  public static readonly usedUpUntilWithoutUsedUp: string;
  public static readonly refusedWindowWithoutUsedUp: string;
  /**
   * Message for a running background task with an end time, or an ended one without it.
   */
  public static readonly backgroundTaskEndMismatch: string;
  /**
   * Message for a running background task with an exit code.
   */
  public static readonly backgroundTaskExitMismatch: string;
  /**
   * Message for protocol version text that is not two non-negative decimal integers separated by a dot.
   */
  public static readonly versionTextInvalid: string;
  /**
   * Name of the text parameter of `ProtocolVersion.parse`, reported by its argument exception.
   */
  public static readonly versionParameterName: string;
  /**
   * Message of the invariant that a successful response carries no info.
   */
  public static readonly successForbidsInfo: string;
  /**
   * Message of the invariant that a failed response carries its info.
   */
  public static readonly failureRequiresInfo: string;
  /**
   * Message of the invariant that a failed response carries no payload.
   */
  public static readonly failureForbidsPayload: string;
  /**
   * Message of the invariant that a failure's info is named by an `ErrorCode`.
   */
  public static readonly unknownErrorCode: string;

  /**
   * The start of the Terminal module's owner of a chat's terminals, `teamrun.chat/`, which the chat's id follows; the window part shows, hides
   * and opens a chat's terminals by it, and closes them by it when the chat is deleted.
   */
  public static readonly chatTerminalOwnerPrefix: string;
  /**
   * The Browser workspace, `teamrun-chats`, of a chat outside projects; a chat in a project uses its project's id. A chat's own Browser page
   * document takes the chat's id as its instance, since the Browser takes only a UUID there, so each chat's agents drive its own page.
   */
  public static readonly projectlessPageProfile: string;
  /** The name of TeamRun's MCP server, `teamrun`, under which each provider's configuration names it. */
  public static readonly mcpServerName: string;
  /**
   * Terminal's agent tools TeamRun's tool server offers beside its own.
   */
  public static readonly terminalTools: readonly string[];
  /** Computer use's tool that types text, `computer_type`. */
  public static readonly computerTypeTool: string;
  /** Computer use's tool that takes several actions, some of which may type text, `computer_batch`. */
  public static readonly computerBatchTool: string;
  /** Computer use's tools that type text, whose steps hide it. */
  public static readonly computerTypingTools: readonly string[];
  /**
   * The field of a served tool's input whose text its step may hide, by the tool: `keys` of `terminal_write`, and `text` of `browser_type`,
   * of `computer_type` and of the actions of `computer_batch`.
   */
  public static readonly hiddenInputFields: ReadonlyMap<string, string>;
  /** The field of a typing tool's input in which the agent says what it does, by the tool: `explanation` of `terminal_write`, else `summary`. */
  public static readonly typedSummaryFields: ReadonlyMap<string, string>;
  /** Matches the spaces and control characters at a typed text's ends, which don't count when a summary is searched for the text. */
  public static readonly typedTextEnds: RegExp;
  /** What stands in place of a typed text. */
  public static readonly maskedText: string;
  /** The label of the detail that says why a request is asked although the teammate's mode asks for nothing. */
  public static readonly askedReasonLabel: string;
  /** What stands in place of a summary that repeats the typed text. */
  public static readonly hiddenSummary: string;
  /**
   * Computer use's agent tools TeamRun's tool server offers beside its own.
   */
  public static readonly computerUseTools: readonly string[];
  /**
   * The Browser module's agent tools TeamRun's tool server offers beside its own.
   */
  public static readonly browserTools: readonly string[];
  /**
   * The Git and GitHub modules' agent tools TeamRun's tool server offers beside its own.
   */
  public static readonly gitTools: readonly string[];
  public static readonly transportField: string;
  public static readonly variablesField: string;
  public static readonly headersField: string;
  public static readonly bearerVariableField: string;
  public static readonly signsInField: string;
  public static readonly accountField: string;
  public static readonly gitHubMcpServerName: string;
  public static readonly gitHubMcpServerUrl: string;
  public static readonly signingInField: string;
  public static readonly signInField: string;
  public static readonly expiresAtField: string;
  public static readonly needsSignInField: string;
  public static readonly definitionField: string;
  public static readonly teammatesField: string;
  public static readonly settingField: string;
  public static readonly serverField: string;
  public static readonly serverIdField: string;
  public static readonly unavailableField: string;
  public static readonly onField: string;
  /** A shared MCP server's name: a lowercase letter, then up to 63 lowercase letters, digits, `_` or `-`. */
  public static readonly sharedMcpServerNamePattern: RegExp;
  /** An environment variable's name: letters, digits and `_`, starting with a letter or `_`. */
  public static readonly environmentVariablePattern: RegExp;
  /** A saved secret's reference in Noldova Desktop's secret store: `teamrun.mcpSecret` and 32 lowercase hexadecimal digits. */
  public static readonly sharedMcpSecretReferencePattern: RegExp;
  /** An API key's reference in Noldova Desktop's secret store: `teamrun.apiKey` and 32 lowercase hexadecimal digits. */
  public static readonly apiKeyReferencePattern: RegExp;
  /** Why an API key's reference was refused. */
  public static readonly invalidApiKeyReference: string;
  /** Why an API key's vendor was refused. */
  public static readonly invalidApiKeyVendor: string;
  /** Name of an instruction's key field: `key`. */
  public static readonly instructionKeyField: string;
  /** Name of the field that says when an instruction is sent: `when`. */
  public static readonly whenField: string;
  /** Name of an instruction's default text field: `defaultText`. */
  public static readonly defaultTextField: string;
  /** Name of the field holding the default an instruction was edited from: `baseText`. */
  public static readonly baseTextField: string;
  /** Name of the field that says an instruction is locked: `locked`. */
  public static readonly lockedField: string;
  /** Why an instruction's key was refused. */
  public static readonly invalidInstructionKey: string;
  /** Why an instruction with a base but no edited text, or the reverse, was refused. */
  public static readonly instructionBaseWithoutText: string;
  /** Why a locked instruction with an edited text was refused. */
  public static readonly lockedInstructionText: string;
  /** Name of an API key's vendor field: `vendor`. */
  public static readonly vendorField: string;
  /** Name of the field naming an API key: `apiKeyId`. */
  public static readonly apiKeyIdField: string;
  /** Name of a provider descriptor's field listing the vendors whose API keys its tool takes: `apiKeyVendors`. */
  public static readonly apiKeyVendorsField: string;
  public static readonly sharedMcpSignInReferencePattern: RegExp;
  public static readonly aboutField: string;
  public static readonly notCheckedField: string;
  public static readonly addedField: string;
  public static readonly agentsField: string;
  public static readonly localCommandsField: string;
  public static readonly failureField: string;
  public static readonly fromOutsideField: string;
  public static readonly failureCodeField: string;
  public static readonly failureModuleCodeField: string;
  /** Name of a Browser step's field for the permission request that decided its call: `permission`, with `risk`, `decision`, `isRemembered` and `isAsked`. */
  public static readonly permissionField: string;
  /** Name of the field that says a remembered answer gave a decision: `isRemembered`. */
  public static readonly isRememberedField: string;
  /** Name of the field that says the reply showed a card for a permission request: `isAsked`. */
  public static readonly isAskedField: string;
  public static readonly noteField: string;
  public static readonly fetchedAtField: string;
  public static readonly environmentField: string;
  /** An HTTP header's name: an HTTP token. */
  public static readonly httpHeaderNamePattern: RegExp;
  /** The protocols an HTTP server's address may have, `http:` and `https:`. */
  public static readonly httpUrlProtocols: readonly string[];
  public static readonly secretQueryNamePattern: RegExp;
  public static readonly authorizationHeaderName: string;
  public static readonly invalidSharedMcpServerName: string;
  public static readonly invalidSharedMcpTransport: string;
  public static readonly invalidSharedMcpStdio: string;
  public static readonly invalidSharedMcpHttp: string;
  public static readonly invalidEnvironmentVariable: string;
  public static readonly duplicateSharedMcpVariable: string;
  public static readonly invalidHttpHeaderName: string;
  public static readonly duplicateHttpHeader: string;
  public static readonly sharedMcpAddressHoldsSecret: string;
  public static readonly authorizationHeaderWithBearer: string;
  public static readonly invalidSharedMcpSignsIn: string;
  public static readonly invalidSharedMcpAccount: string;
  public static readonly duplicateSharedMcpProvider: string;
  public static readonly duplicateSharedMcpTeammate: string;
  public static readonly invalidSharedMcpTeammateSetting: string;
  public static readonly invalidSharedMcpSetting: string;
  public static readonly invalidSharedMcpSignInReference: string;
  public static readonly invalidSharedMcpSignInUrl: string;
  public static readonly sharedMcpSignInWithoutSigningIn: string;
  public static readonly mcpVersionField: string;
  public static readonly mcpJsonRpcVersion: string;
  public static readonly mcpParamsField: string;
  public static readonly mcpResultField: string;
  public static readonly mcpErrorField: string;
  public static readonly mcpCodeField: string;
  public static readonly mcpRequestIdField: string;
  public static readonly mcpProtocolVersionField: string;
  public static readonly mcpCapabilitiesField: string;
  public static readonly mcpServerInfoField: string;
  public static readonly mcpInstructionsField: string;
  public static readonly mcpToolsField: string;
  public static readonly mcpListChangedField: string;
  public static readonly mcpIsErrorField: string;
  public static readonly mcpTextType: string;
  public static readonly mcpInitializeMethod: string;
  public static readonly mcpPingMethod: string;
  public static readonly mcpToolsListMethod: string;
  public static readonly mcpToolsCallMethod: string;
  public static readonly mcpCancelledNotification: string;
  /** The MCP protocol versions the server speaks, the latest first; it answers with a client's own when listed, else the latest. */
  public static readonly mcpProtocolVersions: readonly string[];
  public static readonly mcpParseErrorCode: number;
  public static readonly mcpInvalidRequestCode: number;
  public static readonly mcpUnknownMethodCode: number;
  public static readonly mcpInvalidParamsCode: number;
  public static readonly mcpInternalErrorCode: number;
  public static readonly mcpInvalidRequest: string;
  /** What a kind whose OwnServersSwitch cell refuses can't do, for `formatAbilityRefused`. */
  public static readonly ownServersSwitchAction: string;
  /** Why a shared MCP server that signs in with an account is refused at another origin than the account's own MCP address. */
  public static formatSharedMcpAccountAddress(account: string, origin: string): string;
  /** A context window's name in millions of tokens, such as `1M`. */
  public static formatMillionTokens(millions: number): string;
  /** A context window's exact name in thousands of tokens, such as `200K` or `2.048K`. */
  public static formatThousandTokens(thousands: number): string;
  /**
   * The sentence that says why a provider can't do something, such as `Cursor can't change effort: its models each have one fixed setting.`
   * @param displayName The provider's name.
   * @param action What it can't do, such as `change effort`.
   * @param reason The ability cell's reason, a clause without a final period.
   */
  public static formatAbilityRefused(displayName: string, action: string, reason: string): string;
  /** A reason's subject when it names the provider, such as `Cursor `. */
  public static formatAbilitySubject(displayName: string): string;
  /** A reason's possessive when it names the provider, such as `Cursor's `. */
  public static formatAbilityOwner(displayName: string): string;
  /** The answer of an ability that works, with where it comes from, such as `Works, ACP`. */
  public static formatAbilityWorks(source: string): string;
  /** Diagnostic for a provider's answers that leave out an ability. */
  public static formatAbilityMissing(ability: string): string;
  /** Why a teammate update that names a field it doesn't have is refused. */
  public static formatUnknownTeammateUpdateField(field: string): string;
  /** The JSON-RPC error message for a method the MCP server doesn't have. */
  public static formatMcpUnknownMethod(method: string): string;
  /**
   * The text of a tool call's failure for the agent: its Noldova Desktop failure code, its module code when it has one, and its message,
   * such as `Unavailable (teamrun.noRunningTurn): ...`.
   */
  public static formatMcpToolFailure(code: string, moduleCode: string | null, message: string): string;
}

/**
 * Base of every message that crosses a process boundary.
 *
 * @remarks
 * A message owns its wire form: its constructor checks its invariants, `toJson` produces plain
 * JSON with the kind first, and each subclass declares a static `fromJson` that narrows untrusted
 * input through a `JsonReader`. Instances never cross a boundary; their JSON does.
 */
export declare abstract class WireMessage {
  /**
   * Discriminator written to the wire as the `kind` field.
   */
  public abstract readonly kind: WireMessageKind;

  /**
   * Renders the message as plain JSON.
   * @returns The `kind` field followed by the message's own fields.
   */
  public toJson(): JsonObject;

  /**
   * Renders the message as one line of JSON text, the form sent over a stream.
   * @returns The JSON text without line breaks.
   */
  public toText(): string;

  /**
   * Renders the message's own fields, without the kind.
   * @returns The fields as JSON.
   */
  protected abstract toJsonFields(): JsonObject;
}

/**
 * Version of the wire contract.
 *
 * @remarks
 * Compatibility currently requires an exact major and minor version match. Older and newer
 * protocol versions are rejected; accepting unknown fields does not establish compatibility.
 */
export declare class ProtocolVersion {
  /**
   * The version this package implements, parsed from `Resources.protocolVersion`, which the build
   * stamps from the root manifest. A `0` major means pre-release: the contract may still change
   * between minors.
   */
  public static readonly current: ProtocolVersion;
  /**
   * The major protocol version component.
   */
  public readonly major: number;
  /**
   * The minor protocol version component; compatibility requires an exact match.
   */
  public readonly minor: number;

  /**
   * Initializes the version.
   * @param major The major part, a non-negative integer.
   * @param minor The minor part, a non-negative integer.
   * @throws ArgumentOutOfRangeException when either part is negative or not an integer.
   */
  public constructor(major: number, minor: number);

  /**
   * Parses `major.minor` text, the form used in configuration and shown to users.
   * @param text Two nonempty sequences of ASCII decimal digits separated by one dot, such as `0.1`.
   * Leading zeroes are accepted; signs, whitespace, base prefixes and exponents are rejected.
   * @returns The version.
   * @throws ArgumentException when the text has another form or either component overflows a finite number.
   */
  public static parse(text: string): ProtocolVersion;

  /**
   * Reads a version from untrusted JSON.
   * @param value The untrusted value, expected to be an object with integer `major` and `minor`
   * fields.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The version.
   * @throws JsonException when the value is not such an object.
   */
  public static fromJson(value: unknown, path?: string): ProtocolVersion;

  /**
   * Decides whether a runtime at this version can serve a client.
   * @param client The version the client speaks.
   * @returns `true` when the client's major and minor both equal this version.
   */
  public canServe(client: ProtocolVersion): boolean;

  /**
   * Compares two versions.
   * @param other The version to compare with.
   * @returns `true` when major and minor are both equal.
   */
  public equals(other: ProtocolVersion): boolean;

  /**
   * Renders the version as plain JSON.
   * @returns An object with `major` and `minor` fields.
   */
  public toJson(): JsonObject;

  /**
   * Renders the version as text.
   * @returns The version as `major.minor`, such as `1.0`.
   */
  public toString(): string;
}

/**
 * First message on a connection: the client's protocol version, its capability token, and a name
 * for diagnostics.
 *
 * @remarks
 * The runtime answers a hello with a `Response` when the token is valid and the version can be
 * served, and with a failed `Response` named `Unauthorized` or `VersionMismatch` otherwise.
 */
export declare class Hello extends WireMessage {
  /**
   * Always `WireMessageKind.Hello`.
   */
  public override readonly kind: WireMessageKind;
  /**
   * The protocol version the client speaks.
   */
  public readonly version: ProtocolVersion;
  /**
   * The capability token that authorizes the connection.
   */
  public readonly token: string;
  /**
   * The client's name for diagnostics, such as `cli` or `desktop`.
   */
  public readonly client: string;

  /**
   * Initializes the hello.
   * @param version The protocol version the client speaks.
   * @param token The capability token; must not be blank.
   * @param client The client's name for diagnostics; must not be blank.
   * @throws ArgumentException when the token or the client name is blank.
   */
  public constructor(version: ProtocolVersion, token: string, client: string);

  /**
   * Reads a hello from untrusted JSON.
   * @param value The untrusted value, expected to carry `version`, `token`, and `client`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The hello.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): Hello;

  /**
   * Renders the message's own fields.
   * @returns The `version`, `token`, and `client` fields.
   */
  protected override toJsonFields(): JsonObject;
}

/**
 * A call from a client to the runtime.
 *
 * @remarks
 * The id correlates the `Response`. The payload is the method's own JSON, narrowed by the
 * method's parameter class in the runtime.
 */
export declare class Request extends WireMessage {
  /**
   * Always `WireMessageKind.Request`.
   */
  public override readonly kind: WireMessageKind;
  /**
   * Client-chosen identifier, unique per connection, echoed by the response.
   */
  public readonly id: string;
  /**
   * Name of the runtime method to call.
   */
  public readonly method: string;
  /**
   * The method's parameters as JSON; `null` when the method takes none.
   */
  public readonly payload: JsonValue;

  /**
   * Initializes the request.
   * @param id The client-chosen identifier; must not be blank.
   * @param method The runtime method's name; must not be blank.
   * @param payload The method's parameters as JSON, or `null` for none.
   * @throws ArgumentException when the id or the method is blank.
   */
  public constructor(id: string, method: string, payload: JsonValue);

  /**
   * Reads a request from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `method`, and `payload`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The request.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): Request;

  /**
   * Renders the message's own fields.
   * @returns The `id`, `method`, and `payload` fields.
   */
  protected override toJsonFields(): JsonObject;
}

/**
 * The answer to a request: the service envelope on the wire (D12). A success carries the
 * method's result as the payload; a failure carries the info that says why, named by an
 * `ErrorCode`, and no payload. A `null` id answers a hello or reports a connection-level failure.
 *
 * @remarks
 * `fromServiceResponse` and `withPayload` convert between this message and the foundation's typed
 * `ServiceResponse<T>`, so services and clients never touch the wire form. Instances come from the
 * factories.
 */
export declare class Response extends WireMessage {
  /**
   * Always `WireMessageKind.Response`.
   */
  public override readonly kind: WireMessageKind;
  /**
   * Identifier of the request being answered, or `null` for the answer to a hello or a failure
   * not tied to a request.
   */
  public readonly id: string | null;
  /**
   * Whether the request was honoured.
   */
  public readonly status: ServiceResponseStatus;
  /**
   * Why the request was not honoured, named by an `ErrorCode`; `null` on success.
   */
  public readonly info: ServiceResponseInfo | null;
  /**
   * The method's result as JSON; `null` on failure and when the method returns nothing.
   */
  public readonly payload: JsonValue;

  /**
   * True when the status is `Failure`.
   */
  public get hasErrors(): boolean;

  /**
   * Returns a success.
   * @param id Identifier of the request being answered, or `null`; a non-null id must not be blank.
   * @param payload The method's result as JSON, or `null` for none.
   * @returns The response.
   * @throws ArgumentException when a non-null id is blank.
   */
  public static success(id: string | null, payload: JsonValue): Response;

  /**
   * Returns a failure.
   * @param id Identifier of the failed request, or `null` for a connection-level failure.
   * @param info Why the request was not honoured; its name must be an `ErrorCode` value.
   * @returns The response.
   * @throws ArgumentException when a non-null id is blank or the info's name is not an error code.
   */
  public static failure(id: string | null, info: ServiceResponseInfo): Response;

  /**
   * Converts a typed service response to the wire: a failure keeps its info, a success writes its
   * payload with the writer, or `null` when it has none.
   * @param id Identifier of the request being answered, or `null`.
   * @param response The typed response.
   * @param writePayload Writes the payload as JSON.
   * @returns The response.
   */
  public static fromServiceResponse<T>(id: string | null, response: ServiceResponse<T>, writePayload: PayloadWriter<T>): Response;

  /**
   * Reads a response from untrusted JSON.
   * @param value The untrusted value, expected to carry `id` (possibly `null`), `status`, `info`
   * (an object with `name`, `message`, and `arguments`, or `null`), and `payload`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The response.
   * @throws JsonException when a field is missing or invalid, or the info's name is not an
   * `ErrorCode`; ArgumentException when the status contradicts the info or the payload.
   */
  public static fromJson(value: unknown, path?: string): Response;

  /**
   * Converts to the typed service response: a failure keeps its info, a success reads its payload
   * with the reader at `$.payload`, or carries `null` when there is none.
   * @param readPayload Reads the payload from its JSON value.
   * @returns The typed response.
   * @throws JsonException when the reader rejects the payload.
   */
  public withPayload<T>(readPayload: PayloadReader<T>): ServiceResponse<T>;

  /**
   * Renders the message's own fields.
   * @returns The `id`, `status`, `info`, and `payload` fields.
   */
  protected override toJsonFields(): JsonObject;

  private constructor(id: string | null, status: ServiceResponseStatus, info: ServiceResponseInfo | null, payload: JsonValue);
}

/**
 * A notification pushed by the runtime to every attached client.
 *
 * @remarks
 * The name selects the payload's class; the payload is narrowed by that class in the client.
 */
export declare class Event extends WireMessage {
  /**
   * Always `WireMessageKind.Event`.
   */
  public override readonly kind: WireMessageKind;
  /**
   * Name of the event, such as `run.updated`.
   */
  public readonly name: string;
  /**
   * The event's payload as JSON; `null` when the event carries none.
   */
  public readonly payload: JsonValue;

  /**
   * Initializes the event.
   * @param name The event's name; must not be blank.
   * @param payload The payload as JSON, or `null` for none.
   * @throws ArgumentException when the name is blank.
   */
  public constructor(name: string, payload: JsonValue);

  /**
   * Reads an event from untrusted JSON.
   * @param value The untrusted value, expected to carry `name` and `payload`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The event.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): Event;

  /**
   * Renders the message's own fields.
   * @returns The `name` and `payload` fields.
   */
  protected override toJsonFields(): JsonObject;
}

/**
 * Shortens a finished reply's steps, its commands, file changes and tool calls, to previews: each long string goes to its start, and the
 * step's `clips` name what was cut, so a reader reads it back with `MessageContentRead`.
 * @remarks
 * A string of at most `Resources.contentShortPreviewLength` characters, a step's title line, a patch's first line and the fields
 * `Resources.wholeStepFields` names stay whole. Steps of TeamRun's own tools are no steps here, since their texts are shown as messages.
 */
export declare class StepShortener {
  /**
   * Returns the details that are steps, the same objects in the same order.
   * @param details The details' JSON.
   */
  public static stepsIn(details: readonly JsonValue[]): JsonObject[];

  /**
   * Returns the step with its long strings cut to a length, or the same object when none is longer. A string already cut keeps the full
   * length its clip names.
   * @param step The step's JSON.
   * @param length The most characters a string keeps.
   */
  public static shortened(step: JsonObject, length: number): JsonObject;

  /**
   * Returns how many characters of a step's text always stay: its first line for a command or a file change, which is its title.
   * @param step The step's JSON.
   * @param text The step's text.
   */
  public static leastTextOf(step: JsonObject, text: JsonValue): number;

  /**
   * Returns how many characters of a string always stay: a patch's first line, and none of another string.
   * @param value The string.
   * @param segments The string's path in the step.
   */
  public static leastOf(value: string, segments: readonly (string | number)[]): number;

  /**
   * Returns whether the string at a path is never cut, as `Resources.wholeStepFields` names its field.
   * @param segments The string's path in the step.
   */
  public static staysWhole(segments: readonly (string | number)[]): boolean;

  /**
   * Returns a string's start, one character shorter where it would split a surrogate pair.
   * @param value The string.
   * @param end The most characters the start may hold.
   */
  public static previewOf(value: string, end: number): string;
}

/**
 * Turns text or a value received at a boundary into the wire message it carries.
 *
 * @remarks
 * This is the protocol's one dispatcher: it reads the `kind` field and hands the value to that
 * kind's `fromJson`. The result is the concrete message; callers narrow it with `instanceof`.
 *
 * @example
 * ```ts
 * const message = new WireDecoder().decodeText(line);
 * if (message instanceof Request)
 *   handle(message.method, message.payload);
 * ```
 */
export declare class WireDecoder {
  /**
   * Decodes one line of JSON text.
   * @param text The JSON text of one message.
   * @returns The concrete message: a `Hello`, `Request`, `Response`, or `Event`.
   * @throws JsonException when the text is not valid JSON, has no known `kind`, or fails that
   * kind's validation.
   */
  public decodeText(text: string): WireMessage;

  /**
   * Decodes an untrusted value that has already been parsed, such as a structured-clone payload.
   * @param value The untrusted value.
   * @returns The concrete message: a `Hello`, `Request`, `Response`, or `Event`.
   * @throws JsonException when the value has no known `kind` or fails that kind's validation.
   */
  public decodeValue(value: unknown): WireMessage;
}

/**
 * A provider's request for permission while producing a message, the choices the provider offers,
 * and the user's decision. TeamRun classifies the request for rendering and owns its status; the
 * provider's own kind and decision vocabulary travel verbatim. TeamRun never decides on the user's
 * behalf; a reply that ends first cancels the request.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class Approval {
  /**
   * Unique identifier.
   */
  public readonly id: string;
  /**
   * The provider's `Message` the request was raised in.
   */
  public readonly messageId: string;
  /**
   * TeamRun's classification of the request, used for rendering.
   */
  public readonly kind: ApprovalKind;
  /**
   * The provider's own name for the request, verbatim, such as `commandExecution` or a tool name.
   */
  public readonly nativeKind: string;
  /**
   * One line for the user, such as the command to run.
   */
  public readonly summary: string;
  /**
   * The provider's own detail, such as the command, its working directory, or the paths; `null`
   * when there is none.
   */
  public readonly payload: JsonValue;
  /**
   * The choices the provider offers, at least one, with distinct ids. The instance keeps its own
   * copy.
   */
  public readonly options: readonly ApprovalOption[];
  /**
   * Where the request stands.
   */
  public readonly status: ApprovalStatus;
  /**
   * The id of the chosen option once approved or denied, `null` while pending or when cancelled.
   */
  public readonly decision: string | null;
  /**
   * ISO 8601 timestamp of the request.
   */
  public readonly createdAt: string;
  /**
   * ISO 8601 timestamp of the decision or cancellation, `null` while pending.
   */
  public readonly decidedAt: string | null;
  /**
   * The questions of a `Question` approval, in the order asked; empty for every other kind.
   */
  public readonly questions: readonly ApprovalQuestion[];
  /**
   * The person's answers once a `Question` approval is approved, at most one per question; `null`
   * otherwise. A secret question's answer is left out, since it is never stored.
   */
  public readonly answers: readonly QuestionAnswer[] | null;
  /**
   * Whether `summary` is recorded as holding the whole request, character for character: every input, line break, space and hidden
   * character, and no reason or sub-agent beside it. The folder of a Codex command is in the payload alone. `false` whenever that
   * isn't known, for a request stored before it was recorded, for a payload with a part nested too deeply to keep, and for a partial approval.
   */
  public readonly isSummaryWhole: boolean;
  /**
   * What replaces the summary and the payload once the request has ended, for a call that types text; `null` for every other call and once
   * it has ended.
   */
  public readonly hidden: HiddenRequest | null;
  /**
   * Reason for an automatic refusal, or `null` for other requests and older records.
   */
  public readonly refusal: ApprovalRefusal | null;
  /**
   * The strings cut to a preview on the way to a window, each with its path in the approval and its full length; empty when nothing
   * was cut. The engine keeps the whole request, and the tool gets all of it.
   */
  public readonly clips: readonly ContentClip[];
  /**
   * The arrays and objects under the payload cut from their ends on the way to a window, each with its path in the approval and its
   * full count of entries; empty when nothing was cut.
   */
  public readonly cuts: readonly ContentClip[];

  /**
   * Initializes the approval.
   * @param id Unique identifier.
   * @param messageId The provider's `Message` the request was raised in.
   * @param kind TeamRun's classification of the request, used for rendering.
   * @param nativeKind The provider's own name for the request, verbatim, such as `commandExecution`
   * or a tool name.
   * @param summary One line for the user, such as the command to run.
   * @param payload The provider's own detail, such as the command, its working directory, or the
   * paths; `null` when there is none.
   * @param options The offered choices; copied, so later changes to the array do not reach the
   * approval.
   * @param status Where the request stands.
   * @param decision The id of the chosen option once approved or denied, `null` while pending or
   * when cancelled.
   * @param createdAt ISO 8601 timestamp of the request.
   * @param decidedAt ISO 8601 timestamp of the decision or cancellation, `null` while pending.
   * @param questions The questions of a `Question` approval; empty, the default, for every other
   * kind; copied.
   * @param answers The person's answers to an approved `Question` approval; `null`, the default,
   * otherwise; copied.
   * @param isSummaryWhole Whether the summary holds the whole request, character for character; `false`, the default, when that isn't
   * known.
   * @param clips The strings cut to a preview; empty by default; copied.
   * @param cuts The arrays and objects cut from their ends; empty by default; copied.
   * @param hidden What replaces the summary and the payload once the request has ended, without the clips and cuts; `null`, the default, when nothing does.
   * @param refusal Why the request was denied or cancelled automatically, or `null` by default.
   * @throws ArgumentException when a request that isn't pending has a hidden version; when the id, message id, native kind, summary, or creation timestamp
   * is blank; when no option is offered or two share an id; when a pending approval has a decision
   * time or a decided one has none; when an approved or denied approval names no decision or a
   * pending or cancelled one names one; when the decision names no offered option; when the
   * chosen option's outcome contradicts the status; when a `Question` approval asks no question,
   * two questions share an id, or another kind asks any; or when answers come on an approval that
   * isn't an approved `Question` approval, or name an unknown or repeated question.
   */
  public constructor(
    id: string,
    messageId: string,
    kind: ApprovalKind,
    nativeKind: string,
    summary: string,
    payload: JsonValue,
    options: readonly ApprovalOption[],
    status: ApprovalStatus,
    decision: string | null,
    createdAt: string,
    decidedAt: string | null,
    questions?: readonly ApprovalQuestion[],
    answers?: readonly QuestionAnswer[] | null,
    isSummaryWhole?: boolean,
    clips?: readonly ContentClip[],
    cuts?: readonly ContentClip[],
    hidden?: HiddenRequest | null,
    refusal?: ApprovalRefusal | null);

  /**
   * Whether anything of the request was clipped to a preview or cut from its end on the way to a window.
   */
  public get isPartial(): boolean;

  /**
   * Reads an approval from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `messageId`, `kind`, `nativeKind`,
   * `summary`, `payload`, the `options` array of objects, `status`, the nullable `decision`,
   * `createdAt`, and the nullable `decidedAt`, and optionally the `questions` and `answers`
   * arrays, which only a `Question` approval carries, `summaryWhole`, which is `false` when it's missing,
   * the `clips` and `cuts` arrays, and the `hidden` object of a pending call that types text.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The approval.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): Approval;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `id`, `messageId`, `kind`, `nativeKind`, `summary`, `payload`, the
   * `options` array of objects, `status`, the nullable `decision`, `createdAt`, and the nullable
   * `decidedAt`, then the `questions` array when it asks questions, the `answers` array when
   * they were answered, the `clips` and `cuts` arrays when something was cut, and the `hidden` object when it has one.
   */
  public toJson(): JsonObject;

  /**
   * Returns a decided copy, with the hidden version's summary and payload when it has one: the status follows the chosen option's outcome.
   * @param optionId Id of the chosen option.
   * @param decidedAt ISO 8601 timestamp of the decision.
   * @param answers The person's answers, kept only when the chosen option approves; `null` by
   * default.
   * @returns The copy.
   * @throws ArgumentException when the option is not one of the offered options, or the answers
   * don't fit the approval's questions.
   */
  public withDecision(optionId: string, decidedAt: string, answers?: readonly QuestionAnswer[] | null): Approval;

  /**
   * Records an automatic refusal, removing hidden typed text as for a personal decision.
   * @param optionId The denial option delivered to the provider, or `null` for cancellation.
   * @param decidedAt ISO 8601 timestamp of the refusal.
   * @param refusal Why the request ended.
   * @returns The ended copy.
   * @throws ArgumentException when the option is not a denial.
   */
  public withRefusal(optionId: string | null, decidedAt: string, refusal: ApprovalRefusal): Approval;

  /**
   * Returns a cancelled copy, with the hidden version's summary and payload when it has one, for a request whose reply ended first.
   * @param decidedAt ISO 8601 timestamp of the cancellation.
   * @returns The copy.
   */
  public withCancellation(decidedAt: string): Approval;

  /**
   * Returns a copy with the hidden version's summary and payload and the same status, for a record that must never hold the typed text.
   * @returns The copy, or this approval when it has no hidden version.
   */
  public withoutTypedText(): Approval;
}

/**
 * What an approval shows of a call that types text once the request has ended: the same call without the text.
 */
export declare class HiddenRequest {
  /**
   * One line for the user, without the typed text.
   */
  public readonly summary: string;
  /**
   * The request's detail, without the typed text.
   */
  public readonly payload: JsonValue;

  /**
   * Initializes the hidden version.
   * @param summary One line for the user; must not be blank.
   * @param payload The request's detail.
   * @throws ArgumentException when the summary is blank.
   */
  public constructor(summary: string, payload: JsonValue);

  /**
   * Reads a hidden version from a reader.
   * @param reader The reader of an object with `summary` and `payload`.
   * @returns The hidden version.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromReader(reader: JsonReader): HiddenRequest;

  /**
   * Renders the JSON object `fromReader` accepts.
   * @returns The object with `summary` and `payload`.
   */
  public toJson(): JsonObject;
}

/**
 * A command that a provider reports running in the background for a reply, or that TeamRun starts
 * for the teammate: what runs, where it stands, and the latest of its output. TeamRun keeps a
 * chat's tasks while it runs; they are not stored.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class BackgroundTask {
  /**
   * TeamRun's id for the task.
   */
  public readonly id: string;
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The id of the reply that started the task.
   */
  public readonly messageId: string;
  /**
   * The id of the kind that runs the task.
   */
  public readonly kind: string;
  /**
   * The command line, as the provider reports it.
   */
  public readonly command: string;
  /**
   * Where the task stands.
   */
  public readonly status: BackgroundTaskStatus;
  /**
   * The exit code the provider reports for an ended task, or `null` when it reports none.
   */
  public readonly exitCode: number | null;
  /**
   * ISO 8601 timestamp of the start.
   */
  public readonly startedAt: string;
  /**
   * ISO 8601 timestamp of the end, or `null` while the task runs.
   */
  public readonly endedAt: string | null;
  /**
   * The latest output, at most `Resources.maximumBackgroundTaskOutput` characters, or `null` where
   * a list left it out; `BackgroundTaskRead` gives it.
   */
  public readonly output: string | null;
  /**
   * The `SubAgent.toolUseId` of the sub-agent the task runs, whose stop is the task's, or `null` for a command.
   */
  public readonly subAgentId: string | null;
  /**
   * Whether a list cut the command to its first `Resources.maximumListedCommand` characters;
   * `BackgroundTaskRead` gives the whole command.
   */
  public readonly commandCut: boolean;
  /**
   * What the task is for, as the provider or the reply's step describes it, or `null` when it has
   * no description apart from its command.
   */
  public readonly description: string | null;
  /**
   * Why TeamRun ended the task itself, as a sentence a person reads, or `null` when it ended another way or no reason is known.
   */
  public readonly endReason: string | null;
  /**
   * Whether the task is what a finished command left running, such as a server it started; such a task holds nothing up,
   * so its reply can end, the chat can change and its session can be compacted while it runs.
   */
  public readonly isLeft: boolean;

  /**
   * Initializes the task.
   * @param id TeamRun's id for the task.
   * @param chatId The `Chat` id.
   * @param messageId The id of the reply that started the task.
   * @param kind The id of the kind that runs the task.
   * @param command The command line.
   * @param status Where the task stands.
   * @param exitCode The reported exit code, or `null`.
   * @param startedAt ISO 8601 timestamp of the start.
   * @param endedAt ISO 8601 timestamp of the end, or `null` while the task runs.
   * @param output The latest output, or `null` where it is left out.
   * @param subAgentId The `SubAgent.toolUseId` of the sub-agent the task runs, or `null`; blank is `null`.
   * @param commandCut Whether a list cut the command; `false` by default.
   * @param description What the task is for, or `null`, the default; blank is `null`.
   * @param endReason Why TeamRun ended the task itself, or `null`, the default; blank is `null`.
   * @param isLeft Whether the task is what a finished command left running; `false` by default.
   * @throws ArgumentException when `id`, `chatId`, `messageId`, `kind`, `command` or
   * `startedAt` is blank, when a running task has an end time or an ended one has none, or when a
   * running task has an exit code.
   */
  public constructor(
    id: string,
    chatId: string,
    messageId: string,
    kind: string,
    command: string,
    status: BackgroundTaskStatus,
    exitCode: number | null,
    startedAt: string,
    endedAt: string | null,
    output: string | null,
    subAgentId?: string | null,
    commandCut?: boolean,
    description?: string | null,
    endReason?: string | null,
    isLeft?: boolean);

  /**
   * Whether the task still runs.
   */
  public get isRunning(): boolean;

  /**
   * Reads the task from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `chatId`, `messageId`,
   * `kind`, `command`, `status`, the nullable integer `exitCode`, `startedAt`, the nullable
   * `endedAt`, and `output`, and optionally `subAgentId`, the booleans `commandCut` and `left`, `false` when missing, and the nullable `description` and `endReason`, `null` when missing.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The task.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): BackgroundTask;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `id`, `chatId`, `messageId`, `kind`, `command`, `status`,
   * the nullable `exitCode`, `startedAt`, the nullable `endedAt`, `output`, `subAgentId`, `commandCut`, the nullable `description` and `endReason`, and `left`.
   */
  public toJson(): JsonObject;

  /**
   * Returns a copy with more output, keeping the latest `Resources.maximumBackgroundTaskOutput`
   * characters; a task whose output is left out stays as it is.
   * @param text The new output.
   * @returns The copy.
   */
  public withOutput(text: string): BackgroundTask;

  /**
   * Returns a copy with its output left out, so a list of many tasks stays small; a task with no
   * output keeps its empty text, which says so.
   * @returns The copy.
   */
  public withoutOutput(): BackgroundTask;

  /**
   * Returns a copy for a list whose command, leading spaces left out, is cut to its first `Resources.maximumListedCommand`
   * characters, one fewer when the last would be the first half of a surrogate pair, with `commandCut` set and its output
   * left out, so opening it reads the whole task; a command that fits once its leading spaces are left out isn't cut,
   * and a task whose command fits stays as it is.
   * @returns The copy.
   */
  public withCommandCut(): BackgroundTask;

  /**
   * Returns an ended copy.
   * @param status How the task ended; not `Running`.
   * @param exitCode The reported exit code, or `null`.
   * @param endedAt ISO 8601 timestamp of the end.
   * @param endReason Why TeamRun ended the task itself; `null` by default.
   * @returns The copy.
   * @throws ArgumentException when `status` is `Running`.
   */
  public withEnd(status: BackgroundTaskStatus, exitCode: number | null, endedAt: string, endReason?: string | null): BackgroundTask;
}

/**
 * Parameters of `BackgroundTaskClearFinished`: a chat, and the end up to which its finished tasks are
 * forgotten. A window names the newest end it knew when it asked the person, so a task that ends while
 * the question is open, or before the request arrives, is kept.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class BackgroundTaskClearParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The `endedAt` of the newest `BackgroundTask` to forget, an ISO 8601 time.
   */
  public readonly endedAt: string;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param endedAt The `endedAt` of the newest `BackgroundTask` to forget.
   * @throws ArgumentException when `chatId` or `endedAt` is blank.
   */
  public constructor(chatId: string, endedAt: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `endedAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): BackgroundTaskClearParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `endedAt`.
   */
  public toJson(): JsonObject;
}

/**
 * A reminder that a teammate, or a chat's default, set for itself and that still waits: its text starts a reply once it is due.
 * @remarks
 * Instances are immutable.
 */
export declare class ChatReminder {
  /** TeamRun's id of it. */
  public readonly id: string;
  /** The `Chat` id. */
  public readonly chatId: string;
  /** The `Teammate` id, or `null` for the chat's default. */
  public readonly teammateId: string | null;
  /** The provider kind that runs it. */
  public readonly kind: string;
  /** The whole text. */
  public readonly text: string;
  /** When it is due next, as an ISO time. */
  public readonly dueAt: string;
  /** Its five-field schedule, in the computer's own time, such as `0 9 * * *`. */
  public readonly schedule: string;
  /** Whether it stays after it was due. */
  public readonly repeats: boolean;
  /**
   * Initializes the reminder.
   * @param id TeamRun's id of it.
   * @param chatId The `Chat` id.
   * @param teammateId The `Teammate` id, or `null` for the chat's default.
   * @param kind The provider kind that runs it.
   * @param text The whole text.
   * @param dueAt When it is due next, as an ISO time.
   * @param schedule Its five-field schedule.
   * @param repeats Whether it stays after it was due.
   * @throws ArgumentException when a text other than `teammateId` is blank.
   */
  public constructor(id: string, chatId: string, teammateId: string | null, kind: string, text: string, dueAt: string, schedule: string,
    repeats: boolean);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromReader(reader: JsonReader): ChatReminder;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/**
 * The result of `ReminderList`, `ReminderCancel`, `OwnReminderList` and `OwnReminderCancel` and the payload of `RemindersChanged`: the reminders that wait in a chat.
 * @remarks
 * Instances are immutable.
 */
export declare class ChatRemindersPayload {
  /** The `Chat` id. */
  public readonly chatId: string;
  /** The waiting reminders, the one that is due first on top, possibly none. */
  public readonly reminders: readonly ChatReminder[];
  /**
   * Initializes the payload.
   * @param chatId The `Chat` id.
   * @param reminders The waiting reminders.
   * @throws ArgumentException when `chatId` is blank or a reminder is another chat's.
   */
  public constructor(chatId: string, reminders: readonly ChatReminder[]);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ChatRemindersPayload;
  /** Returns the wire representation, with `chatId` and `reminders`. */
  public toJson(): JsonObject;
}

/**
 * The result of `UsedTeammateList` and the payload of `UsedTeammatesChanged`: the teammates in the order the person used them.
 * @remarks
 * Instances are immutable.
 */
export declare class UsedTeammatesPayload {
  /** The `Teammate` ids, the one used last first; those never used follow, the newest first. */
  public readonly teammateIds: readonly string[];
  /**
   * Initializes the payload.
   * @param teammateIds The `Teammate` ids, the one used last first.
   * @throws ArgumentException when an id is blank.
   */
  public constructor(teammateIds: readonly string[]);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): UsedTeammatesPayload;
  /** Returns the wire representation, with `teammateIds`. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ReminderCancel`: a chat and one of its waiting reminders.
 * @remarks
 * Instances are immutable.
 */
export declare class ReminderCancelParams {
  /** The `Chat` id. */
  public readonly chatId: string;
  /** The `ChatReminder` id. */
  public readonly reminderId: string;
  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param reminderId The `ChatReminder` id.
   * @throws ArgumentException when one of them is blank.
   */
  public constructor(chatId: string, reminderId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ReminderCancelParams;
  /** Returns the wire representation, with `chatId` and `reminderId`. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `OwnReminderList`: the running turn whose teammate's reminders to list.
 * @remarks
 * Instances are immutable.
 */
export declare class OwnReminderListParams {
  /** The running turn's sender token. */
  public readonly senderToken: string;
  /**
   * Initializes the parameters.
   * @param senderToken The running turn's sender token.
   * @throws ArgumentException when the token is blank.
   */
  public constructor(senderToken: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): OwnReminderListParams;
  /** Returns the wire representation, with `senderToken`. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `OwnReminderCancel`: a running turn and a waiting reminder of its teammate.
 * @remarks
 * Instances are immutable.
 */
export declare class OwnReminderCancelParams {
  /** The running turn's sender token. */
  public readonly senderToken: string;
  /** The `ChatReminder` id. */
  public readonly reminderId: string;
  /**
   * Initializes the parameters.
   * @param senderToken The running turn's sender token.
   * @param reminderId The `ChatReminder` id.
   * @throws ArgumentException when one of them is blank.
   */
  public constructor(senderToken: string, reminderId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): OwnReminderCancelParams;
  /** Returns the wire representation, with `senderToken` and `reminderId`. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `BackgroundTaskList`: a page of a chat's background tasks, the first one when
 * `afterTaskId` is `null`, else the finished tasks after that one; at most `limit` finished tasks.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class BackgroundTaskListParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * Return the finished tasks after this one, or `null` for the first page.
   */
  public readonly afterTaskId: string | null;
  /**
   * How many finished tasks at most; 1 through 500.
   */
  public readonly limit: number;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param afterTaskId Return the finished tasks after this one, or `null` for the first page.
   * @param limit How many finished tasks at most; 1 through 500.
   * @throws ArgumentException when `chatId` or a given `afterTaskId` is blank;
   * `ArgumentOutOfRangeException` when the limit is out of range.
   */
  public constructor(chatId: string, afterTaskId: string | null, limit: number);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, the nullable `afterTaskId`,
   * `limit`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): BackgroundTaskListParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `afterTaskId`, `limit`.
   */
  public toJson(): JsonObject;
}

/**
 * One page of a chat's background tasks: on the first page every running task, then the newest
 * finished commands; on a later page only finished commands. Each task leaves its output out and
 * carries at most `Resources.maximumListedCommand` characters of its command.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class BackgroundTaskPage {
  /**
   * The tasks: running ones first, then finished ones, each newest first.
   */
  public readonly tasks: readonly BackgroundTask[];
  /**
   * Whether finished commands lie after the last one; `false` when the page has none.
   */
  public readonly hasLater: boolean;
  /**
   * How many finished commands the whole chat holds.
   */
  public readonly count: number;

  /**
   * Initializes the page.
   * @param tasks The tasks, running ones first.
   * @param hasLater Whether finished commands lie after the last one.
   * @param count How many finished commands the whole chat holds.
   * @throws ArgumentOutOfRangeException when `count` is not a non-negative integer.
   */
  public constructor(tasks: readonly BackgroundTask[], hasLater: boolean, count: number);

  /**
   * Reads the page from untrusted JSON.
   * @param value The untrusted value, expected to carry `tasks`, `hasLater`, `count`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The page.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): BackgroundTaskPage;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `tasks`, `hasLater`, `count`.
   */
  public toJson(): JsonObject;
}

/**
 * One choice a provider offers for an approval request: the provider's own id for it, the label the
 * user sees, what choosing it means, and how long that lasts.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class ApprovalOption {
  /**
   * The provider-defined id, such as `accept` or `acceptForSession`; the adapter maps it back to
   * its own wire.
   */
  public readonly id: string;
  /**
   * The text shown to the user.
   */
  public readonly label: string;
  /**
   * Whether choosing it grants or refuses the request.
   */
  public readonly outcome: ApprovalOutcome;
  /**
   * How long the answer lasts.
   */
  public readonly scope: ApprovalScope;
  /**
   * The text to keep in place of the label once the request has ended, for a label that may repeat text the call types; `null` when the label
   * stays.
   */
  public readonly endedLabel: string | null;

  /**
   * Initializes the approval option.
   * @param id The provider-defined id, such as `accept` or `acceptForSession`; the adapter maps it
   * back to its own wire.
   * @param label The text shown to the user.
   * @param outcome Whether choosing it grants or refuses the request.
   * @param scope How long the answer lasts.
   * @param endedLabel The text to keep in place of the label once the request has ended, or `null` (the default) to keep the label.
   * @throws ArgumentException when the id or a label is blank.
   */
  public constructor(id: string, label: string, outcome: ApprovalOutcome, scope: ApprovalScope, endedLabel?: string | null);

  /**
   * The option as an ended request and the change feed keep it.
   * @returns The option with `endedLabel` as its label, or this option when it has none.
   */
  public ended(): ApprovalOption;

  /**
   * Reads an approval option from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `label`, `outcome`, and `scope`, and optionally `endedLabel`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The approval option.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ApprovalOption;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `id`, `label`, `outcome`, and `scope`, and `endedLabel` when the option has one.
   */
  public toJson(): JsonObject;
}

/**
 * One labeled detail of a `Permission` approval, as the request showed it.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class PermissionDetail {
  /**
   * The detail's label.
   */
  public readonly label: string;
  /**
   * How the window shows it.
   */
  public readonly kind: PermissionDetailKind;
  /**
   * The value; `null` exactly when the detail is a secret, whose value is never kept.
   */
  public readonly value: string | null;
  /**
   * Whether the window shows the value without its label, as the module that asked marked it; a secret still shows its label.
   */
  public readonly isBare: boolean;

  /**
   * Initializes the detail.
   * @param label The label; must not be blank.
   * @param kind How the window shows it.
   * @param value The value; `null` exactly for a secret.
   * @param isBare Whether the window shows the value without its label; `false` by default.
   * @throws ArgumentException when the label is blank, a secret has a value, or another detail has none.
   */
  public constructor(label: string, kind: PermissionDetailKind, value: string | null, isBare?: boolean);

  /**
   * Reads a detail from untrusted JSON.
   * @param value The untrusted value, expected to carry `label`, `kind`, and `value`, and `isBare` when true; a value without `isBare` isn't bare.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The detail.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): PermissionDetail;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `label`, `kind`, and `value`, and `isBare` only when true.
   */
  public toJson(): JsonObject;
}

/**
 * The payload of a `Permission` approval: the module that raised the request, what it is on, its risk, its details, and the
 * served tool call that asked, when the request names one.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class PermissionPayload {
  /**
   * The id of the module that raised the request.
   */
  public readonly module: string;
  /**
   * What the action is on, such as a chat's id; `null` when the request names nothing.
   */
  public readonly subject: string | null;
  /**
   * The request's risk.
   */
  public readonly risk: PermissionRisk;
  /**
   * The request's details, in order; a copy.
   */
  public readonly details: readonly PermissionDetail[];
  /**
   * The served tool call that asked, by the tool's served name and its input, as the call's step names them in `servedTool` and
   * `servedInput`; `null` when the request doesn't name its call, such as one raised outside a tool call, or by a Desktop that
   * doesn't name a question's call.
   */
  public readonly served: ServedCall | null;

  /**
   * Initializes the payload.
   * @param module The module's id; must not be blank.
   * @param subject What the action is on, or `null`.
   * @param risk The risk.
   * @param details The details.
   * @param served The served tool call that asked, or `null` (the default) when the request names none.
   * @throws ArgumentException when the module is blank.
   */
  public constructor(module: string, subject: string | null, risk: PermissionRisk, details: readonly PermissionDetail[],
    served?: ServedCall | null);

  /**
   * Reads a payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `module`, `subject`, `risk`, and `details`, and optionally `servedTool`
   * with its `servedInput` object.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when a field is missing or invalid, or `servedTool` comes without its `servedInput`; the exception names
   * the field's path.
   */
  public static fromJson(value: unknown, path?: string): PermissionPayload;

  /**
   * Whether the request was asked by the served call a step names.
   * @param tool The step's `servedTool`.
   * @param input The step's `servedInput`.
   * @returns `true` when the payload names its call and both the tool and the input match it, compared with object keys in any
   * order and without the text of `Resources.hiddenInputFields`, which the step may hide,
   * and with a summary that repeats it hidden as the step hides it (`TypedSummary`); `false` otherwise, including for a step without its input.
   */
  public isCallOf(tool: JsonValue | undefined, input: JsonValue | undefined): boolean;

  /**
   * Returns the request without the text a typing call sends: its served input masked, only the details known never
   * to hold the text, which are none of a module it doesn't know, and no subject, since Terminal's is a hash of the keys.
   * @returns The copy, or this payload when its call types no text.
   */
  public withoutTypedText(): PermissionPayload;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `module`, `subject`, `risk`, and `details`, and `servedTool` and `servedInput` when the payload names
   * its call.
   */
  public toJson(): JsonObject;
}

/**
 * A call of one of TeamRun's tools: its served name and its input.
 */
export declare class ServedCall {
  /**
   * The tool's name.
   */
  public readonly tool: string;
  /**
   * The call's input.
   */
  public readonly input: JsonObject;

  /**
   * Initializes the call.
   * @param tool The tool's name.
   * @param input The call's input.
   * @throws ArgumentException when the tool is blank.
   */
  public constructor(tool: string, input: JsonObject);
}

/**
 * Hides the summary an agent gives a call that types text, when it repeats that text.
 */
export declare class TypedSummary {
  /**
   * Hides the input's summary when it contains a text the call types, ignoring spaces and control characters at that text's ends.
   * @param tool The tool's name, without the server's.
   * @param input The call's input, with its typed text still in it.
   * @returns The input with `Resources.hiddenSummary` as its summary; the same input when the summary repeats nothing, or when the tool types no
   * text or takes no summary.
   */
  public static hideIn(tool: string, input: JsonObject): JsonObject;
}

/**
 * One question of a `Question` approval, as the provider asked it.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class ApprovalQuestion {
  /**
   * The provider's id for the question, or its position when the provider gives none; the adapter
   * maps answers back by it.
   */
  public readonly id: string;
  /**
   * The short header shown as a tag beside the question, such as `Platform`; empty when the
   * provider gives none.
   */
  public readonly header: string;
  /**
   * The question itself.
   */
  public readonly text: string;
  /**
   * The options offered, in order; empty when the question takes only the person's own text.
   */
  public readonly options: readonly QuestionOption[];
  /**
   * Whether the person may choose several options.
   */
  public readonly multiple: boolean;
  /**
   * Whether the person may answer with their own text, as "Other…".
   */
  public readonly other: boolean;
  /**
   * Whether the person's text is masked while typed and never stored.
   */
  public readonly secret: boolean;

  /**
   * Initializes the question.
   * @param id The provider's id for the question, or its position.
   * @param header The short header; empty when the provider gives none.
   * @param text The question itself.
   * @param options The options offered; copied.
   * @param multiple Whether the person may choose several options.
   * @param other Whether the person may answer with their own text.
   * @param secret Whether the person's text is masked and never stored.
   * @throws ArgumentException when the id or text is blank, two options share a label, or the
   * question offers no option and takes no text.
   */
  public constructor(id: string, header: string, text: string, options: readonly QuestionOption[], multiple: boolean, other: boolean, secret: boolean);

  /**
   * Reads a question from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `header`, `text`, the `options` array
   * of objects, `multiple`, `other`, and `secret`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The question.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ApprovalQuestion;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `id`, `header`, `text`, the `options` array of objects, `multiple`,
   * `other`, and `secret`.
   */
  public toJson(): JsonObject;
}

/**
 * One option of an `ApprovalQuestion`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class QuestionOption {
  /**
   * The option's text, which is also what an answer names.
   */
  public readonly label: string;
  /**
   * What choosing it means; empty when the provider gives none.
   */
  public readonly description: string;

  /**
   * Initializes the option.
   * @param label The option's text.
   * @param description What choosing it means; empty when the provider gives none.
   * @throws ArgumentException when the label is blank.
   */
  public constructor(label: string, description: string);

  /**
   * Reads an option from untrusted JSON.
   * @param value The untrusted value, expected to carry `label` and `description`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The option.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): QuestionOption;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `label` and `description`.
   */
  public toJson(): JsonObject;
}

/**
 * The person's answer to one `ApprovalQuestion`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class QuestionAnswer {
  /**
   * The id of the question answered.
   */
  public readonly questionId: string;
  /**
   * The labels of the chosen options, in the question's order.
   */
  public readonly choices: readonly string[];
  /**
   * The person's own text, `null` when they gave none.
   */
  public readonly text: string | null;

  /**
   * Initializes the answer.
   * @param questionId The id of the question answered.
   * @param choices The labels of the chosen options; copied.
   * @param text The person's own text; blank text is kept as `null`.
   * @throws ArgumentException when the question id is blank, a choice is blank or repeated, or the
   * answer has no choice and no text.
   */
  public constructor(questionId: string, choices: readonly string[], text: string | null);

  /**
   * Reads an answer from untrusted JSON.
   * @param value The untrusted value, expected to carry `questionId`, the `choices` array of
   * strings, and the nullable `text`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The answer.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): QuestionAnswer;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `questionId`, the `choices` array, and the nullable `text`.
   */
  public toJson(): JsonObject;
}

/**
 * A chat, in a project or without one: the thread in which the user explains work and receives results.
 * Messages and turns reference it; a project can hold many. A chat without a project runs in an empty folder of its own
 * in TeamRun's data folder.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class Chat {
  /**
   * Unique identifier.
   */
  public readonly id: string;
  /**
   * The `Project` id, or `null` for a chat without a project.
   */
  public readonly projectId: string | null;
  /**
   * Display title, by default the first line of the first message.
   */
  public readonly title: string;
  /**
   * ISO 8601 timestamp of creation.
   */
  public readonly createdAt: string;
  /**
   * ISO 8601 timestamp of the last message or change.
   */
  public readonly updatedAt: string;
  /**
   * Whether the next reply must start a fresh provider session fed with the kept transcript (set by a rewind, cleared
   * by the next send).
   */
  public readonly sessionReset: boolean;
  /**
   * The provider session a rewind forked through the last kept reply, or `null`; the next send on
   * that kind and provider resumes it instead of the session the history names. Never set
   * together with `sessionReset`.
   */
  public readonly forkedSession: ForkedSession | null;
  /**
   * The teammate who answers in the chat when a message addresses no one. `null` when none is chosen. It may name a teammate
   * that has since been deleted or left the chat; a send then treats it as none.
   * In a chat from an earlier version it can hold the settings of the default teammate it had, which `inheritance` then replaces.
   * Rows stored before it existed read as `null`.
   */
  public readonly responder: ChatResponder | null;
  /**
   * Whether the chat was changed: renamed or moved, a teammate added or removed, or its kind, provider, model, effort
   * or responder chosen by the person. New chat reuses only an empty chat without it. Rows stored before it existed
   * read as `false`.
   */
  public readonly edited: boolean;
  /**
   * The folder a chat without a project works in, its attached folder or else its own folder; `null` in a project. The runtime sets it
   * each time it reads the chat, so a stored value never counts.
   */
  public readonly folder: string | null;
  /**
   * Whether the chat plans first: each member's replies start in its provider's plan mode, until that member's plan is approved or the
   * person turns it off.
   */
  public readonly planFirst: boolean;

  /**
   * The teammates whose plan was approved since Plan first last turned on, whose replies no longer plan first.
   */
  public readonly approvedPlanTeammates: readonly string[];

  /**
   * Whether a plan of the chat's own provider, answering with no teammate, was approved since Plan first last turned on.
   */
  public readonly approvedResponderPlan: boolean;

  /**
   * Whether a person chose the title, which TeamRun then never replaces with one it makes.
   */
  public readonly titleChosen: boolean;

  /**
   * The existing folder a person attached to a chat without a project, which its teammates work in, in place, instead of its own
   * folder; `null` when none is attached, and always in a project. Written only when set.
   */
  public readonly attachedFolder: string | null;
  /**
   * The organization and teammate whose Organization chat this is, or `null` for any other chat. Written only when set.
   */
  public readonly organizationChat: OrganizationChat | null;
  /**
   * The unit or teammate of an organization the chat is placed under, or `null` for a chat in Chats. Written only when set.
   */
  public readonly place: ChatPlace | null;
  /**
   * The existing folders a person added to the chat, which its teammates can read and edit beside its main folder, as absolute paths in
   * the order added; a folder that went missing stays listed. Written only when there are any.
   */
  public readonly extraFolders: readonly string[];
  /**
   * The GitHub accounts, by login, a person let the chat's turns sign in with though another is the default, in the order answered.
   * Written only when there are any.
   */
  public readonly allowedGitHubAccounts: readonly string[];
  /** The GitHub accounts, by login, a person refused for the chat's turns, which sign in with the default account instead. Written only when there are any. */
  public readonly refusedGitHubAccounts: readonly string[];
  /**
   * The settings last chosen in the chat for the default teammate, kept while `responder` is a named teammate or none; `null` while
   * `responder` is the default teammate, or when none was chosen. Written only when set.
   */
  public readonly defaultResponder: ChatResponder | null;
  /**
   * The folder TeamRun keeps for a chat without a project, whichever folder the chat works in now; `null` for a chat in a project.
   * It is never an attached folder or an organization's. Written only when set.
   */
  public readonly ownFolder: string | null;
  /**
   * The Browser workspaces the chat had before it moved, the latest first, since a page that was open then stays in the workspace it was opened in.
   * It never holds `pageWorkspace`. Written only when there are any.
   */
  public readonly pageWorkspaces: readonly string[];
  /**
   * What the default teammate left in a chat from before every reply came from a teammate, for the one who goes on there; `null` in any other chat,
   * and once a teammate went on. Written only when set.
   */
  public readonly inheritance: ChatInheritance | null;
  /**
   * The chat's place in the archive, or `null` for a chat that isn't archived. Written only when set.
   */
  public readonly archive: ChatArchive | null;
  /**
   * The message from another chat or the command line that last took the chat back from the archive, or `null` when the person did, or when it is
   * archived again. Written only when set.
   */
  public readonly returnedBy: ChatReturn | null;

  /**
   * Initializes the chat.
   * @param id Unique identifier.
   * @param projectId The `Project` id, or `null` for a chat without a project.
   * @param title Display title: the first line of the first message until a title a model made arrives, or the one a person chose.
   * @param createdAt ISO 8601 timestamp of creation.
   * @param updatedAt ISO 8601 timestamp of the last message or change.
   * @param forkedSession The forked session a rewind left, or `null` (the default).
   * @param sessionReset Whether the next reply must start a fresh provider session fed with the transcript (set by a
   * rewind, cleared by the next send); `false` by default.
   * @param responder The responder chosen to answer a message that addresses no one, or `null` (the default).
   * @param edited Whether the chat was changed; `false` by default.
   * @param folder The chat's own folder, or `null` (the default).
   * @param planFirst Whether the chat plans first; `false` by default.
   * @param approvedPlanTeammates The teammates whose plan was approved since Plan first turned on; none by default.
   * @param approvedResponderPlan Whether the chat's own provider's plan was approved since Plan first turned on; `false` by default.
   * @param titleChosen Whether a person chose the title; `false` by default.
   * @param attachedFolder The folder a person attached, or `null` (the default).
   * @param organizationChat The organization and teammate whose Organization chat this is, or `null` (the default).
   * @param place The unit or teammate the chat is placed under, or `null` (the default).
   * @param extraFolders The folders a person added beside the main folder; none by default.
   * @param allowedGitHubAccounts The GitHub accounts a person let the chat sign in with; none by default.
   * @param refusedGitHubAccounts The GitHub accounts a person refused for the chat; none by default.
   * @param defaultResponder The default teammate's settings kept while another answers, or `null` (the default).
   * @param ownFolder The folder TeamRun keeps for the chat, or `null` (the default).
   * @param pageWorkspaces The Browser workspaces the chat had before it moved, the latest first; none by default.
   * @throws ArgumentException when the id, a given project id, the title, a timestamp, a given folder, a given attached folder, a given
   * own folder, an extra folder, an approved teammate, a GitHub account, or a Browser workspace is blank.
   */
  public constructor(
    id: string,
    projectId: string | null,
    title: string,
    createdAt: string,
    updatedAt: string,
    sessionReset?: boolean,
    forkedSession?: ForkedSession | null,
    responder?: ChatResponder | null,
    edited?: boolean,
    folder?: string | null,
    planFirst?: boolean,
    approvedPlanTeammates?: readonly string[],
    approvedResponderPlan?: boolean,
    titleChosen?: boolean,
    attachedFolder?: string | null,
    organizationChat?: OrganizationChat | null,
    place?: ChatPlace | null,
    extraFolders?: readonly string[],
    allowedGitHubAccounts?: readonly string[],
    refusedGitHubAccounts?: readonly string[],
    defaultResponder?: ChatResponder | null,
    ownFolder?: string | null,
    pageWorkspaces?: readonly string[],
    inheritance?: ChatInheritance | null,
    archive?: ChatArchive | null,
    returnedBy?: ChatReturn | null);

  /** Whether the chat is archived. */
  public get isArchived(): boolean;

  /**
   * The Browser workspace a page the chat opens now belongs to: its project's id, or `Resources.projectlessPageProfile` without a project.
   */
  public get pageWorkspace(): string;

  /**
   * Gives the folder the chat's replies work in: its project's, or without a project the attached folder, else its organization's default folder,
   * else the chat's own.
   * @param projectRoot The root of the chat's project, or `null` when it has none or it can't be found.
   * @param organizations The organizations, among them the one the chat belongs to or is placed in.
   * @returns The folder, or `null` when the chat's project has no known root.
   */
  public mainFolderIn(projectRoot: string | null, organizations: readonly Organization[]): string | null;

  /**
   * Reads a chat from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `projectId`, `title`, `createdAt`,
   * and `updatedAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The chat.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): Chat;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `id`, `projectId`, `title`, `createdAt`, `updatedAt`, `sessionReset`, `forkedSession`,
   * `responder`, `edited` and `folder`, and `planFirst` only when it is `true`.
   */
  public toJson(): JsonObject;

  /**
   * Returns a copy marked as changed, keeping everything else, its update time included.
   * @returns The copy.
   */
  public asEdited(): Chat;

  /**
   * Returns a copy with the title a person chose, marked as changed.
   * @param title The new display title.
   * @param updatedAt The new update timestamp.
   * @returns The copy.
   */
  public withChosenTitle(title: string, updatedAt: string): Chat;

  /**
   * The settings the chat has now for the default teammate: `responder`'s when that is the default teammate, or else `defaultResponder`'s.
   */
  public get defaultSettings(): ChatResponder | null;

  /**
   * Returns a copy with another chosen responder, keeping the update time, so choosing one doesn't move the chat in
   * the newest-first list. It keeps the default teammate's settings in `defaultResponder` while another answers.
   * @param responder The responder chosen to answer a message that addresses no one, or `null` for none.
   * @returns The copy.
   */
  public withResponder(responder: ChatResponder | null): Chat;

  /**
   * Whether a member's replies plan first: the chat plans first and that member's plan wasn't approved since.
   * @param teammateId The teammate, or `null` for the chat's own provider.
   * @returns Whether its replies start in its provider's plan mode.
   */
  public plansFirst(teammateId: string | null): boolean;

  /**
   * What a person answered when asked whether the chat may sign in with a GitHub account other than the default.
   * @param login The account's login.
   * @returns `true` when allowed, `false` when refused, or `null` when never asked.
   */
  public gitHubAccountAnswerOf(login: string): boolean | null;

  /**
   * Returns a copy that remembers a person's answer for a GitHub account, replacing an earlier one for it.
   * @param login The account's login.
   * @param isAllowed Whether the chat may sign in with it.
   * @param updatedAt ISO 8601 timestamp of the change.
   * @returns The copy.
   */
  public withGitHubAccountAnswer(login: string, isAllowed: boolean, updatedAt: string): Chat;

  /**
   * Returns a copy that plans first or not, for every member again, keeping the update time, so the choice doesn't move the chat in the
   * newest-first list.
   * @param planFirst Whether the chat plans first.
   * @returns The copy, with no approved plans.
   */
  public withPlanFirst(planFirst: boolean): Chat;

  /**
   * Returns a copy in which a member's plan is approved, so that member's replies no longer plan first while the others' still do.
   * @param teammateId The teammate, or `null` for the chat's own provider.
   * @returns The copy, keeping the update time; this chat itself when it doesn't plan first.
   */
  public withPlanApproved(teammateId: string | null): Chat;

  /**
   * Returns a copy in which a member's plan is no longer approved, so that member's replies plan first again.
   * @param teammateId The teammate, or `null` for the chat's own provider.
   * @returns The copy, keeping the update time; this chat itself when it doesn't plan first.
   */
  public withPlanReopened(teammateId: string | null): Chat;

  /**
   * Returns a copy with another title and update time.
   * @param title The new title; must not be blank.
   * @param updatedAt ISO 8601 timestamp of the change.
   * @returns The copy.
   * @throws ArgumentException when the title or the timestamp is blank.
   */
  public withTitle(title: string, updatedAt: string): Chat;

  /**
   * A copy under another project, which has no folder of its own.
   * @param projectId The id of the project the chat moves to; must not be blank.
   * @param updatedAt ISO 8601 timestamp of the change.
   * @returns The copy.
   * @throws ArgumentException when the project id or the timestamp is blank.
   */
  public withProjectId(projectId: string, updatedAt: string): Chat;

  /**
   * A copy with its own folder set, keeping everything else.
   * @param folder The chat's own folder, or `null`.
   * @returns The copy.
   * @throws ArgumentException when the folder is blank.
   */
  public withFolder(folder: string | null): Chat;

  /**
   * A copy with the folder TeamRun keeps for the chat, keeping everything else.
   * @param ownFolder The folder TeamRun keeps for the chat.
   * @returns The copy.
   * @throws ArgumentException when the folder is blank.
   */
  public withOwnFolder(ownFolder: string): Chat;

  /**
   * A copy with an attached folder set or cleared, keeping everything else.
   * @param attachedFolder The folder a person attached, or `null` to detach it.
   * @param updatedAt ISO 8601 timestamp of the change.
   * @returns The copy.
   * @throws ArgumentException when the attached folder or the timestamp is blank.
   */
  public withAttachedFolder(attachedFolder: string | null, updatedAt: string): Chat;

  /**
   * A copy with the given extra folders, keeping everything else.
   * @param extraFolders The folders a person added beside the main folder.
   * @param updatedAt ISO 8601 timestamp of the change.
   * @returns The copy.
   * @throws ArgumentException when an extra folder or the timestamp is blank.
   */
  public withExtraFolders(extraFolders: readonly string[], updatedAt: string): Chat;

  /**
   * A copy that is no longer an organization's chat, keeping everything else, for a chat whose organization is deleted.
   * @returns The copy.
   */
  public withoutOrganizationChat(): Chat;

  /**
   * Returns a copy placed under a unit or teammate, or taken back to Chats.
   * @param place The place, or `null` for none.
   * @param updatedAt ISO 8601 timestamp of the change.
   * @returns The copy.
   */
  public withPlace(place: ChatPlace | null, updatedAt: string): Chat;

  /**
   * Returns a copy with the session-reset mark changed.
   * @param sessionReset The mark.
   * @param updatedAt ISO 8601 timestamp of the change.
   * @returns The copy.
   */
  public withSessionReset(sessionReset: boolean, updatedAt: string): Chat;

  /**
   * Returns a copy with the forked session (and the reset mark cleared).
   * @param forkedSession The forked session, or `null` to clear it.
   * @param updatedAt ISO 8601 timestamp of the change.
   * @returns The copy.
   */
  public withForkedSession(forkedSession: ForkedSession | null, updatedAt: string): Chat;

  /**
   * Returns a copy in which a teammate goes on from what the default teammate left: it answers there, has the default's approved plan, and nothing is left to go on from.
   * @param teammateId The teammate.
   * @returns The copy.
   */
  public withHeir(teammateId: string): Chat;

  /**
   * Whether a teammate goes on in this chat only once the person has chosen its mode there.
   * @param teammateId The teammate, or `null`.
   * @returns Whether its mode is asked for.
   */
  public asksModeOf(teammateId: string | null): boolean;

  /**
   * Returns a copy in which the inheritance's `heirId` answers, and waits for its mode.
   * @param inheritance What the default teammate left, with the teammate.
   * @returns The copy.
   */
  public withModeAsked(inheritance: ChatInheritance): Chat;

  /**
   * Returns a copy that is archived, or no longer is; `updatedAt` stays, since nothing in the chat changes.
   * @param archive Its place in the archive, or `null` to take it back.
   * @param returnedBy The message that takes it back, or `null` (the default).
   * @returns The copy.
   */
  public withArchive(archive: ChatArchive | null, returnedBy?: ChatReturn | null): Chat;
}

/**
 * The message that took a chat back from the archive.
 */
export declare class ChatReturn {
  /** The message's id. */
  public readonly messageId: string;
  /** Who sent it. */
  public readonly senderName: string;

  /**
   * Initializes the return.
   * @throws ArgumentException when a value is blank.
   */
  public constructor(messageId: string, senderName: string);

  /**
   * Reads the return from a reader over its JSON.
   * @throws JsonException when the value does not match.
   */
  public static fromReader(reader: JsonReader): ChatReturn;

  /** Renders the wire shape. */
  public toJson(): JsonObject;
}

/**
 * An archived chat's place in the archive.
 */
export declare class ChatArchive {
  /** When the chat was archived, as an ISO 8601 time. */
  public readonly at: string;
  /** When the person last looked at it since, or `at`. */
  public readonly seenAt: string;
  /** Whether a reply ended in it after `seenAt`. */
  public readonly hasNews: boolean;

  /**
   * Initializes the place.
   * @throws ArgumentException when a time is blank.
   */
  public constructor(at: string, seenAt?: string, hasNews?: boolean);

  /**
   * Reads the place from a reader over its JSON.
   * @throws JsonException when the value does not match.
   */
  public static fromReader(reader: JsonReader): ChatArchive;

  /** Returns the place with news when a reply that ended at `endedAt` ended after `seenAt`, else itself. */
  public withReply(endedAt: string): ChatArchive;

  /** Returns the place without news, looked at `seenAt`. */
  public seen(seenAt: string): ChatArchive;

  /** Renders the wire shape. */
  public toJson(): JsonObject;
}

/**
 * What the default teammate left in a chat from before every reply came from a teammate.
 */
export declare class ChatInheritance {
  /** The kind, model, effort, speed and mode the default teammate had there, or `null` when none was chosen. */
  public readonly requested: RequestedSettings | null;
  /** Its `Provider` id, or `null` for the provider's default profile or when none was chosen. */
  public readonly providerId: string | null;
  /** Whether the next reply must start a new session. */
  public readonly sessionReset: boolean;
  /** The session a rewind left for the next reply, or `null`. */
  public readonly forkedSession: ForkedSession | null;
  /** Whether the person approved its plan while the chat plans first. */
  public readonly planApproved: boolean;
  /**
   * The teammate who goes on in the chat once the person has chosen its mode there, since no mode of the chat's provider is within both the chat's
   * and the teammate's own; `null` while no choice is needed. Written only when set.
   */
  public readonly heirId: string | null;

  /**
   * Initializes the inheritance.
   * @param requested The settings, or `null`.
   * @param providerId The provider id, or `null`; must not be blank.
   * @param sessionReset Whether the next reply starts a new session; `false` by default.
   * @param forkedSession The session a rewind left; `null` by default.
   * @param planApproved Whether its plan is approved; `false` by default.
   * @param heirId The teammate who waits for a mode; `null` by default.
   * @throws ArgumentException when the provider id is blank.
   */
  public constructor(requested: RequestedSettings | null, providerId: string | null, sessionReset?: boolean, forkedSession?: ForkedSession | null,
    planApproved?: boolean, heirId?: string | null);

  /**
   * Returns a copy in which a teammate waits for its mode, or none does.
   * @param heirId The teammate, or `null`.
   * @param requested The settings the chat had; the ones it holds by default.
   * @param providerId Their provider; the one it holds by default.
   * @returns The copy.
   */
  public withHeir(heirId: string | null, requested?: RequestedSettings | null, providerId?: string | null): ChatInheritance;

  /**
   * Reads the inheritance from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The inheritance.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatInheritance;

  /**
   * Reads the inheritance from a reader positioned on its object.
   * @param reader The reader.
   * @returns The inheritance.
   */
  public static fromReader(reader: JsonReader): ChatInheritance;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * The provider session a rewind forked, bound to the kind and provider it was forked for.
 */
export declare class ForkedSession {
  /**
   * The kind's id.
   */
  public readonly kind: string;
  /**
   * The `Provider` id, or `null` for the provider's default profile.
   */
  public readonly providerId: string | null;
  /**
   * The provider's own id of the forked session, or of the session to fork when `resumeAt` is set.
   */
  public readonly nativeSessionId: string;
  /**
   * The provider's own id of the turn the next turn resumes `nativeSessionId` at, forking it there, for a provider
   * that forks when it resumes; `null` when the session is already forked.
   */
  public readonly resumeAt: string | null;
  /**
   * The provider's own id of the session it was forked from, whose replies it holds, or `null` when that isn't known.
   */
  public readonly origin: string | null;

  /**
   * Initializes the forked session.
   * @param kind The kind id; must not be blank.
   * @param providerId The provider id, or `null`.
   * @param nativeSessionId The forked session id; must not be blank.
   * @param resumeAt The turn to resume at and fork from, or `null`; `null` by default; must not be blank.
   * @param origin The session it was forked from, or `null`; `null` by default; must not be blank.
   * @throws ArgumentException when a text is blank.
   */
  public constructor(kind: string, providerId: string | null, nativeSessionId: string, resumeAt?: string | null, origin?: string | null);

  /**
   * Reads the forked session from untrusted JSON.
   * @param value The untrusted value, expected to carry `kind`, the nullable `providerId`,
   * `nativeSessionId`, and the optional, nullable `resumeAt` and `origin`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The forked session.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ForkedSession;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `kind`, `providerId`, `nativeSessionId`, `resumeAt`, and `origin` when it is known.
   */
  public toJson(): JsonObject;

  /**
   * Returns a copy that names the session it was forked from.
   * @param origin The session, or `null`.
   * @returns The copy.
   */
  public withOrigin(origin: string | null): ForkedSession;

  /**
   * Returns whether a send on the given kind and provider continues this session.
   * @param kind The kind id.
   * @param providerId The provider id, or `null`.
   * @returns `true` when both match.
   */
  public matches(kind: string, providerId: string | null): boolean;
}

/**
 * One entry of a chat: what the user sent, a provider's reply to it, or a note from
 * TeamRun. A message is made of ordered details; a provider's reply also carries the provenance of
 * the run that produced it and moves through the open statuses while that run lasts.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class Message {
  /** Named author id; null for the user and the unnamed default participant. */
  public readonly teammateId: string | null;
  /** The author's name at message creation, retained after rename or deletion. */
  public readonly teammateName: string | null;
  /** Resolved mentions of a user message or a teammate's reply, with their historical names. */
  public readonly mentions: readonly TeammateMention[];
  /**
   * Whether this is a reply that never ran, because the teammate's running reply read the urgent message it waited for. A list of a
   * chat's messages leaves it out.
   */
  public get isReadElsewhere(): boolean;
  /**
   * The teammate and chat that sent a user message with `teamrun send` from inside a chat; `null` for one the person sent.
   * Omitted from JSON when `null`.
   */
  public readonly sender: MessageSender | null;
  /**
   * True on a message the runtime cut by its details to fit a reply or event under the frame limit: it holds its details up to
   * some sequence, and `MessageDetailsPage` reads the rest after the last one it holds. False for a whole message; omitted from
   * JSON when false.
   */
  public readonly hasEarlierDetails: boolean;
  /**
   * The files the whole reply changed, each with the lines it added and removed, on a message the runtime shortened or cut by its details,
   * whose own details then no longer give them; `null` on every other message, and then omitted from JSON.
   */
  public readonly files: readonly FileChangeSummary[] | null;
  /**
   * Whether another chat waited for this reply's answer from its start, so its text is for that chat; it stays set once the wait is over.
   */
  public readonly isAwaited: boolean;
  /**
   * Whether another chat's message started this reply, also through background tasks that replies to it started; false for a reply stored
   * before this was kept.
   */
  public readonly isChatStarted: boolean;
  /**
   * The sizes the pictures the reply links or wrote show at, which Core adds after the reply ended; empty when unknown and then omitted from
   * JSON. Every copy of the message keeps them. An entry that can't be used is left out when the message is read.
   */
  public readonly pictureSizes: readonly PictureSize[];
  /**
   * Durable attachment metadata, without file bytes; copied on construction. Empty for older messages.
   */
  public readonly attachments: readonly MessageAttachment[];
  /**
   * Unique identifier.
   */
  public readonly id: string;
  /**
   * The `Chat` the message belongs to.
   */
  public readonly chatId: string;
  /**
   * Position within the chat, a non-negative integer, unique per chat.
   */
  public readonly sequence: number;
  /**
   * Who sent it.
   */
  public readonly author: MessageAuthor;
  /**
   * The `Message` this one answers, or `null` for the user's own messages.
   */
  public readonly inReplyTo: string | null;
  /**
   * Where the message stands.
   */
  public readonly status: MessageStatus;
  /**
   * The ordered pieces of the message; empty while a provider's reply is pending. The instance
   * keeps its own copy.
   */
  public readonly details: readonly MessageDetail[];
  /**
   * Where a provider's reply came from; `null` for every other author.
   */
  public readonly provenance: Provenance | null;
  /**
   * ISO 8601 timestamp of creation; for a provider's reply, the creation time of the message it answers.
   */
  public readonly createdAt: string;
  /**
   * ISO 8601 timestamp when a provider's reply began running; `null` for other authors, for a reply still waiting for its turn,
   * and for one that ended before it ran.
   */
  public readonly startedAt: string | null;
  /**
   * ISO 8601 timestamp when the message reached an ended status, `null` while open.
   */
  public readonly endedAt: string | null;

  /**
   * Initializes the message.
   * @param id Unique identifier.
   * @param chatId The `Chat` the message belongs to.
   * @param sequence Position within the chat, a non-negative integer, unique per
   * chat.
   * @param author Who sent it.
   * @param inReplyTo The `Message` this one answers, or `null` for the user's own messages.
   * @param status Where the message stands.
   * @param details The pieces; copied, so later changes to the array do not reach the message.
   * @param provenance Where a provider's reply came from; `null` for every other author.
   * @param createdAt ISO 8601 timestamp of creation; for a provider's reply, the creation time of the message it answers.
   * @param startedAt ISO 8601 timestamp when a provider's reply began running; `null` for other authors, for a reply still
   * waiting for its turn, and for one that ended before it ran.
   * @param endedAt ISO 8601 timestamp when the message reached an ended status, `null` while open.
   * @param attachments Saved attachment metadata, copied; defaults to empty and is omitted from JSON when empty.
   * @param hasEarlierDetails Whether the runtime cut the message's earlier details off; false by default.
   * @param files The files the whole reply changed, copied, on a message the runtime shortened or cut; `null` by default.
   * @param isAwaited Whether another chat waits for this reply's answer; false by default.
   * @param isChatStarted Whether another chat's message started this reply; false by default.
   * @param pictureSizes The sizes the reply's linked and written pictures show at, copied; none by default.
   * @throws ArgumentException when the id, chat id, or creation timestamp is blank, when
   * `inReplyTo` is present but blank, when provenance is present on a message that is not a
   * provider's or absent on one that is, when an end time is present on an open message or
   * absent on an ended one, or when a start time is blank, present on a message that is not a
   * provider's or on a pending one, or absent on a provider's running or awaiting reply, or when
   * mentions are present on a provider's reply that isn't a teammate's, or when a sender is present on a message that is not
   * the user's;
   * `ArgumentOutOfRangeException` when the sequence is negative or not an integer.
   */
  public constructor(
    id: string,
    chatId: string,
    sequence: number,
    author: MessageAuthor,
    inReplyTo: string | null,
    status: MessageStatus,
    details: readonly MessageDetail[],
    provenance: Provenance | null,
    createdAt: string,
    startedAt: string | null,
    endedAt: string | null,
    attachments?: readonly MessageAttachment[],
    teammateId?: string | null,
    teammateName?: string | null,
    mentions?: readonly TeammateMention[],
    sender?: MessageSender | null,
    hasEarlierDetails?: boolean,
    files?: readonly FileChangeSummary[] | null,
    isAwaited?: boolean,
    isChatStarted?: boolean,
    pictureSizes?: readonly PictureSize[]);

  /**
   * Reads a message from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `chatId`, the integer
   * `sequence`, `author`, the nullable `inReplyTo`, `status`, the `details` array of objects, the
   * nullable `provenance` object, `createdAt`, the optional nullable `startedAt`, and the nullable `endedAt`.
   * Messages stored before start times were recorded have no `startedAt`: a provider's reply that is not
   * pending then counts from `createdAt`, and every other message has none.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The message.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): Message;

  /**
   * Reads a message from a reader that already holds its object, so the object isn't checked again.
   * @param reader The reader, at the message's object.
   * @returns The message.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromReader(reader: JsonReader): Message;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `id`, `chatId`, the integer `sequence`, `author`, the nullable
   * `inReplyTo`, `status`, the `details` array of objects, the nullable `provenance` object,
   * `createdAt`, the nullable `startedAt`, and the nullable `endedAt`.
   */
  public toJson(): JsonObject;

  /**
   * Returns a copy of a waiting reply that began running; the same invariants apply.
   * @param startedAt ISO 8601 timestamp when the reply began running.
   * @returns The copy, with status `Running`, the start time and no end time.
   * @throws ArgumentException when the message is not a provider's reply or the start time is blank.
   */
  public withStart(startedAt: string): Message;

  /**
   * Returns a copy of a running reply that waits its turn again; the same invariants apply.
   * @returns The copy, with status `Pending` and no start or end time.
   */
  public withoutStart(): Message;

  /**
   * Returns a copy with another status and end time, keeping the start time; the same invariants apply.
   * @param status The new status.
   * @param endedAt The end time, `null` while the message is open.
   * @returns The copy.
   * @throws ArgumentException when the status and the end time disagree, or when the status
   * needs a start time the message does not have.
   */
  public withStatus(status: MessageStatus, endedAt: string | null): Message;

  /**
   * Returns a copy with the detail appended.
   * @param detail The detail to append.
   * @returns The copy.
   */
  public withDetail(detail: MessageDetail): Message;

  /**
   * Returns a copy completed without a turn because its teammate was out of usage, with the note that says so appended.
   * @param text The note's text.
   * @param isHandedOff Whether another teammate took the turn.
   * @param endedAt When the reply ended.
   * @returns The copy.
   */
  public withUsageHandOff(text: string, isHandedOff: boolean, endedAt: string): Message;

  /**
   * A copy with these details in place of the message's own, without `files`, which were those of the details it had.
   * @param details The details.
   * @param hasEarlierDetails Whether details before these were cut off; false by default.
   * @returns The copy.
   */
  public withDetails(details: readonly MessageDetail[], hasEarlierDetails?: boolean): Message;

  /**
   * A copy that carries the files the whole reply changed.
   * @param files The files; `null` when the message's own details give them.
   * @returns The copy.
   */
  public withFiles(files: readonly FileChangeSummary[] | null): Message;

  /**
   * Returns the message at another place in its chat.
   * @param sequence The place's sequence; must not be negative.
   * @returns A copy at that place, or this message when it's there already.
   * @throws ArgumentOutOfRangeException when `sequence` is negative.
   */
  public withSequence(sequence: number): Message;

  /**
   * A copy that says another chat waits for this reply's answer.
   * @returns The copy.
   */
  public withAwaited(): Message;

  /**
   * Returns a copy with another provenance.
   * @param provenance The provenance.
   * @returns The copy.
   */
  public withProvenance(provenance: Provenance): Message;

  /**
   * Returns a copy as a teammate's, such as for a reply without one that waits in a chat a teammate took over.
   * @param teammateId The teammate's id.
   * @param teammateName The teammate's name.
   * @returns The copy.
   */
  public withTeammate(teammateId: string, teammateName: string): Message;

  /**
   * Returns a copy with other resolved mentions, such as those a teammate's reply names.
   * @param mentions The mentions, in the order the text names them.
   * @returns The copy.
   */
  public withMentions(mentions: readonly TeammateMention[]): Message;

  /**
   * Returns a copy with other picture sizes.
   * @param pictureSizes The sizes, copied; empty for none.
   * @returns The new message.
   */
  public withPictureSizes(pictureSizes: readonly PictureSize[]): Message;

  /**
   * Finds the size a picture of the reply shows at.
   * @param path The picture's path, as `WrittenImageReader` gives it.
   * @returns The size, or `null` when it isn't known.
   */
  public pictureSizeOf(path: string): ShownSize | null;

  /**
   * Tells whether this reply ended a plan-first turn with a plan that waits for the person's approval: it completed, its plan text is
   * neither approved nor refused, and its chat still plans first for its member.
   * @param chat The reply's chat, or `null` when it isn't known.
   * @returns Whether the reply's plan can be approved.
   */
  public awaitsPlanApproval(chat: Chat | null): boolean;
}

/**
 * One piece of a message: a paragraph, a reasoning summary, a command the provider ran, a set of
 * file changes, a note, or an error. Details are ordered by `sequence` within their message.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape. When the text contains the payload's `shellOutput`, and it isn't
 * short, `fromJson` holds that output once: the payload reads it from the text.
 */
export declare class MessageDetail {
  /**
   * Position within the message, a non-negative integer.
   */
  public readonly sequence: number;
  /**
   * What it carries.
   */
  public readonly kind: DetailKind;
  /**
   * The text, possibly empty for kinds whose content is in the payload.
   */
  public readonly text: string;
  /**
   * Structured detail for the kind, such as a command's output; `null` when there is none.
   */
  public readonly payload: JsonValue;
  /**
   * ISO 8601 timestamp of creation.
   */
  public readonly createdAt: string;
  /**
   * The sequence of the `SubAgent` detail whose sub-agent this detail belongs to, or `null` for a detail of the reply itself.
   */
  public readonly parentSequence: number | null;
  /**
   * The values cut to a preview on the way to a window, each with its path in the detail and its full length; empty when nothing
   * was cut.
   */
  public readonly clips: readonly ContentClip[];
  /**
   * The arrays and objects under the payload cut from their ends on the way to a window, each with its path in the detail and its
   * full count of entries; `MessageCutRead` reads the rest. Empty when nothing was cut.
   */
  public readonly cuts: readonly ContentClip[];
  /**
   * ISO 8601 timestamp of when a command or a served tool call was first reported ended; `null` for any other detail, while it runs and
   * for one saved before TeamRun kept it.
   */
  public readonly endedAt: string | null;

  /**
   * Initializes the detail.
   * @param sequence Position within the message, a non-negative integer.
   * @param kind What it carries.
   * @param text The text, possibly empty for kinds whose content is in the payload.
   * @param payload Structured detail for the kind, such as a command's output; `null` when there is
   * none.
   * @param createdAt ISO 8601 timestamp of creation.
   * @param parentSequence The sequence of the `SubAgent` detail it belongs to, earlier than its own; `null`, the default, for a
   * detail of the reply itself.
   * @param clips The values cut to a preview, none by default.
   * @param cuts The arrays and objects cut from their ends, none by default.
   * @param endedAt When the command or served tool call ended; `null`, the default, when that isn't known.
   * @throws ArgumentException when a timestamp is blank, or a `Text` detail names a parent; `ArgumentOutOfRangeException`
   * when the sequence is negative or not an integer, or the parent's sequence isn't a non-negative integer below it.
   */
  public constructor(sequence: number, kind: DetailKind, text: string, payload: JsonValue, createdAt: string, parentSequence?: number | null,
    clips?: readonly ContentClip[], cuts?: readonly ContentClip[], endedAt?: string | null);

  /**
   * Whether the detail belongs to a sub-agent rather than to the reply itself.
   */
  public get isNested(): boolean;

  /**
   * Whether anything of the detail was clipped to a preview or cut from its end on the way to a window, so it reads on with
   * `MessageContentRead` or `MessageCutRead`.
   */
  public get isPartial(): boolean;

  /** Whether the detail is the note that stands for a saved step or message TeamRun can't read. */
  public get isUnreadable(): boolean;

  /**
   * Checks whether a step title simply repeats a command.
   * @param title The suggested title.
   * @param command The command shown when the step opens.
   * @returns Whether the title echoes the command, including a prompt or quoted form.
   */
  public static repeatsCommand(title: string, command: string): boolean;

  /**
   * Reads a detail from untrusted JSON.
   * @param value The untrusted value, expected to carry the integer `sequence`, `kind`, `text`,
   * `payload`, and `createdAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The detail.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): MessageDetail;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with the integer `sequence`, `kind`, `text`, `payload`, and `createdAt`, and the integer
   * `parentSequence` when the detail belongs to a sub-agent.
   */
  public toJson(): JsonObject;
}

/**
 * Where a sub-agent's run stands.
 */
export declare enum SubAgentStatus {
  /**
   * It runs.
   */
  Running = "Running",
  /**
   * It finished its task.
   */
  Completed = "Completed",
  /**
   * It ended with an error.
   */
  Failed = "Failed",
  /**
   * It was stopped, or its session ended before it said how it ended.
   */
  Stopped = "Stopped"
}

/**
 * A sub-agent an agent started during a reply, whatever runs it: the payload of a `SubAgent` detail.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class SubAgent {
  /**
   * The id of the tool call that started it, as its step's payload names it in `toolUseId`; `null` when no step started it.
   */
  public readonly toolUseId: string | null;
  /**
   * The kind of sub-agent the agent asked for, such as `Explore`; `null` when it named none.
   */
  public readonly type: string | null;
  /**
   * What the agent asked it to do, in a few words.
   */
  public readonly description: string;
  /**
   * The model it runs, once known; `null` before.
   */
  public readonly model: string | null;
  /**
   * Where its run stands.
   */
  public readonly status: SubAgentStatus;
  /**
   * Whether it runs in the background, so the reply can end before it does.
   */
  public readonly isBackground: boolean;
  /**
   * How many tools it has called, as its provider last reported; `null` until reported.
   */
  public readonly toolUses: number | null;
  /**
   * How many tokens it has used, as its provider last reported; `null` until reported.
   */
  public readonly tokens: number | null;
  /**
   * How long it has run, in milliseconds, as its provider last reported; `null` until reported.
   */
  public readonly durationMs: number | null;
  /**
   * Its provider's one-line summary of its progress or its end; `null` when there is none.
   */
  public readonly summary: string | null;
  /**
   * Whether TeamRun itself runs it, as a helper an agent started through TeamRun's own tool, rather than its provider.
   */
  public readonly isTeamRun: boolean;
  /**
   * The name of the teammate that runs it, when an agent handed it to a teammate of its chat; `null` for any other sub-agent.
   */
  public readonly teammate: string | null;
  /**
   * The name of the mode it runs in, when TeamRun chose one for a teammate; `null` for any other sub-agent.
   */
  public readonly mode: string | null;
  /**
   * The name of the teammate's own mode when TeamRun ran it in a lower one, never above the starting agent's; `null` when it runs in its own.
   */
  public readonly cappedFrom: string | null;

  /**
   * Initializes the sub-agent.
   * @param toolUseId The id of the tool call that started it; a blank one is kept as `null`.
   * @param type The kind of sub-agent; a blank one is kept as `null`.
   * @param description What it was asked to do.
   * @param model The model it runs; a blank one is kept as `null`.
   * @param status Where its run stands.
   * @param isBackground Whether it runs in the background.
   * @param toolUses Its tool calls so far, a non-negative integer, or `null`, the default.
   * @param tokens Its tokens so far, a non-negative integer, or `null`, the default.
   * @param durationMs Its run time so far in milliseconds, a non-negative integer, or `null`, the default.
   * @param summary Its one-line summary; a blank one, or `null`, the default, is kept as `null`.
   * @param isTeamRun Whether TeamRun itself runs it; `false`, the default.
   * @param teammate The name of the teammate that runs it; a blank one, or `null`, the default, is kept as `null`.
   * @param mode The name of the mode it runs in; a blank one, or `null`, the default, is kept as `null`.
   * @param cappedFrom The name of the teammate's own, higher mode; a blank one, or `null`, the default, is kept as `null`.
   * @throws ArgumentException when the description is blank; `ArgumentOutOfRangeException` when a count
   * is negative or not an integer.
   */
  public constructor(toolUseId: string | null, type: string | null, description: string, model: string | null, status: SubAgentStatus,
    isBackground: boolean, toolUses?: number | null, tokens?: number | null, durationMs?: number | null, summary?: string | null,
    isTeamRun?: boolean, teammate?: string | null, mode?: string | null, cappedFrom?: string | null);

  /**
   * Whether it still runs.
   */
  public get isRunning(): boolean;

  /**
   * Reads a sub-agent from untrusted JSON.
   * @param value The untrusted value, expected to carry `toolUseId`, `type`, `description`, `model`, `status`, `isBackground`, the
   * nullable integers `toolUses`, `tokens` and `durationMs`, `summary`, `isTeamRun`, `false` when absent, and the nullable `teammate`, `mode` and
   * `cappedFrom`, each `null` when absent.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The sub-agent.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): SubAgent;

  /**
   * Returns a copy with the given fields changed; a field left out, or given as `null`, keeps its value.
   * @param changes The fields to change.
   * @returns The changed copy.
   */
  public with(changes: Partial<Pick<SubAgent, "model" | "status" | "isBackground" | "toolUses" | "tokens" | "durationMs" | "summary">>): SubAgent;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with every field, `isTeamRun` only when it is `true`, and `teammate`, `mode` and `cappedFrom` only when not `null`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `SubAgentStart`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class SubAgentStartParams {
  /**
   * The sender token of the running turn that starts the sub-agent.
   */
  public readonly senderToken: string;

  /**
   * Who runs it: `helper`, the parent's provider, model and mode, or with `teammate` the named teammate; `explorer`, the parent's provider in its
   * read-only mode.
   */
  public readonly agent: string;

  /**
   * Three to six words, the sub-agent row's title.
   */
  public readonly description: string;

  /**
   * The whole task; the sub-agent sees nothing else of the chat.
   */
  public readonly brief: string;

  /**
   * The name of a teammate of the chat that runs it as a helper, on its own provider, model and role, in a mode no higher than the parent's;
   * `null` for the parent's own helper.
   */
  public readonly teammate: string | null;

  /**
   * Initializes the parameters.
   * @param senderToken The sender token of the running turn that starts the sub-agent.
   * @param agent Who runs it.
   * @param description The row's title.
   * @param brief The whole task.
   * @param teammate The name of the teammate that runs it; `null`, the default, for the parent's own helper.
   * @throws ArgumentException when a value is blank.
   */
  public constructor(senderToken: string, agent: string, description: string, brief: string, teammate?: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `senderToken`, `agent`, `description` and `brief`, and the nullable `teammate`, `null`
   * when absent.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): SubAgentStartParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `senderToken`, `agent`, `description` and `brief`, and `teammate` only when not `null`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `SubAgentWait`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class SubAgentWaitParams {
  /**
   * The sender token of the running turn whose sub-agents it waits for.
   */
  public readonly senderToken: string;

  /**
   * The sub-agents to wait for; empty for all of the turn's reply's.
   */
  public readonly subAgentIds: readonly string[];

  /**
   * How long to wait at most, from 0 to 50 seconds.
   */
  public readonly seconds: number;

  /**
   * Initializes the parameters.
   * @param senderToken The sender token of the running turn.
   * @param subAgentIds The sub-agents to wait for; empty for all of the turn's reply's.
   * @param seconds How long to wait at most, from 0 to 50 seconds.
   * @throws ArgumentException when the token or an id is blank.
   * @throws ArgumentOutOfRangeException when `seconds` is not a whole number from 0 to 50.
   */
  public constructor(senderToken: string, subAgentIds: readonly string[], seconds: number);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `senderToken`, `subAgentIds` and `seconds`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): SubAgentWaitParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `senderToken`, `subAgentIds` and `seconds`.
   */
  public toJson(): JsonObject;
}

/**
 * The result of `SubAgentWait`: the sub-agents waited for that have ended, and the ids of those still running.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class SubAgentWaitResult {
  /**
   * The ended sub-agents, each with its status and, in `summary`, its last message or why it failed.
   */
  public readonly ended: readonly SubAgent[];

  /**
   * The ids of the sub-agents still running.
   */
  public readonly running: readonly string[];

  /**
   * Initializes the result.
   * @param ended The ended sub-agents.
   * @param running The ids of the sub-agents still running.
   * @throws ArgumentException when a running id is blank.
   */
  public constructor(ended: readonly SubAgent[], running: readonly string[]);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry `ended` and `running`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): SubAgentWaitResult;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `ended` and `running`.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of `CommandStart`: a background command a running turn starts.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class CommandStartParams {
  /**
   * The sender token of the running turn that starts the command.
   */
  public readonly senderToken: string;

  /**
   * The command line, run by the person's shell; at most `maximumCommandLength` characters.
   */
  public readonly command: string;

  /**
   * A few words saying what the command does, shown on its row.
   */
  public readonly description: string;

  /**
   * Initializes the parameters.
   * @param senderToken The sender token of the running turn that starts the command.
   * @param command The command line.
   * @param description What the command does.
   * @throws ArgumentException when a value is blank or the command is longer than `maximumCommandLength`.
   */
  public constructor(senderToken: string, command: string, description: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `senderToken`, `command` and `description`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): CommandStartParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `senderToken`, `command` and `description`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `SubAgentStop`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class SubAgentStopParams {
  /**
   * The sender token of the running turn that started the sub-agent.
   */
  public readonly senderToken: string;

  /**
   * The sub-agent's id, as `SubAgentStart` answered it.
   */
  public readonly subAgentId: string;

  /**
   * Initializes the parameters.
   * @param senderToken The sender token of the running turn that started the sub-agent.
   * @param subAgentId The sub-agent's id.
   * @throws ArgumentException when a value is blank.
   */
  public constructor(senderToken: string, subAgentId: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `senderToken` and `subAgentId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): SubAgentStopParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `senderToken` and `subAgentId`.
   */
  public toJson(): JsonObject;
}

/**
 * One step of an agent's plan, as the provider wrote it.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class PlanStep {
  /**
   * What the step does.
   */
  public readonly text: string;
  /**
   * Where it stands.
   */
  public readonly status: PlanStepStatus;
  /**
   * What the agent says while doing it, such as "Running the tests"; `null` when the provider gives none.
   */
  public readonly activeText: string | null;

  /**
   * Initializes the step.
   * @param text What the step does.
   * @param status Where it stands.
   * @param activeText What the agent says while doing it, or `null`.
   * @throws ArgumentException when the text is blank, or the active text is given and blank.
   */
  public constructor(text: string, status: PlanStepStatus, activeText: string | null);

  /**
   * Reads a step from untrusted JSON.
   * @param value The untrusted value, expected to carry `text`, `status` and `activeText`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The step.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): PlanStep;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `text`, `status` and `activeText`.
   */
  public toJson(): JsonObject;
}

/**
 * The agent's plan in a reply. Its checklist is read from each provider's own plan: Claude's to-do tools, Codex's plan
 * updates, or an Agent Client Protocol `plan` update; each update is the whole checklist and replaces the last one in
 * the same reply. Its text is a plan-mode plan, such as the plan Claude's `ExitPlanMode` asks to approve or Codex's
 * `plan` item, stored as its own plan detail with no steps. A plan with neither text nor steps shows nothing.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class ReplyPlan {
  /**
   * The steps, in the agent's order; empty when the agent cleared its plan.
   */
  public readonly steps: readonly PlanStep[];
  /**
   * Why the agent wrote or changed the plan, when the provider says; `null` otherwise, and for blank text.
   */
  public readonly explanation: string | null;
  /**
   * The plan-mode plan as Markdown, trimmed; `null` for a checklist alone, and for blank text.
   */
  public readonly text: string | null;
  /**
   * The text's first non-blank line without its Markdown heading marks; `null` when there's no text.
   */
  public readonly title: string | null;
  /**
   * Whether the person refused to approve the plan text, such as Claude's `ExitPlanMode` plan; always `false` without text.
   */
  public readonly rejected: boolean;
  /**
   * Whether the person approved the plan text, so the agent went on in its usual mode; always `false` without text or when refused.
   */
  public readonly approved: boolean;
  /**
   * How many steps are done.
   */
  public readonly completedCount: number;

  /**
   * Initializes the plan.
   * @param steps The steps, in the agent's order.
   * @param explanation Why the agent wrote or changed the plan, or `null`; blank text is kept as `null`.
   * @param text The plan-mode plan as Markdown, or `null` (the default); blank text is kept as `null`.
   * @param rejected Whether the person refused to approve the text; `false` by default.
   * @param approved Whether the person approved the text; `false` by default.
   */
  public constructor(steps: readonly PlanStep[], explanation: string | null, text?: string | null, rejected?: boolean, approved?: boolean);

  /**
   * Whether the plan has neither text nor steps.
   */
  public get isEmpty(): boolean;

  /**
   * Whether the plan is still open: a step of its checklist isn't completed, or, without a checklist, its text is neither approved nor rejected.
   * A newer plan from the same teammate in the same chat takes an unfinished plan's place in the Plans pane.
   */
  public get isUnfinished(): boolean;

  /**
   * Merges a reply's plan details into the plan the reply shows: the last plan text, with whether it was refused, and the last checklist with steps.
   * Details that aren't plans, plans of another sub-agent or of the reply itself, and plan payloads that don't read, are skipped.
   * @param details The reply's details, in order.
   * @param parentSequence The sequence of the sub-agent whose own plan to merge, or `null` for the reply's plan.
   * @returns The merged plan, or `null` when it would be empty.
   */
  public static ofDetails(details: readonly MessageDetail[], parentSequence?: number | null): ReplyPlan | null;

  /**
   * Reads a plan from untrusted JSON.
   * @param value The untrusted value, expected to carry `steps` and `explanation`, and `text` unless stored before plans had text; a missing
   * `rejected` or `approved` reads as `false`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The plan.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ReplyPlan;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `steps`, `explanation` and `text`, and `rejected` only when the text was refused, `approved` only when it was approved.
   */
  public toJson(): JsonObject;
}

/**
 * What a provider was observed to serve while producing a message, taken from provider events and
 * never from the request. Every part is `null` until observed; a requested value is never copied
 * here.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class ObservedSettings {
  /**
   * The id of the registered kind that served the message, or `null` until known.
   */
  public readonly kind: string | null;
  /**
   * The model the provider reported, or `null` until known.
   */
  public readonly model: string | null;
  /**
   * The reasoning effort the provider reported, or `null` until known.
   */
  public readonly effort: string | null;
  /**
   * The provider tooling's version, or `null` until known.
   */
  public readonly harnessVersion: string | null;
  /**
   * Whether the requested model was missing from the models the provider listed for the profile, so the provider ran its default; the observed
   * model then stays `null`.
   */
  public readonly unavailableModel: boolean;
  /**
   * The id of the speed the provider reported serving, one of the model's `ProviderModel.speeds`,
   * or `null` for its standard speed or until known.
   */
  public readonly speed: string | null;
  /**
   * Why the provider reported the requested speed can't serve now, in its own words or code, such
   * as `cooldown` after a rate limit; the turn then runs at the standard speed. `null` when nothing
   * blocks it or until known.
   */
  public readonly speedUnavailable: string | null;

  /**
   * Initializes the observed settings.
   * @param kind The id of the registered kind that served the message, or `null` until known.
   * @param model The model the provider reported, or `null` until known.
   * @param effort The reasoning effort the provider reported, or `null` until known.
   * @param harnessVersion The provider tooling's version, or `null` until known.
   * @param unavailableModel Whether the requested model was missing from the provider's listed models; `false` by default.
   * @param speed The id of the speed the provider reported serving, or `null`; `null` by default.
   * @param speedUnavailable Why the requested speed can't serve now, or `null`; `null` by default.
   * @throws nothing; every part may be `null`.
   */
  public constructor(
    kind: string | null,
    model: string | null,
    effort: string | null,
    harnessVersion: string | null,
    unavailableModel?: boolean,
    speed?: string | null,
    speedUnavailable?: string | null);

  /**
   * Reads the observed settings from untrusted JSON.
   * @param value The untrusted value, expected to carry the nullable `kind`, `model`, `effort` and
   * `harnessVersion`, and optionally `unavailableModel`, `false` when missing, and the nullable
   * `speed` and `speedUnavailable`, `null` when missing; any other field, such as the `identity`
   * a reply kept before, is ignored.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The observed settings.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ObservedSettings;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with the nullable `kind`, `model`, `effort` and `harnessVersion`,
   * `unavailableModel`, and the nullable `speed` and `speedUnavailable`.
   */
  public toJson(): JsonObject;
}

/**
 * A folder TeamRun works in.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class Project {
  /**
   * Unique identifier.
   */
  public readonly id: string;
  /**
   * Display name, by default the folder's name.
   */
  public readonly name: string;
  /**
   * Absolute path of the folder.
   */
  public readonly rootPath: string;
  /**
  /**
   * ISO 8601 timestamp of creation.
   */
  public readonly createdAt: string;

  /**
   * Initializes the project.
   * @param id Unique identifier.
   * @param name Display name, by default the folder's name.
   * @param rootPath Absolute path of the folder.
   * @param createdAt ISO 8601 timestamp of creation.
   * @throws ArgumentException when the id, name, root path, or creation timestamp is blank.
   */
  public constructor(id: string, name: string, rootPath: string, createdAt: string);

  /**
   * Reads a project from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `name`, `rootPath`, `vcs`, and
   * `createdAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The project.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): Project;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `id`, `name`, `rootPath`, and `createdAt`.
   */
  public toJson(): JsonObject;
}

/**
 * A project as the project list answers it, with whether its folder is missing, unreachable or no
 * longer a folder.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProjectListing {
  /**
   * The project.
   */
  public readonly project: Project;
  /**
   * Whether the project's folder is missing, unreachable or no longer a folder, as last known when
   * the list answered.
   */
  public readonly folderMissing: boolean;

  /**
   * Initializes the listing.
   * @param project The project.
   * @param folderMissing Whether the project's folder is missing, unreachable or no longer a folder.
   */
  public constructor(project: Project, folderMissing: boolean);

  /**
   * Reads a listing from untrusted JSON.
   * @param value The untrusted value, expected to carry `project` and `folderMissing`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The listing.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProjectListing;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `project` and `folderMissing`.
   */
  public toJson(): JsonObject;
}

/**
 * A chat's extra folders that are missing, can't be read or didn't answer in time. The result of `ChatFolderCheck`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatMissingFolders {
  /**
   * The chat's identifier.
   */
  public readonly chatId: string;
  /**
   * The missing extra folders, in the chat's order.
   */
  public readonly missing: readonly string[];

  /**
   * @param chatId The chat's identifier.
   * @param missing The missing extra folders.
   * @throws ArgumentException when the chat id or a folder is blank.
   */
  public constructor(chatId: string, missing: readonly string[]);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId` and `missing`.
   * @param path Path to report for the value; the root path `$` by default.
   */
  public static fromJson(value: unknown, path?: string): ChatMissingFolders;

  /**
   * Renders the canonical wire shape.
   */
  public toJson(): JsonObject;
}

/**
 * A project's folder found missing, unreachable or no longer a folder, or back after that, by a
 * turn, a listing or Open folder. The payload of `ProjectFolderChanged`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProjectFolderChange {
  /**
   * The project's identifier.
   */
  public readonly projectId: string;
  /**
   * Whether the project's folder is now missing, unreachable or no longer a folder.
   */
  public readonly folderMissing: boolean;

  /**
   * Initializes the change.
   * @param projectId The project's identifier.
   * @param folderMissing Whether the project's folder is now missing, unreachable or no longer a folder.
   * @throws ArgumentException when the project's identifier is blank.
   */
  public constructor(projectId: string, folderMissing: boolean);

  /**
   * Reads a change from untrusted JSON.
   * @param value The untrusted value, expected to carry `projectId` and `folderMissing`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The change.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProjectFolderChange;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `projectId` and `folderMissing`.
   */
  public toJson(): JsonObject;
}

/**
 * Whether a chat's attached folder is missing, unreachable or no longer a folder, as a turn, a listing or attaching it last
 * found. The payload of `AttachedFolderChanged` and an item of `AttachedFolderList`'s result.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class AttachedFolderState {
  /**
   * The attached folder's path, as the chats attached to it hold it.
   */
  public readonly folder: string;
  /**
   * Whether the folder is missing, unreachable or no longer a folder.
   */
  public readonly folderMissing: boolean;

  /**
   * Initializes the state.
   * @param folder The attached folder's path.
   * @param folderMissing Whether the folder is missing, unreachable or no longer a folder.
   * @throws ArgumentException when the folder is blank.
   */
  public constructor(folder: string, folderMissing: boolean);

  /**
   * Reads a state from untrusted JSON.
   * @param value The untrusted value, expected to carry `folder` and `folderMissing`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The state.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): AttachedFolderState;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `folder` and `folderMissing`.
   */
  public toJson(): JsonObject;
}

/**
 * Where a provider's message came from: the provider it ran under, what was requested, what the
 * provider was observed to serve, and the native session it ran in. Present on a provider's message
 * only.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class Provenance {
  /**
   * The `Provider` the run used, or `null` for the provider's default profile.
   */
  public readonly providerId: string | null;
  /**
   * What was asked of the provider.
   */
  public readonly requested: RequestedSettings;
  /**
   * What the provider was observed to serve.
   */
  public readonly observed: ObservedSettings;
  /**
   * The provider's own session or thread id, or `null` until the provider reports one.
   */
  public readonly nativeSessionId: string | null;
  /**
   * `true` when the run continued an existing native session instead of starting one.
   */
  public readonly resumedNativeSession: boolean;
  /**
   * The provider's own id of the turn the reply ran, or `null` when the provider has none; a rewind
   * forks the session through it.
   */
  public readonly nativeTurnId: string | null;
  /**
   * Where the adapter placed role text; not a claim that the model obeyed it.
   */
  public readonly roleApplied: RoleApplication | null;
  /**
   * Preserves identity/session fields while recording the instruction route.
   */
  public withRoleApplied(roleApplied: RoleApplication | null): Provenance;
  /**
   * What the provider reported the reply used, or `null` when it reported nothing. Omitted from JSON when `null`.
   */
  public readonly usage: ReplyUsage | null;
  /**
   * Returns a copy with newer usage merged in: each figure the newer usage carries replaces the one before, and the others stay.
   * @param usage The newer usage.
   * @returns The copy.
   */
  public withUsage(usage: ReplyUsage): Provenance;
  /**
   * `true` when the reply answers a command that went to the provider alone or was answered in its place, so its session read nothing of the
   * chat's other messages with it. Omitted from JSON when `false`, as in replies an earlier TeamRun wrote.
   */
  public readonly commandAlone: boolean;
  /**
   * Returns a copy that says the reply's command went alone.
   * @returns The copy.
   */
  public withCommandAlone(): Provenance;

  /**
   * Initializes the provenance.
   * @param providerId The `Provider` the run used, or `null` for the provider's
   * default profile.
   * @param requested What was asked of the provider.
   * @param observed What the provider was observed to serve.
   * @param nativeSessionId The provider's own session or thread id, or `null` until the provider
   * reports one.
   * @param resumedNativeSession `true` when the run continued an existing native session instead of
   * starting one.
   * @param nativeTurnId The provider's own turn id, or `null` (the default).
   * @throws ArgumentException when the message is flagged as resumed without a native session id.
   */
  public constructor(
    providerId: string | null,
    requested: RequestedSettings,
    observed: ObservedSettings,
    nativeSessionId: string | null,
    resumedNativeSession: boolean,
    nativeTurnId?: string | null,
    roleApplied?: RoleApplication | null,
    usage?: ReplyUsage | null,
    commandAlone?: boolean);

  /**
   * Reads the provenance from untrusted JSON.
   * @param value The untrusted value, expected to carry the nullable `providerId`, the
   * `requested` and `observed` objects, the nullable `nativeSessionId`, the boolean
   * `resumedNativeSession`, and optionally the nullable `nativeTurnId` (`null` when absent).
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The provenance.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): Provenance;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with the nullable `providerId`, the `requested` and `observed`
   * objects, the nullable `nativeSessionId`, the boolean `resumedNativeSession`, and the nullable
   * `nativeTurnId`.
   */
  public toJson(): JsonObject;

  /**
   * Returns a copy with the provider-native session the turn used.
   * @param nativeSessionId The native session id, or `null`.
   * @param resumedNativeSession Whether the session was resumed rather than started.
   * @param nativeTurnId The provider's turn id; the current one by default.
   * @returns The copy.
   * @throws ArgumentException when a resumed session has no id.
   */
  public withNativeSession(nativeSessionId: string | null, resumedNativeSession: boolean, nativeTurnId?: string | null): Provenance;

  /**
   * Returns a copy with the observed settings.
   * @param observed What the provider reported.
   * @returns The copy.
   */
  public withObserved(observed: ObservedSettings): Provenance;
}

/**
 * A provider sign-in TeamRun may use: a label, the profile directory the provider tooling owns, and
 * what the last check observed. TeamRun never reads the directory's contents; credentials stay with
 * the provider. Not a TeamRun provider, which is the user's own provider for optional services.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class Provider {
  /**
   * Unique identifier.
   */
  public readonly id: string;
  /**
   * Id of the registered provider this profile belongs to, such as `codex` or `claude`. The runtime
   * rejects ids no adapter registered.
   */
  public readonly kind: string;
  /**
   * The user's label, such as `Work`.
   */
  public readonly label: string;
  /**
   * Absolute path of the directory the provider tooling uses for this profile.
   */
  public readonly profileDir: string;
  /**
   * What the last check observed.
   */
  public readonly authStatus: AuthStatus;
  /**
   * The identity the last check observed, or `null` when none was observed.
   */
  public readonly identity: ProviderIdentity | null;
  /**
   * The provider tooling's version the last check observed, or `null` when unknown.
   */
  public readonly harnessVersion: string | null;
  /**
   * ISO 8601 timestamp of the last check, or `null` when never checked.
   */
  public readonly lastCheckedAt: string | null;
  /**
   * Why the last check failed, or `null` when it did not.
   */
  public readonly lastError: string | null;
  /**
   * ISO 8601 timestamp of creation.
   */
  public readonly createdAt: string;
  /**
   * `true` while the provider may start replies; a provider stored before the field existed reads as
   * enabled.
   */
  public readonly enabled: boolean;
  /**
   * Whether the provider's own MCP servers, those its own configuration names, reach its sessions; `false` by default, and
   * for a provider stored before the switch.
   */
  public readonly ownMcpServers: boolean;
  /**
   * Absolute path of the server the person chose for this provider, or `null` to run the one TeamRun installed, else a compatible one on `PATH`;
   * only a kind whose `choosesServerPath` is `true` takes one, and a provider stored before the field existed has none.
   */
  public readonly binaryPath: string | null;
  /**
   * Address of the model server the provider's chats go to, such as `http://127.0.0.1:11434`, or `null` for none; only a kind whose
   * `takesServerAddress` is `true` takes one, and a provider stored before the field existed has none.
   */
  public readonly serverAddress: string | null;

  /**
   * Whether the provider's chats go to a model server over the network without encryption: an `http:` address whose host isn't this computer.
   */
  public get sendsUnencrypted(): boolean;

  /**
   * The id of the `ApiKey` the provider runs on, passed only to its own processes, or `null` for its own sign-in; a provider stored before the field
   * existed has none.
   */
  public readonly apiKeyId: string | null;

  /**
   * Initializes the provider.
   * @param id Unique identifier.
   * @param kind Id of the registered kind; must not be blank.
   * @param label The user's label, such as `Work`.
   * @param profileDir Absolute path of the directory the provider tooling uses for this profile.
   * @param authStatus What the last check observed.
   * @param identity The identity the last check observed, or `null` when none was observed.
   * @param harnessVersion The provider tooling's version the last check observed, or `null` when
   * unknown.
   * @param lastCheckedAt ISO 8601 timestamp of the last check, or `null` when never checked.
   * @param lastError Why the last check failed, or `null` when it did not.
   * @param createdAt ISO 8601 timestamp of creation.
   * @param enabled `true` while the provider may start replies; `true` by default.
   * @param ownMcpServers Whether the provider's own MCP servers reach its sessions; `false` by default.
   * @param binaryPath Absolute path of the server the person chose, or `null`, the default, for none.
   * @param apiKeyId The id of the API key the provider runs on, or `null`, the default, for its own sign-in.
   * @param serverAddress Address of the model server the person chose, or `null`, the default, for none.
   * @throws ArgumentException when the id, provider, label, profile directory, or creation timestamp
   * is blank, or a given `binaryPath`, `apiKeyId` or `serverAddress` is blank.
   */
  public constructor(
    id: string,
    kind: string,
    label: string,
    profileDir: string,
    authStatus: AuthStatus,
    identity: ProviderIdentity | null,
    harnessVersion: string | null,
    lastCheckedAt: string | null,
    lastError: string | null,
    createdAt: string,
    enabled?: boolean,
    ownMcpServers?: boolean,
    binaryPath?: string | null,
    apiKeyId?: string | null,
    serverAddress?: string | null);

  /**
   * Reads a provider from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `kind`, `label`, `profileDir`,
   * `authStatus`, the nullable `identity`, `harnessVersion`, `lastCheckedAt`, and `lastError`,
   * `createdAt`, and optionally `enabled` (`true` when absent), `ownMcpServers` (`false` when absent) and the nullable `binaryPath`,
   * `apiKeyId` and `serverAddress` (each `null` when absent).
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The provider.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): Provider;

  /**
   * Reads a model server address the person typed.
   * @param text The address, such as `http://127.0.0.1:11434/v1/`.
   * @returns The address with no trailing slashes and no `/v1`, such as `http://127.0.0.1:11434`; or `null` when it isn't an `http:` or `https:`
   * URL, or it carries a user name, password, query or fragment.
   */
  public static serverAddressOf(text: string): string | null;

  /**
   * Whether chats to a model server address go over the network without encryption.
   * @param address The address.
   * @returns `true` for an `http:` address whose host isn't this computer; `false` for any other, and for text that isn't a URL.
   */
  public static isUnencryptedAddress(address: string): boolean;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `id`, `kind`, `label`, `profileDir`, `authStatus`, the nullable
   * `identity`, `harnessVersion`, `lastCheckedAt`, and `lastError`, `createdAt`, `enabled`, `ownMcpServers`, `binaryPath` and `serverAddress`.
   */
  public toJson(): JsonObject;

  /**
   * Returns a copy whose own MCP servers are switched on or off; the other copies keep the switch.
   * @param ownMcpServers Whether the provider's own MCP servers reach its sessions.
   * @returns The copy.
   */
  public withOwnMcpServers(ownMcpServers: boolean): Provider;

  /**
   * Returns a copy that runs another server; a new path clears the last check, which was of the server the provider ran before.
   * @param binaryPath Absolute path of the chosen server, or `null` for none.
   * @returns This provider when the path is the same; otherwise the copy.
   * @throws ArgumentException when a given `binaryPath` is blank.
   */
  public withBinaryPath(binaryPath: string | null): Provider;

  /**
   * Returns a copy that runs on another API key, or on its own sign-in; another key clears the last check, which was of the sign-in it ran on before.
   * @param apiKeyId The id of the chosen API key, or `null` for none.
   * @returns This provider when the key is the same; otherwise the copy.
   * @throws ArgumentException when a given `apiKeyId` is blank.
   */
  public withApiKey(apiKeyId: string | null): Provider;

  /**
   * Returns a copy whose chats go to another model server; a new address clears the last check, which was of the server before.
   * @param serverAddress Address of the chosen model server, or `null` for none.
   * @returns This provider when the address is the same; otherwise the copy.
   * @throws ArgumentException when a given `serverAddress` is blank.
   */
  public withServerAddress(serverAddress: string | null): Provider;

  /**
   * Returns a copy carrying the outcome of a sign-in check, enabled as this provider is.
   * @param authStatus The observed status.
   * @param identity The observed identity, or `null` when none was reported.
   * @param harnessVersion The observed harness version, or `null`.
   * @param lastCheckedAt ISO 8601 timestamp of the check, or `null`.
   * @param lastError The check's error, or `null` when it succeeded.
   * @returns The copy.
   */
  public withCheck(
    authStatus: AuthStatus,
    identity: ProviderIdentity | null,
    harnessVersion: string | null,
    lastCheckedAt: string | null,
    lastError: string | null): Provider;

  /**
   * Returns a copy with a new label and profile directory, enabled as this provider is. A copy with a
   * different profile directory has an `Unknown` status and no check, since the last check observed
   * the old one.
   * @param label The user's label, such as `Work`.
   * @param profileDir Absolute path of the profile directory.
   * @returns The copy.
   */
  public withProfile(label: string, profileDir: string): Provider;
  /**
   * Returns a copy enabled or disabled; everything else stays as it is.
   * @param enabled `true` to enable the provider, `false` to disable it.
   * @returns The copy.
   */
  public withEnabled(enabled: boolean): Provider;
}

/**
 * What the provider tooling reported about a provider's sign-in. Every part is optional
 * because providers report different subsets; an absent part is unknown, never guessed. A
 * provider's message records the same class as the identity it observed.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class ProviderIdentity {
  /**
   * The provider's email, when the provider reported one.
   */
  public readonly email: string | undefined;
  /**
   * The subscription plan, such as `pro`, when the provider reported one.
   */
  public readonly plan: string | undefined;
  /**
   * The organization or workspace name, when the provider reported one.
   */
  public readonly organization: string | undefined;
  /**
   * How the provider is signed in, such as `oauth` or `apiKey`, when the provider reported it.
   */
  public readonly authMethod: string | undefined;
  /**
   * The account's user name, such as a GitHub login, when the provider reports one instead of an email.
   */
  public readonly userName: string | undefined;

  /**
   * Initializes the identity.
   * @param email? The provider's email, or `undefined` when unknown.
   * @param plan? The plan, or `undefined` when unknown.
   * @param organization? The organization, or `undefined` when unknown.
   * @param authMethod? The method, or `undefined` when unknown.
   * @param userName? The user name, or `undefined` when unknown.
   * @throws ArgumentException when never; all parts are optional.
   */
  public constructor(email?: string, plan?: string, organization?: string, authMethod?: string, userName?: string);

  /**
   * The account to show: the email, else the user name, else `undefined`.
   */
  public get account(): string | undefined;

  /**
   * Reads a identity from untrusted JSON.
   * @param value The untrusted value, expected to carry the optional `email`, `plan`,
   * `organization`, `authMethod` and `userName` strings; absent parts stay absent, `null` is rejected.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The identity.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProviderIdentity;

  /**
   * The account line every surface shows for a provider: its identity's account, else
   * `Resources.accountNotReported` while it is signed in, else `null`.
   * @param authStatus The provider's sign-in state.
   * @param identity What the provider reported about its account, or `null`.
   * @returns The line, or `null` when there is nothing to show.
   */
  public static describeAccount(authStatus: AuthStatus, identity: ProviderIdentity | null): string | null;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with the optional `email`, `plan`, `organization`, `authMethod` and
   * `userName` strings; absent parts stay absent, `null` is rejected.
   */
  public toJson(): JsonObject;
}

/**
 * A registered provider as `ProviderKindList` reports it: the id the protocol carries as text, the
 * name to show, and what the adapter supports. The descriptor is the only place the protocol learns
 * about a provider; nothing else is hardcoded.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderKind {
  /**
   * The registered id, such as `codex`.
   */
  public readonly id: string;
  /**
   * The name shown to the user.
   */
  public readonly displayName: string;
  /**
   * `true` when the adapter can observe a profile's sign-in state.
   */
  public readonly supportsSignInCheck: boolean;
  /**
   * `true` when the adapter can start the provider's own sign-in for a profile.
   */
  public readonly supportsSignIn: boolean;
  /**
   * What the provider calls the model it runs when none is chosen, such as `Auto`; `null` when it
   * has no name for it.
   */
  public readonly defaultModelName: string | null;
  /**
   * How the kind's tooling finds a provider's profile folder, and how a person signs it in from a
   * terminal; `null` when TeamRun doesn't hand the kind a profile folder through a variable.
   */
  public readonly profile: ProviderProfile | null;
  /**
   * `true` when the adapter can sign a profile out of the provider.
   */
  public readonly supportsSignOut: boolean;
  /**
   * What a person types to sign out in the tool's own session, which `profile.toolCommand` opens, such as `/logout`, when
   * TeamRun can't sign it out, or with `signOutEndsWithCommand` the command a terminal runs by itself, such as `opencode auth logout`; `null` when
   * the kind has no such command or TeamRun signs it out.
   */
  public readonly signOutCommand: string | null;
  /**
   * `true` when the terminal runs `signOutCommand` itself, with the profile's variables, and the sign-out ends with it: an exit of 0 closes the
   * terminal and checks the sign-in again, whatever it finds, and another exit leaves the terminal open; `false` when the sign-out ends once
   * the check finds the provider signed out.
   */
  public readonly signOutEndsWithCommand: boolean;
  /**
   * Why this computer takes only one provider of the kind, such as a sign-in every profile shares; `null` when it takes several.
   * @remarks
   * A kind with a table reads its "Several accounts" answer for this computer's platform: the note it was given, or the answer's reason, where that
   * answer says it can't or isn't built; `null` otherwise. A kind without a table gives the note it was given.
   */
  public get singleAccount(): string | null;
  /**
   * Whether the provider's own configuration names its default model and effort, which can change outside TeamRun, and a resumed thread keeps its own.
   */
  public readonly followsOwnConfig: boolean;
  /**
   * What the kind's own-MCP-servers switch covers beyond the servers it lists; `null` when nothing.
   */
  public readonly ownMcpServersNote: string | null;
  /**
   * `ownMcpServersNote` in a few words, such as `your Claude account's connectors`, as the MCP servers page's row shows it beside the
   * kind's servers; `null` when the note has no short form or there is no note. A wire value without the field reads as `null`.
   */
  public readonly ownMcpServersShortNote: string | null;
  /**
   * The kind's answer for every ability, or `null` for a kind that states none.
   */
  public readonly abilities: ProviderAbilities | null;
  /**
   * Whether the kind can name a chat in a title session, so the Title model setting offers its models.
   */
  public readonly namesChats: boolean;
  /**
   * Whether the kind's sign-in is known for sure only once a prompt runs, as for an added ACP agent whose session starts with no account, so a
   * provider that reads as signed in may still need to sign in.
   */
  public readonly confirmsSignInAtPrompt: boolean;
  /**
   * Whether a provider of the kind can name the server it runs, in `Provider.binaryPath`.
   */
  public readonly choosesServerPath: boolean;
  /**
   * Whether TeamRun reads the kind's usage limits, so a teammate on it can turn Sustain on and its accounts can be Sustain entries.
   */
  public readonly reportsLimits: boolean;
  /**
   * Whether a session of the kind goes on under another of its accounts, so a Sustain move between two of its accounts keeps the session;
   * when `false`, such a move starts a new session with a handover.
   */
  public readonly carriesSessions: boolean;
  /**
   * Whether `carriesSessions` was checked for the kind; when `false`, it is assumed, and the views say "not yet checked".
   */
  public readonly sessionsChecked: boolean;
  /**
   * Whether a provider of the kind can name a model server by its address, in `Provider.serverAddress`.
   */
  public readonly takesServerAddress: boolean;
  /**
   * The groups of the kind's models that each have limits of their own, such as Antigravity's Gemini models and its Claude and GPT models;
   * empty when an account's limits hold for every model.
   */
  public readonly limitPools: readonly LimitPool[];
  /**
   * `true` when the kind can give an account free resets of its limits, which its plan read then reports.
   */
  public readonly offersUsageResets: boolean;

  /**
   * `true` when the kind learns its modes from its sessions, so that its list can be empty or out of date before a turn has opened one. A mode chosen for a
   * chat then stays its choice whether the list names it or not, and a reply whose session can't run in it fails.
   */
  public readonly learnsModes: boolean;

  /**
   * The vendors whose API keys the kind's tool can run on, such as `Anthropic` for Claude, and none when it takes no key.
   */
  public readonly apiKeyVendors: readonly ApiKeyVendor[];

  /**
   * Initializes a provider descriptor.
   * @param id The registered id, such as `codex`.
   * @param displayName The name shown to the user.
   * @param supportsSignInCheck `true` when the adapter can observe a profile's sign-in state.
   * @param supportsSignIn `true` when the adapter can start the provider's own sign-in; `false` by default.
   * @param defaultModelName What the provider calls its model when none is chosen; `null` by default.
   * @param profile How the tooling finds a profile folder and signs it in from a terminal; `null` by
   * default.
   * @param supportsSignOut `true` when the adapter can sign a profile out; `false` by default.
   * @param signOutCommand What a person types in the provider's own tool to sign out, or the command a terminal runs; `null` by default.
   * @param signOutEndsWithCommand Whether the terminal runs `signOutCommand` and the sign-out ends with it; `false` by default.
   * @param singleAccount Why this computer takes only one provider of the kind; `null`, the default, when it takes several.
   * @param followsOwnConfig Whether the provider's own configuration names its default model and effort; `false` by default.
   * @param ownMcpServersNote What the kind's own-MCP-servers switch covers beyond the servers it lists; `null` by default.
   * @param abilities The kind's answer for every ability; `null` by default. When given, its Resume, Fork and OwnServersSwitch cells
   * give `supportsResume`, `supportsFork` and `ownMcpServersUnavailable`; without it, `untabled` gives them.
   * @param namesChats Whether the kind can name a chat; `false` by default.
   * @param confirmsSignInAtPrompt Whether the kind's sign-in is known for sure only once a prompt runs; `false` by default.
   * @param untabled The resume, fork and own-servers-switch reason a kind without `abilities` has; none of the three by default.
   * Only `fromJson`, from the JSON it reads, and `withNamesChats`, from the kind it copies, give it.
   * @param ownMcpServersShortNote `ownMcpServersNote` in a few words; `null` by default.
   * @param choosesServerPath Whether a provider of the kind can name the server it runs; `false` by default.
   * @param reportsLimits Whether TeamRun reads the kind's usage limits; `false` by default.
   * @param carriesSessions Whether a session of the kind goes on under another of its accounts; `true` by default, until a check says otherwise.
   * @param sessionsChecked Whether `carriesSessions` was checked rather than assumed; `false` by default.
   * @param apiKeyVendors The vendors whose API keys the kind's tool can run on; none by default.
   * @param takesServerAddress Whether a provider of the kind can name a model server by its address; `false` by default.
   * @param limitPools The groups of models that each have limits of their own, copied; none by default.
   * @param offersUsageResets Whether the kind can give an account free resets of its limits; `false` by default.
   * @param learnsModes Whether the kind learns its modes from its sessions; `false` by default.
   * @throws ArgumentException when `id`, `displayName` or a given `signOutCommand`, `singleAccount` or `ownMcpServersShortNote` are blank, or
   * one of `apiKeyVendors` isn't an `ApiKeyVendor`.
   */
  public constructor(
    id: string,
    displayName: string,
    supportsSignInCheck: boolean,
    supportsSignIn?: boolean,
    defaultModelName?: string | null,
    profile?: ProviderProfile | null,
    supportsSignOut?: boolean,
    signOutCommand?: string | null,
    signOutEndsWithCommand?: boolean,
    singleAccount?: string | null,
    followsOwnConfig?: boolean,
    ownMcpServersNote?: string | null,
    abilities?: ProviderAbilities | null, namesChats?: boolean, confirmsSignInAtPrompt?: boolean,
    untabled?: { readonly resume: boolean; readonly fork: boolean; readonly ownMcpServersUnavailable: string | null }, ownMcpServersShortNote?: string | null,
    choosesServerPath?: boolean,
    reportsLimits?: boolean,
    carriesSessions?: boolean,
    sessionsChecked?: boolean,
    apiKeyVendors?: readonly ApiKeyVendor[],
    takesServerAddress?: boolean,
    limitPools?: readonly LimitPool[],
    offersUsageResets?: boolean,
    learnsModes?: boolean);

  /**
   * Finds the limit pool a model belongs to: the first whose `modelPrefix` the model's id starts with.
   * @param model The model's id, or `null` for the provider's own choice, which belongs to the first pool.
   * @returns The pool's id, or `null` when the kind has no pools or none takes the model.
   */
  public limitPoolOf(model: string | null): string | null;

  /**
   * `true` when a reply can continue an earlier native session: from the Resume cell when the kind has `abilities`, where only can't and
   * not built make it `false`; without them, from `supportsResume` in the JSON `fromJson` read, or `false` for a kind made by the constructor.
   */
  public get supportsResume(): boolean;

  /**
   * `true` when the adapter can fork a native session through one of its turns (a rewind keeps the provider's own context that way):
   * from the Fork cell when the kind has `abilities`, as for `supportsResume`; without them, from `supportsFork` in the JSON, or `false`.
   */
  public get supportsFork(): boolean;

  /**
   * `true` when a message can go into a running turn of the kind: from the SteerTurn cell when it has `abilities`, one not checked yet
   * included; `false` without them.
   */
  public get takesSteers(): boolean;

  /**
   * Why the kind's own MCP servers can't be switched on, which the Providers panel shows beside the switch; `null` when they can:
   * when the kind has `abilities`, the OwnServersSwitch cell's `reasonAgainst` in `Resources.formatAbilityRefused`'s sentence;
   * without them, `ownMcpServersUnavailable` in the JSON, or `null`.
   */
  public get ownMcpServersUnavailable(): string | null;

  /**
   * Returns the descriptor saying whether the kind can name a chat, which Core knows from its adapter.
   * @param namesChats Whether the kind can name a chat.
   * @returns A copy with `namesChats` set.
   */
  public withNamesChats(namesChats: boolean): ProviderKind;

  /**
   * Says why an ability can't be used with this kind, from its row.
   * @param ability The ability.
   * @returns The row's reason when it says can't or not built; `null` when it works or isn't checked, or the kind has no table.
   */
  public reasonAgainst(ability: ProviderAbility): string | null;

  /**
   * Reads a provider descriptor from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `displayName`, `supportsResume`,
   * `supportsSignInCheck`, and optionally `supportsFork`,
   * `supportsSignIn`, `supportsSignOut`, `signOutEndsWithCommand`, `followsOwnConfig`, `namesChats`, `confirmsSignInAtPrompt`, `choosesServerPath`, `reportsLimits`, `sessionsChecked`,
   * `takesServerAddress`, `offersUsageResets` and `learnsModes` (each `false` when absent),
   * `carriesSessions` (`true` when absent), and
   * `defaultModelName`, the `profile` object, `ownMcpServersUnavailable`, `signOutCommand`, `singleAccount`, the `abilities` object
   * (each `null` when absent), and `apiKeyVendors` and `limitPools` (none when absent).
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The provider descriptor.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProviderKind;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `id`, `displayName`, `supportsResume`, `supportsSignInCheck`, `supportsFork`, `supportsSignIn`, `defaultModelName`,
   * `profile`, `ownMcpServersUnavailable`, `supportsSignOut`, `signOutCommand`, `signOutEndsWithCommand`, `singleAccount`, `followsOwnConfig`,
   * `ownMcpServersNote`, `abilities`, `namesChats`, `confirmsSignInAtPrompt`, `choosesServerPath`, `reportsLimits`, `carriesSessions`, `sessionsChecked`,
   * `apiKeyVendors`, `takesServerAddress`, `limitPools`, `offersUsageResets` and `learnsModes`.
   */
  public toJson(): JsonObject;
}

/** A vendor whose API keys TeamRun keeps. */
export declare enum ApiKeyVendor {
  /** Anthropic, whose keys Claude Code takes. */
  Anthropic = "Anthropic",
  /** OpenAI, whose keys Codex takes. */
  OpenAI = "OpenAI"
}

/**
 * An API key TeamRun keeps: its name and vendor. Its value stays in Noldova Desktop's secret store and leaves the runtime only in the environment of
 * the processes of a provider that runs on it.
 */
export declare class ApiKey {
  /** The key's id. */
  public readonly id: string;
  /** Its vendor, or null for a vendor TeamRun no longer offers; such a key is kept but not used. */
  public readonly vendor: ApiKeyVendor | null;
  /** The name the person gave it. */
  public readonly label: string;
  /** When it was added. */
  public readonly createdAt: string;
  /** When it was last renamed, or added. */
  public readonly updatedAt: string;
  /** Creates a validated immutable value; throws `ArgumentException` for a blank id, label or time, or a vendor that isn't an `ApiKeyVendor`. */
  public constructor(id: string, vendor: ApiKeyVendor | null, label: string, createdAt: string, updatedAt: string);
  /** Reads a wire value and reports malformed fields at their JSON path; a vendor TeamRun no longer offers reads as null. */
  public static fromJson(value: unknown, path?: string): ApiKey;
  /** The `ApiKeyVendor` of that name, or null for a missing name or one TeamRun no longer offers. */
  public static vendorOf(name: string | null): ApiKeyVendor | null;
  /** Returns the wire representation, with `id`, `vendor`, `label`, `createdAt` and `updatedAt`. */
  public toJson(): JsonObject;
}

/** Parameters of `ApiKeyCreate`: the key's vendor, its name, and the reference the window saved its value under. */
export declare class ApiKeyCreateParams {
  /** The key's vendor. */
  public readonly vendor: ApiKeyVendor;
  /** Its name. */
  public readonly label: string;
  /** Where its value is in the secret store, matching `Resources.apiKeyReferencePattern`. */
  public readonly reference: string;
  /** Creates a validated immutable value; throws `ArgumentException` for an unknown vendor, a blank label or a reference of another form. */
  public constructor(vendor: ApiKeyVendor, label: string, reference: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ApiKeyCreateParams;
  /** Returns the wire representation, with `vendor`, `label` and `reference`. */
  public toJson(): JsonObject;
}

/** Parameters of `ApiKeyRename`: the key and its new name. */
export declare class ApiKeyRenameParams {
  /** The key's id. */
  public readonly apiKeyId: string;
  /** Its new name. */
  public readonly label: string;
  /** Creates a validated immutable value; throws `ArgumentException` for a blank key or label. */
  public constructor(apiKeyId: string, label: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ApiKeyRenameParams;
  /** Returns the wire representation, with `apiKeyId` and `label`. */
  public toJson(): JsonObject;
}

/** Parameters of `ApiKeyRemove`: the key. */
export declare class ApiKeyIdParams {
  /** The key's id. */
  public readonly apiKeyId: string;
  /** Creates a validated immutable value; throws `ArgumentException` for a blank key. */
  public constructor(apiKeyId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ApiKeyIdParams;
  /** Returns the wire representation, with `apiKeyId`. */
  public toJson(): JsonObject;
}

/** Parameters of `ProviderApiKeySet`: the provider and the key it runs on, or `null` for its own sign-in. */
export declare class ProviderApiKeySetParams {
  /** The provider's id. */
  public readonly providerId: string;
  /** The key's id, or `null`. */
  public readonly apiKeyId: string | null;
  /** Creates a validated immutable value; throws `ArgumentException` for a blank provider or a blank given key. */
  public constructor(providerId: string, apiKeyId: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ProviderApiKeySetParams;
  /** Returns the wire representation, with `providerId` and `apiKeyId`. */
  public toJson(): JsonObject;
}

/** A text TeamRun adds to what a teammate receives, as Settings › Instructions lists it. */
export declare enum InstructionKey {
  /** The plan tool note, every turn. */
  Plan = "Plan",
  /** How to answer a message the person sends into a running reply, every turn of a provider that takes one. */
  Steered = "Steered",
  /** How to answer such a message with `teamrun_answer_person`, in place of `Steered`, every turn of a provider whose texts between steps can stay in the thinking. */
  SteeredTool = "SteeredTool",
  /** The scratch folder note. */
  Scratch = "Scratch",
  /** The note naming a chat's folders beside its working folder. */
  ExtraFolders = "ExtraFolders",
  /** How to hand a chat's work to a teammate. */
  HandOff = "HandOff",
  /** The tools that read the app. */
  ReadTools = "ReadTools",
  /** Who wrote a listed message; locked. */
  Messages = "Messages",
  /** The tools that list projects and approvals and send to other chats. */
  SendTools = "SendTools",
  /** The organization tools. */
  Organization = "Organization",
  /** Background commands. */
  Background = "Background",
  /** Flags for the person. */
  Flags = "Flags",
  /** Showing a page. */
  Pages = "Pages",
  /** What showing a page must not do, sent right after that text; locked. */
  PagesLimit = "PagesLimit",
  /** Who sent a message from another chat's teammate; locked. */
  FromOther = "FromOther",
  /** Who sent a message from another chat's default teammate; locked. */
  FromDefault = "FromDefault",
  /** Answering in a read-only mode; locked. */
  ReadOnly = "ReadOnly",
  /** A message sent to other teammates too; locked. */
  SentTo = "SentTo",
  /** Naming other chats by their titles. */
  Titles = "Titles",
  /** The command line that reads the app, when a teammate takes no TeamRun tools. */
  CommandLine = "CommandLine",
  /** Who wrote a listed message, for the command line; locked. */
  CommandMessages = "CommandMessages",
  /** Sending to other chats from the command line. */
  CommandSend = "CommandSend",
  /** How to hand a message to the command line, so that no shell reads it; locked. */
  CommandSendInput = "CommandSendInput",
  /** Flags for the person, from the command line. */
  CommandFlags = "CommandFlags",
  /** Who sent a message from another chat's teammate, for the command line; locked. */
  CommandFromOther = "CommandFromOther",
  /** Who sent a message from another chat's default teammate, for the command line; locked. */
  CommandFromDefault = "CommandFromDefault",
  /** Naming other chats by their titles, for the command line. */
  CommandTitles = "CommandTitles",
  /** The brief of TeamRun's explorer and helper sub-agents. */
  SubAgent = "SubAgent",
  /** What a sub-agent may not do, sent right after its brief; locked. */
  SubAgentLimits = "SubAgentLimits",
  /** The note that a sender waits for the reply. */
  Awaited = "Awaited",
  /** The note that earlier messages were left out. */
  Omitted = "Omitted",
  /** The line before a hand-off; locked. */
  HandOffIn = "HandOffIn",
  /** The line before a message from another chat's teammate; locked. */
  FromTeammate = "FromTeammate",
  /** The line before a message from the command line without a sender token; locked. */
  FromCommandLine = "FromCommandLine",
  /** Going on after a usage limit. */
  Continued = "Continued",
  /** TeamRun's own summary or compaction prompt. */
  Summary = "Summary",
  /** That the summary uses no tools; locked. */
  SummaryNoTools = "SummaryNoTools",
  /** The chat title prompt; locked. */
  Title = "Title",
  /** The note on background sub-agents for ACP agents, whose sub-agents end with the turn. */
  SubAgentsAcp = "SubAgentsAcp",
  /** The note on background sub-agents for Copilot, whose sub-agents keep the turn open. */
  SubAgentsCopilot = "SubAgentsCopilot",
  /** The prompt of a Codex turn that the end of a background sub-agent or command wakes. */
  CodexWake = "CodexWake",
  /** What Codex reads when a command it waits on moves to the background. */
  CodexMove = "CodexMove",
  /** The prompt of a Claude turn that a background task's end wakes. */
  ClaudeTaskEnded = "ClaudeTaskEnded",
  /** The role wrapper for providers that take the role inside the message. */
  RolePrompt = "RolePrompt",
  /** The role wrapper's line for a teammate with no role. */
  RoleNone = "RoleNone",
  /** The wrapper of the instructions for a Codex session that goes on, which keeps the ones it began with. */
  RoleChanged = "RoleChanged",
  /** The marker before a local model's summary of its session. */
  LocalSummary = "LocalSummary",
  /** The first line of a wake after work sent to another chat ended. */
  WakeChat = "WakeChat",
  /** The line before each reply in that wake. */
  WakeReply = "WakeReply",
  /** The line on a reply without text in that wake. */
  WakeReplyEmpty = "WakeReplyEmpty",
  /** The line on a reply that was cancelled, failed or was interrupted in that wake. */
  WakeReplyUnfinished = "WakeReplyUnfinished",
  /** The line on the hand-offs that ended there. */
  WakeHandOffs = "WakeHandOffs",
  /** The last line of that wake, on reading a message whole. */
  WakeReadWhole = "WakeReadWhole",
  /** The line on a chat deleted between the work's end and its wake. */
  WakeChatDeletedSince = "WakeChatDeletedSince",
  /** A sub-agent's end. */
  WakeSubAgent = "WakeSubAgent",
  /** A background command's end. */
  WakeCommand = "WakeCommand",
  /** Work sent to another chat lost to a restart; its first words are locked. */
  WakeLost = "WakeLost",
  /** Several pieces of work sent to one chat lost to a restart. */
  WakeLostMany = "WakeLostMany",
  /** Work sent to a chat that was deleted; its first words are locked. */
  WakeChatDeleted = "WakeChatDeleted",
  /** Several pieces of work sent to a chat that was deleted; its first words are locked. */
  WakeChatDeletedMany = "WakeChatDeletedMany",
  /** Work lost in several chats at once. */
  WakesLost = "WakesLost",
  /** A background command lost to a restart; its first words are locked. */
  WakeCommandLost = "WakeCommandLost",
  /** A sub-agent lost to a restart; its first words are locked. */
  WakeSubAgentLost = "WakeSubAgentLost",
  /** The notice that a reply's line for a teammate that wrote from another chat reached no one. */
  WakeUnreached = "WakeUnreached",
  /** The notice that a teammate a reply handed work to didn't start, and why. */
  WakeUnstarted = "WakeUnstarted",
  /** The session's own summary at the start of a handover. */
  HandoverSummary = "HandoverSummary",
  /** The line on the messages a handover leaves out. */
  HandoverLeftOut = "HandoverLeftOut",
  /** The mark where a handover cuts a summary. */
  HandoverCut = "HandoverCut",
  /** The mark where a handover cuts a tool result. */
  HandoverResultCut = "HandoverResultCut",
  /** The mark that a handover shortened a reply. */
  HandoverReplyCut = "HandoverReplyCut",
  /** The mark at the end of a sub-agent's result that was cut. */
  SubAgentResultCut = "SubAgentResultCut",
  /** The opening of a session after TeamRun's own compaction. */
  Compacted = "Compacted",
  /** The role line of a message from the Organization view; its first sentence is locked. */
  OrganizationRole = "OrganizationRole",
  /** The message TeamRun sends as the person when a plan is approved. */
  PlanApproved = "PlanApproved",
  /** The person's answer to a provider's question. */
  QuestionReply = "QuestionReply",
  /** The opening of the transcript for a teammate joining a chat. */
  Joining = "Joining",
  /** The opening of the messages a teammate catches up on. */
  CatchingUp = "CatchingUp",
  /** The labels before each message of a transcript; locked. */
  TranscriptLabels = "TranscriptLabels",
  /** The note on a background command the person stopped; its first words are locked. */
  Stopped = "Stopped",
  /** The note on several background commands the person stopped; its first words are locked. */
  StoppedMany = "StoppedMany",
  /** The line before a message's attached files; locked. */
  Attachments = "Attachments",
  /** The line on images a model without images doesn't get. */
  ImagesLeftOut = "ImagesLeftOut",
  /** The sender line of a message from another chat's default teammate; locked. */
  DefaultSender = "DefaultSender",
  /** The sender line of a message from outside TeamRun; locked. */
  OutsideSender = "OutsideSender",
  /** The line telling a teammate its reply goes back to the outside session; locked. */
  OutsideAnswer = "OutsideAnswer",
  /** The line that marks where an outside message ends; locked. */
  OutsideEnd = "OutsideEnd",
  /** The sender line of a message from TeamRun itself; locked. */
  TeamRunSender = "TeamRunSender",
  /** The refusal of a changing tool in a read-only mode; locked. */
  ReadOnlyRefused = "ReadOnlyRefused",
  /** The refusal of an MCP tool TeamRun doesn't let Claude use; locked. */
  ClaudeMcpRefused = "ClaudeMcpRefused",
  /** The refusal of a send as a teammate whose turn has ended; locked. */
  SenderTurnEnded = "SenderTurnEnded",
  /** The answer to a send the person refused; locked. */
  SendNotAllowed = "SendNotAllowed",
  /** The refusal of a message to a teammate who isn't the sender's report; locked. */
  NotYourReport = "NotYourReport",
  /** The refusal of a message to a report further down; locked. */
  ReportThrough = "ReportThrough",
  /** The refusal of settings outside the teammate's own chat; locked. */
  MemberSettingsRefused = "MemberSettingsRefused",
  /** The refusal of a session reset outside the teammate's own chat; locked. */
  SessionResetRefused = "SessionResetRefused",
  /** The answer to a panel call while the person types; locked. */
  PanelRefused = "PanelRefused",
  /** The refusal of a tool call whose token names no member of a chat; locked. */
  McpTokenRefused = "McpTokenRefused",
  /** The refusal of a tool call without a running turn; locked. */
  McpNoRunningTurn = "McpNoRunningTurn",
  /** The refusal of a tool call after the person stopped the turn; locked. */
  McpTurnStopped = "McpTurnStopped",
  /** Pi's refusal of a changing tool in its read-only mode; locked. */
  PiReadOnly = "PiReadOnly",
  /** Pi's answer to a tool the person refused; locked. */
  PiRefused = "PiRefused",
  /** The refusal of a sub-agent TeamRun doesn't know; locked. */
  SubAgentUnavailable = "SubAgentUnavailable",
  /** The refusal of an explorer on a provider without a read-only mode; locked. */
  ExplorerUnavailable = "ExplorerUnavailable",
  /** The refusal of an explorer's change; locked. */
  ExplorerDenied = "ExplorerDenied",
  /** The refusal of a sub-agent past the limit; locked. */
  SubAgentLimit = "SubAgentLimit",
  /** The refusal of a background command where none can start; locked. */
  CommandsUnavailable = "CommandsUnavailable",
  /** The refusal of a background command past the limit; locked. */
  CommandLimit = "CommandLimit",
  /** The teammate's open flags, after the person's message. */
  OpenFlags = "OpenFlags"
}

/**
 * A text TeamRun adds to what a teammate receives: its default, with `{variable}` tokens for the values TeamRun fills in, and the person's edit of it
 * with the default it was edited from, which differs from the current default once TeamRun ships a new one.
 */
export declare class Instruction {
  /** Its key. */
  public readonly key: InstructionKey;
  /** Its name on the page. */
  public readonly name: string;
  /** When it is sent. */
  public readonly when: string;
  /** TeamRun's current default. */
  public readonly defaultText: string;
  /** The person's text, or `null` while the default is used. */
  public readonly text: string | null;
  /** The default as it was when the person saved `text`, or `null` with no edit. */
  public readonly baseText: string | null;
  /** Whether it can't be edited, as a line that tells a teammate who really sent a message. */
  public readonly locked: boolean;
  /** The variables its text must keep, without their braces. */
  public readonly variables: readonly string[];
  /** Whether TeamRun's default changed since the person's edit: `baseText` isn't `null` and differs from `defaultText`. */
  public readonly defaultChanged: boolean;
  /**
   * Creates a validated immutable value; throws `ArgumentException` for an unknown key, a blank name, time or default, a text without a base or a base
   * without a text, or a locked instruction with a text.
   */
  public constructor(key: InstructionKey, name: string, when: string, defaultText: string, text: string | null, baseText: string | null, locked: boolean,
    variables: readonly string[]);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): Instruction;
  /** Returns the wire representation, with `key`, `name`, `when`, `defaultText`, `text`, `baseText`, `locked` and `variables`. */
  public toJson(): JsonObject;
}

/** Parameters of `InstructionEdit`: the instruction and the person's text. */
export declare class InstructionEditParams {
  /** The instruction's key. */
  public readonly key: InstructionKey;
  /** The person's text, with `{variable}` tokens. */
  public readonly text: string;
  /** Creates a validated immutable value; throws `ArgumentException` for an unknown key or a blank text. */
  public constructor(key: InstructionKey, text: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): InstructionEditParams;
  /** Returns the wire representation, with `key` and `text`. */
  public toJson(): JsonObject;
}

/** Parameters of `InstructionReset` and `InstructionKeep`: one instruction, or, for `InstructionReset`, `null` for all of them. */
export declare class InstructionKeyParams {
  /** The instruction's key, or `null`. */
  public readonly key: InstructionKey | null;
  /** Creates a validated immutable value; throws `ArgumentException` for an unknown key. */
  public constructor(key: InstructionKey | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): InstructionKeyParams;
  /** Returns the wire representation, with `key`. */
  public toJson(): JsonObject;
}

/** What a provider can be asked to do, each answered in its `ProviderAbilities`. */
export declare enum ProviderAbility {
  /** Run a turn and stop it. */
  RunTurn = "RunTurn",
  /** Continue an earlier chat in the provider's own session. */
  Resume = "Resume",
  /** Rewind to a turn and keep the provider's session up to it. */
  Fork = "Fork",
  /** Compact the provider's context on request. */
  Compact = "Compact",
  /** Compact the provider's context on its own as it fills, so TeamRun need not. */
  AutoCompact = "AutoCompact",
  /** Take images in a message. */
  Images = "Images",
  /** Take files in a message. */
  Files = "Files",
  /** Take a chat's extra folders beside its main folder. */
  ExtraFolders = "ExtraFolders",
  /** Take a person's message into a running turn. */
  SteerTurn = "SteerTurn",
  /** Title a chat by the model. */
  ChatTitle = "ChatTitle",
  /** Choose a model. */
  ChooseModel = "ChooseModel",
  /** Choose a reasoning effort. */
  ChooseEffort = "ChooseEffort",
  /** Choose a fast speed. */
  ChooseSpeed = "ChooseSpeed",
  /** Choose a context size. */
  ChooseContext = "ChooseContext",
  /** Plan before changing anything. */
  PlanMode = "PlanMode",
  /** Work without changing files. */
  ReadOnlyMode = "ReadOnlyMode",
  /** Work without asking for approvals. */
  UnrestrictedMode = "UnrestrictedMode",
  /** Ask the person's approval in a card. */
  PermissionCards = "PermissionCards",
  /** Run TeamRun's approved tools without asking. */
  ApprovedTools = "ApprovedTools",
  /** Ask the person questions. */
  Questions = "Questions",
  /** Show a plan checklist in the reply. */
  PlanChecklist = "PlanChecklist",
  /** Report a reply's tokens and cost. */
  ReplyUsage = "ReplyUsage",
  /** Report the plan's limit meters. */
  PlanLimits = "PlanLimits",
  /** Show the provider's own sub-agents as rows. */
  SubAgentRows = "SubAgentRows",
  /** Keep a background sub-agent after its turn. */
  BackgroundSubAgents = "BackgroundSubAgents",
  /** Stop one sub-agent. */
  StopSubAgent = "StopSubAgent",
  /** Follow and stop background tasks. */
  BackgroundCommands = "BackgroundCommands",
  /** Move a running foreground command to the background, from its step or by a manager's tool. */
  MoveCommand = "MoveCommand",
  /** Run TeamRun's read-only explorer sub-agent. */
  Explorer = "Explorer",
  /** Show images the provider generates. */
  GeneratedImages = "GeneratedImages",
  /** Use TeamRun's tools in a turn. */
  TeamRunTools = "TeamRunTools",
  /** Use shared MCP servers over standard input and output. */
  SharedStdioServers = "SharedStdioServers",
  /** Use shared MCP servers over HTTP. */
  SharedHttpServers = "SharedHttpServers",
  /** Switch the person's own MCP servers on. */
  OwnServersSwitch = "OwnServersSwitch",
  /** List the person's own MCP servers. */
  OwnServersList = "OwnServersList",
  /** Sign in from TeamRun. */
  SignIn = "SignIn",
  /** Sign out from TeamRun. */
  SignOut = "SignOut",
  /** Take several accounts on one computer. */
  SeveralAccounts = "SeveralAccounts",
  /** Show the signed-in account. */
  Account = "Account",
  /** Install and update from TeamRun. */
  Install = "Install",
  /** Send `/compact`. */
  CompactCommand = "CompactCommand",
  /** Run the commands the provider lists for the chat. */
  ListedCommands = "ListedCommands",
  /** Run the provider's other built-in commands. */
  BuiltInCommands = "BuiltInCommands",
  /** Run the person's own commands, prompts and skills. */
  CustomCommands = "CustomCommands",
  /** Send `/logout`, TeamRun's sign-out. */
  LogoutCommand = "LogoutCommand"
}

/** How a provider answers one ability. */
export declare enum AbilityAnswer {
  /** It works. */
  Works = "Works",
  /** The provider can't do it, on the path TeamRun uses. */
  Cannot = "Cannot",
  /** The provider can, and TeamRun hasn't built it yet. */
  NotBuilt = "NotBuilt",
  /** No one has seen it work or fail against the provider yet. */
  NotChecked = "NotChecked"
}

/** A platform whose answer for an ability can differ from the others'. */
export declare enum AbilityPlatform {
  /** macOS. */
  Mac = "Mac",
  /** Linux. */
  Linux = "Linux",
  /** Windows. */
  Windows = "Windows"
}

/** Where an ability that works comes from. */
export declare enum AbilitySource {
  /** ACP's own methods and updates, which any ACP agent can offer. */
  Acp = "Acp",
  /** A method or field the provider added to ACP. */
  AcpAddition = "AcpAddition",
  /** Outside ACP: the provider's own SDK, a launch flag or variable, a file the provider writes, a separate process or a terminal. */
  Outside = "Outside"
}

/**
 * A provider's answer for one ability: it works, from where; or the provider can't; or TeamRun hasn't built it; or it isn't checked yet; and why.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's path; `toJson` renders the canonical
 * wire shape.
 */
export declare class AbilityCell {
  /** Whether it works, the provider can't, TeamRun hasn't built it, or it isn't checked. */
  public readonly answer: AbilityAnswer;
  /** Where it comes from when it works; `null` otherwise. */
  public readonly source: AbilitySource | null;
  /** Why it can't, isn't built or isn't checked, or, when it works, what it uses or when; `null` when it works with nothing to add. */
  public readonly detail: string | null;
  /** The answers for platforms where it differs, each without platforms of its own; empty when every platform shares this one. */
  public readonly platforms: Readonly<Partial<Record<AbilityPlatform, AbilityCell>>>;
  /** Each platform's name, as the Settings page and ARCHITECTURE.md show it, such as `macOS`. */
  public static readonly platformNames: Readonly<Record<AbilityPlatform, string>>;

  /**
   * Initializes an answer.
   * @param answer Whether it works, the provider can't, TeamRun hasn't built it, or it isn't checked.
   * @param source Where it comes from: given exactly when it works.
   * @param detail Why it can't, isn't built or isn't checked, required for those answers; or what a working one uses; `null` by default.
   * @param platforms The answers for platforms where it differs; none by default.
   * @throws ArgumentException when `answer` or `source` aren't their enums' values, `source` is given for an answer other than `Works` or
   * missing for `Works`, `detail` is blank or missing for an answer other than `Works`, a key of `platforms` isn't an `AbilityPlatform`, or one of
   * its answers isn't an `AbilityCell` or has platforms of its own.
   */
  public constructor(answer: AbilityAnswer, source: AbilitySource | null, detail?: string | null,
    platforms?: Readonly<Partial<Record<AbilityPlatform, AbilityCell>>>);

  /**
   * An ability that works.
   * @param source Where it comes from.
   * @param detail What it uses or when; `null` by default.
   * @returns The answer.
   * @throws ArgumentException when `detail` is blank.
   */
  public static works(source: AbilitySource, detail?: string | null): AbilityCell;

  /**
   * An ability the provider can't offer.
   * @param reason Why.
   * @returns The answer.
   * @throws ArgumentException when `reason` is blank.
   */
  public static cannot(reason: string): AbilityCell;

  /**
   * An ability TeamRun hasn't built.
   * @param reason Why, or what's missing.
   * @returns The answer.
   * @throws ArgumentException when `reason` is blank.
   */
  public static notBuilt(reason: string): AbilityCell;

  /**
   * An ability no one has seen work or fail against the provider yet.
   * @param reason What is known, and what is missing.
   * @returns The answer.
   * @throws ArgumentException when `reason` is blank.
   */
  public static notChecked(reason: string): AbilityCell;

  /**
   * The same answer, differing on some platforms.
   * @param platforms The answers for platforms where it differs, each without platforms of its own.
   * @returns The answer.
   * @throws ArgumentException when a key isn't an `AbilityPlatform`, or an answer has platforms of its own.
   */
  public except(platforms: Readonly<Partial<Record<AbilityPlatform, AbilityCell>>>): AbilityCell;

  /**
   * The answer on one platform.
   * @param platform The platform; `null` for the answer every platform shares.
   * @returns The platform's own answer, or this one where it has none.
   */
  public on(platform: AbilityPlatform | null): AbilityCell;

  /**
   * The answer alone, as the Settings page shows it at a row's end.
   * @returns `Works`, `Can't`, `Not built yet` or `Not checked yet`.
   */
  public get answerLabel(): string;

  /**
   * Where a working ability comes from, as the Settings page says it under the ability's name.
   * @returns A short sentence without a final period, such as `Through ACP`; `null` when the ability doesn't work.
   */
  public get sourceNote(): string | null;

  /**
   * The reason alone, as the Settings page says it beside an answer that already says it isn't built.
   * @returns `detail` without a leading `Resources.abilityNotBuiltLead` and the mark that joins it; `null` when nothing is left or there is no detail.
   */
  public get reasonAlone(): string | null;

  /**
   * The answer with every platform's own, as ARCHITECTURE.md's table shows it.
   * @returns `label`, then `<platform>: <label>` for each platform with its own answer, in `AbilityPlatform`'s order, joined by `; `.
   */
  public get labelEverywhere(): string;

  /**
   * The reason alone with the provider named, as the Settings page shows it under an ability's name.
   * @param displayName The provider's name, such as `Cursor`.
   * @returns `reasonAlone`, with a leading `it ` given as `<displayName> ` and `its ` as `<displayName>'s `; `null` when `reasonAlone` is.
   */
  public reasonFor(displayName: string): string | null;

  /**
   * The answer in a few words, as ARCHITECTURE.md's table shows it.
   * @returns `Works` with where it comes from, such as `Works, outside ACP`, or `answerLabel`.
   */
  public get label(): string;

  /**
   * Says why the ability can't be used, for a control to show and a command to answer.
   * @returns The reason when the answer is `Cannot` or `NotBuilt`; `null` when it works or is built but not yet seen.
   */
  public reasonAgainst(): string | null;

  /**
   * Reads an answer from untrusted JSON.
   * @param value The untrusted value, carrying `answer`, `source` and `detail`, and an optional `platforms`, an object of answers by platform.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The answer.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   * @throws ArgumentException when the fields break the constructor's rules.
   */
  public static fromJson(value: unknown, path?: string): AbilityCell;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `answer`, `source` and `detail`, and `platforms` when some platform has its own answer.
   */
  public toJson(): JsonObject;
}

/**
 * A provider's answers for every ability, one `AbilityCell` each.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's path; `toJson` renders the canonical
 * wire shape, with the abilities in `ProviderAbility`'s order.
 */
export declare class ProviderAbilities {
  /** Each ability's name, as the table and the Settings page show it. */
  public static readonly names: Readonly<Record<ProviderAbility, string>>;
  /** The abilities that are `/` commands, in their order, which the Settings page and ARCHITECTURE.md show as a table of their own. */
  public static readonly commands: readonly ProviderAbility[];

  /** The answer for each ability, with the answers that differ by platform. */
  public readonly cells: Readonly<Record<ProviderAbility, AbilityCell>>;
  /** The platform `cellOf` answers for, this computer's; `null` for the answers every platform shares. */
  public readonly platform: AbilityPlatform | null;

  /**
   * Initializes the answers.
   * @param cells An answer for every ability.
   * @param platform The platform `cellOf` answers for; `null` by default.
   * @throws ArgumentException when an ability has no answer, a key isn't an ability, or `platform` isn't an `AbilityPlatform`.
   */
  public constructor(cells: Readonly<Record<ProviderAbility, AbilityCell>>, platform?: AbilityPlatform | null);

  /**
   * The answer for one ability on `platform`.
   * @param ability The ability.
   * @returns Its answer for `platform`, or the one every platform shares.
   */
  public cellOf(ability: ProviderAbility): AbilityCell;

  /**
   * The same answers for a platform.
   * @param platform A Node.js platform, such as `process.platform`.
   * @returns The answers, whose `cellOf` answers for `platform`'s `AbilityPlatform`: `darwin` is `Mac`, `linux` `Linux` and `win32` `Windows`; for none
   *   for another platform.
   */
  public forPlatform(platform: string): ProviderAbilities;

  /**
   * Reads the answers from untrusted JSON.
   * @param value The untrusted value, carrying `cells`, an object with an answer for each ability, and an optional `platform`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The answers.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   * @throws ArgumentException when an ability has no answer, a key isn't an ability, or `platform` isn't an `AbilityPlatform`.
   */
  public static fromJson(value: unknown, path?: string): ProviderAbilities;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `cells` and `platform`.
   */
  public toJson(): JsonObject;
}

/**
 * How a kind's tooling finds a provider's profile folder: the environment variable that names
 * it, such as `CLAUDE_CONFIG_DIR`, and, for a kind a person signs in from a terminal, the login
 * command to show there, such as `claude auth login`. TeamRun shows the command and never runs it,
 * and never reads, stores or passes a credential.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderProfile {
  /**
   * The environment variable the tooling reads the profile folder from: letters, digits and
   * underscores, not starting with a digit.
   */
  public readonly variable: string;
  /**
   * The login command a person runs in a terminal with `variable` set to the profile folder, or
   * `null` when TeamRun starts the sign-in itself or has none to offer.
   */
  public readonly signInCommand: string | null;
  /**
   * The folder the tooling uses on this computer when no provider names one, from `variable` when
   * it is set and otherwise the tooling's own default, or `null` when the kind names none.
   */
  public readonly usualFolder: string | null;
  /**
   * The command that opens the tool's own session in a terminal with `variable` set to the profile folder, where a person
   * signs out with the kind's `signOutCommand`, or `null` when the kind names none.
   */
  public readonly toolCommand: string | null;
  /**
   * The other environment variables a terminal sign-in sets, each to a folder inside the profile folder, named by its path relative to that
   * folder with `/` between names, such as Cursor's `CURSOR_DATA_DIR` at `data`; empty for a kind whose tooling reads only `variable`.
   */
  public readonly signInVariables: Readonly<Record<string, string>>;
  /**
   * The other environment variables a terminal sign-in sets to fixed values, even blank ones, so
   * the person's own settings stay out of the profile's sign-in; empty for most kinds.
   */
  public readonly signInValues: Readonly<Record<string, string>>;
  /**
   * The folders whose providers run in the person's own setup with the person's own sign-in, shared with their own tool, such as Grok's home
   * and the folder TeamRun once made for Grok, so signing such a provider in or out signs their own tool in or out too; empty for most kinds.
   */
  public readonly personFolders: readonly string[];

  /**
   * Initializes a provider profile.
   * @param variable The environment variable that names the profile folder.
   * @param signInCommand The login command to show in a terminal; `null` by default.
   * @param usualFolder The tooling's usual folder on this computer; `null` by default.
   * @param toolCommand The command that opens the tool's own session in a terminal; `null` by default.
   * @param signInVariables The other variables a terminal sign-in sets, by name, each to its folder's path inside the profile folder; none by
   * default. The value is copied.
   * @param signInValues The other variables a terminal sign-in sets, by name, each to its value; none by default. The value is copied.
   * @param personFolders The folders whose providers use the person's own sign-in; none by default. The value is copied.
   * @throws ArgumentException when `variable` isn't an environment variable name, or `signInCommand`, `usualFolder`, `toolCommand` or a person
   * folder is blank, or a sign-in variable isn't an environment variable name, is `variable` itself, or names a folder that isn't
   * inside the profile folder: empty, absolute, with a `.` or `..` name, or with a character other than letters, digits, `.`, `-` and `_`
   * in a name, or a sign-in value's name isn't an environment variable name, is `variable` or a sign-in variable, or its value holds a null
   * character.
   */
  public constructor(variable: string, signInCommand?: string | null, usualFolder?: string | null, toolCommand?: string | null,
    signInVariables?: Readonly<Record<string, string>>, signInValues?: Readonly<Record<string, string>>, personFolders?: readonly string[]);

  /**
   * Reads a provider profile from untrusted JSON.
   * @param value The untrusted value, expected to carry `variable` and the nullable
   * `signInCommand`, and optionally the nullable `usualFolder` and `toolCommand`, each `null` when left out, and `signInVariables` and
   * `signInValues`, none when left out.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The provider profile.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   * @throws ArgumentException when a sign-in variable or value is refused, as the constructor refuses it.
   */
  public static fromJson(value: unknown, path?: string): ProviderProfile;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `variable`, `signInCommand`, `usualFolder`, `toolCommand`, `signInVariables` and `signInValues`.
   */
  public toJson(): JsonObject;
}

/**
 * A profile folder TeamRun found on this computer that no provider uses yet, which the person may add as a provider.
 */
export declare class DiscoveredProfile {
  /** The provider kind whose profile it is. */
  public readonly kind: string;
  /** The folder's absolute path. */
  public readonly profileDir: string;
  /**
   * The name to suggest for the provider: the folder's name without its leading dot, or the kind's display name for its usual folder.
   */
  public readonly label: string;
  /** Whether the folder is the kind's usual one, the folder its tooling uses when no provider names one. */
  public readonly usual: boolean;
  /** The folder's sign-in, as the kind's own tooling reports it; `Unknown` for a kind with no sign-in check. */
  public readonly authStatus: AuthStatus;
  /** Who the folder is signed in as, as the tooling's check reports it, or `null` when it reports nothing. */
  public readonly identity: ProviderIdentity | null;

  /**
   * Initializes a discovered profile.
   * @param kind The provider kind.
   * @param profileDir The folder's absolute path.
   * @param label The suggested name.
   * @param usual Whether it is the kind's usual folder.
   * @param authStatus Its sign-in.
   * @param identity Who it is signed in as; `null` by default.
   * @throws ArgumentException when `kind`, `profileDir` or `label` is blank.
   */
  public constructor(kind: string, profileDir: string, label: string, usual: boolean, authStatus: AuthStatus, identity?: ProviderIdentity | null);

  /**
   * Reads a discovered profile from untrusted JSON.
   * @param value The untrusted value, expected to carry `kind`, `profileDir`, `label`, `usual`, `authStatus` and the nullable `identity`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The discovered profile.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): DiscoveredProfile;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with every field.
   */
  public toJson(): JsonObject;
}

/**
 * Which kinds a search for profile folders looks for, and whether it checks each folder's sign-in.
 */
export declare class ProviderProfileDiscoverParams {
  /** The kinds to look for, or `null` for every registered kind. */
  public readonly kinds: readonly string[] | null;
  /** Whether each folder found gets its sign-in checked, which starts providers' tools in the person's environment. */
  public readonly checksSignIns: boolean;

  /**
   * Initializes the params.
   * @param kinds The kinds, or `null` for every kind; `null` by default.
   * @param checksSignIns Whether to check each folder's sign-in; `true` by default. `false` lists the folders only, at once, each
   * with `AuthStatus.Unknown`.
   * @throws ArgumentException when a kind is blank.
   */
  public constructor(kinds?: readonly string[] | null, checksSignIns?: boolean);

  /**
   * Reads the params from untrusted JSON; `null`, an object without `kinds` and `kinds: null` all mean every kind, and an
   * object without `checksSignIns` means `true`, which checks the sign-ins.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The params.
   * @throws JsonException when `kinds` isn't an array of strings or `checksSignIns` isn't a boolean; the exception names the field's path.
   * @throws ArgumentException when a kind is blank.
   */
  public static fromJson(value: unknown, path?: string): ProviderProfileDiscoverParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `kinds` and `checksSignIns`.
   */
  public toJson(): JsonObject;
}

/**
 * The profile folders a search found that no provider uses yet, by kind, then the usual folder first, then by name.
 */
export declare class ProviderProfileDiscovery {
  /** The folders found. */
  public readonly profiles: readonly DiscoveredProfile[];

  /**
   * Initializes the result.
   * @param profiles The folders found.
   */
  public constructor(profiles: readonly DiscoveredProfile[]);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry `profiles`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a profile is invalid; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): ProviderProfileDiscovery;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `profiles`.
   */
  public toJson(): JsonObject;
}

/**
 * What a provider's message asked of the provider: which provider, and the model, effort and speed
 * when the user chose them. What the provider actually served is in `ObservedSettings`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class RequestedSettings {
  /**
   * The id of the registered kind.
   */
  public readonly kind: string;
  /**
   * The requested model, or `null` for the provider's default.
   */
  public readonly model: string | null;
  /**
   * The requested reasoning effort, or `null` for the provider's default.
   */
  public readonly effort: string | null;
  /**
   * The id of the requested speed, one of the model's `ProviderModel.speeds`, or `null` for the
   * provider's default.
   */
  public readonly speed: string | null;
  /**
   * The id of the requested permission mode, one of the provider's `ProviderModelList.modes`, or
   * `null` for the mode TeamRun runs the provider with by default.
   */
  public readonly mode: string | null;
  /**
   * Whether the turn starts in its provider's plan mode, `IProviderAdapter.planMode`, and goes on in `mode` once its plan is approved.
   */
  public readonly planFirst: boolean;
  /**
   * The chosen context window in tokens, within the model's `ProviderModel.contextWindows`, or `null` for the provider's own window.
   */
  public readonly contextWindow: number | null;

  /**
   * Initializes the requested settings.
   * @param kind The id of the registered kind.
   * @param model The requested model, or `null` for the provider's default.
   * @param effort The requested reasoning effort, or `null` for the provider's default.
   * @param speed The id of the requested speed, or `null` for the provider's default; `null` by default.
   * @param mode The id of the requested permission mode, or `null` for TeamRun's default; `null` by default.
   * @param planFirst Whether the turn plans first; `false` by default.
   * @param contextWindow The chosen context window in tokens, or `null` for the provider's own; `null` by default.
   * @throws ArgumentException when the provider, the speed or the mode is blank, or the context window isn't a positive whole number.
   */
  public constructor(kind: string, model: string | null, effort: string | null, speed?: string | null, mode?: string | null, planFirst?: boolean,
    contextWindow?: number | null);

  /**
   * Reads the requested settings from untrusted JSON.
   * @param value The untrusted value, expected to carry `kind` and the nullable `model` and
   * `effort`, and optionally the nullable `speed`, `mode` and `contextWindow`, `null` when missing, and `planFirst`, `false` when missing.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The requested settings.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): RequestedSettings;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `kind` and the nullable `model`, `effort`, `speed` and `mode`, `planFirst` only when it is `true`, and `contextWindow` only
   * when one is chosen.
   */
  public toJson(): JsonObject;

  /**
   * Returns the settings with Plan first on or off; the same instance when it already is.
   * @param planFirst Whether the turn plans first.
   * @returns The settings.
   */
  public withPlanFirst(planFirst: boolean): RequestedSettings;
}

/**
 * Parameters of `ApprovalDecide`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ApprovalDecideParams {
  /**
   * The `Approval` id.
   */
  public readonly approvalId: string;
  /**
   * The id of the chosen `ApprovalOption`.
   */
  public readonly optionId: string;
  /**
   * The person's answers to a `Question` approval, a secret question's among them; `null` for
   * every other decision.
   */
  public readonly answers: readonly QuestionAnswer[] | null;

  /**
   * Initializes the parameters.
   * @param approvalId The `Approval` id.
   * @param optionId The id of the chosen `ApprovalOption`.
   * @param answers The person's answers to a `Question` approval; `null`, the default, otherwise;
   * copied.
   * @throws ArgumentException when `approvalId`, `optionId` are blank.
   */
  public constructor(approvalId: string, optionId: string, answers?: readonly QuestionAnswer[] | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `approvalId`, `optionId`, and optionally
   * the `answers` array.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ApprovalDecideParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `approvalId` and `optionId`, and the `answers` array when there are
   * answers.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `BackgroundTaskStop`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class BackgroundTaskIdParams {
  /**
   * The `BackgroundTask` id.
   */
  public readonly taskId: string;

  /**
   * Initializes the parameters.
   * @param taskId The `BackgroundTask` id.
   * @throws ArgumentException when `taskId` is blank.
   */
  public constructor(taskId: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `taskId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): BackgroundTaskIdParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `taskId`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatCreate`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatCreateParams {
  /**
   * The `Project` id, or `null` for a chat without a project.
   */
  public readonly projectId: string | null;
  /**
   * The title, or `null` to derive it from the first message.
   */
  public readonly title: string | null;
  /**
   * The id of the teammate the chat starts with and who answers there, as New chat with a teammate makes it, or `null` for none; joining it
   * this way doesn't count as the person's change. Requests without it read as `null`.
   */
  public readonly teammateId: string | null;
  /**
   * The unit or teammate the chat is placed under, or `null` for a chat in Chats. Requests without it read as `null`.
   */
  public readonly place: ChatPlace | null;

  /**
   * Initializes the parameters.
   * @param projectId The `Project` id, or `null` for a chat without a project.
   * @param title The title, or `null` to derive it from the first message.
   * @param teammateId The teammate the chat starts with, or `null` (the default).
   * @param place The unit or teammate the chat is placed under, or `null` (the default).
   * @throws ArgumentException when `projectId` is given and blank, or `teammateId` is given and blank.
   */
  public constructor(projectId: string | null, title: string | null, teammateId?: string | null, place?: ChatPlace | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry the nullable `projectId`, the nullable `title`, the optional, nullable
   * `teammateId` and the optional, nullable `place`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatCreateParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `projectId`, the nullable `title`, the nullable `teammateId`, and `place` when set.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatDelete`: the chat, and how many files the caller counted in its own folder.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatDeleteParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * How many files the caller counted in the chat's own folder, so the delete is refused when the folder holds another number by
   * the time it runs; `null` when the caller didn't count.
   */
  public readonly expectedFiles: number | null;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param expectedFiles How many files the caller counted in the chat's own folder; `null`, the default, when it didn't count.
   * @throws ArgumentException when `chatId` is blank.
   * @throws ArgumentOutOfRangeException when `expectedFiles` is negative.
   */
  public constructor(chatId: string, expectedFiles?: number | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, and optionally `expectedFiles`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when `chatId` is missing or blank, or `expectedFiles` isn't an integer or `null`, naming its path.
   */
  public static fromJson(value: unknown, path?: string): ChatDeleteParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, and `expectedFiles` when it isn't `null`.
   */
  public toJson(): JsonObject;
}

/**
 * A reply a chat's Stop reached, in the answer of `ChatCancel`: the reply, and whether it had ended and only its helpers were stopped.
 * @remarks
 * Its JSON is the reply's own with `helpersOnly` beside its fields. The reply's status doesn't tell the two apart: one stopped earlier stays
 * `Cancelled` while a helper of it works on.
 */
export declare class ChatStoppedReply {
  /**
   * The reply, as it is after the Stop.
   */
  public readonly reply: Message;
  /**
   * Whether the reply had already ended, so the Stop stopped only its helpers.
   */
  public readonly helpersOnly: boolean;

  /**
   * Initializes the entry.
   * @param reply The reply, as it is after the Stop.
   * @param helpersOnly Whether the Stop stopped only its helpers.
   */
  public constructor(reply: Message, helpersOnly: boolean);

  /**
   * Reads an entry from untrusted JSON.
   * @param value The untrusted value: a message's fields and `helpersOnly`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The entry.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatStoppedReply;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The reply's object with `helpersOnly`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatCancel`: the chat, and whether its replies go on.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatCancelParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * Whether only messages still being saved are taken back, while the chat's replies go on.
   */
  public readonly unsentOnly: boolean;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param unsentOnly Whether the chat's replies go on; `false` by default.
   * @throws ArgumentException when `chatId` is blank.
   */
  public constructor(chatId: string, unsentOnly?: boolean);

  /**
   * Reads the parameters from untrusted JSON; a value without `unsentOnly` stops the replies too.
   * @param value The untrusted value, expected to carry `chatId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatCancelParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, and `unsentOnly` when it is true.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of the methods that address one chat, such as `ChatTouch` and `ChatListMembers`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatIdParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @throws ArgumentException when `chatId` is blank.
   */
  public constructor(chatId: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatIdParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`.
   */
  public toJson(): JsonObject;
}

/**
 * Saves a chat's unsent draft, replacing what it held: a file the draft already holds, given by its path, is kept, so a
 * later save sends no bytes again; any other file, by bytes or by a path in the attachments store, is copied into the draft.
 */
export declare class DraftSaveParams {
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * The text, which may be empty.
   */
  public readonly text: string;
  /**
   * The files, at most 10, in their order.
   */
  public readonly attachments: readonly AttachmentInput[];
  /**
   * The revision of the draft this one replaces, 0 when it was never written, or `null` to replace whatever the draft holds;
   * a save whose revision is no longer the draft's is refused with `Conflict`, and the draft and its files stay.
   */
  public readonly revision: number | null;
  /**
   * Which write this is, for a window that may lose the answer and ask later whether it was applied, or `null`.
   */
  public readonly write: DraftWriteId | null;
  /**
   * Initializes the parameters.
   * @param chatId Nonblank chat id.
   * @param text The text.
   * @param attachments The files; none by default.
   * @param revision Non-negative safe integer revision, or `null`, the default.
   * @param write Which write this is, or `null`, the default.
   * @throws ArgumentException when the id is blank, there are more than 10 files or the revision is not a non-negative safe integer.
   */
  public constructor(chatId: string, text: string, attachments?: readonly AttachmentInput[], revision?: number | null, write?: DraftWriteId | null);
  /**
   * Decodes the parameters.
   * @param value Object with chatId, text, attachments and an optional nullable revision and write.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The parameters.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): DraftSaveParams;
  /**
   * Encodes the parameters.
   * @returns The chatId, text, attachments, revision and write wire fields.
   */
  public toJson(): JsonObject;
}

/** The paths a chat's reply links to, to learn which are folders, and whether the person clicked the link. */
export declare class LinkedFolderListParams {
  /** The chat's id. */
  public readonly chatId: string;
  /** Paths a reply links to, as the window resolved them. */
  public readonly paths: readonly string[];
  /** Whether the person clicked the link; otherwise only paths in the chat's own folder are looked at, without following symbolic links. */
  public readonly clicked: boolean;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the id or a path is blank.
   */
  public constructor(chatId: string, paths: readonly string[], clicked: boolean);

  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): LinkedFolderListParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/**
 * Result of `ReportCommandMove`: the commands of the report's reply that moved to the background, the ones that had already ended, the
 * ones another move had already taken, and the ones the provider couldn't move, each named by its step's first line.
 */
export declare class CommandMoveResult {
  /** The commands that moved to the background. */
  public readonly moved: readonly string[];
  /** The commands that had already ended when the move reached them. */
  public readonly ended: readonly string[];
  /** The commands the provider couldn't move, each followed by its reason. */
  public readonly failed: readonly string[];
  /** The commands another move, such as the person's, had already taken, which this move left to it. */
  public readonly skipped: readonly string[];
  /** The moved commands whose note naming the mover TeamRun couldn't save; each is also in `moved`. */
  public readonly unrecorded: readonly string[];
  /** Whether the move stopped before it reached every command, since the caller lost the right to move them. */
  public readonly interrupted: boolean;

  /**
   * Initializes the result.
   * @param moved The commands that moved.
   * @param ended The commands that had already ended.
   * @param failed The commands that couldn't move, with their reasons.
   * @param skipped The commands another move had already taken.
   * @param unrecorded The moved commands whose note couldn't be saved.
   * @param interrupted Whether the move stopped before it reached every command.
   * @throws ArgumentException when an entry is blank.
   */
  public constructor(moved: readonly string[], ended: readonly string[], failed: readonly string[], skipped: readonly string[],
    unrecorded: readonly string[], interrupted: boolean);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry `moved`, `ended`, `failed`, `skipped`, `unrecorded` and `interrupted`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): CommandMoveResult;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `moved`, `ended`, `failed`, `skipped`, `unrecorded` and `interrupted`.
   */
  public toJson(): JsonObject;
}

/**
 * Names one image file a reply wrote in its chat's project, to read back.
 */
export declare class LinkedPaths {
  /**
   * Paths a reply links to, as the window resolved them: the paths to look at, or the ones that are folders.
   */
  public readonly paths: readonly string[];
  /**
   * Initializes the paths.
   * @param paths Nonblank paths; the list may be empty.
   * @throws ArgumentException when a path is blank.
   */
  public constructor(paths: readonly string[]);

  /**
   * Decodes the paths.
   * @param value Object with paths.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The paths.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): LinkedPaths;
  /**
   * Encodes the paths.
   * @returns The paths wire field.
   */
  public toJson(): JsonObject;
}

/** A file a chat's message links to, to read the head of for its card. */
export declare class LinkedFileReadParams {
  /** The chat's id. */
  public readonly chatId: string;
  /** The file's absolute path, as the window resolved it from the link. */
  public readonly path: string;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the id or the path is blank.
   */
  public constructor(chatId: string, path: string);

  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): LinkedFileReadParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** The head of a file a chat's message links to, as its card shows it. */
export declare class LinkedFile {
  /** The file's name. */
  public readonly name: string;
  /**
   * The folder the file is in: the name of the chat's folder it lies in, then the folders under it, joined with `/`, such as `app/documents`;
   * empty for a file at the top of a drive.
   */
  public readonly folder: string;
  /** The file's first lines, or null for a file whose head is empty, only white space or not text. */
  public readonly lines: string | null;
  /** When the file last changed, as an ISO 8601 time. */
  public readonly changedAt: string;
  /** The file's absolute path, in the chat's main folder or, for a relative link the main folder doesn't have, in the extra folder that has it. */
  public readonly path: string;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the name, the time, the path or given lines are blank.
   */
  public constructor(name: string, folder: string, lines: string | null, changedAt: string, path: string);

  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): LinkedFile;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

export declare class WrittenImageReadParams {
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * The id of the reply that wrote the file.
   */
  public readonly messageId: string;
  /**
   * The file's path, as WrittenImageReader finds it in the reply.
   */
  public readonly path: string;
  /**
   * Initializes the parameters.
   * @param chatId Nonblank chat id.
   * @param messageId Nonblank message id.
   * @param path Nonblank file path.
   * @throws ArgumentException when an id or the path is blank.
   */
  public constructor(chatId: string, messageId: string, path: string);
  /**
   * Decodes the parameters.
   * @param value Object with conversationId, messageId and path.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The parameters.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): WrittenImageReadParams;
  /**
   * Encodes the parameters.
   * @returns The conversationId, messageId and path wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * Names one attachment of a chat to read back.
 */
export declare class AttachmentReadParams {
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * The saved attachment's path, as its MessageAttachment holds it.
   */
  public readonly path: string;
  /**
   * Initializes the parameters.
   * @param chatId Nonblank chat id.
   * @param path Nonblank attachment path.
   * @throws ArgumentException when the id or the path is blank.
   */
  public constructor(chatId: string, path: string);
  /**
   * Decodes the parameters.
   * @param value Object with conversationId and path.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The parameters.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): AttachmentReadParams;
  /**
   * Encodes the parameters.
   * @returns The conversationId and path wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * Discards a chat's unsent draft: at a revision, so a draft saved again since a send stays and the discard is refused with `Conflict`, or
 * whatever it holds. A discard raises the revision too, so a late copy of an earlier write is refused.
 */
export declare class DraftDiscardParams {
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * The revision to discard, 0 when the draft was never written, or `null` for whatever the draft holds.
   */
  public readonly revision: number | null;
  /**
   * Which write this is, for a window that may lose the answer and ask later whether it was applied, or `null`.
   */
  public readonly write: DraftWriteId | null;
  /**
   * Initializes the parameters.
   * @param chatId Nonblank chat id.
   * @param revision Non-negative safe integer revision, or `null`, the default.
   * @param write Which write this is, or `null`, the default.
   * @throws ArgumentException when the id is blank or the revision is not a non-negative safe integer.
   */
  public constructor(chatId: string, revision?: number | null, write?: DraftWriteId | null);
  /**
   * Decodes the parameters.
   * @param value Object with chatId, a nullable revision and an optional nullable write.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The parameters.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): DraftDiscardParams;
  /**
   * Encodes the parameters.
   * @returns The chatId, revision and write wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * Reads a chat's unsent draft for one window. A window that got no answer to its last write names it, and the read settles it: either
 * the write is the window's last applied one, or it raises the draft's revision, so the write is refused if it arrives later.
 */
export declare class DraftReadParams {
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * Desktop's key of the asking window, whose last applied write the answer carries.
   */
  public readonly windowKey: string;
  /**
   * The id of the window's write that got no answer, or `null` when it has none.
   */
  public readonly unansweredId: string | null;
  /**
   * Initializes the parameters.
   * @param chatId Nonblank chat id.
   * @param windowKey Nonblank window key.
   * @param unansweredId Nonblank write id, or `null`, the default.
   * @throws ArgumentException when one is blank.
   */
  public constructor(chatId: string, windowKey: string, unansweredId?: string | null);
  /**
   * Decodes the parameters.
   * @param value Object with chatId, windowKey and a nullable unansweredId.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The parameters.
   * @throws JsonException for missing, blank or incorrectly typed fields.
   */
  public static fromJson(value: unknown, path?: string): DraftReadParams;
  /**
   * Encodes the parameters.
   * @returns The chatId, windowKey and unansweredId wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * Where a chat's history was left, as the window part stores it: the message the view was at, by id and sequence,
 * and how far the view's top was from that message's top. A chat left at its end has none.
 */
export declare class ChatPosition {
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * The id of the message the view was at.
   */
  public readonly messageId: string;
  /**
   * That message's sequence in the chat, from 0.
   */
  public readonly sequence: number;
  /**
   * The distance, in pixels, from the message's top to the view's top.
   */
  public readonly distance: number;
  /**
   * Initializes the position.
   * @param chatId Nonblank chat id.
   * @param messageId Nonblank message id.
   * @param sequence The message's sequence, a whole number from 0.
   * @param distance A finite distance in pixels.
   * @throws ArgumentException when an id is blank.
   * @throws ArgumentOutOfRangeException when the sequence isn't a whole number from 0 or the distance isn't finite.
   */
  public constructor(chatId: string, messageId: string, sequence: number, distance: number);
  /**
   * Decodes the position.
   * @param value Object with conversationId, messageId, sequence and distance.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The position.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): ChatPosition;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with conversationId, messageId, sequence and distance.
   */
  public toJson(): JsonObject;
}

/**
 * Who made a page or one of its versions: a teammate by id and name, or, with no id, the chat's own teammate or the person.
 * @remarks
 * Instances are immutable.
 */
export declare class PageAuthor {
  /**
   * The teammate's id, or null for the chat's own teammate or the person.
   */
  public readonly teammateId: string | null;
  /**
   * The name shown for the author.
   */
  public readonly name: string;
  /**
   * Initializes the author.
   * @param teammateId Nonblank teammate id, or null.
   * @param name Nonblank name.
   * @throws ArgumentException when the id or the name is blank.
   */
  public constructor(teammateId: string | null, name: string);

  /**
   * Decodes the author.
   * @param value Object with teammateId and name.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The author.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): PageAuthor;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with teammateId and name.
   */
  public toJson(): JsonObject;
}

/**
 * An HTML page a teammate showed in a chat: its id, title, current version, who made it and who made the current version,
 * the file it was shown from and the current version's size.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class Page {
  /**
   * The page's id.
   */
  public readonly id: string;
  /**
   * The chat the page belongs to.
   */
  public readonly chatId: string;
  /**
   * The page's title.
   */
  public readonly title: string;
  /**
   * The current version, from 1.
   */
  public readonly version: number;
  /**
   * Who made the page's first version.
   */
  public readonly madeBy: PageAuthor;
  /**
   * Who made the current version.
   */
  public readonly editedBy: PageAuthor;
  /**
   * The file in the chat's folder the page was last shown from.
   */
  public readonly path: string;
  /**
   * The current version's size in bytes, as UTF-8.
   */
  public readonly bytes: number;
  /**
   * When the page was made, as an ISO-8601 string.
   */
  public readonly createdAt: string;
  /**
   * When the current version was made, as an ISO-8601 string.
   */
  public readonly updatedAt: string;
  /**
   * Whether the record is an HTML page or a canvas; a stored record without it is a page.
   */
  public readonly kind: PageKind;
  /**
   * Initializes the page.
   * @throws ArgumentException when an id, the title, the path or a time is blank.
   * @throws ArgumentOutOfRangeException when the version isn't a whole number from 1, the size isn't a whole number from 0, or the kind isn't a
   * PageKind.
   */
  public constructor(id: string, chatId: string, title: string, version: number, madeBy: PageAuthor, editedBy: PageAuthor, path: string, bytes: number,
    createdAt: string, updatedAt: string, kind?: PageKind);

  /**
   * Decodes the page.
   * @param value Object with id, chatId, title, version, madeBy, editedBy, path, bytes, createdAt and updatedAt, and an optional kind that defaults to page.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The page.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): Page;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with every field, its authors as objects.
   */
  public toJson(): JsonObject;
}

/**
 * One kept version of a page: its number, who made it and when.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class PageVersion {
  /**
   * The version's number, from 1.
   */
  public readonly version: number;
  /**
   * Who made the version.
   */
  public readonly editedBy: PageAuthor;
  /**
   * When the version was made, as an ISO-8601 string.
   */
  public readonly createdAt: string;
  /**
   * Initializes the version.
   * @throws ArgumentOutOfRangeException when the number isn't a whole number from 1.
   * @throws ArgumentException when the time is blank.
   */
  public constructor(version: number, editedBy: PageAuthor, createdAt: string);

  /**
   * Decodes the version.
   * @param value Object with version, editedBy and createdAt.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The version.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): PageVersion;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with version, editedBy as an object, and createdAt.
   */
  public toJson(): JsonObject;
}

/**
 * What the window needs to show a page: the page, its kept versions newest first, the version to show, the address that loads it
 * from the runtime's page server, and the path of the page's saved copy.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class PageView {
  /**
   * The page.
   */
  public readonly page: Page;
  /**
   * The page's kept versions, newest first.
   */
  public readonly versions: readonly PageVersion[];
  /**
   * The version the address loads, one of the kept versions.
   */
  public readonly version: number;
  /**
   * The kept version the address loads, which `version` names.
   */
  public readonly shown: PageVersion;
  /**
   * The page server's address for this page and version, with the page's key.
   */
  public readonly address: string;
  /**
   * The path of the page's saved copy of its current version.
   */
  public readonly file: string;
  /**
   * Initializes the view.
   * @throws ArgumentOutOfRangeException when the version isn't one of the kept versions.
   * @throws ArgumentException when the address or the file is blank.
   */
  public constructor(page: Page, versions: readonly PageVersion[], version: number, address: string, file: string);

  /**
   * Decodes the view.
   * @param value Object with page, versions, version, address and file.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The view.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): PageView;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with every field, the page and versions as objects.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of a page method: the page's id and a version, or null for the current one.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class PageRequest {
  /**
   * The page's id.
   */
  public readonly pageId: string;
  /**
   * The version asked for, or null for the current one.
   */
  public readonly version: number | null;
  /**
   * Initializes the request.
   * @throws ArgumentException when the id is blank.
   * @throws ArgumentOutOfRangeException when the version isn't null or a whole number from 1.
   */
  public constructor(pageId: string, version?: number | null);

  /**
   * Decodes the request.
   * @param value Object with pageId and version.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The request.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): PageRequest;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with pageId and version.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of the edited page list method: the teammate whose pages and canvases to list.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class PageEditedListRequest {
  /**
   * The teammate's id.
   */
  public readonly teammateId: string;
  /**
   * Initializes the request.
   * @throws ArgumentException when the id is blank.
   */
  public constructor(teammateId: string);

  /**
   * Decodes the request.
   * @param value Object with teammateId.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The request.
   * @throws JsonException for a missing or incorrectly typed field.
   * @throws ArgumentException for a blank id.
   */
  public static fromJson(value: unknown, path?: string): PageEditedListRequest;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with teammateId.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of the page list method: the chat whose pages to list.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class PageListRequest {
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * Initializes the request.
   * @throws ArgumentException when the id is blank.
   */
  public constructor(chatId: string);

  /**
   * Decodes the request.
   * @param value Object with chatId.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The request.
   * @throws JsonException for a missing or incorrectly typed field.
   * @throws ArgumentException for a blank id.
   */
  public static fromJson(value: unknown, path?: string): PageListRequest;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with chatId.
   */
  public toJson(): JsonObject;
}

/**
 * Where one artboard stands on a canvas's stage, in the stage's CSS pixels: the box of its title and its frame, so the window can fit
 * the artboard to its view.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class CanvasFrame {
  /**
   * The artboard's id, as the canvas's manifest lists it.
   */
  public readonly artboardId: string;
  /**
   * The artboard's title.
   */
  public readonly title: string;
  /**
   * The id of the artboard's figure on the stage: the stage's address with it as its fragment scrolls the artboard into view.
   */
  public readonly anchor: string;
  /**
   * The box's left edge on the stage.
   */
  public readonly x: number;
  /**
   * The box's top edge on the stage.
   */
  public readonly y: number;
  /**
   * The box's width.
   */
  public readonly width: number;
  /**
   * The box's height, its title's included.
   */
  public readonly height: number;
  /**
   * Initializes the frame.
   * @throws ArgumentException when the artboard id, the title or the anchor is blank.
   * @throws ArgumentOutOfRangeException when a place isn't finite, or the width or the height isn't positive.
   */
  public constructor(artboardId: string, title: string, anchor: string, x: number, y: number, width: number, height: number);

  /**
   * Decodes the frame.
   * @param value Object with artboardId, title, anchor, x, y, width and height.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The frame.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): CanvasFrame;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with every field.
   */
  public toJson(): JsonObject;
}

/**
 * What the window needs to show a canvas: the canvas, its kept versions newest first, the version to show, the address that loads
 * its stage from the runtime's page server, and the stage's size and artboards' frames.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class CanvasView {
  /**
   * The canvas, a `Page` of the `Canvas` kind.
   */
  public readonly page: Page;
  /**
   * The canvas's kept versions, newest first.
   */
  public readonly versions: readonly PageVersion[];
  /**
   * The version the address loads, one of the kept versions.
   */
  public readonly version: number;
  /**
   * The page server's address for this canvas's stage at this version, with the canvas's key.
   */
  public readonly address: string;
  /**
   * The stage's width, in its CSS pixels.
   */
  public readonly width: number;
  /**
   * The stage's height, in its CSS pixels.
   */
  public readonly height: number;
  /**
   * The frames of the artboards the stage shows, in the order it shows them; empty for a stage with none.
   */
  public readonly frames: readonly CanvasFrame[];
  /**
   * Initializes the view.
   * @throws ArgumentException when the page isn't a canvas or the address is blank.
   * @throws ArgumentOutOfRangeException when the version isn't one of the kept versions, or the width or the height isn't positive.
   */
  public constructor(page: Page, versions: readonly PageVersion[], version: number, address: string, width: number, height: number,
    frames: readonly CanvasFrame[]);

  /**
   * Decodes the view.
   * @param value Object with page, versions, version, address, width, height and frames.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The view.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): CanvasView;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with every field, the page, versions and frames as objects.
   */
  public toJson(): JsonObject;
}

/**
 * The methods Pages' runtime serves its window, each taking a `PageRequest` but `PageList`, which takes a `PageListRequest`, and
 * `PageEditedList`, which takes a `PageEditedListRequest`; values
 * match the member names, and the qualified name starts lowercase, as `teamrun.pageOpen`.
 */
export declare enum PageMethodName {
  /**
   * Answers the `PageView` of the version asked for, or the current one, after giving the page's views the origins they may load.
   */
  PageOpen = "PageOpen",
  /**
   * Answers the HTML of the version asked for, or the current one, as a string.
   */
  PageRead = "PageRead",
  /**
   * Makes the version asked for the page's next version, by the person, and answers the page.
   */
  PageRestore = "PageRestore",
  /**
   * Answers the chat's pages, the most recently changed first, as an array of `Page`.
   */
  PageList = "PageList",
  /**
   * Answers, across chats, the pages and canvases whose latest version the teammate wrote, the most recently changed first, at most 20, as an
   * array of `Page`; a canvas's artboards are left out, as its own.
   */
  PageEditedList = "PageEditedList",
  /**
   * Answers the `CanvasView` of the canvas version asked for, or the current one, after giving the canvas's views the origins they may load.
   */
  CanvasOpen = "CanvasOpen"
}

/**
 * The events Pages' runtime sends its window, each with the page; values match the member names, and the qualified name starts
 * lowercase, as `teamrun.pageShown`.
 */
export declare enum PageEventName {
  /**
   * A teammate showed the page, new or again.
   */
  PageShown = "PageShown",
  /**
   * The page has a new version from an edit or a restore.
   */
  PageUpdated = "PageUpdated",
  /**
   * An open view of the page didn't answer its ping in time.
   */
  PageStopped = "PageStopped",
  /**
   * The page stopped before, and none of its open views is missing its ping any more.
   */
  PageAnswered = "PageAnswered"
}

/**
 * What a page record holds: an HTML page, or a canvas of artboards.
 */
export declare enum PageKind {
  /**
   * An HTML page.
   */
  Page = "Page",
  /**
   * A canvas: its versions hold a manifest of artboards, notes, marks and guides, and each artboard is a page of its own.
   */
  Canvas = "Canvas"
}

/**
 * What a note on a canvas is.
 */
export declare enum CanvasNoteKind {
  /**
   * A section title.
   */
  Title = "Title",
  /**
   * A sticky note.
   */
  Sticky = "Sticky",
  /**
   * A link, with its address.
   */
  Link = "Link"
}

/**
 * What a mark drawn on a canvas is.
 */
export declare enum CanvasMarkKind {
  /**
   * Text at a point.
   */
  Text = "Text",
  /**
   * A rectangle from two corners.
   */
  Rectangle = "Rectangle",
  /**
   * An oval inside two corners.
   */
  Oval = "Oval",
  /**
   * A closed shape through its points.
   */
  Polygon = "Polygon",
  /**
   * A line between two points.
   */
  Line = "Line",
  /**
   * A line with an arrowhead at its end.
   */
  Arrow = "Arrow",
  /**
   * A freehand stroke.
   */
  Pencil = "Pencil",
  /**
   * A freehand highlighter stroke.
   */
  Marker = "Marker",
  /**
   * An image placed between two corners.
   */
  Image = "Image"
}

/**
 * The direction of a guide on a canvas.
 */
export declare enum CanvasAxis {
  /**
   * A guide across the canvas at a y.
   */
  Horizontal = "Horizontal",
  /**
   * A guide down the canvas at an x.
   */
  Vertical = "Vertical"
}

/**
 * A page of a canvas: a named sheet its artboards, notes, marks and guides sit on.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class CanvasPage {
  /**
   * The canvas page's id, unique in the canvas.
   */
  public readonly id: string;
  /**
   * The canvas page's name.
   */
  public readonly name: string;
  /**
   * Initializes the canvas page.
   * @throws ArgumentException when the id or the name is blank.
   * @throws ArgumentOutOfRangeException when the id or the name is over 120 characters.
   */
  public constructor(id: string, name: string);

  /**
   * Decodes the canvas page.
   * @param value Object with id and name.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The canvas page.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): CanvasPage;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with id and name.
   */
  public toJson(): JsonObject;
}

/**
 * An artboard on a canvas: a version of a page, placed at a position and size on one of the canvas's pages.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class CanvasArtboard {
  /**
   * The artboard's id, unique in the canvas.
   */
  public readonly id: string;
  /**
   * The page the artboard shows.
   */
  public readonly pageId: string;
  /**
   * The version of that page the artboard shows, from 1.
   */
  public readonly pageVersion: number;
  /**
   * The id of the canvas page the artboard is on.
   */
  public readonly canvasPage: string;
  /**
   * The artboard's left edge, in canvas pixels.
   */
  public readonly x: number;
  /**
   * The artboard's top edge, in canvas pixels.
   */
  public readonly y: number;
  /**
   * The artboard's width, in canvas pixels.
   */
  public readonly width: number;
  /**
   * The artboard's height, in canvas pixels.
   */
  public readonly height: number;
  /**
   * The artboard's title.
   */
  public readonly title: string;
  /**
   * Whether the artboard is locked against moves.
   */
  public readonly locked: boolean;
  /**
   * Whether the artboard is hidden.
   */
  public readonly hidden: boolean;
  /**
   * The group the artboard is in, or null.
   */
  public readonly group: string | null;
  /**
   * Initializes the artboard.
   * @throws ArgumentException when an id, the canvas page, the title or a group is blank.
   * @throws ArgumentOutOfRangeException when the page version isn't a whole number from 1, a position isn't finite, a size isn't above 0, or the id,
   * the canvas page, the title or the group is over 120 characters.
   */
  public constructor(id: string, pageId: string, pageVersion: number, canvasPage: string, x: number, y: number, width: number, height: number, title: string,
    locked: boolean, hidden: boolean, group: string | null);

  /**
   * Decodes the artboard.
   * @param value Object with id, pageId, pageVersion, canvasPage, x, y, width, height, title, locked, hidden and group.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The artboard.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): CanvasArtboard;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with every field.
   */
  public toJson(): JsonObject;
}

/**
 * A note on a canvas: a title, a sticky note or a link, with who wrote it and when.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class CanvasNote {
  /**
   * The note's id, unique in the canvas.
   */
  public readonly id: string;
  /**
   * The id of the canvas page the note is on.
   */
  public readonly canvasPage: string;
  /**
   * The note's left edge, in canvas pixels.
   */
  public readonly x: number;
  /**
   * The note's top edge, in canvas pixels.
   */
  public readonly y: number;
  /**
   * The note's width, in canvas pixels.
   */
  public readonly width: number;
  /**
   * What the note is.
   */
  public readonly kind: CanvasNoteKind;
  /**
   * The note's text.
   */
  public readonly text: string;
  /**
   * A link's address, or null for a note that isn't a link.
   */
  public readonly href: string | null;
  /**
   * Who wrote the note.
   */
  public readonly author: PageAuthor;
  /**
   * When the note was written, as an ISO-8601 string.
   */
  public readonly at: string;
  /**
   * Initializes the note.
   * @throws ArgumentException when the id, the canvas page, the text or the time is blank, or a link has no address.
   * @throws ArgumentOutOfRangeException when a position isn't finite, the width isn't above 0, the kind isn't a CanvasNoteKind, or the id is over
   * 120 characters.
   */
  public constructor(id: string, canvasPage: string, x: number, y: number, width: number, kind: CanvasNoteKind, text: string, href: string | null,
    author: PageAuthor, at: string);

  /**
   * Decodes the note.
   * @param value Object with id, canvasPage, x, y, width, kind, text, href, author and at.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The note.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): CanvasNote;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with every field, its author as an object.
   */
  public toJson(): JsonObject;
}

/**
 * A mark drawn on a canvas: a shape, a line, a stroke, text or an image, with its style and who drew it.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class CanvasMark {
  /**
   * The mark's id, unique in the canvas.
   */
  public readonly id: string;
  /**
   * The id of the canvas page the mark is on.
   */
  public readonly canvasPage: string;
  /**
   * What the mark is.
   */
  public readonly kind: CanvasMarkKind;
  /**
   * The mark's points, as x and y pairs in canvas pixels.
   */
  public readonly geometry: readonly number[];
  /**
   * The stroke colour, as a CSS colour.
   */
  public readonly colour: string;
  /**
   * The stroke width, in canvas pixels.
   */
  public readonly weight: number;
  /**
   * The fill colour, as a CSS colour, or null for none.
   */
  public readonly fill: string | null;
  /**
   * A text mark's text, or null for a mark that isn't text.
   */
  public readonly text: string | null;
  /**
   * The group the mark is in, or null.
   */
  public readonly group: string | null;
  /**
   * Whether the mark is locked against moves.
   */
  public readonly locked: boolean;
  /**
   * Whether the mark is hidden.
   */
  public readonly hidden: boolean;
  /**
   * Who drew the mark.
   */
  public readonly author: PageAuthor;
  /**
   * Initializes the mark.
   * @throws ArgumentException when the id, the canvas page, the colour, a fill, a text or a group is blank, or a text mark has no text.
   * @throws ArgumentOutOfRangeException when the kind isn't a CanvasMarkKind, the points aren't finite x and y pairs, at least one, the weight isn't
   * above 0, or the id is over 120 characters.
   */
  public constructor(id: string, canvasPage: string, kind: CanvasMarkKind, geometry: readonly number[], colour: string, weight: number, fill: string | null,
    text: string | null, group: string | null, locked: boolean, hidden: boolean, author: PageAuthor);

  /**
   * Decodes the mark.
   * @param value Object with id, canvasPage, kind, geometry, colour, weight, fill, text, group, locked, hidden and author.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The mark.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): CanvasMark;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with every field, its author as an object.
   */
  public toJson(): JsonObject;
}

/**
 * A guide on a canvas page: a line across or down it, for lining things up.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class CanvasGuide {
  /**
   * The id of the canvas page the guide is on.
   */
  public readonly canvasPage: string;
  /**
   * The guide's direction.
   */
  public readonly axis: CanvasAxis;
  /**
   * Where the guide is: a y for a horizontal guide, an x for a vertical one, in canvas pixels.
   */
  public readonly at: number;
  /**
   * Initializes the guide.
   * @throws ArgumentException when the canvas page is blank.
   * @throws ArgumentOutOfRangeException when the axis isn't a CanvasAxis or the position isn't finite.
   */
  public constructor(canvasPage: string, axis: CanvasAxis, at: number);

  /**
   * Decodes the guide.
   * @param value Object with canvasPage, axis and at.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The guide.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): CanvasGuide;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with canvasPage, axis and at.
   */
  public toJson(): JsonObject;
}

/**
 * What one version of a canvas holds: its pages, and the artboards, notes, marks and guides on them.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape, kept as the canvas version's content.
 */
export declare class CanvasManifest {
  /**
   * The canvas's pages, in order; at least one.
   */
  public readonly pages: readonly CanvasPage[];
  /**
   * The artboards, back to front.
   */
  public readonly artboards: readonly CanvasArtboard[];
  /**
   * The notes.
   */
  public readonly notes: readonly CanvasNote[];
  /**
   * The marks, back to front.
   */
  public readonly marks: readonly CanvasMark[];
  /**
   * The guides.
   */
  public readonly guides: readonly CanvasGuide[];
  /**
   * Initializes the manifest.
   * @throws ArgumentException when there are no pages, two pages, artboards, notes or marks share an id, or an item is on a page the canvas doesn't have.
   */
  public constructor(pages: readonly CanvasPage[], artboards: readonly CanvasArtboard[], notes: readonly CanvasNote[], marks: readonly CanvasMark[],
    guides: readonly CanvasGuide[]);

  /**
   * Decodes the manifest.
   * @param value Object with pages, artboards, notes, marks and guides, each an array.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The manifest.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): CanvasManifest;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with each array, its items as objects.
   */
  public toJson(): JsonObject;
}

/**
 * The output of a Run on a reply's shell block, kept with the block so an earlier Run shows it after a reload.
 * It is the person's own: TeamRun never adds it to what a teammate reads.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class RunOutput {
  /**
   * The id of the chat the message is in.
   */
  public readonly chatId: string;
  /**
   * The id of the message whose block ran.
   */
  public readonly messageId: string;
  /**
   * The part of the message the block is in, such as its body.
   */
  public readonly site: string;
  /**
   * The block's index in its part of the message.
   */
  public readonly block: number;
  /**
   * The output, as Terminal's `TerminalRunOutput.toJson` renders it; TeamRun stores it without reading it.
   */
  public readonly output: JsonObject;
  /**
   * Initializes the output.
   * @param chatId The chat's id.
   * @param messageId The message's id.
   * @param site The block's part of the message.
   * @param block The block's index, a whole number from 0.
   * @param output The output's JSON object, copied.
   * @throws ArgumentException when an id or the site is blank.
   * @throws ArgumentOutOfRangeException when the block isn't a whole number from 0.
   */
  public constructor(chatId: string, messageId: string, site: string, block: number, output: JsonObject);
  /**
   * Decodes the output.
   * @param value Object with chatId, messageId, site, block and output.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The output.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): RunOutput;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with chatId, messageId, site, block and output.
   */
  public toJson(): JsonObject;
}

/**
 * Stores some chats' reading positions and clears others', in one request; a chat that no longer exists is
 * skipped.
 */
export declare class ReadingPositionSaveParams {
  /**
   * The positions to store, each replacing the chat's earlier one.
   */
  public readonly positions: readonly ChatPosition[];
  /**
   * The ids of the chats whose position to clear, so they open at their end.
   */
  public readonly cleared: readonly string[];
  /**
   * The positions whose message is gone, each cleared only while the chat's stored position still names its
   * message, so a newer position another window stored stays.
   */
  public readonly dropped: readonly ChatPosition[];
  /**
   * Initializes the parameters.
   * @param positions The positions to store.
   * @param cleared The chats to clear; none by default.
   * @param dropped The positions to clear while still stored; none by default.
   * @throws ArgumentException when a cleared id is blank or a chat is named more than once.
   */
  public constructor(positions: readonly ChatPosition[], cleared?: readonly string[], dropped?: readonly ChatPosition[]);
  /**
   * Decodes the parameters.
   * @param value Object with positions, cleared and dropped.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The parameters.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): ReadingPositionSaveParams;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with positions, cleared and dropped.
   */
  public toJson(): JsonObject;
}

/**
 * The teammate who answers in a chat when a message addresses no one, or, as an earlier version stored it, the settings of the default
 * teammate with the provider it ran on.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire and storage shape.
 */
export declare class ChatResponder {
  /**
   * The chosen teammate's id, or `null` when the default teammate is chosen.
   */
  public readonly teammateId: string | null;
  /**
   * The default teammate's provider, model and effort, or `null` when a teammate is chosen.
   */
  public readonly requested: RequestedSettings | null;
  /**
   * The default teammate's provider, or `null` for the provider's default provider or when a teammate is chosen.
   */
  public readonly providerId: string | null;

  /**
   * Initializes the responder.
   * @param teammateId The chosen teammate's id, or `null` for the default teammate.
   * @param requested The default teammate's settings, or `null` (the default) for a teammate.
   * @param providerId The default teammate's provider, or `null` (the default).
   * @throws ArgumentException when both or neither of the teammate and the settings are given, when a provider is
   * given with a teammate, or when a given id is blank.
   */
  public constructor(teammateId: string | null, requested?: RequestedSettings | null, providerId?: string | null);

  /**
   * Reads a responder from untrusted JSON.
   * @param value The untrusted value, expected to carry `teammateId`, `requested` and `providerId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The responder.
   * @throws JsonException when a field is invalid, or the fields don't make a teammate or a default teammate.
   */
  public static fromJson(value: unknown, path?: string): ChatResponder;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `teammateId`, `requested` and `providerId`.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of `ProjectsLayoutSave`: the Projects view's layout, a JSON object the window defines and TeamRun
 * keeps as it is.
 */
export declare class ProjectsLayoutSaveParams {
  /**
   * The layout.
   */
  public readonly layout: JsonObject;

  /**
   * Whether the layout is saved only when none is kept yet, as when a window moves a layout an earlier version
   * stored; the answer is then the layout that is kept.
   */
  public readonly onlyIfNone: boolean;

  /**
   * Initializes the parameters.
   */
  public constructor(layout: JsonObject, onlyIfNone?: boolean);

  /**
   * Reads the parameters from untrusted JSON; a missing `onlyIfNone` is `false`.
   * @throws JsonException when `layout` is missing or not an object, or `onlyIfNone` is not a boolean.
   */
  public static fromJson(value: unknown, path?: string): ProjectsLayoutSaveParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of `ChatResponderSet`: a chat and the responder its composer chose to answer a teammate's
 * message that addresses no one.
 */
export declare class ChatResponderParams {
  /**
   * The chat id.
   */
  public readonly chatId: string;
  /**
   * The chosen responder, or `null` to clear the choice.
   */
  public readonly responder: ChatResponder | null;
  /**
   * Whether the person chose it, by picking a kind, provider, model, effort or responder, rather than the composer
   * keeping the settings a chat carries over; a person's choice marks the chat edited. Requests without it read as
   * `false`.
   */
  public readonly chosen: boolean;
  /**
   * Whether to set the responder only when the chat holds none, as the composer's starting choice does, so it never
   * replaces a responder a mention or another window set; a chat that holds one is returned unchanged. Requests without it
   * read as `false`.
   */
  public readonly start: boolean;

  /**
   * Initializes the parameters.
   * @param chatId The chat id.
   * @param responder The chosen responder, or `null` to clear the choice.
   * @param chosen Whether the person chose it; `false` by default.
   * @param start Whether to set it only when the chat holds no responder; `false` by default.
   * @throws ArgumentException when the chat id is blank.
   */
  public constructor(chatId: string, responder: ChatResponder | null, chosen?: boolean, start?: boolean);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `responder` and the optional `chosen` and `start`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): ChatResponderParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `responder`, `chosen` and `start`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatRename`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatRenameParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The new title; must not be blank.
   */
  public readonly title: string;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param title The new title; must not be blank.
   * @throws ArgumentException when `chatId`, `title` are blank.
   */
  public constructor(chatId: string, title: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `title`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatRenameParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `title`.
   */
  public toJson(): JsonObject;
}

/**
 * What still goes on in a chat, the result of `ChatWorkRead`.
 */
export declare class ChatWork {
  /** The names of those whose replies are open, each once, without `askers`. */
  public readonly repliers: readonly string[];
  /** The names of those whose replies wait for the person's answer, each once. */
  public readonly askers: readonly string[];
  /** How many background tasks and helpers run. */
  public readonly taskCount: number;
  /** When the next reminder is due, or `null` without one. */
  public readonly reminderAt: string | null;

  /**
   * Initializes the work.
   * @throws ArgumentOutOfRangeException when `taskCount` is negative.
   */
  public constructor(repliers: readonly string[], askers: readonly string[], taskCount: number, reminderAt: string | null);

  /** Whether nothing goes on. */
  public get isEmpty(): boolean;

  /**
   * Reads the work from a parsed JSON value.
   * @throws JsonException when the value does not match.
   */
  public static fromJson(value: unknown, path?: string): ChatWork;

  /** Renders the wire shape. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatArchive`.
 */
export declare class ChatArchiveParams {
  /** The `Chat` id. */
  public readonly chatId: string;
  /** Whether the chat is archived also while something still goes on in it. */
  public readonly anyway: boolean;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param anyway Whether the chat is archived also while something still goes on in it; `false` by default.
   * @throws ArgumentException when `chatId` is blank.
   */
  public constructor(chatId: string, anyway?: boolean);

  /**
   * Reads the parameters from a parsed JSON value; `anyway` may be missing.
   * @throws JsonException when the value does not match.
   */
  public static fromJson(value: unknown, path?: string): ChatArchiveParams;

  /** Renders the wire shape. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatListArchived`: the place to go on from.
 */
export declare class ChatListArchivedParams {
  /** The last part's `next`, or `null` for the first part. */
  public readonly after: ChatListMark | null;

  /**
   * Initializes the parameters.
   * @param after The place to go on from; `null` by default.
   */
  public constructor(after?: ChatListMark | null);

  /**
   * Reads the parameters from a parsed JSON value.
   * @throws JsonException when the value does not match.
   */
  public static fromJson(value: unknown, path?: string): ChatListArchivedParams;

  /** Renders the wire shape. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatList` and `ChatListEmpty`: one project's chats, or the chats without a project.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatListParams {
  /**
   * The `Project` id, or `null` for the chats without a project.
   */
  public readonly projectId: string | null;

  /**
   * Initializes the parameters.
   * @param projectId The `Project` id, or `null` for the chats without a project.
   * @throws ArgumentException when `projectId` is blank.
   */
  public constructor(projectId: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `projectId`, a string or `null`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatListParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `projectId`.
   */
  public toJson(): JsonObject;
}

/**
 * A place in a project's chat list, newest change first: the last chat a part gave. The next part starts after it.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatListMark {
  /**
   * When the chat was last changed, as an ISO 8601 text.
   */
  public readonly updatedAt: string;

  /**
   * The `Chat` id, which orders chats changed at the same moment.
   */
  public readonly id: string;

  /**
   * Initializes the place.
   * @param updatedAt When the chat was last changed.
   * @param id The `Chat` id.
   * @throws ArgumentException when `updatedAt` or `id` is blank.
   */
  public constructor(updatedAt: string, id: string);

  /**
   * Reads the place from untrusted JSON.
   * @param value The untrusted value, expected to carry `updatedAt` and `id`, both strings.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The place.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatListMark;

  /**
   * Reads the place from a reader.
   * @param reader The reader of the place's object.
   * @returns The place.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromReader(reader: JsonReader): ChatListMark;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `updatedAt` and `id`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatListPart`: whose chats, and where the part starts.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatListPartParams {
  /**
   * The `Project` id, or `null` for the chats without a project.
   */
  public readonly projectId: string | null;

  /**
   * The place the part starts after, or `null` for the first part.
   */
  public readonly after: ChatListMark | null;

  /**
   * Initializes the parameters.
   * @param projectId The `Project` id, or `null` for the chats without a project.
   * @param after The `next` of the part before, or `null` for the first part, the default.
   * @throws ArgumentException when `projectId` is blank.
   */
  public constructor(projectId: string | null, after?: ChatListMark | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `projectId`, a string or `null`, and `after`, a place or `null`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatListPartParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `projectId` and `after`.
   */
  public toJson(): JsonObject;
}

/**
 * One part of a project's chat list, the chats changed last first.
 * @remarks
 * A chat that changes while the parts are read moves to the list's front, so it can come in no later part; its event tells the reader.
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatListPart {
  /**
   * The part's chats, the one changed last first.
   */
  public readonly chats: readonly Chat[];

  /**
   * The place the next part starts after, or `null` when this is the last one.
   */
  public readonly next: ChatListMark | null;

  /**
   * Initializes the part.
   * @param chats The part's chats, the one changed last first.
   * @param next The place the next part starts after, or `null` when this is the last one.
   */
  public constructor(chats: readonly Chat[], next: ChatListMark | null);

  /**
   * Reads the part from untrusted JSON.
   * @param value The untrusted value, expected to carry `chats`, an array of `Chat`, and `next`, a place or `null`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The part.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatListPart;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chats` and `next`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatMove`: the chat and the project it moves to.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatMoveParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The id of the project the chat moves to; must not be blank.
   */
  public readonly projectId: string;
  /**
   * How many files the caller counted in the chat's own folder, so the move is refused when the folder holds another number by
   * the time it runs; `null` when the caller didn't count.
   */
  public readonly expectedFiles: number | null;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param projectId The id of the project the chat moves to.
   * @param expectedFiles How many files the caller counted in the chat's own folder; `null`, the default, when it didn't count.
   * @throws ArgumentException when `chatId`, `projectId` are blank.
   * @throws ArgumentOutOfRangeException when `expectedFiles` is negative.
   */
  public constructor(chatId: string, projectId: string, expectedFiles?: number | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `projectId`, and optionally `expectedFiles`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or blank, or `expectedFiles` isn't an integer or `null`, naming its path.
   */
  public static fromJson(value: unknown, path?: string): ChatMoveParams;

  /**
   * Renders the wire shape.
   * @returns An object with `chatId`, `projectId`, and `expectedFiles` when it isn't `null`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatFolderAttach`: the chat and the existing folder it works in from then on. `ChatFolderDetach` takes them with the
 * attached folder it detaches.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatFolderAttachParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The folder's absolute path; must not be blank.
   */
  public readonly folder: string;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param folder The folder's absolute path.
   * @throws ArgumentException when `chatId`, `folder` are blank.
   */
  public constructor(chatId: string, folder: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `folder`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or blank, naming its path.
   */
  public static fromJson(value: unknown, path?: string): ChatFolderAttachParams;

  /**
   * Renders the wire shape.
   * @returns An object with `chatId`, `folder`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatPlace`: the chat and the unit or teammate to place it under, or `null` to take it back to Chats.
 */
export declare class ChatPlaceParams {
  /** The chat's id. */
  public readonly chatId: string;
  /** The place, or `null` for none. */
  public readonly place: ChatPlace | null;

  /**
   * Initializes the parameters.
   * @param chatId The chat's id.
   * @param place The place, or `null` for none.
   * @throws ArgumentException when the chat id is blank.
   */
  public constructor(chatId: string, place: ChatPlace | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId` and the nullable `place`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): ChatPlaceParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId` and the nullable `place`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatSessionReset`: the chat, the teammate whose session to reset, `null` for the chat's default teammate, and the token of
 * the teammate's turn that resets, `null` for the person.
 */
export declare class ChatSessionResetParams {
  /** The chat's id. */
  public readonly chatId: string;
  /** The id of the teammate whose session to reset, or `null` for the chat's default teammate. */
  public readonly teammateId: string | null;
  /** The token of the turn of the teammate that resets, or `null` for the person. */
  public readonly senderToken: string | null;
  /**
   * The native session the reset is meant for, or `null` for whatever session the teammate is in; Core refuses a reset whose session the teammate
   * has since left, so an old failed reply's button can't end a newer session.
   */
  public readonly nativeSessionId: string | null;

  /**
   * Initializes the parameters.
   * @param chatId The chat's id.
   * @param teammateId The teammate's id, or `null` for the chat's default teammate.
   * @param senderToken The resetting turn's token; `null` for the person by default.
   * @param nativeSessionId The session the reset is meant for; `null` for the current one by default.
   * @throws ArgumentException when the chat id, a given teammate id, a given token or a given session id is blank.
   */
  public constructor(chatId: string, teammateId: string | null, senderToken?: string | null, nativeSessionId?: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, the nullable `teammateId`, and an optional `senderToken` and `nativeSessionId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): ChatSessionResetParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, the nullable `teammateId`, and `senderToken` and `nativeSessionId` when there are ones.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `MessageCommandMove`: the running reply, and the sequence of the command detail to move to the background.
 */
export declare class CommandMoveParams {
  /** The reply's message id. */
  public readonly messageId: string;
  /** The sequence of the reply's command detail. */
  public readonly sequence: number;

  /**
   * Initializes the parameters.
   * @param messageId The reply's message id.
   * @param sequence The command detail's sequence.
   * @throws ArgumentException when the message id is blank.
   * @throws ArgumentOutOfRangeException when the sequence is negative or not an integer.
   */
  public constructor(messageId: string, sequence: number);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `messageId` and `sequence`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): CommandMoveParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `messageId` and `sequence`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ReportCommandMove`: the token of the managing teammate's turn, its direct report, and the chat of the report's running reply.
 */
export declare class ReportCommandMoveParams {
  /** The token of the turn of the teammate that moves the commands. */
  public readonly senderToken: string;
  /** The id of the teammate's direct report. */
  public readonly reportId: string;
  /** The id of the chat the report's reply runs in. */
  public readonly chatId: string;

  /**
   * Initializes the parameters.
   * @param senderToken The moving turn's token.
   * @param reportId The direct report's id.
   * @param chatId The chat's id.
   * @throws ArgumentException when any of them is blank.
   */
  public constructor(senderToken: string, reportId: string, chatId: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `senderToken`, `reportId` and `chatId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): ReportCommandMoveParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `senderToken`, `reportId` and `chatId`.
   */
  public toJson(): JsonObject;
}

/**
 * Payload of `DetailAppended` and `DetailUpdated`: the message the detail belongs to and the
 * detail itself.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
/**
 * Parameters of `ChatSearch`: the text to find and how many hits at most.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatSearchParams {
  /**
   * The text to find; must not be blank.
   */
  public readonly query: string;
  /**
   * How many hits at most, 1 to 100.
   */
  public readonly limit: number;

  /**
   * Initializes the parameters.
   * @param query The text to find; must not be blank.
   * @param limit How many hits at most; an integer from 1 to 100.
   * @throws ArgumentException when the query is blank or the limit is outside 1–100.
   */
  public constructor(query: string, limit: number);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `query` and the integer `limit`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatSearchParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `query` and `limit`.
   */
  public toJson(): JsonObject;
}

/**
 * One hit of `ChatSearch`: the chat, and the message that matched when the title did not.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatSearchHit {
  /**
   * The chat id.
   */
  public readonly chatId: string;
  /**
   * The chat's project id, or `null` for a chat without a project.
   */
  public readonly projectId: string | null;
  /**
   * The chat's title.
   */
  public readonly title: string;
  /**
   * The matching message's id, or `null` when the title matched.
   */
  public readonly messageId: string | null;
  /**
   * The title, or the part of the message text around the match.
   */
  public readonly snippet: string;
  /**
   * The matching message's sequence, or `null` when the title matched.
   */
  public readonly sequence: number | null;
  /**
   * The chat's `updatedAt`.
   */
  public readonly updatedAt: string;

  /**
   * Initializes the hit.
   * @param chatId The chat id; must not be blank.
   * @param projectId The project id, or `null` for a chat without a project; must not be blank.
   * @param title The chat's title.
   * @param messageId The matching message's id, or `null`.
   * @param snippet The text shown for the hit.
   * @param updatedAt The chat's `updatedAt`; must not be blank.
   * @throws ArgumentException when an id or the timestamp is blank.
   */
  public constructor(chatId: string, projectId: string | null, title: string, messageId: string | null, snippet: string, updatedAt: string,
    sequence?: number | null);

  /**
   * Reads the hit from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `projectId`, `title`, the nullable
   * `messageId`, `snippet`, and `updatedAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The hit.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatSearchHit;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `projectId`, `title`, `messageId`, `snippet`, `updatedAt`.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `ChatSearch`: the hits, the latest chat first.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatSearchResult {
  /**
   * The hits, one per chat.
   */
  public readonly hits: readonly ChatSearchHit[];

  /**
   * Initializes the result.
   * @param hits The hits.
   */
  public constructor(hits: readonly ChatSearchHit[]);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry the `hits` array.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatSearchResult;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `hits`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatFind`: the text a chat's title holds, or blank for the latest chats, and how many chats at most.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatFindParams {
  /**
   * The text as typed, or empty for the latest chats.
   */
  public readonly query: string;
  /**
   * How many chats at most, 1 to 100.
   */
  public readonly limit: number;

  /**
   * Initializes the parameters.
   * @param query The text as typed. Whitespace alone asks for the latest chats.
   * @param limit How many chats at most; an integer from 1 to 100.
   * @throws ArgumentException when the limit is outside 1–100.
   */
  public constructor(query: string, limit: number);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry the string `query` and the integer `limit`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatFindParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `query` and `limit`.
   */
  public toJson(): JsonObject;
}

/**
 * A chat `ChatFind` found: its id, project, title, the names of its teammates in the order they joined, and when it
 * was last updated.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatFindHit {
  /** The chat's id. */
  public readonly chatId: string;
  /** The chat's project, or `null` for a chat outside projects. */
  public readonly projectId: string | null;
  /** The chat's title, which may be empty. */
  public readonly title: string;
  /** The names of the chat's teammates, in the order they joined. */
  public readonly teammateNames: readonly string[];
  /** When the chat was last updated, as an ISO 8601 timestamp. */
  public readonly updatedAt: string;

  /**
   * Initializes the hit.
   * @throws ArgumentException when the chat id, a non-null project id, a teammate's name or the timestamp is blank.
   */
  public constructor(chatId: string, projectId: string | null, title: string, teammateNames: readonly string[], updatedAt: string);

  /**
   * Reads the hit from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `projectId`, `title`, `teammateNames` and `updatedAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The hit.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatFindHit;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with each field.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `ChatFind`: the chats found, the latest updated first, and how many there are in all.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatFindResult {
  /** The chats found, as many as the limit. */
  public readonly hits: readonly ChatFindHit[];
  /** How many chats match in all, which may be more than `hits` holds. */
  public readonly total: number;

  /**
   * Initializes the result.
   * @throws ArgumentOutOfRangeException when the total isn't an integer or is fewer than the hits.
   */
  public constructor(hits: readonly ChatFindHit[], total: number);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry the `hits` array and the integer `total`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatFindResult;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `hits` and `total`.
   */
  public toJson(): JsonObject;
}

/**
 * A message `MessageSearch` found: its chat, the chat's project and title, the message's id and sequence, who
 * wrote it, a snippet of its text around the match, and when it was written.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageSearchHit {
  /** The message's chat. */
  public readonly chatId: string;
  /** The chat's project, or `null` for a chat outside projects. */
  public readonly projectId: string | null;
  /** The chat's title, which may be empty. */
  public readonly chatTitle: string;
  /** The message's id. */
  public readonly messageId: string;
  /** The message's sequence in its chat. */
  public readonly sequence: number;
  /** Who wrote the message: the person or a sender in their place, a provider, or TeamRun. */
  public readonly author: MessageAuthor;
  /** The name a `User` message was sent as, such as "TeamRun" or a teammate's, or `null` for the person's own. */
  public readonly senderName: string | null;
  /** The name of the teammate whose reply this is, or `null` for a message no teammate wrote. */
  public readonly teammateName: string | null;
  /** The provider a `Provider` message came from, or `null` when it names none. */
  public readonly providerId: string | null;
  /** The kind of provider a `Provider` message came from, as observed or else as requested, or `null` for any other message. */
  public readonly providerKind: string | null;
  /** The message's text around the match, on one line, with "…" where it was cut. */
  public readonly snippet: string;
  /** When the message was written, as an ISO 8601 timestamp. */
  public readonly createdAt: string;

  /**
   * Initializes the hit.
   * @throws ArgumentException when the chat id, a non-null project id, the message id, a non-null sender name, teammate
   * name, provider id or provider kind, or the timestamp is blank.
   * @throws ArgumentOutOfRangeException when the sequence isn't a non-negative integer.
   */
  public constructor(chatId: string, projectId: string | null, chatTitle: string, messageId: string, sequence: number, author: MessageAuthor,
    senderName: string | null, teammateName: string | null, providerId: string | null, providerKind: string | null, snippet: string, createdAt: string);

  /**
   * Reads the hit from untrusted JSON.
   * @param value The untrusted value, expected to carry each field.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The hit.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): MessageSearchHit;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with each field.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `MessageSearch`: the messages found, the newest first, and how many there are in all.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageSearchResult {
  /** The messages found, as many as the limit. */
  public readonly hits: readonly MessageSearchHit[];
  /** How many messages match in all, which may be more than `hits` holds; the cap when `capped`. */
  public readonly total: number;
  /** Whether more messages match than Core counts, so `total` is a floor. */
  public readonly capped: boolean;

  /**
   * Initializes the result.
   * @throws ArgumentOutOfRangeException when the total isn't an integer or is fewer than the hits.
   */
  public constructor(hits: readonly MessageSearchHit[], total: number, capped: boolean);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry the `hits` array, the integer `total` and the boolean `capped`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): MessageSearchResult;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `hits` and `total`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatRewind`: the message to remove together with everything after it, and whether to restore
 * the project's files to the snapshot taken before the removed reply started.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatRewindParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The id of the first message to remove; it and every later message go.
   */
  public readonly messageId: string;
  /**
   * Whether to restore the project's files to the snapshot taken before the removed reply started.
   */
  public readonly restoreFiles: boolean;
  /**
   * For `ChatRewindScope`, the texts that say nothing worth reading, so a wake's reply with one of them or no text isn't shown and isn't
   * counted, unless it asked a question or for a permission; `null` when every reply is shown. `ChatRewind` doesn't read it.
   */
  public readonly emptyTexts: readonly string[] | null;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param messageId The id of the first message to remove.
   * @param restoreFiles Whether to restore the project's files.
   * @param emptyTexts The texts with which a wake's reply isn't shown; `null`, the default, when every reply is shown.
   * @throws ArgumentException when `chatId`, `messageId` are blank.
   */
  public constructor(chatId: string, messageId: string, restoreFiles: boolean, emptyTexts?: readonly string[] | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `messageId`, `restoreFiles` and, optionally, `emptyTexts`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatRewindParams;

  /**
   * Renders the parameters.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `ChatRewind`: the chat as it stands, the ids of the messages removed, how many files
 * the restore changed (`null` when no files were restored), and, when a restore was asked for and changed nothing, why.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatRewindResult {
  /**
   * The chat after the cut, with `sessionReset` set.
   */
  public readonly chat: Chat;
  /**
   * The ids of the messages removed, in sequence order.
   */
  public readonly removedMessageIds: readonly string[];
  /**
   * How many files the restore changed, or `null` when no files were restored.
   */
  public readonly restoredFiles: number | null;
  /**
   * `true` when the provider's own session continues from the cut (forked through the last kept
   * reply); `false` when the next reply starts a fresh session told the transcript.
   */
  public readonly sessionKept: boolean;
  /**
   * Why the asked-for restore changed no files, in plain words, as for a reply without a checkpoint or a folder another program
   * changed since; `null` when it finished or none was asked for.
   */
  public readonly restoreRefusal: string | null;
  /**
   * The person's message to offer back in the message box instead of the chosen one: the message that a reply answers, when the chosen one
   * was sent into that reply; `null` when the chosen message itself comes back.
   */
  public readonly draft: Message | null;

  /**
   * Initializes the result.
   * @param chat The chat after the cut.
   * @param removedMessageIds The ids of the messages removed.
   * @param restoredFiles How many files the restore changed, or `null`.
   * @param sessionKept Whether the provider's session continues; `false` by default.
   * @param restoreRefusal Why the asked-for restore changed no files, or `null`; `null` by default.
   * @param draft The person's message to offer back instead of the chosen one, or `null`; `null` by default.
   */
  public constructor(chat: Chat, removedMessageIds: readonly string[], restoredFiles: number | null, sessionKept?: boolean,
    restoreRefusal?: string | null, draft?: Message | null);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry `chat`, `removedMessageIds`, `restoredFiles`, and optionally
   * `sessionKept` (`false` when absent), `restoreRefusal` and `draft` (`null` when absent).
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatRewindResult;

  /**
   * Renders the result.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * What an item of a chat's scratch folder is.
 */
export declare enum ScratchItemKind {
  /**
   * A file.
   */
  File = "File",
  /**
   * A folder.
   */
  Folder = "Folder",
  /**
   * A link, on Windows a junction too, whatever it points to.
   */
  Link = "Link"
}

/**
 * What a link leads to.
 */
export declare enum LinkTargetKind {
  /**
   * A file.
   */
  File = "File",
  /**
   * A folder.
   */
  Folder = "Folder",
  /**
   * Nothing, since what it led to isn't there any more.
   */
  Gone = "Gone",
  /**
   * Not known: the path is on a network drive, which isn't asked, or it can't be read.
   */
  Unknown = "Unknown"
}

/**
 * Where a link leads, as Core read it.
 */
export declare class LinkTarget {
  /**
   * The absolute path the link names; another link there isn't followed in it.
   */
  public readonly path: string;
  /**
   * What is at the path.
   */
  public readonly kind: LinkTargetKind;

  /**
   * Initializes the target.
   * @param path The absolute path the link names.
   * @param kind What is at the path.
   * @throws ArgumentException when the path is empty.
   */
  public constructor(path: string, kind: LinkTargetKind);

  /**
   * Reads the target from untrusted JSON.
   * @param value The untrusted value, expected to carry `path`, `kind`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The target.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): LinkTarget;

  /**
   * Reads the target from a JSON reader.
   * @param reader The reader, at the target's object.
   * @returns The target.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromReader(reader: JsonReader): LinkTarget;

  /**
   * Renders the target as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * One file, folder or link at the top of a chat's scratch folder.
 */
export declare class ScratchItem {
  /**
   * The item's name in the folder.
   */
  public readonly name: string;
  /**
   * What the item is.
   */
  public readonly kind: ScratchItemKind;
  /**
   * The item's size in bytes; for a link the link's own, and `null` for a folder, which `ChatScratchMeasure` counts.
   */
  public readonly size: number | null;
  /**
   * When the item last changed, in ISO 8601.
   */
  public readonly changedAt: string;
  /**
   * Where a link leads, or `null` for a file, a folder and a link that can't be read.
   */
  public readonly target: LinkTarget | null;

  /**
   * Initializes the item.
   * @param name The item's name in the folder.
   * @param kind What the item is.
   * @param size The item's size in bytes; for a link the link's own, and `null` for a folder, which `ChatScratchMeasure` counts.
   * @param changedAt When the item last changed, in ISO 8601.
   * @param target Where a link leads, or `null` for a file, a folder and a link that can't be read; `null` by default.
   * @throws ArgumentException when the name is empty or the time is blank.
   */
  public constructor(name: string, kind: ScratchItemKind, size: number | null, changedAt: string, target?: LinkTarget | null);

  /**
   * Reads the item from untrusted JSON.
   * @param value The untrusted value, expected to carry `name`, `kind`, `size`, `changedAt`, `target`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The item.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ScratchItem;

  /**
   * Reads the item from a JSON reader.
   * @param reader The reader, at the item's object.
   * @returns The item.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromReader(reader: JsonReader): ScratchItem;

  /**
   * Renders the item as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * What came of deleting checkpoints that nothing TeamRun knows uses.
 */
export declare enum UnusedCheckpointsOutcome {
  /**
   * They are deleted, or were gone already.
   */
  Deleted = "Deleted",
  /**
   * They stay: a restore of the folder stopped partway and still needs them, or whether one did can't be read.
   */
  HeldUp = "HeldUp",
  /**
   * They stay: a project, a chat or an organization uses them by then, or that can't be told.
   */
  Kept = "Kept"
}

/**
 * How finishing a restore that stopped partway ended.
 */
export declare enum UnusedCheckpointsFinishOutcome {
  /**
   * All files are put back.
   */
  Finished = "Finished",
  /**
   * It couldn't be finished, so what it had started is undone.
   */
  Undone = "Undone",
  /**
   * No restore had stopped, or another operation ended it meanwhile.
   */
  NotStopped = "NotStopped",
  /**
   * Another program uses files it has to put back; the result names them.
   */
  Blocked = "Blocked",
  /**
   * The files are put back or as before, but the restore's own folder can't be removed; the result names it.
   */
  OwnFolderLeft = "OwnFolderLeft",
  /**
   * The folder isn't there.
   */
  FolderMissing = "FolderMissing",
  /**
   * Another folder has the folder's path.
   */
  OtherFolder = "OtherFolder",
  /**
   * The record of the restore, or of its folder, can't be read.
   */
  Unreadable = "Unreadable",
  /**
   * Nothing was tried: a project, a chat or an organization uses the checkpoints by then, or that can't be told.
   */
  Kept = "Kept"
}

/**
 * Where in TeamRun's data folder files that belong to no chat are.
 */
export declare enum UnusedFilesKind {
  /**
   * Files sent with messages, and those of drafts and waiting messages.
   */
  Attachments = "Attachments",
  /**
   * The folders chats without a project work in.
   */
  ChatFolders = "ChatFolders",
  /**
   * Scratch folders.
   */
  Scratch = "Scratch",
  /**
   * Pages teammates showed.
   */
  Pages = "Pages"
}

/**
 * Parameters of `UnusedFilesRead`.
 */
export declare class UnusedFilesParams {
  /**
   * Where in TeamRun's data folder the files are.
   */
  public readonly kind: UnusedFilesKind;

  /**
   * Initializes the parameters.
   * @param kind Where in TeamRun's data folder the files are.
   */
  public constructor(kind: UnusedFilesKind);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `kind`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): UnusedFilesParams;

  /**
   * Renders the parameters as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `UnusedFilesClean`.
 */
export declare class UnusedFilesCleanParams {
  /**
   * Where in TeamRun's data folder the files are.
   */
  public readonly kind: UnusedFilesKind;
  /**
   * The names of the items to move, as `UnusedFilesRead` gave them.
   */
  public readonly names: readonly string[];

  /**
   * Initializes the parameters.
   * @param kind Where in TeamRun's data folder the files are.
   * @param names The names of the items to move, as `UnusedFilesRead` gave them.
   * @throws ArgumentException when a name is empty.
   */
  public constructor(kind: UnusedFilesKind, names: readonly string[]);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `kind`, `names`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): UnusedFilesCleanParams;

  /**
   * Renders the parameters as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * A file or folder in TeamRun's data folder that belongs to no chat.
 */
export declare class UnusedItem {
  /**
   * The item's name in its kind's folder, with `/` between a folder and what is in it.
   */
  public readonly name: string;
  /**
   * What the item is.
   */
  public readonly kind: ScratchItemKind;
  /**
   * The item's size in bytes, with everything in it.
   */
  public readonly size: number;
  /**
   * How many files the item holds, 1 for a file.
   */
  public readonly files: number;
  /**
   * When a file of the item last changed, in ISO 8601.
   */
  public readonly changedAt: string;

  /**
   * Initializes the item.
   * @param name The item's name in its kind's folder, with `/` between a folder and what is in it.
   * @param kind What the item is.
   * @param size The item's size in bytes, with everything in it.
   * @param files How many files the item holds, 1 for a file.
   * @param changedAt When a file of the item last changed, in ISO 8601.
   * @throws ArgumentException when the name is empty or the time is blank.
   */
  public constructor(name: string, kind: ScratchItemKind, size: number, files: number, changedAt: string);

  /**
   * Reads the item from untrusted JSON.
   * @param value The untrusted value, expected to carry `name`, `kind`, `size`, `files`, `changedAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The item.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): UnusedItem;

  /**
   * Reads the item from a JSON reader.
   * @param reader The reader, at the item's object.
   * @returns The item.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromReader(reader: JsonReader): UnusedItem;

  /**
   * Renders the item as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `UnusedFilesRead`: the files of one kind that belong to no chat.
 */
export declare class UnusedFiles {
  /**
   * Where in TeamRun's data folder the files are.
   */
  public readonly kind: UnusedFilesKind;
  /**
   * The path of the kind's folder.
   */
  public readonly path: string;
  /**
   * The items; none when every file belongs to a chat.
   */
  public readonly items: readonly UnusedItem[];

  /**
   * Initializes the files.
   * @param kind Where in TeamRun's data folder the files are.
   * @param path The path of the kind's folder.
   * @param items The items; none when every file belongs to a chat.
   * @throws ArgumentException when the path is blank.
   */
  public constructor(kind: UnusedFilesKind, path: string, items: readonly UnusedItem[]);

  /**
   * Reads the files from untrusted JSON.
   * @param value The untrusted value, expected to carry `kind`, `path`, `items`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The files.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): UnusedFiles;

  /**
   * Renders the files as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Checkpoints that belong to no project, chat or folder TeamRun knows.
 */
export declare class UnusedCheckpoints {
  /**
   * What the checkpoints are kept under.
   */
  public readonly id: string;
  /**
   * The folder's path when its last checkpoint was made, or `null` when it isn't known.
   */
  public readonly path: string | null;
  /**
   * The space they take, in bytes.
   */
  public readonly size: number;
  /**
   * Whether a restore stopped partway in the folder and waits to be finished or given up.
   */
  public readonly isRestoreStopped: boolean;

  /**
   * Initializes the checkpoints.
   * @param id What the checkpoints are kept under.
   * @param path The folder's path when its last checkpoint was made, or `null` when it isn't known.
   * @param size The space they take, in bytes.
   * @param isRestoreStopped Whether a restore stopped partway in the folder; `false` by default.
   * @throws ArgumentException when the id is blank.
   */
  public constructor(id: string, path: string | null, size: number, isRestoreStopped?: boolean);

  /**
   * Reads the checkpoints from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`, `path`, `size`, `isRestoreStopped`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The checkpoints.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): UnusedCheckpoints;

  /**
   * Renders the checkpoints as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `UnusedCheckpointsDelete`.
 */
export declare class UnusedCheckpointsDeleteParams {
  /**
   * What the checkpoints are kept under, as `UnusedCheckpoints` gives it.
   */
  public readonly id: string;
  /**
   * Whether to delete them also while a restore that stopped partway can't be finished or undone. The wire form holds it only when it is `true`.
   */
  public readonly givesUpRestore: boolean;

  /**
   * Initializes the parameters.
   * @param id What the checkpoints are kept under.
   * @param givesUpRestore Whether to give up a stopped restore; `false` by default.
   * @throws ArgumentException when the id is blank.
   */
  public constructor(id: string, givesUpRestore?: boolean);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `id` and, to give up a stopped restore, `givesUpRestore`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when the field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): UnusedCheckpointsDeleteParams;

  /**
   * Renders the parameters as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `UnusedCheckpointsDelete`.
 */
export declare class UnusedCheckpointsDeleteResult {
  /**
   * What came of it.
   */
  public readonly outcome: UnusedCheckpointsOutcome;
  /**
   * The folders that giving up a stopped restore made for files it couldn't put in their place; nearly always none.
   */
  public readonly notPutBack: readonly FilesNotPutBack[];
  /**
   * The `.~…` folders that may still hold what a stopped restore had moved aside, as its record couldn't be read; nearly always none.
   */
  public readonly leftFolders: readonly string[];

  /**
   * Initializes the result.
   * @param outcome What came of it.
   * @param notPutBack The folders made for files that couldn't be put in their place; none by default.
   * @param leftFolders The folders that may still hold what the restore had moved aside; none by default.
   */
  public constructor(outcome: UnusedCheckpointsOutcome, notPutBack?: readonly FilesNotPutBack[], leftFolders?: readonly string[]);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry `outcome`, `notPutBack`, `leftFolders`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when the field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): UnusedCheckpointsDeleteResult;

  /**
   * Renders the result as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `UnusedCheckpointsFinish`.
 */
export declare class UnusedCheckpointsFinishParams {
  /**
   * What the checkpoints are kept under, as `UnusedCheckpoints` gives it.
   */
  public readonly id: string;

  /**
   * Initializes the parameters.
   * @param id What the checkpoints are kept under.
   * @throws ArgumentException when the id is blank.
   */
  public constructor(id: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `id`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when the field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): UnusedCheckpointsFinishParams;

  /**
   * Renders the parameters as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `UnusedCheckpointsFinish`.
 */
export declare class UnusedCheckpointsFinishResult {
  /**
   * How it ended.
   */
  public readonly outcome: UnusedCheckpointsFinishOutcome;
  /**
   * The files in the way when it is `Blocked`, or the restore's own folder when it is `OwnFolderLeft`, relative to the folder; otherwise none.
   */
  public readonly paths: readonly string[];
  /**
   * The folders the restore made for files it couldn't put in their place; nearly always none.
   */
  public readonly notPutBack: readonly FilesNotPutBack[];

  /**
   * Initializes the result.
   * @param outcome How it ended.
   * @param paths The files in the way, or the restore's own folder; none by default.
   * @param notPutBack The folders made for files that couldn't be put in their place; none by default.
   */
  public constructor(outcome: UnusedCheckpointsFinishOutcome, paths?: readonly string[], notPutBack?: readonly FilesNotPutBack[]);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry `outcome`, `paths`, `notPutBack`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): UnusedCheckpointsFinishResult;

  /**
   * Renders the result as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * A folder a restore made in a chat's folder for files it couldn't put back, since something else is in their place now. The person hasn't said Done yet.
 *
 * @remarks
 * Instances are immutable. `fromReader` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class NotPutBackNotice {
  /**
   * What the restored folder's checkpoints are kept under.
   */
  public readonly identity: string;

  /**
   * The full path of the restored folder; a chat that works in it shows the notice.
   */
  public readonly rootPath: string;

  /**
   * The full path of the folder made for the files.
   */
  public readonly path: string;

  /**
   * That folder's path relative to the restored one.
   */
  public readonly folder: string;

  /**
   * The files in it, relative to it; none when it couldn't be listed.
   */
  public readonly paths: readonly string[];

  /**
   * Tells this naming of the folder from another one of the same folder.
   */
  public readonly version: string;

  /**
   * Tells the folder from another one made at its path later; empty when it couldn't be read in time.
   */
  public readonly mark: string;

  /**
   * Initializes the notice.
   * @param identity What the restored folder's checkpoints are kept under.
   * @param rootPath The full path of the restored folder.
   * @param path The full path of the folder made for the files.
   * @param folder That folder's path relative to the restored one.
   * @param paths The files in it, relative to it.
   * @param version Tells this naming from another one.
   * @param mark Tells the folder from another one at its path, or an empty text.
   * @throws ArgumentException when `identity`, `rootPath`, `path`, `folder` or `version` is blank.
   */
  public constructor(identity: string, rootPath: string, path: string, folder: string, paths: readonly string[], version: string, mark: string);

  /**
   * Reads the notice from a JSON reader.
   * @param reader The reader, at the notice's object.
   * @returns The notice.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromReader(reader: JsonReader): NotPutBackNotice;

  /**
   * Renders the JSON object `fromReader` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * The result of `NotPutBackList`: the folders with files a restore couldn't put back.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class NotPutBackList {
  /**
   * The folders, the oldest first.
   */
  public readonly notices: readonly NotPutBackNotice[];

  /**
   * Initializes the value.
   * @param notices The folders, possibly none.
   */
  public constructor(notices: readonly NotPutBackNotice[]);

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): NotPutBackList;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of `NotPutBackDone`: the folder the person has seen.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class NotPutBackDoneParams {
  /**
   * What the restored folder's checkpoints are kept under.
   */
  public readonly identity: string;

  /**
   * The folder made for the files, relative to the restored one.
   */
  public readonly folder: string;

  /**
   * That folder's full path.
   */
  public readonly path: string;

  /**
   * The version of the notice the person saw.
   */
  public readonly version: string;

  /**
   * Its mark, or an empty text.
   */
  public readonly mark: string;

  /**
   * Initializes the value.
   * @param identity What the restored folder's checkpoints are kept under.
   * @param folder The folder made for the files, relative to the restored one.
   * @param path That folder's full path.
   * @param version The version of the notice the person saw.
   * @param mark Its mark, or an empty text.
   * @throws ArgumentException when a value other than `mark` is blank.
   */
  public constructor(identity: string, folder: string, path: string, version: string, mark: string);

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): NotPutBackDoneParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * A folder a restore made for files it couldn't put in their place, since another program changed what is there.
 */
export declare class FilesNotPutBack {
  /**
   * The folder's path, relative to the restored folder.
   */
  public readonly folder: string;
  /**
   * The files in it, relative to it; none when it can't be listed.
   */
  public readonly paths: readonly string[];

  /**
   * Initializes the folder.
   * @param folder The folder's path, relative to the restored folder.
   * @param paths The files in it, relative to it.
   * @throws ArgumentException when the folder is blank.
   */
  public constructor(folder: string, paths: readonly string[]);

  /**
   * Reads the folder from a JSON reader.
   * @param reader The reader, at the folder's object.
   * @returns The folder.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromReader(reader: JsonReader): FilesNotPutBack;

  /**
   * Renders the folder as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `ChatScratchRead`: a chat's scratch folder and what is at its top.
 */
export declare class ChatScratch {
  /**
   * The folder's path.
   */
  public readonly path: string;
  /**
   * Whether the folder is there; one no reply has used yet isn't.
   */
  public readonly exists: boolean;
  /**
   * The files, folders and links at the folder's top, in no set order.
   */
  public readonly items: readonly ScratchItem[];
  /**
   * The bytes the whole folder held when it was last counted, or `null` when it wasn't since the runtime started or its last cleaning.
   */
  public readonly size: number | null;

  /**
   * Initializes the folder.
   * @param path The folder's path.
   * @param exists Whether the folder is there; one no reply has used yet isn't.
   * @param items The files, folders and links at the folder's top, in no set order.
   * @param size The bytes the whole folder held when it was last counted, or `null` when it wasn't since the runtime started or its last cleaning.
   * @throws ArgumentException when the path is blank.
   */
  public constructor(path: string, exists: boolean, items: readonly ScratchItem[], size: number | null);

  /**
   * Reads the folder from untrusted JSON.
   * @param value The untrusted value, expected to carry `path`, `exists`, `items`, `size`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The folder.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatScratch;

  /**
   * Renders the folder as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * One entry of `ChatScratchList`'s result: a chat with a scratch folder that holds something.
 */
export declare class ChatScratchSize {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The bytes the folder held when it was last counted, or `null` when it isn't known, as in `ChatScratch`.
   */
  public readonly size: number | null;
  /**
   * When the chat was last used, as an ISO 8601 time: its last message, reply, command or sub-agent, or now while one runs.
   * A rename, a move and a session reset don't count; a chat nobody wrote in has the time it was created.
   */
  public readonly usedAt: string;

  /**
   * Initializes the entry.
   * @param chatId The `Chat` id.
   * @param size The bytes the folder held when it was last counted, or `null` when it isn't known, as in `ChatScratch`.
   * @param usedAt When the chat was last used, as an ISO 8601 time.
   * @throws ArgumentException when the id or the time is blank.
   */
  public constructor(chatId: string, size: number | null, usedAt: string);

  /**
   * Reads the entry from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `size`, `usedAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The entry.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatScratchSize;

  /**
   * Reads the size from a JSON reader.
   * @param reader Reader positioned at the object.
   * @returns The size.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromReader(reader: JsonReader): ChatScratchSize;

  /**
   * Renders the entry as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * The rules that clean chats' scratch folders, by hand or once a day.
 */
export declare class ScratchRules {
  /**
   * The rules until the person chooses: none cleans anything, and nothing runs by itself.
   */
  public static readonly usual: ScratchRules;
  /**
   * Whether the rules clean chats that haven't been used for `unusedDays`.
   */
  public readonly cleansUnused: boolean;
  /**
   * The days after which a chat counts as unused, at least 1.
   */
  public readonly unusedDays: number;
  /**
   * Whether the rules keep all scratch folders together under `totalGigabytes`, cleaning the chats used longest ago first.
   */
  public readonly limitsTotal: boolean;
  /**
   * The total size in gigabytes, at least 1.
   */
  public readonly totalGigabytes: number;
  /**
   * Whether the rules are followed once a day, not only by hand.
   */
  public readonly isAutomatic: boolean;

  /**
   * Initializes the rules.
   * @param cleansUnused Whether the rules clean chats that haven't been used for `unusedDays`.
   * @param unusedDays The days after which a chat counts as unused, at least 1.
   * @param limitsTotal Whether the rules keep all scratch folders together under `totalGigabytes`, cleaning the chats used longest ago first.
   * @param totalGigabytes The total size in gigabytes, at least 1.
   * @param isAutomatic Whether the rules are followed once a day, not only by hand.
   * @throws ArgumentOutOfRangeException when a number isn't a positive integer.
   */
  public constructor(cleansUnused: boolean, unusedDays: number, limitsTotal: boolean, totalGigabytes: number, isAutomatic: boolean);

  /**
   * Reads the rules from untrusted JSON.
   * @param value The untrusted value, expected to carry `cleansUnused`, `unusedDays`, `limitsTotal`, `totalGigabytes`, `isAutomatic`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The rules.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ScratchRules;

  /**
   * Renders the rules as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ScratchRulesRun`.
 */
export declare class ScratchRulesRunParams {
  /**
   * The chats to clean as the plan listed them. One used since its `usedAt`, or that the rules no longer choose, is left as it is.
   */
  public readonly chats: readonly ChatScratchSize[];

  /**
   * Initializes the parameters.
   * @param chats The chats to clean as the plan listed them.
   */
  public constructor(chats: readonly ChatScratchSize[]);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chats`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ScratchRulesRunParams;

  /**
   * Renders the parameters as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `ScratchRulesRun`.
 */
export declare class ScratchRulesResult {
  /**
   * The number of chats whose folder is now empty.
   */
  public readonly cleaned: number;
  /**
   * The number of chats left as they were, or cleaned only in part since the trash refused an item.
   */
  public readonly kept: number;
  /**
   * The bytes that moved to the trash.
   */
  public readonly size: number;

  /**
   * Initializes the result.
   * @param cleaned The number of chats whose folder is now empty.
   * @param kept The number of chats left as they were, or cleaned only in part since the trash refused an item.
   * @param size The bytes that moved to the trash.
   * @throws ArgumentOutOfRangeException when a number is negative.
   */
  public constructor(cleaned: number, kept: number, size: number);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry `cleaned`, `kept`, `size`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ScratchRulesResult;

  /**
   * Renders the result as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatScratchMeasure`.
 */
export declare class ChatScratchMeasureParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The name of the one item to count, or `null` for the whole folder.
   */
  public readonly name: string | null;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param name The name of the one item to count, or `null` for the whole folder.
   * @throws ArgumentException when the id is blank or the name is empty.
   */
  public constructor(chatId: string, name?: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `name`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatScratchMeasureParams;

  /**
   * Renders the parameters as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatScratchClean`.
 */
export declare class ChatScratchCleanParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The names of the items at the folder's top to move, never paths.
   */
  public readonly names: readonly string[];

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param names The names of the items at the folder's top to move, never paths.
   * @throws ArgumentException when the id is blank or a name is empty.
   */
  public constructor(chatId: string, names: readonly string[]);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `names`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatScratchCleanParams;

  /**
   * Renders the parameters as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `ChatScratchClean`. An item that was already gone is in neither list.
 */
export declare class ChatScratchCleanResult {
  /**
   * The names of the items the system's trash took.
   */
  public readonly moved: readonly string[];
  /**
   * The names of the items it didn't take, which stay where they were.
   */
  public readonly refused: readonly string[];

  /**
   * Initializes the result.
   * @param moved The names of the items the system's trash took.
   * @param refused The names of the items it didn't take, which stay where they were.
   */
  public constructor(moved: readonly string[], refused: readonly string[]);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry `moved`, `refused`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatScratchCleanResult;

  /**
   * Renders the result as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `ChatRewindScope`: how many of the replies a rewind removes the chat shows,
 * why one with Restore files would put back the whole folder, as it was before the first removed
 * reply, rather than only the files the removed replies changed, why it could put back no files at all, and whether the next reply still knows
 * what was said before.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatRewindScope {
  /**
   * Why the restore would cover the whole folder, in plain words, as for a removed reply that took no checkpoint or whose changed
   * files aren't all known; `null` when it would restore only the removed replies' files, none, or refuse.
   */
  public readonly wholeFolderReason: string | null;
  /**
   * How many replies the rewind removes, without those of wakes the chat doesn't show; `null` from a runtime part that doesn't count them.
   */
  public readonly replies: number | null;
  /**
   * Why a restore would put back no files, in plain words: no checkpoint was taken, the chat's folder changed or no reply is removed; `null` when it
   * would put files back, when the parameters ask for no restore, and from a runtime part that doesn't say.
   */
  public readonly noRestoreReason: string | null;
  /**
   * Whether every teammate whose reply goes still knows what was said before, since its session goes on: `false` when one starts fresh, `null`
   * when nothing was said before or a reset leaves nothing to tell, and from a runtime part that doesn't say.
   */
  public readonly keepsSession: boolean | null;
  /**
   * Which teammates will forget the chat with the rewind, as the dialog's warning starts; `null` when none does, and from a runtime part that
   * doesn't say.
   */
  public readonly lostSessionTitle: string | null;
  /**
   * Why they will, and what they are told of the chat; `null` with the title.
   */
  public readonly lostSessionReason: string | null;
  /**
   * Where the rewind goes back to, in plain words, when the chosen message was sent into a running reply: to the message that the reply answers,
   * or to the reply's start when no message asked for it; `null` when it goes back to the chosen message, and from a runtime part that doesn't say.
   */
  public readonly startReason: string | null;

  /**
   * Initializes the scope.
   * @param wholeFolderReason Why the restore would cover the whole folder, or `null`.
   * @param replies How many replies the rewind removes; `null`, the default, when it isn't known.
   * @param noRestoreReason Why the restore would put back no files; `null`, the default, when it would.
   * @param keepsSession Whether the next reply still knows what was said before; `null`, the default, when there is nothing to say about it.
   * @param lostSessionTitle Which teammates will forget the chat; `null` by default.
   * @param lostSessionReason Why they will; `null` by default.
   * @param startReason Where the rewind goes back to instead of the chosen message; `null` by default.
   */
  public constructor(wholeFolderReason: string | null, replies?: number | null, noRestoreReason?: string | null, keepsSession?: boolean | null,
    lostSessionTitle?: string | null, lostSessionReason?: string | null, startReason?: string | null);

  /**
   * Reads the scope from untrusted JSON.
   * @param value The untrusted value, expected to carry `wholeFolderReason` and, optionally, `replies`, `noRestoreReason`, `keepsSession`,
   * `lostSessionTitle`, `lostSessionReason` and `startReason`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The scope.
   * @throws JsonException when the field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatRewindScope;

  /**
   * Renders the scope.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ChatWrittenFolders`: the chat whose replies' folders to list, the one reply to read, or `null` for every
 * reply, and whether the window shows the chat.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatWrittenFoldersParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The one reply to read, or `null` for every reply of the chat.
   */
  public readonly messageId: string | null;
  /**
   * Whether the window shows the chat, so its folders are read ahead of those of chats that wait.
   */
  public readonly isShown: boolean;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param messageId The one reply to read, or `null` for every reply of the chat.
   * @param isShown Whether the window shows the chat; `false` by default.
   * @throws ArgumentException when `chatId` or a given `messageId` is blank.
   */
  public constructor(chatId: string, messageId: string | null, isShown?: boolean);

  /**
   * Reads the parameters from untrusted JSON; a value without `isShown` names a chat the window doesn't show.
   * @param value The untrusted value, expected to carry `chatId` and the nullable `messageId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatWrittenFoldersParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId` and `messageId`, and `isShown` when it is true.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `ChatWrittenFolders`: the folders of the files a chat's replies changed.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatWrittenFolders {
  /**
   * The folders, absolute, each once, in the order the replies last changed a file in them, the most recent last.
   */
  public readonly folders: readonly string[];

  /**
   * Initializes the result.
   * @param folders The folders, absolute, each once.
   */
  public constructor(folders: readonly string[]);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry `folders`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when the field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ChatWrittenFolders;

  /**
   * Renders the result.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Payload of `ChatRewound`: which chat was cut and from which sequence on.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ChatRewoundPayload {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The sequence of the first message removed; every message from it on is gone.
   */
  public readonly fromSequence: number;

  /**
   * Initializes the payload.
   * @param chatId The `Chat` id.
   * @param fromSequence The sequence of the first message removed; must not be negative.
   * @throws ArgumentException when `chatId` is blank.
   * @throws ArgumentOutOfRangeException when `fromSequence` is negative.
   */
  public constructor(chatId: string, fromSequence: number);

  /**
   * Reads the payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `fromSequence`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ChatRewoundPayload;

  /**
   * Renders the payload.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Payload of `MessagesMoved`: a chat's last messages, as they stand after the move.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessagesMovedPayload {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The sequence of the first message.
   */
  public readonly fromSequence: number;
  /**
   * Every message from the first changed place to the chat's end, in sequence order without a gap.
   */
  public readonly messages: readonly Message[];

  /**
   * Initializes the payload.
   * @param chatId The `Chat` id.
   * @param messages The messages, copied on construction; at least one, in sequence order without a gap.
   * @throws ArgumentException when `chatId` is blank, or `messages` is empty or has a gap.
   */
  public constructor(chatId: string, messages: readonly Message[]);

  /**
   * Reads the payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `messages`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): MessagesMovedPayload;

  /**
   * Renders the payload.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/** Which retry of a request a running reply's provider is on, and why the request failed. */
export declare class ReplyRetryingPayload {
  /** The reply's id. */
  public readonly messageId: string;
  /** Which retry this is, from 1. */
  public readonly attempt: number;
  /** How many retries the provider makes at most. */
  public readonly maximum: number;
  /** Why the request failed, such as `HTTP 429: rate limit` or `No connection`. */
  public readonly reason: string;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the id or the reason is blank.
   * @throws ArgumentOutOfRangeException when the attempt or the maximum isn't a positive integer.
   */
  public constructor(messageId: string, attempt: number, maximum: number, reason: string);

  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ReplyRetryingPayload;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/**
 * Payload of `SignInLink`: the provider signing in and the page its sign-in asks to open.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class SignInLinkPayload {
  /**
   * The `Provider` id.
   */
  public readonly providerId: string;
  /**
   * The page to open, as the provider gave it.
   */
  public readonly url: string;

  /**
   * Initializes the payload.
   * @param providerId The `Provider` id.
   * @param url The page to open.
   * @throws ArgumentException when `providerId` or `url` is blank.
   */
  public constructor(providerId: string, url: string);

  /**
   * Reads the payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `providerId`, `url`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): SignInLinkPayload;

  /**
   * Renders the payload.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Payload of `PanelRequested`: a teammate's tool asks one window to open or close a panel.
 *
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PanelRequestedPayload {
  /**
   * The request's id, which the window answers with `PanelAnswered`.
   */
  public readonly requestId: string;
  /**
   * The window that acts; every other window ignores the request.
   */
  public readonly windowId: string;
  /**
   * The panel to open or close.
   */
  public readonly panel: PanelName;
  /**
   * The `Chat` id of the chat to open or close, for `PanelName.Chat` only; null for every other panel.
   */
  public readonly chatId: string | null;
  /**
   * Whether the window opens the panel; false closes it.
   */
  public readonly open: boolean;

  /**
   * Initializes the payload.
   * @param requestId The request's id.
   * @param windowId The window that acts.
   * @param panel The panel.
   * @param chatId The chat's `Chat` id for `PanelName.Chat`, else null.
   * @param open Whether to open the panel.
   * @throws ArgumentException when `requestId` or `windowId` is blank, `chatId` is given and blank,
   * or `chatId` is null for `PanelName.Chat` or given for another panel.
   */
  public constructor(requestId: string, windowId: string, panel: PanelName, chatId: string | null, open: boolean);

  /**
   * Reads the payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `requestId`, `windowId`, `panel`, `chatId`, `open`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): PanelRequestedPayload;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `requestId`, `windowId`, `panel`, `chatId`, `open`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `WindowFocused`: the window and the chat its middle area shows.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class WindowFocusedParams {
  /**
   * The id the window's TeamRun part made for itself.
   */
  public readonly windowId: string;
  /**
   * The `Chat` id of the chat the window's middle area shows, or null when it shows none.
   */
  public readonly shownChatId: string | null;
  /**
   * Whether the person focused the window, so it becomes the one focused last; false for a report of the shown chat while the window is in the
   * background.
   */
  public readonly focused: boolean;

  /**
   * Initializes the parameters.
   * @param windowId The window's id.
   * @param shownChatId The shown chat's `Chat` id, or null.
   * @param focused Whether the person focused the window.
   * @throws ArgumentException when `windowId` is blank, or `shownChatId` is given and blank.
   */
  public constructor(windowId: string, shownChatId: string | null, focused: boolean);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `windowId`, `shownChatId`, `focused`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): WindowFocusedParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `windowId`, `shownChatId`, `focused`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of the methods that address one window, such as `WindowClosed`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class WindowIdParams {
  /**
   * The id the window's TeamRun part made for itself.
   */
  public readonly windowId: string;

  /**
   * Initializes the parameters.
   * @param windowId The window's id.
   * @throws ArgumentException when `windowId` is blank.
   */
  public constructor(windowId: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `windowId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): WindowIdParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `windowId`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `PanelAnswered`: the `PanelRequested` request the window acted on.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PanelAnsweredParams {
  /**
   * The request's id, from `PanelRequestedPayload.requestId`.
   */
  public readonly requestId: string;
  /**
   * The window that answers; an answer after the wait stops the focus order skipping it.
   */
  public readonly windowId: string;
  /**
   * What the window did.
   */
  public readonly outcome: PanelOutcome;

  /**
   * Initializes the parameters.
   * @param requestId The request's id.
   * @param windowId The answering window's id.
   * @param outcome What the window did.
   * @throws ArgumentException when `requestId` or `windowId` is blank, or `outcome` isn't a `PanelOutcome`.
   */
  public constructor(requestId: string, windowId: string, outcome: PanelOutcome);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `requestId`, `windowId`, `outcome`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): PanelAnsweredParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `requestId`, `windowId`, `outcome`.
   */
  public toJson(): JsonObject;
}

export declare class DetailEventPayload {
  /**
   * The `Message` id.
   */
  public readonly messageId: string;
  /**
   * The appended or updated detail.
   */
  public readonly detail: MessageDetail;

  /**
   * Initializes the payload.
   * @param messageId The `Message` id.
   * @param detail The appended or updated detail.
   * @throws ArgumentException when `messageId` is blank.
   */
  public constructor(messageId: string, detail: MessageDetail);

  /**
   * Reads the payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `messageId`, the `detail` object.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): DetailEventPayload;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `messageId`, the `detail` object.
   */
  public toJson(): JsonObject;
}

/**
 * The payload of `BackgroundTaskOutput`: output a running background task wrote, in the order it
 * came.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class BackgroundTaskOutputPayload {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The `BackgroundTask` id.
   */
  public readonly taskId: string;
  /**
   * The new output.
   */
  public readonly text: string;

  /**
   * Initializes the payload.
   * @param chatId The `Chat` id.
   * @param taskId The `BackgroundTask` id.
   * @param text The new output.
   * @throws ArgumentException when `chatId` or `taskId` is blank, or `text` is empty.
   */
  public constructor(chatId: string, taskId: string, text: string);

  /**
   * Reads the payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `taskId`, `text`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): BackgroundTaskOutputPayload;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `taskId`, `text`.
   */
  public toJson(): JsonObject;
}

/**
 * The payload of `MessageSending`: a teammate's send to another chat, from the chat it works in.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageSendingPayload {
  /**
   * The send's own id, which its `MessageSendAbandoned` names.
   */
  public readonly sendId: string;
  /**
   * The `Chat` id of the chat the sending teammate works in.
   */
  public readonly chatId: string;
  /**
   * The sending `Teammate`'s id.
   */
  public readonly teammateId: string;
  /**
   * The `Chat` id of the chat the message goes to.
   */
  public readonly toChatId: string;

  /**
   * Initializes the payload.
   * @param sendId The send's own id.
   * @param chatId The chat the sending teammate works in.
   * @param teammateId The sending teammate.
   * @param toChatId The chat the message goes to.
   * @throws ArgumentException when any of them is blank.
   */
  public constructor(sendId: string, chatId: string, teammateId: string, toChatId: string);

  /**
   * Reads the payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `sendId`, `chatId`, `teammateId`, `toChatId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when a field is missing or blank; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): MessageSendingPayload;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `sendId`, `chatId`, `teammateId`, `toChatId`.
   */
  public toJson(): JsonObject;
}

/**
 * The payload of `MessageSendAbandoned`: a send that ended without a message, by its id.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageSendAbandonedPayload {
  /**
   * The id its `MessageSending` gave the send.
   */
  public readonly sendId: string;

  /**
   * Initializes the payload.
   * @param sendId The send's id.
   * @throws ArgumentException when it is blank.
   */
  public constructor(sendId: string);

  /**
   * Reads the payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `sendId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when `sendId` is missing or blank; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): MessageSendAbandonedPayload;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `sendId`.
   */
  public toJson(): JsonObject;
}

/**
 * The payload of `BackgroundTasksCleared` and the result of `BackgroundTaskClearFinished`: the
 * finished background tasks a chat forgot, named by the chat and the end the clear went up to rather than
 * by their ids, so the payload stays small however many tasks a clear removes.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class BackgroundTasksClearedPayload {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The end the clear went up to, as an ISO 8601 time from the same clock as a task's `endedAt`: every
   * `BackgroundTask` of the chat that had ended by then is forgotten, and one that ends later is kept.
   */
  public readonly clearedAt: string;
  /**
   * How many `BackgroundTask`s were forgotten, possibly none.
   */
  public readonly count: number;

  /**
   * Initializes the payload.
   * @param chatId The `Chat` id.
   * @param clearedAt The end the clear went up to.
   * @param count How many `BackgroundTask`s were forgotten.
   * @throws ArgumentException when `chatId` or `clearedAt` is blank.
   * @throws ArgumentOutOfRangeException when `count` isn't a non-negative safe integer.
   */
  public constructor(chatId: string, clearedAt: string, count: number);

  /**
   * Reads the payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `clearedAt`, `count`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): BackgroundTasksClearedPayload;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `clearedAt`, `count`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ApprovalList`: a chat, the last approval id a reader got, after which it reads on, and an optional reply.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape. A payload of `ChatIdParams`, with no `afterId`, reads from the first.
 * Without a reply, the list holds the chat's pending requests and its questions; with one, every request of that reply, answered or not.
 */
export declare class ApprovalListParams {
  /** The `Chat` id. */
  public readonly chatId: string;

  /** The last approval id the reader got, or `null` to read from the first. */
  public readonly afterId: string | null;

  /** The reply whose every request the list holds, or `null` for the chat's pending requests and its questions. */
  public readonly messageId: string | null;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param afterId The last approval id the reader got; `null` by default.
   * @param messageId The reply whose every request the list holds; `null` by default.
   * @throws ArgumentException when `chatId`, or a given `afterId` or `messageId`, is blank.
   */
  public constructor(chatId: string, afterId?: string | null, messageId?: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, with `chatId` and an optional `afterId` and `messageId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or of the wrong type.
   * @throws ArgumentException when a value is blank.
   */
  public static fromJson(value: unknown, path?: string): ApprovalListParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `afterId` and `messageId`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `WaitingMessageList`: a chat, and the last waiting message id a reader got, after which it reads on.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape. A payload of `ChatIdParams`, with no `afterId`, reads from the first.
 */
export declare class WaitingListParams {
  /** The `Chat` id. */
  public readonly chatId: string;

  /** The last waiting message id the reader got, or `null` to read from the first. */
  public readonly afterId: string | null;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param afterId The last waiting message id the reader got; `null` by default.
   * @throws ArgumentException when `chatId`, or a given `afterId`, is blank.
   */
  public constructor(chatId: string, afterId?: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, with `chatId` and an optional `afterId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or of the wrong type.
   * @throws ArgumentException when a value is blank.
   */
  public static fromJson(value: unknown, path?: string): WaitingListParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId` and `afterId`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ApprovalContentRead`: which strings of an approval to read, and from where in the first.
 * @remarks
 * Instances are immutable.
 */
export declare class ApprovalContentReadParams {
  /** The approval's id. */
  public readonly approvalId: string;
  /** The strings' paths in the approval, as a `ContentClip` names each. */
  public readonly paths: readonly string[];
  /** The character to read the first string from, from 0; the others are read from their start. */
  public readonly offset: number;

  /**
   * Initializes the parameters.
   * @param approvalId The approval's id.
   * @param paths The strings' paths in the approval, at least one.
   * @param offset The character to read the first string from.
   * @throws ArgumentException when the id is blank, there is no path, or one isn't a content path.
   * @throws ArgumentOutOfRangeException when the offset isn't a whole number from 0.
   */
  public constructor(approvalId: string, paths: readonly string[], offset: number);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, with `approvalId`, `paths` and `offset`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or of another type.
   * @throws ArgumentException when there is no path or one isn't a content path.
   * @throws ArgumentOutOfRangeException when the offset is below 0.
   */
  public static fromJson(value: unknown, path?: string): ApprovalContentReadParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `approvalId`, `paths` and `offset`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ApprovalListPending`: the last approval id a reader got, after which it reads on.
 * @remarks
 * Instances are immutable; a null payload reads from the first.
 */
export declare class ApprovalPendingParams {
  /** The last approval id the reader got, or `null` to read from the first. */
  public readonly afterId: string | null;

  /**
   * Initializes the parameters.
   * @param afterId The last approval id the reader got, or `null`.
   * @throws ArgumentException when a given `afterId` is blank.
   */
  public constructor(afterId: string | null);

  /**
   * Reads the parameters from untrusted JSON; null reads as no `afterId`.
   * @param value The untrusted value, null or with `afterId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when `afterId` is missing or not a string or null.
   * @throws ArgumentException when `afterId` is blank.
   */
  public static fromJson(value: unknown, path?: string): ApprovalPendingParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `afterId`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `MessageDetailsPage`: where to read back in a message the runtime cut by its details.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageDetailsPageParams {
  /**
   * The `Message` id.
   */
  public readonly messageId: string;

  /**
   * The first detail sequence the reader holds, whose earlier details are read, or `null` to read from the last.
   */
  public readonly beforeSequence: number | null;

  /**
   * Whether the steps' long strings are shortened, each named in its detail's `clips`, so one page carries more steps; `false` by default.
   */
  public readonly shortensSteps: boolean;

  /**
   * Initializes the parameters.
   * @param messageId The `Message` id.
   * @param beforeSequence The first detail sequence the reader holds, or `null`.
   * @param shortensSteps Whether the steps' long strings are shortened.
   * @throws ArgumentException when `messageId` is blank.
   * @throws ArgumentOutOfRangeException when `beforeSequence` is not null and not a non-negative integer.
   */
  public constructor(messageId: string, beforeSequence: number | null, shortensSteps?: boolean);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `messageId`, `beforeSequence`, and `shortensSteps` when it's set.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or of the wrong type; the exception names the
   * field's path.
   * @throws ArgumentOutOfRangeException when `beforeSequence` is out of range.
   */
  public static fromJson(value: unknown, path?: string): MessageDetailsPageParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `messageId` and `beforeSequence`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `MessageDetailsAfter`: the details a reader doesn't hold yet, and the ones it holds that changed.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageDetailsAfterParams {
  /**
   * The `Message` id.
   */
  public readonly messageId: string;

  /**
   * The last detail sequence the reader holds; details after it are read.
   */
  public readonly afterSequence: number;

  /**
   * The sequences at or before `afterSequence` that changed since the reader read them, at most 1,000.
   */
  public readonly sequences: readonly number[];

  /**
   * Initializes the parameters.
   * @param messageId The `Message` id.
   * @param afterSequence The last detail sequence the reader holds.
   * @param sequences The held sequences that changed, at most 1,000.
   * @throws ArgumentException when `messageId` is blank.
   * @throws ArgumentOutOfRangeException when `afterSequence` or a sequence is not a non-negative
   * integer, or when there are more than 1,000 sequences.
   */
  public constructor(messageId: string, afterSequence: number, sequences: readonly number[]);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `messageId`, `afterSequence` and `sequences`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or of the wrong type; the exception names the
   * field's path.
   * @throws ArgumentOutOfRangeException when a value is out of range, as the constructor says.
   */
  public static fromJson(value: unknown, path?: string): MessageDetailsAfterParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `messageId`, `afterSequence` and `sequences`.
   */
  public toJson(): JsonObject;
}

/**
 * One value of an item cut to a preview so that no frame carries more than `Resources.contentClipLength` characters of it.
 * @remarks
 * Instances are immutable. The path is a JSON path from the item's root, each key quoted and each index in brackets, such as
 * `$."payload"."output"`; the full value is read in ranges with `MessageContentRead`.
 */
export declare class ContentClip {
  /**
   * The value's JSON path from the item's root, such as `$."payload"."output"`.
   */
  public readonly path: string;

  /**
   * The full value's length in UTF-16 code units.
   */
  public readonly length: number;

  /**
   * Initializes the clip.
   * @param path The value's JSON path from the item's root.
   * @param length The full value's length.
   * @throws ArgumentException when the path isn't a JSON path of quoted keys and indexes; ArgumentOutOfRangeException when the
   * length isn't a non-negative integer.
   */
  public constructor(path: string, length: number);

  /**
   * Reads a clip from untrusted JSON.
   * @param value The untrusted value, expected to carry `path` and `length`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The clip.
   * @throws JsonException when a field is missing or of the wrong type.
   */
  public static fromJson(value: unknown, path?: string): ContentClip;

  /**
   * Writes the path of a value from its keys and indexes.
   * @param segments The keys and indexes from the item's root.
   * @returns The path, with a quote or a backslash in a key escaped by a backslash.
   */
  public static pathOf(segments: readonly (string | number)[]): string;

  /**
   * Tells whether a text is a content path.
   * @param path The text.
   * @returns `true` for a JSON path of quoted keys and indexes from `$`.
   */
  public static isPath(path: string): boolean;

  /**
   * Reads the path's keys and indexes.
   * @returns The keys and indexes from the item's root.
   */
  public segments(): readonly (string | number)[];

  /**
   * Finds the value at the clip's path in an item.
   * @param item The item, such as an approval's JSON.
   * @returns The value, or `undefined` when the path is not in the item.
   */
  public valueIn(item: JsonValue): JsonValue | undefined;

  /**
   * Puts a value at the clip's path in an item, such as the full value read with `MessageContentRead`, or an array cut shorter.
   * @param item The item, such as a detail's JSON.
   * @param value The value to put.
   * @returns A copy of the item with the value at the path, or the item itself when the path is not in it.
   */
  public filled(item: JsonValue, value: JsonValue): JsonValue;

  /**
   * Puts a value at the clip's path in an object, as `filled` does, keeping the object's type.
   * @param item The object, such as a detail's JSON.
   * @param value The value to put.
   * @returns A copy of the object with the value at the path, or the object itself when the path is not in it or doesn't start with a key.
   */
  public filledIn(item: JsonObject, value: JsonValue): JsonObject;

  /**
   * Renders the clip as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * A range of a clipped value: its text, where the next range starts, and whether it is the last.
 * @remarks
 * Instances are immutable; offsets count in the runtime's own units, so a reader passes `next` back as it is.
 */
export declare class ContentRange {
  /**
   * The range's text, at most `Resources.contentRangeLength` characters.
   */
  public readonly text: string;

  /**
   * The offset to read the next range from.
   */
  public readonly next: number;

  /**
   * `true` when the range reaches the value's end.
   */
  public readonly isEnd: boolean;

  /**
   * Initializes the range.
   * @param text The range's text.
   * @param next The offset of the next range.
   * @param isEnd Whether the range reaches the end.
   * @throws ArgumentOutOfRangeException when `next` isn't a non-negative integer.
   */
  public constructor(text: string, next: number, isEnd: boolean);

  /**
   * Reads a range from untrusted JSON.
   * @param value The untrusted value, expected to carry `text`, `next` and `isEnd`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The range.
   * @throws JsonException when a field is missing or of the wrong type.
   */
  public static fromJson(value: unknown, path?: string): ContentRange;

  /**
   * Renders the range as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * A range of an array or object cut from a detail: its next entries, where the next range starts, whether it is the last, and the
 * strings in it cut to a preview.
 * @remarks
 * Instances are immutable; `value` is an array of the entries read, or an object of the fields read, in their stored order.
 */
export declare class CutRange {
  /**
   * The entries read: an array for a cut array, an object for a cut object; at most `Resources.contentRangeLength` characters of
   * JSON, and at least one entry.
   */
  public readonly value: JsonObject | readonly JsonValue[];

  /**
   * The entry offset to read the next range from.
   */
  public readonly next: number;

  /**
   * `true` when the range reaches the last entry.
   */
  public readonly isEnd: boolean;

  /**
   * The strings in the range cut to a preview, each with its path from the detail and its full length, read with
   * `MessageContentRead`; empty when nothing was cut.
   */
  public readonly clips: readonly ContentClip[];

  /**
   * Initializes the range.
   * @param value The entries read, an array or an object.
   * @param next The offset of the next range.
   * @param isEnd Whether the range reaches the end.
   * @param clips The strings cut to a preview, none by default.
   * @throws ArgumentException when `value` is neither an array nor an object; `ArgumentOutOfRangeException` when `next` isn't a
   * non-negative integer.
   */
  public constructor(value: JsonValue, next: number, isEnd: boolean, clips?: readonly ContentClip[]);

  /**
   * Reads a range from untrusted JSON.
   * @param value The untrusted value, expected to carry `value`, `next`, `isEnd` and optionally `clips`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The range.
   * @throws JsonException when a field is missing or of the wrong type.
   */
  public static fromJson(value: unknown, path?: string): CutRange;

  /**
   * Renders the range as JSON.
   * @returns The JSON object, with `clips` only when a string was cut.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `MessageContentRead`: one clipped value of a message's detail, read from an offset; and of `MessageCutRead`: one
 * array or object cut from a detail, read from an entry offset.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageContentReadParams {
  /**
   * The `Message` id.
   */
  public readonly messageId: string;

  /**
   * The detail's sequence.
   */
  public readonly sequence: number;

  /**
   * The value's path in the detail, as its `ContentClip` names it.
   */
  public readonly path: string;

  /**
   * Where to start, `0` or a range's `next`: a character for `MessageContentRead`, an entry for `MessageCutRead`.
   */
  public readonly offset: number;

  /**
   * Initializes the parameters.
   * @param messageId The `Message` id.
   * @param sequence The detail's sequence.
   * @param path The value's path in the detail.
   * @param offset Where to start.
   * @throws ArgumentException when `messageId` is blank or the path isn't a content path; ArgumentOutOfRangeException when the
   * sequence or offset isn't a non-negative integer.
   */
  public constructor(messageId: string, sequence: number, path: string, offset: number);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `messageId`, `sequence`, `path` and `offset`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or of the wrong type.
   */
  public static fromJson(value: unknown, path?: string): MessageContentReadParams;

  /**
   * Renders the parameters as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of the methods that address several messages: `RunningRepliesStop`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageIdsParams {
  /**
   * The `Message` ids.
   */
  public readonly messageIds: readonly string[];

  /**
   * Initializes the parameters.
   * @param messageIds The `Message` ids.
   * @throws ArgumentException when an id is blank.
   */
  public constructor(messageIds: readonly string[]);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `messageIds`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when the field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): MessageIdsParams;

  /**
   * Renders the parameters as JSON.
   * @returns The JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of the methods that address one message: `MessageCancel` and `MessageSteer`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageIdParams {
  /**
   * The `Message` id.
   */
  public readonly messageId: string;

  /**
   * Initializes the parameters.
   * @param messageId The `Message` id.
   * @throws ArgumentException when `messageId` is blank.
   */
  public constructor(messageId: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `messageId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): MessageIdParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `messageId`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `MessageList`.
 * @remarks
 * A reply that leaves the runtime keeps messages from the oldest end only up to `Resources.messagePageLength` characters, at least one,
 * so a caller reads on after the last sequence it got until a reply is empty.
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageListParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * Return only messages with a greater sequence, or `null` for all; a non-negative integer.
   */
  public readonly afterSequence: number | null;
  /**
   * The kinds of detail to return, or empty for every kind; a message keeps only the details of
   * these kinds.
   */
  public readonly kinds: readonly DetailKind[];

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param afterSequence Return only messages with a greater sequence, or `null` for all; a
   * non-negative integer.
   * @param kinds The kinds of detail to return; empty, the default, for every kind.
   * @throws ArgumentException when `chatId` is blank; `ArgumentOutOfRangeException` when
   * `afterSequence` is present but negative or not an integer, or a kind is unknown.
   */
  public constructor(chatId: string, afterSequence: number | null, kinds?: readonly DetailKind[]);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, the nullable
   * `afterSequence`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): MessageListParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, the nullable `afterSequence`.
   */
  public toJson(): JsonObject;
}

/**
 * A page of a chat's messages in sequence order, whether messages lie before its first
 * one and after its last one, and how many messages the whole chat holds.
 * @remarks
 * A chat's sequences run from 0 to `count - 1` without gaps, so a message's sequence is
 * its place in the chat.
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessagePage {
  /**
   * The messages, in sequence order.
   */
  public readonly messages: readonly Message[];
  /**
   * Whether messages lie before the first one; `false` for an empty page.
   */
  public readonly hasEarlier: boolean;
  /**
   * Whether messages lie after the last one; `false` for an empty page.
   */
  public readonly hasLater: boolean;
  /**
   * How many messages the whole chat holds.
   */
  public readonly count: number;
  /**
   * The ids of the page's replies that asked a question or for a permission, answered or not.
   */
  public readonly askedReplyIds: readonly string[];

  /**
   * Initializes the page.
   * @param messages The messages, in sequence order.
   * @param hasEarlier Whether messages lie before the first one.
   * @param hasLater Whether messages lie after the last one.
   * @param count How many messages the whole chat holds.
   * @param askedReplyIds The ids of the page's replies that asked a question or for a permission; none by default.
   * @throws ArgumentOutOfRangeException when `count` is not an integer or is less than the page's
   * messages.
   */
  public constructor(messages: readonly Message[], hasEarlier: boolean, hasLater: boolean, count: number, askedReplyIds?: readonly string[]);

  /**
   * Reads the page from untrusted JSON.
   * @param value The untrusted value, expected to carry `messages`, `hasEarlier`, `hasLater`,
   * `count` and, optionally, `askedReplyIds`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The page.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): MessagePage;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `messages`, `hasEarlier`, `hasLater`, `count`, and `askedReplyIds` when there are any.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `MessagePage`: a page of a chat's messages, the newest ones when neither
 * cursor is given, the ones before a sequence, or the ones after one; at most `limit` of them.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessagePageParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * Return the messages before this sequence, or `null`; a non-negative integer.
   */
  public readonly beforeSequence: number | null;
  /**
   * Return the messages after this sequence, or `null`; a non-negative integer.
   */
  public readonly afterSequence: number | null;
  /**
   * How many messages at most; 1 through 500, or through 1,000 with `foldsReplies`.
   */
  public readonly limit: number;
  /**
   * Whether a page over the frame's share is made to fit by shortening the long strings of its steps, each named in its detail's `clips`,
   * before any message is left out; `false` by default.
   */
  public readonly shortensSteps: boolean;
  /**
   * Whether the page fills a view: a reply that another chat started, and that a folded line holds, comes without most of its steps and with
   * `hasEarlierDetails`, and the page ends once it shows enough rows; `false` by default. Such a page may lie around a message: `afterSequence`
   * is then its sequence and `beforeSequence` the next, and the page fills the view from the message on, with a few messages above it, and more
   * where the chat ends too soon.
   */
  public readonly foldsReplies: boolean;
  /**
   * Whether the page lies around a message, with both cursors given.
   */
  public get isAround(): boolean;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param beforeSequence Return the messages before this sequence, or `null`.
   * @param afterSequence Return the messages after this sequence, or `null`.
   * @param limit How many messages at most; 1 through 500, or through 1,000 with `foldsReplies`.
   * @param shortensSteps Whether a page that doesn't fit has its steps' long strings shortened first.
   * @param foldsReplies Whether the page fills a view: replies that other chats started come without most of their steps.
   * @throws ArgumentException when `chatId` is blank, or both cursors are given and don't name one message's place with `foldsReplies`;
   * `ArgumentOutOfRangeException` when a cursor is negative or not an integer, or the limit is
   * out of range.
   */
  public constructor(chatId: string, beforeSequence: number | null, afterSequence: number | null, limit: number, shortensSteps?: boolean,
    foldsReplies?: boolean);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, the nullable
   * `beforeSequence` and `afterSequence`, `limit`, and `shortensSteps` and `foldsReplies` when they're set.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): MessagePageParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `beforeSequence`, `afterSequence`, `limit`, and `shortensSteps` and `foldsReplies` when they're set.
   */
  public toJson(): JsonObject;
}

/**
 * When a message was written and how long its text is, enough to draw its place while a person scrolls past it, with none of its text.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageShape {
  /**
   * When the message was written, as an ISO 8601 time, or `null` when its id doesn't say.
   */
  public readonly createdAt: string | null;
  /**
   * About how many letters the message's text has; 0 without a text.
   */
  public readonly length: number;
  /**
   * How many letters the longest line of a person's message has, counted in its first 2,000 letters; `null` for a reply or a line of TeamRun's.
   */
  public readonly personLineLength: number | null;
  /**
   * Whether a person wrote the message.
   */
  public get isPerson(): boolean;

  /**
   * Initializes the shape.
   * @param createdAt When the message was written, or `null`.
   * @param length About how many letters its text has.
   * @param personLineLength How many letters its longest line has, or `null` when no person wrote it.
   * @throws ArgumentOutOfRangeException when a length is negative or not an integer.
   */
  public constructor(createdAt: string | null, length: number, personLineLength: number | null);

  /**
   * Reads the shape from untrusted JSON.
   * @param value The untrusted value, expected to carry `createdAt`, `length` and `personLineLength`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The shape.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): MessageShape;

  /**
   * Reads the shape from an open reader.
   * @param reader The reader of the shape's object.
   * @returns The shape.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromReader(reader: JsonReader): MessageShape;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `createdAt`, `length` and `personLineLength`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `MessageShapeList`: the messages of a chat right before a sequence, at most `limit` of them.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageShapeListParams {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * Return the messages before this sequence; a non-negative integer.
   */
  public readonly beforeSequence: number;
  /**
   * How many messages at most; 1 through 500.
   */
  public readonly limit: number;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param beforeSequence Return the messages before this sequence.
   * @param limit How many messages at most; 1 through 500.
   * @throws ArgumentException when `chatId` is blank; `ArgumentOutOfRangeException` when the sequence is negative or not an integer, or the
   * limit is out of range.
   */
  public constructor(chatId: string, beforeSequence: number, limit: number);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `beforeSequence` and `limit`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): MessageShapeListParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `beforeSequence` and `limit`.
   */
  public toJson(): JsonObject;
}

/**
 * The shapes of a chat's messages that follow each other.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageShapes {
  /**
   * The sequence of the first message, or the first sequence asked for when a damaged part of the database gave none.
   */
  public readonly start: number;
  /**
   * The messages' shapes, in sequence order.
   */
  public readonly messages: readonly MessageShape[];

  /**
   * Initializes the shapes.
   * @param start The sequence of the first message.
   * @param messages The messages' shapes, in sequence order; copied on construction.
   * @throws ArgumentOutOfRangeException when `start` is negative or not an integer.
   */
  public constructor(start: number, messages: readonly MessageShape[]);

  /**
   * Reads the shapes from untrusted JSON.
   * @param value The untrusted value, expected to carry `start` and `messages`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The shapes.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): MessageShapes;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `start` and `messages`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `MessageSend`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageSendParams {
  /**
   * Files to save with the message; copied on construction. Defaults to an empty list.
   */
  public readonly attachments: readonly AttachmentInput[];
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * The user's text; may be blank when attachments are present.
   */
  public readonly text: string;
  /**
   * Settings for the unnamed responder; may be null when mentions or a named responder select saved settings.
   */
  public readonly requested: RequestedSettings | null;
  /**
   * The teammates `text` names, in the order they first appear there: exactly what `MentionResolver.resolve` finds in `text`
   * among the current teammates, or `MentionResolver.resolveTeammateText` for a send with a sender token; a repeated identity runs once.
   * Core refuses any other list with `Conflict`. Each of them answers the person's message; a send with a sender token starts only those that
   * `MentionResolver.resolveAddressed` finds.
   */
  public readonly mentionedTeammateIds: readonly string[];
  /**
   * Named default responder, or null for the unnamed one.
   */
  public readonly responderTeammateId: string | null;
  /**
   * The token of the teammate's turn sending from inside a chat, as `teamrun send` reads it from its environment, or `null` for
   * the person. Core issues it for the turn and revokes it when the reply ends; it marks the message with that turn's teammate and
   * chat, queues it behind the target chat's running send instead of refusing it, and stops the chain at the Teammate hand-offs
   * limit. Omitted from JSON when `null`.
   */
  public readonly senderToken: string | null;
  /**
   * Whether the sending turn is woken, with a new turn and a note quoting the replies' last text, once the replies this send
   * starts, and the hand-offs they start in that chat, have ended. Only a send with `senderToken` may ask; omitted from JSON
   * when `false`.
   */
  public readonly wakeWhenDone: boolean;
  /**
   * The ids of the chat's open flags the person's text answers. Core ends them once the message goes to the teammate, so one that
   * still waits leaves them open; an id that names no open flag of the chat does nothing. Always empty with `answersQuestion`,
   * since that message goes only to the teammate that asked. Omitted from JSON when empty.
   */
  public readonly answeredFlagIds: readonly string[];
  /**
   * Whether a teammate's message goes into the reply its receiver is writing, as the person's steered message does, instead of
   * waiting for that reply's end. Only a send with `senderToken` may ask; omitted from JSON when `false`.
   */
  public readonly urgent: boolean;
  /**
   * Whether the text answers a question a teammate posted. The answer goes to `responderTeammateId`, who asked, and a teammate its
   * text names is only mentioned: Core neither starts that one nor refuses the send because `mentionedTeammateIds` leaves it out.
   * Omitted from JSON when `false`.
   */
  public readonly answersQuestion: boolean;
  /**
   * The `Provider` to run under, or `null` for the provider's default profile.
   */
  public readonly providerId: string | null;

  /**
   * Initializes the parameters.
   * @param chatId The `Chat` id.
   * @param text The user's text; may be blank when attachments are present.
   * @param requested The provider, model, and effort to ask for.
   * @param providerId The `Provider` to run under, or `null` for the provider's
   * default profile.
   * @param attachments Files to save; defaults to empty. The runtime enforces count, encoding, size and saved-path limits.
   * @param mentionedTeammateIds The teammates `text` names, as `mentionedTeammateIds` says; defaults to empty.
   * @param responderTeammateId The named default responder, or `null` for the unnamed one; defaults to `null`.
   * @param senderToken The token of the sending teammate's turn, or `null` for the person; defaults to `null`.
   * @param wakeWhenDone Whether the sending turn is woken when the replies end, as `wakeWhenDone` says; defaults to `false`.
   * @param answeredFlagIds The open flags the person's text answers, as `answeredFlagIds` says; defaults to empty.
   * @param urgent Whether the message goes into the receiver's running reply, as `urgent` says; defaults to `false`.
   * @param answersQuestion Whether the text answers a posted question, as `answersQuestion` says; defaults to `false`.
   * @throws ArgumentException when `chatId` is blank, when `text` is blank without attachments, when `providerId`
   * or `senderToken` is present but blank, or when the person's send names no teammate, no responder and no `requested`
   * settings, or when `wakeWhenDone` or `urgent` is `true` without `senderToken`, or `urgent` without text, or when an answered flag's id is blank or
   * comes with `senderToken`, or when `answersQuestion` is `true` with `senderToken` or with a mentioned teammate;
   * a send with `senderToken` may address none, and its chat's chosen responder answers it.
   */
  public constructor(chatId: string, text: string, requested: RequestedSettings | null, providerId: string | null,
    attachments?: readonly AttachmentInput[],
    mentionedTeammateIds?: readonly string[],
    responderTeammateId?: string | null,
    senderToken?: string | null,
    wakeWhenDone?: boolean,
    answeredFlagIds?: readonly string[],
    urgent?: boolean,
    answersQuestion?: boolean);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `text`, the `requested`
   * object, the nullable `providerId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   * @throws ArgumentException when the value names a `sender`, which only a turn's `senderToken` gives.
   */
  public static fromJson(value: unknown, path?: string): MessageSendParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `text`, the `requested` object, the nullable
   * `providerId`.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `MessageSend`: the stored user message and its ordered replies, which are updated
 * through events. The replies list may be empty.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class MessageSendResult {
  /**
   * The user's message as stored.
   */
  public readonly sent: Message;
  /**
   * Zero or more pending replies in responder order.
   */
  public readonly replies: readonly Message[];
  /**
   * The wake a `wakeWhenDone` send recorded, or `null` when it asked for none or started no reply. Omitted from JSON when
   * `null`.
   */
  public readonly wakeId: string | null;
  /**
   * The teammates a teammate's message addresses, as Core read them against every teammate when it was sent, without its sender, or
   * `null` for a person's or an outside agent's message and for a result from before this field. Omitted from JSON when `null`.
   */
  public readonly addressedTeammateIds: readonly string[] | null;
  /**
   * Where an urgent message went, or `null` for one that isn't urgent or starts no reply. Omitted from JSON when `null`.
   */
  public readonly urgentDelivery: UrgentDelivery | null;

  /**
   * Initializes the result.
   * @param sent The user's message as stored.
   * @param replies The pending replies in responder order, empty when all responders are unavailable.
   * @param wakeId The recorded wake's id, or `null`; defaults to `null`.
   * @param addressedTeammateIds The teammates a teammate's message addresses, or `null`; defaults to `null`.
   * @param urgentDelivery Where an urgent message went, or `null`; defaults to `null`.
   * @throws ArgumentException when `wakeId` is present but blank.
   */
  public constructor(sent: Message, replies: readonly Message[], wakeId?: string | null, addressedTeammateIds?: readonly string[] | null,
    urgentDelivery?: UrgentDelivery | null);

  /**
   * Reads the result from untrusted JSON.
   * @param value The untrusted value, expected to carry the `sent` object, the `reply` object.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The result.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): MessageSendResult;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with the `sent` object, the `reply` object.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `MessageSend` and `MessageApprovePlan`: what was sent, or the message that waits because a reply was in progress.
 * @remarks
 * Instances are immutable, and exactly one of `result` and `waiting` is set. A sent message's JSON is that of its `MessageSendResult`; a waiting
 * one's holds only `waiting`.
 */
export declare class MessageSendOutcome {
  /**
   * The stored message and its replies, or `null` when the message waits.
   */
  public readonly result: MessageSendResult | null;
  /**
   * The message that waits for the running reply to end, or `null` when it was sent.
   */
  public readonly waiting: WaitingMessage | null;

  private constructor();

  /**
   * Gives the outcome of a message that was sent.
   * @param result The send's result.
   */
  public static ofSent(result: MessageSendResult): MessageSendOutcome;

  /**
   * Gives the outcome of a message that waits.
   * @param waiting The waiting message.
   */
  public static ofWaiting(waiting: WaitingMessage): MessageSendOutcome;

  /**
   * Reads the outcome from untrusted JSON.
   * @param value The untrusted value: an object with `waiting`, or what `MessageSendResult.fromJson` accepts.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): MessageSendOutcome;

  /**
   * Renders the JSON object `fromJson` accepts.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ProjectForget`, which addresses one project.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProjectIdParams {
  /**
   * The `Project` id.
   */
  public readonly projectId: string;

  /**
   * Initializes the parameters.
   * @param projectId The `Project` id.
   * @throws ArgumentException when `projectId` is blank.
   */
  public constructor(projectId: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `projectId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProjectIdParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `projectId`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ProjectOpen`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProjectOpenParams {
  /**
   * Absolute path of the folder.
   */
  public readonly rootPath: string;

  /**
   * Initializes the parameters.
   * @param rootPath Absolute path of the folder.
   * @throws ArgumentException when `rootPath` is blank.
   */
  public constructor(rootPath: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `rootPath`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProjectOpenParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `rootPath`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ProviderCreate`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderCreateParams {
  /**
   * The id of the registered kind.
   */
  public readonly kind: string;
  /**
   * The user's label, such as `Work`.
   */
  public readonly label: string;
  /**
   * Absolute path of an existing directory the provider tooling will use for this profile, or `null`
   * for a new, empty folder the runtime makes under its data folder, named after the label.
   */
  public readonly profileDir: string | null;
  /**
   * Address of the model server the provider's chats go to, or `null` for none; the runtime takes one only from the app's main process,
   * TeamRun's window.
   */
  public readonly serverAddress: string | null;

  /**
   * Initializes the parameters.
   * @param kind The id of the registered kind.
   * @param label The user's label, such as `Work`.
   * @param profileDir Absolute path of the directory the provider tooling will use for this
   * profile, or `null` for a new folder named after the label.
   * @param serverAddress Address of the chosen model server, or `null`, the default, for none.
   * @throws ArgumentException when `kind` or `label` is blank, or `profileDir` is blank but not
   * `null`.
   */
  public constructor(kind: string, label: string, profileDir: string | null, serverAddress?: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `kind`, `label` and the nullable
   * `profileDir`, and optionally the nullable `serverAddress` (`null` when absent).
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProviderCreateParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `kind`, `label`, `profileDir`, and `serverAddress` when it isn't `null`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of the methods that address one provider: `ProviderCheck` and
 * `ProviderDelete`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderIdParams {
  /**
   * The `Provider` id.
   */
  public readonly providerId: string;

  /**
   * Initializes the parameters.
   * @param providerId The `Provider` id.
   * @throws ArgumentException when `providerId` is blank.
   */
  public constructor(providerId: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `providerId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProviderIdParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `providerId`.
   */
  public toJson(): JsonObject;
}

/**
 * The providers whose sign-in runs: the result of `ProviderSignInList` and the
 * payload of `ProviderSignInsChanged`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderSignIns {
  /**
   * The `Provider` ids, in the order their sign-ins started.
   */
  public readonly providerIds: readonly string[];

  /**
   * Initializes the list with its own copy of the ids.
   * @param providerIds The `Provider` ids.
   * @throws ArgumentException when an id is blank.
   */
  public constructor(providerIds: readonly string[]);

  /**
   * Reads the list from untrusted JSON.
   * @param value The untrusted value, expected to carry `providerIds`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The list.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProviderSignIns;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `providerIds`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ProviderSetEnabled`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderEnabledParams {
  /**
   * The `Provider` id.
   */
  public readonly providerId: string;
  /**
   * `true` to enable the provider, `false` to disable it.
   */
  public readonly enabled: boolean;

  /**
   * Initializes the parameters.
   * @param providerId The `Provider` id.
   * @param enabled `true` to enable the provider, `false` to disable it.
   * @throws ArgumentException when `providerId` is blank.
   */
  public constructor(providerId: string, enabled: boolean);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `providerId` and `enabled`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProviderEnabledParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `providerId` and `enabled`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ProviderUpdate`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderUpdateParams {
  /**
   * The `Provider` id.
   */
  public readonly providerId: string;
  /**
   * The user's new label, such as `Work`.
   */
  public readonly label: string;
  /**
   * Absolute path of the directory the provider tooling uses for this profile.
   */
  public readonly profileDir: string;
  /**
   * Whether the provider's own MCP servers reach its sessions, or `null` to leave the switch as it is.
   */
  public readonly ownMcpServers: boolean | null;
  /**
   * Absolute path of the server the person chose, an empty string to choose none, or `null` to leave the choice as it is; the runtime takes
   * a path or an empty string only from the app's main process, TeamRun's window.
   */
  public readonly binaryPath: string | null;
  /**
   * Address of the chosen model server, an empty string to choose none, or `null` to leave the choice as it is; the runtime takes an
   * address or an empty string only from the app's main process, TeamRun's window.
   */
  public readonly serverAddress: string | null;

  /**
   * Initializes the parameters.
   * @param providerId The `Provider` id.
   * @param label The user's new label, such as `Work`.
   * @param profileDir Absolute path of the directory the provider tooling uses for this profile.
   * @param ownMcpServers Whether the provider's own MCP servers reach its sessions; `null`, the default, leaves the switch.
   * @param binaryPath Absolute path of the chosen server, an empty string for none; `null`, the default, leaves the choice.
   * @param serverAddress Address of the chosen model server, an empty string for none; `null`, the default, leaves the choice.
   * @throws ArgumentException when `providerId`, `label`, `profileDir` are blank.
   */
  public constructor(providerId: string, label: string, profileDir: string, ownMcpServers?: boolean | null, binaryPath?: string | null,
    serverAddress?: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `providerId`, `label`, `profileDir`, and optionally the boolean
   * `ownMcpServers` and strings `binaryPath` and `serverAddress`, each `null` when absent.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProviderUpdateParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `providerId`, `label`, `profileDir`, and `ownMcpServers`, `binaryPath` and `serverAddress` when they aren't `null`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ProviderKindInstall`: the provider to install, and the one version to install, if only that one will do.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderKindInstallParams {
  /**
   * The id of the registered kind.
   */
  public readonly kind: string;

  /**
   * The version TeamRun offered, which is installed or nothing is, or `null` for the newest.
   */
  public readonly version: string | null;

  /**
   * Initializes the parameters.
   * @throws ArgumentException when `kind` is blank.
   */
  public constructor(kind: string, version?: string | null);

  /**
   * Reads the parameters from untrusted JSON carrying `kind` and, for one version alone, `version`.
   * @throws JsonException when a field is invalid or `kind` is missing; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ProviderKindInstallParams;

  /**
   * Renders the JSON object `fromJson` accepts, without `version` when it is `null`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ProviderKindInstallCancel`: the provider whose install to stop.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderKindParams {
  /**
   * The id of the registered kind.
   */
  public readonly kind: string;

  /**
   * Initializes the parameters.
   * @throws ArgumentException when `kind` is blank.
   */
  public constructor(kind: string);

  /**
   * Reads the parameters from untrusted JSON carrying `kind`.
   * @throws JsonException when the field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ProviderKindParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ProviderKindList`: whether to wait for each kind's descriptor to be rebuilt from the person's current environment.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderKindListParams {
  /**
   * Whether the list waits for each kind's descriptor to be rebuilt, as a sign-in or a sign-out does to know the provider's usual
   * folder; the first list of a window doesn't, so it never waits for a slow read of the environment.
   */
  public readonly refresh: boolean;

  /**
   * Initializes the parameters.
   * @param refresh Whether the list waits for each kind's descriptor to be rebuilt; `false` by default.
   */
  public constructor(refresh?: boolean);

  /**
   * Reads the parameters from untrusted JSON carrying the optional `refresh`. A `null` value, a missing `refresh` or a `null` one reads
   * as `false`, so a client that sends `null`, as every one did before the parameters existed, still gets the list at once.
   * @throws JsonException when the value isn't an object or `refresh` isn't a boolean; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ProviderKindListParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   */
  public toJson(): JsonObject;
}

/**
 * Where a provider TeamRun installs stands: its state, the reason it can't be installed or its last install failed, and while it installs, the
 * bytes received of the download's size.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderKindInstallation {
  /**
   * The id of the registered kind.
   */
  public readonly kind: string;
  /**
   * Where its installation stands.
   */
  public readonly state: ProviderKindInstallState;
  /**
   * Why it's `Unavailable`, why its last install failed while `NotInstalled`, or why its last update failed while `Installed`; otherwise `null`.
   */
  public readonly reason: string | null;
  /**
   * The bytes of the download received so far; 0 unless `Installing`.
   */
  public readonly received: number;
  /**
   * The download's size in bytes; 0 until it's known.
   */
  public readonly total: number;
  /**
   * The installed version, while `Installed` or while `Installing` an update; `null` when it isn't installed or its version can't be read.
   */
  public readonly version: string | null;
  /**
   * The newer version an install would bring while `Installed`, which the row offers as an update; `null` when it's up to date, when no newer
   * version is known, or when the installed one is newer than the one TeamRun installs.
   */
  public readonly update: string | null;
  /**
   * Whether a cancel can still stop the install while `Installing`; `false` once a setup that must run to its end has started. `true` otherwise.
   */
  public readonly cancellable: boolean;
  /**
   * The program this computer lacks that installing it needs, such as `unzip` or `tar`, while `Unavailable` for that reason; `null` otherwise,
   * as when no build exists for this computer.
   */
  public readonly missingTool: string | null;
  /**
   * The path of the program a provider of the kind runs while `Installed` by a compatible copy found outside TeamRun's own install, such as one on
   * `PATH` or a path the person chose; `null` otherwise. TeamRun updates such a copy only when it is a global npm install, and `update` then names npm's latest version.
   */
  public readonly foundPath: string | null;
  /**
   * What the person should know about how TeamRun runs the kind while `Installed`, such as a failed check for updates; `null` otherwise.
   */
  public readonly notice: string | null;
  /**
   * Whether an update waits, while `Installing`, until nothing uses the program.
   */
  public readonly waits: boolean;
  /**
   * The version TeamRun last updated the kind to on this computer, while `Installed`; `null` otherwise, or when it never did.
   */
  public readonly updatedVersion: string | null;
  /**
   * When TeamRun last updated it, as an ISO 8601 time; `null` when `updatedVersion` is.
   */
  public readonly updatedAt: string | null;

  /**
   * Initializes the installation.
   * @throws ArgumentException when `kind` is blank.
   */
  public constructor(kind: string, state: ProviderKindInstallState, reason?: string | null, received?: number, total?: number, version?: string | null,
    update?: string | null, cancellable?: boolean, missingTool?: string | null, foundPath?: string | null, notice?: string | null, waits?: boolean,
    updatedVersion?: string | null, updatedAt?: string | null);

  /**
   * Reads the installation from untrusted JSON carrying `kind`, `state`, the nullable `reason`, `received`, `total`, the nullable `version` and
   * `update`, `cancellable`, and the nullable `missingTool`, `foundPath`, `notice`, `updatedVersion` and `updatedAt`; a missing one, as from
   * a sender before it, reads as `null`, and a missing `waits` as `false`.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ProviderKindInstallation;

  /**
   * Renders the JSON object `fromJson` accepts.
   */
  public toJson(): JsonObject;
}

/**
 * Whether the person has finished or skipped TeamRun's first launch, and when.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class FirstLaunch {
  /**
   * When the person first finished or skipped the first launch, as an ISO 8601 time; `null` until then.
   */
  public readonly finishedAt: string | null;

  /**
   * Initializes the first launch.
   * @throws ArgumentException when `finishedAt` is given blank.
   */
  public constructor(finishedAt: string | null);

  /**
   * Whether the first launch was finished or skipped.
   */
  public get isFinished(): boolean;

  /**
   * Reads the first launch from untrusted JSON carrying the nullable `finishedAt`.
   * @throws JsonException when the field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): FirstLaunch;

  /**
   * Renders the JSON object `fromJson` accepts.
   */
  public toJson(): JsonObject;
}

/**
 * A provider's command-line tool as TeamRun finds it: whether it's found and its version, with the provider's official command that installs it
 * on this platform and the provider's own page for a subscription.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderTool {
  /**
   * The id of the registered kind.
   */
  public readonly kind: string;
  /**
   * Whether TeamRun finds the tool.
   */
  public readonly found: boolean;
  /**
   * The version the tool reports, or `null` when it isn't found or reports none.
   */
  public readonly version: string | null;
  /**
   * The provider's official command that installs the tool on this platform, for a terminal; `null` when the provider names none.
   */
  public readonly installCommand: string | null;
  /**
   * The provider's own page for a subscription, opened in the external browser; `null` when there is none.
   */
  public readonly subscribeUrl: string | null;
  /**
   * How the copy found updates, for its row while it shows no update, such as `update with brew upgrade` or `updates on its own`; `null` when
   * TeamRun checks it itself or it isn't found.
   */
  public readonly updateHint: string | null;

  /**
   * Initializes the tool.
   * @throws ArgumentException when `kind` is blank, or `version`, `installCommand`, `subscribeUrl` or `updateHint` is given blank.
   */
  public constructor(kind: string, found: boolean, version?: string | null, installCommand?: string | null, subscribeUrl?: string | null,
    updateHint?: string | null);

  /**
   * Reads the tool from untrusted JSON carrying `kind`, `found`, and the nullable `version`, `installCommand`, `subscribeUrl` and `updateHint`;
   * a missing `updateHint`, as from a sender before it, reads as `null`.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ProviderTool;

  /**
   * Renders the JSON object `fromJson` accepts.
   */
  public toJson(): JsonObject;
}

/**
 * Names one model list: a provider's, read for one folder or for none, since a project's configuration can change what a provider lists.
 */
export declare class ModelListSource {
  /** The `Provider`'s id. */
  public readonly providerId: string;
  /** The folder the list is read for, or `null` for no folder. */
  public readonly workingDirectory: string | null;
  /**
   * @throws ArgumentException when `providerId` is blank.
   */
  public constructor(providerId: string, workingDirectory: string | null);
  /** Text that is the same for two sources only when they name the same list. */
  public get key(): string;
  /**
   * Reads the source from untrusted JSON.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ModelListSource;
  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `ProviderListModels`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderListModelsParams {
  /**
   * The id of the registered kind.
   */
  public readonly kind: string;
  /**
   * The `Provider` to ask through, or `null` for the provider's default profile.
   */
  public readonly providerId: string | null;
  /**
   * Whether the person asked to refresh the models, so a provider that keeps its list drops it first.
   */
  public readonly refresh: boolean;
  /**
   * The folder a chat runs in, whose project configuration the list follows, or `null` for no folder.
   */
  public readonly workingDirectory: string | null;

  /**
   * Initializes the parameters.
   * @param kind The id of the registered kind.
   * @param providerId The `Provider` to ask through, or `null` for the provider's
   * default profile.
   * @param refresh Whether the person asked to refresh the models; `false` by default.
   * @param workingDirectory The folder a chat runs in; `null` by default.
   * @throws ArgumentException when `kind` is blank, or when `providerId` is present but
   * blank.
   */
  public constructor(kind: string, providerId: string | null, refresh?: boolean, workingDirectory?: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `kind`, the nullable
   * `providerId` and the optional `refresh` (`false` when absent).
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): ProviderListModelsParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `kind`, the nullable `providerId` and `refresh`.
   */
  public toJson(): JsonObject;
}

/**
 * The classification of a displayed diff line.
 */
export declare enum DiffLineKind {
  /**
   * Added diff line.
   */
  Added = "Added",
  /**
   * Removed diff line.
   */
  Removed = "Removed",
  /**
   * Context diff line.
   */
  Context = "Context",
  /**
   * Meta diff line.
   */
  Meta = "Meta",
}

/**
 * The reply-history projections, each ordered newest first.
 */
export declare enum ReplyPanel {
  /**
   * Provider actions and reasoning.
   */
  Activity = "Activity",
  /**
   * Files edited by provider replies.
   */
  Changes = "Changes",
  /**
   * Plans in provider replies: a plan-mode plan, a checklist, or both.
   */
  Plan = "Plan",
  /**
   * The sub-agents provider replies started themselves, one level deep: a sub-agent's own sub-agents stay in its steps.
   */
  SubAgents = "SubAgents"
}

/**
 * The panels a teammate's `teamrun_open_panel` and `teamrun_close_panel` tools name; values match the member names. A page or a
 * chat opens and closes as a document; a view shows where it is, or opens in its dock, and closes by hiding the dock that holds it.
 */
export declare enum PanelName {
  /**
   * The Teammates page.
   */
  Teammates = "Teammates",
  /**
   * The Providers page.
   */
  Providers = "Providers",
  /**
   * A chat, which the request names by its `Chat` id.
   */
  Chat = "Chat",
  /**
   * The Projects view, whose tab is Explorer.
   */
  Projects = "Projects",
  /**
   * The Activity view of the chat the window shows.
   */
  Activity = "Activity",
  /**
   * The Work view under its earlier name; `Work` names the same view.
   */
  Changes = "Changes",
  /**
   * The Work view: open pull requests by teammate, of the chat the window shows or of all chats, and that chat's uncommitted lines.
   */
  Work = "Work",
  /**
   * The Edited files view of the chat the window shows.
   */
  EditedFiles = "EditedFiles",
  /**
   * The Plan view, whose tab is Plans, of the chat the window shows.
   */
  Plan = "Plan",
  /**
   * The Sub-agents view of the chat the window shows.
   */
  SubAgents = "SubAgents",
  /**
   * The Background tasks view of the chat the window shows.
   */
  BackgroundTasks = "BackgroundTasks",
  /**
   * The chat's own Browser page, a document the Browser module shows, which the chat's agents drive.
   */
  Page = "Page"
}

/**
 * What a window did with a `PanelRequested` request; values match the member names.
 */
export declare enum PanelOutcome {
  /**
   * The page, chat or view opened or closed.
   */
  Done = "Done",
  /**
   * The window kept things as they were for the person, such as a chat they are typing in that a request would close.
   */
  Refused = "Refused",
  /**
   * The window failed to act.
   */
  Failed = "Failed"
}

/**
 * One immutable diff line; text omits its added or removed prefix.
 */
export declare class DiffLine {
  /**
   * The line classification.
   */
  public readonly kind: DiffLineKind;
  /**
   * The line content.
   */
  public readonly text: string;
  /**
   * Creates a diff line.
   * @param kind The classification.
   * @param text The content without the line prefix.
   */
  public constructor(kind: DiffLineKind, text: string);
}

/**
 * How the file of a row came to be.
 */
export declare enum FileBirth {
  /**
   * The file was there before the row's first change.
   */
  Existing = "Existing",
  /**
   * The row's changes wrote the file at a path that no change they know of had used.
   */
  Written = "Written",
  /**
   * The row's changes deleted the file and wrote it again.
   */
  Recreated = "Recreated",
}

/**
 * What a row of changed files must remember of its reply so the rows of several replies join as if one reply had made all their changes.
 * Paths are kept as keys: a Windows path in lower case with slashes, any other one as it is.
 */
export declare class FilePast {
  /**
   * How the file came to be.
   */
  public readonly birth: FileBirth;
  /**
   * The keys of the paths whose file, if there was one when the reply began, is now part of this row: the one the file started at, and each
   * one it moved over, unless another row took that file.
   */
  public readonly origins: readonly string[];
  /**
   * The keys of the paths at which a file that was there when the reply began was replaced by this one.
   */
  public readonly replaced: readonly string[];
  /**
   * Names the file among the rows of one list, the same however it moves and whatever else the reply changes later.
   */
  public readonly identity: string;
  /**
   * Whether a move without changed lines also holds another change without lines, such as one of a picture.
   */
  public readonly isTouched: boolean;
  /**
   * Creates a row's past.
   * @param birth How the file came to be.
   * @param origins The keys of the paths whose file is now part of the row.
   * @param replaced The keys of the paths at which it replaced a file.
   * @param identity The file's name among the rows of one list.
   * @param isTouched Whether a move without changed lines also holds another change.
   */
  public constructor(birth: FileBirth, origins: readonly string[], replaced: readonly string[], identity: string, isTouched: boolean);
  /**
   * Whether the reply wrote the file, rather than finding it.
   */
  public get isNew(): boolean;
  /**
   * The past of a row that tells nothing more than its path, its kind and its earlier paths.
   * @param path The path the file ended at.
   * @param kind What happened to it.
   * @param earlierPaths The paths it had before.
   * @returns The past such a row has.
   */
  public static plainOf(path: string, kind: string, earlierPaths: readonly string[]): FilePast;
  /**
   * How a file came to be whose first change has a kind.
   * @param kind The change's kind.
   * @returns `Written` for `add`, and `Existing` for any other.
   */
  public static birthOf(kind: string): FileBirth;
  /**
   * Names a file by where it started.
   * @param birth How the file came to be.
   * @param path The path it started at.
   * @param count Which of the files written at that path it is, from 1; not used for one that was there.
   * @returns The identity.
   */
  public static identityOf(birth: FileBirth, path: string, count: number): string;
  /**
   * Reads the fields that differ from a plain past.
   * @param reader The reader at the past.
   * @param plain The past the row has without them.
   * @returns The past.
   * @throws JsonException When a field has the wrong type or an unknown value.
   */
  public static fromReader(reader: JsonReader, plain: FilePast): FilePast;
  /**
   * The identity among the rows of several replies: a file the reply wrote also names the reply.
   * @param group The reply's name.
   * @returns The identity.
   */
  public identityIn(group: string): string;
  /**
   * Serializes the fields that differ from a plain past.
   * @param plain The past the row has without them.
   * @returns A new plain JSON object, empty for a plain past.
   */
  public toJson(plain: FilePast): JsonObject;
}

/**
 * One file change with its parsed diff. The caller owns the supplied immutable line array.
 */
export declare class FileEdit {
  /**
   * The recorded file path; for a moved file, the last one.
   */
  public readonly path: string;
  /**
   * The recorded change kind.
   */
  public readonly kind: string;
  /**
   * The parsed diff lines.
   */
  public readonly lines: readonly DiffLine[];
  /**
   * The paths the file had before, from the one it started at; empty for a file that never moved.
   */
  public readonly earlierPaths: readonly string[];
  /**
   * What the row must remember to join with the rows of other replies; a plain past for a value without the field.
   */
  public readonly past: FilePast;
  /**
   * Creates a file change.
   * @param path The recorded path.
   * @param kind The recorded change kind.
   * @param lines Immutable parsed lines retained by this instance.
   * @param earlierPaths The paths the file had before, from the one it started at; none by default.
   * @param past What the row must remember to join with the rows of other replies; a plain past by default.
   */
  public constructor(path: string, kind: string, lines: readonly DiffLine[], earlierPaths?: readonly string[], past?: FilePast | null);
  /**
   * The path the file started at: the first of its earlier paths, or its own path when it never moved.
   */
  public get startPath(): string;
  /**
   * Whether the file only moved away and came back, so a list of changed files leaves it out. Such a row still tells which files it replaced.
   */
  public get isBackInPlace(): boolean;
  /**
   * The count of added lines.
   */
  public get additions(): number;
  /**
   * The count of removed lines.
   */
  public get deletions(): number;
  /**
   * Whether any line is content rather than metadata.
   */
  public get hasDiff(): boolean;
}

/**
 * A file row without diff content, suitable for paged history.
 */
export declare class FileChangeSummary {
  /**
   * The nonblank recorded file path; for a moved file, the last one.
   */
  public readonly path: string;
  /**
   * The recorded change kind.
   */
  public readonly kind: string;
  /**
   * The number of added lines.
   */
  public readonly additions: number;
  /**
   * The number of removed lines.
   */
  public readonly deletions: number;
  /**
   * Whether full diff content can be expanded.
   */
  public readonly hasDiff: boolean;
  /**
   * Whether the reply's commands only sent their own output to the file, such as a log a redirect or `tee` wrote; the Activity panel
   * leaves such a file out and the Changes panel keeps it. A value without the field reads as false.
   */
  public readonly commandOutput: boolean;
  /**
   * The paths the file had before, from the one it started at; empty for a file that never moved, and for a value without the field.
   */
  public readonly earlierPaths: readonly string[];
  /**
   * What the row must remember to join with the rows of other replies; a plain past for a value without the field.
   */
  public readonly past: FilePast;
  /**
   * Creates a file summary.
   * @param path Nonblank path.
   * @param kind Change kind.
   * @param additions Nonnegative integer count.
   * @param deletions Nonnegative integer count.
   * @param hasDiff Whether diff content exists.
   * @param commandOutput Whether the file is only a command's own output; false by default.
   * @param earlierPaths The paths the file had before, from the one it started at; none by default.
   * @param past What the row must remember to join with the rows of other replies; a plain past by default.
   * @throws ArgumentException When path is blank.
   * @throws ArgumentOutOfRangeException When a count is invalid.
   */
  public constructor(path: string, kind: string, additions: number, deletions: number, hasDiff: boolean, commandOutput?: boolean,
    earlierPaths?: readonly string[], past?: FilePast | null);
  /**
   * The path the file started at: the first of its earlier paths, or its own path when it never moved.
   */
  public get startPath(): string;
  /**
   * Whether the file only moved away and came back, so a list of changed files leaves it out. Such a row still tells which files it replaced.
   */
  public get isBackInPlace(): boolean;
  /**
   * Summarizes a parsed change without retaining its lines.
   * @param edit The parsed change.
   * @param commandOutput Whether the file is only a command's own output; false by default.
   * @returns The summary.
   */
  public static fromEdit(edit: FileEdit, commandOutput?: boolean): FileChangeSummary;
  /**
   * Reads a wire value and validates its fields.
   * @param value The untrusted JSON value.
   * @param path Optional diagnostic JSON path.
   * @returns The parsed FileChangeSummary.
   * @throws JsonException When a field has the wrong type or is missing.
   */
  public static fromJson(value: unknown, path?: string): FileChangeSummary;
  /**
   * Serializes this value.
   * @returns A new plain JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * One file followed through its changes, whatever moved it, as one row of a list of changed files.
 */
export declare class FileTrail<T extends FileEdit | FileChangeSummary> {
  /**
   * The path the file ended at.
   */
  public readonly path: string;
  /**
   * What happened to the file over all its changes: `add`, `delete`, `move` when it ended at another path than it started at, or `update`.
   */
  public readonly kind: string;
  /**
   * The paths the file had before, from the one it started at; empty for a file that never moved.
   */
  public readonly earlierPaths: readonly string[];
  /**
   * The file's changes, in their order.
   */
  public readonly changes: readonly T[];
  /**
   * The changes whose lines count: all of them, but those a working tree's whole diff took the place of.
   */
  public readonly counted: readonly T[];
  /**
   * What the row must remember to join with the rows of other replies.
   */
  public readonly past: FilePast;
  /**
   * Creates a followed file.
   * @param path The path it ended at.
   * @param kind What happened to it.
   * @param earlierPaths The paths it had before, from the one it started at.
   * @param changes Its changes, in their order.
   * @param counted Its changes whose lines count.
   * @param past What the row must remember to join with the rows of other replies.
   */
  public constructor(path: string, kind: string, earlierPaths: readonly string[], changes: readonly T[], counted: readonly T[], past: FilePast);
}

/**
 * The payload of `PlansCleared` and the result of `PlanClearFinished`: the replies whose plans a
 * chat's Plan panel stopped showing. The replies and their plans stay in the chat.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PlansClearedPayload {
  /**
   * The `Chat` id.
   */
  public readonly chatId: string;
  /**
   * When the clear ran, as an ISO 8601 time.
   */
  public readonly clearedAt: string;
  /**
   * The ids of the replies whose plans the Plan panel no longer shows, possibly none.
   */
  public readonly messageIds: readonly string[];

  /**
   * Initializes the payload.
   * @param chatId The `Chat` id.
   * @param clearedAt When the clear ran.
   * @param messageIds The cleared replies' ids, copied on construction.
   * @throws ArgumentException when `chatId`, `clearedAt` or one of `messageIds` is blank.
   */
  public constructor(chatId: string, clearedAt: string, messageIds: readonly string[]);

  /**
   * Reads the payload from untrusted JSON.
   * @param value The untrusted value, expected to carry `chatId`, `clearedAt`, `messageIds`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The payload.
   * @throws JsonException when a field is missing or invalid; the exception names the field's
   * path.
   */
  public static fromJson(value: unknown, path?: string): PlansClearedPayload;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `chatId`, `clearedAt`, `messageIds`.
   */
  public toJson(): JsonObject;
}

/**
 * A lightweight reply projection. Preview details contain only first-line titles (at most 512 characters) and tool identity metadata, never output, diffs, or image data. This is not a complete message snapshot.
 */
export declare class ReplySummary {
  /**
   * Message metadata and title-only non-text details.
   */
  public readonly preview: Message;
  /**
   * File rows and counts without diff bodies.
   */
  public readonly files: readonly FileChangeSummary[];
  /**
   * Whether the reply's plan was cleared from the Plan panel by `PlanClearFinished` and the reply has
   * no newer plan since; the reply and its plan still show in the chat.
   */
  public readonly planCleared: boolean;
  /**
   * Whether the reply's plan is unfinished, as `ReplyPlan.isUnfinished` says, and a later reply of the same teammate in the same chat has a plan,
   * which takes its place in the Plan panel; the reply and its plan still show in the chat.
   */
  public readonly planSuperseded: boolean;
  /**
   * Creates a summary from already projected fields.
   * @param preview The title-only message projection.
   * @param files File summaries, copied on construction.
   * @param planCleared Whether the reply's plan was cleared from the Plan panel; false by default.
   * @param planSuperseded Whether a later plan of the same teammate took the reply's unfinished plan's place in the Plan panel; false by default.
   */
  public constructor(preview: Message, files: readonly FileChangeSummary[], planCleared?: boolean, planSuperseded?: boolean);
  /**
   * Tests whether this reply has content for a panel. A plan isn't activity, and neither is a cancelled reply's note with one of `Resources.cancelledReplyNotes`;
   * a reply belongs in the Plan panel when `ReplyPlan.ofDetails` finds a plan in it and its plan is neither cleared nor superseded, and in the SubAgents panel when one of its own details is a sub-agent.
   * @param panel The requested panel.
   * @returns Whether the reply belongs in that panel.
   */
  public matches(panel: ReplyPanel): boolean;
  /**
   * Projects one message without retaining its output or diff bodies; a plan or sub-agent detail is kept whole, so the Plan and SubAgents panels show it without another request.
   * A sub-agent's own details are left out of the preview, so they count in no panel but Changes, which counts every file change of the reply.
   * @param message The complete source message.
   * @param planCleared Whether the reply's plan was cleared from the Plan panel; false by default.
   * @param planSuperseded Whether a later plan of the same teammate took the reply's unfinished plan's place in the Plan panel; false by default.
   * @returns A lightweight summary.
   */
  public static fromMessage(message: Message, planCleared?: boolean, planSuperseded?: boolean): ReplySummary;
  /**
   * Reads a wire value and validates its fields.
   * @param value The untrusted JSON value.
   * @param path Optional diagnostic JSON path.
   * @returns The parsed ReplySummary.
   * @throws JsonException When a field has the wrong type or is missing.
   */
  public static fromJson(value: unknown, path?: string): ReplySummary;
  /**
   * Serializes this value.
   * @returns A new plain JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * A page of matching provider reply summaries, newest first; cursors are message sequences.
 */
export declare class ReplyPage {
  /**
   * The summaries in descending sequence order.
   */
  public readonly replies: readonly ReplySummary[];
  /**
   * Whether older matching replies exist.
   */
  public readonly hasEarlier: boolean;
  /**
   * Whether newer matching replies exist.
   */
  public readonly hasLater: boolean;
  /**
   * Whether any reply of the chat ran a command, for a page of the Changes panel; false for the other panels and when the value lacks it.
   */
  public readonly ranCommands: boolean;
  /**
   * Whether the damaged database kept a message in the part of the chat this page covers from being read, so a reply may be missing; false when
   * the value lacks it.
   */
  public readonly hasUnreadable: boolean;
  /**
   * Creates a page.
   * @param replies Summaries in descending sequence order, copied on construction.
   * @param hasEarlier Whether older matching replies exist.
   * @param hasLater Whether newer matching replies exist.
   * @param ranCommands Whether any reply of the chat ran a command.
   * @param hasUnreadable Whether a message couldn't be read, so a reply may be missing.
   */
  public constructor(replies: readonly ReplySummary[], hasEarlier: boolean, hasLater: boolean, ranCommands?: boolean, hasUnreadable?: boolean);
  /**
   * Reads a wire value and validates its fields.
   * @param value The untrusted JSON value.
   * @param path Optional diagnostic JSON path.
   * @returns The parsed ReplyPage.
   * @throws JsonException When a field has the wrong type or is missing.
   */
  public static fromJson(value: unknown, path?: string): ReplyPage;
  /**
   * Serializes this value.
   * @returns A new plain JSON object.
   */
  public toJson(): JsonObject;
}

/**
 * Reads a finished reply that holds nothing but text and thinking, to tell a background task's reply that says nothing.
 */
export declare class PlainReplyReader {
  /**
   * Reads the text of a reply that has nothing else to show: no steps, files, attachments or notes a person reads.
   * @param message The recorded reply.
   * @returns Its texts joined, without the space around them, empty when it has none; `null` when it isn't such a reply or didn't complete.
   */
  public textOf(message: Message): string | null;
  /**
   * Tells whether a reply says nothing and has nothing else to show.
   * @param message The recorded reply.
   * @param emptyTexts The texts that count as none.
   * @param hasMore Whether the chat shows something with the reply that its message doesn't hold: a question, a permission or a message sent
   * into it.
   * @returns Whether it says nothing; `false` when `hasMore` is `true`.
   */
  public saysNothing(message: Message, emptyTexts: ReadonlySet<string>, hasMore: boolean): boolean;
  /**
   * Tells whether the end of a background task started the reply and it says nothing, so the chat doesn't show it.
   * @param message The recorded reply.
   * @param emptyTexts The texts that count as none.
   * @param hasMore Whether the chat shows something with the reply that its message doesn't hold, as for `saysNothing`.
   * @returns Whether it is such a reply; `false` for one whose note names what the task sent, since that shows.
   */
  public isQuietWake(message: Message, emptyTexts: ReadonlySet<string>, hasMore: boolean): boolean;
}

/**
 * What a picture's own header says: its kind, its size in pixels as it displays, and how dense its pixels are.
 */
export declare class ImageHeader {
  /**
   * `image/png`, `image/gif`, `image/jpeg` or `image/webp`, read from the bytes.
   */
  public readonly mediaType: string;
  /**
   * The width in pixels, as it displays.
   */
  public readonly width: number;
  /**
   * The height in pixels, as it displays.
   */
  public readonly height: number;
  /**
   * The pixels for each CSS pixel, or null when the file gives no density that makes sense.
   */
  public readonly density: number | null;
  /**
   * Initializes the header.
   * @param mediaType The picture's kind.
   * @param width The width in pixels.
   * @param height The height in pixels.
   * @param density The pixels for each CSS pixel; defaults to null.
   */
  public constructor(mediaType: string, width: number, height: number, density?: number | null);
  /**
   * The width the picture shows at, in CSS pixels: its pixels divided by its density, or its pixels without one.
   */
  public get shownWidth(): number;
  /**
   * The height the picture shows at, in CSS pixels.
   */
  public get shownHeight(): number;
}

/**
 * Reads the header of a PNG, GIF, JPEG or WebP picture: its size as a browser displays it, which a JPEG's first EXIF block and a PNG's one before
 * its pixels can turn a quarter and a WebP's never does, and its density, from a PNG's `pHYs` chunk, a JPEG's EXIF or JFIF resolution, or a WebP's EXIF resolution. 72 dots per inch is one pixel for
 * each CSS pixel and 144 is two; up to 100 counts as one, since 96 is also used for a normal screen. A density under 72, over 288, or
 * different across and down counts as none, and so does one that is cut, goes past the bounds it gives, or has a value of another type or
 * count.
 */
export declare class ImageHeaderReader {
  /**
   * Reads the header. It looks at no more than 256 segments and 128 EXIF entries, in all of the picture's EXIF blocks together, so a
   * picture from anywhere takes a bounded time.
   * @param bytes Reads a length of bytes at an offset of the file; fewer bytes, or none, past its end.
   * @returns The header, without a density when the file gives none that makes sense, or null when the part that gives the size is cut,
   * wrong or zero, or the file is of another kind.
   */
  public static read(bytes: (offset: number, length: number) => Uint8Array): ImageHeader | null;
  /**
   * Reads the header of a picture held as base64, decoding only the parts it looks at.
   * @param data The picture's bytes in base64.
   * @returns The header, or null as `read` gives it and when a part it looks at isn't base64.
   */
  public static readBase64(data: string): ImageHeader | null;
}

/**
 * Finds the image files a reply wrote in its project: the PNG, JPEG, GIF, WebP and SVG files its file changes add or update, leaving out
 * generated images and their stored copies; an image a step only names is never counted as written, since it may be one an earlier reply
 * wrote. When the reply's evidence is partial, it also lists the absolute image paths its tool steps name that its changes don't hold,
 * leaving out every path a read, search or listing step names: one whose payload is marked read-only or names a reading tool, and a
 * tool result for such a step, linked by its tool use id. A path counts as in the
 * project folder when it starts with the folder's path, compared without regard to slashes, and to case only when the folder is a
 * Windows path, one with a drive letter or backslashes, and has no `..` segment; Core checks the real path when it reads the file.
 */
export declare class WrittenImageReader {
  /**
   * Lists a reply's written image files.
   * @param message The recorded reply.
   * @param rootPath The chat's project folder.
   * @returns The paths, as the reply records them, in their first-seen order, each file once whatever its slashes, and its case in a
   * Windows folder.
   */
  public pathsOf(message: Message, rootPath: string): readonly string[];
  /**
   * Lists the written image files a reply chose to show: those its own write tools wrote, leaving out files only TeamRun's compare of
   * the folder found, such as a checkout's, a build's or a script's, and those of a write that was denied, failed or didn't finish.
   * @param message The recorded reply.
   * @param rootPath The chat's project folder.
   * @returns The paths, as the reply records them, in their first-seen order, each file once.
   */
  public shownPathsOf(message: Message, rootPath: string): readonly string[];
  /**
   * Lists the image files a reply's tool steps name but its changes don't hold, when a note marks its evidence partial, so the reply can say
   * it may have written images it can't show.
   * @param message The recorded reply.
   * @param rootPath The chat's project folder.
   * @returns The paths, as the steps name them, in their first-seen order, each file once; empty when the reply's evidence is complete.
   */
  public unconfirmedPathsOf(message: Message, rootPath: string): readonly string[];
  /**
   * Lists the image files in the project a reply's tool steps name, leaving out those its read, search or listing steps name, its generated images and the
   * images its Markdown draws, whether or not it wrote them.
   * @param message The recorded reply.
   * @param rootPath The chat's project folder.
   * @returns The paths, as the steps name them, in their first-seen order, each file once.
   */
  public namedPathsOf(message: Message, rootPath: string): readonly string[];
  /**
   * Lists the image files a reply's Markdown draws, which `pathsOf` leaves out: each `![alt](src)` and each reference definition
   * in its details' texts outside code spans, fenced code blocks and indented code blocks, with its backslash escapes removed, whose address
   * `markdownImagePathOf` takes.
   * @param message The recorded reply.
   * @param rootPath The chat's project folder.
   * @returns The paths `markdownImagePathOf` gives, in their first-seen order, each once, so a reader asks for any path a Markdown view's
   * address gives exactly as it is listed.
   */
  public markdownImagePathsOf(message: Message, rootPath: string): readonly string[];
  /**
   * Lists the addresses a reply's Markdown draws images from: each `![alt](src)` and each reference definition in its details' texts
   * outside code spans, fenced code blocks and indented code blocks, with its backslash escapes removed and its ends trimmed, not decoded.
   * Of a text longer than 1,000,000 characters, only its whole words within that length are read.
   * @param message The recorded reply.
   * @returns The addresses in their first-seen order, each once, whatever they name: a file, a `data:` URL or a web address.
   */
  public markdownImageSourcesOf(message: Message): readonly string[];
  /**
   * Finds the image file a Markdown image's address names in the project, without reading it.
   * @param source The address as the Markdown wrote it, or percent-encoded, which is decoded once.
   * @param rootPath The chat's project folder.
   * @returns The absolute path, the address itself when it is absolute, or else joined to the project folder with its separator,
   * when it ends in a PNG, JPEG, GIF, WebP or SVG extension and stays inside the project folder; `null` for any address with a
   * scheme, such as `http:`, `data:` or `javascript:`, a network path, a control character, or a `..` that leaves the folder.
   */
  public markdownImagePathOf(source: string, rootPath: string): string | null;
  /**
   * Lists the image files a reply's Markdown draws from any of the chat's folders, as `markdownImagePathsOf` lists those of one folder.
   * @param message The recorded reply.
   * @param rootPath The chat's project folder.
   * @param otherFolders The absolute paths of the chat's other folders: its extra folders and its scratch folder.
   * @returns The paths `markdownImagePathIn` gives, in their first-seen order, each once.
   */
  public markdownImagePathsIn(message: Message, rootPath: string, otherFolders: readonly string[]): readonly string[];
  /**
   * Finds the image file a Markdown image's address names in any of the chat's folders, without reading it.
   * @param source The address as the Markdown wrote it, or percent-encoded, which is decoded once.
   * @param rootPath The chat's project folder, the only one a relative address is joined to.
   * @param otherFolders The absolute paths of the chat's other folders: its extra folders and its scratch folder.
   * @returns The absolute path, as `markdownImagePathOf` gives it for the first of these folders that holds it, or with its `..` segments
   * followed when they lead into one of them; otherwise `null`.
   */
  public markdownImagePathIn(source: string, rootPath: string, otherFolders: readonly string[]): string | null;
  /**
   * Finds the local image file a Markdown image's address names outside every one of the chat's folders, without reading it, so a
   * reader can say why it doesn't show.
   * @param source The address as the Markdown wrote it, or percent-encoded, which is decoded once.
   * @param rootPath The chat's project folder, which a relative address is joined to.
   * @param otherFolders The absolute paths of the chat's other folders: its extra folders and its scratch folder.
   * @returns The path, the address itself when it is absolute, or else joined to the project folder, when it ends in a PNG, JPEG, GIF,
   * WebP or SVG extension and leads outside the folders once its `..` segments are followed; `null` for one inside them, any address with
   * a scheme, such as `http:`, and one with a control character.
   */
  public outsideMarkdownImagePathOf(source: string, rootPath: string, otherFolders: readonly string[]): string | null;
  /**
   * Lists the image files a reply's Markdown links to, such as `[chart](out/chart.png)`: each link and each reference definition in its
   * details' texts outside code spans, fenced code blocks and indented code blocks, with its backslash escapes removed and decoded once, whose target
   * `linkedPathOf` takes and that ends in a PNG, JPEG, GIF, WebP or SVG extension.
   * @param message The recorded reply.
   * @param rootPath The chat's project folder.
   * @returns The paths `linkedPathOf` gives, in their first-seen order, each once, so a reader asks for a linked image exactly as it is listed.
   */
  public markdownLinkImagePathsOf(message: Message, rootPath: string): readonly string[];
  /**
   * Finds the file a Markdown link's target names in the project, without reading it.
   * @param target The target as a Markdown view gives it, already decoded; a line suffix such as `:42`, `:42:7` or `#L42-L50` is left out,
   * and a slash before a drive, as in `/C:/a.txt`, is dropped.
   * @param rootPath The chat's project folder.
   * @returns The absolute path, the target itself when it is absolute, or else joined to the project folder with its separator, when it
   * stays inside the project folder; `null` for an empty target, any target with a scheme, a network path, a control character, or a `..`
   * that leaves the folder.
   */
  public linkedPathOf(target: string, rootPath: string): string | null;
  /**
   * Tells whether a link's or code span's target names exactly a given file, not just another file with its name.
   * @param target The target as the text gives it, before decoding; a line suffix is left out and a slash before a drive is dropped,
   * as `linkedPathOf` does.
   * @param path The file's path, relative to the project folder or absolute.
   * @param rootPath The chat's project folder.
   * @returns Whether both lead to the same file once joined to the project folder and their `..` segments are followed, whatever their
   * slashes, and their case in a Windows folder; `false` when the path or the project folder is missing.
   */
  public isSameFile(target: string, path: string | null, rootPath: string | null): boolean;
  /**
   * Finds the local file a Markdown link's target names by its absolute path, inside a project or not, without reading it.
   * @param target The target as a Markdown view gives it, already decoded; a line suffix is left out and a slash before a drive is dropped,
   * as `linkedPathOf` does.
   * @returns The absolute path, such as `C:/Users/a/x.png` for `/C:/Users/a/x.png`; `null` for a relative path, any target with a scheme,
   * a network path or a control character.
   */
  public localPathOf(target: string): string | null;
  /**
   * Finds where a generated image was saved in the project.
   * @param detail A detail of the reply.
   * @param rootPath The chat's project folder.
   * @returns The PNG, JPEG, GIF or WebP path the generated image's detail records it was saved to, as recorded, when it is in the
   * project folder as `pathsOf` counts it; otherwise `null`, as for any other detail.
   */
  public generatedPathOf(detail: MessageDetail, rootPath: string): string | null;
  /**
   * Finds TeamRun's own stored copy of a generated image.
   * @param detail A detail of the reply.
   * @returns The PNG, JPEG, GIF or WebP path of the copy Core stored for the generated image's detail, as recorded; otherwise `null`,
   * as for any other detail.
   */
  public storedPathOf(detail: MessageDetail): string | null;
}

/**
 * A part of a reply: its steps up to a message that was sent into it while it ran, or up to its end.
 */
export declare class ReplyPart {
  /**
   * The part's steps, in the reply's order; empty when the reply recorded none between two messages.
   */
  public readonly details: readonly MessageDetail[];
  /**
   * The message that came in after these steps, or `null` for the reply's last part.
   */
  public readonly steer: Message | null;

  /**
   * Creates a part of a reply.
   * @param details The part's steps.
   * @param steer The message that came in after them, or `null` for the last part.
   */
  public constructor(details: readonly MessageDetail[], steer: Message | null);
}

/**
 * Tells which messages after a plan leave it waiting for the person's approval.
 */
export declare class PlanWait {
  /**
   * Reads whether a plan still waits after a message: one that was sent into the reply that wrote the plan, the waiting reply whose message
   * that reply read, or TeamRun's own line about settings changed in the chat, a compacted session, a teammate that went ahead or the reset
   * of another teammate's session. The reset of its own teammate's session, another reply and any other message end the wait.
   * @param message A message that stands after the plan's reply.
   * @param plan The reply whose plan waits.
   */
  public static goesOnAfter(message: Message, plan: Message): boolean;
}

/**
 * Divides a reply where messages were sent into it while it ran.
 */
export declare class ReplyDivision {
  /**
   * Reads which reply a message was sent into.
   * @param message The recorded message.
   * @returns The reply's id, or `null` for a message that wasn't sent into a running reply.
   */
  public static steeredIntoOf(message: Message): string | null;
  /**
   * Reads when a message went into the reply.
   * @param steer A message that was sent into a running reply.
   * @returns The time, in ISO 8601; the message's own time when it wasn't sent into a reply.
   */
  public static steeredAtOf(steer: Message): string;
  /**
   * Divides a reply at the messages that were sent into it. A part ends before the reply's first step of its own, not a sub-agent's, that
   * began after the message went in, so a text the reply was still writing then stays whole above the message.
   * @param reply The recorded reply.
   * @param messages The chat's messages to look for them in; the ones sent into another reply, or into none, are passed over.
   * @returns One part for each message, in the messages' order, and the part after the last; one part with every step without such a message.
   */
  public static partsOf(reply: Message, messages: readonly Message[]): readonly ReplyPart[];
}

/**
 * Tells which message started a reply, and whether that message came from another chat.
 */
export declare class ReplyStartReader {
  /**
   * Tells whether a message came from another chat: a teammate sent it there, or it brings the replies to a message this chat sent.
   * @param message The recorded message.
   * @returns Whether it did; `false` for a reply, the person's message, also from outside, one sent into a running reply and the end of a
   * background task.
   */
  public isFromAnotherChat(message: Message): boolean;
  /**
   * Reads the message that led to this one.
   * @param message The recorded message.
   * @returns For a reply, the id of the message it answers, or of the reply whose background task started it; for the message that brings a
   * background task's end, the id of the reply that started the task; `null` for any other.
   */
  public sourceIdOf(message: Message): string | null;
}

/**
 * Interprets recorded file-change lists, as Codex and Grok replies record them, and Claude Edit, MultiEdit, Write, and NotebookEdit
 * payloads consistently for full diffs and summaries. A NotebookEdit changes the notebook its `notebook_path` names, and its cell's
 * new source counts as the added lines, except when it deletes the cell. A change's kind is a plain kind, or Codex's `{ type, move_path }` object or its JSON
 * text, read as `add`, `delete`, `update`, or `move` for an update with a `move_path`; an unreadable kind is `update`. Codex sends a
 * new or deleted file's content where a unified diff would be, so in a list with neither ACP's `tool` nor TeamRun's working-tree
 * `source` beside it, that content counts as the file's added or removed lines, whatever its lines look like; every other list's
 * changes are read as diffs.
 * @remarks
 * A file is one row through its moves: at its last path, `move` when that isn't the path it started at, with the lines of all its changes. One
 * added and then moved is `add`, one moved away and back is `update`, or no row when no line changed, and a file added later at a path
 * another one left has its own row. A file moved onto another one takes that one's row in. A file deleted and
 * added again is `update`, and so is an added one that ends at the path of a file it replaced.
 */
export declare class FileChangeReader {
  /**
   * Parses and merges the changes of each file within one reply.
   * @param message The recorded message.
   * @returns Parsed file changes in their first-seen order; unsupported payloads are ignored.
   */
  public editsOf(message: Message): readonly FileEdit[];
  /**
   * Parses and merges the changes of each file within some of a reply's details.
   * @param details The recorded details, in order.
   * @returns Parsed file changes in their first-seen order; unsupported payloads are ignored.
   */
  public editsIn(details: readonly MessageDetail[]): readonly FileEdit[];
  /**
   * Finds where the files `editsIn` gives are and were. The lines of their changes are read only when a file seems to be back where it started, since
   * only they tell whether it changed.
   * @param details The recorded details, in order.
   * @returns Each file's earlier paths and then its last one, in the files' first-seen order.
   */
  public pathsIn(details: readonly MessageDetail[]): readonly string[];
  /**
   * Parses and merges the changes a reply's edited-files card lists: its edits, leaving out the working-tree changes of files its commands
   * only sent their own output to, such as a log a redirect or `tee` wrote.
   * @param message The recorded message.
   * @returns Parsed file changes in their first-seen order; unsupported payloads are ignored.
   */
  public editedFilesOf(message: Message): readonly FileEdit[];
  /**
   * The files `editedFilesOf` gives, and those that only moved away and came back, which `trailsOf` needs to know what they replaced.
   * @param message The recorded message.
   * @returns Parsed file changes in their first-seen order; unsupported payloads are ignored.
   */
  public followedFilesOf(message: Message): readonly FileEdit[];
  /**
   * Parses and merges the changes of the files a reply's commands only sent their own output to, the ones `editedFilesOf` leaves out.
   * @param message The recorded message.
   * @returns Parsed file changes in their first-seen order, as `editsOf` gives them.
   */
  public commandOutputsOf(message: Message): readonly FileEdit[];
  /**
   * Reads the lines a reply's changes to some of its files brought, for a later reply that made them one file.
   * @param message The recorded message.
   * @param paths The files' last paths in this reply, as `followedFilesOf` and `commandOutputsOf` give them.
   * @returns The lines of all these files together, in the order the reply changed them, not one file after another.
   */
  public linesOf(message: Message, paths: readonly string[]): readonly DiffLine[];
  /**
   * Follows each file through the edits of several replies, or their counts, by the rule `editsOf` follows within one reply.
   * @param replies Each reply's edits, or their counts, in the order the replies came; the changes of one reply apply together.
   * @param names Each reply's name, such as its id, which tells the files different replies wrote at one path apart; its place in the list by default.
   * @returns One trail per file in first-seen order; a Windows path matches in any case and with either separator.
   */
  public trailsOf<T extends FileEdit | FileChangeSummary>(replies: readonly (readonly T[])[],
    names?: readonly string[]): readonly FileTrail<T>[];
  /**
   * Tells whether two paths name the same file.
   * @param path A changed file's path.
   * @param other Another changed file's path.
   * @returns Whether they are the same file as in `editsOf`, so a Windows path matches in any case and with either separator.
   */
  public isSameFile(path: string, other: string): boolean;
  /**
   * Counts the changes a reply's edited-files card lists.
   * @param details The reply's whole recorded details, in order.
   * @returns The files `editedFilesOf` gives, then those `commandOutputsOf` gives, which are marked as command output.
   */
  public summariesIn(details: readonly MessageDetail[]): readonly FileChangeSummary[];
  /**
   * Finds the details a reply's changes are read from: the steps that changed a file, and the results that hold their patches.
   * @param details The recorded details, in order.
   * @param path The last path of the file whose changes to find, wherever it was then; `null`, the default, for every file.
   * @returns The details' sequence numbers, in order.
   */
  public sequencesOf(details: readonly MessageDetail[], path?: string | null): readonly number[];
  /**
   * Tells the details a reply's changes can be read from by their payload's fields alone, so the others needn't be read.
   * @param payload A recorded detail's payload.
   * @returns Whether it lists changes, holds a patch, or is a tool's call on a file.
   */
  public mayChangeFiles(payload: JsonValue): boolean;
}

/**
 * A new file's base64 bytes, or a reference to a previously saved attachment after rewind.
 * Exactly one of data and path is non-null. The runtime validates saved paths against its attachment store.
 */
export declare class AttachmentInput {
  /**
   * Original display filename; never used as a storage path.
   */
  public readonly name: string;
  /**
   * MIME type supplied by the client.
   */
  public readonly mediaType: string;
  /**
   * Canonical base64 bytes, or null when reusing a saved path. An empty string represents an empty file.
   */
  public readonly data: string | null;
  /**
   * Existing attachment-store path, or null for a new upload.
   */
  public readonly path: string | null;
  /**
   * The grant Noldova Desktop issued for a file the person chose, which the runtime part redeems to copy the file; null for bytes or a saved path.
   */
  public readonly grant: string | null;
  /**
   * Initializes an attachment source.
   * @param name Nonblank display filename.
   * @param mediaType Nonblank MIME type.
   * @param data Base64 bytes, or null for a saved file or a granted one.
   * @param path Nonblank saved path, or null for new bytes or a granted file.
   * @param grant Nonblank file grant, or null (the default) for new bytes or a saved file.
   * @throws ArgumentException when names are blank or not exactly one source is supplied.
   */
  public constructor(name: string, mediaType: string, data: string | null, path: string | null, grant?: string | null);
  /**
   * Decodes untrusted attachment input.
   * @param value Object containing name, mediaType, nullable data, nullable path and an optional nullable grant.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns Validated input; byte encoding, limits and filesystem access are checked by the runtime.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid source invariants.
   */
  public static fromJson(value: unknown, path?: string): AttachmentInput;
  /**
   * Encodes this input for a send request.
   * @returns The name, mediaType, data and path wire fields, and the grant when there is one.
   */
  public toJson(): JsonObject;
}

/**
 * Metadata for a durable file copied into TeamRun storage. History pages contain no file bytes.
 */
export declare class MessageAttachment {
  /**
   * Original display filename.
   */
  public readonly name: string;
  /**
   * MIME type of the file.
   */
  public readonly mediaType: string;
  /**
   * File size in bytes, a non-negative safe integer.
   */
  public readonly size: number;
  /**
   * Absolute local path to the saved copy.
   */
  public readonly path: string;
  /**
   * An image's width in pixels as it displays, read from its header when it was saved, or `null` when unknown,
   * as for any file that isn't an image, an image whose header couldn't be read, and records saved before sizes were stored.
   */
  public readonly width: number | null;
  /**
   * An image's height in pixels as it displays, or `null` exactly when `width` is.
   */
  public readonly height: number | null;
  /**
   * The size an image shows at, read from its header when it was saved, or `null` when unknown, as `width` is, and for records saved
   * before it was stored.
   */
  public readonly shownSize: ShownSize | null;
  /**
   * Initializes durable file metadata.
   * @param name Nonblank original filename.
   * @param mediaType Nonblank MIME type.
   * @param size Non-negative safe integer byte size.
   * @param path Nonblank saved file path.
   * @param width Positive safe integer width in pixels, or `null`, the default.
   * @param height Positive safe integer height in pixels, or `null`, the default; `null` exactly when `width` is.
   * @param shownSize Size the image shows at, or `null`, the default.
   * @throws ArgumentException when a string is blank, or when only one of width and height is given or either isn't a positive safe integer.
   * @throws ArgumentOutOfRangeException when size is invalid.
   */
  public constructor(name: string, mediaType: string, size: number, path: string, width?: number | null, height?: number | null,
    shownSize?: ShownSize | null);
  /**
   * Whether this is a PNG, JPEG, GIF or WebP image accepted as native provider input.
   */
  public get isImage(): boolean;
  /**
   * Decodes stored metadata.
   * @param value Object containing name, mediaType, size and path, and optionally width, height, shownWidth and shownHeight, which older records lack.
   * A shown width and height that aren't both usable are read as none.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns Validated metadata; does not access the filesystem.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException or ArgumentOutOfRangeException for invalid metadata.
   */
  public static fromJson(value: unknown, path?: string): MessageAttachment;
  /**
   * Encodes metadata without file bytes.
   * @returns The name, mediaType, size, path, width and height wire fields, and shownWidth and shownHeight when the shown size is known.
   */
  public toJson(): JsonObject;
}

/**
 * The bytes of one of a chat's saved attachments, as AttachmentRead returns them.
 */
export declare class AttachmentContent {
  /**
   * The file's name as attached.
   */
  public readonly name: string;
  /**
   * The file's media type.
   */
  public readonly mediaType: string;
  /**
   * The file's size in bytes.
   */
  public readonly size: number;
  /**
   * The file's bytes, base64 encoded.
   */
  public readonly data: string;
  /**
   * Initializes the content.
   * @param name Nonblank file name.
   * @param mediaType Nonblank media type.
   * @param size Nonnegative safe integer byte size.
   * @param data Base64 bytes; empty for an empty file.
   * @throws ArgumentException when the name or media type is blank.
   * @throws ArgumentOutOfRangeException when the size is not a nonnegative safe integer.
   */
  public constructor(name: string, mediaType: string, size: number, data: string);
  /**
   * Decodes the content.
   * @param value Object with name, mediaType, size and data.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The content.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException or ArgumentOutOfRangeException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): AttachmentContent;
  /**
   * Encodes the content.
   * @returns The name, mediaType, size and data wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * The size a picture shows at, in CSS pixels, stored beside the picture so its place can be kept before its file is read.
 */
export declare class ShownSize {
  /**
   * The width in CSS pixels.
   */
  public readonly width: number;
  /**
   * The height in CSS pixels.
   */
  public readonly height: number;
  /**
   * Initializes the size.
   * @param width Width above 0 and at most 65,535.
   * @param height Height above 0 and at most 65,535.
   * @throws ArgumentOutOfRangeException when the width or the height is outside those limits.
   */
  public constructor(width: number, height: number);
  /**
   * Takes the size from an image's header: its real size by its density, or one CSS pixel for each of its pixels without one.
   * @param header The header, or `null` when it couldn't be read.
   * @returns The size, or `null` without a header or when the header gives a size outside the limits.
   */
  public static ofHeader(header: ImageHeader | null): ShownSize | null;
  /**
   * Reads the size stored in a step's payload.
   * @param payload The payload, of any shape.
   * @returns The size, or `null` when the payload has none or has one that can't be used; never throws.
   */
  public static ofPayload(payload: JsonValue): ShownSize | null;
  /**
   * Reads a stored size.
   * @param width The stored width, of any type.
   * @param height The stored height, of any type.
   * @returns The size, or `null` unless both are numbers within the limits; never throws.
   */
  public static read(width: JsonValue, height: JsonValue): ShownSize | null;
  /**
   * Encodes the size.
   * @returns The shownWidth and shownHeight wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * The size one of a reply's pictures shows at, for a picture the reply links in its text or wrote in one of the chat's folders.
 */
export declare class PictureSize {
  /**
   * The picture's path, as `WrittenImageReader` gives it for the reply.
   */
  public readonly path: string;
  /**
   * The size it shows at.
   */
  public readonly size: ShownSize;
  /**
   * Initializes the entry.
   * @param path Nonblank path.
   * @param size The size.
   * @throws ArgumentException when the path is blank.
   */
  public constructor(path: string, size: ShownSize);
  /**
   * Reads a message's stored list.
   * @param value The stored value, of any shape.
   * @returns The entries that can be used, in order, and none when the value isn't a list; never throws.
   */
  public static readAll(value: JsonValue): readonly PictureSize[];
  /**
   * Encodes the entry.
   * @returns The path, shownWidth and shownHeight wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * A time that stands in a text TeamRun wrote, so whoever shows the text to a person can write it in the person's own format.
 * @remarks
 * The text keeps its own words for the time, in 24 hours, which the command line, a model and an earlier window read as they are.
 */
export declare class WrittenTime {
  /**
   * Where the time's words start in the text, in UTF-16 code units.
   */
  public readonly start: number;
  /**
   * The time's words in the text, with their preposition, such as `at 15:00` or `on Nov 12 at 15:00`.
   */
  public readonly text: string;
  /**
   * The time itself, in ISO form.
   */
  public readonly at: string;
  /**
   * Initializes the time.
   * @param start Where its words start.
   * @param text Its nonblank words.
   * @param at The time, in ISO form.
   * @throws ArgumentOutOfRangeException when the start isn't a non-negative integer; ArgumentException when the words are blank or the time
   * can't be read.
   */
  public constructor(start: number, text: string, at: string);
  /**
   * Reads the times of a detail's stored payload, or of a reply's stored ending.
   * @param payload The stored value, of any shape.
   * @returns The `times` that can be used, in order, and none when it holds no list of them; never throws.
   */
  public static ofPayload(payload: JsonValue): readonly WrittenTime[];
  /**
   * Writes a text's times in other words.
   * @param text The text.
   * @param times The times it holds.
   * @param write Gives a time's new words, with their preposition.
   * @returns The text, where a time whose words don't stand at its place, as in a text cut short, keeps what is there.
   */
  public static rewrite(text: string, times: readonly WrittenTime[], write: (time: WrittenTime) => string): string;
  /**
   * Tells whether the time's words stand at their place in a text.
   * @param text The text.
   * @returns True when they do.
   */
  public isIn(text: string): boolean;
  /**
   * Tells whether the time is on the same local day as another time.
   * @param day The other time, in ISO form.
   * @returns True on the same day.
   */
  public isOn(day: string): boolean;
  /**
   * Places the time in a longer text.
   * @param characters How many UTF-16 code units come before the text it stood in.
   * @returns The time at its new place.
   */
  public movedBy(characters: number): WrittenTime;
  /**
   * Encodes the time.
   * @returns The start, text and at wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * Shortens one of Noldova Desktop's date formats, so the window and the runtime write the same short date.
 */
export declare class ShortDatePattern {
  /**
   * Leaves the year and the weekday out of a date-and-time format, such as `MMM d, h:mm a` for `MMM d, yyyy, h:mm a`.
   * @param pattern The format.
   * @returns The short format, or `d MMM` when nothing is left.
   */
  public static dateTimeOf(pattern: string): string;
  /**
   * Leaves tokens out of a format, each with the text before it, or with the text after it when it has none before.
   * @param pattern The format.
   * @param dropped The tokens to leave out.
   * @returns The rest, in the format's order, or `d MMM` when no token is left.
   */
  public static without(pattern: string, dropped: readonly string[]): string;
}

/**
 * The grant of an attachment AttachmentShare shared with a window's page, which the window part turns into the file's address with
 * Noldova Desktop's `fileAddressOf`.
 */
export declare class AttachmentShare {
  /**
   * The share's grant, as Noldova Desktop drew it.
   */
  public readonly grant: string;
  /**
   * The width of a picture at the size it shows at, in CSS pixels: its real size by `ImageHeaderReader`, or one CSS pixel for each of its
   * pixels when its file gives no density. Null for another file and for a picture whose size can't be read.
   */
  public readonly shownWidth: number | null;
  /**
   * The height that goes with the width, or null with it.
   */
  public readonly shownHeight: number | null;
  /**
   * Initializes the share.
   * @param grant Nonblank grant.
   * @param shownWidth The width the picture shows at; defaults to null.
   * @param shownHeight The height the picture shows at; defaults to null.
   * @throws ArgumentException when the grant is blank, or only one of the width and the height is given.
   * @throws ArgumentOutOfRangeException when the width or the height isn't a positive finite number.
   */
  public constructor(grant: string, shownWidth?: number | null, shownHeight?: number | null);
  /**
   * Decodes the share.
   * @param value Object with grant and, for a picture, shownWidth and shownHeight.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The share.
   * @throws JsonException for a missing or incorrectly typed grant, or an incorrectly typed width or height.
   * @throws ArgumentException for a blank grant, or a width without a height.
   * @throws ArgumentOutOfRangeException for a width or a height that isn't positive.
   */
  public static fromJson(value: unknown, path?: string): AttachmentShare;
  /**
   * Encodes the share.
   * @returns The grant wire field, and the width's and the height's when there are some.
   */
  public toJson(): JsonObject;
}

/** An older backup that is kept because the database lacks something it has, or because it couldn't be compared. */
export declare class KeptBackup {
  /** What `DailyBackupLetGo` takes for it, or `null` when it couldn't be read or compared and so can't be let go. */
  public readonly id: string | null;
  /** When the backup was made, as an ISO 8601 time. */
  public readonly madeAt: string;
  /** Its size in bytes. */
  public readonly size: number;
  /** Its absolute path. */
  public readonly file: string;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the id is given but blank, or the time or the file is blank.
   * @throws ArgumentOutOfRangeException when the size is negative.
   */
  public constructor(id: string | null, madeAt: string, size: number, file: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromReader(reader: JsonReader): KeptBackup;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** The older backups the person let go. */
export declare class DailyBackupLetGoParams {
  /** The `KeptBackup.id` of each backup the question named. */
  public readonly backupIds: readonly string[];
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when an id is blank.
   */
  public constructor(backupIds: readonly string[]);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): DailyBackupLetGoParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/**
 * How the daily backup of TeamRun's database stands.
 */
export declare class DailyBackup {
  /** The newest daily backup that passed its check, or `null` when there is none. */
  public readonly file: string | null;
  /** When that backup was made, as an ISO 8601 time, or `null` when there is none. */
  public readonly madeAt: string | null;
  /** That backup's size in bytes, or `null` when there is none. */
  public readonly size: number | null;
  /** Why the last try since the app started made no backup, or why older ones are kept, in words for the person, or `null`. */
  public readonly problem: string | null;
  /** The older backups that are kept because the database lacks something they have, or because they couldn't be compared, the oldest first. */
  public readonly kept: readonly KeptBackup[];
  /** When the last backup was made, as an ISO 8601 time, while the kept ones leave no place for a newer one, or `null`. */
  public readonly stoppedSince: string | null;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the file, a time or the problem is given but blank.
   * @throws ArgumentOutOfRangeException when the size is negative.
   */
  public constructor(file: string | null, madeAt: string | null, size: number | null, problem: string | null, kept?: readonly KeptBackup[],
    stoppedSince?: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): DailyBackup;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/**
 * Where TeamRun keeps its data on this computer: its folder in the data directory, which the window and the command-line
 * client share, and its database there, with the person's home folder, which the window shortens paths with.
 */
export declare class DataFolder {
  /**
   * The absolute path of TeamRun's folder.
   */
  public readonly path: string;
  /**
   * The absolute path of TeamRun's database file in that folder.
   */
  public readonly databaseFile: string;
  /**
   * The absolute path of the person's home folder.
   */
  public readonly homeFolder: string;
  /**
   * Initializes the data folder.
   * @param path Nonblank folder path.
   * @param databaseFile Nonblank database file path.
   * @param homeFolder Nonblank home folder path.
   * @throws ArgumentException when a path is blank.
   */
  public constructor(path: string, databaseFile: string, homeFolder: string);
  /**
   * Decodes a data folder.
   * @param value Object with path, databaseFile and homeFolder.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The data folder; does not access the filesystem.
   * @throws JsonException for missing, blank or incorrectly typed fields.
   */
  public static fromJson(value: unknown, path?: string): DataFolder;
  /**
   * Encodes the data folder.
   * @returns The path, databaseFile and homeFolder wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * A chat's unsent draft as TeamRun's runtime part keeps it: its text and its files, each a copy the draft holds or a
 * message's saved attachment, by path, without bytes.
 */
export declare class Draft {
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * The text, which may be empty.
   */
  public readonly text: string;
  /**
   * The files that are still on disk, in their order; each path can be sent again as an `AttachmentInput`'s path.
   */
  public readonly attachments: readonly MessageAttachment[];
  /**
   * The names of the draft's files that are no longer on disk, which the draft left out.
   */
  public readonly missing: readonly string[];
  /**
   * The draft's revision, which each save and discard raises by one from 1, as does a read that settles an unanswered write, and which never
   * repeats for a chat.
   */
  public readonly revision: number;
  /**
   * When it was last saved, as an ISO 8601 timestamp.
   */
  public readonly updatedAt: string;
  /**
   * Initializes a draft.
   * @param chatId Nonblank chat id.
   * @param text The text.
   * @param attachments The files on disk.
   * @param missing The nonblank names of the files that are gone.
   * @param revision Positive safe integer revision.
   * @param updatedAt Nonblank timestamp.
   * @throws ArgumentException when a string is blank or the revision is not a positive safe integer.
   */
  public constructor(
    chatId: string, text: string, attachments: readonly MessageAttachment[], missing: readonly string[], revision: number, updatedAt: string);
  /**
   * Decodes a draft.
   * @param value Object with conversationId, text, attachments, missing, revision and updatedAt.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The draft; does not access the filesystem.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): Draft;
  /**
   * Reads the draft from a reader over an untrusted object.
   * @param reader The reader.
   * @returns The draft.
   * @throws JsonException for missing or incorrectly typed fields.
   */
  public static fromReader(reader: JsonReader): Draft;
  /**
   * Encodes the draft.
   * @returns The wire fields, without file bytes.
   */
  public toJson(): JsonObject;
}

/**
 * Names one save or discard of a draft: the window that sends it and an id no other write has.
 */
export declare class DraftWriteId {
  /**
   * Desktop's key of the window, which stays the same through its reloads and restarts.
   */
  public readonly windowKey: string;
  /**
   * The write's own id.
   */
  public readonly id: string;
  /**
   * Initializes the name.
   * @param windowKey Nonblank window key.
   * @param id Nonblank id, new for each write.
   * @throws ArgumentException when either is blank.
   */
  public constructor(windowKey: string, id: string);
  /**
   * Reads the name from a reader over an untrusted object.
   * @param reader The reader.
   * @returns The name.
   * @throws JsonException for missing, blank or incorrectly typed fields.
   */
  public static fromReader(reader: JsonReader): DraftWriteId;
  /**
   * Encodes the name.
   * @returns The windowKey and id wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * The last save or discard of a chat's draft that was applied for one window.
 */
export declare class DraftWrite {
  /**
   * The write's id, as the window sent it.
   */
  public readonly id: string;
  /**
   * The revision the write gave the draft.
   */
  public readonly revision: number;
  /**
   * The files as the write stored them, in the order the window sent them; none for a discard.
   */
  public readonly attachments: readonly MessageAttachment[];
  /**
   * Initializes the write.
   * @param id Nonblank id.
   * @param revision Positive safe integer revision.
   * @param attachments The stored files.
   * @throws ArgumentException when the id is blank or the revision is not a positive safe integer.
   */
  public constructor(id: string, revision: number, attachments: readonly MessageAttachment[]);
  /**
   * Decodes a write.
   * @param value Object with id, revision and attachments.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The write; does not access the filesystem.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): DraftWrite;
  /**
   * Reads the write from a reader over an untrusted object.
   * @param reader The reader.
   * @returns The write.
   * @throws JsonException for missing or incorrectly typed fields.
   */
  public static fromReader(reader: JsonReader): DraftWrite;
  /**
   * Encodes the write.
   * @returns The id, revision and attachments wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * What a window learns about a chat's draft in one read: the draft, its revision and the window's own last applied write, so a window that
 * lost an answer knows whether that write was applied.
 */
export declare class DraftState {
  /**
   * The draft's revision, which a discard raises too; 0 when it was never written.
   */
  public readonly revision: number;
  /**
   * The draft, or `null` when there is none.
   */
  public readonly draft: Draft | null;
  /**
   * The window's last applied write, or `null` when it has none.
   */
  public readonly lastWrite: DraftWrite | null;
  /**
   * Initializes the state.
   * @param revision Non-negative safe integer revision.
   * @param draft The draft, or `null`.
   * @param lastWrite The window's last applied write, or `null`.
   * @throws ArgumentException when the revision is not a non-negative safe integer.
   */
  public constructor(revision: number, draft: Draft | null, lastWrite: DraftWrite | null);
  /**
   * Decodes a state.
   * @param value Object with revision and a nullable draft and lastWrite.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The state; does not access the filesystem.
   * @throws JsonException for missing or incorrectly typed fields.
   * @throws ArgumentException for invalid values.
   */
  public static fromJson(value: unknown, path?: string): DraftState;
  /**
   * Encodes the state.
   * @returns The revision, draft and lastWrite wire fields.
   */
  public toJson(): JsonObject;
}

/**
 * One provider-discovered model; null capabilities are unknown, empty effort levels mean no choices.
 * Every effort level, default and name comes from the provider's own answer; TeamRun keeps no list
 * of its own.
 */
export declare class ProviderModel {
  /** The selectable provider model id. */
  public readonly id: string;
  /** Provider display label. */
  public readonly displayName: string;
  /** Provider description. */
  public readonly description: string;
  /** Reported effort choices; null when not advertised. */
  public readonly effortLevels: readonly string[] | null;
  /** Whether this row represents the provider default. */
  public readonly isDefault: boolean;
  /** Canonical model id when the provider resolves an alias. */
  public readonly resolvedModel: string | null;
  /** Image-input capability, or null when not reported. */
  public readonly supportsImages: boolean | null;
  /**
   * The effort level the provider's own list marks as the model's default, one of `effortLevels`, which the picker tags Recommended;
   * null when it names none. A turn with no effort chosen runs it unless `configuredEffort` names another.
   */
  public readonly defaultEffort: string | null;
  /** The provider's own names for some of `effortLevels` and for `configuredEffort`, by level, such as `Extra` for `xhigh`; empty when it names none. */
  public readonly effortNames: Readonly<Record<string, string>>;
  /** The speeds the provider offers for the model besides its standard one, such as fast mode; empty when it reports none. */
  public readonly speeds: readonly ProviderSpeed[];
  /** The id of the speed the provider uses when none is sent, one of `speeds`; null when that is its standard speed. */
  public readonly defaultSpeed: string | null;
  /** The context windows a teammate can choose for the model, from its presets to any size within its bounds; null when it offers no choice. */
  public readonly contextWindows: ProviderContextWindows | null;
  /**
   * Why the model can't be chosen, in the provider's words, such as the version it needs, or null when it can; the picker shows such a model,
   * not chosen, with its reason. Only a provider that reports one sets it, and the wire leaves it out when null.
   */
  public readonly unavailableReason: string | null;
  /**
   * The effort the provider's own configuration sets, which a turn with no effort chosen runs instead of `defaultEffort`, and which the
   * picker shows as selected then; it can be a level the model doesn't list, which the provider runs as it is. Null when the configuration
   * sets none, and the wire leaves it out then.
   */
  public readonly configuredEffort: string | null;
  /**
   * A short note for some of `effortLevels`, by level, that the effort menus show under the level's name, such as that a level can run for
   * hours; empty when there is none, and the wire leaves it out then.
   */
  public readonly effortNotes: Readonly<Record<string, string>>;
  /**
   * The provider's names for this model that can stand for a newer one after an update, such as `opus` for a row whose `id` is
   * `claude-opus-5-5`. A choice saved under one is saved again as `id`, so it keeps the version it showed. Empty when there is none, and the
   * wire leaves it out then.
   */
  public readonly movingIds: readonly string[];
  /**
   * Creates metadata and retains a copy of effort choices, names, notes, speeds and moving names.
   * @throws ArgumentException when the id, the display name, a level, a name, a note, the unavailable reason, the configured effort or a moving name is blank,
   * when the default isn't one of the effort levels, when a named level is neither one of them nor the configured effort, when a level with a note
   * isn't one of them, when two speeds share an id, or when the default speed isn't one of the speeds.
   */
  public constructor(id: string, displayName: string, description: string, effortLevels: readonly string[] | null,
    isDefault: boolean, resolvedModel: string | null, supportsImages: boolean | null, defaultEffort?: string | null,
    effortNames?: Readonly<Record<string, string>>, speeds?: readonly ProviderSpeed[], defaultSpeed?: string | null,
    contextWindows?: ProviderContextWindows | null, unavailableReason?: string | null, configuredEffort?: string | null,
    effortNotes?: Readonly<Record<string, string>>, movingIds?: readonly string[]);
  /** Reads validated wire metadata. */
  public static fromJson(value: unknown, path?: string): ProviderModel;
  /** Whether the id is an absolute file path, as a model server such as llama-server names its model. */
  public get isFile(): boolean;
  /**
   * Whether a model id is an absolute file path: it starts with `/`, a drive letter and `\` or `/`, or `\\`.
   * @param id The model id.
   */
  public static isFilePath(id: string): boolean;
  /**
   * The name to show for a model id: an absolute file path's last name, its trailing separators left off, without a model-file
   * extension from `Resources.modelFileExtensions`, such as `.gguf`, unless the name is only that; any other id, or a path with
   * no name, as it is.
   * @param id The model id.
   */
  public static nameOf(id: string): string;
  /**
   * The model a saved choice names: the row with that id, else a row other than the default's that matches it, else the default's row.
   * @param models The provider's listed models.
   * @param id The saved choice, or null for the provider default.
   */
  public static findIn(models: readonly ProviderModel[], id: string | null): ProviderModel | undefined;
  /**
   * The id to save for a choice: the exact id of the row that has it among its `movingIds`, else the choice as it is.
   * @param models The provider's listed models.
   * @param id The choice, or null for the provider default.
   */
  public static exactIdIn(models: readonly ProviderModel[], id: string | null): string | null;
  /** Matches a selected id, resolved alias, moving name, or null for the provider default. */
  public matches(id: string | null): boolean;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/**
 * What a provider reports of one of its own MCP servers without connecting to it, so reading it starts nothing of the person's.
 */
export declare enum OwnMcpServerState {
  /**
   * The provider's configuration names it and says nothing more without connecting.
   */
  Configured = "Configured",
  /**
   * The provider's configuration names it and has it on.
   */
  Enabled = "Enabled",
  /**
   * The provider's configuration names it and has it off.
   */
  Disabled = "Disabled",
  /**
   * The provider has it, and it waits for the person to sign in to it.
   */
  NeedsSignIn = "NeedsSignIn"
}

/**
 * One of a provider's own MCP servers, by name and state only: never a command, an address, a variable or a header.
 */
export declare class OwnMcpServer {
  /** The server's name in the provider's configuration. */
  public readonly name: string;
  /** What the provider reports of it without connecting. */
  public readonly state: OwnMcpServerState;

  /**
   * Initializes the server.
   * @param name The server's name.
   * @param state What the provider reports of it.
   * @throws ArgumentException when the name is blank.
   */
  public constructor(name: string, state: OwnMcpServerState);

  /**
   * Reads the server from untrusted JSON.
   * @param value The untrusted value, expected to carry `name` and `state`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The server.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): OwnMcpServer;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `name` and `state`.
   */
  public toJson(): JsonObject;
}

/**
 * A provider's own MCP servers, by name and state only.
 */
export declare class ProviderMcpServerList {
  /** The `Provider` id. */
  public readonly providerId: string;
  /** The servers, in the provider's configuration's order; `null` when the provider offers no list of them. */
  public readonly servers: readonly OwnMcpServer[] | null;

  /**
   * Initializes the list.
   * @param providerId The `Provider` id.
   * @param servers The servers, or `null` when the provider offers no list of them.
   * @throws ArgumentException when the id is blank.
   */
  public constructor(providerId: string, servers: readonly OwnMcpServer[] | null);

  /**
   * Reads the list from untrusted JSON.
   * @param value The untrusted value, expected to carry `providerId` and `servers`, an array of servers or `null`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The list.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): ProviderMcpServerList;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `providerId` and `servers`.
   */
  public toJson(): JsonObject;
}

/**
 * The context windows a provider lets a teammate choose for a model: its preset sizes, and the bounds any chosen size keeps to, in tokens.
 * A bound is set only when the provider reports it: with no reported maximum, any size is taken and the provider decides when a turn runs.
 * Claude takes 100K up to the window the SDK reports for the model, with no maximum until a reply reports one.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderContextWindows {
  /** The preset sizes offered by name, such as 200K, each within the bounds. */
  public readonly presets: readonly number[];
  /** The smallest size a teammate can choose, or `null` for none. */
  public readonly minimum: number | null;
  /** The largest size a teammate can choose, or `null` when the provider reports none, so the provider decides. */
  public readonly maximum: number | null;
  /** Whether the model reported its own window, so `maximum` names it. */
  public readonly reported: boolean;

  /**
   * Initializes a model's context windows.
   * @param presets The preset sizes, in tokens.
   * @param minimum The smallest size, in tokens, or `null` for none.
   * @param maximum The largest size, in tokens, or `null` for none.
   * @param reported Whether the model reported its own window.
   * @throws ArgumentException when a size isn't a positive whole number, the maximum is below the minimum, or a preset repeats or lies outside them.
   */
  public constructor(presets: readonly number[], minimum: number | null, maximum: number | null, reported: boolean);

  /**
   * Reads a model's context windows from untrusted JSON.
   * @param value Object with `presets`, `minimum`, `maximum` and `reported`.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The context windows.
   * @throws JsonException for missing or incorrectly typed fields; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ProviderContextWindows;

  /**
   * Whether a value is a size a context window can have: a positive whole number of tokens.
   * @param tokens The value.
   * @returns Whether it is a size.
   */
  public static isSize(tokens: number): boolean;

  /**
   * Names a size exactly, the way the presets are named: whole millions as `1M`, anything else in thousands, as `200K` or `2.048K`, so `parse` reads
   * the same size back.
   * @param tokens The size in tokens.
   * @returns The name.
   */
  public static nameOf(tokens: number): string;

  /**
   * Reads a size a person typed, in tokens or with `K` or `M` after it, such as `150000`, `300K` or `1.5M`, rounded to whole tokens.
   * @param text The typed size; spaces around it are ignored.
   * @returns The size in tokens, or `null` when the text isn't a size or comes to no whole token.
   */
  public static parse(text: string): number | null;

  /**
   * Whether a teammate can choose a size: a size within the bounds that are set.
   * @param tokens The size in tokens.
   * @returns Whether it is allowed.
   */
  public allows(tokens: number): boolean;

  /**
   * The largest size a teammate can choose that isn't above a size, such as one chosen for another model.
   * @param tokens The size in tokens.
   * @returns The size, or `null` when every size it allows is above it.
   */
  public largestUpTo(tokens: number): number | null;

  /**
   * Encodes the context windows.
   * @returns The object with `presets`, `minimum`, `maximum` and `reported`.
   */
  public toJson(): JsonObject;
}

/**
 * A speed a provider offers for a model besides its standard one, such as Claude's fast mode or a
 * Codex service tier: the provider's id, sent with a turn to ask for it, and the name and
 * description the provider gives it, when it gives them. TeamRun keeps no list of speeds of its own.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderSpeed {
  /** The provider's id for the speed, such as `priority`. */
  public readonly id: string;
  /** The provider's name for it, such as `Fast`; null when it names none. */
  public readonly name: string | null;
  /** The provider's description of it; null when it gives none. */
  public readonly description: string | null;

  /**
   * Initializes a provider speed.
   * @param id The provider's id for the speed.
   * @param name The provider's name for it; `null` by default.
   * @param description The provider's description of it; `null` by default.
   * @throws ArgumentException when the id is blank, or the name or description is blank rather than null.
   */
  public constructor(id: string, name?: string | null, description?: string | null);

  /**
   * Reads a provider speed from untrusted JSON.
   * @param value Object with `id` and the nullable `name` and `description`.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The speed.
   * @throws JsonException for missing or incorrectly typed fields; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ProviderSpeed;

  /**
   * Encodes the speed.
   * @returns The object with `id` and the nullable `name` and `description`.
   */
  public toJson(): JsonObject;
}

/**
 * A permission mode a provider offers, such as Claude's `acceptEdits` or a Codex sandbox and
 * approval pair: the id TeamRun sends with a turn to run the provider in it, the provider's name
 * for it, whether it lifts the provider's restrictions, and whether it only reads.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class ProviderMode {
  /** The id TeamRun sends for the mode, such as `acceptEdits`. */
  public readonly id: string;
  /** The provider's name for it, such as `Accept edits`. */
  public readonly name: string;
  /** The provider's description of it; null when it gives none. */
  public readonly description: string | null;
  /** Whether the mode runs without the provider's restrictions or approvals, such as Claude's `bypassPermissions`. */
  public readonly unrestricted: boolean;
  /** Whether the mode only reads and plans, changing nothing, such as Claude's `plan` or Codex's `read-only`; TeamRun's own tools that change anything are refused in it. */
  public readonly readOnly: boolean;
  /**
   * Whether the mode makes file edits without asking, such as Claude's `acceptEdits` or Codex's default; a hand-off to a teammate in such a mode
   * from one that asks before edits asks the person first.
   */
  public readonly editsUnasked: boolean;
  /**
   * Whether TeamRun knows the mode asks before file edits, such as Claude's `default`; a mode with none of these flags, such as a registry ACP agent's,
   * is one TeamRun doesn't know, and a hand-off into it asks the person first unless the sender's mode is unrestricted.
   */
  public readonly asksBeforeEdits: boolean;

  /**
   * Initializes a provider mode.
   * @param id The id TeamRun sends for the mode.
   * @param name The provider's name for it.
   * @param description The provider's description of it; `null` by default.
   * @param unrestricted Whether the mode lifts the provider's restrictions; `false` by default.
   * @param readOnly Whether the mode only reads and plans; `false` by default.
   * @param editsUnasked Whether the mode makes file edits without asking; `false` by default.
   * @param asksBeforeEdits Whether TeamRun knows the mode asks before file edits; `false` by default.
   * @throws ArgumentException when the id or name is blank, or the description is blank rather than null.
   */
  public constructor(id: string, name: string, description?: string | null, unrestricted?: boolean, readOnly?: boolean, editsUnasked?: boolean,
    asksBeforeEdits?: boolean);

  /**
   * Reads a provider mode from untrusted JSON.
   * @param value Object with `id`, `name`, the nullable `description`, `unrestricted` and `readOnly`, and the optional `editsUnasked` and
   *   `asksBeforeEdits`, each `false` when missing, as from a runtime older than them.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The mode.
   * @throws JsonException for missing or incorrectly typed fields; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ProviderMode;

  /**
   * Encodes the mode.
   * @returns The object with `id`, `name`, the nullable `description`, `unrestricted`, `readOnly`, `editsUnasked` and `asksBeforeEdits`.
   */
  public toJson(): JsonObject;
}

/** A provider's discovered models, with the sign-in state its same answer carries. */
export declare class ProviderModelList {
  /** The selectable models, in the provider's order. */
  public readonly models: readonly ProviderModel[];
  /** Whether the provider's answer says it is signed in; null when the answer doesn't tell. */
  public readonly signedIn: boolean | null;
  /** Whether a provider that lists its models answered signed in with none, so the listing reads as failed rather than as a provider that doesn't list. */
  public readonly empty: boolean;
  /** The name of the plan that limits the models to the provider's default, such as `Copilot Free`; null when no plan limits them. */
  public readonly planName: string | null;
  /** Whether the provider names its models only in a turn's session and the provider has had no such turn yet, so none are listed yet. */
  public readonly awaitsTurn: boolean;
  /** The permission modes the provider offers, in the provider's order; empty when it names none. */
  public readonly modes: readonly ProviderMode[];
  /** The id of the mode TeamRun runs the provider with when a teammate chooses none; null when the provider names no modes. */
  public readonly defaultMode: string | null;
  /**
   * Whether the provider's default model, run with no model chosen, takes any effort level a listed model offers, as Copilot's Auto does:
   * it keeps the chosen level and applies it to the model it picks when that model offers it. False for a provider that marks a default model or doesn't say.
   */
  public readonly defaultTakesListedEfforts: boolean;
  /** The id of the mode a plan-first turn starts in, one of `modes`; null when the provider has no plan mode. */
  public readonly planMode: string | null;
  /** Whether a read behind the list failed, so it isn't a reason to clear what was chosen from a full one. */
  public readonly partial: boolean;

  /**
   * @param models The selectable models.
   * @param signedIn Whether the provider is signed in, or null when its answer doesn't tell.
   * @param empty Whether the provider's list came back empty although it lists its models; defaults to false.
   * @param planName The plan that limits the models to the provider's default, or null; defaults to null.
   * @param awaitsTurn Whether the models are listed only after the provider's first turn, which hasn't run yet; defaults to false.
   * @param modes The permission modes the provider offers; empty by default.
   * @param defaultMode The id of the mode TeamRun runs the provider with by default, or null; defaults to null.
   * @param defaultTakesListedEfforts Whether the provider's default model takes any level a listed model offers; defaults to false.
   * @param planMode The id of the mode a plan-first turn starts in, or null; defaults to null.
   * @param partial Whether a read behind the list failed; defaults to false.
   * @throws ArgumentException when two modes share an id, or the default or plan mode isn't one of the modes.
   */
  public constructor(models: readonly ProviderModel[], signedIn: boolean | null, empty?: boolean, planName?: string | null, awaitsTurn?: boolean,
    modes?: readonly ProviderMode[], defaultMode?: string | null, defaultTakesListedEfforts?: boolean, planMode?: string | null, partial?: boolean);

  /**
   * Whether the answer says no model can reply before a sign-in: the provider says it is signed out, or it doesn't tell and offers none of the models
   * it lists by their sign-ins, as Pi does. False when the answer leaves it open.
   */
  public get saysSignedOut(): boolean;

  /**
   * Decodes the list.
   * @param value Object with `models`, the nullable `signedIn`, and the optional `empty`, `planName`, `awaitsTurn`, `modes`, `defaultMode`,
   * `defaultTakesListedEfforts` and `planMode`, which default to false, null, false, none, null, false and null.
   * @param path Diagnostic field path; defaults to the JSON root.
   * @returns The list.
   * @throws JsonException for missing or incorrectly typed fields; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): ProviderModelList;

  /**
   * Encodes the list.
   * @returns The object with `models`, the nullable `signedIn`, `empty`, the nullable `planName`, `awaitsTurn`, `modes`, the nullable `defaultMode` and
   * `defaultTakesListedEfforts`, and `planMode` only when named.
   */
  public toJson(): JsonObject;

  /**
   * Returns the list naming another plan mode.
   * @param planMode The id of the mode a plan-first turn starts in, or null.
   * @returns The list.
   * @throws ArgumentException when the plan mode isn't one of the modes.
   */
  public withPlanMode(planMode: string | null): ProviderModelList;
}

/** A durable named participant bound to a provider. */
export declare class Teammate {
  /** id. */
  public readonly id: string;
  /** The name at this record's creation or update. */
  public readonly name: string;
  /** Optional Markdown role instructions. */
  public readonly role: string | null;
  /** The bound provider id; a deleted provider makes the teammate unavailable. */
  public readonly providerId: string;
  /** The provider-owned harness for this stage. */
  public readonly harness: Harness;
  /** model. */
  public readonly model: string | null;
  /** effort. */
  public readonly effort: string | null;
  /** The id of the chosen speed, one of the model's `ProviderModel.speeds`, or `null` for the provider's default. */
  public readonly speed: string | null;
  /** The id of the chosen permission mode, one of the provider's `ProviderModelList.modes`, or `null` for TeamRun's default. */
  public readonly mode: string | null;
  /** The chosen context window in tokens, within the model's `ProviderModel.contextWindows`, or `null` for the provider's own window. */
  public readonly contextWindow: number | null;
  /** The teammates this one hands off to, in order, when its usage runs out as a turn starts; empty for Off. Each is named once, never itself. */
  public readonly usageHandOffs: readonly string[];
  /** Whether Sustain moves the teammate's turns to its next fallback entry with usage left when its account reaches a usage limit; false by default. */
  public readonly sustain: boolean;
  /** The ordered entries after the teammate's own account, model and effort, which is always Sustain's first entry; empty by default. */
  public readonly fallbacks: readonly TeammateFallback[];
  /** Whether, after the teammate's own entry, the entry whose usage resets soonest goes first rather than the list's order; true by default. */
  public readonly resetsSoonestFirst: boolean;
  /** The account, model and effort the teammate has as saved, on a copy `inChat` moved to the chat's provider; `null` otherwise, and never on the wire. */
  public readonly ownEntry: TeammateFallback | null;
  /**
   * Whether the teammate was made for one check, such as the command line's `live-check`: it never goes on in a chat the default teammate left;
   * false by default.
   */
  public readonly temporary: boolean;
  /**
   * With Sustain on, the entry its last turn on its own list ran on, where it stays until that account's usage is used up; `null` before its first such
   * turn, with Sustain off, and on a copy `inChat` moved to the chat's provider.
   */
  public readonly worksOn: TeammateFallback | null;
  /**
   * Whether the teammate was moved to `worksOn` by hand, so it stays there until that account's usage is used up, also on another kind of provider;
   * false by default, and without `worksOn`.
   */
  public readonly worksOnChosen: boolean;
  /** Usage reported for the latest question from another program, or null before any report. */
  public readonly askUsage: ReplyUsage | null;
  /** On a copy that follows an order of accounts, the teammate's own list, which comes after the order's accounts; else `null`. */
  public readonly ownList: SustainList | null;
  /** On a copy that follows an order of accounts, the provider ids of the order's accounts it doesn't go to by itself; else empty. */
  public readonly passedOver: readonly string[];
  /** created At. */
  public readonly createdAt: string;
  /** updated At. */
  public readonly updatedAt: string;
  /** Creates a validated immutable value. */
  public constructor(
    id: string,
    name: string,
    role: string | null,
    providerId: string,
    harness: Harness,
    model: string | null,
    effort: string | null,
    createdAt: string,
    updatedAt: string,
    speed?: string | null,
    mode?: string | null,
    contextWindow?: number | null,
    usageHandOffs?: readonly string[],
    sustain?: boolean,
    fallbacks?: readonly TeammateFallback[],
    resetsSoonestFirst?: boolean,
    ownEntry?: TeammateFallback | null,
    temporary?: boolean,
    worksOn?: TeammateFallback | null,
    worksOnChosen?: boolean,
    askUsage?: ReplyUsage | null,
    ownList?: SustainList | null,
    passedOver?: readonly string[]);
  /**
   * The entries Sustain may take after the teammate's first one: `fallbacks`, with `ownEntry` before them where the chat chose another provider; empty
   * while `fallbacks` is empty.
   */
  public get takeOvers(): readonly TeammateFallback[];
  /**
   * Returns the teammate working on another entry, with everything else, its `updatedAt` included, as it is.
   * @param entry The entry, or `null` for none.
   * @param isChosen Whether it was moved there by hand; false by default.
   */
  public withWorksOn(entry: TeammateFallback | null, isChosen?: boolean): Teammate;
  /** Reads a wire value and reports malformed fields at their JSON path; a value without `sustain`, `fallbacks`, `resetsSoonestFirst`, `temporary` or `worksOn` takes its default. */
  public static fromJson(value: unknown, path?: string): Teammate;
  /**
   * The wire fields of Sustain's settings, each only when it differs from its default: `sustain` when true, `fallbacks` when not empty and
   * `resetsSoonestFirst` when false.
   */
  public static sustainJson(sustain: boolean, fallbacks: readonly TeammateFallback[], resetsSoonestFirst: boolean): JsonObject;
  /**
   * Returns the teammate as it answers in a chat.
   * @param chosen The chat's own settings for the teammate, or `null` when it has none.
   * @returns The teammate itself on its own provider; on another one a copy with the chat's provider, model, effort and speed and no permission mode or
   * context window, and its own account, model and effort as `ownEntry`.
   */
  public inChat(chosen: ChatMemberSettings | null): Teammate;
  /**
   * Returns the teammate as it follows an order of accounts: on the account in use, with the order's other accounts before its own list, kept as `ownList`.
   * An entry of its list on an account of the order stays only with another model, which can have a limit of its own.
   * @param order The order, or `null` for none.
   * @param unread The provider ids of the accounts whose limits can't be read; none by default.
   * @param lacking The provider ids of the accounts that don't offer the teammate's model; none by default.
   * @returns The teammate itself when it doesn't follow the order.
   */
  public inOrder(order: AccountOrder | null, unread?: readonly string[], lacking?: readonly string[]): Teammate;
  /** Whether an entry is on an account of the order in `passedOver`; one of its own list never is. */
  public passesOver(entry: TeammateFallback): boolean;
  /**
   * The entries a teammate that follows an order can stay on when none has usage left, best first: the one it works on, its own, then the others,
   * without those it passes over.
   * @param own The teammate's own entry, with the chat's settings.
   */
  public restingEntries(own: TeammateFallback): readonly TeammateFallback[];
  /** Returns the entry of `ownList` with the same provider, model and effort, or `null` when there is none or the teammate follows no order. */
  public ownListEntry(entry: TeammateFallback | null): TeammateFallback | null;
  /** Whether the chat's settings name another provider than the teammate's own. */
  public isOnAnotherProvider(chosen: ChatMemberSettings | null): boolean;

  /** Whether an entry is the one it works on, with the same provider, model and effort, or `null` where it works on none yet. */
  public isWorkingOn(entry: TeammateFallback | null): boolean;
  /**
   * Returns the model, effort and speed the teammate's replies in a chat run with.
   * @param chosen The chat's own settings for the teammate, or `null` when it has none.
   * @returns The chat's settings with each one left out filled from the teammate's own, or as they are on another provider; `null` is the provider's or the
   * model's default.
   */
  public settingsWith(chosen: ChatMemberSettings | null): ChatMemberSettings;
  /** Returns the wire representation, with Sustain's fields as `sustainJson` gives them. */
  public toJson(): JsonObject;
}

/** How a teammate uses a provider; the first that fits counts. */
export declare enum ProviderUse {
  /** It is the teammate's own. */
  Own = "Own",
  /** Sustain or a move by hand has the teammate on it now, in all its chats or in one. */
  WorksOn = "WorksOn",
  /** The person chose it for the teammate in a chat. */
  Chat = "Chat",
  /** It is only in the teammate's Sustain list. */
  Listed = "Listed"
}

/** What deleting a provider does to one teammate. */
export declare class ProviderRemovalEffect {
  /** The teammate. */
  public readonly teammateId: string;
  /** How it uses the provider. */
  public readonly use: ProviderUse;
  /** The entry it goes on with, or `null` when no other provider of its own can answer. */
  public readonly goesOnWith: TeammateFallback | null;
  /**
   * Creates an immutable value.
   * @throws ArgumentException when the teammate is blank.
   */
  public constructor(teammateId: string, use: ProviderUse, goesOnWith: TeammateFallback | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ProviderRemovalEffect;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Why a teammate wasn't moved to another account of its list. */
export declare enum TeammateMoveRefusal {
  /** The teammate has Sustain off. */
  SustainOff = "SustainOff",
  /** The account isn't one of the teammate's. */
  NotListed = "NotListed",
  /** The account's usage, or its model's limit within it, is used up. */
  UsedUp = "UsedUp",
  /** The account can't reply: it is signed out, turned off or gone. */
  CannotReply = "CannotReply",
  /** None of the provider's permission modes keeps to the teammate's own. */
  ModeUnfit = "ModeUnfit"
}

/** Parameters of `TeammateMoveTo`. */
export declare class TeammateMoveToParams {
  /** The teammates, each once; empty for everyone in `chatId`. */
  public readonly teammateIds: readonly string[];
  /** The one chat to move them in, or `null` for all their chats but those where the person chose another account. */
  public readonly chatId: string | null;
  /** The account to move them to. */
  public readonly providerId: string;
  /**
   * The model whose limit on that account is meant, `null` for the default one; each teammate moves to its own entry there, whatever that one's model.
   * `undefined` for each one's first entry on the account.
   */
  public readonly model: string | null | undefined;
  /**
   * Creates validated parameters; the model is `undefined` by default.
   * @throws ArgumentException when an id or the model is blank, or neither a teammate nor a chat is named.
   */
  public constructor(teammateIds: readonly string[], chatId: string | null, providerId: string, model?: string | null);
  /** Reads a wire value, one without `teammateIds` or `chatId` as none and one without `model` as `undefined`, and reports malformed fields at their path. */
  public static fromJson(value: unknown, path?: string): TeammateMoveToParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** What a move to another account did for one teammate. */
export declare class TeammateMoveResult {
  /** The teammate. */
  public readonly teammateId: string;
  /** The entry it works on now, in the chat of the move or in all its chats; `null` before its first turn with Sustain, or with Sustain off. */
  public readonly worksOn: TeammateFallback | null;
  /** Why it wasn't moved, or `null` when it was or already worked there. */
  public readonly reason: TeammateMoveRefusal | null;
  /** When the usage of a used-up account resets, in ISO form, or `null`. */
  public readonly resetsAt: string | null;
  /** The outcome in one sentence. */
  public readonly message: string;
  /**
   * Creates an immutable value.
   * @throws ArgumentException when the teammate or the message is blank.
   */
  public constructor(teammateId: string, worksOn: TeammateFallback | null, reason: TeammateMoveRefusal | null, resetsAt: string | null, message: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): TeammateMoveResult;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** One order of the accounts of a kind of provider, which all teammates on them follow, one account at a time. */
export declare class AccountOrder {
  /** The kind of the providers. */
  public readonly kind: string;
  /** Whether teammates follow it. */
  public readonly enabled: boolean;
  /** The provider ids of all its accounts in the person's order, those left out included. */
  public readonly providerIds: readonly string[];
  /** The provider ids of the accounts teammates never go on with. */
  public readonly leftOut: readonly string[];
  /** Whether the account whose usage resets soonest goes next, rather than the next one of the list. */
  public readonly resetsSoonestFirst: boolean;
  /** The provider id of the account in use, or `null` when no account is in the order. */
  public readonly inUse: string | null;
  /**
   * Creates an immutable value.
   * @throws ArgumentException when the kind or a provider id is blank.
   */
  public constructor(kind: string, enabled: boolean, providerIds: readonly string[], leftOut?: readonly string[], resetsSoonestFirst?: boolean,
    inUse?: string | null);
  /** The provider ids of the accounts teammates go on with, in the person's order. */
  public get accounts(): readonly string[];
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): AccountOrder;
  /** Reads a wire value from a reader. */
  public static fromReader(reader: JsonReader): AccountOrder;
  /** Puts the providers of each kind with an enabled order in that order, in the places that kind has. */
  public static sort(providers: readonly Provider[], orders: readonly AccountOrder[]): readonly Provider[];
  /** Whether a teammate follows it: enabled, with two accounts or more, one of them the teammate's own. */
  public isFollowedBy(teammate: Teammate): boolean;
  /** The other accounts, from the one after an account round to the one before it. */
  public after(providerId: string): readonly string[];
  /** Returns the order with some of its fields changed. */
  public with(changes: Partial<Pick<AccountOrder, "enabled" | "providerIds" | "leftOut" | "resetsSoonestFirst" | "inUse">>): AccountOrder;
  /**
   * Returns the order with exactly these providers: gone ones dropped, new ones at the end, left out while the order is enabled.
   * When the account in use is gone or left out, the next one of the list whose limits can be read takes its place, the first again after the last.
   * @param providerIds The ids of the kind's providers.
   * @param unread The ids of those whose limits can't be read, which stay in use only where the person chose them; none by default.
   */
  public fittedTo(providerIds: readonly string[], unread?: readonly string[]): AccountOrder;
  /**
   * The accounts of the order a teammate doesn't go to by itself: one whose limits can't be read unless it is in use, and one that doesn't offer the
   * teammate's model unless it is the teammate's own; an account chosen by hand for the teammate is never among them.
   * @param unread The provider ids of the accounts whose limits can't be read.
   * @param lacking The provider ids of the accounts that don't offer the teammate's model.
   */
  public passedOverBy(teammate: Teammate, unread: readonly string[], lacking: readonly string[]): readonly string[];
  /**
   * The account a teammate works on: the one in use, or, while the teammate passes that one over, the account of the order it went on with.
   * @param worksOn The entry the teammate went on with, or null.
   * @param passedOver The provider ids of the accounts the teammate passes over, as `passedOverBy` gives them.
   * @returns The account's provider id, or null when no account is in use.
   */
  public accountFor(worksOn: TeammateFallback | null, passedOver: readonly string[]): string | null;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** One entry of a teammate's list as Sustain weighs it for the next turn. */
export declare class SustainEntry {
  /** The account, model and effort. */
  public readonly entry: TeammateFallback;
  /** What its usage limit holds for: the account, or the model's limit pool within it; any text that tells one from another. */
  public readonly account: string;
  /** The kind of its provider. */
  public readonly kind: string;
  /** Whether it can take a turn: usage left, usable, and not tried yet by the reply. */
  public readonly isLeft: boolean;
  /** When its soonest plan window resets, in milliseconds since 1970; infinity when none is known. */
  public readonly resetsAt: number;
  /** Creates an immutable value. */
  public constructor(entry: TeammateFallback, account: string, kind: string, isLeft: boolean, resetsAt: number);
  /** Whether it runs on an account, given as its `account` or, for any of its limit pools, as its provider id. */
  public isOn(account: string | null): boolean;
  /** Orders the entry that resets sooner first. */
  public static compareResets(a: SustainEntry, b: SustainEntry): number;
}

/** The order in which a teammate goes on with the entries of its list. */
export declare class SustainOrder {
  /**
   * @param own The teammate's own entry, or the chat's where the person chose another account there.
   * @param takeOvers The entries after it, in the list's order.
   * @param ownElsewhere The teammate's own entry where the chat has another one, which goes first among the entries of another kind than the chat's; else `null`.
   * @param resetsSoonestFirst Whether the entry whose usage resets soonest goes first, rather than the next one of the list.
   * @param ownList The entries that go after all others, in their own way, where the teammate follows an order of accounts; `null` by default.
   */
  public constructor(own: SustainEntry, takeOvers: readonly SustainEntry[], ownElsewhere: TeammateFallback | null, resetsSoonestFirst: boolean,
    ownList?: SustainList | null);
  /**
   * Orders the entries that can take a turn; the first one takes the next.
   * Those of the own entry's kind go before the others. Within a kind, the account in use goes first, so the teammate stays there until its usage is used
   * up, then the one that resets soonest, or the next one in the list after the account in use, the first again after the last.
   * The own entry goes first when the teammate isn't on an account of its kind, such as before its first turn or on the way back from another provider.
   * @param current The account in use, as `SustainEntry.isOn` takes it, or `null` when there is none.
   * @param pinned The accounts chosen by hand, a chat's before its teammate's: the first of them that is left goes before every other entry; none by default.
   * @param worksOn The saved entries the chat and its teammate work on, which tell the entries of one account and limit apart: the first of them on that
   *   account is the one meant; without one it is the first of the list. None by default.
   * @returns The entries left, empty when none is.
   */
  public leftFrom(current: string | null, pinned?: readonly string[], worksOn?: readonly TeammateFallback[]): readonly SustainEntry[];
}

/** A teammate's own Sustain list where it follows an order of accounts. */
export declare class SustainList {
  /** The entries, in the list's order. */
  public readonly entries: readonly TeammateFallback[];
  /** Whether the entry whose usage resets soonest goes first, rather than the next one of the list. */
  public readonly resetsSoonestFirst: boolean;
  /** The entry the teammate went on with, one of `entries`, or `null` while it is on none of them; it goes first while it has usage left. */
  public readonly worksOn: TeammateFallback | null;
  /** Creates an immutable value; `worksOn` is `null` by default. */
  public constructor(entries: readonly TeammateFallback[], resetsSoonestFirst: boolean, worksOn?: TeammateFallback | null);
}

/** One of a teammate's Sustain fallback entries: an account, by its provider id, with a model and an effort. */
export declare class TeammateFallback {
  /** The provider id of the account the entry runs on. */
  public readonly providerId: string;
  /** The model, or `null` for the provider's default. */
  public readonly model: string | null;
  /** The effort, or `null` for the provider's default. */
  public readonly effort: string | null;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the provider id is blank, or the model or effort is blank rather than null.
   */
  public constructor(providerId: string, model?: string | null, effort?: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): TeammateFallback;
  /** Reads the `fallbacks` array of `reader`'s object, each entry reported at its own path. */
  public static readList(reader: JsonReader): readonly TeammateFallback[];
  /** Whether `other` names the same account, model and effort. */
  public equals(other: TeammateFallback): boolean;
  /** Returns the wire representation, with `providerId`, the nullable `model` and the nullable `effort`. */
  public toJson(): JsonObject;
}

/** One fallback entry the person changed: as it was saved and as it is now. */
export declare class TeammateFallbackEdit {
  /** The entry as it was saved. */
  public readonly from: TeammateFallback;
  /** The entry as it is now. */
  public readonly to: TeammateFallback;
  /** Creates an immutable value. */
  public constructor(from: TeammateFallback, to: TeammateFallback);
  /** Reads the `fallbackEdits` array of `reader`'s object, each entry reported at its own path. */
  public static readList(reader: JsonReader): readonly TeammateFallbackEdit[];
  /** Returns the wire representation, with `from` and `to`. */
  public toJson(): JsonObject;
}

/** Parameters for teammate create. */
export declare class TeammateCreateParams {
  /** The name at this record's creation or update. */
  public readonly name: string;
  /** Optional Markdown role instructions. */
  public readonly role: string | null;
  /** The bound provider id; a deleted provider makes the teammate unavailable. */
  public readonly providerId: string;
  /** The provider-owned harness for this stage. */
  public readonly harness: Harness;
  /** model. */
  public readonly model: string | null;
  /** effort. */
  public readonly effort: string | null;
  /** The id of the chosen speed, one of the model's `ProviderModel.speeds`, or `null` for the provider's default. */
  public readonly speed: string | null;
  /** The id of the chosen permission mode, one of the provider's `ProviderModelList.modes`, or `null` for TeamRun's default. */
  public readonly mode: string | null;
  /** The chosen context window in tokens, within the model's `ProviderModel.contextWindows`, or `null` for the provider's own window. */
  public readonly contextWindow: number | null;
  /** The teammates this one hands off to, in order, when its usage runs out as a turn starts; empty for Off. Each is named once, never itself. */
  public readonly usageHandOffs: readonly string[];
  /** Whether Sustain moves the teammate's turns to its next fallback entry with usage left when its account reaches a usage limit; false by default. */
  public readonly sustain: boolean;
  /** The ordered entries after the teammate's own account, model and effort, which is always Sustain's first entry; empty by default. */
  public readonly fallbacks: readonly TeammateFallback[];
  /** Whether, after the teammate's own entry, the entry whose usage resets soonest goes first rather than the list's order; true by default. */
  public readonly resetsSoonestFirst: boolean;
  /** Whether the teammate is made for one check, as `Teammate.temporary`; false by default. */
  public readonly temporary: boolean;
  /** Creates a validated immutable value. */
  public constructor(
    name: string,
    role: string | null,
    providerId: string,
    harness: Harness,
    model: string | null,
    effort: string | null,
    speed?: string | null,
    mode?: string | null,
    contextWindow?: number | null,
    usageHandOffs?: readonly string[],
    sustain?: boolean,
    fallbacks?: readonly TeammateFallback[],
    resetsSoonestFirst?: boolean,
    temporary?: boolean);
  /** Reads a wire value and reports malformed fields at their JSON path; a value without `sustain`, `fallbacks`, `resetsSoonestFirst` or `temporary` takes its default. */
  public static fromJson(value: unknown, path?: string): TeammateCreateParams;
  /** Returns the wire representation, with Sustain's fields as `Teammate.sustainJson` gives them. */
  public toJson(): JsonObject;
}

/**
 * Parameters for teammate update: a patch. Each field is `undefined` when the update leaves it as it is, and only the fields it names change,
 * so two writers that change different fields of one teammate keep both changes; two that change the same field keep the later one.
 * An older client's full update names every field, and still replaces them all.
 * An update must change at least one field, and its wire value may hold no field but these; one that sets the model, effort, speed, mode or
 * context window names either a new provider or `expectedProviderId`, so a change chosen under one provider never lands on another.
 */
export declare class TeammateUpdateParams {
  /** teammate Id. */
  public readonly teammateId: string;
  /** The new name, or `undefined` to keep it. */
  public readonly name: string | undefined;
  /** The new Markdown role instructions, `null` to clear them, or `undefined` to keep them. */
  public readonly role: string | null | undefined;
  /** The new bound provider id, or `undefined` to keep it. */
  public readonly providerId: string | undefined;
  /** The new provider-owned harness, or `undefined` to keep it. */
  public readonly harness: Harness | undefined;
  /** The new model, `null` for the provider's default, or `undefined` to keep it. */
  public readonly model: string | null | undefined;
  /** The new effort, `null` for the provider's default, or `undefined` to keep it. */
  public readonly effort: string | null | undefined;
  /** The id of the chosen speed, one of the model's `ProviderModel.speeds`, `null` for the provider's default, or `undefined` to keep it. */
  public readonly speed: string | null | undefined;
  /** The id of the chosen permission mode, one of the provider's `ProviderModelList.modes`, `null` for TeamRun's default, or `undefined` to keep it. */
  public readonly mode: string | null | undefined;
  /** The provider the sender read the teammate on, which Core requires to still be the teammate's, or `undefined` for no such check. */
  public readonly expectedProviderId: string | undefined;
  /** The chosen context window in tokens, within the model's `ProviderModel.contextWindows`, `null` for the provider's own, or `undefined` to keep it. */
  public readonly contextWindow: number | null | undefined;
  /** The new ordered usage hand-offs, empty for Off, or `undefined` to keep them. */
  public readonly usageHandOffs: readonly string[] | undefined;
  /** Whether Sustain is on, or `undefined` to keep it. */
  public readonly sustain: boolean | undefined;
  /** The new ordered fallback entries after the teammate's own, which replace the old list whole, or `undefined` to keep them. */
  public readonly fallbacks: readonly TeammateFallback[] | undefined;
  /** Whether the entry whose usage resets soonest goes first after the teammate's own, or `undefined` to keep it. */
  public readonly resetsSoonestFirst: boolean | undefined;
  /** The saved entries that `fallbacks` holds changed, so that a teammate or a chat working on one stays on it; empty when none is. */
  public readonly fallbackEdits: readonly TeammateFallbackEdit[];
  /**
   * Creates a validated immutable value; `undefined` leaves a field out.
   * @throws ArgumentException When it changes no field, sets the model, effort, speed, mode or context window with neither `providerId` nor
   * `expectedProviderId`, or chooses a context window that isn't a positive whole number.
   */
  public constructor(
    teammateId: string,
    name: string | undefined,
    role: string | null | undefined,
    providerId: string | undefined,
    harness: Harness | undefined,
    model: string | null | undefined,
    effort: string | null | undefined,
    speed?: string | null,
    mode?: string | null,
    expectedProviderId?: string,
    contextWindow?: number | null,
    usageHandOffs?: readonly string[],
    sustain?: boolean,
    fallbacks?: readonly TeammateFallback[],
    resetsSoonestFirst?: boolean,
    fallbackEdits?: readonly TeammateFallbackEdit[]);
  /** An update that changes only the fields `changes` names, read on `expectedProviderId` when given. */
  public static of(teammateId: string, changes: ITeammateChanges, expectedProviderId?: string): TeammateUpdateParams;
  /**
   * An update that changes only the fields of `wanted` whose value differs from `teammate`'s own, or `null` when nothing differs, so a sender skips it.
   * `fallbacks` is compared entry by entry, and kept as it is where `fallbackEdits` names an entry. `readProviderId` is the provider whose values the
   * sender showed, `teammate`'s own by default, and is named when the update sets the model, effort, speed, mode or context window.
   * With another provider, a mode in `wanted` is always named, also when it equals the teammate's own.
   */
  public static changing(teammate: Teammate, wanted: ITeammateChanges, readProviderId?: string): TeammateUpdateParams | null;
  /** Reads a wire value, a field it lacks left out, refuses a field it doesn't have, and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): TeammateUpdateParams;
  /** Returns `teammate` with each field the update names changed, every other field kept, and `updatedAt` as its update time. */
  public applyTo(teammate: Teammate, updatedAt: string): Teammate;
  /** Returns the entry a teammate or a chat working on `entry` works on after `fallbackEdits`: the changed entry, or `entry` itself when none changed it. */
  public followed(entry: TeammateFallback | null): TeammateFallback | null;
  /** Returns the wire representation, with only the fields the update names. */
  public toJson(): JsonObject;
}

/** Parameters for teammate id. */
export declare class TeammateIdParams {
  /** teammate Id. */
  public readonly teammateId: string;
  /** Creates a validated immutable value. */
  public constructor(
    teammateId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): TeammateIdParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A kind of organization node, such as Department or Team: a name, an optional icon and an optional color, kept per organization. */
export declare class NodeType {
  /** id. */
  public readonly id: string;
  /** The name, 1 to 100 characters on one line, unique in its organization ignoring case. */
  public readonly name: string;
  /** A Material Symbols name, or null for the default icon. */
  public readonly icon: string | null;
  /** A kit color's name or a #rrggbb color, or null for the default color. */
  public readonly color: string | null;
  /** When it was created, as ISO 8601 text. */
  public readonly createdAt: string;
  /** When it last changed, as ISO 8601 text. */
  public readonly updatedAt: string;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the id or a time is blank, or the name, icon or color is invalid.
   */
  public constructor(id: string, name: string, icon: string | null, color: string | null, createdAt: string, updatedAt: string);
  /**
   * Checks a node type name.
   * @throws ArgumentException when it isn't 1 to 100 characters on one line, or is only spaces.
   */
  public static validateName(name: string): void;
  /**
   * Checks a node type's icon.
   * @throws ArgumentException when it isn't null or a Material Symbols name.
   */
  public static validateIcon(icon: string | null): void;
  /**
   * Checks a node type's color.
   * @throws ArgumentException when it isn't null, a kit color's name or a #rrggbb color.
   */
  public static validateColor(color: string | null): void;
  /**
   * Reads a node type name from its `name` field.
   * @throws JsonException at the field's path when it isn't a valid name.
   */
  public static readName(reader: JsonReader): string;
  /**
   * Reads a node type's icon from its `icon` field.
   * @throws JsonException at the field's path when it isn't null or a valid icon.
   */
  public static readIcon(reader: JsonReader): string | null;
  /**
   * Reads a node type's color from its `color` field.
   * @throws JsonException at the field's path when it isn't null or a valid color.
   */
  public static readColor(reader: JsonReader): string | null;
  /**
   * Picks the palette color for a new node type beside the others: the first one no other type uses, or else the one the fewest use.
   * @param types The organization's node types.
   * @returns A color of `Resources.nodeTypePalette`.
   */
  public static paletteColorBeside(types: readonly NodeType[]): string;
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): NodeType;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A department of the organization: it has a name, a node type, an optional leader, and sits under the person, a teammate or another department. */
export declare class Department {
  /** id. */
  public readonly id: string;
  /** The name, 1 to 100 characters on one line. */
  public readonly name: string;
  /** The id of its node type, one of its organization's `nodeTypes`. */
  public readonly typeId: string;
  /** What it sits under. */
  public readonly parent: OrganizationParent;
  /** The teammate who leads it, always one of its members, or null. */
  public readonly leaderId: string | null;
  /** Its place among its siblings, from 0. */
  public readonly order: number;
  /** When it was created, as ISO 8601 text. */
  public readonly createdAt: string;
  /** When it last changed, as ISO 8601 text. */
  public readonly updatedAt: string;
  /** Its own color, a kit color's name or a #rrggbb color, or null to take its node type's. */
  public readonly color: string | null;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when a field is blank, the name or color is invalid, the department is its own parent, or the order isn't a whole number from 0.
   */
  public constructor(
    id: string,
    name: string,
    typeId: string,
    parent: OrganizationParent,
    leaderId: string | null,
    order: number,
    createdAt: string,
    updatedAt: string,
    color?: string | null);
  /**
   * Checks a department name.
   * @param name The name.
   * @throws ArgumentException when it is blank, longer than 100 characters, or holds a line break or other control character.
   */
  public static validateName(name: string): void;
  /**
   * Reads a department name from its `name` field.
   * @param reader The reader of the object holding it.
   * @returns The name.
   * @throws JsonException at the field's path when it isn't a valid name.
   */
  public static readName(reader: JsonReader): string;
  /**
   * Checks a department's order among its siblings.
   * @param order The order.
   * @throws ArgumentException when it isn't a whole number from 0.
   */
  public static validateOrder(order: number): void;
  /** The department it sits under, or null when it sits under the person or a teammate. */
  public get parentId(): string | null;
  /**
   * Its color: its own, or else its node type's.
   * @param type Its node type, or null when it isn't known.
   * @returns The color, or null when neither has one.
   */
  public colorOf(type: NodeType | null): string | null;
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): Department;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A teammate's place directly in a department, as `Organization.members` lists it. */
export declare class DepartmentMember {
  /** teammate Id. */
  public readonly teammateId: string;
  /** department Id. */
  public readonly departmentId: string;
  /** Creates a validated immutable value. */
  public constructor(
    teammateId: string,
    departmentId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): DepartmentMember;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/**
 * The organization under the person, as a tree: departments and teammates sit under the person, a teammate or a department,
 * each with one parent and none under itself. A teammate with no place isn't in the organization.
 */
export declare class Organization {
  /** The organization's id. */
  public readonly id: string;
  /** Its name. */
  public readonly name: string;
  /** The default folder of its teammates' Organization chats that have no folder of their own, or null for each chat's own folder. */
  public readonly folder: string | null;
  /** Its place in the list of organizations, from 0. */
  public readonly order: number;
  /** When it was created, as ISO 8601 text. */
  public readonly createdAt: string;
  /** When it last changed, as ISO 8601 text. */
  public readonly updatedAt: string;
  /** The kinds of node its departments are, in the order they were made. */
  public readonly nodeTypes: readonly NodeType[];
  /** The departments, by their order among their siblings, then by when they were created. */
  public readonly departments: readonly Department[];
  /** The placed teammates, by their order among their siblings, then by id. */
  public readonly placements: readonly TeammatePlacement[];
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the id, a time or the folder is blank, the name is invalid, the order isn't a whole number from 0,
   * two node types share an id or a name, a department's type isn't one of the node types, two departments share an id, a teammate is placed twice, a parent is neither the person, a placed teammate nor one of the departments,
   * or a teammate or department sits under itself.
   */
  public constructor(
    id: string,
    name: string,
    folder: string | null,
    order: number,
    createdAt: string,
    updatedAt: string,
    nodeTypes: readonly NodeType[],
    departments: readonly Department[],
    placements: readonly TeammatePlacement[]);
  /**
   * Returns this organization with another tree.
   * @param departments The departments.
   * @param placements The placed teammates.
   * @returns The organization, with the same id, name, folder, order, times and node types.
   */
  public withTree(departments: readonly Department[], placements: readonly TeammatePlacement[]): Organization;
  /**
   * Checks an organization name.
   * @throws ArgumentException when it isn't 1 to 100 characters on one line, or is only spaces.
   */
  public static validateName(name: string): void;
  /**
   * Reads and checks the `name` field.
   * @throws JsonException when it is missing or invalid.
   */
  public static readName(reader: JsonReader): string;
  /**
   * Checks an organization's place in the list.
   * @throws ArgumentException when it isn't a whole number from 0.
   */
  public static validateOrder(order: number): void;
  /**
   * Checks a default folder.
   * @throws ArgumentException when it is blank.
   */
  public static validateFolder(folder: string | null): void;
  /**
   * Reads and checks the `folder` field.
   * @throws JsonException when it is missing, not text or null, or blank.
   */
  public static readFolder(reader: JsonReader): string | null;
  /** The teammates placed directly in a department, as department memberships. */
  public get members(): readonly DepartmentMember[];
  /** The leaders: each department's leader, in the departments' order, then each placed teammate with a teammate or department under it. */
  public get leaders(): readonly string[];
  /**
   * Finds a department's node type.
   * @param departmentId The department.
   * @returns Its node type, or null when no department has that id.
   */
  public typeOf(departmentId: string): NodeType | null;
  /**
   * Gives a department's node type, which every department of the organization has.
   * @param department The department.
   * @returns Its node type.
   * @throws {ArgumentException} When the organization has no node type of the department's type, as for a department from another organization.
   */
  public typeOfUnit(department: Department): NodeType;
  /**
   * Returns the departments directly under a parent, in their order.
   * @param parent The parent.
   * @returns The departments.
   */
  public departmentsUnder(parent: OrganizationParent): readonly Department[];
  /**
   * Returns the teammates placed directly under a parent, in their order.
   * @param parent The parent.
   * @returns The placements.
   */
  public placementsUnder(parent: OrganizationParent): readonly TeammatePlacement[];
  /**
   * Returns what sits directly under a parent: its departments in their order, then its teammates in theirs.
   * @param parent The parent.
   * @returns Each child as a parent value.
   */
  public childrenOf(parent: OrganizationParent): readonly OrganizationParent[];
  /**
   * Returns what a teammate or department sits under.
   * @param node The teammate or department.
   * @returns Its parent, or null for the person, an unplaced teammate or an unknown department.
   */
  public parentOf(node: OrganizationParent): OrganizationParent | null;
  /**
   * Returns the way from the top of the organization down to a teammate or department, the person left out.
   * @param node The teammate or department.
   * @returns Its ancestors from the top, then the node itself.
   */
  public pathOf(node: OrganizationParent): readonly OrganizationParent[];
  /**
   * Returns the teammates that have no place in the organization.
   * @param teammateIds Every teammate's id, in the order to list them.
   * @returns The unplaced ids, in that order.
   */
  public unplaced(teammateIds: readonly string[]): readonly string[];
  /**
   * Returns the department a teammate sits in: the nearest department above it, through teammates it sits under.
   * @param teammateId The teammate's id.
   * @returns The department's id, or null when no department is above it.
   */
  public departmentOf(teammateId: string): string | null;
  /**
   * Returns the teammate a teammate reports to: the teammate it sits under, or its department's leader, or for a leader,
   * or in a department with none, the nearest teammate or leader above.
   * @param teammateId The teammate's id.
   * @returns The manager's id, or null when the teammate reports to the person.
   */
  public managerOf(teammateId: string): string | null;
  /**
   * Says why a teammate or department can't move under a parent, as views check a drop before they send it.
   * @param node The teammate or department to move.
   * @param parent Where it would go.
   * @returns `Resources.personCannotMove`, `Resources.unknownOrganizationParent` or `Resources.organizationNodeUnderItself`,
   * or null when the move is allowed.
   */
  public moveError(node: OrganizationParent, parent: OrganizationParent): string | null;
  /**
   * Returns the teammates a message to a target goes to, each once.
   * @param target The target.
   * @param teammateIds Every teammate's id, in the order to list everyone.
   * @returns The ids of the teammates in the organization, never an unplaced one: the teammate; a department's leader,
   * then every other teammate whose `departmentOf` is that department, and for a department with no leader also every
   * teammate inside it whose manager is outside it; the leaders, as `leaders` lists them, then each teammate that
   * reports to the person, as `reportsOf` gives them; or every placed teammate.
   */
  public recipientsOf(target: OrganizationTarget, teammateIds: readonly string[]): readonly string[];
  /**
   * Returns the placed teammates whose manager, as `managerOf` gives it, is the given one.
   * @param managerId The manager's id, or null for the person.
   * @param teammateIds The teammates to choose from, in the order to list them.
   * @returns The ids of those teammates, never an unplaced one.
   */
  public reportsOf(managerId: string | null, teammateIds: readonly string[]): readonly string[];
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): Organization;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** What a node of the organization's tree is. */
export declare enum OrganizationNodeKind {
  /** The person, at the top. */
  Person = "Person",
  /** A teammate. */
  Teammate = "Teammate",
  /** A department. */
  Department = "Department"
}

/** A node of the organization's tree, as a parent or a child: the person, a teammate or a department. */
export declare class OrganizationParent {
  /** The person, at the top of the organization. */
  public static readonly person: OrganizationParent;
  /** What the node is. */
  public readonly kind: OrganizationNodeKind;
  /** The teammate's or department's id, or null for the person. */
  public readonly id: string | null;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when a teammate or department names no id, the person names one, or the id is blank.
   */
  public constructor(kind: OrganizationNodeKind, id: string | null);
  /** Returns a teammate node. */
  public static teammate(teammateId: string): OrganizationParent;
  /** Returns a department node. */
  public static department(departmentId: string): OrganizationParent;
  /** Returns a department node, or the person for null. */
  public static departmentOrPerson(departmentId: string | null): OrganizationParent;
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): OrganizationParent;
  /** Returns whether both name the same node. */
  public equals(other: OrganizationParent): boolean;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A teammate's place in the organization: what it sits under, and its order among the teammates there. */
export declare class TeammatePlacement {
  /** The teammate's id. */
  public readonly teammateId: string;
  /** What it sits under. */
  public readonly parent: OrganizationParent;
  /** Its order among the teammates under the same parent, from 0. */
  public readonly order: number;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the id is blank, the teammate is its own parent, or the order isn't a whole number from 0.
   */
  public constructor(teammateId: string, parent: OrganizationParent, order: number);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): TeammatePlacement;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Whom the person writes to in the Organization view. */
export declare enum OrganizationTargetKind {
  /** One teammate. */
  Teammate = "Teammate",
  /** A department's leader and its direct members. */
  Department = "Department",
  /** Everyone who reports to the person: every department's leader and each teammate in no department. */
  Leaders = "Leaders",
  /** Every teammate, in a department or not. */
  Everyone = "Everyone"
}

/** Whom the person writes to in the Organization view. */
export declare class OrganizationTarget {
  /** Everyone who reports to the person: every department's leader and each teammate in no department. */
  public static readonly leaders: OrganizationTarget;
  /** Every teammate. */
  public static readonly everyone: OrganizationTarget;
  /** The kind. */
  public readonly kind: OrganizationTargetKind;
  /** The teammate's or department's id, or null for leaders and everyone. */
  public readonly id: string | null;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when a teammate or department target has no id, or leaders or everyone has one.
   */
  public constructor(kind: OrganizationTargetKind, id: string | null);
  /** The target of one teammate. */
  public static teammate(teammateId: string): OrganizationTarget;
  /** The target of a department. */
  public static department(departmentId: string): OrganizationTarget;
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): OrganizationTarget;
  /** Whether both name the same kind and id. */
  public equals(other: OrganizationTarget): boolean;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/**
 * Where a chat sits in an organization's tree: under a unit or a teammate, never under the person.
 */
export declare class ChatPlace {
  /** The organization's id. */
  public readonly organizationId: string;
  /** The unit or teammate the chat sits under. */
  public readonly parent: OrganizationParent;

  /**
   * Initializes the place.
   * @param organizationId The organization's id.
   * @param parent The unit or teammate.
   * @throws ArgumentException when the organization id is blank, or `Resources.chatPlaceUnderPerson` when the parent is the person.
   */
  public constructor(organizationId: string, parent: OrganizationParent);

  /**
   * Reads a place from untrusted JSON.
   * @param value The untrusted value, expected to carry `organizationId` and a `parent` object.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The place.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): ChatPlace;

  /** Whether both name the same organization and parent. */
  public equals(other: ChatPlace): boolean;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `organizationId` and `parent`.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `OrganizationReportChatOpen`: the teammate, its direct report, and the organization when the report reports to it in more
 * than one.
 */
export declare class OrganizationReportParams {
  /** The id of the teammate whose report it is. */
  public readonly teammateId: string;
  /** The id of the direct report. */
  public readonly reportId: string;
  /** The organization's id, or `null` for the first one where the report reports to the teammate. */
  public readonly organizationId: string | null;

  /**
   * Initializes the parameters.
   * @param teammateId The teammate's id.
   * @param reportId The direct report's id.
   * @param organizationId The organization's id, or `null` (the default).
   * @throws ArgumentException when an id is blank.
   */
  public constructor(teammateId: string, reportId: string, organizationId?: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `teammateId`, `reportId` and the optional, nullable `organizationId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or blank.
   */
  public static fromJson(value: unknown, path?: string): OrganizationReportParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `teammateId`, `reportId` and the nullable `organizationId`.
   */
  public toJson(): JsonObject;
}

/**
 * The key of a teammate's Organization chat: the organization and the teammate it talks with.
 */
export declare class OrganizationChat {
  /**
   * The organization's id.
   */
  public readonly organizationId: string;
  /**
   * The teammate's id.
   */
  public readonly teammateId: string;

  /**
   * Initializes the key.
   * @param organizationId The organization's id.
   * @param teammateId The teammate's id.
   * @throws ArgumentException when an id is blank.
   */
  public constructor(organizationId: string, teammateId: string);

  /**
   * Reads a key from untrusted JSON.
   * @param value The untrusted value, expected to carry `organizationId` and `teammateId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The key.
   * @throws JsonException when a field is missing or blank.
   */
  public static fromJson(value: unknown, path?: string): OrganizationChat;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `organizationId` and `teammateId`.
   */
  public toJson(): JsonObject;
}

/** Parameters for creating a department, last among the departments under its parent, with an optional first member who leads it. */
export declare class DepartmentCreateParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** The name. */
  public readonly name: string;
  /** The id of its node type, one of the organization's node types. */
  public readonly typeId: string;
  /** What it goes under. */
  public readonly parent: OrganizationParent;
  /** The teammate placed in it first, from wherever it was, as its leader, or null. */
  public readonly leaderId: string | null;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the name is invalid or the type or leader id is blank.
   */
  public constructor(
    organizationId: string,
    name: string,
    typeId: string,
    parent: OrganizationParent,
    leaderId?: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): DepartmentCreateParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters for renaming a department, changing its node type, or setting or clearing its leader; an omitted field stays. */
export declare class DepartmentUpdateParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** department Id. */
  public readonly departmentId: string;
  /** The new name, or undefined to keep it. */
  public readonly name: string | undefined;
  /** The new leader, null to clear it, or undefined to keep it. */
  public readonly leaderId: string | null | undefined;
  /** The id of its new node type, or undefined to keep it. */
  public readonly typeId: string | undefined;
  /** Its own new color, null to take its node type's again, or undefined to keep it. */
  public readonly color: string | null | undefined;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when it changes nothing or a field is invalid.
   */
  public constructor(
    organizationId: string,
    departmentId: string,
    name: string | undefined,
    leaderId: string | null | undefined,
    typeId?: string,
    color?: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): DepartmentUpdateParams;
  /**
   * Returns the department with this update's changes.
   * @param department The department as it is.
   * @param updatedAt The change's time, as ISO 8601 text.
   * @returns The changed department.
   */
  public applyTo(department: Department, updatedAt: string): Department;
  /** Returns the wire representation, without the omitted fields. */
  public toJson(): JsonObject;
}

/** Parameters for adding a node type to an organization. */
export declare class NodeTypeCreateParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** The name. */
  public readonly name: string;
  /** A Material Symbols name, or null for the default icon. */
  public readonly icon: string | null;
  /** A kit color's name or a #rrggbb color, null for no color, or undefined for the palette color `NodeType.paletteColorBeside` picks. */
  public readonly color: string | null | undefined;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the organization id is blank or the name, icon or color is invalid.
   */
  public constructor(organizationId: string, name: string, icon?: string | null, color?: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): NodeTypeCreateParams;
  /** Returns the wire representation, without the color when it is undefined. */
  public toJson(): JsonObject;
}

/** Parameters for renaming a node type or setting or clearing its icon or color; an omitted field stays. */
export declare class NodeTypeUpdateParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** The node type's id. */
  public readonly typeId: string;
  /** The new name, or undefined to keep it. */
  public readonly name: string | undefined;
  /** The new icon, null to clear it, or undefined to keep it. */
  public readonly icon: string | null | undefined;
  /** The new color, null to clear it, or undefined to keep it. */
  public readonly color: string | null | undefined;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when it changes nothing or a field is invalid.
   */
  public constructor(
    organizationId: string,
    typeId: string,
    name: string | undefined,
    icon: string | null | undefined,
    color: string | null | undefined);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): NodeTypeUpdateParams;
  /**
   * Returns the node type with this update's changes.
   * @param type The node type as it is.
   * @param updatedAt The change's time, as ISO 8601 text.
   * @returns The changed node type.
   */
  public applyTo(type: NodeType, updatedAt: string): NodeType;
  /** Returns the wire representation, without the omitted fields. */
  public toJson(): JsonObject;
}

/** Parameters naming one node type of an organization. */
export declare class NodeTypeIdParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** The node type's id. */
  public readonly typeId: string;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when an id is blank.
   */
  public constructor(organizationId: string, typeId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): NodeTypeIdParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters for placing a teammate in the organization, or taking it out. */
export declare class TeammatePlaceParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** The teammate's id. */
  public readonly teammateId: string;
  /** What it goes under, or null to take it out of the organization. */
  public readonly parent: OrganizationParent | null;
  /** Its place among the teammates under the parent, from 0; a place past the last puts it last. */
  public readonly order: number;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the id is blank, the teammate is its own parent, or the order isn't a whole number from 0.
   */
  public constructor(
    organizationId: string,
    teammateId: string,
    parent: OrganizationParent | null,
    order: number);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): TeammatePlaceParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters for moving a department under another parent or to another place among its siblings. */
export declare class DepartmentMoveParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** department Id. */
  public readonly departmentId: string;
  /** What it goes under. */
  public readonly parent: OrganizationParent;
  /** Its place among the departments under its new parent, from 0; a place past the last puts it last. */
  public readonly order: number;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when a field is blank, the department is its own parent, or the order isn't a whole number from 0.
   */
  public constructor(
    organizationId: string,
    departmentId: string,
    parent: OrganizationParent,
    order: number);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): DepartmentMoveParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters naming one organization. */
export declare class OrganizationIdParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** Creates a validated immutable value. */
  public constructor(organizationId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): OrganizationIdParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters for moving an organization to another place in the list. */
export declare class OrganizationMoveParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** Its new place in the list, from 0; a place past the last means last. */
  public readonly order: number;
  /** Creates a validated immutable value. */
  public constructor(organizationId: string, order: number);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): OrganizationMoveParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters for creating an organization, placed last in the list. */
export declare class OrganizationCreateParams {
  /** The name. */
  public readonly name: string;
  /** The default folder of its teammates' Organization chats, or null for each chat's own folder. */
  public readonly folder: string | null;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the name is invalid or the folder is blank.
   */
  public constructor(name: string, folder: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): OrganizationCreateParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters for renaming an organization and setting its default folder. */
export declare class OrganizationUpdateParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** The new name, or undefined to keep the name. */
  public readonly name: string | undefined;
  /** The new default folder, null for each chat's own folder, or undefined to keep the folder. */
  public readonly folder: string | null | undefined;
  /**
   * Creates a validated immutable value that changes only the fields it is given.
   * @throws ArgumentException when the id or the folder is blank, the name is invalid, or neither field is given.
   */
  public constructor(organizationId: string, name: string | undefined, folder: string | null | undefined);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): OrganizationUpdateParams;
  /**
   * Returns the organization with this update's name and folder, keeping each one it doesn't give.
   * @param organization The organization as it is.
   * @param updatedAt The change's time, as ISO 8601 text.
   * @returns The changed organization.
   */
  public applyTo(organization: Organization, updatedAt: string): Organization;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters naming one department. */
export declare class DepartmentIdParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** department Id. */
  public readonly departmentId: string;
  /** Creates a validated immutable value. */
  public constructor(
    organizationId: string,
    departmentId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): DepartmentIdParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters for putting a teammate in a department, or in none. */
export declare class DepartmentMemberSetParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /** teammate Id. */
  public readonly teammateId: string;
  /** The department, or null for none. */
  public readonly departmentId: string | null;
  /** Creates a validated immutable value. */
  public constructor(
    organizationId: string,
    teammateId: string,
    departmentId: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): DepartmentMemberSetParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/**
 * The parameters of `OrganizationLayoutSave`: the Organization view's layout, a JSON object the window defines and
 * TeamRun keeps as it is.
 */
export declare class OrganizationLayoutSaveParams {
  /** The organization's id. */
  public readonly organizationId: string;
  /**
   * The layout.
   */
  public readonly layout: JsonObject;

  /**
   * Initializes the parameters.
   */
  public constructor(organizationId: string, layout: JsonObject);

  /**
   * Reads the parameters from untrusted JSON.
   * @throws JsonException when `organizationId` is missing or blank, or `layout` is missing or not an object.
   */
  public static fromJson(value: unknown, path?: string): OrganizationLayoutSaveParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   */
  public toJson(): JsonObject;
}

/** Parameters for chat member. */
export declare class ChatMemberParams {
  /** chat Id. */
  public readonly chatId: string;
  /** teammate Id. */
  public readonly teammateId: string;
  /** Creates a validated immutable value. */
  public constructor(
    chatId: string,
    teammateId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ChatMemberParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A teammate and the permission mode to set for it in one chat. */
export declare class ChatMemberModeParams {
  /** The chat's id. */
  public readonly chatId: string;
  /** The teammate's id. */
  public readonly teammateId: string;
  /** The id of one of the teammate's provider's modes, or `null` to follow the teammate's own. */
  public readonly mode: string | null;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when an id is blank, or the mode is blank rather than null.
   */
  public constructor(chatId: string, teammateId: string, mode: string | null);

  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ChatMemberModeParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A teammate's own model, effort and speed in one chat. */
export declare class ChatMemberSettings {
  /** The model id, or `null` for the teammate's own model. */
  public readonly model: string | null;
  /** The effort level, or `null` for the teammate's own effort, or for the model's default with `usesDefaultEffort`. */
  public readonly effort: string | null;
  /** The speed id, or `null` for the teammate's own speed, or for the model's default with `usesDefaultSpeed`; `null` by default. */
  public readonly speed: string | null;
  /**
   * The provider that answers for the teammate in this chat, or `null` for the teammate's own; `null` by default.
   * On another provider than the teammate's own, a `null` model, effort or speed is that provider's default.
   */
  public readonly providerId: string | null;
  /** Whether the chat uses the model's default effort instead of the teammate's own, such as with a model that doesn't offer it; `false` by default. */
  public readonly usesDefaultEffort: boolean;
  /** Whether the chat uses the model's default speed instead of the teammate's own, such as with a model that doesn't offer it; `false` by default. */
  public readonly usesDefaultSpeed: boolean;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the model, effort, speed or provider id is blank rather than null, or a setting has both a value and the model's default.
   */
  public constructor(model: string | null, effort: string | null, speed?: string | null, providerId?: string | null, usesDefaultEffort?: boolean,
    usesDefaultSpeed?: boolean);

  /**
   * Reads a wire value, one without `speed` or `providerId` as `null` and one without a default's field as `false`, and reports malformed fields at their
   * JSON path.
   */
  public static fromJson(value: unknown, path?: string): ChatMemberSettings;
  /**
   * Returns these settings with each `null` model, effort and speed filled from the given ones, which are of the same provider.
   * An effort or speed at the model's default stays `null`.
   */
  public filledFrom(own: ChatMemberSettings): ChatMemberSettings;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A teammate and the model, effort and speed to set for it in one chat. */
export declare class ChatMemberSettingsParams {
  /** The chat's id. */
  public readonly chatId: string;
  /** The teammate's id. */
  public readonly teammateId: string;
  /** The chat's own model, effort and speed for the teammate, or `null` to follow the teammate's own. */
  public readonly settings: ChatMemberSettings | null;
  /** The sending turn's token when a teammate's turn sets them, naming it in the chat's line, or `null` when the person does. */
  public readonly senderToken: string | null;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when an id or a given token is blank.
   */
  public constructor(chatId: string, teammateId: string, settings: ChatMemberSettings | null, senderToken?: string | null);

  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ChatMemberSettingsParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A chat and whether it plans first. */
export declare class ChatPlanFirstParams {
  /** The chat's id. */
  public readonly chatId: string;
  /** Whether each reply in the chat starts in its provider's plan mode. */
  public readonly planFirst: boolean;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the id is blank.
   */
  public constructor(chatId: string, planFirst: boolean);

  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ChatPlanFirstParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A session a teammate left on a provider in one chat, to go on with when it answers there again. */
export declare class KeptSession {
  /** The provider the session belongs to. */
  public readonly providerId: string;
  /** The provider's own id of the session. */
  public readonly nativeSessionId: string;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when an id is blank.
   */
  public constructor(providerId: string, nativeSessionId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): KeptSession;
  /** Reads the value a reader stands on and reports malformed fields at their JSON path. */
  public static fromReader(reader: JsonReader): KeptSession;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A teammate membership, its native session, and its own permission mode, model, effort and speed in one chat. */
export declare class ChatMember {
  /** chat Id. */
  public readonly chatId: string;
  /** teammate Id. */
  public readonly teammateId: string;
  /** joined At. */
  public readonly joinedAt: string;
  /** Native session, or null for a fresh join/reset. */
  public readonly nativeSessionId: string | null;
  /** resumed Native Session. */
  public readonly resumedNativeSession: boolean;
  /**
   * The id of the permission mode the teammate runs in this chat, or `null` for the teammate's own; one its provider no longer lists counts as `null`.
   */
  public readonly mode: string | null;
  /**
   * The model, effort and speed the teammate runs with in this chat, or `null` for the teammate's own. A model of `null` in it is the provider's default, not the
   * teammate's model.
   */
  public readonly settings: ChatMemberSettings | null;
  /**
   * The account the native session belongs to, when Sustain ran it on another of the teammate's entries, or `null` for the teammate's own account.
   */
  public readonly sessionProviderId: string | null;
  /**
   * The fork a rewind made of the teammate's session, until its next reply runs in it, or `null`; its session is the native session.
   */
  public readonly forkedSession: ForkedSession | null;
  /**
   * The sessions the teammate left on other providers in this chat, at most one for each provider and never the current one; empty by default.
   */
  public readonly keptSessions: readonly KeptSession[];
  /**
   * The providers the teammate can't go on with in this chat, since none of their modes keeps to its mode here; only `ChatListMembers` answers them, and
   * the values made from this one leave them out.
   */
  public readonly unfitProviderIds: readonly string[];
  /**
   * The entry the teammate was moved to by hand in this chat alone, which counts before the teammate's own `worksOn` until that account's usage is used up;
   * `null` when it follows the teammate.
   */
  public readonly worksOn: TeammateFallback | null;
  /**
   * Creates a validated immutable value; the mode, the settings, the session's account and the fork are `null` by default. Of several kept sessions on one
   * provider the last is taken, and one on the current session's provider, or with its id, is left out.
   * @throws ArgumentException when an id or the join time is blank, the native session, mode or session's account is blank rather than null, a
   * resumed session has none, or a session's account is given without a session.
   */
  public constructor(
    chatId: string,
    teammateId: string,
    joinedAt: string,
    nativeSessionId: string | null,
    resumedNativeSession: boolean,
    mode?: string | null,
    settings?: ChatMemberSettings | null,
    sessionProviderId?: string | null,
    forkedSession?: ForkedSession | null,
    keptSessions?: readonly KeptSession[],
    unfitProviderIds?: readonly string[],
    worksOn?: TeammateFallback | null);
  /**
   * Reads a wire value, a stored one without `mode`, `settings`, `sessionProviderId`, `forkedSession` or `worksOn` as `null` and one without `keptSessions` or
   * `unfitProviderIds` as none, and reports malformed fields at their JSON path.
   */
  public static fromJson(value: unknown, path?: string): ChatMember;
  /** Returns the wire representation, with `keptSessions`, `unfitProviderIds` and `worksOn` only when there are any. */
  public toJson(): JsonObject;
  /** Returns the member moved to an entry by hand in its chat, or following its teammate again with `null`. */
  public withWorksOn(entry: TeammateFallback | null): ChatMember;
  /** Returns the member with the providers its mode keeps it from going on with. */
  public withUnfitProviders(ids: Iterable<string>): ChatMember;
  /**
   * Keeps the membership identity, join time, mode and settings while replacing native session state and the account it belongs to, `null` by default, and
   * leaves a fork behind. With an account, the current session of another account is put into the kept ones, and the one kept for this account leaves them,
   * also when the session is `null`; without one, the kept ones stay as they are.
   */
  public withSession(nativeSessionId: string | null, resumedNativeSession: boolean, sessionProviderId?: string | null): ChatMember;
  /** Keeps everything else while the teammate goes on in a fork of its session. */
  public withForkedSession(fork: ForkedSession): ChatMember;
  /**
   * Keeps everything else while putting the current session into the kept ones, so that there is no current one; a session without an account and a fork
   * no reply has used yet are dropped.
   */
  public withSessionPutAside(): ChatMember;
  /** Keeps everything else while taking the current session, its fork and the kept ones of another value of the same membership. */
  public withSessionsOf(other: ChatMember): ChatMember;
  /** Keeps everything else while dropping the current session and every kept one. */
  public withoutSessions(): ChatMember;
  /** Keeps everything else, the current session too, while dropping the one kept for a provider. */
  public withoutKeptSession(providerId: string): ChatMember;
  /** Keeps everything else, the current session too, while dropping the kept ones with these ids. */
  public withoutSessionsIn(nativeSessionIds: ReadonlySet<string>): ChatMember;
  /** The session kept for a provider, or `null`. */
  public keptSessionOn(providerId: string): string | null;
  /** Keeps everything else while replacing the chat's mode for the teammate. */
  public withMode(mode: string | null): ChatMember;
  /** Keeps everything else while replacing the chat's model, effort and speed for the teammate. */
  public withSettings(settings: ChatMemberSettings | null): ChatMember;
}

/** The teammate and chat that sent a message into another chat, with the teammate's name at sending. */
export declare class MessageSender {
  /** The sending chat's `Chat` id. */
  public readonly chatId: string;
  /** The sending teammate's id, or `null` for the sending chat's default teammate. */
  public readonly teammateId: string | null;
  /**
   * The sending teammate's name when it sent, as `TeammateName` allows; for a default teammate, its kind and provider as the window names its
   * replies, such as `Codex · Work`, stored when it sent, as `Resources.defaultSenderNamePattern` allows.
   */
  public readonly name: string;
  /**
   * Whether a session outside TeamRun sent the message through the outside endpoint: then `teammateId` is `null`, `chatId` is the chat it
   * landed in, and `name` is the label the session gave, which no one checked.
   */
  public readonly outside: boolean;
  /**
   * Whether the message came from a client other than the app's main process, such as `teamrun send`, without a sender token: then it is an
   * outside sender named `Resources.commandLineSenderLabel`, since no one checked whether the person or a teammate's command sent it.
   */
  public readonly commandLine: boolean;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the name doesn't fit its sender: a teammate's as `TeammateName` allows, a default teammate's as
   * `Resources.defaultSenderNamePattern` allows and not only spaces, an outside sender's as `allowsOutsideLabel` allows; when an outside
   * sender has a teammate id; or when a command-line sender isn't an outside sender named `Resources.commandLineSenderLabel`.
   */
  public constructor(
    chatId: string,
    teammateId: string | null,
    name: string,
    outside?: boolean,
    commandLine?: boolean);
  /** The command-line sender of a message that landed in a chat: an outside sender named `Resources.commandLineSenderLabel`. */
  public static fromCommandLine(chatId: string): MessageSender;
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): MessageSender;
  /**
   * Whether a name fits a default teammate's sender: not only spaces, and as `Resources.defaultSenderNamePattern` allows after NFC
   * normalization.
   */
  public static allowsDefaultName(name: string): boolean;
  /** Whether a label fits an outside sender: not only spaces, and as `Resources.outsideLabelPattern` allows. */
  public static allowsOutsideLabel(label: string): boolean;
  /** Returns the wire representation, with `outside` and `commandLine` only when they are `true`. */
  public toJson(): JsonObject;
}

/** Resolved mention identity and name preserved at message creation. */
export declare class TeammateMention {
  /** teammate Id. */
  public readonly teammateId: string;
  /** The name at this record's creation or update. */
  public readonly name: string;
  /** Creates a validated immutable value. */
  public constructor(
    teammateId: string,
    name: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): TeammateMention;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** The harness running a teammate. */
export declare enum Harness {
  /** The provider CLI or SDK owns the agent loop. */
  Provider = "Provider"
}

/** How a provider reaches a shared MCP server. */
export declare enum SharedMcpTransport {
  /** The provider starts the server's command and speaks to it over standard input and output. */
  Stdio = "Stdio",
  /** The provider connects to the server's address over MCP's streamable HTTP. */
  Http = "Http"
}

/** The account of another module that a shared HTTP MCP server signs in with. */
export declare enum SharedMcpAccount {
  /** The GitHub module's account. */
  GitHub = "GitHub"
}

/** A teammate's setting for one shared MCP server. */
export declare enum SharedMcpSetting {
  /** The teammate gets the server when it is on for the teammate's provider; the default, kept as no setting. */
  AsProvider = "AsProvider",
  /** The teammate gets the server whatever its provider's switch. */
  On = "On",
  /** The teammate never gets the server. */
  Off = "Off"
}

/** Where a shared MCP server's variable takes its value on this machine. */
export declare enum SharedMcpVariableSource {
  /** The variable of the environment Noldova Desktop reads for TeamRun; the default. */
  Environment = "Environment",
  /** A value saved in Noldova Desktop's secret store, which the server's settings name by reference. */
  Saved = "Saved"
}

/** A header an HTTP shared MCP server receives, named with the variable of the runtime's environment that holds its value; no value is kept. */
export declare class SharedMcpHeader {
  /** The header's name, an HTTP token. */
  public readonly name: string;
  /** The environment variable whose value the header carries. */
  public readonly variable: string;
  /** Creates a validated immutable value; throws `ArgumentException` for a name that isn't a token or a variable that isn't a name. */
  public constructor(name: string, variable: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpHeader;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/**
 * What a shared MCP server is: its name and either a command, its arguments and the variables it receives, or an HTTP address, its headers and an
 * optional bearer variable. A value is never kept: each variable names one in the runtime's environment, which the server receives under that name.
 */
export declare class SharedMcpServerDefinition {
  /**
   * GitHub's own MCP server, `github` at `https://api.githubcopilot.com/mcp/`, which signs in with the GitHub module's account; offered on the MCP
   * servers page and added off for every provider.
   */
  public static readonly gitHub: SharedMcpServerDefinition;
  /** The server's name, which providers list its tools under; never `teamrun`. */
  public readonly name: string;
  /** How a provider reaches the server. */
  public readonly transport: SharedMcpTransport;
  /** A stdio server's command, or null for an HTTP server. */
  public readonly command: string | null;
  /** A stdio server's arguments, kept as written; empty for an HTTP server. */
  public readonly arguments: readonly string[];
  /** The environment variables a stdio server receives; empty for an HTTP server. */
  public readonly variables: readonly string[];
  /** An HTTP server's `http` or `https` address, or null for a stdio server. */
  public readonly url: string | null;
  /** The headers an HTTP server receives; empty for a stdio server. */
  public readonly headers: readonly SharedMcpHeader[];
  /** The variable whose value an HTTP server receives as `Authorization: Bearer <value>`, or null. */
  public readonly bearerVariable: string | null;
  /** Whether an HTTP server signs in with OAuth, TeamRun passing it the signed-in access token as a bearer token; false for a server read without it. */
  public readonly signsIn: boolean;
  /**
   * The account an HTTP server signs in with, TeamRun passing it the account's token as a bearer token; null for a server that signs in with none or
   * was read without it.
   */
  public readonly account: SharedMcpAccount | null;
  /**
   * Creates a validated immutable value; throws `ArgumentException` for a name that isn't a server's name, a variable that isn't a name or is named
   * twice, a header named twice, an Authorization header beside a bearer token's variable, a field of the other transport, an address holding a
   * user name, a password, or a query parameter named like a key, token, secret, password or credential, or a server that signs in but isn't an
   * HTTP server or has a bearer token's variable or an Authorization header, or a server with an account that isn't an HTTP server or has a
   * bearer token's variable, an Authorization header or an OAuth sign-in.
   */
  public constructor(
    name: string,
    transport: SharedMcpTransport,
    command: string | null,
    args: readonly string[],
    variables: readonly string[],
    url: string | null,
    headers: readonly SharedMcpHeader[],
    bearerVariable: string | null,
    signsIn?: boolean,
    account?: SharedMcpAccount | null);
  /** Every variable the server names: its variables, its headers' and its bearer variable, in that order. */
  public get referencedVariables(): readonly string[];
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpServerDefinition;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A teammate's kept setting for a shared MCP server: `On` or `Off`; a teammate with none follows its provider. */
export declare class SharedMcpTeammateSetting {
  /** The teammate's id. */
  public readonly teammateId: string;
  /** `On` or `Off`. */
  public readonly setting: SharedMcpSetting;
  /** Creates a validated immutable value; throws `ArgumentException` for a blank teammate or `AsProvider`. */
  public constructor(teammateId: string, setting: SharedMcpSetting);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpTeammateSetting;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A shared MCP server with its switches: the providers it is on for and the teammates' kept settings. */
export declare class SharedMcpServer {
  /** The server's id. */
  public readonly id: string;
  /** What the server is. */
  public readonly definition: SharedMcpServerDefinition;
  /** The providers the server is on for; empty when it is added. */
  public readonly providerIds: readonly string[];
  /** The teammates with a setting of their own. */
  public readonly teammates: readonly SharedMcpTeammateSetting[];
  /** When the server was added. */
  public readonly createdAt: string;
  /** When the server or a switch last changed. */
  public readonly updatedAt: string;
  /** The variables that take a saved secret, each with its secret's reference; never a value. */
  public readonly secrets: readonly SharedMcpSecret[];
  /** The OAuth sign-in of a server that signs in, or `null` when it isn't signed in or doesn't sign in; never a token. */
  public readonly signIn: SharedMcpSignIn | null;
  /**
   * Creates a validated immutable value; throws `ArgumentException` for a blank or repeated provider, a repeated teammate, a variable or
   * reference saved twice, a saved secret for a variable the definition doesn't name, or a sign-in for a server that doesn't sign in.
   */
  public constructor(
    id: string,
    definition: SharedMcpServerDefinition,
    providerIds: readonly string[],
    teammates: readonly SharedMcpTeammateSetting[],
    createdAt: string,
    updatedAt: string,
    secrets?: readonly SharedMcpSecret[],
    signIn?: SharedMcpSignIn | null);
  /** The reference of a variable's saved secret, or `null` when the variable takes its value from the environment. */
  public referenceOf(variable: string): string | null;
  /** A teammate's setting, `AsProvider` when it has none or for the default teammate, `null`. */
  public settingOf(teammateId: string | null): SharedMcpSetting;
  /** Whether a teammate on a provider gets the server: its setting is `On`, or `AsProvider` with the server on for the provider. */
  public reaches(providerId: string, teammateId: string | null): boolean;
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpServer;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** An agent in the ACP registry's list for this computer, or a local ACP command. */
export declare class AcpAgentEntry {
  /** The kind's id once added. */
  public readonly id: string;
  public readonly name: string;
  /** The listed version, empty for a local command or an agent the registry no longer lists. */
  public readonly version: string;
  public readonly description: string;
  /** The agent's HTTPS page, or `null` for none. */
  public readonly about: string | null;
  /** Why it can't be added on this computer, or `null` when it can. */
  public readonly unavailable: string | null;
  /** Whether its binary archive has no listed SHA-256, so its download can't be checked. */
  public readonly notChecked: boolean;
  /** Whether it is already a kind. */
  public readonly added: boolean;
  /** Creates a validated immutable value; throws `ArgumentException` for a blank id or name. */
  public constructor(id: string, name: string, version: string, description: string, about: string | null, unavailable: string | null, notChecked: boolean, added: boolean);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): AcpAgentEntry;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** The ACP registry's agents for this computer and the local ACP commands; `failure` says why the list is older than due, or missing. */
export declare class AcpAgentListing {
  public readonly agents: readonly AcpAgentEntry[];
  public readonly localCommands: readonly AcpAgentEntry[];
  public readonly failure: string | null;
  public readonly fetchedAt: string | null;
  /** Creates an immutable value. */
  public constructor(agents: readonly AcpAgentEntry[], localCommands: readonly AcpAgentEntry[], failure: string | null, fetchedAt: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): AcpAgentListing;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Names an ACP agent by its kind's id. */
export declare class AcpAgentIdParams {
  public readonly id: string;
  /** Creates a validated immutable value; throws `ArgumentException` for a blank id. */
  public constructor(id: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): AcpAgentIdParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A local ACP command to add: its name, command and arguments, and each variable by its saved secret's reference, never its value. */
export declare class AcpLocalCommandAddParams {
  public readonly name: string;
  public readonly command: string;
  public readonly arguments: readonly string[];
  public readonly secrets: readonly SharedMcpSecret[];
  /** Creates a validated immutable value; throws `ArgumentException` for a blank name or command. */
  public constructor(name: string, command: string, args: readonly string[], secrets: readonly SharedMcpSecret[]);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): AcpLocalCommandAddParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** The command a provider's agent signs in with in a terminal, as typed into any shell, with the variables laid over the terminal's. */
export declare class ProviderSignInCommand {
  public readonly command: string;
  public readonly environment: Readonly<Record<string, string>>;
  /** Creates a validated immutable value; throws `ArgumentException` for a blank command. */
  public constructor(command: string, environment: Readonly<Record<string, string>>);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ProviderSignInCommand;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A variable whose value a shared MCP server takes from a secret saved in Noldova Desktop's secret store, by its reference. */
export declare class SharedMcpSecret {
  /** The variable's name. */
  public readonly variable: string;
  /** The saved secret's name in Noldova Desktop's secret store, `teamrun.mcpSecret` and 32 lowercase hexadecimal digits. */
  public readonly reference: string;
  /** When the secret was last saved, or `null` for one saved before TeamRun kept that. */
  public readonly updatedAt: string | null;
  /** Creates a validated immutable value; throws `ArgumentException` for a name that isn't a variable's or a reference of another form. */
  public constructor(variable: string, reference: string, updatedAt?: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpSecret;
  /** Returns the wire representation, with `variable`, `reference` and `updatedAt`. */
  public toJson(): JsonObject;
}

/** A shared MCP server's OAuth sign-in: where its tokens are kept and when they need renewing; never a token. */
export declare class SharedMcpSignIn {
  /** The tokens' name in Noldova Desktop's secret store, `teamrun.mcpSignIn` and 32 lowercase hexadecimal digits. */
  public readonly reference: string;
  /** When the access token expires, or `null` when the server didn't say. */
  public readonly expiresAt: string | null;
  /** Why the person has to sign in again, as after a refused refresh, or `null` while the sign-in holds. */
  public readonly needsSignIn: string | null;
  /** When the sign-in last changed. */
  public readonly updatedAt: string;
  /** Creates a validated immutable value; throws `ArgumentException` for a reference of another form, a blank reason or a blank time. */
  public constructor(reference: string, expiresAt: string | null, needsSignIn: string | null, updatedAt: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpSignIn;
  /** Returns the wire representation, with `reference`, `expiresAt`, `needsSignIn` and `updatedAt`. */
  public toJson(): JsonObject;
}

/** Where the person goes to sign a shared MCP server in: the authorization server's address, with TeamRun's client, PKCE challenge and redirect. */
export declare class SharedMcpSignInStarted {
  /** The http or https address to open in the browser, or `null` when a Sign out or a later start ended the sign-in before it had one. */
  public readonly url: string | null;
  /** Creates a validated immutable value; throws `ArgumentException` for an address that isn't http or https. */
  public constructor(url: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpSignInStarted;
  /** Returns the wire representation, with `url`. */
  public toJson(): JsonObject;
}

/** One of a shared MCP server's variables as the list shows it on this machine. */
export declare class SharedMcpVariable {
  /** The variable's name. */
  public readonly variable: string;
  /** Where it takes its value. */
  public readonly source: SharedMcpVariableSource;
  /** Whether a value is there: set in the environment Noldova Desktop reads, or saved in the secret store on this machine. */
  public readonly set: boolean;
  /** When its saved secret was last saved, or `null` when it has none or TeamRun didn't keep that. */
  public readonly updatedAt: string | null;
  /** Creates a validated immutable value; throws `ArgumentException` for a name that isn't a variable's or an unknown source. */
  public constructor(variable: string, source: SharedMcpVariableSource, set: boolean, updatedAt?: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpVariable;
  /** Returns the wire representation, with `variable`, `source`, `set` and `updatedAt`. */
  public toJson(): JsonObject;
}

/** A provider that can't take a shared MCP server, and why. */
export declare class SharedMcpUnavailability {
  /** The provider's id. */
  public readonly providerId: string;
  /** Why the provider can't take the server, in a full sentence, as the panel shows it behind Show. */
  public readonly reason: string;
  /**
   * The same reason in a few words, such as `sign-in not passed yet`, as the panel's folded line shows it; `null` when the reason has no
   * short form, and the panel shows `reason` there instead. A wire value without the field reads as `null`.
   */
  public readonly short: string | null;
  /**
   * Creates a validated immutable value.
   * @param short The reason in a few words; `null` by default.
   * @throws ArgumentException when `providerId`, `reason` or a given `short` are blank.
   */
  public constructor(providerId: string, reason: string, short?: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpUnavailability;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** A shared MCP server as `SharedMcpServerList` lists it, with each provider that can't take it. */
export declare class SharedMcpServerListing {
  /** The server. */
  public readonly server: SharedMcpServer;
  /** The providers that can't take it, each once; a teammate's `On` on one of them is unavailable too. */
  public readonly unavailable: readonly SharedMcpUnavailability[];
  /** Each variable the server names, once, with where it takes its value and whether a value is there on this machine. */
  public readonly variables: readonly SharedMcpVariable[];
  /** Whether a sign-in TeamRun started for the server is waiting for the browser or its exchange. */
  public readonly signingIn: boolean;
  /** Creates a validated immutable value; throws `ArgumentException` for a repeated provider or variable. */
  public constructor(server: SharedMcpServer, unavailable: readonly SharedMcpUnavailability[], variables?: readonly SharedMcpVariable[], signingIn?: boolean);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpServerListing;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters naming a shared MCP server. */
export declare class SharedMcpServerIdParams {
  /** The server's id. */
  public readonly serverId: string;
  /** Creates a validated immutable value. */
  public constructor(serverId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpServerIdParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters of `SharedMcpServerUpdate`: the server and its new definition. */
export declare class SharedMcpServerUpdateParams {
  /** The server's id. */
  public readonly serverId: string;
  /** The server's new definition. */
  public readonly definition: SharedMcpServerDefinition;
  /** Creates a validated immutable value. */
  public constructor(serverId: string, definition: SharedMcpServerDefinition);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpServerUpdateParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters of `SharedMcpProviderSet`: the server, the provider, and whether the server is on for it. */
export declare class SharedMcpProviderSetParams {
  /** The server's id. */
  public readonly serverId: string;
  /** The provider's id. */
  public readonly providerId: string;
  /** Whether the server is on for the provider. */
  public readonly on: boolean;
  /** Creates a validated immutable value. */
  public constructor(serverId: string, providerId: string, on: boolean);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpProviderSetParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters of `SharedMcpSecretSet`: the server, one of its variables, and its saved secret's reference, or `null` for the environment. */
export declare class SharedMcpSecretSetParams {
  /** The server's id. */
  public readonly serverId: string;
  /** The variable's name. */
  public readonly variable: string;
  /** The saved secret's reference, or `null` for the environment. */
  public readonly reference: string | null;
  /** Creates a validated immutable value; throws `ArgumentException` for a blank server, a name that isn't a variable's, or a reference of another form. */
  public constructor(serverId: string, variable: string, reference: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpSecretSetParams;
  /** Returns the wire representation, with `serverId`, `variable` and `reference`. */
  public toJson(): JsonObject;
}

/** Parameters of `SharedMcpTeammateSet`: the server, the teammate, and its setting; `AsProvider` removes the teammate's own. */
export declare class SharedMcpTeammateSetParams {
  /** The server's id. */
  public readonly serverId: string;
  /** The teammate's id. */
  public readonly teammateId: string;
  /** The teammate's setting. */
  public readonly setting: SharedMcpSetting;
  /** Creates a validated immutable value; throws `ArgumentException` for a setting that isn't one of the three. */
  public constructor(serverId: string, teammateId: string, setting: SharedMcpSetting);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): SharedMcpTeammateSetParams;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}
/**
 * A computer-use grant the permission center remembers for a chat: one app the chat may control, or the screen.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's path; `toJson` renders the canonical
 * wire shape.
 */
export declare class ComputerUseGrant {
  /** The remembered grant's id in the permission center. */
  public readonly id: string;
  /** The chat the grant was given in. */
  public readonly chatId: string;
  /** The chat's title, or `null` when it has none or is gone. */
  public readonly chatTitle: string | null;
  /** The teammate the grant was given to, or `null` for the chat's default teammate or one that is gone. */
  public readonly teammateName: string | null;
  /** The app's identity, a lowercase program path on Windows or bundle identifier on macOS; `null` for the screen. */
  public readonly app: string | null;
  /** The app's name as computer use reads it, or `null` for the screen and for an app whose name couldn't be read. */
  public readonly appName: string | null;
  /** The app's icon as a base64 PNG 64 pixels a side, or `null` for the screen and for an app whose icon couldn't be read. */
  public readonly appIcon: string | null;
  /** When the grant was given, as an ISO 8601 string. */
  public readonly grantedAt: string;
  /**
   * Initializes the grant.
   * @throws ArgumentException when `id`, `chatId` or `grantedAt` is blank, `app`, `appName` or `appIcon` is blank but not `null`, or the
   * screen's grant, whose `app` is `null`, has an app name or icon.
   */
  public constructor(id: string, chatId: string, chatTitle: string | null, teammateName: string | null, app: string | null, appName: string | null,
    appIcon: string | null, grantedAt: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ComputerUseGrant;
  /** Returns the wire representation, with `id`, `chatId`, `chatTitle`, `teammateName`, `app`, `appName`, `appIcon`, `grantedAt`. */
  public toJson(): JsonObject;
}

/**
 * A person's message that waits for a chat's running replies to end, kept in the database so it survives a restart.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's path; `toJson` renders the
 * canonical wire shape.
 */
export declare class WaitingMessage {
  /** The waiting message's id; the sent message gets its own. */
  public readonly id: string;
  /** How it goes. */
  public readonly delivery: MessageDelivery;
  /** The send it makes, as `MessageSend` takes it. */
  public readonly message: MessageSendParams;
  /** When it was added, as an ISO 8601 time. */
  public readonly createdAt: string;
  /** Why its send failed, when it did; a failed message stays, and the ones after it go. */
  public readonly failure: string | null;
  /**
   * Whether a client other than TeamRun's window added it or has edited it, so its requested mode is checked again when it is sent; a
   * message kept before this field existed reads as `false`.
   */
  public readonly fromOutside: boolean;
  /**
   * The strings the runtime cut to their first 4,096 characters to fit a reply or event under the frame limit, such as a long
   * `message.text`, each with its JSON path from the waiting message and its full length; empty when nothing was cut. The engine
   * keeps and sends the whole text.
   */
  public readonly clips: readonly ContentClip[];
  /** Why a steered message still waits while a reply runs, as the engine tells it now, or `null`; never stored. */
  public readonly hold: SteerHold | null;
  /**
   * Initializes the waiting message.
   * @throws ArgumentException when `id`, `createdAt` or a given `failure` is blank, or `message` has a sender token.
   */
  public constructor(id: string, delivery: MessageDelivery, message: MessageSendParams, createdAt: string, failure?: string | null, fromOutside?: boolean,
    clips?: readonly ContentClip[], hold?: SteerHold | null);
  /** The `Chat` id, the message's. */
  public get chatId(): string;
  /** The waiting message with another delivery, keeping its failure, its clips and whether it is from outside. */
  public withDelivery(delivery: MessageDelivery): WaitingMessage;
  /** The waiting message with another send, no failure and no clips, from outside when `fromOutside` says so, by default as it was. */
  public withMessage(message: MessageSendParams, fromOutside?: boolean): WaitingMessage;
  /** The waiting message with the failure of its send, keeping its clips and whether it is from outside. */
  public withFailure(failure: string): WaitingMessage;
  /** The waiting message with why it still waits. */
  public withHold(hold: SteerHold | null): WaitingMessage;
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): WaitingMessage;
  /** Returns the wire representation, with `id`, `chatId`, `delivery`, `message`, `createdAt`, `failure` when it failed, `fromOutside` when it is, `clips` when any and `hold` when held. */
  public toJson(): JsonObject;
}

/** What ended while the person had agents stopped, whose notice waits for Resume. */
export declare enum WaitingNoticeKind {
  /** A background command of the chat. */
  Command = "Command",
  /** A sub-agent of the chat. */
  SubAgent = "SubAgent",
  /** The replies the chat waited for in another chat. */
  Chat = "Chat",
  /** A line in a teammate's reply that reached no one. */
  Unreached = "Unreached"
}

/** One thing that ended while the person had agents stopped: its notice starts the chat's next turn after Resume. */
export declare class WaitingNotice {
  /** The notice's id. */
  public readonly id: string;
  /** What ended. */
  public readonly kind: WaitingNoticeKind;
  /** The command's or sub-agent's description or the other chat's title, or `null` when there is none. */
  public readonly name: string | null;
  /**
   * Initializes the notice.
   * @throws ArgumentException when `id` is blank.
   */
  public constructor(id: string, kind: WaitingNoticeKind, name: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromReader(reader: JsonReader): WaitingNotice;
  /** Returns the wire representation, with `id`, `kind` and `name`. */
  public toJson(): JsonObject;
}

/** The payload of `WaitingMessagesChanged` and the result of `WaitingMessageList`: a chat's waiting messages in the order they go. */
export declare class WaitingMessagesPayload {
  /** The `Chat` id. */
  public readonly chatId: string;
  /** The waiting messages, possibly none. */
  public readonly messages: readonly WaitingMessage[];
  /**
   * Whether more waiting messages follow the last one, since the runtime cut the list to fit one frame; a reader reads on
   * with `WaitingMessageList` and `WaitingListParams` after the last id it holds.
   */
  public readonly hasLater: boolean;
  /** The notices that wait for Resume while the person has agents stopped, in the order they go; none otherwise. */
  public readonly notices: readonly WaitingNotice[];
  /** Whether a message that left the queue has waited long to be saved, so that Stop can still take it back. */
  public readonly isSending: boolean;
  /**
   * The ids of the replies that wait in the chat for messages from other chats and whose message `MessageSteer` gives to the running reply now, in the order they go. An id
   * leaves the list once the running reply can't take its message, and `WaitingMessagesChanged` says so.
   */
  public readonly steerableReplyIds: readonly string[];
  /**
   * Initializes the payload.
   * @param hasLater Whether more waiting messages follow; `false` by default.
   * @param notices The notices that wait for Resume; none by default.
   * @param isSending Whether a message that left the queue has waited long to be saved; `false` by default.
   * @param steerableReplyIds The ids of the waiting replies whose message the running reply can take; none by default.
   * @throws ArgumentException when `chatId` is blank or a message is another chat's.
   */
  public constructor(chatId: string, messages: readonly WaitingMessage[], hasLater?: boolean, notices?: readonly WaitingNotice[],
    isSending?: boolean, steerableReplyIds?: readonly string[]);
  /** Reads a wire value and reports malformed fields at their JSON path; a value without `hasLater`, `notices`, `isSending` or `steerableReplyIds` has none. */
  public static fromJson(value: unknown, path?: string): WaitingMessagesPayload;
  /**
   * The payload with the messages after the one with `id`, or all of them when `id` is `null` or no message has it, with the same notices and steerable replies and no later ones.
   * @param id The last id a reader holds, or `null`.
   */
  public after(id: string | null): WaitingMessagesPayload;
  /** Returns the wire representation, with `chatId`, `messages`, `hasLater` and `isSending` when true, and `notices` and `steerableReplyIds` when any. */
  public toJson(): JsonObject;
}

/** Parameters of `WaitingMessageAdd`: the send and how it goes. */
export declare class WaitingMessageAddParams {
  /** The send, as `MessageSend` takes it, without a sender token. */
  public readonly message: MessageSendParams;
  /** How it goes. */
  public readonly delivery: MessageDelivery;
  /** Initializes the parameters. */
  public constructor(message: MessageSendParams, delivery: MessageDelivery);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): WaitingMessageAddParams;
  /** Returns the wire representation, with `message` and `delivery`. */
  public toJson(): JsonObject;
}

/** Parameters of `WaitingMessageEdit`: the waiting message and its new send. */
export declare class WaitingMessageEditParams {
  /** The `WaitingMessage` id. */
  public readonly id: string;
  /** The new send, for the same chat. */
  public readonly message: MessageSendParams;
  /**
   * Initializes the parameters.
   * @throws ArgumentException when `id` is blank.
   */
  public constructor(id: string, message: MessageSendParams);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): WaitingMessageEditParams;
  /** Returns the wire representation, with `id` and `message`. */
  public toJson(): JsonObject;
}

/** How a session outside TeamRun reaches teammates, as the Outside sessions view shows it. */
export declare class OutsideConnection {
  /** Whether the Outside sessions setting is on. */
  public readonly enabled: boolean;
  /** The endpoint's URL, on the port the setting names, whether or not it listens. */
  public readonly url: string;
  /** The outside token, or `null` while the setting is off and none was made yet. */
  public readonly token: string | null;
  /** Why the endpoint isn't listening while the setting is on, such as a port in use, or `null`. */
  public readonly failure: string | null;
  /** What the person should know while the endpoint listens, such as a token made again because the kept one couldn't be read, or `null`. */
  public readonly note: string | null;
  /**
   * Creates a validated immutable value.
   * @throws ArgumentException when the URL is blank, or the token, failure or note is given but blank.
   */
  public constructor(enabled: boolean, url: string, token: string | null, failure: string | null, note: string | null);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): OutsideConnection;
  /** Returns the wire representation. */
  public toJson(): JsonObject;
}

/** Parameters of `WaitingMessageRemove` and `WaitingMessageSendNow`: the waiting message. */
export declare class WaitingMessageIdParams {
  /** The `WaitingMessage` id. */
  public readonly id: string;
  /**
   * Initializes the parameters.
   * @throws ArgumentException when `id` is blank.
   */
  public constructor(id: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): WaitingMessageIdParams;
  /** Returns the wire representation, with `id`. */
  public toJson(): JsonObject;
}

/** Parameters of `ComputerUseGrantRevoke`: the grant to revoke. */
export declare class ComputerUseGrantIdParams {
  /** The `ComputerUseGrant` id. */
  public readonly grantId: string;
  /**
   * Initializes the parameters.
   * @throws ArgumentException when `grantId` is blank.
   */
  public constructor(grantId: string);
  /** Reads a wire value and reports malformed fields at their JSON path. */
  public static fromJson(value: unknown, path?: string): ComputerUseGrantIdParams;
  /** Returns the wire representation, with `grantId`. */
  public toJson(): JsonObject;
}

/** The name TeamRun gives a new profile folder it makes for a provider. */
export declare class ProfileFolderName {
  /**
   * Makes a folder name from a provider's label: each character a folder name can't hold becomes `-`, leading and trailing dots and
   * spaces go, the name keeps at most 60 characters, and a name Windows reserves for a device gets `_` before it.
   * @param label The provider's label.
   * @returns The folder's name, or `null` when the label leaves no character a folder name can use.
   */
  public static of(label: string): string | null;
}

/**
 * Whether a Claude Code reads its API key on file descriptor 3, for the provider adapter's route and the window's note alike: from
 * `Resources.claudeKeyDescriptorVersion` on, by the first `major.minor.patch` in its version output, where a prerelease of the gate itself counts
 * as below it.
 */
export declare class ClaudeKeyGate {
  /**
   * Tells whether the version reads its key on file descriptor 3; the platform isn't weighed, so Windows callers take the helper themselves.
   * @param version Claude Code's version output, such as `2.1.300 (Claude Code)`; `null` when unread.
   * @returns Whether it does; `false` for `null` or output without a `major.minor.patch`.
   */
  public static readsDescriptor(version: string | null): boolean;
}

/** Whether two profile folder paths name the same folder, as a provider's folder and a kind's usual folder are compared. */
export declare class ProfileFolderPath {
  /**
   * Compares two paths without their ends' separators and surrounding spaces; a Windows path, one that starts with a drive letter or
   * holds a backslash, compares in any case and with `/` read as `\`.
   * @param first One path.
   * @param second The other path.
   * @returns `true` when both name the same folder.
   */
  public static isSame(first: string, second: string): boolean;
}

/** Validation and canonical comparison for participant names. */
export declare class TeammateName {
  /**
   * Requires 1 to 100 Unicode code points after NFC normalization, each mark one of them: words that start with a letter, decimal digit, dash or
   * underscore and go on with those or marks, such as accents and vowel signs, one space apart.
   */
  public static validate(name: string): void;
  /** Reads a name with the same character/length limits and reports failures at the name field path. */
  public static read(reader: JsonReader): string;
  /**
   * Produces the NFC-normalized lowercase lookup key, with each run of whitespace made one space and the ends trimmed, without changing the
   * displayed name; two names with the same key are one teammate's.
   */
  public static key(name: string): string;
  /**
   * The first letter of each of the name's first two words, in upper case: "CR" for "Code Reviewer", "A" for "Alice".
   */
  public static initials(name: string): string;
}

/**
 * Keeps JSON within a number of nested levels, so a value a provider sent always reads again. An object counts as one level, and each
 * object or array within it as one more.
 */
export declare class JsonDepth {
  /**
   * Tells whether a step's or an approval's payload had a part left out because it nested too deep.
   */
  public static isCut(payload: JsonValue): boolean;
  /**
   * Returns the value with each object or array beyond the levels replaced by a short text that says so; the same value when it nests no deeper.
   * @param value The value.
   * @param levels The most levels to keep.
   */
  public static limit(value: JsonValue, levels: number): JsonValue;
  /**
   * Checks a value as `JsonReader.toJsonValue` does, except that what nests deeper than `JsonReader.maximumDepth` is replaced, not refused.
   */
  public static read(value: unknown, path?: string): JsonValue;
  /**
   * Parses a JSON object as `JsonReader.parse` does, except that what nests deeper than `JsonReader.maximumDepth` is replaced, not refused.
   */
  public static parse(text: string, path?: string): JsonReader;
  /**
   * Parses any JSON value as `JsonReader.parseValue` does, except that what nests deeper than `JsonReader.maximumDepth` is replaced, not refused.
   */
  public static parseValue(text: string, path?: string): JsonValue;
}

/** The order every list of providers or teammates shows them in. */
export declare class NameOrder {
  /**
   * Returns the items sorted by the first name, then by each next one where the earlier names tie, in the runtime's language with case
   * ignored and accents kept, so "Émile" sorts beside "emile" after "edgar"; items whose names all tie keep their order.
   */
  public static sort<T>(items: readonly T[], ...names: readonly ((item: T) => string)[]): readonly T[];
}

/**
 * Cuts text to a length without splitting a character a person sees as one: a cut ends on a grapheme boundary, so a surrogate pair,
 * a joiner sequence such as 👩‍💻, a flag, a skin tone, a keycap and a decomposed accent stay whole or go whole.
 */
export declare class TextCut {
  /**
   * Returns the longest start of the text that ends on a grapheme boundary and is at most the limit in UTF-16 code units.
   * @param text The text.
   * @param limit The most UTF-16 code units the start may hold.
   */
  public static toUnits(text: string, limit: number): string;

  /**
   * Returns the longest start of the text that ends on a grapheme boundary and is at most the limit in code points.
   * @param text The text.
   * @param limit The most code points the start may hold.
   */
  public static toPoints(text: string, limit: number): string;
}

/**
 * TeamRun's MCP server: MCP's JSON-RPC with only `initialize`, `ping`, `tools/list`, `tools/call` and
 * `notifications/cancelled`, over any {@link IMcpTransport}.
 * @remarks
 * It answers a request it can't read with the JSON-RPC errors `-32600`, `-32601` and `-32602`, and a host's listing
 * failure with `-32603`. A host's call failure becomes an `isError` result with its message. A cancelled request, or one
 * still running when the transport closes, is aborted and gets no answer.
 * @example
 * ```ts
 * import { McpServer, type IMcpToolHost, type IMcpTransport } from "@noldova/teamrun.protocol";
 *
 * export function serve(host: IMcpToolHost, transport: IMcpTransport): Promise<void> {
 *   return new McpServer(host, "1.0.0", "TeamRun's tools.").connect(transport);
 * }
 * ```
 */
export declare class McpServer {
  /**
   * Creates the server.
   * @param host Lists and calls the tools.
   * @param version The version `initialize` reports for the server.
   * @param instructions The instructions `initialize` gives the client, or null for none.
   */
  public constructor(host: IMcpToolHost, version: string, instructions?: string | null);
  /**
   * The `tools/call` result of a failed call.
   * @param text What failed, for the agent.
   * @returns A result with the text and `isError`.
   */
  public static toolError(text: string): JsonObject;
  /**
   * Serves one client over the transport, and starts it.
   * @param transport The client's transport; the server sets its `onmessage` and `onclose`.
   */
  public connect(transport: IMcpTransport): Promise<void>;
  /**
   * Aborts the calls in flight and closes the transport.
   */
  public close(): Promise<void>;
}

/**
 * What TeamRun's MCP endpoint asks for a session token's tools: the session token.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class McpToolListParams {
  /** The session token, from the request's bearer authorization. */
  public readonly token: string;
  /**
   * Initializes the parameters.
   * @param token The session token.
   * @throws ArgumentException when `token` is blank.
   */
  public constructor(token: string);
  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `token`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): McpToolListParams;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `token`.
   */
  public toJson(): JsonObject;
}

/**
 * What TeamRun's MCP endpoint asks to call a tool with: the session token, the tool's name and its arguments.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class McpToolCallParams {
  /** The session token, from the request's bearer authorization. */
  public readonly token: string;
  /** The tool's name. */
  public readonly name: string;
  /** The call's arguments. */
  public readonly arguments: JsonObject;
  /**
   * Initializes the parameters.
   * @param token The session token.
   * @param name The tool's name.
   * @param input The call's arguments.
   * @throws ArgumentException when `token` or `name` is blank.
   */
  public constructor(token: string, name: string, input: JsonObject);
  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, expected to carry `token`, `name` and the object `arguments`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid; the exception names the field's path.
   */
  public static fromJson(value: unknown, path?: string): McpToolCallParams;
  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `token`, `name` and `arguments`.
   */
  public toJson(): JsonObject;
}

/**
 * The environment variable that gives a teammate's process the token of its turn, so `teamrun send` run from it is sent as that
 * teammate from that chat.
 */
export declare class SenderEnvironment {
  /** The variables for a teammate's turn with this token. */
  public static of(token: string): Readonly<Record<string, string>>;
  /** The turn's token an environment carries, or null when it carries none. */
  public static read(environment: Readonly<Record<string, string | undefined>>): string | null;
}

/**
 * Resolves mentions, excluding code, escapes, email addresses and quoted lines, which begin with `>` after at most three spaces.
 * A mention token, `[@<label>](mention:<teammate id>)`, mentions its teammate whatever its label says. At each other `@` it matches the
 * longest available name that the following words spell, one space or more apart; a name ends where its last word does, so "@Code Reviewers"
 * mentions "Code", not "Code Reviewer". When no name matches, a first word that begins exactly one available name mentions that teammate,
 * so "@Chat" mentions "Chat GPT" unless another teammate's name also begins with "Chat".
 * A code block runs to a line that holds only its own marker, at least as long, or to the text's end. A `_` that closes an emphasis opened on
 * the line isn't part of a name, unless a teammate's name ends with it, so "__@Bob__" mentions "Bob" and "@Bob_" no one.
 * Code inside a sentence, closed or not, ends before a line that opens a code block.
 */
export declare class MentionResolver {
  /**
   * Returns unique matches in text order with their identity and name snapshots.
   */
  public static resolve(text: string, available: readonly TeammateMention[]): readonly TeammateMention[];
  /**
   * Returns the unique teammates that text a teammate wrote names, such as its reply or its send, in text order, as `resolve` does, except
   * that a name inside quotation marks is text. A quote opens at a quotation mark that no letter, digit or `_` comes right before, and closes
   * at its closing mark on the same line that none of them comes right after, so the marks in `'90s` and `didn't` close nothing.
   * An opening mark with no closing mark on its line quotes nothing.
   * @param text The text the teammate wrote.
   * @param available The identities and displayed names available for resolution.
   * @returns Matches in text order with their identity and name snapshots.
   */
  public static resolveTeammateText(text: string, available: readonly TeammateMention[]): readonly TeammateMention[];
  /**
   * Returns the unique teammates that text a teammate wrote addresses, in text order: the mentions `resolveTeammateText` finds that start
   * the text or a line, after at most three spaces, a list marker such as `-` or `1.` and emphasis such as `**`, and the mentions that follow
   * an addressed mention on its line with only emphasis, spaces, tabs, a comma or "and" between them.
   * So "@Reviewer, @Tester: please check" and "- **@Reviewer** and @Tester" address both, while "ask @Reviewer", "> @Reviewer" and a line
   * indented four spaces or a tab, as code is, address no one.
   * @param text The text the teammate wrote.
   * @param available The identities and displayed names available for resolution.
   * @returns Matches in text order with their identity and name snapshots.
   */
  public static resolveAddressed(text: string, available: readonly TeammateMention[]): readonly TeammateMention[];
  /**
   * Finds every mention that addresses its teammate, as `resolveAddressed` reads them, without deduplicating names.
   * @param text The text the teammate wrote.
   * @param available The identities and displayed names available for resolution.
   * @returns Occurrences in text order, with an exclusive end offset.
   */
  public static findAddressed(text: string, available: readonly TeammateMention[]): readonly MentionSpan[];
  /**
   * Finds every resolved occurrence outside code, escapes and quoted lines, without deduplicating names.
   * @param text The original text whose UTF-16 offsets are returned.
   * @param available The identities and displayed names available for resolution.
   * @returns Occurrences in text order, with an exclusive end offset.
   */
  public static find(text: string, available: readonly TeammateMention[]): readonly MentionSpan[];
  /**
   * Whether the line at a position is a quoted one, which begins with `>` after at most three spaces, so a mention there names no one.
   * @param text The text the position is in.
   * @param position The UTF-16 offset of a character of the line, or of its end.
   */
  public static isQuoted(text: string, position: number): boolean;
  /**
   * Writes each mention token outside code and escapes, one in a quoted line too, as `@` and the name the caller gives for it, and leaves
   * the rest of the text as it is.
   * @param text The text with mention tokens.
   * @param nameOf The name to write for a token, without the `@`.
   * @returns The text with the tokens written as names.
   */
  public static rewrite(text: string, nameOf: (token: MentionToken) => string): string;
}

/**
 * A mention token, `[@<label>](mention:<teammate id>)`, a markdown link that ties the label, the full name or its first words, to a teammate.
 */
export declare class MentionToken {
  /**
   * The id of the teammate it mentions.
   */
  public readonly teammateId: string;
  /**
   * The label it shows after the `@`.
   */
  public readonly label: string;
  /**
   * Where it starts in the text, as a UTF-16 offset.
   */
  public readonly start: number;
  /**
   * Where it ends in the text, an exclusive UTF-16 offset.
   */
  public readonly end: number;

  /**
   * Initializes a token found in a text.
   */
  public constructor(teammateId: string, label: string, start: number, end: number);

  /**
   * Writes the token for a teammate.
   * @param teammateId The teammate's id, without spaces or parentheses.
   * @param label The label after the `@`, without `]` or a line break.
   * @returns The token's text.
   * @throws ArgumentException when the id or the label can't be written in a token.
   */
  public static format(teammateId: string, label: string): string;

  /**
   * Reads the token that starts at an offset of a text.
   * @param text The text.
   * @param start The offset of the token's `[`.
   * @returns The token, or null when none starts there.
   */
  public static at(text: string, start: number): MentionToken | null;
}

/**
 * A resolved mention and its half-open UTF-16 range in the input text.
 */
export declare class MentionSpan {
  /**
   * The resolved identity and name snapshot.
   */
  public readonly mention: TeammateMention;
  /**
   * The inclusive start offset, at the at-sign.
   */
  public readonly start: number;
  /**
   * The exclusive end offset.
   */
  public readonly end: number;
  /**
   * Records an occurrence found by the resolver.
   * @param mention The resolved identity and name.
   * @param start The inclusive UTF-16 start offset.
   * @param end The exclusive UTF-16 end offset.
   */
  public constructor(mention: TeammateMention, start: number, end: number);
}

/**
 * An action a failed reply offers, named in its error detail's payload under `Resources.actionField`.
 */
export declare enum ReplyAction {
  /**
   * The provider doesn't offer the model the reply asked for: open the teammate, or the composer's model menu, refresh the models, and choose one.
   */
  ChooseModel = "ChooseModel",
  /**
   * The reply failed again in the session the teammate's last reply failed in: start a new session for that teammate in the chat.
   */
  NewSession = "NewSession",
  /**
   * The reply reached the most steps one reply may take, `teamrun.replyStepLimit`: send a message to continue it, or raise the setting. The
   * error detail's text says so itself.
   */
  RaiseStepLimit = "RaiseStepLimit",
  /**
   * The provider isn't signed in, or its service refused the sign-in: sign in on the Providers page. The error detail's text says so itself.
   */
  SignIn = "SignIn",
  /**
   * TeamRun's database is damaged: restore it from a backup that passed its check, while `MethodName.RestorableBackupRead` finds one.
   */
  RestoreBackup = "RestoreBackup"
}

/**
 * Placement of role instructions in the provider request.
 */
export declare enum RoleApplication {
  /**
   * Native harness instruction field.
   */
  Instructions = "Instructions",
  /**
   * Explicit prompt fallback.
   */
  Prompt = "Prompt"
}

/**
 * How full a provider's session context is, as the provider reports it; TeamRun computes no figure.
 */
export declare class ContextUsage {
  /**
   * The tokens in the session's context.
   */
  public readonly usedTokens: number;
  /**
   * The context window's size in tokens.
   */
  public readonly windowTokens: number;
  /**
   * The context use at which the provider compacts the session, in tokens, or `null` when it doesn't say.
   */
  public readonly compactAtTokens: number | null;

  /**
   * Initializes the context use.
   * @param usedTokens The tokens in the context, a non-negative integer.
   * @param windowTokens The window's size, a positive integer.
   * @param compactAtTokens The compaction point, a positive integer, or `null`.
   * @throws ArgumentException when a figure is out of range.
   */
  public constructor(usedTokens: number, windowTokens: number, compactAtTokens: number | null);

  /**
   * Reads the context use from untrusted JSON.
   * @param value The untrusted value, with the integers `usedTokens` and `windowTokens` and the nullable integer `compactAtTokens`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The context use.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): ContextUsage;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;

  /**
   * Checks a token count.
   * @param value The count.
   * @param name The parameter's name, for the exception.
   * @throws ArgumentException when the count isn't a non-negative safe integer.
   */
  public static throwIfNotCount(value: number, name: string): void;
}

/**
 * What a teammate's next reply in one chat will use, as `ChatReplySettingsList` returns it.
 */
export declare class ChatReplySettings {
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * The `Teammate` id, or null for the chat's default teammate.
   */
  public readonly teammateId: string | null;
  /**
   * The id of the provider the reply will run on, or null for the usual account of its kind.
   */
  public readonly providerId: string | null;
  /**
   * The settings the reply will ask its provider for.
   */
  public readonly requested: RequestedSettings;
  /**
   * The names of the fields of `requested` that are set in this chat; the others come from the teammate, or from the fallback a limit moves it to.
   */
  public readonly chosen: readonly string[];
  /**
   * Whether the provider's last read list of models no longer has the model.
   */
  public readonly unavailableModel: boolean;
  /**
   * The model and effort the running reply runs with, or else the last one ran with, when they differ from the next reply's; null when they are the
   * same or unknown.
   */
  public readonly ran: ChatMemberSettings | null;

  /**
   * Initializes what the teammate's next reply in the chat will use.
   * @throws ArgumentException when the chat's id or a given id is blank.
   */
  public constructor(chatId: string, teammateId: string | null, providerId: string | null, requested: RequestedSettings, chosen: readonly string[],
    unavailableModel?: boolean, ran?: ChatMemberSettings | null);

  /**
   * Reads what the teammate's next reply in the chat will use from untrusted JSON.
   * @param value The untrusted value, as `toJson` writes it.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or has another type.
   */
  public static fromJson(value: unknown, path?: string): ChatReplySettings;

  /**
   * Whether a field of `requested` is set in this chat.
   * @param field The field's name, such as `model`.
   */
  public isChosen(field: string): boolean;

  /**
   * Returns the JSON form.
   */
  public toJson(): JsonObject;
}

/**
 * The names a person sees for the models of one provider, with their efforts and speeds.
 */
export declare class ModelNames {
  /**
   * Initializes the names.
   * @param models The provider's models.
   */
  public constructor(models: readonly ProviderModel[]);

  /**
   * The name of an effort or speed no model names: its id with a capital first letter.
   */
  public static levelName(level: string): string;

  /**
   * Finds a model, or the one that lists the given id among its efforts; the provider's default for null.
   */
  public modelOf(model: string | null): ProviderModel | undefined;

  /**
   * Finds the model that lists the given id among its efforts, when no model has that id.
   */
  public familyOf(model: string | null): ProviderModel | undefined;

  /**
   * The effort a model runs with when none is chosen: the one the provider is configured with, or else the model's default; null when it isn't known.
   */
  public selectedEffortOf(model: string | null): string | null;

  /**
   * A model's name, or its id when no model has it; null for a provider's default that isn't known.
   */
  public modelName(model: string | null): string | null;

  /**
   * The name of an effort of a model; for null, that of the one the model then runs with, or null when it isn't known.
   */
  public effortName(model: string | null, effort: string | null): string | null;

  /**
   * The name of a speed of a model.
   */
  public speedName(model: string | null, speed: string): string;
}

/**
 * What a running reply runs with, as the names a person sees, as `RunningSettingsRead` returns it.
 */
export declare class RunningSettings {
  /**
   * The provider's name.
   */
  public readonly provider: string;
  /**
   * The model's name, or null when the provider hasn't said which one it is.
   */
  public readonly model: string | null;
  /**
   * The effort's name, or null when the model has none or the provider hasn't said.
   */
  public readonly effort: string | null;
  /**
   * The speed's name, or null when none is chosen.
   */
  public readonly speed: string | null;
  /**
   * The permission mode's name, or null when the provider has none.
   */
  public readonly mode: string | null;

  /**
   * Initializes what the reply runs with.
   * @throws ArgumentException when the provider's name is blank.
   */
  public constructor(provider: string, model: string | null, effort: string | null, speed: string | null, mode: string | null);

  /**
   * Reads what the reply runs with from untrusted JSON.
   * @param value The untrusted value; a field that isn't set is left out.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field has another type.
   */
  public static fromJson(value: unknown, path?: string): RunningSettings;

  /**
   * Returns the JSON form, without the fields that are null.
   */
  public toJson(): JsonObject;
}

/**
 * Parameters of `RunningSettingsRead`.
 */
export declare class RunningSettingsParams {
  /**
   * The running turn's sender token.
   */
  public readonly senderToken: string;

  /**
   * Initializes the parameters.
   * @throws ArgumentException when the token is blank.
   */
  public constructor(senderToken: string);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, with `senderToken`.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when the token is missing or blank.
   */
  public static fromJson(value: unknown, path?: string): RunningSettingsParams;

  /**
   * Returns the JSON form.
   */
  public toJson(): JsonObject;
}

/**
 * What a teammate uses in one chat instead of its own settings, as `TeammateChatSettingsList` returns it.
 */
export declare class TeammateChatSettings {
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * The chat's title.
   */
  public readonly title: string;
  /**
   * The permission mode chosen in the chat, or null when the teammate's own applies there.
   */
  public readonly mode: string | null;
  /**
   * The model, effort and speed chosen in the chat, or null when the teammate's own apply there.
   */
  public readonly settings: ChatMemberSettings | null;

  /**
   * Initializes what the teammate uses in the chat.
   * @throws ArgumentException when the id, the title or a given mode is blank.
   */
  public constructor(chatId: string, title: string, mode: string | null, settings: ChatMemberSettings | null);

  /**
   * Reads what the teammate uses in the chat from untrusted JSON.
   * @param value The untrusted value, with `chatId`, `title`, `mode` and `settings`.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or has another type.
   */
  public static fromJson(value: unknown, path?: string): TeammateChatSettings;

  /**
   * Returns the JSON form.
   */
  public toJson(): JsonObject;
}

/**
 * What a teammate last said: its latest completed reply that has text, in any chat, as `TeammateLastReplyList` returns it.
 */
export declare class TeammateLastReply {
  /**
   * The `Teammate` id.
   */
  public readonly teammateId: string;
  /**
   * The reply's chat id.
   */
  public readonly chatId: string;
  /**
   * The reply's message id.
   */
  public readonly messageId: string;
  /**
   * The reply's Text details, joined by spaces.
   */
  public readonly text: string;
  /**
   * ISO 8601 timestamp of the reply's end.
   */
  public readonly endedAt: string;

  /**
   * Initializes the teammate's last reply.
   * @throws ArgumentException when a field is blank.
   */
  public constructor(teammateId: string, chatId: string, messageId: string, text: string, endedAt: string);

  /**
   * Reads the teammate's last reply from untrusted JSON.
   * @param value The untrusted value, with `teammateId`, `chatId`, `messageId`, `text` and `endedAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or blank.
   */
  public static fromJson(value: unknown, path?: string): TeammateLastReply;

  /**
   * The last reply a message makes for its teammate, or `null` unless it is a teammate's completed reply whose Text details hold more than whitespace.
   * @param message The message.
   */
  public static of(message: Message): TeammateLastReply | null;

  /**
   * Whether the other last reply has the same fields.
   * @param other The other last reply.
   */
  public equals(other: TeammateLastReply): boolean;

  /**
   * Writes the last reply as JSON.
   */
  public toJson(): JsonObject;
}

/**
 * A teammate's latest reply in a chat that reports usage, with its time, as `TeammateUsageList` returns it.
 */
export declare class TeammateUsage {
  /**
   * The `Teammate` id.
   */
  public readonly teammateId: string;
  /**
   * The chat's id.
   */
  public readonly chatId: string;
  /**
   * The reply's message id.
   */
  public readonly messageId: string;
  /**
   * ISO 8601 timestamp of the reply's start, as TeamRun measured it, or `null` when it hasn't started.
   */
  public readonly startedAt: string | null;
  /**
   * ISO 8601 timestamp of the reply's end, as TeamRun measured it, or `null` while it runs.
   */
  public readonly endedAt: string | null;
  /**
   * What the reply used, as its provider reported it; its context is the chat's context for the teammate.
   */
  public readonly usage: ReplyUsage;

  /**
   * Initializes the teammate's usage.
   * @param teammateId The teammate's id.
   * @param chatId The chat's id.
   * @param messageId The reply's id.
   * @param startedAt The reply's start, or `null`.
   * @param endedAt The reply's end, or `null`.
   * @param usage What the reply used.
   * @throws ArgumentException when an id or a time is blank.
   */
  public constructor(teammateId: string, chatId: string, messageId: string, startedAt: string | null, endedAt: string | null, usage: ReplyUsage);

  /**
   * Reads the teammate's usage from untrusted JSON.
   * @param value The untrusted value, with `teammateId`, `chatId`, `messageId`, the nullable `startedAt` and `endedAt`, and `usage`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The teammate's usage.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): TeammateUsage;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * What a teammate worked on, as `TeammateWorkRead` returns it, for its Organization card.
 */
export declare class TeammateWork {
  /**
   * The `Teammate` id.
   */
  public readonly teammateId: string;
  /**
   * The working folder of the chat the teammate last answered in, or `null` when it hasn't answered.
   */
  public readonly folder: string | null;
  /**
   * The working folder of each chat the teammate answered in, each once, the latest answered first.
   */
  public readonly folders: readonly string[];
  /**
   * The Markdown and text files the teammate's replies created or changed, each once, the latest changed first.
   */
  public readonly documents: readonly TeammateDocument[];

  /**
   * Initializes the teammate's work.
   * @param teammateId The teammate's id.
   * @param folder The latest chat's folder, or `null`.
   * @param folders The chats' folders.
   * @param documents The documents.
   * @throws ArgumentException when the id is blank, or `folder` isn't one of `folders`.
   */
  public constructor(teammateId: string, folder: string | null, folders: readonly string[], documents: readonly TeammateDocument[]);

  /**
   * Reads the teammate's work from untrusted JSON.
   * @param value The untrusted value, with `teammateId`, the nullable `folder`, `folders` and `documents`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The teammate's work.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): TeammateWork;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * A flag a teammate raised for the person: something to decide or look at that can wait.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PersonFlag {
  /**
   * The flag's id.
   */
  public readonly id: string;

  /**
   * The id of the chat it was raised in.
   */
  public readonly chatId: string;

  /**
   * The id of the teammate that raised it, or `null` for the chat's default teammate.
   */
  public readonly teammateId: string | null;

  /**
   * The id of the reply that raised it.
   */
  public readonly messageId: string;

  /**
   * The sequence of that reply in its chat.
   */
  public readonly messageSequence: number;

  /**
   * The flag's one line, at most 200 characters.
   */
  public readonly line: string;

  /**
   * ISO 8601 timestamp of when it was raised.
   */
  public readonly createdAt: string;

  /**
   * The answer the teammate suggests, which **Answer** puts into the message box, or `null`.
   */
  public readonly suggestedAnswer: string | null;

  /**
   * Initializes the value.
   * @param id The flag's id.
   * @param chatId The id of the chat it was raised in.
   * @param teammateId The id of the teammate that raised it, or `null` for the chat's default teammate.
   * @param messageId The id of the reply that raised it.
   * @param messageSequence The sequence of that reply in its chat.
   * @param line The flag's one line, at most 200 characters.
   * @param createdAt ISO 8601 timestamp of when it was raised.
   * @param suggestedAnswer The answer the teammate suggests, or `null`, the default.
   * @throws ArgumentException when a value is blank, or the line or the suggested answer isn't one line of at most 200 characters.
   * @throws ArgumentOutOfRangeException when the sequence isn't a whole number from 0.
   */
  public constructor(id: string, chatId: string, teammateId: string | null, messageId: string, messageSequence: number, line: string,
    createdAt: string, suggestedAnswer?: string | null);

  /**
   * Checks a flag's line.
   * @param line The line.
   * @throws ArgumentException when it is blank, longer than 200 characters or holds a line break.
   */
  public static requireLine(line: string): void;

  /**
   * Checks the line of a flag a teammate raises now; a flag stored earlier keeps a line this refuses.
   * @param line The line.
   * @throws ArgumentException when {@link PersonFlag.requireLine} refuses it, it holds a control or invisible character, or nothing in it shows.
   */
  public static requireSeenLine(line: string): void;

  /**
   * Checks a suggested answer.
   * @param answer The answer, or `null` for none.
   * @throws ArgumentException when nothing in it shows, it is longer than 200 characters, or it holds a line break or a control or invisible character.
   */
  public static requireSuggestedAnswer(answer: string | null): void;

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): PersonFlag;

  /**
   * Reads the value from a reader already at it.
   * @param reader The reader.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromReader(reader: JsonReader): PersonFlag;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * The payload of `PersonFlagsChanged`: all of a chat's open flags, the oldest first.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PersonFlagsPayload {
  /**
   * The chat's id.
   */
  public readonly chatId: string;

  /**
   * The chat's open flags, possibly none.
   */
  public readonly flags: readonly PersonFlag[];

  /**
   * Initializes the value.
   * @param chatId The chat's id.
   * @param flags The chat's open flags, possibly none.
   * @throws ArgumentException when `chatId` is blank or a flag is another chat's.
   */
  public constructor(chatId: string, flags: readonly PersonFlag[]);

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): PersonFlagsPayload;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * The result of `PersonFlagList`: every chat's open flags, the oldest first.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PersonFlagList {
  /**
   * The flags, possibly none.
   */
  public readonly flags: readonly PersonFlag[];

  /**
   * Initializes the value.
   * @param flags The flags, possibly none.
   */
  public constructor(flags: readonly PersonFlag[]);

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): PersonFlagList;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of `WaitingMessagesTake`.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class WaitingMessagesTakeParams {
  /**
   * The sender token of the running turn.
   */
  public readonly senderToken: string;

  /**
   * Initializes the value.
   * @param senderToken The sender token of the running turn.
   * @throws ArgumentException when the token is blank.
   */
  public constructor(senderToken: string);

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): WaitingMessagesTakeParams;

  /**
   * Renders the value as JSON.
   * @returns The canonical wire shape.
   */
  public toJson(): JsonObject;
}

/**
 * A waiting message that stays until the running reply ends, and why.
 */
export declare class LeftMessage {
  /**
   * The name of the teammate that sent it, or `null` for the person.
   */
  public readonly from: string | null;

  /**
   * Why it stays.
   */
  public readonly reason: string;

  /**
   * Initializes the value.
   * @param from The name of the teammate that sent it, or `null` for the person.
   * @param reason Why it stays.
   * @throws ArgumentException when the reason is blank.
   */
  public constructor(from: string | null, reason: string);

  /**
   * Reads the value from untrusted JSON.
   * @param reader The object's reader.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromReader(reader: JsonReader): LeftMessage;

  /**
   * Renders the value as JSON.
   * @returns The canonical wire shape.
   */
  public toJson(): JsonObject;
}

/**
 * The result of `WaitingMessagesTake`.
 */
export declare class WaitingMessagesTaken {
  /**
   * How many of the person's messages come into the reply.
   */
  public readonly fromPerson: number;

  /**
   * How many of teammates' messages come into the reply.
   */
  public readonly fromOthers: number;

  /**
   * The messages that stay, the person's first.
   */
  public readonly left: readonly LeftMessage[];

  /**
   * Initializes the value.
   * @param fromPerson How many of the person's messages come into the reply.
   * @param fromOthers How many of teammates' messages come into the reply.
   * @param left The messages that stay, the person's first.
   */
  public constructor(fromPerson: number, fromOthers: number, left: readonly LeftMessage[]);

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): WaitingMessagesTaken;

  /**
   * Renders the value as JSON.
   * @returns The canonical wire shape.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of `PersonAnswer`: a running turn's answer to the messages the person sent into its reply.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PersonAnswerParams {
  /**
   * The sender token of the running turn.
   */
  public readonly senderToken: string;

  /**
   * The answer as the person reads it, in Markdown.
   */
  public readonly text: string;

  /**
   * Initializes the value.
   * @param senderToken The sender token of the running turn.
   * @param text The answer as the person reads it, in Markdown.
   * @throws ArgumentException when a value is blank.
   */
  public constructor(senderToken: string, text: string);

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): PersonAnswerParams;

  /**
   * Renders the value as JSON.
   * @returns The canonical wire shape.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of `PersonFlagAdd`: a flag a running turn raises.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PersonFlagAddParams {
  /**
   * The sender token of the running turn.
   */
  public readonly senderToken: string;

  /**
   * The flag's one line, at most 200 characters.
   */
  public readonly line: string;

  /**
   * The answer the teammate suggests, or `null`.
   */
  public readonly suggestedAnswer: string | null;

  /**
   * Initializes the value.
   * @param senderToken The sender token of the running turn.
   * @param line The flag's one line, at most 200 characters.
   * @param suggestedAnswer The answer the teammate suggests, or `null`, the default.
   * @throws ArgumentException when a value is blank, or the line or the suggested answer isn't one line of at most 200 characters or holds a control or
   * invisible character.
   */
  public constructor(senderToken: string, line: string, suggestedAnswer?: string | null);

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): PersonFlagAddParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of `PersonFlagRemove`: a flag a running turn takes back.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PersonFlagRemoveParams {
  /**
   * The sender token of the running turn.
   */
  public readonly senderToken: string;

  /**
   * The flag's id.
   */
  public readonly flagId: string;

  /**
   * Initializes the value.
   * @param senderToken The sender token of the running turn.
   * @param flagId The flag's id.
   * @throws ArgumentException when a value is blank.
   */
  public constructor(senderToken: string, flagId: string);

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): PersonFlagRemoveParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * The parameters of `PersonFlagDone`: the flag the person is done with.
 *
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PersonFlagIdParams {
  /**
   * The flag's id.
   */
  public readonly flagId: string;

  /**
   * Initializes the value.
   * @param flagId The flag's id.
   * @throws ArgumentException when a value is blank.
   */
  public constructor(flagId: string);

  /**
   * Reads the value from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The value read.
   * @throws JsonException when a field is missing or malformed; the exception names its path.
   */
  public static fromJson(value: unknown, path?: string): PersonFlagIdParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * A pull request a teammate opened in a chat through the GitHub module's `git_github_pr_create` tool.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class CreatedPullRequest {
  /**
   * The id of the chat whose teammate opened it.
   */
  public readonly chatId: string;
  /**
   * The host's name, such as `github.com`.
   */
  public readonly host: string;
  /**
   * The repository's path on the host, as `owner/repository`.
   */
  public readonly path: string;
  /**
   * The pull request's number.
   */
  public readonly number: number;
  /**
   * The branch it was opened from.
   */
  public readonly branch: string;
  /**
   * The pull request's page.
   */
  public readonly url: string;
  /**
   * ISO 8601 timestamp of when the chat kept it.
   */
  public readonly createdAt: string;

  /**
   * Initializes the pull request.
   * @param chatId The chat's id.
   * @param host The host's name.
   * @param path The repository's path, as `owner/repository`.
   * @param number The pull request's number, 1 or more.
   * @param branch The branch it was opened from.
   * @param url The pull request's page.
   * @param createdAt When the chat kept it.
   * @throws ArgumentException when a text is blank.
   * @throws ArgumentOutOfRangeException when `number` isn't a whole number of 1 or more.
   */
  public constructor(chatId: string, host: string, path: string, number: number, branch: string, url: string, createdAt: string);

  /**
   * Reads the pull request from untrusted JSON.
   * @param value The untrusted value, with `chatId`, `host`, `path`, `number`, `branch`, `url` and `createdAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The pull request.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): CreatedPullRequest;

  /**
   * Reads the pull request from a reader over an untrusted object.
   * @param reader The reader.
   * @returns The pull request.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromReader(reader: JsonReader): CreatedPullRequest;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * Result of `CreatedPullRequestList`: the pull requests teammates opened through the GitHub module's tool, the newest first.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class CreatedPullRequestList {
  /**
   * The pull requests, the newest first.
   */
  public readonly pullRequests: readonly CreatedPullRequest[];

  /**
   * Initializes the list.
   * @param pullRequests The pull requests.
   */
  public constructor(pullRequests: readonly CreatedPullRequest[]);

  /**
   * Reads the list from untrusted JSON.
   * @param value The untrusted value, with `pullRequests`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The list.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): CreatedPullRequestList;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object with `pullRequests`.
   */
  public toJson(): JsonObject;
}

/**
 * A repository teammates pushed branches to, and the payload of `BranchPushed`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PushedRepository {
  /** The host's name, such as `github.com`. */
  public readonly host: string;
  /** The repository's path on the host, as `owner/repository`. */
  public readonly path: string;

  /**
   * Initializes it.
   * @param host The host's name, such as `github.com`.
   * @param path The repository's path on the host, as `owner/repository`.
   * @throws ArgumentException when a text is blank.
   */
  public constructor(host: string, path: string);

  /**
   * Reads it from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): PushedRepository;

  /**
   * Reads it from a reader over an untrusted object.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromReader(reader: JsonReader): PushedRepository;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * An open pull request as a host lists it: its number, the branch it was opened from and its page.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PullRequestHead {
  /** The pull request's number. */
  public readonly number: number;
  /** The branch it was opened from, in the repository itself. */
  public readonly branch: string;
  /** The pull request's page. */
  public readonly url: string;

  /**
   * Initializes it.
   * @param number The pull request's number.
   * @param branch The branch it was opened from, in the repository itself.
   * @param url The pull request's page.
   * @throws ArgumentException when a text is blank.
   * @throws ArgumentOutOfRangeException when the number isn't a whole number of 1 or more.
   */
  public constructor(number: number, branch: string, url: string);

  /**
   * Reads it from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): PullRequestHead;

  /**
   * Reads it from a reader over an untrusted object.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromReader(reader: JsonReader): PullRequestHead;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * An open pull request with the ids of the commits it holds, as far as they are known.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PullRequestCommits {
  /** The number, branch and page; `toJson` writes them beside the other fields. */
  public readonly head: PullRequestHead;
  /** The full hashes of commits it holds, such as only its last one. */
  public readonly commitIds: readonly string[];
  /** Whether the ids are all the commits it holds. */
  public readonly isWhole: boolean;

  /**
   * Initializes it.
   * @param head The number, branch and page.
   * @param commitIds The full hashes of commits it holds, such as only its last one.
   * @param isWhole Whether the ids are all the commits it holds.
   */
  public constructor(head: PullRequestHead, commitIds: readonly string[], isWhole: boolean);

  /**
   * Reads it from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): PullRequestCommits;

  /**
   * Reads it from a reader over an untrusted object.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromReader(reader: JsonReader): PullRequestCommits;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * A pull request of a teammate, opened from a branch the teammate pushed or through the GitHub module's tool. It stays with the teammate when its chat is deleted.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class TeammatePullRequest {
  /** The teammate's id. */
  public readonly teammateId: string;
  /** The host's name, such as `github.com`. */
  public readonly host: string;
  /** The repository's path on the host, as `owner/repository`. */
  public readonly path: string;
  /** The number, branch and page; `toJson` writes them beside the other fields. */
  public readonly head: PullRequestHead;
  /** ISO 8601 timestamp of when it was first seen. */
  public readonly createdAt: string;

  /**
   * Initializes it.
   * @param teammateId The teammate's id.
   * @param host The host's name, such as `github.com`.
   * @param path The repository's path on the host, as `owner/repository`.
   * @param head The number, branch and page; `toJson` writes them beside the other fields.
   * @param createdAt ISO 8601 timestamp of when it was first seen.
   * @throws ArgumentException when a text is blank.
   */
  public constructor(teammateId: string, host: string, path: string, head: PullRequestHead, createdAt: string);

  /** The pull request's page. */
  public get url(): string;

  /**
   * Reads it from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): TeammatePullRequest;

  /**
   * Reads it from a reader over an untrusted object.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromReader(reader: JsonReader): TeammatePullRequest;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * Result of `PushedRepositoryList`: the repositories teammates pushed branches to, the one with the latest push first.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PushedRepositoryList {
  /** The repositories. */
  public readonly repositories: readonly PushedRepository[];

  /**
   * Initializes it.
   * @param repositories The repositories.
   */
  public constructor(repositories: readonly PushedRepository[]);

  /**
   * Reads it from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): PushedRepositoryList;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * An issue a teammate has: a message to it named the issue, and so did a branch it pushed or a pull request of its.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class TeammateIssue {
  /** The teammate's id. */
  public readonly teammateId: string;
  /** The repository's host, such as `github.com`. */
  public readonly host: string;
  /** The repository's path, such as `owner/name`. */
  public readonly path: string;
  /** The issue's number. */
  public readonly number: number;
  /** When a message to the teammate last named it, as an ISO 8601 text. */
  public readonly namedAt: string;
  /** When a message, a push or a pull request last named it, as an ISO 8601 text. */
  public readonly newestAt: string;

  /**
   * Initializes it.
   * @param teammateId The teammate's id.
   * @param host The repository's host, such as `github.com`.
   * @param path The repository's path, such as `owner/name`.
   * @param number The issue's number.
   * @param namedAt When a message to the teammate last named it, as an ISO 8601 text.
   * @param newestAt When a message, a push or a pull request last named it, as an ISO 8601 text.
   * @throws ArgumentException When a text is empty or whitespace.
   * @throws ArgumentOutOfRangeException When the number isn't a whole number above 0.
   */
  public constructor(teammateId: string, host: string, path: string, number: number, namedAt: string, newestAt: string);

  /**
   * Validates and creates it from a parsed JSON value.
   * @param value A parsed JSON value.
   * @param path The JSON path the errors report; `$` when omitted.
   * @throws JsonException When a field is missing or isn't of its kind.
   */
  public static fromJson(value: unknown, path?: string): TeammateIssue;

  /** Reads it from an object's reader. */
  public static fromReader(reader: JsonReader): TeammateIssue;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * A clone whose commits a teammate pushed and whose messages couldn't be read.
 * @remarks
 * Instances are immutable. `fromReader` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class UnreadCommits {
  /** The teammate that pushed. */
  public readonly teammateId: string;
  /** The host of the repository the push went to, such as `github.com`. */
  public readonly host: string;
  /** The path of that repository. */
  public readonly path: string;
  /** The clone's folder. */
  public readonly folder: string;

  /**
   * Initializes it.
   * @param teammateId The teammate that pushed.
   * @param host The host of the repository the push went to, such as `github.com`.
   * @param path The path of that repository.
   * @param folder The clone's folder.
   */
  public constructor(teammateId: string, host: string, path: string, folder: string);

  /**
   * Validates and creates it.
   * @param reader A reader positioned at the object.
   * @throws JsonException When a field is missing or isn't of its kind.
   */
  public static fromReader(reader: JsonReader): UnreadCommits;

  /** Renders the JSON object `fromReader` accepts. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `TeammateIssueGive`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class TeammateIssueGiveParams {
  /** The issue as a person writes it: its address, or `owner/repository#12` for one on GitHub. */
  public readonly issue: string;
  /** The teammate that gets it, or `null` to take it from the one that has it. */
  public readonly teammateId: string | null;
  /** The teammate that had it when the change was chosen, `null` for nobody, or `undefined` when that wasn't known, and then nothing is checked. */
  public readonly seenTeammateId: string | null | undefined;

  /**
   * Initializes them.
   * @param issue The issue as a person writes it: its address, or `owner/repository#12` for one on GitHub.
   * @param teammateId The teammate that gets it, or `null` to take it from the one that has it.
   * @param seenTeammateId The teammate that had it when the change was chosen, `null` for nobody, or `undefined` when that wasn't known.
   * @throws ArgumentException When a text is blank.
   */
  public constructor(issue: string, teammateId: string | null, seenTeammateId?: string | null);

  /**
   * Validates and creates them from a parsed JSON value.
   * @param value A parsed JSON value.
   * @param path The JSON path the errors report; `$` when omitted.
   * @throws JsonException When a field is missing or isn't of its kind.
   */
  public static fromJson(value: unknown, path?: string): TeammateIssueGiveParams;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * Result of `TeammateIssueList`, and parameters of `IssuesSettle`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class TeammateIssueList {
  /** The issues of all teammates, each once, the one named last first. A number can also be a pull request's, and an issue can be closed: only the host knows. */
  public readonly issues: readonly TeammateIssue[];
  /** The clones whose pushed commits couldn't be read since the app started, so issues only they name may be missing. */
  public readonly unreadCommits: readonly UnreadCommits[];

  /**
   * Initializes it.
   * @param issues The issues of all teammates, each once, the one named last first. A number can also be a pull request's, and an issue can be closed: only the host knows.
   * @param unreadCommits The clones whose pushed commits couldn't be read since the app started, so issues only they name may be missing; none when omitted.
   */
  public constructor(issues: readonly TeammateIssue[], unreadCommits?: readonly UnreadCommits[]);

  /**
   * Validates and creates it from a parsed JSON value.
   * @param value A parsed JSON value.
   * @param path The JSON path the errors report; `$` when omitted.
   * @throws JsonException When a field is missing or isn't of its kind.
   */
  public static fromJson(value: unknown, path?: string): TeammateIssueList;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `PullRequestTextSave`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PullRequestTextParams {
  /** The host of the repository the pull request is open in, such as `github.com`. */
  public readonly host: string;
  /** The path of the repository the pull request is open in. */
  public readonly path: string;
  /** The pull request's page. */
  public readonly url: string;
  /** The pull request's last commit when its text was read. */
  public readonly commitId: string;
  /** Its title and its description. */
  public readonly text: string;

  /**
   * Initializes it.
   * @param host The host of the repository the pull request is open in, such as `github.com`.
   * @param path The path of the repository the pull request is open in.
   * @param url The pull request's page.
   * @param commitId The pull request's last commit when its text was read.
   * @param text Its title and its description.
   * @throws ArgumentException When a text is empty or whitespace.
   */
  public constructor(host: string, path: string, url: string, commitId: string, text: string);

  /**
   * Validates and creates it from a parsed JSON value.
   * @param value A parsed JSON value.
   * @param path The JSON path the errors report; `$` when omitted.
   * @throws JsonException When a field is missing or isn't of its kind.
   */
  public static fromJson(value: unknown, path?: string): PullRequestTextParams;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * Result of `TeammatePullRequestList`: the pull requests TeamRun recorded for a teammate, open or not any more, and what isn't known.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class TeammatePullRequestList {
  /** The pull requests, the newest first. */
  public readonly pullRequests: readonly TeammatePullRequest[];
  /** The repositories the teammate pushed to, the one with the latest push first. */
  public readonly repositories: readonly PushedRepository[];
  /** The checkouts whose log of pushes couldn't be read since the app started, so pull requests may be missing. */
  public readonly unreadFolders: readonly string[];

  /**
   * Initializes it.
   * @param pullRequests The pull requests, the newest first.
   * @param repositories The repositories the teammate pushed to, the one with the latest push first.
   * @param unreadFolders The checkouts whose log of pushes couldn't be read since the app started.
   */
  public constructor(pullRequests: readonly TeammatePullRequest[], repositories: readonly PushedRepository[], unreadFolders: readonly string[]);

  /**
   * Reads it from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): TeammatePullRequestList;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * Parameters of `PullRequestsMatch`: open pull requests of one repository, as its host listed them. They come from branches of the repository itself
 * or, with a `forkPath`, from branches of that one fork.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PullRequestsMatchParams {
  /** The host's name, such as `github.com`. */
  public readonly host: string;
  /** The repository's path on the host, as `owner/repository`. */
  public readonly path: string;
  /** The open pull requests, with the commits known of each; one from a fork names its branch as `owner/repository:branch`. */
  public readonly pullRequests: readonly PullRequestCommits[];
  /** The branch last asked about, after which the answer's unmatched branches go on, or `null` to start with the first. */
  public readonly afterBranch: string | null;
  /** The path the fork was pushed to, whose pushes these pull requests are matched with, or `null` for the repository's own pushes. */
  public readonly forkPath: string | null;

  /**
   * Initializes it.
   * @param host The host's name, such as `github.com`.
   * @param path The repository's path on the host, as `owner/repository`.
   * @param pullRequests The open pull requests, with the commits known of each; one from a fork names its branch as `owner/repository:branch`.
   * @param afterBranch The branch last asked about, after which the answer's unmatched branches go on; `null`, the default, starts with the first.
   * @param forkPath The path the fork was pushed to, whose pushes these pull requests are matched with; `null`, the default, for the repository's own pushes.
   * @throws ArgumentException when a text is blank.
   */
  public constructor(host: string, path: string, pullRequests: readonly PullRequestCommits[], afterBranch?: string | null, forkPath?: string | null);

  /** The path of the repository whose pushes the pull requests are matched with: the fork's, or else the repository's own. */
  public get pushedPath(): string;

  /**
   * Reads it from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): PullRequestsMatchParams;

  /** The branch a pull request was pushed to, without the fork's name. */
  public pushedBranchOf(pullRequest: PullRequestCommits): string;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * Result of `PullRequestsMatch`.
 * @remarks
 * Instances are immutable. `fromJson` validates untrusted input and reports the offending field's
 * path; `toJson` renders the canonical wire shape.
 */
export declare class PullRequestsMatch {
  /**
   * The pushed branches no given pull request was opened from, at most 20, for asking by branch when the host had more than it listed. They are in the
   * order of their names, start after the branch the parameters give and go on with the first ones at the end, so each read can reach the next ones.
   */
  public readonly unmatchedBranches: readonly string[];
  /**
   * The pages of the given pull requests whose branch has a push that isn't known to have given them, while more commits may follow. All their
   * commits decide whether that push gave them.
   */
  public readonly undecided: readonly string[];
  /**
   * The pages of the given pull requests a teammate has whose text wasn't read since their last push or for a while, for `PullRequestTextSave`, the one
   * read longest ago first.
   */
  public readonly unreadTexts: readonly string[];

  /**
   * Initializes it.
   * @param unmatchedBranches The pushed branches no given pull request was opened from, at most 20.
   * @param undecided The pages of the given pull requests that need all their commits.
   * @param unreadTexts The pages of the given pull requests a teammate has whose text is still to be read; none when omitted.
   */
  public constructor(unmatchedBranches: readonly string[], undecided: readonly string[], unreadTexts?: readonly string[]);

  /**
   * Reads it from untrusted JSON.
   * @param value The untrusted value.
   * @param path Path to report for the value; the root path `$` by default.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): PullRequestsMatch;

  /** Renders the JSON object `fromJson` accepts. */
  public toJson(): JsonObject;
}

/**
 * A Markdown or text file a teammate's reply created or changed.
 */
export declare class TeammateDocument {
  /**
   * The file's absolute path.
   */
  public readonly path: string;
  /**
   * The id of the chat whose reply last changed it.
   */
  public readonly chatId: string;
  /**
   * ISO 8601 timestamp of the end of the reply that last changed it.
   */
  public readonly changedAt: string;

  /**
   * Initializes the document.
   * @param path The file's absolute path.
   * @param chatId The chat's id.
   * @param changedAt The reply's end.
   * @throws ArgumentException when a value is blank.
   */
  public constructor(path: string, chatId: string, changedAt: string);

  /**
   * Reads the document from untrusted JSON.
   * @param value The untrusted value, with `path`, `chatId` and `changedAt`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The document.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): TeammateDocument;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * What a reply used, as its provider reports it: each figure is `null` when the provider doesn't send it, and TeamRun never estimates one.
 */
export declare class ReplyUsage {
  /**
   * The tokens the reply sent to the model, cached ones included, or `null`.
   */
  public readonly inputTokens: number | null;
  /**
   * The tokens the model wrote, reasoning included, or `null`.
   */
  public readonly outputTokens: number | null;
  /**
   * The reply's cost in US dollars as the provider estimates it, or `null`.
   */
  public readonly costUsd: number | null;
  /**
   * The session's context use at the reply's latest report, or `null`.
   */
  public readonly context: ContextUsage | null;
  /**
   * The input tokens read from the provider's cache, part of `inputTokens`, or `null`.
   */
  public readonly cacheReadTokens: number | null;
  /**
   * The input tokens written to the provider's cache, part of `inputTokens`, or `null`.
   */
  public readonly cacheWriteTokens: number | null;
  /**
   * The reasoning tokens, part of `outputTokens`, or `null`.
   */
  public readonly reasoningTokens: number | null;

  /**
   * Initializes the usage.
   * @param inputTokens The input tokens, a non-negative integer, or `null`.
   * @param outputTokens The output tokens, a non-negative integer, or `null`.
   * @param costUsd The cost, a non-negative number, or `null`.
   * @param context The context use, or `null`.
   * @param cacheReadTokens The cache read tokens, a non-negative integer, or `null`; `null` by default.
   * @param cacheWriteTokens The cache write tokens, a non-negative integer, or `null`; `null` by default.
   * @param reasoningTokens The reasoning tokens, a non-negative integer, or `null`; `null` by default.
   * @throws ArgumentException when a figure is out of range.
   */
  public constructor(inputTokens: number | null, outputTokens: number | null, costUsd: number | null, context: ContextUsage | null,
    cacheReadTokens?: number | null, cacheWriteTokens?: number | null, reasoningTokens?: number | null);

  /**
   * Reads the usage from untrusted JSON.
   * @param value The untrusted value, with the nullable integers `inputTokens` and `outputTokens`, the nullable number `costUsd`, the nullable
   * `context` object, and the optional nullable integers `cacheReadTokens`, `cacheWriteTokens` and `reasoningTokens`, missing from usage stored
   * before they existed.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The usage.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): ReplyUsage;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;

  /**
   * Merges newer usage into this one.
   * @param newer The newer usage.
   * @returns A usage with each of the newer usage's figures, and this one's where the newer has none.
   */
  public merge(newer: ReplyUsage): ReplyUsage;
}

/**
 * A group of a provider kind's models that share limits of their own.
 */
export declare class LimitPool {
  /**
   * The pool's id, such as `gemini`.
   */
  public readonly id: string;
  /**
   * The pool's name as the person reads it, such as Gemini models.
   */
  public readonly displayName: string;
  /**
   * How the ids of the pool's models start, such as `gemini-`; empty for a pool that takes every model the pools before it don't.
   */
  public readonly modelPrefix: string;

  /**
   * Initializes the pool.
   * @param id The pool's id.
   * @param displayName The pool's name.
   * @param modelPrefix How the ids of its models start.
   * @throws ArgumentException when `id` or `displayName` is blank.
   */
  public constructor(id: string, displayName: string, modelPrefix: string);

  /**
   * Reads the pool from a JSON object.
   * @param reader The object, with `id`, `displayName` and `modelPrefix`.
   * @returns The pool.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromReader(reader: JsonReader): LimitPool;

  /**
   * Renders the JSON object `fromReader` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * One plan window's use, as the provider reports it.
 */
export declare class PlanWindow {
  /**
   * The window, under the provider's own name.
   */
  public readonly name: PlanWindowName;
  /**
   * How much of the window is used, in percent; above 100 when the provider reports overage, `null` when it reports none.
   */
  public readonly usedPercent: number | null;
  /**
   * ISO 8601 timestamp of the window's reset, or `null` when the provider doesn't say.
   */
  public readonly resetsAt: string | null;
  /**
   * How many of the window's units are used, such as requests, fractional where a provider weighs them; above `allowance` on overage, `null` when the provider reports no count.
   */
  public readonly used: number | null;
  /**
   * How many units the window allows, `null` exactly when `used` is.
   */
  public readonly allowance: number | null;
  /**
   * Whether the window has no limit; an unlimited window reports no percentage, count or balance.
   */
  public readonly unlimited: boolean;
  /**
   * How many units are left to spend, such as credits, or `null` when the provider reports no balance.
   */
  public readonly balance: number | null;
  /**
   * The id of the `LimitPool` whose models the window limits, or `null` when it limits the whole account.
   */
  public readonly pool: string | null;

  /**
   * Initializes the window.
   * @param name The window.
   * @param usedPercent The used percentage, a non-negative number, or `null`.
   * @param resetsAt The reset time, or `null`.
   * @param used The used count, a non-negative number, or `null`; `null` by default.
   * @param allowance The allowed count, a non-negative number, or `null` with `used`; `null` by default.
   * @param unlimited Whether the window has no limit; `false` by default.
   * @param balance The balance, a non-negative number, or `null`; `null` by default.
   * @param pool The limit pool's id, or `null`; `null` by default.
   * @throws ArgumentException when a value is negative or not finite, a count lacks its other half, `resetsAt` or `pool` is blank, or the window is
   * unlimited and reports a value, or neither unlimited nor reports one.
   */
  public constructor(name: PlanWindowName, usedPercent: number | null, resetsAt: string | null, used?: number | null, allowance?: number | null,
    unlimited?: boolean, balance?: number | null, pool?: string | null);

  /**
   * Whether the window is used up: its used percentage rounds to 100 or more, or else its used count reaches a non-zero allowance, so a window
   * with one request left isn't.
   * An unlimited window and a balance are never used up.
   */
  public get isUsedUp(): boolean;

  /**
   * How much of the window is used, in whole percent: the provider's own figure, or else its used count against its allowance; 0 when it gives
   * neither, as for an unlimited window and a balance.
   */
  public get percent(): number;

  /**
   * Reads the window from untrusted JSON.
   * @param value The untrusted value, with `name`, the nullable numbers `usedPercent`, `used`, `allowance` and `balance`, the nullable
   * `resetsAt`, the boolean `unlimited`, and the nullable `pool`, `null` when absent.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The window.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): PlanWindow;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * A provider's plan use, as its provider last reported it.
 */
export declare class PlanUsage {
  /**
   * The kind's id.
   */
  public readonly kind: string;
  /**
   * The `Provider` id, or `null` for the provider's default sign-in.
   */
  public readonly providerId: string | null;
  /**
   * The windows the provider reported, each once; empty when it reported none for the provider, such as for an API key.
   */
  public readonly windows: readonly PlanWindow[];
  /**
   * ISO 8601 timestamp of the report.
   */
  public readonly readAt: string;
  /**
   * The plan's code as the provider names it with its windows, such as Copilot's `planTier`, or `null` when the read named none.
   */
  public readonly plan: string | null;
  /**
   * Whether the provider is used up: a window of the report is used up and its reset hasn't passed, or its limit pool is stopped, which the
   * windows needn't show.
   * Core keeps it, so the picker, the teammates and the composer show it, and a provider stays usable: a turn on it runs as usual.
   */
  public readonly usedUp: boolean;
  /**
   * ISO 8601 time the provider stops being used up, the latest reset of its used-up windows, or `null` when it isn't used up or a used-up
   * window reports no reset.
   */
  public readonly usedUpUntil: string | null;
  /**
   * The id of the limit pool the plan use is of, or `null` when it's of the whole account.
   */
  public readonly pool: string | null;
  /**
   * The extra usage resets the account can use, or `null` when it has none or the provider names none.
   */
  public readonly resets: UsageResets | null;
  /**
   * The window the provider refused a reply for, with its use when last read, also when `windows` doesn't have it; `null` when that isn't known.
   */
  public readonly refusedWindow: PlanWindow | null;

  /**
   * Initializes the plan use.
   * @param kind The kind's id.
   * @param providerId The provider's id, or `null`.
   * @param windows The windows, copied.
   * @param readAt The report's time.
   * @param plan The plan's code, or `null`; defaults to `null`.
   * @param usedUp Whether the provider is used up; `false` by default.
   * @param usedUpUntil When it stops being used up, or `null`; `null` by default.
   * @param pool The limit pool's id, or `null`; the windows' by default.
   * @param resets The extra usage resets, or `null`; `null` by default.
   * @param refusedWindow The window the provider refused a reply for, or `null`; `null` by default.
   * @throws ArgumentException when a name, the plan, `usedUpUntil` or `pool` is blank, a window repeats or is of another pool, or `usedUpUntil`
   * or `refusedWindow` is named while `usedUp` is `false`.
   */
  public constructor(kind: string, providerId: string | null, windows: readonly PlanWindow[], readAt: string, plan?: string | null, usedUp?: boolean,
    usedUpUntil?: string | null, pool?: string | null, resets?: UsageResets | null, refusedWindow?: PlanWindow | null);

  /**
   * The window the plan use is used up for: the refused one, as `windows` has it or else as last read; without one, the fullest
   * that resets when the provider stops being used up, or else the first used-up one, in the
   * order of `PlanWindowName`; `null` when it isn't used up or no window shows it.
   */
  public get stoppedWindow(): PlanWindow | null;

  /**
   * Reads the plan use from untrusted JSON.
   * @param value The untrusted value, with `kind`, the nullable `providerId`, the `windows` array, `readAt`, the optional nullable `plan`, the
   * optional boolean `usedUp` and the optional nullable `usedUpUntil`, `pool`, `resets` and `refusedWindow`; an older report
   * without them is not used up, is of its windows' pool, and has no resets and no refused window.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The plan use.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): PlanUsage;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * An extra usage reset an account was given: using it sets the account's usage limits back at once.
 */
export declare class UsageReset {
  /**
   * The provider's id of the reset.
   */
  public readonly id: string;
  /**
   * ISO 8601 time the reset expires unused, or `null` when it doesn't expire.
   */
  public readonly expiresAt: string | null;
  /**
   * What the provider calls the reset, such as "5-hour reset", or `null` when it doesn't say.
   */
  public readonly title: string | null;
  /**
   * What the provider says the reset gives back, or `null` when it doesn't say.
   */
  public readonly description: string | null;

  /**
   * Initializes the reset.
   * @param id The provider's id of the reset.
   * @param expiresAt When it expires, or `null`.
   * @param title What the provider calls it, or `null`.
   * @param description What the provider says it gives back, or `null`.
   * @throws ArgumentException when a value is blank.
   */
  public constructor(id: string, expiresAt: string | null, title?: string | null, description?: string | null);

  /**
   * When the reset expires, in milliseconds since the epoch; infinite when it doesn't.
   */
  public get expiry(): number;

  /**
   * The reset's kind as a person reads it: its title, or "Full reset" without one.
   */
  public get kind(): string;

  /**
   * Reads the reset from a reader of untrusted JSON.
   * @param reader The reader, with `id` and the nullable `expiresAt`, `title` and `description`.
   * @returns The reset.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromReader(reader: JsonReader): UsageReset;

  /**
   * Renders the JSON object `fromReader` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * The extra usage resets an account can use, at least one.
 */
export declare class UsageResets {
  /**
   * How many there are.
   */
  public readonly available: number;
  /**
   * Those the provider described, the one that expires first at the start; fewer than `available`, or none, when it described only some or only counted them.
   */
  public readonly known: readonly UsageReset[];

  /**
   * Initializes the resets.
   * @param available How many there are, a whole number from 1.
   * @param known Those the provider described, in any order; none by default.
   * @throws ArgumentException when `available` isn't such a number or is below the count of `known`.
   */
  public constructor(available: number, known?: readonly UsageReset[]);

  /**
   * The known reset that expires first, or `null` when none is known.
   */
  public get next(): UsageReset | null;

  /**
   * Whether those the provider described are of more than one kind.
   */
  public get differ(): boolean;

  /**
   * Reads the resets from untrusted JSON.
   * @param value The untrusted value, with the number `available` and the `known` array.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The resets.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): UsageResets;

  /**
   * Leaves out the resets that have expired.
   * @param now The time, in milliseconds since the epoch.
   * @returns Those left, or `null` when none is.
   */
  public leftAt(now: number): UsageResets | null;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * What the provider answered to the use of an extra usage reset.
 */
export declare enum UsageResetAnswer {
  /**
   * The reset is used up and the account's limits are set back.
   */
  Used = "Used",
  /**
   * The account had no limit to set back, so the reset is still there.
   */
  NothingToReset = "NothingToReset",
  /**
   * The account has no such reset any more, such as after it expired.
   */
  NoneLeft = "NoneLeft",
  /**
   * This reset was used before, such as by the same attempt whose answer was lost; no other was used.
   */
  AlreadyUsed = "AlreadyUsed",
  /**
   * An earlier use of another reset got no answer, and nothing tells whether it worked, so this one wasn't used.
   */
  Unclear = "Unclear"
}

/**
 * Names the reset that `UsageResetUse` uses.
 */
export declare class UsageResetParams {
  /**
   * The kind's id.
   */
  public readonly kind: string;
  /**
   * The `Provider` id.
   */
  public readonly providerId: string;
  /**
   * The provider's id of the reset, or `null` to let the provider choose, for resets it only counted.
   */
  public readonly resetId: string | null;

  /**
   * Initializes the parameters.
   * @param kind The kind's id.
   * @param providerId The provider's id.
   * @param resetId The reset's id, or `null`.
   * @throws ArgumentException when a name is blank.
   */
  public constructor(kind: string, providerId: string, resetId: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, with `kind`, `providerId` and the nullable `resetId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): UsageResetParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/**
 * Names the provider whose plan use `PlanUsageRead` reads.
 */
export declare class PlanUsageParams {
  /**
   * The kind's id.
   */
  public readonly kind: string;
  /**
   * The `Provider` id, or `null` for the provider's default sign-in.
   */
  public readonly providerId: string | null;

  /**
   * Initializes the parameters.
   * @param kind The kind's id.
   * @param providerId The provider's id, or `null`.
   * @throws ArgumentException when a name is blank.
   */
  public constructor(kind: string, providerId: string | null);

  /**
   * Reads the parameters from untrusted JSON.
   * @param value The untrusted value, with `kind` and the nullable `providerId`.
   * @param path Path to report for the value; the root path `$` by default.
   * @returns The parameters.
   * @throws JsonException when a field is missing or invalid.
   */
  public static fromJson(value: unknown, path?: string): PlanUsageParams;

  /**
   * Renders the JSON object `fromJson` accepts.
   * @returns The object.
   */
  public toJson(): JsonObject;
}

/** How far the check of a reply is. */
export declare enum WorkCheckState {
  /** It runs. */
  Running = "Running",
  /** It ended with a result. */
  Done = "Done",
  /** The person stopped it. */
  Stopped = "Stopped",
  /** It ended early, without a result. */
  Failed = "Failed",
  /** The person accepted the work. */
  Accepted = "Accepted"
}

/** How a build or a test run of a check ended. */
export declare enum CheckedRunState {
  /** It runs. */
  Running = "Running",
  /** It began after the last change and ended well. */
  Passed = "Passed",
  /** It failed. */
  Failed = "Failed",
  /** Nothing ran. */
  None = "None"
}

/** The check of a finished reply by another teammate, and what its card shows. */
export declare class WorkCheck {
  /** The chat's id. */
  public readonly chatId: string;
  /** The checked reply's id. */
  public readonly messageId: string;
  /** The checker's id. */
  public readonly checkerId: string;
  /** The checker's name. */
  public readonly checker: string;
  /** The name of the checker's provider. */
  public readonly provider: string;
  /** The name of the reply's author. */
  public readonly writer: string;
  /** How far it is. */
  public readonly state: WorkCheckState;
  /** When it started, or ended, as an ISO 8601 time. */
  public readonly at: string;
  /** What happens now, or why it ended early; empty once it is done. */
  public readonly step: string;
  /** What is different now, in one sentence. */
  public readonly what: string;
  /** The reason for the change, in one sentence. */
  public readonly why: string;
  /** How many files changed. */
  public readonly files: number;
  /** How many lines were added. */
  public readonly added: number;
  /** How many lines were removed. */
  public readonly removed: number;
  /** How many faults the checker named in all. */
  public readonly found: number;
  /** The faults that are left. */
  public readonly points: readonly CheckedPoint[];
  /** How the build and the tests ended. */
  public readonly runs: readonly CheckedRun[];
  /** The questions only the person can answer. */
  public readonly unsure: readonly string[];
  /** What the check did not cover, in sentences. */
  public readonly limits: readonly string[];
  /** The files that changed after the check. */
  public readonly changedSince: readonly string[];

  /**
   * Initializes the value.
   * @param chatId The chat's id.
   * @param messageId The checked reply's id.
   * @param checkerId The checker's id.
   * @param checker The checker's name.
   * @param provider The name of the checker's provider.
   * @param writer The name of the reply's author.
   * @param state How far it is.
   * @param at When it started, or ended, as an ISO 8601 time.
   * @param step What happens now, or why it ended early; empty once it is done.
   * @param what What is different now, in one sentence.
   * @param why The reason for the change, in one sentence.
   * @param files How many files changed.
   * @param added How many lines were added.
   * @param removed How many lines were removed.
   * @param found How many faults the checker named in all.
   * @param points The faults that are left.
   * @param runs How the build and the tests ended.
   * @param unsure The questions only the person can answer.
   * @param limits What the check did not cover, in sentences.
   * @param changedSince The files that changed after the check.
   * @throws {ArgumentException} When `chatId` or `messageId` is blank.
   */
  public constructor(chatId: string, messageId: string, checkerId: string, checker: string, provider: string, writer: string, state: WorkCheckState,
    at: string, step?: string, what?: string, why?: string, files?: number, added?: number, removed?: number, found?: number,
    points?: readonly CheckedPoint[], runs?: readonly CheckedRun[], unsure?: readonly string[], limits?: readonly string[], changedSince?: readonly string[]);

  /** Whether the check still runs. */
  public get isRunning(): boolean;

  /**
   * Returns the check with other values; whose check it is stays.
   * @param changes The values to change.
   */
  public with(changes: Partial<WorkCheck>): WorkCheck;

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): WorkCheck;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): WorkCheck;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}

/** One fault a check left. */
export declare class CheckedPoint {
  /** What goes wrong. */
  public readonly text: string;
  /** Why the author left it, or `null`. */
  public readonly reply: string | null;
  /** The file, or `null` when the checker named none. */
  public readonly path: string | null;
  /** The line, or `null` when the checker named none. */
  public readonly line: number | null;

  /**
   * Initializes the value.
   * @param text What goes wrong.
   * @param reply Why the author left it, or `null`.
   * @param path The file, or `null` when the checker named none.
   * @param line The line, or `null` when the checker named none.
   */
  public constructor(text: string, reply: string | null, path: string | null, line: number | null);

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): CheckedPoint;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): CheckedPoint;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}

/** One build or test run of a check. */
export declare class CheckedRun {
  /** What it says, in one sentence. */
  public readonly text: string;
  /** How it ended. */
  public readonly state: CheckedRunState;
  /** The end of its output, or empty. */
  public readonly output: string;

  /**
   * Initializes the value.
   * @param text What it says, in one sentence.
   * @param state How it ended.
   * @param output The end of its output, or empty.
   */
  public constructor(text: string, state: CheckedRunState, output: string);

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): CheckedRun;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): CheckedRun;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}

/** A teammate who can check a reply. */
export declare class CheckCandidate {
  /** The teammate's id. */
  public readonly teammateId: string;
  /** Its name. */
  public readonly name: string;
  /** The name of its provider. */
  public readonly provider: string;
  /** Whether the reply's author has the same provider. */
  public readonly isSameProvider: boolean;

  /**
   * Initializes the value.
   * @param teammateId The teammate's id.
   * @param name Its name.
   * @param provider The name of its provider.
   * @param isSameProvider Whether the reply's author has the same provider.
   * @throws {ArgumentException} When `teammateId` is blank.
   */
  public constructor(teammateId: string, name: string, provider: string, isSameProvider: boolean);

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): CheckCandidate;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): CheckCandidate;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}

/** Who can check a reply, and what would build and test it. */
export declare class WorkCheckOptions {
  /** The reply's id. */
  public readonly messageId: string;
  /** Why no check can start, or `null`. */
  public readonly refusal: string | null;
  /** Who can check it, teammates on another provider first. */
  public readonly candidates: readonly CheckCandidate[];
  /** The build and test commands, or none. */
  public readonly commands: readonly string[];
  /** What the commands stand for now; it changes when one of them does. */
  public readonly commandsKey: string;
  /** Whether the person agreed to these commands in this folder before. */
  public readonly isTrusted: boolean;
  /** The folders that left the list of private folders without a click, which the person is asked about first; none otherwise. */
  public readonly goneFolders: readonly PrivateFolder[];

  /**
   * Initializes the value.
   * @param messageId The reply's id.
   * @param refusal Why no check can start, or `null`.
   * @param candidates Who can check it, teammates on another provider first.
   * @param commands The build and test commands, or none.
   * @param commandsKey What the commands stand for now; it changes when one of them does.
   * @param isTrusted Whether the person agreed to these commands in this folder before.
   * @param goneFolders The folders the person is asked about first; none by default.
   * @throws {ArgumentException} When `messageId` is blank.
   */
  public constructor(messageId: string, refusal: string | null, candidates: readonly CheckCandidate[], commands: readonly string[], commandsKey: string,
    isTrusted: boolean, goneFolders?: readonly PrivateFolder[]);

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): WorkCheckOptions;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): WorkCheckOptions;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}

/** The checks of a chat's replies. */
export declare class WorkChecksPayload {
  /** The chat's id. */
  public readonly chatId: string;
  /** The checks. */
  public readonly checks: readonly WorkCheck[];
  /** Whether a check of the chat's work is offered; never in a private folder. */
  public readonly isOffered: boolean;

  /**
   * Initializes the value.
   * @param chatId The chat's id.
   * @param checks The checks.
   * @param isOffered Whether a check of the chat's work is offered; never in a private folder.
   * @throws {ArgumentException} When `chatId` is blank.
   */
  public constructor(chatId: string, checks: readonly WorkCheck[], isOffered: boolean);

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): WorkChecksPayload;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): WorkChecksPayload;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}

/** What starts a check. */
export declare class WorkCheckStartParams {
  /** The reply's id. */
  public readonly messageId: string;
  /** The checker's id. */
  public readonly teammateId: string;
  /** Whether the person wants the build and the tests to run. */
  public readonly runsCommands: boolean;
  /** The key of the commands the person saw. */
  public readonly commandsKey: string;

  /**
   * Initializes the value.
   * @param messageId The reply's id.
   * @param teammateId The checker's id.
   * @param runsCommands Whether the person wants the build and the tests to run.
   * @param commandsKey The key of the commands the person saw.
   * @throws {ArgumentException} When `messageId` or `teammateId` is blank.
   */
  public constructor(messageId: string, teammateId: string, runsCommands: boolean, commandsKey: string);

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): WorkCheckStartParams;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): WorkCheckStartParams;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}

/** What sends checked work back to its author. */
export declare class WorkCheckSendBackParams {
  /** The reply's id. */
  public readonly messageId: string;
  /** The person's words, or empty. */
  public readonly text: string;

  /**
   * Initializes the value.
   * @param messageId The reply's id.
   * @param text The person's words, or empty.
   * @throws {ArgumentException} When `messageId` is blank.
   */
  public constructor(messageId: string, text: string);

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): WorkCheckSendBackParams;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): WorkCheckSendBackParams;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}

/** Folders the person puts on the list of private folders. */
export declare class PrivateFoldersParams {
  /** The folders, as the person chose them. */
  public readonly folders: readonly string[];

  /**
   * Initializes the value.
   * @param folders The folders.
   */
  public constructor(folders: readonly string[]);

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): PrivateFoldersParams;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): PrivateFoldersParams;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}

/** One private folder, as the person sees it: a path, where it really is, and every entry of the list that led there when it was read. */
export declare class PrivateFolder {
  /** The path that is shown, the first of the entries. */
  public readonly folder: string;
  /** Where the folder really was when the list was read. */
  public readonly place: string;
  /** The entries, spelled as in the list. */
  public readonly entries: readonly string[];

  /**
   * Initializes the value.
   * @param folder The path that is shown.
   * @param place Where the folder really is.
   * @param entries The entries that lead there.
   */
  public constructor(folder: string, place: string, entries: readonly string[]);

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): PrivateFolder;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): PrivateFolder;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}

/** The list of private folders, as the person sees it. */
export declare class PrivateFoldersPayload {
  /** `false` when the list can't be read; every folder counts as private then, and nothing changes the list. */
  public readonly isReadable: boolean;
  /** The folders on the list, each real place once. */
  public readonly folders: readonly PrivateFolder[];
  /** The folders that left the list without a click, so the person is asked about them. */
  public readonly goneFolders: readonly PrivateFolder[];

  /**
   * Initializes the value.
   * @param isReadable `false` when the list can't be read.
   * @param folders The folders on the list; defaults to none.
   * @param goneFolders The folders the person is asked about; defaults to none.
   */
  public constructor(isReadable: boolean, folders?: readonly PrivateFolder[], goneFolders?: readonly PrivateFolder[]);

  /**
   * Reads the value from JSON.
   * @param value The JSON value.
   * @param path The JSON path errors name.
   * @throws {JsonException} When it has another form.
   */
  public static fromJson(value: unknown, path?: string): PrivateFoldersPayload;

  /**
   * Reads the value from a reader.
   * @param reader The reader.
   * @throws {JsonException} When it has another form.
   */
  public static fromReader(reader: JsonReader): PrivateFoldersPayload;

  /** Returns the JSON object. */
  public toJson(): JsonObject;
}
